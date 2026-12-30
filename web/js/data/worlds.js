// How the galaxies are grouped in each game: worlds in Galaxy 2 (written in GalaxyInfo), domes in
// Galaxy 1 (fixed in the game's code). Names are the ones on screen in the English versions.
export const WORLDS_2 = [[1, 'World 1', 'MiniWorld01'], [2, 'World 2', 'MiniWorld02'], [3, 'World 3', 'MiniWorld03'], [4, 'World 4', 'MiniWorld04'], [5, 'World 5', 'MiniWorld05'], [6, 'World 6', 'MiniWorld06'], [7, 'World S', 'MiniWorld07'], [8, 'World maps', null], [9, 'Other scenes', null], [10, 'Other scenes', null]];
export const DOMES_1 = [
  ['Gateway', ['HeavensDoorGalaxy']],
  ['Terrace', ['EggStarGalaxy', 'HoneyBeeKingdomGalaxy', 'SurfingLv1Galaxy', 'FlipPanelExGalaxy', 'TriLegLv1Galaxy', 'BeltConveyerExGalaxy']],
  ['Fountain', ['StarDustGalaxy', 'TamakoroExLv1Galaxy', 'BreakDownPlanetGalaxy', 'BattleShipGalaxy', 'KoopaBattleVs1Galaxy', 'CocoonExGalaxy']],
  ['Kitchen', ['HeavenlyBeachGalaxy', 'CubeBubbleExLv1Galaxy', 'OceanFloaterLandGalaxy', 'PhantomGalaxy', 'KoopaJrShipLv1Galaxy', 'TearDropGalaxy']],
  ['Bedroom', ['CosmosGardenGalaxy', 'IceVolcanoGalaxy', 'SandClockGalaxy', 'HoneyBeeExGalaxy', 'KoopaBattleVs2Galaxy', 'FishTunnelGalaxy']],
  ['Engine Room', ['ReverseKingdomGalaxy', 'OceanRingGalaxy', 'FactoryGalaxy', 'SkullSharkGalaxy', 'FloaterOtaKingGalaxy', 'TransformationExGalaxy']],
  ['Garden', ['OceanPhantomCaveGalaxy', 'CannonFleetGalaxy', 'HellProminenceGalaxy', 'DarkRoomGalaxy', 'SnowCapsuleGalaxy']],
  ['Trials', ['SurfingLv2Galaxy', 'TamakoroExLv2Galaxy', 'CubeBubbleExLv2Galaxy']],
  ['Center of the universe', ['KoopaBattleVs3Galaxy', 'PeachCastleFinalGalaxy']],
];
export const NO_GROUP = 'Other scenes';
/** [{ id, name, icon, galaxies: [name] }] in the order of the game. worldOf(name) → number of its world; titleOf(number) → the name of a world. */
export function groupGalaxies(gameId, names, worldOf, titleOf = null) {
  const groups = [];
  const add = (name, icon) => { let g = groups.find((x) => x.name === name); if (!g) groups.push((g = { id: name, name, icon, galaxies: [] })); return g; };
  if (gameId === 'smg2') { for (const [no, label, icon] of WORLDS_2) for (const n of names) if (worldOf(n) === no) add(label, icon).galaxies.push(n); }
  else for (const [label, list] of DOMES_1) for (const n of list) if (names.includes(n)) add(label, `Mini${list[0]}`).galaxies.push(n);
  if (gameId === 'smg2' && titleOf) for (const g of groups) { const w = WORLDS_2.find(([no, label]) => label === g.id && no < 8); if (w) g.name = titleOf(w[0]); }
  const placed = new Set(groups.flatMap((g) => g.galaxies)), rest = names.filter((n) => !placed.has(n));
  if (rest.length) add(NO_GROUP, null).galaxies.push(...rest);
  return groups;
}
export const miniatureOf = (galaxy) => `Mini${({ VsKoopaLv1Galaxy: 'KoopaCastleGalaxy', VsKoopaGravityGalaxy: 'KoopaCastleGalaxy', VsKoopaJrLv1Galaxy: 'KoopaJrCastleGalaxy', KoopaJrLv2Galaxy: 'KoopaJrCastleGalaxy', VsKoopaJrLv3Galaxy: 'KoopaJrCastleGalaxy', KoopaBattleVs1Galaxy: 'KoopaGalaxy', KoopaBattleVs2Galaxy: 'KoopaGalaxy', KoopaBattleVs3Galaxy: 'KoopaGalaxy' })[galaxy] || galaxy}`;
