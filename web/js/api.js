// The calls to the local server: files on disk, Windows dialogs, mods, Dolphin and Syati.
const token = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('t') || '';
const headers = { 'x-token': token };
let backupOp = null;
/** Groups every write, copy or delete inside `fn` into one named backup. */
export async function withBackup(label, fn) {
  if (backupOp) return fn();
  backupOp = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, label };
  try { return await fn(); } finally { backupOp = null; }
}
async function call(route, options = {}) {
  let res;
  const extra = backupOp && options.method === 'POST' ? { 'x-backup-id': backupOp.id, 'x-backup-label': encodeURIComponent(backupOp.label) } : {};
  try { res = await fetch(`/api/${route}`, { ...options, headers: { ...headers, ...extra, ...options.headers } }); } catch { throw new Error('The editor\'s local server is not answering'); }
  if (!res.ok) { const e = await res.json().catch(() => null); throw new Error(e?.error || `HTTP ${res.status}`); }
  return res;
}
const get = async (route) => (await call(route)).json();
const post = async (route, body = {}) => (await call(route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const q = encodeURIComponent;

/** The disk as the game reader wants it. */
export const disk = {
  async read(path) { const res = await call(`read?path=${q(path)}`); return res.status === 204 ? null : new Uint8Array(await res.arrayBuffer()); },
  /** Only the beginning of a file. */
  async head(path, bytes) { const res = await call(`read?path=${q(path)}&first=${bytes}`); return res.status === 204 ? null : new Uint8Array(await res.arrayBuffer()); },
  async write(path, data) { await call(`write?path=${q(path)}`, { method: 'POST', body: data }); },
  async list(path, deep = false) { return get(`list?path=${q(path)}${deep ? '&deep=1' : ''}`); },
  async remove(path) { await post(`delete?path=${q(path)}`); },
  async copy(from, to) { await post('copy', { from, to }); },
  async same(pairs) { return (await post('same', { pairs })).same; },
};
export const api = {
  /** Opens a galaxy in a window of its own, or brings the one that has it to the front; without a stage, the main window. */
  openWindow: (o) => post('window', o), socket: (id) => new WebSocket(`ws://${location.host}/news?t=${q(token)}&id=${q(id)}`),
  info: () => get('info'), settings: () => get('settings'), saveSettings: (patch) => post('settings', patch),
  /** Automatic backups of everything the editor writes over or deletes. */
  backups: () => get('backups'), restoreBackup: (id, files = null) => post('backup-restore', { id, files }), deleteBackup: (id) => post('backup-delete', { id }), clearBackups: () => post('backups-clear'),
  /** New versions. checkUpdates: { supported, available, version, title, notes, url }; downloadUpdate and updateProgress: { phase, received, total, error }. Notes: of the version installed from here, and of the running one. */
  checkUpdates: () => get('updates'), downloadUpdate: () => post('updates'), updateProgress: () => get('update-progress'), applyUpdate: () => post('update-apply'), installedNotes: () => get('release-notes'), markNotesShown: () => post('release-notes'), versionNotes: () => get('version-notes'),
  exists: async (path) => (await get(`exists?path=${q(path)}`)).exists,
  /** Files and folders opened by themselves: [{ path, dir, files }]. They can be saved from now on. */
  openPaths: (paths) => post('open-paths', { paths }), findDropped: async (list) => (await post('find-dropped', { list })).paths,
  fileTypes: () => get('file-types'), setFileTypes: (on, all = false) => post('file-types', { on, all }),
  openFile: async (filters, title) => (await post('open-dialog', { filters, title })).path,
  openFiles: async (filters, title) => (await post('open-dialog', { filters, title, many: true })).paths,
  saveFile: async (name, filters, title) => (await post('save-dialog', { name, filters, title })).path,
  pickFolder: async (title, initial = '', write = false) => (await post('folder-dialog', { title, initial, write })).path,
  reveal: (path) => post('reveal', { path }), openUrl: (url) => post('open-url', { url }), copy: (from, to) => post('copy', { from, to }), makeFolder: (path) => post('make-folder', { path }), same: async (pairs) => (await post('same', { pairs })).same,
  createMod: (path, info) => post('create-mod', { path, info }), openMod: (path) => post('open-mod', { path }), openXml: (path, places = []) => post('open-xml', { path, places }), exportMod: (o) => post('export-mod', o), play: (o) => post('play', o),
  /** Mods as one file. packMod writes all of a mod; unpackMod makes a folder of an archive on the disk, or of its bytes. unpacked: that folder goes among the mods (its new path), or away. */
  packMod: (path, to, replace = false) => post('pack-mod', { path, to, replace }), trashMod: (path) => post('trash-mod', { path }),
  unpackMod: async ({ file = '', name = '', data = null }, into) => (await call(`unpack-mod?into=${q(into)}${file ? `&file=${q(file)}` : `&name=${q(name)}`}`, { method: 'POST', body: data })).json(), unpacked: async (path, keep) => (await post('unpacked', { path, keep })).path,
  preview: async (name) => { const r = await call(`preview?name=${q(name)}`); return r.status === 204 ? null : r.blob(); }, savePreview: (name, blob) => call(`preview?name=${q(name)}`, { method: 'POST', body: blob }), clearPreviews: () => post('clear-previews'),
  discordActivity: (activity) => post('discord-activity', activity),
  closeDiscordActivity(id) { void fetch('/api/discord-activity', { method: 'DELETE', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ id }), keepalive: true }).catch(() => {}); },
  /** What the player does in a running Dolphin: { state, game, now, takes }. */
  recorder: (keep = false) => get(keep ? 'recorder?keep=1' : 'recorder'),
  /** One recording: { about, anims, seen (15 numbers for a frame), anim (2 for a frame), pad (the file, or null) }. */
  async recorderTake(id) { const b = await (await call(`recorder-take?id=${id}`)).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = (n + 7) & ~3, next = at + h.seen * 4; return { about: h.about, anims: h.anims, seen: new Float32Array(b, at, h.seen), anim: new Int32Array(b, next, h.anim), pad: h.pad ? new Uint8Array(b, next + h.anim * 4, h.pad) : null }; },
  objectDocs: () => get('object-docs'), saveObjectDocs: (docs) => post('object-docs', docs),
  objectDb: (sync = false) => get(`object-db${sync ? '?sync=1' : ''}`),
  ides: () => get('ides'), openIde: (o) => post('open-ide', o),
  syati: { status: (o) => post('syati-status', o), modules: (modules) => post('syati-modules', { modules }), within: (places) => post('syati-within', { places }), toggle: (o) => post('syati-toggle', o), create: (o) => post('syati-create', o), install: (source, to) => post('syati-install', { source, to }), setup: (folder) => post('syati-setup', { folder }), library: (sync = false) => get(`syati-library${sync ? '?sync=1' : ''}`), libraries: (folders = null) => (folders ? post('syati-libraries', { folders }) : get('syati-libraries')), addresses: (folder, names) => post('syati-addresses', { folder, names }), getNames: () => post('syati-names'), names: async (folder, region) => (await call(`syati-names?folder=${q(folder)}&region=${region}`)).text(), headers: (folder) => get(`syati-headers?folder=${q(folder)}`), getHeaders: () => post('syati-headers'), newer: (folder, again = false) => get(`syati-newer?folder=${q(folder)}${again ? '&again=1' : ''}`), update: (folder) => post('syati-newer', { folder }), sources: (path) => post('syati-sources', { path }), build: (o) => post('syati-build', o) },
  gle: { status: () => get('gle'), fetch: (file = null) => post('gle', { file }) },
};
