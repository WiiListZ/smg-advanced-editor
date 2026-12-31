// The objects the open mod adds with Lua scripts: name → { model, title, notes, args: [{ name, value }], off }. off: it does not go into the game, its pack is turned off.
// core/scripts.js keeps this up to date; the 3D view, the lists of objects and the Inspector read it.
export const OWN = new Map();
/** What option `i` of a script's object means, as the other objects' are written in fields.js. */
export function ownArg(name, i) {
  const a = OWN.get(name)?.args[i]; if (!a) return null;
  return [a.name, `Set by the script. When it is -1 the usual value is used: ${typeof a.value === 'boolean' ? (a.value ? 'yes' : 'no') : a.value}.`, typeof a.value === 'boolean' ? [[-1, `Usual (${a.value ? 'yes' : 'no'})`], [1, 'Yes'], [0, 'No']] : undefined];
}
