// THP movies (MovieData/*.thp of Galaxy 1): a header, a component list (video and optional ADPCM
// sound) and a chain of frames; each frame holds its own and the next frame's size, one size per
// component, then the component data, padded to 32 bytes. Video frames are baseline JPEG (4:2:0)
// written without byte stuffing: an 0xFF inside the compressed data is not followed by 0x00.
// Sound of a frame: bytes of a channel, samples, 16 coefficients for each of the two channels, the
// last two samples before this frame for each channel, then the ADPCM data of each channel.
//
// Header (big-endian): 'THP\0', version (0x00011000 = 1.1), largest frame size, largest audio samples
// per frame, frame rate (float), frame count, first frame size, size of all frames, component list
// offset, frame offset table offset (0 = none), first frame offset, last frame offset.
import { decodeDSP, dspCoefficients, encodeDSP } from './dsp.js';

export function isTHP(data) {
  return data?.length >= 0x30 && data[0] === 0x54 && data[1] === 0x48 && data[2] === 0x50 && data[3] === 0;
}

export function parseTHP(data) {
  if (!isTHP(data)) throw new Error('This is not a movie of the game');
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const version = v.getUint32(4);
  const header = {
    version, maxBufferSize: v.getUint32(8), maxAudioSamples: v.getUint32(0x0c), fps: v.getFloat32(0x10), frameCount: v.getUint32(0x14),
    firstFrameSize: v.getUint32(0x18), dataSize: v.getUint32(0x1c), componentsOffset: v.getUint32(0x20), offsetsOffset: v.getUint32(0x24),
    firstFrameOffset: v.getUint32(0x28), lastFrameOffset: v.getUint32(0x2c),
  };
  const c = header.componentsOffset, count = v.getUint32(c);
  const types = [...data.subarray(c + 4, c + 4 + count)];
  let at = c + 20;
  let video = null, audio = null;
  for (const type of types) {
    if (type === 0) {
      video = { width: v.getUint32(at), height: v.getUint32(at + 4), type: version >= 0x11000 ? v.getUint32(at + 8) : 0 };
      at += version >= 0x11000 ? 12 : 8;
    } else if (type === 1) {
      audio = { at, channels: v.getUint32(at), frequency: v.getUint32(at + 4), samples: v.getUint32(at + 8), tracks: version >= 0x11000 ? v.getUint32(at + 12) : 1 };
      at += version >= 0x11000 ? 16 : 12;
    } else throw new Error(`Unknown part ${type} in this movie`);
  }
  if (!video) throw new Error('This THP has no video');
  const frames = [];
  let offset = header.firstFrameOffset, size = header.firstFrameSize;
  for (let i = 0; i < header.frameCount; i++) {
    if (offset + 8 + count * 4 > data.length) throw new Error(`THP frame ${i} is outside the file`);
    const sizes = types.map((_, k) => v.getUint32(offset + 8 + k * 4));
    const parts = [];
    let p = offset + 8 + count * 4;
    for (const s of sizes) { parts.push([p, s]); p += s; }
    frames.push({ offset, size, parts });
    const next = v.getUint32(offset);
    offset += size;
    size = next;
  }
  return { data, header, types, video, audio, frames };
}

// Video data of frame i as the game stores it.
export function thpVideoData(thp, i) {
  const frame = thp.frames[i];
  const [at, size] = frame.parts[thp.types.indexOf(0)];
  return thp.data.subarray(at, at + size);
}

// Start of the compressed scan data (after the SOS segment) and its end (before EOI).
function scanRange(jpeg) {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('Not a JPEG image');
  let i = 2;
  while (i + 4 <= jpeg.length) {
    if (jpeg[i] !== 0xff) throw new Error('Broken JPEG segment');
    const marker = jpeg[i + 1];
    if (marker === 0xff) { i++; continue; }
    const length = (jpeg[i + 2] << 8) | jpeg[i + 3];
    if (marker === 0xda) {
      let end = jpeg.length;
      while (end > i + 2 && !(jpeg[end - 2] === 0xff && jpeg[end - 1] === 0xd9)) end--;
      return { start: i + 2 + length, end: end - 2 };
    }
    i += 2 + length;
  }
  throw new Error('JPEG without image data');
}

