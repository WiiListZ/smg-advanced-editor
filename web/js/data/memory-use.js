// How much memory the galaxies of Galaxy 2 take for the files of their objects, measured in the running game (American disc,
// first star), in KB: [what is in use, the largest share the galaxy can have before the rest of it runs out].
export const USES = {
  usual: [0, 12800], // a galaxy that is not here
  AbekobeGalaxy: [8004, 13898], AncientExcavationGalaxy: [9980, 13329], BigGalaxy: [5215, 13901],
  BigTree2Galaxy: [9228, 11872], BigWaterFallGalaxy: [6510, 13898], ChallengeGliderGalaxy: [7862, 13901],
  ChaosGravityGalaxy: [6519, 13866], CloudGardenGalaxy: [10224, 13868], DigMineGalaxy: [8752, 11975],
  DimensionBigCastleGalaxy: [4621, 13182], FlowerHighlandGalaxy: [7018, 13009], GhostConveyorGalaxy: [9149, 13506],
  GoroRockGalaxy: [10142, 11475], HomeCenterGalaxy: [9541, 13890], HoneyBeeVillageGalaxy: [7316, 13409],
  IslandFleetGalaxy: [11030, 11974], JungleGliderGalaxy: [9284, 13901], KachikochiLavaGalaxy: [10850, 13494],
  KingOfKingsGalaxy: [11493, 13129], KoopaJrLv2Galaxy: [11877, 13505], LongForCastleGalaxy: [5916, 13898],
  MadnessOnimasuGalaxy: [3236, 13329], MagicGalaxy: [10670, 11872], MarioFaceShipGalaxy: [9709, 13899],
  MarioOnMarioGalaxy: [2562, 13898], MemoryRoadGalaxy: [3656, 13861], MokumokuValleyGalaxy: [10063, 13294],
  MysteryCandyGalaxy: [4029, 13506], OmoteuLandGalaxy: [10757, 13610], QuicksandGalaxy: [10501, 13186],
  RedBlueExGalaxy: [3146, 13901], SecretAthleticGalaxy: [2131, 13900], StarCreekGalaxy: [10198, 13331],
  SwitchMoveBlockGalaxy: [4240, 13870], TamakoroPlanetGalaxy: [5841, 13899], TamakoroSliderGalaxy: [5874, 13901],
  TeresaLabyrinthGalaxy: [5943, 13508], ThunderFleetGalaxy: [6921, 13899], TropicalResortGalaxy: [10208, 13329],
  TwisterTowerGalaxy: [9559, 13898], UnderGroundDangeonGalaxy: [5711, 12607], VsKoopaGravityGalaxy: [9995, 13321],
  VsKoopaJrLv1Galaxy: [10909, 11899], VsKoopaJrLv3Galaxy: [9763, 11975], VsKoopaLv1Galaxy: [12074, 13500],
  VsKoopaLv3Galaxy: [13218, 13887], WanwanFactoryGalaxy: [8044, 13901], WhiteSnowGalaxy: [7951, 13186],
  YosshiHomeGalaxy: [10962, 13898],
};
// Archives of ObjectData that the game keeps in memory from the start, elsewhere: they cost a galaxy nothing.
export const STAYS = `
BombHeiRed BoneMario CloudMario CloudMarioCap CloudStep CloudStepShadow Coin DashYoshiStep EarthenPipe
ErrorMessageImage GalaxyInfoTexture GlareGlow GlareLine GrandStar HoneyBee HoneyBeeLow HoneyBeeMiddle ItemDrill
ItemRoomDoor ItemRoomItemBase JumpStand Kinoko KinokoLifeUp KinokoOneUp Kinopio KinopioGoodsGlasses
KinopioGoodsLightOff KinopioGoodsMailBag KinopioGoodsPickel KinopioGoodsRucksack KinopioGoodsSnorkel
KinopioGoodsStarPiece KinopioGoodsWeapon KinopioLow KinopioMiddle Koura LensFlare LuckyDice LuigiNPC LuigiNPCLow
LuigiNPCMiddle MarineSnow Mario MarioAnime MarioConst MarioDummyItem MarioFace MarioHair
MarioHairAnimMarioFaceShipGalaxy2 MarioHandL MarioHandR MarioShadow MiniAbekobeGalaxy MiniAncientExcavationGalaxy
MiniBigGalaxy MiniBigTree2Galaxy MiniBigWaterFallGalaxy MiniChallengeGliderGalaxy MiniChaosGravityGalaxy
MiniCloudGardenGalaxy MiniComet MiniDigMineGalaxy MiniDimensionBigCastleGalaxy MiniEarthenPipe MiniFlag
MiniFlowerHighlandGalaxy MiniGalaxyBackEffect01 MiniGalaxyShadow MiniGhostConveyorGalaxy MiniGoroRockGalaxy
MiniGreenComet MiniHomeCenterGalaxy MiniHoneyBeeVillageGalaxy MiniIslandFleetGalaxy MiniJungleGliderGalaxy
MiniKachikochiLavaGalaxy MiniKingOfKingsGalaxy MiniKoopaCastleGalaxy MiniKoopaJrCastleGalaxy MiniLongForCastleGalaxy
MiniMadnessOnimasuGalaxy MiniMagicGalaxy MiniMarioOnMarioGalaxy MiniMemoryRoadGalaxy MiniMokumokuValleyGalaxy
MiniMysteryCandyGalaxy MiniOmoteuLandGalaxy MiniPlayerRocket MiniQuicksandGalaxy MiniRedBlueExGalaxy MiniRouteLine
MiniRouteLineShadow MiniRoutePoint MiniRoutePointShadow MiniSecretAthleticGalaxy MiniStarCheckPoint
MiniStarCheckPointMark MiniStarCreekGalaxy MiniStarPieceMine MiniSwitchMoveBlockGalaxy MiniTamakoroPlanetGalaxy
MiniTamakoroSliderGalaxy MiniTeresaLabyrinthGalaxy MiniThunderFleetGalaxy MiniTicoMaster MiniTicoMasterMark
MiniTimerSwitchingPlatformGalaxy MiniTropicalResortGalaxy MiniTwisterTowerGalaxy MiniUnderGroundDangeonGalaxy
MiniVsKoopaLv3Galaxy MiniWanwanFactoryGalaxy MiniWhiteSnowGalaxy MiniWorld01 MiniWorld02 MiniWorld03 MiniWorld04
MiniWorld05 MiniWorld06 MiniWorld07 MiniWorldWarpPoint MiniYosshiHomeGalaxy MiniatureGalaxySelect Moc MoonRabbit
NPCData Penguin PenguinLow PenguinMiddle Pichan PlanetMapDataTable PlantB03 PlantC01 Pole PositiveDice PostFog
PowerStar PowerUpBee PowerUpCloud PowerUpFire PowerUpHopper PowerUpLife PowerUpRock PowerUpTeresa
ProductMapObjDataTable PunchingKinoko RailPoint SaveIconBanner ScenarioSelectSky SeaGull SearchLightCone
ShadowVolumeCylinder ShadowVolumeOval ShadowVolumeSphere SignBoard SpinCloudBlock SpinCloudBlockShadow SpinDriver
SpinDriverPath SpinDriverShadow SpinTico StarPiece StarPointerBlur StumpObj Sun SupportTico SystemDataTable Tico
TicoFatGoodsStarPiece TicoLow TicoMiddle TreasureBox WaterColumn WiiMessageImage WipeModelCloud WipeModelGalaxy
WipeModelSpace WorldMap01 WorldMap02 WorldMap03 WorldMap04 WorldMap05 WorldMap06 WorldMap07 WorldMap08
WorldMapCamera YCaptureTarget YellowChip Yoshi YoshiArrow YoshiArrowShadow YoshiEgg YoshiEggBreak YoshiFruit
YoshiFruitStem YoshiHandL YoshiHandR YoshiNest YoshiShadow YoshiTongue`.trim().split(/\s+/);
