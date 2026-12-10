/**
 * Keys and encryption for the account. Name and code never leave the phone: a slow hash (PBKDF2) turns them into
 * two independent secrets. One becomes the address of the data on the server, the other the key that encrypts it.
 * The server only sees an address and scrambled bytes.
 */
import { SyncFailure, step } from './account-failure';
import { gunzip } from './inflate';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const ITERATIONS = 310_000;

export interface Identity {
  /** 64 hex characters, the address of the data on the server. */
  id: string;
  key: CryptoKey;
}

/** The same as an Identity, but with the key as plain bytes (only for storages that cannot keep a CryptoKey). */
export interface Secrets {
  id: string;
  keyBytes: Uint8Array;
}

/** Same name and code give the same result on every device: no case, no double spaces. */
export const normalize = (value: string) => {
  const text = typeof value.normalize === 'function' ? value.normalize('NFKC') : value;
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
};

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Why keys cannot be made here, or undefined when they can. Web Crypto only exists on https pages (and localhost),
 * so a page opened over plain http has no `crypto.subtle` at all.
 */
export function cryptoProblem(): 'insecure' | undefined {
  const api = (globalThis as { crypto?: Crypto }).crypto;
  if (!api || !api.subtle || typeof api.getRandomValues !== 'function') return 'insecure';
  return undefined;
}

function subtle(): SubtleCrypto {
  if (cryptoProblem()) throw new SyncFailure('insecure', 'no crypto.subtle');
  return crypto.subtle;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  // Small pieces: a call with tens of thousands of arguments overflows the stack on some phones.
  for (let i = 0; i < bytes.length; i += 0x2000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x2000) as unknown as number[]);
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Name and code to the address and the raw key. Throws a SyncFailure ('insecure' or 'crypto'). */
export async function deriveSecrets(name: string, code: string, iterations = ITERATIONS): Promise<Secrets> {
  const api = subtle();
  return step('crypto', async () => {
    const material = await api.importKey('raw', encoder.encode(normalize(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(
      await api.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations, salt: encoder.encode(`stahlkoerper:v1:${normalize(name)}`) }, material, 512),
    );
    if (bits.length !== 64) throw new Error(`pbkdf2 gave ${bits.length} bytes`);
    const address = new Uint8Array(await api.digest('SHA-256', bits.slice(0, 32)));
    return { id: hex(address), keyBytes: bits.slice(32) };
  });
}

/** The raw key as an object the browser encrypts with. It cannot be read back out of the object. */
export const importDataKey = (keyBytes: Uint8Array): Promise<CryptoKey> =>
  step('crypto', () => subtle().importKey('raw', keyBytes as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']));

export async function deriveIdentity(name: string, code: string, iterations = ITERATIONS): Promise<Identity> {
  const secrets = await deriveSecrets(name, code, iterations);
  return { id: secrets.id, key: await importDataKey(secrets.keyBytes) };
}

/** First byte of a sealed blob: how the text was packed before it was encrypted. */
export const FORMAT_PLAIN = 0;
export const FORMAT_GZIP = 1;

type Packer = { readable: ReadableStream<Uint8Array>; writable: WritableStream<BufferSource> };

async function pipe(bytes: Uint8Array, stream: Packer): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // Not awaited: the stream only takes more once somebody reads. A failed write shows up as a failed read.
  void writer
    .write(bytes as BufferSource)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      parts.push(value);
      total += value.length;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** CompressionStream came to the iPhone with iOS 16.4. Without it the text is stored unpacked. */
async function pack(raw: Uint8Array): Promise<{ format: number; bytes: Uint8Array }> {
  if (typeof CompressionStream === 'undefined') return { format: FORMAT_PLAIN, bytes: raw };
  try {
    const packed = await pipe(raw, new CompressionStream('gzip') as unknown as Packer);
    // A broken implementation must not cost the data: when the result looks wrong, keep the plain text.
    if (packed.length < 18 || packed[0] !== 0x1f || packed[1] !== 0x8b) return { format: FORMAT_PLAIN, bytes: raw };
    return { format: FORMAT_GZIP, bytes: packed };
  } catch {
    return { format: FORMAT_PLAIN, bytes: raw };
  }
}

async function unpack(format: number, bytes: Uint8Array): Promise<Uint8Array> {
  if (format === FORMAT_PLAIN) return bytes;
  if (format !== FORMAT_GZIP) throw new SyncFailure('unreadable', `format ${format}`);
  if (typeof DecompressionStream !== 'undefined') {
    try {
      return await pipe(bytes, new DecompressionStream('gzip') as unknown as Packer);
    } catch {
      /* fall through to the script version */
    }
  }
  return gunzip(bytes);
}

/** Compresses and encrypts text. The first byte says how it was packed (FORMAT_*), the next 12 are the nonce. */
export async function seal(key: CryptoKey, text: string): Promise<string> {
  const api = subtle();
  const { format, bytes } = await pack(encoder.encode(text));
  return step('crypto', async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(await api.encrypt({ name: 'AES-GCM', iv }, key, bytes as BufferSource));
    const out = new Uint8Array(13 + cipher.length);
    out[0] = format;
    out.set(iv, 1);
    out.set(cipher, 13);
    return toBase64(out);
  });
}

/** Throws a SyncFailure 'unreadable' when the key does not fit or the data was changed. */
export async function open(key: CryptoKey, sealed: string): Promise<string> {
  const api = subtle();
  return step('unreadable', async () => {
    const bytes = fromBase64(sealed);
    if (bytes.length < 13 + 16) throw new Error('too short');
    const plain = new Uint8Array(await api.decrypt({ name: 'AES-GCM', iv: bytes.slice(1, 13) }, key, bytes.slice(13)));
    return decoder.decode(await unpack(bytes[0]!, plain));
  });
}

const WORDS = [
  'Adler', 'Anker', 'Bergwind', 'Blitz', 'Bogen', 'Dachs', 'Donner', 'Eisen', 'Eule', 'Falke', 'Feder', 'Fels', 'Fuchs', 'Funke', 'Gipfel', 'Hammer',
  'Hirsch', 'Kiesel', 'Klinge', 'Komet', 'Kraft', 'Luchs', 'Mammut', 'Marmor', 'Nebel', 'Orkan', 'Pfeil', 'Pfad', 'Rabe', 'Riese', 'Sturm', 'Stahl',
  'Tiger', 'Turm', 'Wolf', 'Wald', 'Zunder', 'Zinn', 'Kupfer', 'Granit', 'Bernstein', 'Basalt', 'Lawine', 'Gletscher', 'Delta', 'Nordlicht', 'Sprint', 'Atlas',
];

/** A suggestion that is easy to say and hard to guess: three words and a number. */
export function suggestCode(): string {
  const pick = new Uint32Array(4);
  crypto.getRandomValues(pick);
  return `${WORDS[pick[0]! % WORDS.length]}-${WORDS[pick[1]! % WORDS.length]}-${WORDS[pick[2]! % WORDS.length]}-${100 + (pick[3]! % 900)}`;
}

/** 0 weak, 1 acceptable, 2 good. Only a hint: longer and mixed codes are harder to guess. */
export function codeStrength(code: string): 0 | 1 | 2 {
  const value = code.trim();
  const classes = [/[a-zäöüß]/, /[A-ZÄÖÜ]/, /\d/, /[^A-Za-z0-9äöüÄÖÜß]/].filter((re) => re.test(value)).length;
  if (value.length < 8 || classes < 2) return 0;
  return value.length >= 12 && classes >= 3 ? 2 : 1;
}
