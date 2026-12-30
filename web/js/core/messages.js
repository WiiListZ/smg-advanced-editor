// Everything characters say, message by message: finding them in every text file of a language,
// adding, removing and renaming them, and the conversations that connect them.
import { listLanguages, messageFolder } from './names.js';
import { newRow } from '../formats/bcsv.js';
import { parseMSBF, buildMSBF, flowOfBMG, putFlowInBMG, cloneFlow, removeNode } from '../formats/flow.js';
import { buildText } from '../formats/text.js';
import { parseRARC } from '../formats/rarc.js';
import { Archive } from './game.js';

const base = (p) => p.split('/').pop().replace(/\.\w+$/, '');
/** Settings of a message: where each is in its attributes. */
const WHERE = { msbt: { voice: [0, 1], camera: [1, 1], talk: [2, 1], balloon: [3, 1], cameraSet: [4, 2], area: [6, 1] }, bmg: { cameraSet: [0, 2], voice: [2, 1], camera: [3, 1], talk: [4, 1], balloon: [5, 1], area: [6, 1], read: [7, 1] } };
export const TALK_TYPES = { bmg: [[0, 'Talk', 'Mario talks to the character with A.'], [1, 'Short remark', 'A small balloon that opens by itself when Mario is near.'], [2, 'Event', 'Starts by itself and stops Mario, the first time.'], [3, 'Long remark', 'Like a short remark, together with other characters.'], [4, 'Starts a conversation', 'Not shown: the conversation goes straight to what comes after it.'], [5, 'Nothing', '']] };
TALK_TYPES.msbt = TALK_TYPES.bmg.slice(0, 4);
export const BALLOONS = { bmg: [[0, 'Speech balloon'], [2, 'Balloon that calls'], [3, 'Fixed on the screen'], [4, 'Sign'], [5, 'Plain window'], [6, 'Picture only']], msbt: [[0, 'Speech balloon'], [1, 'Balloon that calls'], [2, 'Fixed on the screen'], [3, 'Sign'], [4, 'Picture only'], [5, 'Storybook, first page'], [7, 'Storybook'], [8, 'Text of the menus']] };
export const CAMERAS = [[0, 'Normal'], [1, 'Stays as it is'], [2, 'Camera of its own']];
/** Is this text said in a balloon? The others belong to menus, books and screens. */
export const isSpoken = (name) => /\d{3}$/.test(name) && !/^(PictureBook|StaffList|System_|2PGuidance|Layout_|GalaxyName|ScenarioName|WorldName)/i.test(name);
export const hasSetting = (kind, key) => key in WHERE[kind];
export function readSetting(message, kind, key) { const a = message.attributes, w = WHERE[kind]?.[key]; if (!a || !w || w[0] + w[1] > a.length) return null; return w[1] === 2 ? (a[w[0]] << 8) | a[w[0] + 1] : a[w[0]]; }
export function withSetting(message, kind, key, value) { const a = message.attributes.slice(), [at, n] = WHERE[kind][key]; if (n === 2) { a[at] = (value >> 8) & 255; a[at + 1] = value & 255; } else a[at] = value & 255; return a; }

/** The questions of the game: a question node holds a number of this list, and the two answers are the
 *  messages Select_<name>_Yes and _No, shared by every question with the same number. */
