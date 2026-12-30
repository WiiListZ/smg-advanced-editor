// The model behind the Riivolution window: the options a player chooses in the Riivolution menu and
// the patches they apply (files and folders replaced on the disc, memory patches). An XML is read
// into plain data the window can change, and written back; what the editor does not know is kept as
// it was, so that opening and saving a mod made with another tool does not lose anything.
// Format: https://riivolution.github.io/wiki/Patch_Format/
import { escapeXML, parseXML } from '../formats/riivolution.js';
import { GAMES } from './game.js';

function writeElement(el, indent, out) {
  const attrs = Object.entries(el.attrs || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => ` ${k}="${escapeXML(v)}"`).join('');
  if (!el.children?.length) { out.push(`${indent}<${el.name}${attrs} />`); return; }
  out.push(`${indent}<${el.name}${attrs}>`); for (const child of el.children) writeElement(child, `${indent}\t`, out); out.push(`${indent}</${el.name}>`);
}
const plain = (el) => ({ name: el.name, attrs: { ...el.attrs }, children: (el.children || []).map(plain) });

// mod = { attrs (of <wiidisc>), game, idAttrs, regions[], extra[] (other elements),
//         sections[{ name, attrs, options[{ attrs, choices[{ attrs, patches[{ id, attrs, params[] }] }] }] }],
//         patches[{ attrs (id, root…), items[{ tag, attrs, children, source? }] }] }
// `source` of an item is the file or folder on this computer that an export copies. It is not in the XML.
export const ITEM_TAGS = ['file', 'folder', 'memory', 'savegame'];
/** What the kinds of a patch's rows are called. */
export const ITEM_WORDS = { file: 'File', folder: 'Folder', memory: 'Memory', savegame: 'Save game' };

export function readMod(text) {
  const disc = parseXML(text).children.find((c) => c.name === 'wiidisc'); if (!disc) throw new Error('This is not a Riivolution XML (it has no <wiidisc>)');
  const mod = { attrs: { ...disc.attrs }, game: '', regions: [], idAttrs: {}, sections: [], patches: [], extra: [] };
  const of = (el, name) => el.children.filter((c) => c.name === name), rest = (el, name) => el.children.filter((c) => c.name !== name).map(plain);
  for (const el of disc.children) {
    if (el.name === 'id') { const { game = '', ...others } = el.attrs; mod.game = game; mod.idAttrs = others; mod.regions = of(el, 'region').map((c) => c.attrs.type).filter(Boolean); mod.idExtra = rest(el, 'region'); }
    else if (el.name === 'options') for (const s of el.children) {
      if (s.name !== 'section') { mod.extra.push({ where: 'options', el: plain(s) }); continue; }
      const { name = '', ...attrs } = s.attrs;
      mod.sections.push({ name, attrs, extra: rest(s, 'option'), options: of(s, 'option').map((o) => ({ attrs: { ...o.attrs }, extra: rest(o, 'choice'), choices: of(o, 'choice').map((c) => ({ attrs: { ...c.attrs }, extra: rest(c, 'patch'), patches: of(c, 'patch').map((p) => { const { id = '', ...others } = p.attrs; return { id, attrs: others, params: of(p, 'param').map((x) => ({ ...x.attrs })) }; }) })) })) });
    }
    else if (el.name === 'patch') mod.patches.push({ attrs: { ...el.attrs }, items: el.children.map((c) => ({ tag: c.name, attrs: { ...c.attrs }, children: c.children.map(plain) })) });
    else mod.extra.push({ where: 'wiidisc', el: plain(el) });
  }
  return mod;
}
export function writeMod(mod) {
  const el = (name, attrs, children = []) => ({ name, attrs, children }), children = [], extra = (where) => (mod.extra || []).filter((x) => x.where === where).map((x) => x.el);
  const id = el('id', { game: mod.game, ...mod.idAttrs }, [...(mod.regions || []).map((type) => el('region', { type })), ...(mod.idExtra || [])]); if (mod.game || id.children.length) children.push(id);
  if (mod.sections.length || extra('options').length) children.push(el('options', {}, [...extra('options'), ...mod.sections.map((s) => el('section', { name: s.name, ...s.attrs }, [...s.options.map((o) => el('option', o.attrs, [...o.choices.map((c) => el('choice', c.attrs, [...c.patches.map((p) => el('patch', { id: p.id, ...p.attrs }, (p.params || []).map((a) => el('param', a)))), ...(c.extra || [])])), ...(o.extra || [])])), ...(s.extra || [])]))]));
  for (const p of mod.patches) children.push(el('patch', p.attrs, p.items.map((i) => el(i.tag, i.attrs, i.children || []))));
  children.push(...extra('wiidisc'));
  const out = ['<?xml version="1.0" encoding="UTF-8"?>']; writeElement(el('wiidisc', { version: '1', ...mod.attrs }, children), '', out); return `${out.join('\n')}\n`;
}

/** A name that is safe for ids and folders: "Red Coins!" → "RedCoins". */
export const modSlug = (name) => (String(name).replace(/[^A-Za-z0-9_-]+/g, '') || 'MyMod').slice(0, 40);
const discPath = (p) => `/${String(p).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')}`;
/** A file replaced on the disc, kept in the mod's folder under the same path. Files the disc does not have are added to it. */
export const fileItem = (disc, source = '') => ({ tag: 'file', attrs: { disc: discPath(disc), external: discPath(disc).slice(1), create: 'true' }, source });
export const folderItem = (disc, source = '') => ({ tag: 'folder', attrs: { disc: discPath(disc), external: discPath(disc).slice(1) || '.', recursive: 'true', create: 'true' }, source });
/** The <memory … /> lines the build of the code gives, as rows. */
export const memoryItems = (lines) => parseXML(String(lines || '')).children.filter((c) => c.name === 'memory').map((c) => ({ tag: 'memory', attrs: { ...c.attrs }, ofCode: true }));

