/**
 * Small gunzip in plain script (RFC 1951 and 1952). Only a fallback: a phone without DecompressionStream
 * (iPhone before iOS 16.4) must still be able to read an account that a newer phone saved compressed.
 * Slow compared to the built-in one, but a backup is small. No browser objects, checked by simulate:account.
 */
const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** More than this is no backup of this app; stops a damaged or hostile stream from eating the memory. */
const MAX_OUTPUT = 64 * 1024 * 1024;

interface Huffman {
  counts: Uint16Array;
  symbols: Uint16Array;
}

function buildTable(lengths: ArrayLike<number>, count: number): Huffman {
  const counts = new Uint16Array(16);
  for (let i = 0; i < count; i++) counts[lengths[i]!]!++;
  counts[0] = 0;
  const offsets = new Uint16Array(16);
  for (let len = 1; len < 15; len++) offsets[len + 1] = offsets[len]! + counts[len]!;
  const symbols = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const len = lengths[i]!;
    if (len) symbols[offsets[len]!++] = i;
  }
  return { counts, symbols };
}

let fixed: { lit: Huffman; dist: Huffman } | undefined;
function fixedTables() {
  if (!fixed) {
    const lit = new Uint8Array(288);
    lit.fill(8, 0, 144);
    lit.fill(9, 144, 256);
    lit.fill(7, 256, 280);
    lit.fill(8, 280, 288);
    fixed = { lit: buildTable(lit, 288), dist: buildTable(new Uint8Array(30).fill(5), 30) };
  }
  return fixed;
}

/** Raw deflate stream to bytes. Throws on damaged data. */
export function inflate(data: Uint8Array, sizeHint = 0): Uint8Array {
  let out = new Uint8Array(Math.min(MAX_OUTPUT, Math.max(1024, sizeHint || data.length * 4)));
  let size = 0;
  let pos = 0;
  let bitBuffer = 0;
  let bitCount = 0;

  const need = (extra: number) => {
    if (size + extra <= out.length) return;
    if (size + extra > MAX_OUTPUT) throw new Error('inflate: too big');
    const bigger = new Uint8Array(Math.min(MAX_OUTPUT, Math.max(out.length * 2, size + extra)));
    bigger.set(out.subarray(0, size));
    out = bigger;
  };
  const bits = (n: number): number => {
    while (bitCount < n) {
      if (pos >= data.length) throw new Error('inflate: ends too early');
      bitBuffer |= data[pos++]! << bitCount;
      bitCount += 8;
    }
    const value = bitBuffer & ((1 << n) - 1);
    bitBuffer >>>= n;
    bitCount -= n;
    return value;
  };
  const symbol = (table: Huffman): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1);
      const count = table.counts[len]!;
      if (code - count < first) return table.symbols[index + (code - first)]!;
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error('inflate: bad code');
  };

  const block = (lit: Huffman, dist: Huffman) => {
    for (;;) {
      const sym = symbol(lit);
      if (sym < 256) {
        need(1);
        out[size++] = sym;
      } else if (sym === 256) {
        return;
      } else {
        const li = sym - 257;
        if (li >= LENGTH_BASE.length) throw new Error('inflate: bad length');
        const length = LENGTH_BASE[li]! + bits(LENGTH_EXTRA[li]!);
        const di = symbol(dist);
        if (di >= DIST_BASE.length) throw new Error('inflate: bad distance');
        const distance = DIST_BASE[di]! + bits(DIST_EXTRA[di]!);
        if (distance > size) throw new Error('inflate: distance too far');
        need(length);
        // Byte by byte: the ranges may overlap on purpose (a run repeats itself).
        for (let i = 0; i < length; i++, size++) out[size] = out[size - distance]!;
      }
    }
  };

  let last = 0;
  do {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      bitBuffer = 0;
      bitCount = 0;
      if (pos + 4 > data.length) throw new Error('inflate: ends too early');
      const length = data[pos]! | (data[pos + 1]! << 8);
      const check = data[pos + 2]! | (data[pos + 3]! << 8);
      if ((length ^ 0xffff) !== check) throw new Error('inflate: bad stored block');
      pos += 4;
      if (pos + length > data.length) throw new Error('inflate: ends too early');
      need(length);
      out.set(data.subarray(pos, pos + length), size);
      size += length;
      pos += length;
    } else if (type === 1) {
      const tables = fixedTables();
      block(tables.lit, tables.dist);
    } else if (type === 2) {
      const literals = bits(5) + 257;
      const distances = bits(5) + 1;
      const codes = bits(4) + 4;
      if (literals > 286 || distances > 30) throw new Error('inflate: bad counts');
      const lengths = new Uint8Array(320);
      for (let i = 0; i < codes; i++) lengths[CODE_ORDER[i]!] = bits(3);
      const codeTable = buildTable(lengths, 19);
      lengths.fill(0);
      let index = 0;
      while (index < literals + distances) {
        const sym = symbol(codeTable);
        if (sym < 16) {
          lengths[index++] = sym;
          continue;
        }
        let value = 0;
        let repeat = 0;
        if (sym === 16) {
          if (!index) throw new Error('inflate: bad repeat');
          value = lengths[index - 1]!;
          repeat = 3 + bits(2);
        } else if (sym === 17) repeat = 3 + bits(3);
        else repeat = 11 + bits(7);
        if (index + repeat > literals + distances) throw new Error('inflate: bad repeat');
        while (repeat--) lengths[index++] = value;
      }
      if (!lengths[256]) throw new Error('inflate: no end code');
      block(buildTable(lengths, literals), buildTable(lengths.subarray(literals, literals + distances), distances));
    } else {
      throw new Error('inflate: bad block type');
    }
  } while (!last);
  return out.slice(0, size);
}

/** Bytes of a gzip file back to the original. */
export function gunzip(data: Uint8Array): Uint8Array {
  if (data.length < 18 || data[0] !== 0x1f || data[1] !== 0x8b || data[2] !== 8) throw new Error('gunzip: no gzip data');
  const flags = data[3]!;
  let pos = 10;
  if (flags & 4) pos += 2 + (data[pos]! | (data[pos + 1]! << 8));
  if (flags & 8) while (pos < data.length && data[pos++] !== 0);
  if (flags & 16) while (pos < data.length && data[pos++] !== 0);
  if (flags & 2) pos += 2;
  if (pos > data.length - 8) throw new Error('gunzip: ends too early');
  const end = data.length - 8;
  const expected = (data[end + 4]! | (data[end + 5]! << 8) | (data[end + 6]! << 16) | (data[end + 7]! << 24)) >>> 0;
  const out = inflate(data.subarray(pos, end), expected);
  if (out.length !== expected) throw new Error('gunzip: wrong length');
  return out;
}