export const QUESTIONS = {
  smg1: ['PenguinRace', 'SwimmingSchool', 'PenguinRace', 'BombTimeAttackLv1', 'PhantomTeresaRacer', 'BombTimeAttackLv2', 'TrialSurfingCoach', 'TrialSurfingHowTo', 'DeathPromenadeTeresaRacer', 'RosettaFinalBattle', 'CometTico', 'TransformTico', 'ChallengeSurfingCoach', 'TicoShopExchange', 'TicoShopWhich', 'KinopioPurple', 'CometTicoTell', 'TrialTamakoroHowTo', 'KnockOnTheDoor'],
  smg2: ['PichanRace', 'TicoShopExchange', 'TicoShopWhich', 'Dreamer', 'SuperDreamer', 'MuimuiPlay', 'ScoreAttackPlay', 'ScoreAttackContinue', 'GliBirdRide', 'TicoFatCoinGive', 'FireWoodBoxPlay', 'GliBirdTutorial', 'LuigiTalkNpc', 'KinopioBank', 'LuckeyRoom', 'MeisterTrade', 'TamakoroTutorial', 'MeisterConfirm'],
};
/** The two answers of every question: [{ name, yes, no }] of { doc, inner, index, kind, message } or null. */
export async function answers(game, lang) {
  const doc = await game.archive(`${messageFolder(game, lang)}/${game.id === 'smg2' ? 'SystemMessage' : 'Message'}.arc`).catch(() => null); if (!doc) return [];
  const by = new Map(readMessages(doc).map((m) => [m.name, { ...m, doc }])); return QUESTIONS[game.id].map((name) => ({ name, yes: by.get(`Select_${name}_Yes`) || null, no: by.get(`Select_${name}_No`) || null }));
}
/** Name of the text of an object with a message number. */
export const talkName = (game, zone, object, id) => (game.id === 'smg2' ? '' : `${zone}_`) + object + String(id).padStart(3, '0');
/** The first message number an object with this name does not use yet, in the text and on the map. */
export function freeTalkId(list, prefix, used) { for (let i = 0; ; i++) { const n = prefix + String(i).padStart(3, '0'); if (!used.has(i) && !list.some((m) => m.name === n || m.name.startsWith(`${n}_`))) return i; } }
/** Where the conversation called `name` starts (a node number, -1 when there is none). */
export function startOf(doc, inner, name) {
  const flow = flowOf(doc, inner); if (!flow) return -1;
  if (flow.kind === 'msbf') return flow.entries.find((e) => e.name === name)?.node ?? -1;
  const m = readMessages(doc).find((x) => x.inner === inner && x.name === name); return m ? flow.nodes.findIndex((n) => n.type === 'message' && n.message === m.index) : -1;
}
/** The nodes that can follow `start`, in the order they are met. */
export function reach(flow, start) { const out = [], seen = new Set(), go = (i) => { if (i < 0 || seen.has(i) || !flow.nodes[i]) return; seen.add(i); out.push(i); for (const t of waysOf(flow.nodes[i])) go(t); }; go(start); return out; }
/** The text archives of a language: [{ path, section }]. */
export async function textFiles(game, lang) {
  const dir = messageFolder(game, lang); if (game.id === 'smg1') return [{ path: `${dir}/Message.arc`, section: '' }];
  return (await game.list(dir)).filter((f) => /\.arc$/i.test(f.path)).map((f) => ({ path: `${dir}/${f.path}`, section: base(f.path) }));
}
/** The messages of an open archive: [{ inner, kind, index, name, message }]. */
export function readMessages(doc) {
  const out = [], ids = doc.files.find((f) => /messageid\.tbl$/i.test(f.path)), names = new Map(); if (ids) for (const r of doc.table(ids.path).rows) names.set(r.Index, r.MessageId);
  for (const f of doc.files) if (/\.(bmg|msbt)$/i.test(f.path)) { const t = doc.text(f.path); t.messages.forEach((m, i) => out.push({ inner: f.path, kind: t.kind, index: i, name: m.name ?? names.get(i) ?? `#${i}`, message: m })); }
  return out;
}
// ---- Conversations -------------------------------------------------------------------------------------
export const flowFile = (doc, inner) => (/\.bmg$/i.test(inner) ? inner : doc.files.find((f) => /\.msbf$/i.test(f.path) && base(f.path) === base(inner) && f.path.split('/').slice(0, -1).join('/') === inner.split('/').slice(0, -1).join('/'))?.path || null);
const flows = new WeakMap(); // archive → { revision, inner → flow }
/** The conversations of a text file (shared by everyone who asks until the archive changes). */
export function flowOf(doc, inner) {
  let c = flows.get(doc); if (!c || c.revision !== doc.revision) flows.set(doc, c = { revision: doc.revision, by: new Map() });
  if (!c.by.has(inner)) { const f = flowFile(doc, inner); let flow = null; if (f) try { flow = /\.bmg$/i.test(f) ? flowOfBMG(doc.text(f)) : parseMSBF(doc.file(f).data); } catch (e) { console.error(f, e); } c.by.set(inner, flow); }
  return c.by.get(inner);
}
// Other languages hold the same messages and conversations: only the words differ. Whatever changes
// the structure is done in all of them, so the mod works whatever language the console is set to.
const others = new WeakMap(); // archive → the same archive in the other languages
/** Opens the other languages of a text archive. Call it before changing messages. */
export async function openLanguages(game, lang, doc) {
  if (!doc || others.has(doc)) return doc; const from = messageFolder(game, lang), rest = doc.path.slice(from.length), list = []; if (!doc.path.startsWith(from)) return doc;
  for (const l of await listLanguages(game)) if (l !== lang) { const d = await game.archive(messageFolder(game, l) + rest).catch(() => null); if (d) list.push(d); }
  others.set(doc, list); return doc;
}
const alike = (a, b, inner) => { const x = a.text(inner), y = b.text(inner); if (!y || x.messages.length !== y.messages.length) return false; const f = flowOf(a, inner), g = flowOf(b, inner); return (f?.nodes.length ?? -1) === (g?.nodes.length ?? -1) && (x.kind === 'bmg' || x.messages.every((m, i) => m.name === y.messages[i].name)); };
/** The archives a change goes to: this one and the same one in the other languages. */
export const languagesOf = (doc, inner) => [doc, ...(others.get(doc) || []).filter((d) => alike(doc, d, inner))];
function openWork(doc, inner) {
  const t = doc.text(inner), ids = t.kind === 'bmg' ? doc.files.find((f) => /messageid\.tbl$/i.test(f.path)) : null, table = ids && doc.table(ids.path), now = flowOf(doc, inner), path = flowFile(doc, inner);
  const byName = (a, b) => (a.MessageId < b.MessageId ? -1 : a.MessageId > b.MessageId ? 1 : 0), rowOf = (i) => table?.rows.find((r) => r.Index === i);
  const work = {
    kind: t.kind, messages: t.messages, flowChanged: false, flow: now ? cloneFlow(now) : { kind: 'msbf', header: HEADER.slice(), nodes: [], entries: [], groups: 59 },
    nameOf: (i) => (table ? rowOf(i)?.MessageId : t.messages[i]?.name) ?? '', find: (name) => (table ? table.rows.find((r) => r.MessageId === name)?.Index ?? -1 : t.messages.findIndex((m) => m.name === name)),
    add(name, text = '', like = null) {
      if (work.find(name) >= 0) throw new Error(`There is already a message called ${name}`);
      const attributes = like?.attributes ? like.attributes.slice() : new Uint8Array(t.messages[0]?.attributes?.length ?? (t.kind === 'msbt' ? 12 : 8)), i = t.messages.length; if (!like && attributes.length > 6) attributes[6] = 255; if (attributes.length > 7) attributes[7] = 255; // no area, and no place of its own in the save file
      t.messages.push(table ? { text, attributes } : { name, text, attributes }); if (table) { table.rows.push(newRow(table, { MessageId: name, Index: i })); table.rows.sort(byName); } return i;
    },
    rename(i, name) { if (work.find(name) >= 0) throw new Error(`There is already a message called ${name}`); if (table) { rowOf(i).MessageId = name; table.rows.sort(byName); } else t.messages[i].name = name; },
    remove(i) { t.messages.splice(i, 1); if (table) { table.rows = table.rows.filter((r) => r.Index !== i); for (const r of table.rows) if (r.Index > i) r.Index--; } for (const n of work.flow.nodes) if (n.type === 'message' && n.message > i) { n.message--; work.flowChanged = true; } },
  };
  const write = () => { if (!work.flowChanged) return; if (t.kind === 'bmg') { const copy = { ...t, sections: t.sections.map((x) => ({ ...x })) }; putFlowInBMG(copy, work.flow); doc.setFile(inner, buildText(copy)); } else doc.setFile(path || inner.replace(/\.msbt$/i, '.msbf'), buildMSBF(work.flow)); };
  return { work, write, targets: [doc, t, ...(table ? [table] : [])] };
}
/** Changes messages and conversations of a text file, in every language, in a single undo step. fn is
 *  called once per language with { kind, messages, flow, nameOf(i), find(name), add(name, text, like),
 *  rename(i, name), remove(i) } and returns the result; changes made to `flow` are written when it sets
 *  `flowChanged`. */
