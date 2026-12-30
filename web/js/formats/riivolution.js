// Riivolution patch XML (<wiidisc>): the options a player turns on and the files and folders they
// put in place of the disc's. Read to find the files of a mod made with any tool; new files are
// added to the text itself, so comments and everything else stay as they were.
// Format: https://riivolution.github.io/wiki/Patch_Format/
const decode = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
  const k = e.toLowerCase(), known = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[k]; if (known) return known;
  return String.fromCodePoint(k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
});
export const escapeXML = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function parseXML(text) {
  const root = { name: '#root', attrs: {}, children: [] }, stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  for (let m; (m = re.exec(text));) {
    if (m[1]) { while (stack.length > 1 && stack.at(-1).name !== m[1]) stack.pop(); if (stack.length > 1) stack.pop(); } // tolerates unclosed tags
    else if (m[2]) {
      const attrs = {}; for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3]);
      const el = { name: m[2], attrs, children: [], start: m.index, open: m.index + m[0].length, closed: !!m[4] }; stack.at(-1).children.push(el); if (!m[4]) stack.push(el);
    }
  }
  return root;
}
const numberOf = (v) => (/^\d+$/.test(v || '') ? Number(v) : null);
/** { game, regions, root, options: [{ section, option, id, choices, chosen, patches }], patches: [{ id, root, params, items: [{ tag, attrs }], el }] } */
export function parseRiivolution(text) {
  const disc = parseXML(text).children.find((c) => c.name === 'wiidisc'); if (!disc) throw new Error('This is not a Riivolution XML (it has no <wiidisc>)');
  const mod = { game: '', regions: [], root: disc.attrs.root || '', options: [], patches: [] };
  for (const el of disc.children) {
    if (el.name === 'id') { mod.game = el.attrs.game || ''; mod.regions = el.children.filter((c) => c.name === 'region').map((c) => c.attrs.type).filter(Boolean); }
    else if (el.name === 'options') for (const s of el.children.filter((x) => x.name === 'section')) for (const o of s.children.filter((x) => x.name === 'option')) {
      const choices = o.children.filter((c) => c.name === 'choice'), wanted = numberOf(o.attrs.default), chosen = Math.min(choices.length, wanted || 1), choice = choices[chosen - 1];
      mod.options.push({ section: s.attrs.name || '', option: o.attrs.name || '', id: o.attrs.id || '', choices: choices.map((c) => c.attrs.name || ''), chosen, patches: (choice?.children || []).filter((p) => p.name === 'patch').map((p) => ({ id: p.attrs.id || '', params: Object.fromEntries([...o.children, ...p.children].filter((x) => x.name === 'param').map((x) => [x.attrs.name, x.attrs.value])) })) });
    } else if (el.name === 'patch') mod.patches.push({ id: el.attrs.id || '', root: el.attrs.root ?? mod.root, items: el.children.map((c) => ({ tag: c.name, attrs: c.attrs })), el });
  }
  return mod;
}
/** Leaves only one region in the <id> of the file. */
export function keepRegion(text, region) {
  const id = parseXML(text).children.find((c) => c.name === 'wiidisc')?.children.find((c) => c.name === 'id'); if (!id) return text; const own = id.children.filter((c) => c.name === 'region'); if (own.length === 1 && own[0].attrs.type === region) return text;
  const line = `<region type="${region}"/>`; if (id.closed) return `${text.slice(0, id.start)}${text.slice(id.start, id.open).replace(/\s*\/>$/, '>')}${line}</id>${text.slice(id.open)}`;
  const end = text.indexOf('</id', id.open), inside = text.slice(id.open, end).replace(/<region\b[^>]*?(\/>|>\s*<\/region\s*>)[ \t]*(\r?\n)?/gi, '').trim(); return `${text.slice(0, id.open)}${inside}${line}${text.slice(end)}`;
}
/** Adds <file> lines to the patch with this id. */
export const addFiles = (text, patchId, files) => addLines(text, patchId, files.map((f) => `<file disc="${escapeXML(`/${f.disc}`)}" external="${escapeXML(f.external)}" create="true"/>`));
/** Adds tags, each on a line of its own, to the patch with this id. */
export function addLines(text, patchId, tags) {
  const mod = parseRiivolution(text), p = mod.patches.find((x) => x.id === patchId) || mod.patches[0]; if (!p) throw new Error('The XML has no patch to add files to');
  const lines = tags.map((t) => `\t\t${t}\n`).join('');
  if (p.el.closed) { const tag = text.slice(p.el.start, p.el.open).replace(/\s*\/>$/, '>'); return `${text.slice(0, p.el.start)}${tag}\n${lines}\t</patch>${text.slice(p.el.open)}`; }
  const end = text.indexOf('</patch', p.el.open), at = end < 0 ? text.length : text.lastIndexOf('\n', end) + 1 > p.el.open ? text.lastIndexOf('\n', end) + 1 : end;
  return text.slice(0, at) + (at === end ? '\n' : '') + lines + text.slice(at);
}
