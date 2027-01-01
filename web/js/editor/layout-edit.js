// Changing a screen of the game: its parts, their pictures and how they move. Everything works on what
// parseBRLYT and parseBRLAN give, which layout-write.js turns into files again.
import { keyValue } from '../formats/brlyt.js';
import { codeIn } from './layout-codes.js';

export const KIND_TITLE = { pan: 'Group', pic: 'Picture', txt: 'Text', wnd: 'Window', bnd: 'Button area' };
/** Calls visit(pane, depth) for every part, in drawing order. */
export function eachPane(root, visit, depth = 0) { visit(root, depth); for (const c of root.children) eachPane(c, visit, depth + 1); }
export function paneList(layout) { const out = []; eachPane(layout.root, (pane, depth) => out.push({ pane, depth })); return out; }
export const paneNamed = (layout, name) => paneList(layout).find((x) => x.pane.name === name)?.pane || null;
/** The materials a part uses. */
export const materialsOf = (pane) => (pane.kind === 'pic' || pane.kind === 'txt' ? [pane.material] : pane.kind === 'wnd' ? [...new Set([pane.content.material, ...pane.frames.map((f) => f.material)])] : []);

// ---- What can move ---------------------------------------------------------------------------------
const P = (id, label, type, target, get, set, more = {}) => ({ id, label, type, target, index: 0, material: false, get, set, step: 1, ...more });
const at = (key, i) => [(p) => p[key][i], (p, v) => { p[key][i] = v; }];
/** Values of a part that an animation can change. */
export const PANE_VALUES = [
  P('x', 'Across', 'RLPA', 0, ...at('trans', 0)), P('y', 'Up', 'RLPA', 1, ...at('trans', 1)), P('angle', 'Turned', 'RLPA', 5, ...at('rot', 2)),
  P('sx', 'Scale across', 'RLPA', 6, ...at('scale', 0), { step: 0.05 }), P('sy', 'Scale up', 'RLPA', 7, ...at('scale', 1), { step: 0.05 }), P('w', 'Width', 'RLPA', 8, ...at('size', 0), { min: 0 }), P('h', 'Height', 'RLPA', 9, ...at('size', 1), { min: 0 }),
  P('alpha', 'Opacity', 'RLVC', 16, (p) => p.alpha, (p, v) => { p.alpha = v; }, { min: 0, max: 255 }), P('visible', 'Shown', 'RLVI', 0, (p) => (p.visible ? 1 : 0), (p, v) => { p.visible = !!v; }, { stepped: true, min: 0, max: 1 }),
  P('z', 'Depth', 'RLPA', 2, ...at('trans', 2)), P('tipx', 'Tipped over', 'RLPA', 3, ...at('rot', 0)), P('tipy', 'Turned aside', 'RLPA', 4, ...at('rot', 1)),
];
const CORNER = ['Top left', 'Top right', 'Bottom left', 'Bottom right'], RGBA = ['red', 'green', 'blue', 'opacity'];
const TEXTURE = [['tx', 'across'], ['ty', 'down'], ['rot', 'turned'], ['sx', 'scale across'], ['sy', 'scale down']];
/** What a track of an animation changes: { label, stepped, min, max }. */
export function trackTitle(t) {
  if (t.type === 'RLVC' && t.target < 16) return { label: `${CORNER[t.target >> 2]}, ${RGBA[t.target & 3]}`, min: 0, max: 255 };
  if (t.type === 'RLMC') return { label: t.target < 4 ? `Colour, ${RGBA[t.target]}` : t.target < 8 ? `Dark colour, ${RGBA[t.target - 4]}` : t.target < 12 ? `Light colour, ${RGBA[t.target - 8]}` : `Colour ${t.target}`, min: 0, max: 255 };
  if (t.type === 'RLTS') return { label: `Picture${t.index ? ` ${t.index + 1}` : ''} ${TEXTURE[t.target]?.[1] || t.target}` }; if (t.type === 'RLTP') return { label: `Which picture${t.index ? ` (${t.index + 1})` : ''}`, stepped: true, min: 0 };
  const v = PANE_VALUES.find((x) => x.type === t.type && x.target === t.target); return v ? { label: v.label, stepped: v.stepped, min: v.min, max: v.max } : { label: `${t.type} ${t.target}` };
}
/** The tracks of an animation that belong to a part: its own, and those of its materials. [{ entry, tag }] */
export function tracksOf(anim, layout, pane) {
  const mats = materialsOf(pane).map((i) => layout.materials[i]?.name), out = [];
  for (const entry of anim.panes) if (entry.material ? mats.includes(entry.name) : entry.name === pane.name) for (const tag of entry.tags) out.push({ entry, tag }); return out;
}
export const findTrack = (anim, { name, material, type, index = 0, target }) => anim.panes.find((e) => e.name === name && e.material === !!material)?.tags.find((t) => t.type === type && t.index === index && t.target === target) || null;
/** The same track, made when it is not there. */
export function trackFor(anim, id) {
  let entry = anim.panes.find((e) => e.name === id.name && e.material === !!id.material); if (!entry) anim.panes.push((entry = { name: id.name, material: !!id.material, tags: [] }));
  let tag = findTrack(anim, id); if (!tag) entry.tags.push((tag = { type: id.type, index: id.index || 0, target: id.target, dataType: id.type === 'RLVI' || id.type === 'RLTP' ? 1 : 2, keys: [] })); return tag;
}
export function dropTrack(anim, id) { const entry = anim.panes.find((e) => e.name === id.name && e.material === !!id.material); if (!entry) return; entry.tags = entry.tags.filter((t) => !(t.type === id.type && t.index === (id.index || 0) && t.target === id.target)); if (!entry.tags.length) anim.panes = anim.panes.filter((e) => e !== entry); }

