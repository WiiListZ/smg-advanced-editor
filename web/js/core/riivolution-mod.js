// The Riivolution file of a mod: one <folder> for every top folder it changes, plus the memory
// patches of Syati's loader when the mod has code.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** loose: files at the top of the disc, outside any folder.
 *  prefix: where the files are inside root ("files/" when played from the mod's own folder).
 *  gle: the engine of the mod { patches }. Its saves are of another form, so they are kept beside the mod.
 *  languages: [{ name, patch (memory lines) }] the console cannot be set to, chosen with an option of their own; speak: the one that is
 *  on from the start, counted from 1, or 0 for the language of the console. */
export function buildModXml({ name, id, game, regions = [], root, prefix = root === '/' ? 'files/' : '', folders = [], loose = [], patches = '', gle = null, languages = [], speak = 0 }) {
  const patch = `${id}_files`, tongue = (l) => `${id}_${l.name.toLowerCase().replace(/\W+/g, '_')}`, known = regions.filter((r) => /^[A-Z]$/.test(r));
  return [
    '<wiidisc version="1">', `\t<id game="${game === 'smg1' ? 'RMG' : 'SB4'}">`, ...known.map((r) => `\t\t<region type="${r}"/>`), '\t</id>',
    '\t<options>', `\t\t<section name="${esc(name)}">`, `\t\t\t<option name="${esc(name)}" default="1">`, '\t\t\t\t<choice name="On">', `\t\t\t\t\t<patch id="${esc(patch)}"/>`, '\t\t\t\t</choice>', '\t\t\t</option>',
    ...(languages.length ? [`\t\t\t<option name="Language" default="${speak}">`, ...languages.flatMap((l) => [`\t\t\t\t<choice name="${esc(l.name)}">`, `\t\t\t\t\t<patch id="${esc(tongue(l))}"/>`, '\t\t\t\t</choice>']), '\t\t\t</option>'] : []), '\t\t</section>', '\t</options>',
    `\t<patch id="${esc(patch)}" root="${esc(root)}">`,
    ...folders.map((f) => `\t\t<folder external="${esc(prefix + f)}" disc="/${esc(f)}" recursive="true" create="true"/>`),
    ...loose.map((f) => `\t\t<file external="${esc(prefix + f)}" disc="/${esc(f)}" create="true"/>`),
    ...(gle ? [`\t\t<savegame external="${root === '/' ? '/' : ''}saves" clone="false"/>`] : []),
    ...[gle?.patches, patches].filter(Boolean).join('\n').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^<memory\s[^<>]*\/>$/.test(l)).map((l) => `\t\t${l}`),
    '\t</patch>', ...languages.flatMap((l) => [`\t<patch id="${esc(tongue(l))}">`, ...l.patch.split('\n').map((x) => `\t\t${x}`), '\t</patch>']), '</wiidisc>', '',
  ].join('\n');
}
