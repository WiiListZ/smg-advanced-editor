// The display lists of a .bdl model. The game does not read a material's colours and texture sizes
// from the material itself but from a ready-made list of commands for the graphics chip (MDL3). After
// a change to a texture or a colour, syncDisplayLists writes the same values into those commands.
import { j3dSections, parseJ3D } from './j3d.js';

const HW_CULL = [0, 2, 1, 3], HW_MIN = [0, 4, 1, 5, 2, 6];
const clamp10 = (v) => Math.round(v) & 0x7ff;

/** Every value the lists repeat: calls visit(offset, value now, value it should have). 24-bit BP values and 32-bit XF ones. */
export function displayListValues(data, visit) {
  const at = j3dSections(data).find((s) => s.magic === 'MDL3')?.at; if (at === undefined) return;
  const model = parseJ3D(data), v = new DataView(data.buffer, data.byteOffset, data.byteLength), u16 = (o) => v.getUint16(o), u32 = (o) => v.getUint32(o), u24 = (o) => (data[o] << 16) | (data[o + 1] << 8) | data[o + 2];
  const count = u16(at + 8), packets = at + u32(at + 12), done = new Set();
  // Several materials may share one list: remapping is the same as in MAT3.
  for (let i = 0; i < count; i++) {
    const mat = model.materials[i], p = packets + i * 8, start = p + u32(p), end = start + u32(p + 4); if (!mat || done.has(start)) continue; done.add(start);
    const tex = (map) => model.textures[mat.texNo[map] ?? -1], sizeOf = new Map();
    for (const o of mat.orders) if (o && o.coord < 8 && o.map < 8 && tex(o.map)) sizeOf.set(o.coord, tex(o.map));
    let konst = false;
    for (let o = start; o < end;) {
      const op = data[o];
      if (op === 0) { o++; continue; }
      if (op === 0x61) {
        const r = data[o + 1], x = u24(o + 2), at24 = o + 2; o += 5;
        const bank = r >= 0x80 && r < 0xc0 ? ((r & 0x20) >> 3) + (r & 3) : -1, unit = r >= 0x80 && r < 0xc0 ? (r & 0x1c) >> 2 : -1;
        if (bank >= 0 && tex(bank)) {
          const t = tex(bank);
          if (unit === 0) visit(at24, x, (x & ~0xff) | t.wrapS | (t.wrapT << 2) | ((t.magFilter ? 1 : 0) << 4) | ((HW_MIN[t.minFilter] ?? 4) << 5), 'mode0');
          else if (unit === 1) visit(at24, x, (x & ~0xffff) | (t.minLod & 0xff) * 2 & 0xff | ((t.maxLod & 0xff) * 2 & 0xff) << 8, 'mode1');
          else if (unit === 5) visit(at24, x, mat.texNo[bank], 'image3');
          else if (unit === 2) visit(at24, x, (t.format << 20) | (t.height - 1) << 10 | (t.width - 1), 'image0');
        } else if (r === 0) visit(at24, x, (x & ~0xc000) | HW_CULL[mat.cull & 3] << 14, 'cull');
        else if (r >= 0x30 && r < 0x40) { const t = sizeOf.get((r - 0x30) >> 1); if (t) visit(at24, x, (x & ~0xffff) | ((r & 1 ? t.height : t.width) - 1), 'size'); }
        else if (r >= 0xe0 && r < 0xe8) {
          konst = !!(x & 0x800000); const n = (r - 0xe0) >> 1;
          if (konst) { const c = mat.konst[n], b = c.map((y) => Math.round(y * 255)); visit(at24, x, 0x800000 | (r & 1 ? (b[1] << 12) | b[2] : (b[3] << 12) | b[0]), 'konst', n); }
          else { const c = mat.regs[(n + 3) & 3].map((y) => y * 255); visit(at24, x, r & 1 ? (clamp10(c[1]) << 12) | clamp10(c[2]) : (clamp10(c[3]) << 12) | clamp10(c[0]), 'reg', n); }
        }
        continue;
      }
      if (op === 0x10) {
        const n = u16(o + 1) + 1, reg = u16(o + 3); o += 5;
        for (let k = 0; k < n; k++) if (reg + k === 0x100c || reg + k === 0x100d) { const c = mat.matColor[reg + k - 0x100c]; if (c) visit(o + k * 4, u32(o + k * 4), c.reduce((a, y) => a * 256 + Math.round(y * 255), 0), 'mat', reg + k - 0x100c); }
        o += n * 4; continue;
      }
      if (op === 0x08) { o += 6; continue; }
      if (op >= 0x20 && op < 0x40) { o += 5; continue; }
      break;
    }
  }
}
/** Writes the materials' and textures' values into the display lists, in place. Returns how many changed. */
export function syncDisplayLists(data) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength); let n = 0;
  displayListValues(data, (o, now, want, kind) => { if (now === want) return; n++; if (kind === 'mat') v.setUint32(o, want); else { data[o] = want >> 16; data[o + 1] = (want >> 8) & 255; data[o + 2] = want & 255; } });
  return n;
}
