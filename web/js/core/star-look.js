// The colour of a Power Star and where a green one is played, as the game works them out. The object does not
// decide: a star takes the colour of the row of the star table that its option 0 names.
/** Objects that show a star of the star table (option 0: its number). */
export const STAR_OBJECT = /^(PowerStar|GreenStar|GrandStar|ExterminationPowerStar|PowerStarAppearPoint)$/;
/** Frame of the star's colour animation → how the editor paints its icon. */
export const STAR_TINT = { 0: '#ffd84a', 1: '#c58a5a', 2: '#5fd35f', 3: '#ff5a4a', 4: '#9aa4b5' };
export const STAR_COLOR_NAME = { 0: 'yellow', 1: 'bronze', 2: 'green', 3: 'red', 4: 'empty' };
// Galaxy 1 has them in its code: the three green stars that open the Trial Galaxies, and the red one of the Gateway.
const FIRST_GAME = { BattleShipGalaxy7: 2, OceanFloaterLandGalaxy2: 2, SandClockGalaxy7: 2, HeavensDoorGalaxy2: 3 };

const rowOf = (rows, no) => rows.find((r) => r.ScenarioNo === no);
/** Is it one of the green stars? Galaxy Level Engine calls them Seeker, whatever their colour is. */
export const isSeeker = (row, engine = false) => row?.PowerStarType === (engine ? 'Seeker' : 'Green');
/** Is it a star that Mario finds inside another one? The green ones and the hidden ones. */
export const isInside = (row, engine = false) => row?.PowerStarType === 'Hidden' || isSeeker(row, engine);
/** 0 yellow, 2 green, 3 red (1 and 4: bronze and empty, which the game picks by itself). rows: ScenarioData. */
export function starColor(game, galaxy, rows, no, engine = false) {
  if (game === 'smg1') return FIRST_GAME[`${galaxy}${no}`] || 0;
  const row = rowOf(rows, no); return engine ? row?.PowerStarColor || 0 : isSeeker(row) ? 2 : 0;
}
/** The star whose layers are shown while this one is played. A green or hidden star shows nothing of its own: the game takes
 *  the first of the normal stars that gives it too, and star 1 when none does. */
export function playedIn(rows, no, engine = false) {
  const row = rowOf(rows, no); if (!isInside(row, engine)) return no; const comet = (i) => !!rowOf(rows, i)?.Comet, normal = rows.filter((r) => r.PowerStarType !== 'Hidden' && (engine || !isSeeker(r))).length, all = Array.from({ length: normal }, (_, i) => i + 1);
  const last = all.filter((i) => !comet(i)).length + (isSeeker(row, engine) && all.some(comet) ? 1 : 0); return all.find((i) => i <= last && rowOf(rows, i)?.PowerStarId >> (no - 1) & 1) || 1;
}
/** Which star has to give a green or hidden one that none gives yet (0: nothing is missing, or nothing can). wish: the one to take if the game would find it there. */
export function hostFor(rows, no, engine = false, wish = 1) {
  const bit = 1 << (no - 1), at = playedIn(rows, no, engine); if (at !== no && rowOf(rows, at)?.PowerStarId & bit) return 0;
  const found = (n) => playedIn(rows.map((r) => (r.ScenarioNo === n ? { ...r, PowerStarId: r.PowerStarId | bit } : r)), no, engine) === n, normal = rows.filter((r) => r.ScenarioNo !== no && !isInside(r, engine)).map((r) => r.ScenarioNo).sort((a, b) => a - b);
  return [wish, ...normal].find((n) => normal.includes(n) && found(n)) || 0;
}