// ---- Keys ------------------------------------------------------------------------------------------
const EPS = 0.001;
/** How fast a curve changes at a frame. */
export function slopeAt(keys, frame) { const h = 0.01, a = Math.max(keys[0]?.frame ?? 0, frame - h), b = Math.min(keys.at(-1)?.frame ?? 0, frame + h); return b > a ? (keyValue(keys, b) - keyValue(keys, a)) / (b - a) : 0; }
/** The slope with which a curve flows through a key from the one before to the one after; it stops where it turns back. */
export function flowing(keys, i) { const a = keys[i - 1], k = keys[i], b = keys[i + 1]; if (!a || !b || b.frame - a.frame < EPS || (k.value - a.value) * (b.value - k.value) <= 0) return 0; return (b.value - a.value) / (b.frame - a.frame); }
/** Puts a value at a frame: the key that is there changes, otherwise there is a new one. Returns its number. */
export function setKey(tag, frame, value) {
  const keys = tag.keys, step = tag.dataType !== 2, near = keys.findIndex((k) => Math.abs(k.frame - frame) < 0.5); if (near >= 0) { keys[near].value = value; return near; }
  const same = keys.length && !step && Math.abs(keyValue(keys, frame) - value) < 1e-4, key = step ? { frame, value, step: true } : { frame, value, slope: same ? slopeAt(keys, frame) : 0 }; let i = keys.findIndex((k) => k.frame > frame); if (i < 0) i = keys.length; keys.splice(i, 0, key); if (!step && !same) key.slope = flowing(keys, i); return i;
}
/** Moves keys by some frames, never past the ones beside them that stay. Returns how far they went. */
export function moveKeys(tag, numbers, by, last = Infinity) {
  const K = tag.keys, on = new Set(numbers); let lo = -Infinity, hi = Infinity;
  for (const i of on) { lo = Math.max(lo, (i && !on.has(i - 1) ? K[i - 1].frame + 1 : i ? -Infinity : 0) - K[i].frame); hi = Math.min(hi, (i + 1 < K.length && !on.has(i + 1) ? K[i + 1].frame - 1 : i + 1 < K.length ? Infinity : Math.max(last, K[i].frame)) - K[i].frame); }
  by = Math.max(Math.min(lo, 0), Math.min(Math.max(hi, 0), by)); for (const i of on) K[i].frame += by; return by;
}
/** soft: it slows down at the key · flow: it goes through · straight: the same speed until the next key. */
export function setCurve(tag, i, how) { const K = tag.keys, k = K[i], b = K[i + 1]; if (tag.dataType !== 2 || !k) return; if (how === 'soft') k.slope = 0; else if (how === 'flow') k.slope = flowing(K, i) || (K[i - 1] ? (k.value - K[i - 1].value) / Math.max(1, k.frame - K[i - 1].frame) : b ? (b.value - k.value) / Math.max(1, b.frame - k.frame) : 0); else if (b && b.frame > k.frame) { const s = (b.value - k.value) / (b.frame - k.frame); k.slope = s; b.slope = s; } }
export function curveOf(tag, i) { const K = tag.keys, k = K[i], b = K[i + 1]; if (!k || tag.dataType !== 2) return ''; if (b && b.frame > k.frame && b.value !== k.value) { const s = (b.value - k.value) / (b.frame - k.frame), near = (x) => Math.abs(x - s) <= Math.abs(s) * 0.01; if (near(k.slope) && near(b.slope)) return 'straight'; } return Math.abs(k.slope) < 1e-5 ? 'soft' : 'flow'; }
/** A longer or shorter animation. stretch: its keys move with its end. */
export function setLength(anim, frames, stretch = false) { const was = anim.frames; frames = Math.max(1, Math.min(65535, Math.round(frames))); anim.wasFrames ??= was; if (stretch && was > 1) { const k = (frames - 1) / (was - 1); for (const e of anim.panes) for (const t of e.tags) for (const key of t.keys) { key.frame *= k; if (!key.step && k) key.slope /= k; } } anim.frames = frames; }

