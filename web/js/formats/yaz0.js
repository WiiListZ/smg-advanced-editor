// Yaz0 compression: every .arc of Super Mario Galaxy is a RARC archive, most of them Yaz0 compressed.

export function isYaz0(data) {
  return data.length >= 16 && data[0] === 0x59 && data[1] === 0x61 && data[2] === 0x7a && data[3] === 0x30;
}

export function yaz0Decompress(src) {
  if (!isYaz0(src)) throw new Error('File is not Yaz0 compressed');
  const size = ((src[4] << 24) | (src[5] << 16) | (src[6] << 8) | src[7]) >>> 0;
  const dst = new Uint8Array(size);
  let s = 16, d = 0;
  while (d < size) {
    if (s >= src.length) throw new Error('Corrupted Yaz0 data: the file ends too early');
    const header = src[s++];
    for (let bit = 0x80; bit && d < size; bit >>= 1) {
      if (header & bit) {
        dst[d++] = src[s++];
      } else {
        const b1 = src[s++], b2 = src[s++];
        let len = b1 >> 4;
        len = len === 0 ? src[s++] + 0x12 : len + 2;
        let from = d - ((((b1 & 0x0f) << 8) | b2) + 1);
        if (from < 0) throw new Error('Corrupted Yaz0 data');
        for (let i = 0; i < len && d < size; i++) dst[d++] = dst[from++];
      }
    }
  }
  return dst;
}

const WINDOW = 0x1000;
const MAX_LEN = 0x111;
const HASH_SIZE = 1 << 15;

// LZ compressor with hash chains. level = search depth (higher = smaller output, slower).
export function yaz0Compress(src, level = 64) {
  const n = src.length;
  const out = new Uint8Array(16 + n + Math.ceil(n / 8) + 16);
  out.set([0x59, 0x61, 0x7a, 0x30]);
  new DataView(out.buffer).setUint32(4, n);
  let o = 16;
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const hash = (p) => ((src[p] << 10) ^ (src[p + 1] << 5) ^ src[p + 2]) & (HASH_SIZE - 1);
  let inserted = 0;
  const insertUpTo = (p) => {
    for (; inserted < p && inserted + 2 < n; inserted++) {
      const h = hash(inserted);
      prev[inserted] = head[h];
      head[h] = inserted;
    }
    if (inserted < p) inserted = p;
  };
  let bestDist = 0;
  const findMatch = (p) => {
    if (p + 2 >= n) return 0;
    insertUpTo(p);
    let best = 0;
    const maxLen = Math.min(MAX_LEN, n - p);
    let cand = head[hash(p)];
    let depth = level;
    while (cand >= 0 && p - cand <= WINDOW && depth-- > 0) {
      if (src[cand + best] === src[p + best]) {
        let l = 0;
        while (l < maxLen && src[cand + l] === src[p + l]) l++;
        if (l > best) { best = l; bestDist = p - cand; if (l === maxLen) break; }
      }
      cand = prev[cand];
    }
    return best >= 3 ? best : 0;
  };
  let p = 0;
  while (p < n) {
    const headerPos = o++;
    let header = 0;
    for (let bit = 0; bit < 8 && p < n; bit++) {
      let len = findMatch(p);
      const dist = bestDist;
      // Lazy matching: if the next byte gives a clearly better match, emit a literal first.
      if (len > 0 && len < MAX_LEN && findMatch(p + 1) > len + 1) len = 0;
      if (len === 0) {
        header |= 0x80 >> bit;
        out[o++] = src[p++];
      } else {
        const d = dist - 1;
        if (len >= 0x12) { out[o++] = (d >> 8) & 0x0f; out[o++] = d & 0xff; out[o++] = len - 0x12; }
        else { out[o++] = ((len - 2) << 4) | ((d >> 8) & 0x0f); out[o++] = d & 0xff; }
        p += len;
      }
    }
    out[headerPos] = header;
  }
  return out.slice(0, o);
}
