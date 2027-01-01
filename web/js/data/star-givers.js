// The objects that give a Power Star, and when they do. A star with one of them (AppearPowerStarObj, by its Japanese
// name) stays hidden until that object gives it; without one it waits at its place from the start.
const beaten = 'when it is beaten', broken = 'when it is broken', caught = 'when it is caught', race = 'when Mario wins the race', asks = 'when Mario has done what they ask', enemies = 'when every enemy of its group is beaten';
/** Internal name: [title, when the star appears]. */
export const GIVERS = {
  BossBegoman: ['Topmaniac', beaten], DinoPackun: ['Dino Piranha', beaten], DinoPackunVs2: ['Fiery Dino Piranha', beaten], DinoPackunBaby: ['Peewee Piranha', beaten], BossKameck: ['Kamella', beaten], BossKameck2: ['Kamella, second fight', beaten], Polta: ['Bouldergeist', beaten], OtaKing: ['King Kaliente', beaten], Dodoryu: ['Major Burrows', beaten],
  TripodBoss: ['Megaleg', beaten], TombSpider: ['Tarantox', beaten], SkeletalFishBoss: ['Kingfin', beaten], KoopaJrShip: ["Bowser Jr.'s airship", beaten], KoopaVs1: ['Bowser, first fight', beaten], KoopaVs2: ['Bowser, second fight', beaten], KoopaVs3: ['Bowser, last fight', beaten], IceMerameraKing: ['Baron Brrr', beaten], StinkBugParent: ['Mandibug Stack', beaten], BossStinkBug: ['Bugaboom', beaten],
  WaterBazooka: ['Undergrunt Gunner, water', beaten], ElectricBazooka: ['Undergrunt Gunner, electric', beaten], MechaKoopaPartsHead: ['Mecha-Bowser head', broken], TeresaChief: ['', beaten],
  KoopaJrCastle: ['Boomsday Machine', beaten], KoopaJrRobot: ['Megahammer', beaten], TwoLegs: ['Digga-Leg', beaten], BossJugem: ['Giga Lakitu', beaten], SnowDollKoopa: ['Bowser made of snow', broken], Yukkina: ['Sorbetti', beaten], Sandy: ['Squizzard', beaten], BellyDragon: ['Gobblegut', beaten], BellyDragonLv2: ['Fiery Gobblegut', beaten], BattanKing: ['Whomp King', beaten], OtaRockTank: ['Prince Pikante', beaten],
  Koopa: ['Bowser, first fight', beaten], KoopaLv2: ['Bowser, second fight', beaten], KoopaLv3: ['Bowser, last fight', beaten], BossBussun: ['', beaten], KingTossin: ['', beaten],
  CrystalCageL: ['Large crystal', broken], BreakableCage: ['Cage', broken], BreakableCageRotate: ['Cage that turns', broken], WanwanRollingGold: ['Gold Chomp', broken],
  CollectTico: ['Silver Stars', 'when all of them are found'], NoteFairy: ['Musical notes', 'when all of them are collected'], FlipPanelObserver: ['Flipswitch panels', 'when all of them are lit'], TrickRabbit: ['Star Bunny', caught], TrickRabbitFreeRun: ['Star Bunny that runs away', caught], TrickRabbitFreeRunCollect: ['Star Bunnies', 'when all of them are caught'],
  ExterminationPowerStar: ['All the enemies of a group', enemies], ExterminationSkeletalFishBaby: ['All the skeletal fish', enemies], ExterminationCheckerKuribo: ['All the Goombas', enemies],
  TeresaRacer: ['Spooky Speedster', race], PenguinRacerLeader: ['Penguin racers', race], PichanRacer: ['Jibberjay racer', race], Tamakoro: ['Star Ball', 'when the ball reaches the goal'], TamakoroWithTutorial: ['Star Ball, explained', 'when the ball reaches the goal'], MarblePlanet: ['Marble planet', 'when its task is done'],
  Kinopio: ['Toad', asks], LuigiEvent: ['Luigi, in an event', asks], LuigiNPC: ['Luigi', asks], PenguinCoach: ['Penguin coach', asks], Syati: ['Guppy', asks], Caretaker: ['Gearmo', asks], CareTakerHunter: ['Gearmo, enemies to beat', asks], Pichan: ['Jibberjay', asks], Moc: ['', asks],
  ScoreAttackMan: ['The Chimp, points', asks], MameMuimuiAttackMan: ['The Chimp, Gummits', asks], TogepinAttackMan: ['The Chimp, bowling', asks], PlayAttackMan: ['The Chimp', asks],
};
/** Not an object: Galaxy 1 gives these stars itself. */
export const NO_OBJECT = { '１００枚コイン': ['100 purple coins', 'when all of them are collected'] };
/** Comets that give the star for their coins, whoever is written in the table. */
export const COIN_COMETS = ['Purple', 'Black'];
