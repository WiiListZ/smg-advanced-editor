// The languages in a screen. A part can be there once for each language: "TxtStart" and beside it "TxtStartUsEn"
// and "TxtStartEuFr". In such a group the game keeps only the parts of its language when there are some,
// otherwise those without a language. Some archives are there once for each language too. Here is what is seen
// in a language, and how what was changed for one goes into the others.
import { parseBRLAN, parseBRLYT } from '../formats/brlyt.js';
import { buildBRLAN, buildBRLYT } from '../formats/layout-write.js';
import { addTexture, clonePart, dropTrack, findTrack, materialsOf, moveInto, paneList, paneNamed, removePane, trackFor } from './layout-edit.js';
import { codeIn } from './layout-codes.js';

export { codeIn };
/** "UsEnglish" → "UsEn", as it stands at the end of names. */
export const codeOf = (language) => String(language || '').slice(0, 4);
const plain = (name) => (codeIn(name) ? name.slice(0, -4) : name);
/** Are they the same part for two languages? Names have 16 letters at most, so the long ones lost some. */
const alike = (a, b) => { const x = plain(a), y = plain(b); return x === y || ((x.length > 12 || y.length > 12) && x.slice(0, 12) === y.slice(0, 12)); };
/** The part of a group that stands for the same one in the language with a code. */
const twin = (group, name, code) => { const list = group.children.filter((c) => codeIn(c.name) === code); return list.find((c) => plain(c.name) === plain(name)) || list.find((c) => alike(c.name, name)) || null; };
/** The parts that hold others of several languages. */
const groupsOf = (layout) => paneList(layout).map((x) => x.pane).filter((p) => p.children.some((c) => codeIn(c.name)));
/** Which of them a language sees: its own, or '' for those without a language. */
const usedBy = (group, language) => (group.children.some((c) => codeIn(c.name) === codeOf(language)) ? codeOf(language) : '');
/** Names of the parts that the game takes off in a language. */
export function offIn(layout, language) {
  const out = new Set(), look = (p) => { if (!p.children.some((c) => codeIn(c.name))) { p.children.forEach(look); return; } const mine = usedBy(p, language); for (const c of p.children) if (codeIn(c.name) !== mine) out.add(c.name); }; look(layout.root); return out;
}
/** The same part for another language: a name, which can be the same one. */
export function partIn(layout, name, language) { const p = name && paneNamed(layout, name); if (!p?.parent?.children.some((c) => codeIn(c.name))) return name; const mine = usedBy(p.parent, language); return twin(p.parent, name, mine)?.name || name; }
/** The languages that see a part, when not all of them do; otherwise null. */
export function languagesOfPart(pane, languages) { const g = pane.parent; if (!g?.children.some((c) => codeIn(c.name))) return null; const code = codeIn(pane.name); return languages.filter((l) => usedBy(g, l) === code); }

// ---- Archives of one language ------------------------------------------------------------------------
const LOCAL = /^(LocalizeData\/)?([A-Z][a-z][A-Z][A-Za-z]+)\/LayoutData\/([^/]+)$/, SHARED = /^LayoutData\/([^/]+)$/i;
/** { file, language } of an archive of screens, with an empty language for the one of all; null when it lies elsewhere. */
export function placeOf(path) { let m = LOCAL.exec(path); if (m) return { file: m[3], language: m[2] }; m = SHARED.exec(path); return m && { file: m[1], language: '' }; }
export const localPath = (game, file, language) => `${game.id === 'smg2' ? 'LocalizeData/' : ''}${language}/LayoutData/${file}`;
/** Where a language has a screen: its own archive when there is one. list: the files of the game. */
export function pathIn(game, list, path, language) { const at = placeOf(path); if (!at) return path; const find = (p) => list.find((f) => !f.dir && f.path.toLowerCase() === p.toLowerCase())?.path; return find(localPath(game, at.file, language)) || find(`LayoutData/${at.file}`) || path; }

