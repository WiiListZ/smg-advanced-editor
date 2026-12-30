// Which light falls on what. A galaxy's light table names sets of lights; every zone gives numbers to
// the sets it uses, and light areas (LightCtrl…) pick one by its number for whatever is inside them.
export class Lighting {
  constructor(game, stage, table) { this.game = game; this.stage = stage; this.table = table; }
  get rows() { return this.table?.rows || []; }
  /** The list of light numbers of a zone, or null. */
  zoneTable(zone) {
    if (this.game.id === 'smg2') return this.stage.zones.get(zone)?.lights || null;
    const doc = this.table?.doc, f = doc?.files.find((x) => x.path.toLowerCase().endsWith(`light${zone.toLowerCase()}.bcsv`));
    return f ? doc.table(f.path) : null;
  }
  indexOf(name) { return Math.max(0, this.rows.findIndex((r) => r.AreaLightName === name)); }
  nameFor(zone, id) { return this.zoneTable(zone)?.rows.find((r) => r.LightID === id)?.AreaLightName ?? null; }
  /** Row of the light table for a light number of a zone. -1 is the light outside every area. */
  indexFor(zone, id) { const n = this.nameFor(zone, id); return n === null ? this.defaultIndex : this.indexOf(n); }
  get defaultIndex() { const n = this.nameFor(this.stage.name, -1); return n === null ? 0 : this.indexOf(n); }
}
export async function openLighting(game, stage) {
  const doc = await game.archive(game.id === 'smg2' ? 'LightData/LightData.arc' : 'ObjectData/LightData.arc').catch(() => null);
  const f = doc?.files.find((x) => /(^|\/)lightdata\.bcsv$/i.test(x.path)) || doc?.files.find((x) => /\.bcsv$/i.test(x.path));
  return new Lighting(game, stage, f ? doc.table(f.path) : null);
}
// The kind of light an object gets. Galaxy 2 writes it in the object's own archive (InitActor);
// Galaxy 1 has it in the code: characters and the objects below take the strong light.
const STRONG = new Set(('AstroCore BallBeamer Coconut CoconutTree CocoSambo Dossun DrumTrampoline ExterminationPowerStar GCaptureTarget HipDropMoveBlock HipDropSwitch HipDropTimerSwitch HitWallTimerSwitch IceStep ItemBlock JetTurtle Koura KouraShine JumpBranch JumpStand MarioLauncher MeteorStrike MovableArea Note NoteFairy PicketSwitch Picket PowerStar '
  + 'PowerUpBee PowerUpFire PowerUpHopper PowerUpTeresa PowerUpIce PowerUpFoo PowerUpInvincible KinokoOneUp KinokoLifeUp PressureBase WaterPressure FirePressure PunchBox QuestionCoin Rock WanwanRolling RockRing ScrewSwitch ScrewSwitchReverse Shellfish SnowMan SpinDriver SuperSpinDriver SpinningBox StarPiece TimerSwitch PTimerSwitch TrampleStar Trapeze TreasureBox TreasureBoxCracked TreasureBoxGold '
  + 'Tsukidashikun ValveSwitch WarpPod WoodBox EarthenPipe Pole Tamakoro SurfRay CoinBlock YellowChip BlueChip StrayTico Coin PurpleCoin ElectricBall Hammer').split(' '));
export function lightKindOf(name, doc, planet) {
  if (planet) return 'Planet';
  if (/^(Mario|Luigi)$/.test(name)) return 'Player';
  const f = doc.files.find((x) => /(^|\/)initactor\.bcsv$/i.test(x.path));
  if (f) {
    const rows = doc.table(f.path).rows, light = rows.find((r) => r.InitFunction === 'Light')?.Data, group = rows.find((r) => r.InitFunction === 'Executor')?.Data || '';
    if (/^(Strong|Weak|Planet|Player)$/.test(light)) return light;
    return /^(Enemy|Npc|Ride|IndirectNpc|IndirectEnemy|TripodBoss|CrystalItem)|StrongLight/.test(group) ? 'Strong' : /WeakLight/.test(group) ? 'Weak' : /^(Player|CrystalBox)/.test(group) ? 'Player' : 'Planet';
  }
  return STRONG.has(name) || doc.files.some((x) => /(^|\/)(wait|walk|run|swim|talk|search|turn|sleep|flywait|damage)\.bck$/i.test(x.path)) ? 'Strong' : 'Planet';
}