// ---- Parts -----------------------------------------------------------------------------------------
const clean = (s) => s.replace(/[^\x21-\x7e]/g, '');
/** A name that no other part has, of 16 letters at most. The language at its end stays there. more: other names that are taken. */
export function freeName(layout, like, more = null) { const used = new Set([...paneList(layout).map((x) => x.pane.name), ...layout.materials.map((m) => m.name), ...(more || [])]), name = clean(like), code = codeIn(name), stem = name.slice(0, name.length - code.length).replace(/\d+$/, '').slice(0, 13 - code.length) || 'Part'; for (let n = 2; ; n++) if (!used.has(`${stem}${n}${code}`)) return `${stem}${n}${code}`; }
/** Why a name cannot be given to a part, or null. */
export function badName(layout, name, now = '') { if (!name) return 'Write a name'; if (name.length > 16) return 'A name has 16 letters at most'; if (/[^\x21-\x7e]/.test(name)) return 'Only plain letters, digits and _ can be used'; return name !== now && paneNamed(layout, name) ? 'Another part has this name' : null; }
export function renamePane(layout, anims, name, to) {
  const pane = paneNamed(layout, name); if (!pane) return; const mats = materialsOf(pane).map((i) => layout.materials[i]).filter((m) => m?.name === name); pane.name = to; for (const g of layout.after) if (g.panes) g.panes = g.panes.map((n) => (n === name ? to : n));
  for (const m of mats) m.name = to; for (const a of anims) for (const e of a.panes) if (e.name === name && (!e.material || mats.length)) e.name = to;
}
/** Takes a part away with what is in it. Its tracks go too. */
export function removePane(layout, anims, name) {
  const pane = paneNamed(layout, name); if (!pane?.parent) return; const names = new Set(), mats = new Set(); eachPane(pane, (p) => { names.add(p.name); for (const i of materialsOf(p)) mats.add(i); }); pane.parent.children = pane.parent.children.filter((c) => c !== pane);
  eachPane(layout.root, (p) => { for (const i of materialsOf(p)) mats.delete(i); }); const gone = new Set([...mats].map((i) => layout.materials[i]?.name)); for (const g of layout.after) if (g.panes) g.panes = g.panes.filter((n) => !names.has(n));
  for (const a of anims) a.panes = a.panes.filter((e) => !(e.material ? gone : names).has(e.name));
}
const copyPane = (p, parent) => { const q = { ...p, parent, raw: p.raw.slice(), more: p.more.slice(), trans: [...p.trans], rot: [...p.rot], scale: [...p.scale], size: [...p.size] }; if (p.fontSize) { q.fontSize = [...p.fontSize]; q.topColor = [...p.topColor]; q.bottomColor = [...p.bottomColor]; } if (p.colors) { q.colors = p.colors.map((c) => [...c]); q.uvs = p.uvs.map((s) => s.map((u) => [...u])); } if (p.content) { q.content = { ...p.content, colors: p.content.colors.map((c) => [...c]), uvs: p.content.uvs.map((s) => s.map((u) => [...u])) }; q.frames = p.frames.map((f) => ({ ...f })); q.inflation = { ...p.inflation }; } q.children = p.children.map((c) => copyPane(c, q)); return q; };
const copyMaterial = (m, name) => ({ ...m, name, black: [...m.black], white: [...m.white], color2: [...m.color2], konst: m.konst.map((c) => [...c]), textures: m.textures.map((t) => ({ ...t })), srts: m.srts.map((s) => ({ ...s })), matColor: [...m.matColor], blend: m.blend && { ...m.blend } });
/** Another one of a part, which moves like it. as(name): the name for each part in it, or null for a free one.
 *  into: { layout, anims, bring(file) } of another archive, with the same animations in the same order. Returns its name. */