export function change(game, doc, inner, label, fn, merge) {
  const all = languagesOf(doc, inner).map((d) => openWork(d, inner)); let result;
  game.edit(label, all.flatMap((x) => x.targets), () => { all.forEach((x, i) => { const r = fn(x.work); x.write(); if (!i) result = r; }); }, merge); return result;
}
/** Changes one message in every language; `own`: only in this one. */
export function changeMessage(game, doc, inner, index, label, fn, merge, own = false) { const list = (own ? [doc] : languagesOf(doc, inner)).map((d) => d.text(inner)); game.edit(label, list, () => { for (const t of list) fn(t.messages[index]); }, merge); }
export const editFlow = (game, doc, inner, label, fn, merge) => change(game, doc, inner, label, (w) => { w.flowChanged = true; return fn(w.flow, w); }, merge);
const HEADER = Uint8Array.from([0x4d, 0x73, 0x67, 0x46, 0x6c, 0x77, 0x42, 0x6e, 0xfe, 0xff, 0, 0, 1, 3, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const waysOf = (n) => (n.type === 'branch' ? [n.yes, n.no, ...(n.more || [])] : [n.next]);
/** Every node connected with one of `start`, in both directions. */
export function component(flow, start) {
  const back = flow.nodes.map(() => []); flow.nodes.forEach((n, i) => waysOf(n).forEach((t) => { if (t >= 0) back[t]?.push(i); }));
  const seen = new Set(), todo = [...start]; while (todo.length) { const i = todo.pop(); if (seen.has(i) || !flow.nodes[i]) continue; seen.add(i); for (const t of [...waysOf(flow.nodes[i]), ...back[i]]) if (t >= 0 && !seen.has(t)) todo.push(t); }
  return [...seen].sort((a, b) => a - b);
}
/** Columns and rows for the nodes of a conversation: a node comes after everything that leads to it, as far as loops allow. */
export function layout(flow, nodes, roots) {
  const inside = new Set(nodes), depth = new Map(), state = new Map(), order = [];
  const visit = (i) => { state.set(i, 1); for (const t of waysOf(flow.nodes[i])) if (inside.has(t) && !state.has(t)) visit(t); state.set(i, 2); order.unshift(i); };
  const starts = [...roots.filter((r) => inside.has(r)), ...nodes.filter((i) => !nodes.some((k) => k !== i && waysOf(flow.nodes[k]).includes(i))), ...nodes]; for (const r of starts) if (!state.has(r)) visit(r);
  const place = new Map(order.map((n, i) => [n, i])); for (const i of order) { const d = depth.get(i) ?? 0; depth.set(i, d); for (const t of waysOf(flow.nodes[i])) if (inside.has(t) && place.get(t) > place.get(i)) depth.set(t, Math.max(depth.get(t) ?? 0, d + 1)); }
  const at = new Map(), used = []; // row: the first free one at or below the parent's
  const parents = new Map(); for (const i of order) waysOf(flow.nodes[i]).forEach((t, k) => { if (inside.has(t) && !parents.has(t) && place.get(t) > place.get(i)) parents.set(t, [i, k]); });
  for (const i of order) { const c = depth.get(i), p = parents.get(i), want = p ? (at.get(p[0])?.row ?? 0) + p[1] : 0; used[c] ??= new Set(); let r = want; while (used[c].has(r)) r++; used[c].add(r); at.set(i, { col: c, row: r }); }
  return at;
}
// ---- Changing messages -----------------------------------------------------------------------------------
export const addMessage = (game, doc, inner, name, text = '', like = null) => change(game, doc, inner, `New message ${name}`, (w) => w.add(name, text, like));
export const renameMessage = (game, doc, inner, index, name) => change(game, doc, inner, 'Rename a message', (w) => {
  const old = w.nameOf(index);
  w.rename(index, name);
  if (w.flow?.kind === 'msbf' && w.flow.entries?.length) {
    const exact = w.flow.entries.find((e) => e.name === old);
    if (exact && !w.flow.entries.some((e) => e.name === name)) { exact.name = name; w.flowChanged = true; }
  }
});
/** Deletes a message, and the steps of the conversations that show it. */
export const removeMessage = (game, doc, inner, index) => change(game, doc, inner, 'Delete a message', (w) => { for (let i = w.flow.nodes.length - 1; i >= 0; i--) if (w.flow.nodes[i].type === 'message' && w.flow.nodes[i].message === index) { removeNode(w.flow, i); w.flowChanged = true; } w.remove(index); });
/** A free name for one more message of a conversation. */
export function nextName(w, talk) { if (w.kind === 'msbt') for (let i = 0; ; i++) { const n = `${talk}_Flow${String(i).padStart(3, '0')}`; if (w.find(n) < 0) return n; } const base = talk.replace(/\d+$/, ''); for (let i = 0; ; i++) { const n = base + String(i).padStart(3, '0'); if (w.find(n) < 0) return n; } }
/** Turns a message shown by itself into a conversation, so that more can follow. Returns its node. */
export function beginFlow(w, talk) {
  const f = w.flow, node = (message) => ({ type: 'message', group: f.nodes.find((n) => n.type === 'message')?.group ?? 0, message, next: -1, nextGroup: w.kind === 'bmg' ? 0xff00 : undefined }); w.flowChanged = true;
  let m = w.find(talk);
  if (w.kind === 'bmg') { const have = f.nodes.findIndex((n) => n.type === 'message' && n.message === m); if (have >= 0) return have; if (m < 0) m = w.add(talk); f.nodes.push(node(m)); return f.nodes.length - 1; }
  const e = f.entries.find((x) => x.name === talk); if (e) return f.nodes[e.node].next;
  // Galaxy 2 looks for a conversation with the name of the text first; its messages are called _Flow000 and so on.
  if (m < 0) m = w.add(nextName(w, talk)); else w.rename(m, nextName(w, talk));
  f.nodes.push({ type: 'entry', next: f.nodes.length + 1 }, node(m)); f.entries.push({ name: talk, node: f.nodes.length - 2 }); return f.nodes.length - 1;
}
/** Adds a step after a node: a message, a question ('branch') or something that happens ('event'). `way` is the property that leads there. */
export function addStep(w, talk, after, way, type, values = {}) {
  const f = w.flow, from = f.nodes[after], old = from ? from[way] ?? -1 : -1; w.flowChanged = true; let n;
  if (type === 'message') { const like = from?.type === 'message' ? w.messages[from.message] : w.messages.find((x, i) => w.nameOf(i).startsWith(talk)); n = { type, group: f.nodes.find((x) => x.type === 'message')?.group ?? 0, message: values.message ?? w.add(nextName(w, talk), values.text || '', like), next: old, nextGroup: w.kind === 'bmg' ? (old < 0 ? 0xff00 : 0) : undefined }; }
  else if (type === 'branch') n = { type, condition: 0, arg: 0, yes: old, no: -1, more: [], ...values }; else n = { type, event: 2, arg: 0, next: old, ...values };
  f.nodes.push(n); const at = f.nodes.length - 1; if (from) from[way] = at; if (from?.nextGroup !== undefined && way === 'next') from.nextGroup = 0; return at;
}
/** A text archive for a zone that has none (Galaxy 2), in every language. */
export async function createTextFile(game, lang, zone, others_ = true) {
  const dir = messageFolder(game, lang), path = `${dir}/${zone}.arc`; if (await game.archive(path)) return path;
  if (others_) for (const l of await listLanguages(game)) if (l !== lang) await createTextFile(game, l, zone, false).catch(() => null);
  for (const f of await textFiles(game, lang)) { const doc = await game.peek(f.path), t = doc?.files.find((x) => x.path === `${f.section}.msbt`); if (!t || doc.files.length > 2) continue;
    const arc = parseRARC(await game.read(f.path)); arc.files = arc.files.filter((x) => /\.msbt$/i.test(x.path)).slice(0, 1); arc.files[0].path = `${zone}.msbt`; arc.root = zone; const made = new Archive(game, path, arc), text = made.text(`${zone}.msbt`); game.docs.set(path.toLowerCase(), made); game.edit(`Text of ${zone}`, [made, text], () => { text.messages = []; }); return path; }
  throw new Error('No text file to copy the format from');
}