// ---- From one language to the others -----------------------------------------------------------------
const base = (p) => p.split('/').pop(), low = (s) => String(s ?? '').toLowerCase(), near = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-4 : a === b), same = (a, b) => (a && b && typeof a === 'object' ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => same(a[k], b[k])) : near(a, b));
const sameBytes = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i])), clone = (v) => (Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
/** What a value of a part is called, and how it goes over: 'add' and 'times' keep the difference that the other language had. */
const VALUES = { trans: ['place', 'add'], rot: ['angle', 'add'], size: ['size', 'add'], scale: ['size', 'times'], origin: ['place'], alpha: ['opacity'], influencedAlpha: ['opacity'], visible: ['shown or not'], colors: ['colours'], fontSize: ['letters', 'times'], charSpace: ['letters'], lineSpace: ['letters'], textOrigin: ['letters'], textAlign: ['letters'], topColor: ['colours'], bottomColor: ['colours'] };
const INKS = ['black', 'white', 'color2', 'konst', 'matColor'];
/** Everything in an archive of screens that can be compared: its layout, its animations and its other files. */
function read(files) {
  const lyt = files.find((f) => /\.brlyt$/i.test(f.path)), anims = new Map(), others = new Map();
  for (const f of files) if (/\.brlan$/i.test(f.path)) anims.set(low(base(f.path)), { path: f.path, data: f.data, anim: parseBRLAN(f.data) }); else if (f !== lyt) others.set(low(base(f.path)), f);
  return { lyt, layout: lyt ? parseBRLYT(lyt.data) : null, anims, others };
}
/** What was changed in the screen of one language and is not yet so in the others.
 *  doc: its archive. languages: those of the game. language: the one it was changed for.
 *  Returns { items: [{ id, name, what: [words], text, languages }], apply(ids) → [{ doc, files: [[path, data]] }] }. */
export async function spread(game, doc, languages, language) {
  const before = async (d) => read((await game.originalFiles(d.path).catch(() => null)) || d.opened), now = read(doc.files), was = await before(doc), items = new Map(), ends = [], at = placeOf(doc.path);
  const note = (kind, name, what, langs, run) => { const id = `${kind}|${name}`; if (!items.has(id)) items.set(id, { id, name, what: new Set(), text: kind === 'text', languages: new Set(), runs: [] }); const i = items.get(id); i.what.add(what); for (const l of langs) i.languages.add(l); i.runs.push(run); };
  const changedFile = (name) => { const a = now.others.get(low(name)), b = was.others.get(low(name)); return !!a && !sameBytes(a.data, b?.data); };
  /** One part: s is how it is, so how it was; t and to the same for the other language. T and TO are what those are in. */
  const carry = (s, so, t, to, T, TO, langs, own) => {
    const say = (what, run, kind = 'part') => note(kind, s.name, what, langs, () => { run(); T.touched = true; });
    if (so && s.parent?.name !== so.parent?.name && t.parent?.name === to?.parent?.name && s.parent && paneNamed(T.layout, s.parent.name)) say('place', () => moveInto(T.layout, t.name, s.parent.name));
    for (const [k, [what, how]] of Object.entries(VALUES)) {
      if (s[k] === undefined || t[k] === undefined || (so && same(s[k], so[k]))) continue;
      const next = how && so && to ? s[k].map((v, i) => (how === 'add' ? to[k][i] + v - so[k][i] : so[k][i] ? to[k][i] * v / so[k][i] : v)) : clone(s[k]); if (!same(next, t[k])) say(what, () => { t[k] = next; });
    }
    if (s.content && t.content && !(so && same(s.content.colors, so.content?.colors)) && !same(s.content.colors, t.content.colors)) say('colours', () => { t.content.colors = clone(s.content.colors); });
    if (s.kind === 'txt' && t.kind === 'txt') { if ((!so || s.text !== so.text) && s.text !== t.text) say('text', () => { t.text = s.text; }, 'text'); const font = now.layout.fonts[s.font]; if (font && (!so || low(font) !== low(was.layout.fonts[so.font])) && low(font) !== low(T.layout.fonts[t.font])) say('letters', () => { let i = T.layout.fonts.findIndex((f) => low(f) === low(font)); if (i < 0) i = T.layout.fonts.push(font) - 1; t.font = i; }); }
    const ms = materialsOf(s), mt = materialsOf(t), mso = so ? materialsOf(so) : [];
    ms.forEach((n, i) => {
      const a = now.layout.materials[n], b = T.layout.materials[mt[i]], ao = was.layout?.materials[mso[i]]; if (!a || !b || a === b) return;
      for (const k of INKS) if (a[k] && b[k] && !(ao && same(a[k], ao[k])) && !same(a[k], b[k])) say('colours', () => { b[k] = clone(a[k]); });
      if (!(ao && same(a.srts, ao.srts)) && a.srts.length === b.srts.length && !same(a.srts, b.srts)) say('picture', () => { b.srts = clone(a.srts); });
      a.textures.forEach((x, slot) => {
        const y = b.textures[slot]; if (!y) return; const file = now.layout.textures[x.index], old = ao?.textures[slot] && was.layout.textures[ao.textures[slot].index], other = low(file) !== low(T.layout.textures[y.index]);
        if (other && (low(file) !== low(old) || (own && changedFile(file)))) say('picture', () => { T.bring(file); y.index = addTexture(T.layout, file); y.wrapS = x.wrapS; y.wrapT = x.wrapT; t.size = [...s.size]; }); else if (ao?.textures[slot] && (x.wrapS !== ao.textures[slot].wrapS || x.wrapT !== ao.textures[slot].wrapT) && (x.wrapS !== y.wrapS || x.wrapT !== y.wrapT)) say('picture', () => { y.wrapS = x.wrapS; y.wrapT = x.wrapT; });
      }); tracks(a.name, ao?.name ?? a.name, b.name, true, say, T, TO, null, null);
    }); tracks(s.name, so?.name ?? s.name, t.name, false, say, T, TO, so, to);
  };
  /** The movements of a part or a material in every animation. */
  const tracks = (name, oldName, other, material, say, T, TO, so, to) => {
    for (const [file, { anim }] of now.anims) {
      const B = T.anims.get(file); if (!B) continue; const A = was.anims.get(file)?.anim, entry = (a, n) => a?.panes.find((e) => e.name === n && e.material === material)?.tags || [], mine = entry(anim, name), old = entry(A, oldName), key = (t) => `${t.type}|${t.index}|${t.target}`;
      for (const id of new Set([...mine, ...old].map(key))) {
        const a = mine.find((t) => key(t) === id), ao = old.find((t) => key(t) === id); if (a && ao ? same(a.keys, ao.keys) : !a === !ao) continue; const [type, index, target] = id.split('|'), at = { name: other, material, type, index: Number(index), target: Number(target) }, b = findTrack(B.anim, at);
        if (!a) { if (b) say('movement', () => { dropTrack(B.anim, at); B.touched = true; }); continue; }
        const first = (t) => t?.keys[0]?.value, bo = TO?.anims.get(file) && findTrack(TO.anims.get(file).anim, at), by = type !== 'RLPA' || at.target > 2 ? 0 : ao && bo ? first(bo) - first(ao) : so && to ? to.trans[at.target] - so.trans[at.target] : 0;
        const keys = a.keys.map((k) => ({ ...k, value: type === 'RLTP' && B.anim !== anim ? texture(B.anim, anim.textures[k.value]) : k.value + by })); if (b && same(keys, b.keys)) continue; say('movement', () => { const t = trackFor(B.anim, at); t.keys = clone(keys); t.dataType = a.dataType; B.touched = true; });
      }
    }
  };
  const texture = (anim, file) => { const i = anim.textures.findIndex((t) => low(t) === low(file)); return i >= 0 ? i : anim.textures.push(file) - 1; };

  // In the same archive: the parts of the other languages that stand beside those of this one.
  if (now.layout) {
    const T = { doc, ...now, added: [], bring: () => {} }, TO = was; ends.push(T); const wasGroups = was.layout ? groupsOf(was.layout) : [];
    for (const g of groupsOf(now.layout)) {
      const mine = usedBy(g, language), rest = new Map(); for (const l of languages) { const c = usedBy(g, l); if (c !== mine) rest.set(c, [...(rest.get(c) || []), l]); } if (!rest.size) continue; const go = wasGroups.find((x) => x.name === g.name);
      for (const s of g.children.filter((c) => codeIn(c.name) === mine)) for (const [code, langs] of rest) {
        const so = was.layout && paneNamed(was.layout, s.name), t = twin(g, s.name, code);
        if (t) carry(s, so, t, was.layout && paneNamed(was.layout, t.name), T, TO, langs, true); else if (!so) note('part', s.name, 'new', langs, () => { clonePart(T.layout, [...T.anims.values()].map((a) => a.anim), s.name, (n) => (n === s.name || codeIn(n) ? `${plain(n).slice(0, 16 - code.length)}${code}` : null)); for (const a of T.anims.values()) a.touched = true; T.touched = true; });
      }
      for (const so of go?.children.filter((c) => codeIn(c.name) === mine) || []) if (!paneNamed(now.layout, so.name)) for (const [code, langs] of rest) { const t = twin(g, so.name, code); if (t) note('part', so.name, 'deleted', langs, () => { removePane(T.layout, [...T.anims.values()].map((a) => a.anim), t.name); for (const a of T.anims.values()) a.touched = true; T.touched = true; }); }
    }
  }
  // The same screen in the archives of other languages.
  if (at) {
    const list = await game.list('', true), serves = new Map(); for (const l of languages) { const p = pathIn(game, list, doc.path, l); if (low(p) !== low(doc.path)) serves.set(p, [...(serves.get(p) || []), l]); }
    for (const [path, langs] of serves) {
      const d = await game.archive(path).catch(() => null); if (!d) continue; const T = { doc: d, ...read(d.files), added: [] }, TO = await before(d); ends.push(T); const anyFile = d.files.find((f) => !/\.brl(yt|an)$/i.test(f.path)) || d.files[0];
      const put = (f) => { const have = T.others.get(low(base(f.path))) || T.anims.get(low(base(f.path))), peer = [...T.others.values(), ...[...T.anims.values()]].find((x) => x.path.split('.').pop().toLowerCase() === f.path.split('.').pop().toLowerCase()), dir = (peer || anyFile || f).path.split('/').slice(0, -1); T.added.push([have?.path || [...(peer ? dir : f.path.split('/').slice(0, -1)), base(f.path)].join('/'), f.data]); };
      T.bring = (file) => { const f = now.others.get(low(file)); if (f && !T.others.has(low(file))) put(f); };
      for (const [name, f] of now.others) if (changedFile(name) && !sameBytes(f.data, T.others.get(name)?.data)) note('file', base(f.path), /\.tpl$/i.test(name) ? 'picture' : 'file', langs, () => put(f));
      for (const [name, a] of now.anims) { const old = was.anims.get(name), b = T.anims.get(name); if (!b) { if (!old) note('file', base(a.path), 'animation', langs, () => put(a)); continue; } if (old && (a.anim.frames !== old.anim.frames || !!a.anim.loop !== !!old.anim.loop) && (a.anim.frames !== b.anim.frames || !!a.anim.loop !== !!b.anim.loop)) note('file', base(a.path), 'length', langs, () => { b.anim.wasFrames ??= b.anim.frames; b.anim.frames = a.anim.frames; b.anim.loop = a.anim.loop; b.touched = true; }); }
      if (!now.layout || !T.layout) continue;
      for (const { pane: s } of paneList(now.layout)) {
        const so = was.layout && paneNamed(was.layout, s.name), t = paneNamed(T.layout, s.name); if (t) { if (t.parent && s.parent) carry(s, so, t, TO.layout && paneNamed(TO.layout, s.name), T, TO, langs, false); continue; }
        if (so || !s.parent || (was.layout && !paneNamed(was.layout, s.parent.name))) continue; // inside another new one
        note('part', s.name, 'new', langs, () => { clonePart(now.layout, [...now.anims.values()].map((a) => a.anim), s.name, (n) => n, { layout: T.layout, anims: [...now.anims.keys()].map((k) => T.anims.get(k)?.anim), bring: T.bring }); for (const a of T.anims.values()) a.touched = true; T.touched = true; });
      }
      if (was.layout) for (const { pane: so } of paneList(was.layout)) if (so.parent && !paneNamed(now.layout, so.name) && paneNamed(now.layout, so.parent.name) && paneNamed(T.layout, so.name)) note('part', so.name, 'deleted', langs, () => { removePane(T.layout, [...T.anims.values()].map((a) => a.anim), so.name); for (const a of T.anims.values()) a.touched = true; T.touched = true; });
    }
  }
  return {
    items: [...items.values()].map((i) => ({ id: i.id, name: i.name, what: [...i.what], text: i.text, languages: languages.filter((l) => i.languages.has(l)) })),
    /** Once only: it works on what was read above. */
    apply(ids) {
      const on = new Set(ids); for (const i of items.values()) if (on.has(i.id)) for (const run of i.runs) run();
      return ends.map((T) => ({ doc: T.doc, files: [...T.added, ...(T.touched ? [[T.lyt.path, buildBRLYT(T.layout)]] : []), ...[...T.anims.values()].filter((a) => a.touched).map((a) => [a.path, buildBRLAN(a.anim)])].filter(([p, d]) => !sameBytes(T.doc.file(p)?.data, d)) })).filter((x) => x.files.length);
    },
  };
}
