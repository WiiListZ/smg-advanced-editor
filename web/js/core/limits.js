// How much each game can hold. Galaxy Level Engine is code that goes into a mod, and with it some tables
// of the game can be made longer: those lines of memory are here too.

/** Galaxy 2 keeps a row for each galaxy in two tables made for 64, and the program itself knows 96. Found in
 *  the game: 65 still start (the extra row ends in the mark of the memory after it, which nobody reads), a
 *  66th stops the original one and makes the engine read wrong memory. The screen where a file is chosen
 *  counts too: with the engine it comes on top of the galaxies that are registered. */
const LIMITS = {
  smg1: { stars: 7, menu: 7 },
  smg2: { galaxies: 65, tracks: 100, music: 80, stars: 6, menu: 7 },
  gle: { galaxies: 64, tracks: 100, music: 80, stars: 8, menu: 8 },
  room: { galaxies: 95, tracks: 256, music: 160 },
};
/** What the open game can hold: galaxies, tracks, galaxies with music (rows of StageBgmInfo), stars in a galaxy. engine: Galaxy Level Engine is in the mod, or about to be put in; its tables are made longer when that is needed. */
export const limitsOf = (id, engine = false) => (id !== 'smg2' ? { galaxies: Infinity, tracks: Infinity, ...LIMITS.smg1 } : engine ? { ...LIMITS.gle, ...LIMITS.room } : LIMITS.smg2);
/** The same without the longer tables. */
export const plainLimits = (engine) => (engine ? LIMITS.gle : LIMITS.smg2);

// The two tables of the galaxies: how many rows they have and how many bytes are taken for them. In the
// Korean and Taiwanese versions this part of the program is a little further on. Then the tables of the music:
// one row for each track (100), and one for each galaxy with music (80, of which the disc uses 59).
const LATER = { K: 0x90, W: 0x90 }, line = (at, value, original) => ({ at, text: `<memory offset="0x${at.toString(16).toUpperCase().padStart(8, '0')}" value="${value}" original="${original}" />` });
const ROOM = (region) => { const b = 0x804c8bf0 + (LATER[region] || 0); return [line(b + 0xd8, '38600310', '38600210'), line(b + 0xf0, '38E00060', '38E00040'), line(b + 0xfc, '3BE00060', '3BE00040'), line(b + 0x100, '38600310', '38600210'), line(b + 0x118, '38E00060', '38E00040'), line(0x800838f0, '38602000', '38600C80'), line(0x80089b80, '38601E10', '38600F10'), line(0x80089b98, '38E000A0', '38E00050'), line(0x80089bf4, '2C1E00A0', '2C1E0050')]; };
/** The memory lines that make the tables longer and that these places do not have yet. places: Set of addresses the mod writes to. */
export const roomLines = (region, places = new Set()) => ROOM(region).filter((l) => !places.has(l.at)).map((l) => l.text);
/** Are the tables of the mod made longer? */
export const hasRoom = (places, region) => ROOM(region).every((l) => places.has(l.at));

/** What a file of the player may take on the console, and what a saved value, a galaxy and each of its stars take of it. */
const SAVE = { size: 0xf80, others: 351, value: 4, head: 54, galaxy: 7, star: 6 };
/** The stars all the galaxies together may have. More would not fit in the player's file. values: rows of the table of saved values. */
export const mostStars = (galaxies, values = 0) => Math.max(0, Math.floor((SAVE.size - SAVE.others - values * SAVE.value - SAVE.head - galaxies * SAVE.galaxy) / SAVE.star));
