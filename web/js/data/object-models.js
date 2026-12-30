// Objects whose model archive has another name than the object itself, and objects that draw several
// copies of a model (rings of coins, patches of flowers). Everything else uses its own name.
import { OWN } from './own-objects.js';
import { CORE, isBlackHole } from '../core/black-hole.js';
export const MODEL_OF = {
  StarPieceGroup: 'StarPiece', StarPieceSpot: 'StarPiece', StarPieceFollowGroup: 'StarPiece', StarPieceFlow: 'StarPiece', StarPieceSpotEruption: 'StarPiece', StarPieceClusterBreak: 'StarPieceCluster',
  BenefitItemOneUp: 'KinokoOneUp', BenefitItemLifeUp: 'KinokoLifeUp', BenefitItemInvincible: 'PowerUpInvincible', GreenStar: 'PowerStar', PowerStarAppearPoint: 'PowerStar', ExterminationPowerStar: 'PowerStar',
  PlantA: 'PlantA00', PlantB: 'PlantB00', PlantC: 'PlantC00', PlantD: 'PlantD01', MarinePlant: 'MarinePlant00', SpinCloudItem: 'PowerUpCloud', Patakuri: 'Kuribo', PatakuriBig: 'KuriboChief', ChildKuribo: 'Kuribo',
  RailCoin: 'Coin', CircleCoinGroup: 'Coin', CoinLinkGroup: 'Coin', CoinReplica: 'Coin', SpiderCoin: 'Coin', CoinAppearSpot: 'Coin', CoinSpot: 'Coin', PurpleRailCoin: 'PurpleCoin', CirclePurpleCoinGroup: 'PurpleCoin',
  YoshiCapture: 'YoshiEgg', TimerSwitch: 'PTimerSwitch', SplashPieceBlock: 'CoinBlock', TimerCoinBlock: 'CoinBlock', TimerPieceBlock: 'CoinBlock', SplashCoinBlock: 'CoinBlock', Nyoropon: 'NyoroponHead', LuigiIntrusively: 'LuigiNPC', LuigiEvent: 'LuigiNPC', LuigiTalkNpc: 'LuigiNPC', MarioFaceShipNpcRegister: null,
  JetTurtle: 'Koura', GoldenTurtle: 'KouraShine', CutBushGroup: 'CutBush', FlowerGroup: 'Flower', FlowerBlueGroup: 'FlowerBlue', MorphItemNeoBee: 'PowerUpBee', MorphItemNeoFire: 'PowerUpFire', MorphItemNeoHopper: 'PowerUpHopper', MorphItemNeoTeresa: 'PowerUpTeresa', MorphItemNeoIce: 'PowerUpIce', MorphItemNeoFoo: 'PowerUpFoo', MorphItemRock: 'PowerUpRock',
  MorphItemObjHopper: 'PowerUpHopper', MorphItemObjIce: 'PowerUpIce', MorphItemObjFire: 'PowerUpFire', FireBar: 'FireBarCore', FireBarSpherical: 'FireBarCore', FireRing: 'FireRingBall', SuperDreamer: 'HelperWitch', PetitPorterWarpPoint: 'PetitPorter', Tongari2D: 'Tongari', TereboGroup: 'Terebo', Rabbit: 'MoonRabbit', RunawayRabbit: 'MoonRabbit', DemoRabbit: 'MoonRabbit', TrickRabbitFreeRun: 'MoonRabbit', TrickRabbitFreeRunChild: 'MoonRabbit', TrickRabbitFreeRunCollect: 'MoonRabbit', RunawayRabbitCollect: 'MoonRabbit',
  CollectTico: 'Tico', TicoRail: 'Tico', TicoReading: 'Tico', TicoGalaxy: 'TicoFat', TicoAstro: 'Tico', RunawayTico: 'Tico', TicoStarRing: 'Tico', TicoDomeLecture: 'Tico', SeaGullGroup: 'SeaGull', SeaGullGroupMarioFace: 'SeaGull', TreasureBoxEmpty: 'TreasureBox', TreasureBoxKinokoOneUp: 'TreasureBox', TreasureBoxCoin: 'TreasureBox', TreasureBoxKinokoLifeUp: 'TreasureBox', TreasureBoxBlueChip: 'TreasureBox', TreasureBoxYellowChip: 'TreasureBox', TreasureBoxGoldEmpty: 'TreasureBoxGold',
  TreasureBoxCrackedKinokoOneUp: 'TreasureBoxCracked', TreasureBoxCrackedEmpty: 'TreasureBoxCracked', TreasureBoxCrackedKinokoLifeUp: 'TreasureBoxCracked', TreasureBoxCrackedAirBubble: 'TreasureBoxCracked', FishGroupA: 'FishA', FishGroupB: 'FishB', FishGroupC: 'FishC', FishGroupD: 'FishD', FishGroupE: 'FishE', FishGroupF: 'FishF', Grapyon: 'GrapyonHead', SuperSpinDriverPink: 'SuperSpinDriver', SuperSpinDriverGreen: 'SuperSpinDriver', PhantomTorch: 'PhantomCandlestand', PhantomBonfire: 'PhantomFirewood', BrightSun: 'Sun',
  HanachanBig: 'HanachanHeadBig', Hanachan: 'HanachanHead', YellowChipGroup: 'YellowChip', BlueChipGroup: 'BlueChip', KoopaStatueVomit: 'KoopaStatue', KillerShooter: 'KillerGunnerSingle', WingBlockStarPiece: 'WingBlock', TwoLegsBullet: 'TwoLegs', Pole2Way: 'Pole', WorldMapSyncSky: 'WorldMap01Sky', BegomanBabyLauncher: 'BegomanLauncher', TogeBegomanLauncher: 'BegomanLauncher', BegomanSpringHide: 'BegomanSpring', AttackRockTutorial: 'AttackRock', AttackRockFinal: 'AttackRock', KameckMeramera: 'Kameck', KameckKuriboMini: 'Kameck', FireBallBeamKameck: 'Kameck', ChildKameck: 'Kameck', BossKameck2: 'BossKameck', CaveInCube: 'CaveInPartsBig',
  GliBirdNpc: 'GliBird', MameMuimuiAttackMan: 'MameMuimuiScorer', HammerHeadPackunSpike: 'PackunFlowerSpike', HammerHeadPackun: 'PackunFlower', DinoPackunVs1: 'DinoPackun', DinoPackunVs2: 'DinoPackun2', KinopioBank: 'Kinopio', KinopioPostman: 'Kinopio', KinopioAstro: 'Kinopio', KoopaNpc: 'KoopaVs1', KoopaLv2: 'KoopaVs2', KoopaLv3: 'KoopaVs3', KoopaVs1: 'Koopa', KoopaVs2: 'Koopa', KoopaVs3: 'Koopa', KoopaJrCastle: 'KoopaJrCastleBody', KoopaJrCastleWindUp: 'KoopaJrCastleBody', TogepinAttackMan: 'Togepin', TogepinScorer: 'Togepin', WoodLogBridgeShort: 'WoodLogBridgeShortParts', RockCreator: 'Rock',
  IronCannonLauncherPoint: 'IronCannonLauncher', MeteorCannon: 'MeteorStrikeLauncher', MeteorStrikeEnvironment: 'MeteorStrike', PenguinRacer: 'Penguin', PenguinRacerLeader: 'Penguin', PenguinStudent: 'Penguin', PenguinSkater: 'Penguin', AstroTorchLightRed: null, AstroDome: 'AstroDomeObservatory', AstroDomeEntrance: 'AstroDomeEntranceObservatory', AstroDomeSky: 'AstroDomeSkyA', AstroStarPlate: 'AstroStarPlateObservatory', BombLauncher: 'BombHeiLauncher', SkeletalFishBaby: 'SnakeFish', ChildSkeletalFishBaby: 'SnakeFish', OnimasuPivot: 'Onimasu', IcePlanetLight: null, ChildIceMeramera: 'IceMeramera',
  ShellfishCoin: 'Shellfish', ShellfishYellowChip: 'Shellfish', ButlerMap: 'Butler', ButlerExplain: 'Butler', EarthenPipeInWater: 'EarthenPipe', TamakoroTutorial: 'Tamakoro', TamakoroWithTutorial: 'Tamakoro', SignBoardTamakoro: 'SignBoard', TalkSyati: 'Syati', FlipPanelObserver: null, BlackHoleCube: 'BlackHole', CoinBox: 'CoinBlock', DemoKoopaJrShip: 'KoopaJrShip', Koopa: 'KoopaVs1', GhostPlayer: 'GhostMario',
};
// { ring: [count argument, default], radius: [argument, default] } or { rail: [count argument, default] }
export const GROUPS = {
  StarPieceGroup: { count: [0, 6], radius: [1, 400] }, CircleCoinGroup: { count: [0, 8], radius: [2, 200] }, CirclePurpleCoinGroup: { count: [0, 8], radius: [2, 200] }, CutBushGroup: { count: [0, 7], radius: [1, 300] }, FlowerGroup: { count: [0, 7], radius: [1, 300] }, FlowerBlueGroup: { count: [0, 7], radius: [1, 300] },
  FishGroupA: { count: [0, 10], radius: [1, 300] }, FishGroupB: { count: [0, 10], radius: [1, 300] }, FishGroupC: { count: [0, 10], radius: [1, 300] }, SeaGullGroup: { count: [0, 5], radius: [1, 500] },
  RailCoin: { rail: [0, 8] }, PurpleRailCoin: { rail: [0, 8] }, TicoRail: null,
};
const SKY = /(Sky|SkyA|SkyB|SkyC)$|^(VROrbit|GalaxySky|SpaceInner|.*Sky(Parts)?)$|^(BeyondSummerSky|VR.*)$/;
export const isSky = (name) => SKY.test(name) && !/^SkyIsland/.test(name) && !/^SkyBeach/.test(name);
/** Archives drawn together with the one of the object: the whirl around a black hole. */
export const WITH = { BlackHole: ['BlackHoleRange'] };
/** Archives a bone of the model carries: { archive: bone }. Bowser's shell is a model of its own in Galaxy 2. */
const SHELL = { KoopaShell: 'Armor' };
export const HELD = { KoopaVs1: SHELL, KoopaVs2: SHELL, KoopaVs3: SHELL };
/** Models the game draws at another size than the object they belong to. */
export const PART_SIZE = { BlackHole: CORE };
/** The archive an object shows; null when it has none. Objects made with scripts say it themselves. */
export const modelNameOf = (name) => (OWN.has(name) ? OWN.get(name).model : name in MODEL_OF ? MODEL_OF[name] : name);