// A THP frame as a standard JPEG that any decoder reads: every 0xFF of the scan data is stuffed.
export function thpFrameToJPEG(frame) {
  const { start, end } = scanRange(frame);
  let extra = 0;
  for (let k = start; k < end; k++) if (frame[k] === 0xff) extra++;
  const out = new Uint8Array(end + extra + 2);
  out.set(frame.subarray(0, start));
  let o = start;
  for (let k = start; k < end; k++) { out[o++] = frame[k]; if (frame[k] === 0xff) out[o++] = 0; }
  out[o++] = 0xff; out[o] = 0xd9;
  return out;
}

// A standard JPEG (for example from a canvas) as a THP frame: APPn and COM segments are left out
// and the stuffing after 0xFF is removed. Only baseline 3-component 4:2:0 images are accepted,
// which is what the game's decoder reads; restart markers are not allowed either.
export function jpegToTHPFrame(jpeg, width, height) {
  const { start, end } = scanRange(jpeg);
  const head = [0xff, 0xd8];
  let i = 2;
  while (i < start) {
    const marker = jpeg[i + 1], length = (jpeg[i + 2] << 8) | jpeg[i + 3];
    if (marker === 0xdd) throw new Error('JPEG with restart markers');
    if (marker >= 0xc1 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) throw new Error('Only baseline JPEG can be used in a THP');
    if (marker === 0xc0) {
      const h = (jpeg[i + 5] << 8) | jpeg[i + 6], w = (jpeg[i + 7] << 8) | jpeg[i + 8], comps = jpeg[i + 9];
      if (w !== width || h !== height) throw new Error(`JPEG is ${w}×${h}, the movie is ${width}×${height}`);
      if (comps !== 3 || jpeg[i + 11] !== 0x22 || jpeg[i + 14] !== 0x11 || jpeg[i + 17] !== 0x11) throw new Error('THP frames must be colour JPEG with 4:2:0 subsampling');
    }
    if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) head.push(...jpeg.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  const out = [];
  for (let k = start; k < end; k++) {
    if (jpeg[k] === 0xff) {
      const next = jpeg[k + 1];
      if (next === 0x00) { out.push(0xff); k++; continue; }
      if (next >= 0xd0 && next <= 0xd7) throw new Error('JPEG with restart markers');
    }
    out.push(jpeg[k]);
  }
  // The original frames keep their video data a multiple of 4 bytes long (zeros after EOI).
  const bytes = [...head, ...out, 0xff, 0xd9];
  while (bytes.length % 4) bytes.push(0);
  return Uint8Array.from(bytes);
}

const pad32 = (n) => (n + 31) & ~31, MARK = 'NAME', TITLE = 64;
/** The sound of a frame as it is stored, and how many samples it has. */
export function thpSoundData(thp, i) { const [at, size] = thp.frames[i].parts[thp.types.indexOf(1)]; return { data: thp.data.subarray(at, at + size), samples: new DataView(thp.data.buffer, thp.data.byteOffset).getUint32(at + 4) }; }
/** The name its maker gave a movie: it stands between the header and the first frame, where the game does not look. */
export function thpTitle(thp) { const d = thp.data, at = thp.header.firstFrameOffset - TITLE; if (at < 96 || String.fromCharCode(...d.subarray(at, at + 4)) !== MARK) return ''; const s = d.subarray(at + 4, at + TITLE), end = s.indexOf(0); return new TextDecoder().decode(end < 0 ? s : s.subarray(0, end)); }
/** A movie of its own: frames [{ video, sound }], sound: { data, samples } or null in all of them. */
export function writeTHP({ width, height, fps, rate = 32000, title = '' }, frames) {
  const sound = frames.every((f) => f.sound), name = new TextEncoder().encode(title.trim()), words = title.trim() ? TITLE : 0, first = 96 + words, count = sound ? 2 : 1, sizes = frames.map((f) => pad32(8 + count * 4 + f.video.length + (sound ? f.sound.data.length : 0)));
  const total = sizes.reduce((n, s) => n + s, 0), out = new Uint8Array(first + total), v = new DataView(out.buffer); out.set([0x54, 0x48, 0x50, 0]);
  let at = first; frames.forEach((f, i) => {
    v.setUint32(at, sizes[(i + 1) % frames.length]); v.setUint32(at + 4, sizes.at(i - 1)); v.setUint32(at + 8, f.video.length); if (sound) v.setUint32(at + 12, f.sound.data.length);
    out.set(f.video, at + 8 + count * 4); if (sound) out.set(f.sound.data, at + 8 + count * 4 + f.video.length); at += sizes[i];
  });
  const most = (list) => list.reduce((a, b) => Math.max(a, b), 0); [0x11000, most(sizes), sound ? most(frames.map((f) => f.sound.samples)) : 0].forEach((x, i) => v.setUint32(4 + i * 4, x)); v.setFloat32(0x10, fps);
  [frames.length, sizes[0], total, 0x30, 0, first, first + total - sizes.at(-1), count].forEach((x, i) => v.setUint32(0x14 + i * 4, x)); out.fill(0xff, 0x34, 0x44); out[0x34] = 0; if (sound) out[0x35] = 1;
  v.setUint32(0x44, width); v.setUint32(0x48, height); if (sound) [2, rate, frames.reduce((n, f) => n + f.sound.samples, 0), 1].forEach((x, i) => v.setUint32(0x50 + i * 4, x));
  if (words) { out.set([...MARK].map((c) => c.charCodeAt(0)), 96); out.set(name.subarray(0, TITLE - 5), 100); } return out;
}
/** The sound of the movie as 16-bit samples, one list per channel. */
export function thpSound(thp) {
  if (!thp.audio) return null; const k = thp.types.indexOf(1), v = new DataView(thp.data.buffer, thp.data.byteOffset, thp.data.byteLength), out = Array.from({ length: thp.audio.channels }, () => new Int16Array(thp.audio.samples)); let done = 0;
  for (const f of thp.frames) {
    const at = f.parts[k][0], bytes = v.getUint32(at), n = Math.min(v.getUint32(at + 4), thp.audio.samples - done); if (n <= 0) break;
    out.forEach((pcm, c) => { const coefs = Array.from({ length: 16 }, (_, i) => v.getInt16(at + 8 + c * 32 + i * 2)), state = { h1: v.getInt16(at + 72 + c * 4), h2: v.getInt16(at + 74 + c * 4) }; decodeDSP(thp.data, at + 80 + c * bytes, n, coefs, state, pcm, done); });
    done += n;
  }
  return out;
}
const PIECE = 60; // frames that share their coefficients, one second
/** Sound for `count` frames at `fps`, a piece at a time: gives [first, frames] until all are done. pcm: two channels at `rate`; what is missing at the end is
 *  silence. kept(i): the stored sound of a frame that stays as it is, or null. */
export function* soundFrames(pcm, rate, count, fps, kept = (_i) => null) {
  let given = 0, i = 0; const one = (i) => Math.max(14, Math.ceil(((i + 1) * rate / fps - given) / 14) * 14);
  while (i < count) {
    const first = i, have = kept(i); if (have) { const list = []; for (let h = have; h && i < count && list.length < PIECE; h = kept(++i)) { list.push(h); given += h.samples; } yield [first, list]; continue; }
    const from = given, sizes = []; while (i < count && sizes.length < PIECE && !kept(i)) { const n = one(i++); sizes.push(n); given += n; }
    const n = given - from, part = [0, 1].map((c) => { const x = pcm[Math.min(c, pcm.length - 1)], o = new Int16Array(n); o.set(x.subarray(Math.min(from, x.length), Math.min(from + n, x.length))); return o; }), coefs = part.map(dspCoefficients), before = (c, k) => pcm[Math.min(c, pcm.length - 1)][from - k] || 0, state = [0, 1].map((c) => ({ h1: before(c, 1), h2: before(c, 2) })); let at = 0;
    yield [first, sizes.map((size) => {
      const bytes = Math.ceil(size / 14) * 8, out = new Uint8Array(80 + bytes * 2), v = new DataView(out.buffer); v.setUint32(0, bytes); v.setUint32(4, size);
      for (const c of [0, 1]) { coefs[c].forEach((x, i) => v.setInt16(8 + c * 32 + i * 2, x)); v.setInt16(72 + c * 4, state[c].h1); v.setInt16(74 + c * 4, state[c].h2); out.set(encodeDSP(part[c].subarray(at, at + size), coefs[c], state[c]), 80 + c * bytes); }
      at += size; return { data: out, samples: size };
    })];
  }
}
