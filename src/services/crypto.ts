/**
 * Keys and encryption for the account. Name and code never leave the phone: a slow hash (PBKDF2) turns them into
 * two independent secrets. One becomes the address of the data on the server, the other the key that encrypts it.
 * The server only sees an address and scrambled bytes.
 */
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const ITERATIONS = 310_000;

export interface Identity {
  /** 64 hex characters, the address of the data on the server. */
  id: string;
  key: CryptoKey;
}

/** Same name and code give the same result on every device: no case, no double spaces. */
export const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function deriveIdentity(name: string, code: string, iterations = ITERATIONS): Promise<Identity> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(normalize(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations, salt: encoder.encode(`stahlkoerper:v1:${normalize(name)}`) }, material, 512),
  );
  const address = new Uint8Array(await crypto.subtle.digest('SHA-256', bits.slice(0, 32)));
  const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { id: hex(address), key };
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource).then(() => writer.close());
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** Compresses and encrypts text. The first byte says whether it was compressed, the next 12 are the nonce. */
export async function seal(key: CryptoKey, text: string): Promise<string> {
  const raw = encoder.encode(text);
  const packed = canCompress() ? await pipe(raw, new CompressionStream('gzip')) : raw;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed as BufferSource));
  const out = new Uint8Array(13 + cipher.length);
  out[0] = packed === raw ? 0 : 1;
  out.set(iv, 1);
  out.set(cipher, 13);
  return toBase64(out);
}

/** Throws when the key does not fit or the data was changed. */
export async function open(key: CryptoKey, sealed: string): Promise<string> {
  const bytes = fromBase64(sealed);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(1, 13) }, key, bytes.slice(13)));
  return decoder.decode(bytes[0] === 1 ? await pipe(plain, new DecompressionStream('gzip')) : plain);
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