/** A new mod: one section with one option that turns everything on. */
export function newMod(name, game = 'smg2', { items = [], regions = [] } = {}) {
  const slug = modSlug(name);
  return { attrs: {}, game: GAMES[game]?.code || '', regions, idAttrs: {}, extra: [], sections: [{ name, attrs: {}, options: [{ attrs: { name: 'Enabled', id: `${slug}Enabled`, default: '1' }, choices: [{ attrs: { name: 'Enabled' }, patches: [{ id: slug, attrs: {}, params: [] }] }] }] }], patches: [{ attrs: { id: slug, root: `/${slug}` }, items }] };
}
/** Gives the mod another name: the ids and the folder made from the old one follow it. */
export function renameMod(mod, from, to) {
  const a = modSlug(from), b = modSlug(to);
  for (const p of mod.patches) { if (p.attrs.root === `/${a}`) p.attrs.root = `/${b}`; if (p.attrs.id === a) renamePatch(mod, p, b); }
  for (const s of mod.sections) { if (s.name === from) s.name = to; for (const o of s.options) if (o.attrs.id === `${a}Enabled`) o.attrs.id = `${b}Enabled`; }
}
/** Gives a patch another id, also where the choices name it. */
export function renamePatch(mod, patch, id) { const old = patch.attrs.id; patch.attrs.id = id; for (const s of mod.sections) for (const o of s.options) for (const c of o.choices) for (const r of c.patches) if (r.id === old) r.id = id; }

/** Where the file of a row is, counted from the root of the SD card. Null: it needs none. */
export function placeOf(mod, patch, item) {
  const ext = String((item.tag === 'memory' ? item.attrs.valuefile : item.attrs.external) || '').replace(/\\/g, '/'); if (!ext) return null; if (ext.startsWith('/')) return ext.replace(/^\/+/, '');
  const root = String(patch.attrs.root ?? mod.attrs.root ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''), rest = ext.replace(/^\.\/?/, ''); return [root, rest].filter(Boolean).join('/');
}

/** What stops the mod from loading or working. */
export function checkMod(mod) {
  const out = [], ids = new Set(mod.patches.map((p) => p.attrs.id)), codes = Object.values(GAMES).map((g) => g.code), all = mod.patches.flatMap((p) => p.items);
  if (!mod.game) out.push(`Set the game ID (${codes[0]} for Super Mario Galaxy, ${codes[1]} for Super Mario Galaxy 2).`); else if (!codes.some((c) => mod.game.startsWith(c))) out.push(`${mod.game} is not a Super Mario Galaxy game: use ${codes[0]} or ${codes[1]}.`);
  if (all.some((i) => i.ofCode) && mod.regions.length !== 1) out.push('The code of the mod is made for one region: keep the mod to that region, or the others crash.');
  if (!mod.sections.length) out.push('Add a section with at least one option, or the mod cannot be turned on.');
  mod.patches.forEach((p, i) => {
    const id = p.attrs.id; if (!id) out.push(`Patch ${i + 1} has no ID.`); else if (mod.patches.findIndex((q) => q.attrs.id === id) !== i) out.push(`Two patches use the ID "${id}".`);
    if (id && !mod.sections.some((s) => s.options.some((o) => o.choices.some((c) => c.patches.some((r) => r.id === id)))) && mod.sections.length) out.push(`No choice applies the patch "${id}".`);
    for (const x of p.items) {
      if ((x.tag === 'file' || x.tag === 'folder') && !x.attrs.external) out.push(`A ${x.tag} of "${id}" has no path in the mod folder.`);
      if (x.tag === 'file' && !x.attrs.disc && !x.attrs.offset) out.push(`A file of "${id}" has no disc path.`);
      if (x.tag === 'memory' && !x.attrs.offset && !x.attrs.search && !x.attrs.ocarina) out.push(`A memory patch of "${id}" has no address.`);
      if (x.tag === 'memory' && !x.attrs.value && !x.attrs.valuefile) out.push(`A memory patch of "${id}" has no value.`);
      if (x.tag === 'memory' && x.attrs.value && (!/^(0x)?[0-9a-f]+$/i.test(x.attrs.value) || x.attrs.value.replace(/^0x/i, '').length % 2)) out.push(`The value of a memory patch of "${id}" must be hexadecimal, two digits for each byte.`);
    }
  });
  for (const s of mod.sections) { if (!s.options.length) out.push(`The section "${s.name}" has no option.`); for (const o of s.options) {
    if (!o.attrs.name) out.push(`An option of "${s.name}" has no name.`); if (!o.choices.length) out.push(`Option "${o.attrs.name}" has no choice.`);
    for (const c of o.choices) for (const p of c.patches) if (!ids.has(p.id)) out.push(`Option "${o.attrs.name}" uses the missing patch "${p.id}".`);
  } }
  return [...new Set(out)];
}

/** The small file Dolphin lists like a game: it starts the game with every option on its first choice. */
export const dolphinLauncher = (mod, { name, baseFile, sdRoot, xmlPath }) => ({
  type: 'dolphin-game-mod-descriptor', version: 1, 'base-file': baseFile, 'display-name': name,
  riivolution: { patches: [{ xml: xmlPath, root: sdRoot, options: mod.sections.flatMap((s) => s.options.map((o) => ({ ...(o.attrs.id ? { 'option-id': o.attrs.id } : {}), 'section-name': s.name, 'option-name': o.attrs.name, choice: 1 }))) }] },
});
