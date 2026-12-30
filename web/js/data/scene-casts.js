// Scenes acted by characters the game's own code brings in, so that nothing in the level says who they
// are: which animation the scene has, where it is played, and which models have a part in it. Found by
// looking for the name of the animation in all models of the two games; only names are kept here.
// sheet, or zone/sheet: [animation, where, who, film, alone]
//   where  a position of the zone, or @Object: the place of that object
//   who    actor=Model<Animations^Other:Bone; …   actor: its name in the tables, when they use it; Animations: another archive;
//          Other:Bone: carried by a bone of another one, +x,y,z,turn away from it; !Object: not there while the scene is played
//   film   Archive:animation@frame, for camera flights kept in an archive of their own, told from where the scene is played or from the
//          middle of the zone; @frame-frame: the cameras of the scene take over after that
//   alone  the rest of the zone is not there while the scene is played: a copy of it flies away
const SHIP = '=MarioShipTakeOff;デモ用マリオ顔惑星=DemoMarioFaceShipPlanet^MarioShipTakeOff:MarioShipTakeOff;=MarioFaceShipChimney^MarioShipTakeOff:ChimneyPosition;=MarioFaceShipJet^MarioShipTakeOff:JetAPosition;=MarioFaceShipJet^MarioShipTakeOff:JetBPosition;=MarioFaceShipJet^MarioShipTakeOff:JetCPosition;デモ用発進パネル=WorldMapAccessPanel;デモ用舵=MarioFaceShipRudder', FACE_SHIP = SHIP + ';デモ用マイスター=Meister<MeisterAnim';
const CASTS = {
  smg1: {
    ButlerDomeLecture1: ['DemoButlerDomeLecture1', 'ドーム中心', 'バトラー=Butler'], ButlerDomeLecture2: ['DemoButlerDomeLecture2', '@Butler', 'バトラー=Butler'], ButlerReport: ['DemoButlerReport', 'ドーム中心', 'バトラー=Butler'],
    ButlerStarPiece1: ['DemoButlerStarPiece1', 'ドーム中心', 'バトラー=Butler'], ButlerStarPiece2: ['DemoButlerStarPiece2', 'ドーム中心', 'バトラー=Butler'], ButlerMapLecture: ['DemoButlerMapLecture', 'バトラーマップレクチャー', 'バトラー[マップ画面]=Butler'],
    KoopaJrAppearTripod: ['KoopaJrEntryTripodDemo', '@DemoKoopaJrShip', '=KoopaJrShip;クッパJr=KoopaJr^KoopaJrShip:obj+135,188,0,90', 'KoopaJrShip:KoopaJrEntryTripodDemo@0-500'], KoopaJrShipBattle: ['', '@KoopaJrShip', 'クッパＪｒシップ=KoopaJrShip;クッパJr=KoopaJr^KoopaJrShip:obj+135,188,0,90'],
    EpDemo: ['DemoEpilogueB', 'エピローグマリオ', ''], KoopaMeetPeach: ['DemoKoopaMeetPeach', 'デモ中心', 'クッパＪｒ=KoopaJr;ピーチ=Peach;クッパＪｒ戦艦=KoopaJrShip;=Koopa'],
    KoopaVs1Start: ['DemoKoopaVs1Start', 'デモ中心', 'クッパ大王（ＶＳ１）=Koopa'], KoopaVs1Down: ['DemoKoopaVs1Down', 'デモ中心', 'クッパ大王（ＶＳ１）=Koopa'], KoopaVs2Start: ['DemoKoopaVs2Start', 'デモ中心', 'クッパ大王（ＶＳ２）=Koopa'], KoopaVs2Down: ['DemoKoopaVs1Down', 'デモ中心', 'クッパ大王（ＶＳ２）=Koopa'],
    KoopaVs3Start: ['DemoKoopaVs3Start', 'デモ中心', 'クッパ大王（ＶＳ３）=Koopa;=KoopaJr;=Peach;=KoopaJrShip'], KoopaVs3Down: ['DemoKoopaVs3Down', 'ダウンデモ', 'クッパ大王（ＶＳ３）=Koopa'],
    GrandStarReturn1: ['', '', '', 'DemoAstroReturn:DemoAstroReturn1@1010'], GrandStarReturn2: ['', '', '', 'DemoAstroReturn:DemoAstroReturn2@650'], GrandStarReturn3: ['', '', '', 'DemoAstroReturn:DemoAstroReturn3@650'], GrandStarReturn4: ['', '', '', 'DemoAstroReturn:DemoAstroReturn4@650'], GrandStarReturn5: ['', '', '', 'DemoAstroReturn:DemoAstroReturn5@650'], GrandStarReturn6: ['', '', '', 'DemoAstroReturn:DemoAstroReturn6@650'],
  },
  smg2: {
    MeetKoopa: ['DemoMeetKoopa', 'ピーチ誘拐デモ基準点', '=DemoKoopa;=DemoKoopaArm;=Peach<PeachAnim;=TicoBaby<TicoBabyAnim'], MeetTicoBaby: ['DemoMeetTicoBaby', 'ベビチコ出会い点', 'ベビチコ=TicoBaby<TicoBabyAnim'], RideSpinDriver: ['DemoRideSpinDriver', 'スピンドライバ初出基準点', 'デモ用ベビチコ=TicoBaby<TicoBabyAnim'],
    FirstMeetYoshi: ['DemoMeetYoshi', 'ヨッシー出会いデモ基準点', 'ヨッシー=Yoshi;=YoshiEggBreak;!YoshiEgg'], SpinTeach: ['DemoSpinTeach', 'マリオ位置[スピン教えデモ]', '=TicoBaby<TicoBabyAnimMarioFaceShipGalaxy2'], KoopaCastle: ['DemoKoopaCastle', '@PrepareKoopaFinalDemoObj', '=Meister<MeisterAnim;=TicoBaby<TicoBabyAnim'],
    MarioFaceShipNoticeEvent100: ['', 'マイスター位置[NPC紹介]', 'マイスター=Meister<MeisterAnim'],
    MarioFacePlanetTakeOff: ['DemoMarioShipTakeOff', '@MarioFacePlanetTakeOffDemoObj', FACE_SHIP, '', true], AfterGrandStarTakeOffDemo: ['DemoMarioShipGoThrough', '@MarioFaceAfterGrandStarTakeOffDemoObj', FACE_SHIP + ';デモ用ワープポイント=MiniWorldWarpPoint', '', true],
    BattanKingDemoOpening: ['DemoBattanKingOpening', '@BattanKing', 'バッタンキング=BattanKing'], BattanKingDemoDown: ['DemoBattanKingDown', '@BattanKing', 'バッタンキング=BattanKing'], KoopaJrRobotDemo: ['DemoOpeningKoopaJrRobot', '@KoopaJrRobot', 'クッパJrロボット=KoopaJrRobot;=KoopaJr^KoopaJrRobotPod:KoopaJrPos;=KoopaJrRobotPod'],
    DemoKoopaJrCastleOpening: ['DemoOpeningKoopaJrCastle', '@KoopaJrCastle', 'クッパJr=KoopaJr;=KoopaJrCastleBody;=KoopaJrCastleHead'], DemoOpeningKoopaJrBellyDragon: ['DemoOpeningKoopaJrBellyDragon', 'デモ位置（クッパＪｒ登場デモ）', 'クッパＪｒ=KoopaJr;クッパＪｒポッド=KoopaJrRobotPod'],
    'KoopaLv1BattleZone/Opening': ['DemoKoopaVs1Opening', '@Koopa', 'クッパ=KoopaVs1;=TicoBaby<TicoBabyAnimVsKoopaLv1Galaxy'], 'KoopaLv2BattleZone/Opening': ['DemoKoopaVs2Opening', '@KoopaLv2', 'クッパLv2=KoopaVs2;=TicoBaby<TicoBabyAnim'], 'KoopaLv3BattleZone/Opening': ['DemoKoopaVs3Opening', '@KoopaLv3', 'クッパLv3=KoopaVs3;=Peach<PeachAnim;=PeachBubbleCage;=TicoBaby<TicoBabyAnimVsKoopaLv3Galaxy'],
    'KoopaLv1BattleZone/Down': ['DemoKoopaVs1Down', '@Koopa', 'クッパ=KoopaVs1;=GrandStar;=TicoBaby<TicoBabyAnimVsKoopaLv1Galaxy'], 'KoopaLv2BattleZone/Down': ['DemoKoopaVs2Down', '@KoopaLv2', 'クッパLv2=KoopaVs2;=GrandStar;=TicoBaby<TicoBabyAnim'], 'KoopaLv3BattleZone/Down': ['DemoKoopaVs3Down', '@KoopaLv3', 'クッパLv3=KoopaVs3;=GrandStar;=TicoBaby<TicoBabyAnimVsKoopaLv3Galaxy'],
    LastBattleStart: ['DemoKoopaLastBattleStart', '@KoopaLv3', 'クッパLv3=KoopaVs3;=GrandStar;=TicoBaby<TicoBabyAnimVsKoopaLv3Galaxy'], LastBattleEnd: ['DemoKoopaLastBattleEnd', '@KoopaLv3', 'クッパLv3=KoopaVs3;=GrandStar;=Peach<PeachAnim;=TicoBaby<TicoBabyAnimVsKoopaLv3Galaxy'],
    CompleteEnding: ['DemoEpilog', 'コンプリートエンディングデモ基準点', 'デモ用ロゼッタ=RosettaReading;=TicoBaby<TicoBabyAnim;=MarioCap;=LuigiCap'],
    NormalEnding1st: ['DemoEnding1st', 'ノーマルエンディングデモ基準点', '=TicoBaby<TicoBabyAnim;=Peach<PeachAnimPeachCastleGalaxy2;=GrandStar;=DemoAstroPlanetNull;=DemoAstroPlanet^DemoAstroPlanetNull:AstroPlanet;=DemoAstroCocoon^DemoAstroPlanetNull:AstroCocoon'], NormalEnding2nd: ['DemoEnding2nd', 'ノーマルエンディングデモ基準点', '=TicoBaby<TicoBabyAnim;=Peach<PeachAnimPeachCastleGalaxy2;=Meister<MeisterAnimPeachCastleGalaxy2;=Rosetta'],
    NormalEnding3rd: ['DemoEnding3rd', 'ノーマルエンディングデモ基準点', '=TicoBaby<TicoBabyAnim;=Peach<PeachAnimPeachCastleGalaxy2;=Meister<MeisterAnimPeachCastleGalaxy2;=Rosetta;=DemoAstroPlanetNull;=DemoAstroPlanet^DemoAstroPlanetNull:AstroPlanet;=DemoAstroCocoon^DemoAstroPlanetNull:AstroCocoon'], NormalEnding4th: ['DemoEnding4th', 'ノーマルエンディングデモ基準点', '=TicoBaby<TicoBabyAnim;=Peach<PeachAnimPeachCastleGalaxy2;=Meister<MeisterAnimPeachCastleGalaxy2;' + SHIP],
  },
};
/** Who the cameras look at when the game's code makes the target: the object that brings it, by the target's name. */
export const BRINGS = { バズーカカメラターゲット: ['WaterBazooka', 'ElectricBazooka'], メラキン注目ターゲット: ['IceMerameraKing'], クッパJr: ['KoopaJrShip', 'DemoKoopaJrShip'], 動くクリスタルケージ中身: ['CrystalCageMoving'] };
const found = {};
/** What is known about a cutscene acted by the game's code: { anim, at, who: [{ name, model, files, on }], film: { file, name, from, to } | null, alone }, or null. */
export function sceneCast(game, { sheet, zone }) {
  const all = (found[game] ??= new Map(Object.entries(CASTS[game] || {}).map(([k, v]) => [k.toLowerCase(), v]))), row = all.get(`${zone}/${sheet}`.toLowerCase()) || all.get(String(sheet).toLowerCase()); if (!row) return null;
  const [anim, at, who, film, alone = false] = row, f = film?.match(/^(.*):(.*)@(\d+)(?:-(\d+))?$/);
  return { anim: anim.toLowerCase(), at, gone: who.split(';').filter((w) => w[0] === '!').map((w) => w.slice(1)), who: who.split(';').filter((w) => w && w[0] !== '!').map((w) => { const [name, rest] = w.split('='), [own, by] = rest.split('^'), [model, files] = own.split('<'), [other, joint = ''] = by?.split(':') || [], [bone, off] = joint.split('+'); return { name, model, files: files || model, on: other ? { model: other, joint: bone, ...(off ? { off: off.split(',').map(Number) } : {}) } : null }; }), alone, film: f ? { file: f[1], name: f[2].toLowerCase(), from: Number(f[3]), to: f[4] ? Number(f[4]) : Infinity } : null };
}