// Options that choose the colour of an object: argument number, and the frame when it is not set.
const COLOR_ARG = { Kinopio: 1, KinopioAstro: 1, KinopioBank: 1, KinopioPostman: 1, GliderBalloon: 1, Penguin: 7, PenguinRacer: 7, PenguinRacerLeader: 7, EarthenPipe: 7, EarthenPipeInWater: 7, Caretaker: 3, CaretakerHunter: 3, StarPiece: 3, StarPieceGroup: 3, StarPieceFlow: 3, WarpPod: 6, RingBeamer: 2 };
// Power Stars: 0 yellow, 1 blue or bronze (already collected), 2 green, 3 red. Their option 0 is the number of the star.
const FIXED = { PowerStar: 0, GrandStar: 0, PowerStarAppearPoint: 0, ExterminationPowerStar: 0, GreenStar: 2, TicoDomeLecture: 1, SuperSpinDriverGreen: 1, SuperSpinDriverPink: 2 };
/** Frame of the colour animation (ColorChange, TexChange…) an object stands at. */
export function colorFrame(row) {
  if (row.name in FIXED) return FIXED[row.name]; if (isBlackHole(row.name)) return 0;
  const v = row[`Obj_arg${COLOR_ARG[row.name] ?? 0}`];
  // Star Bits without a colour take any; here always the same one for the same object.
  if (/^StarPiece/.test(row.name)) return v >= 0 && v < 6 ? v : Math.abs(row.l_id ?? 0) % 6;
  return v > 0 && v < 32 ? v : 0;
}
/** Models the game's code turns around their own axis: degrees each frame. */
export const SPIN = { PowerStar: 3, GrandStar: 2, Coin: 8, PurpleCoin: 8, StarPiece: 15 };
export const STAR_BITS = [[0x80, 0, 0x99], [0xe6, 0xa0, 0], [0x46, 0xa1, 8], [0x37, 0x5a, 0xa0], [0xbe, 0x33, 0xb], [0x80, 0x80, 0x80]].map((c) => c.map((v) => v / 255));
