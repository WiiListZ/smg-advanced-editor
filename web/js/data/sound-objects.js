// Archives of ObjectData with sounds beside their animations (.bas files), so that the list of objects
// with sounds does not have to open every archive of the game.
const list = (s) => s.trim().split(/\s+/);
export const WITH_ANIMATION_SOUNDS = {
  smg1: list(`
Balloonfish BasaBasa BasaBasaIce Bee BegomanSpring BigBigFlyWing BigFlyWing BigLarva BombBird BombHei BossBegoman BossKameck BossStinkBug Butler
CapsuleCage Caretaker CocoPig CocoSamboBody CocoSamboHead DamageBomb DarknessRoomDoorA DharmaSambo DinoPackun DinoPackun2 Dodoryu DodoryuRabbit
FirePressure FluffLeaf Gesso GrandStar HanachanHead HoneyBee Jellyfish JellyfishElectric JumpSpider Kabokuri Kanina KaninaRed Karikari Karipon Karon
Kinopio Kiraira Koopa KoopaJr KoopaJrShip KoopaJrShipPod KoopaShipManholeCover Kuribo KuriboChief KuriboMini LavaBreakBridge LuigiNPC MarioAnime
MarioLauncher MechanicKoopaMini Metbo MeteorStrike Mocina Mogu MoonRabbit NokonokoLand OtaKing OtaKingLv2 PackunFlower PackunPetit Peach Penguin
PenguinCoach Poihana Polta PoltaLeftArm PoltaRightArm RosettaReading SamboHead SandUpDownTriRock SkeletalFishBossHeadA SkeletalFishGuard SnakeFish
Snakehead SnakeheadSmall SnowCapsulePlanet SnowMan SpinTico SpringFlower StinkBugParent StinkBugSmall StringSpider SurfRay Takobo TakoHei
TeresaMansionDoorA TeresaMansionDoorB TeresaMansionEntranceDoor TeresaMario TeresaRacer TeresaRaceSpaceStickB Tico TicoBaby TicoComet TicoFat TicoShop
Togezo TombSpider TombSpiderGland TombSpiderVitalSpot TrickRabbit TrickRabbitBaby WaterPressure
`),
  smg2: list(`
Balloonfish BasaBasa BegomanSpring BombBird BombHei BossStinkBug Caretaker CaretakerHunter DarknessRoomDoorA DinoPackun DinoPackun2 Dodoryu
FirePressure FluffLeaf Gesso GrandStar HanachanHead HoneyBee Jellyfish JellyfishElectric JumpSpider Kabokuri Kanina KaninaRed Karipon Karon Kinopio
Kiraira KoopaJr Kuribo KuriboChief KuriboMini LeafManholeCover MarioAnime MarioLauncher MechanicKoopaMini Metbo MeteorStrike MoonRabbit NokonokoLand
OtaKing PackunFlower PackunFlowerSpike PackunPetit Penguin PenguinCoach Polta PoltaLeftArm PoltaRightArm RosettaReading SamboHead Snakehead
SnakeheadSmall SpinTico StinkBugParent StinkBugSmall StringSpider Takobo TakoHei TakoSho TeresaMario Tico TicoFatStarPiece TicoShop TicoShopDice
TrickRabbit
`),
};
/** Names of the table that are not objects: { name: [title, what it is] }. */
export const PROGRAM_SOUNDS = {
  StaticSound: ["Sounds of the program", "Asked for by name from any part of the program: signals, coins, Mario’s jumps between stars."],
  AtmosphereStatic: ["Sounds of the surroundings", "Asked for by name by areas and by the program: wind, water, machines far away."],
  MapObjActor: ["Moving pieces", "Shared by the simple pieces that move."],
  PlanetMap: ["Planets", "Shared by the planets."],
};
