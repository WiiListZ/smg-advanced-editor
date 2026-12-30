// Characters that cannot be without words. Each of them has a text wherever the game places it, and takes for
// granted that there is one: placed with none, it reads the text from nowhere, frame after frame, and a console stops.
import { listLanguages, messageFolder, pickLanguage } from './names.js';
import { change, createTextFile, freeTalkId, openLanguages, readMessages, talkName } from './messages.js';

const SPEAKERS = {
  smg1: new Set('Butler ButlerExplain ButlerMap Caretaker HoneyBee HoneyQueen Kinopio LuigiEvent LuigiNPC Peach Penguin PenguinCoach PenguinMaster PenguinRacer PenguinRacerLeader PenguinSkater PenguinStudent Rabbit Rosetta RosettaReading SignBoard TeresaRacer Tico TicoComet TrickRabbit TrickRabbitFreeRun'.split(' ')),
  smg2: new Set('BombHeiRed CareTakerHunter Caretaker HoneyBee HoneyQueen LuigiTalkNpc Monte Penguin PenguinCoach PenguinMaster PichanRacer Rosetta SignBoard TicoBig TrickRabbit'.split(' ')),
};
export const FIRST_WORDS = 'Hello!';
export const mustSpeak = (gameId, name) => !!SPEAKERS[gameId]?.has(name);
/** Things of a galaxy that must have words and have none. */
export const speechless = (gameId, items) => items.filter((i) => i.kind === 'object' && i.row.MessageId === -1 && mustSpeak(gameId, i.row.name));

/** Gives things of a galaxy ({ zone, table, row }) a text each, in every language, as one step to undo. since: a step before, that
 *  becomes one with this when nothing else was done in between. Returns where the texts are: [{ path, name }]. */
export async function giveWords(game, lang, items, text = FIRST_WORDS, { since, label = 'Give a character its words' } = /** @type {any} */ ({})) {
  const h = game.history, first = since === undefined ? h.top : since, at = first ? h.undoStack.indexOf(first) + 1 : 0, docs = new Map(), out = []; let steps = since === undefined ? 0 : 1; const count = () => h.undoStack.length - at;
  lang ||= pickLanguage(await listLanguages(game), null); if (!lang) throw new Error('The game has no text to add to');
  for (const zone of new Set(items.map((i) => i.zone.name))) {
    const path = `${messageFolder(game, lang)}/${game.id === 'smg2' ? zone : 'Message'}.arc`; let doc = await game.archive(path).catch(() => null);
    if (!doc) { const before = h.undoStack.length; await createTextFile(game, lang, zone); steps += h.undoStack.length - before; doc = await game.archive(path); } await openLanguages(game, lang, doc); docs.set(zone, doc);
  }
  const alone = count() === steps; // nobody did anything else while the files were opened
  h.join(() => {
    for (const i of items) {
      if (!i.table.rows.includes(i.row)) continue; const zone = i.zone.name, doc = docs.get(zone), inner = doc.files.find((f) => (game.id === 'smg2' ? f.path.toLowerCase().endsWith(`${zone}.msbt`.toLowerCase()) : /\.bmg$/i.test(f.path))).path, prefix = talkName(game, zone, i.row.name, 0).slice(0, -3);
      const used = new Set(i.zone.lists.flatMap((l) => l.table?.rows || []).filter((r) => r.name === i.row.name).map((r) => r.MessageId)), id = i.row.MessageId >= 0 ? i.row.MessageId : freeTalkId(readMessages(doc), prefix, used), name = prefix + String(id).padStart(3, '0');
      change(game, doc, inner, label, (w) => { w.add(name, text); }); game.edit(label, [i.table], () => { i.row.MessageId = id; }); out.push({ path: doc.path, name });
    }
  });
  if (out.length && alone) h.fold(first, since === undefined ? label : h.undoStack[at]?.label || label); return out;
}

/** The characters without words, as a problem that can be mended (see checks.js). name: of the galaxy, when it is not the open one. */
export function speakerProblems(game, stage, { name = '', titleOf = (n) => n, open = async () => stage } = {}) {
  const list = speechless(game.id, stage.items('object')); if (!list.length) return []; const names = [...new Set(list.map((i) => titleOf(i.row.name)))], one = list.length === 1;
  return [{ level: 'error', stops: true, title: `${name ? `${name}: ` : ''}${one ? `${names[0]} has nothing to say` : `${list.length} characters have nothing to say`}`, text: `${one ? '' : `${names.slice(0, 5).join(', ')}${names.length > 5 ? ' and others' : ''}. `}The game looks for the words of ${one ? 'this character' : 'these characters'} as soon as the galaxy opens, and a console stops when there are none.`, items: name ? [] : list, where: 'galaxies',
    fix: { label: `Let ${one ? 'it' : 'them'} say “${FIRST_WORDS}”`, run: async () => giveWords(game, null, speechless(game.id, (await open()).items('object'))) } }];
}