export function clonePart(layout, anims, name, as = () => null, into = null) {
  const pane = paneNamed(layout, name); if (!pane?.parent) return null; const L = into?.layout || layout, home = into ? paneNamed(L, pane.parent.name) || L.root : pane.parent, q = copyPane(pane, home), mats = new Map(), taken = new Set([...paneList(L).map((x) => x.pane.name), ...L.materials.map((m) => m.name)]), all = pane.parent.children, before = into ? all.slice(0, all.indexOf(pane)).reverse().map((p) => home.children.findIndex((c) => c.name === p.name)).find((i) => i >= 0) ?? -1 : all.indexOf(pane);
  const pick = (want, like) => { const n = want && !taken.has(want) ? want : freeName(L, want || like, taken); taken.add(n); return n; };
  const follow = (from, to, mat) => anims.forEach((a, i) => { const b = into ? into.anims[i] : a, e = a?.panes.find((x) => x.name === from && x.material === mat); if (!e || !b) return; b.panes = b.panes.filter((x) => x.name !== to || x.material !== mat); b.panes.push({ ...e, name: to, tags: e.tags.map((t) => ({ ...t, keys: t.keys.map((k) => ({ ...k, ...(t.type === 'RLTP' && b !== a ? { value: addTexture(b, a.textures[k.value]) } : {}) })) })) }); });
  const material = (i, was, to) => {
    const m = layout.materials[i]; if (!m) return i; if (mats.has(i)) return mats.get(i); const c = copyMaterial(m, ''), own = m.name === was; // a material is called like its part
    c.name = own && !L.materials.some((x) => x.name === to) ? to : pick(own ? null : as(m.name), m.name); if (into) for (const t of c.textures) { const file = layout.textures[t.index]; if (file) { into.bring(file); t.index = addTexture(L, file); } }
    L.materials.push(c); mats.set(i, L.materials.length - 1); follow(m.name, c.name, true); return L.materials.length - 1;
  };
  eachPane(q, (p) => { const was = p.name, to = pick(as(was), was); p.name = to; follow(was, to, false); if (p.kind === 'pic' || p.kind === 'txt') p.material = material(p.material, was, to); else if (p.kind === 'wnd') { p.content.material = material(p.content.material, was, to); for (const f of p.frames) f.material = material(f.material, was, to); } if (into && p.kind === 'txt') { const font = layout.fonts[p.font]; let i = L.fonts.findIndex((x) => x.toLowerCase() === font.toLowerCase()); if (i < 0) i = L.fonts.push(font) - 1; p.font = i; } });
  home.children.splice(before + 1, 0, q); return q.name;
}
/** Another one of a part, right after it and a little aside. Returns its name. */
export function copyPart(layout, anims, name) { const n = clonePart(layout, anims, name), q = n && paneNamed(layout, n); if (q) { q.trans[0] += 12; q.trans[1] -= 12; } return n; }
/** The number of a picture among those of a layout or an animation, added when it is not there. */
export const addTexture = (layout, file) => { let i = layout.textures.findIndex((t) => t.toLowerCase() === file.toLowerCase()); if (i < 0) { layout.textures.push(file); i = layout.textures.length - 1; } return i; };
/** Shows another picture on a material. */
export function setPicture(layout, material, slot, file) { layout.materials[material].textures[slot].index = addTexture(layout, file); }
/** Where the parts stand once for each language the game takes only those of its own, if there are any: a new one has to be of that language too. */
const nameIn = (layout, parent, like, code) => freeName(layout, clean(like).slice(0, 12) + (code && parent.children.some((c) => codeIn(c.name) === code) ? code : ''));
/** A new part that shows a picture of the archive. code: the language that is seen. */
export function addPicture(layout, parentName, file, width, height, code = '') {
  const parent = paneNamed(layout, parentName) || layout.root, name = nameIn(layout, parent, file.replace(/\.tpl$/i, ''), code), raw = new Uint8Array(0x4c + 20 + 32), m = new Uint8Array(0x5c); raw.set([0x70, 0x69, 0x63, 0x31]); raw[7] = raw.length; m.set([0, 0, 1, 0x11], 0x3c); m.set([1, 4, 30, 0], 0x58); const white = () => [255, 255, 255, 255];
  layout.materials.push({ name, flags: 0x111, raw: m, black: [0, 0, 0, 0], white: white(), color2: white(), konst: [white(), white(), white(), white()], textures: [{ index: addTexture(layout, file), wrapS: 0, wrapT: 0 }], srts: [{ tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 }], matColor: white() });
  const pane = { kind: 'pic', children: [], parent, raw, more: [], visible: true, influencedAlpha: true, origin: 4, alpha: 255, name, userData: '', trans: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1], size: [width, height], colors: [white(), white(), white(), white()], material: layout.materials.length - 1, uvs: [[[0, 0], [1, 0], [0, 1], [1, 1]]] }; parent.children.push(pane); return name;
}
/** An empty part that holds others. */
export function addGroup(layout, parentName, code = '') { const parent = paneNamed(layout, parentName) || layout.root, raw = new Uint8Array(0x4c), name = nameIn(layout, parent, 'Group', code); raw.set([0x70, 0x61, 0x6e, 0x31]); raw[7] = raw.length; parent.children.push({ kind: 'pan', children: [], parent, raw, more: [], visible: true, influencedAlpha: true, origin: 4, alpha: 255, name, userData: '', trans: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1], size: [100, 100] }); return name; }
/** In front of the next one, or behind the one before. */
export function reorder(layout, name, by) { const p = paneNamed(layout, name), list = p?.parent?.children; if (!list) return false; const i = list.indexOf(p), to = i + by; if (to < 0 || to >= list.length) return false; list.splice(i, 1); list.splice(to, 0, p); return true; }
/** Puts a part into another one, before the child with that number. It stays where it is on the screen when nothing is turned or scaled. */
export function moveInto(layout, name, parentName, index = Infinity) {
  const p = paneNamed(layout, name), to = paneNamed(layout, parentName); if (!p?.parent || !to) return false; for (let q = to; q; q = q.parent) if (q === p) return false; const place = (q) => { let x = 0, y = 0; for (; q; q = q.parent) { x += q.trans[0]; y += q.trans[1]; } return [x, y]; };
  const list = p.parent.children, from = list.indexOf(p), [ax, ay] = place(p.parent), [bx, by] = place(to); if (p.parent === to && from < index) index--; list.splice(from, 1); if (p.parent !== to) { p.trans[0] += ax - bx; p.trans[1] += ay - by; } p.parent = to; to.children.splice(Math.min(index, to.children.length), 0, p); return true;
}
/** Another point of the part stays in place from now on: it does not move on the screen. */
export function setOrigin(pane, origin) { const [w, h] = pane.size, x = (o) => ((o % 3) - (pane.origin % 3)) * w / 2, y = (o) => (Math.floor(pane.origin / 3) - Math.floor(o / 3)) * h / 2, r = pane.rot[2] * Math.PI / 180, dx = x(origin) * pane.scale[0], dy = y(origin) * pane.scale[1]; pane.trans[0] += Math.cos(r) * dx - Math.sin(r) * dy; pane.trans[1] += Math.sin(r) * dx + Math.cos(r) * dy; const sx = x(origin), sy = y(origin); for (const c of pane.children) { c.trans[0] -= sx; c.trans[1] -= sy; } pane.origin = origin; }
