// What Galaxy Level Engine (version 3) reads: the columns of its tables, what they mean, and the
// objects it adds or changes. Written from its documentation and from the texts inside its release.
import { registerNames, T_INT, T_FLOAT, T_SHORT, T_BYTE, T_STRING } from '../formats/bcsv.js';

const WARP = [['GalaxyName', T_STRING], ['ScenarioNo', T_INT], ['ZoneName', T_STRING], ['MarioNo', T_INT], ['Player', T_INT], ['ResultPathId', T_SHORT], ['EntryPathId', T_SHORT]];
/** Columns of the tables, in the order of the ones that come with it. */
export const COLUMNS = {
  ChangeSceneListInfo: WARP,
  StageInfo: [['Type', T_STRING], ['ScenarioNo', T_INT], ['Param00Int', T_INT]],
  ScenarioSettings: [['ScenarioNo', T_INT], ...['NoStarChance', 'PlayAttackMan', 'ScoreAttack', 'RaceId', 'RaceTutorial', 'ManualPurpleCoin', 'NoStopClock', 'StoryLayout', 'NoPause', 'NoPauseReturn', 'NoPauseExit', 'NoBootOut', 'PeachStarGet', 'NoWelcome', 'NoScenarioTitle'].map((n) => [n, T_BYTE]), ['PauseVol', T_FLOAT]],
  GalaxyInfo: [['Type', T_STRING], ['Param00Int', T_INT], ['Param00Str', T_STRING], ['PowerStarNum', T_INT], ['FlagName1', T_STRING], ['RequireScenarioName1', T_STRING]],
  ScenarioSwitch: [['PowerStarNum', T_INT], ['TicoCoinNum', T_INT], ['FlagName1', T_STRING], ['RequireScenarioName1', T_STRING], ['EventValueName1', T_STRING], ['EventValue1', T_INT], ['Invert', T_INT]],
  SetFlagSwitch: [['FlagName', T_STRING], ['EventValueName', T_STRING]],
  NPCAnimeFunc: [['AnimName', T_STRING]],
  GalaxyOrderList: [['PageNumber', T_INT], ['GalaxyName', T_STRING], ['GalaxyPane', T_STRING], ['StarPane', T_STRING], ['CompletePane', T_STRING], ['MedalPane', T_STRING], ['PowerStarNum', T_INT]],
  SavePointList: [['id', T_BYTE], ...WARP, ['EntireLevelFlag', T_BYTE]],
  HubworldEventDataTable: [['EventNo', T_INT], ['ReturnStageName1', T_STRING], ['ReturnScenario1', T_INT], ['PowerStarNum', T_INT], ['FlagName1', T_STRING], ['ReturnDemoOverride', T_STRING], ['DemoName', T_STRING]],
  HubworldStarReturnDataTable: [['GalaxyName', T_STRING], ['ScenarioNo', T_INT], ['ReturnType', T_STRING]],
  GameEventValueTable: [['ValueName', T_STRING], ['Value', T_SHORT]],
};
const REPEATED = ['FlagName', 'RequireScenarioName', 'EventValueName', 'EventValue', 'ReturnStageName', 'ReturnScenario'];
registerNames([...new Set(Object.values(COLUMNS).flat().map(([n]) => n)), ...REPEATED.flatMap((n) => [1, 2, 3, 4, 5, 6, 7, 8].map((i) => n + i)), 'TicoCoinNum', 'Invert', 'Param01Int', 'PowerStarColor', 'PauseStarSource', 'ResourceMask', 'MuteType', 'ChangeType', 'BgmName', 'Data', 'FileCacheSize', 'KeepHealth']);

/** Rules of a star (ScenarioSettings): [column, title, text, kind]. */
export const RULES = [
  ['NoBootOut', 'After the star', 'What happens when it is taken.', [[0, 'Leave the galaxy, as usual'], [1, 'Stay in the galaxy'], [2, 'Stay, and lose the power-up']]],
  ['NoWelcome', 'No "Welcome to the galaxy"', 'The text on the first visit is not shown.', 'yes'],
  ['NoScenarioTitle', 'No star name at the start', 'The name of the star is not written over the fly-in.', 'yes'],
  ['NoStarChance', 'Music goes on when the star appears', 'The jingle of the star that appears does not replace the music.', 'yes'],
  ['StoryLayout', 'Storybook', 'The storybook pages of the prologue can be shown.', 'yes'],
  ['PeachStarGet', 'Peach takes part', 'Princess Peach is in the scene of the star. Only with Grand Stars.', 'yes'],
  ['ManualPurpleCoin', 'Someone gives the purple coin star', 'The star does not appear by itself at 100 purple coins: a Gearmo gives it.', 'yes'],
  ['NoStopClock', 'The clock never stops', 'The timer of a comet runs on after the star has appeared.', 'yes'],
  ['PlayAttackMan', 'High score of the Chimp', 'The star menu shows the high score. The score is kept in two saved values.', 'yes'],
  ['ScoreAttack', 'Score mission', 'Needed by missions that count a score, and by bowling.', 'yes'],
  ['RaceId', 'Race number', 'From 1 up; 0 for no race. The times are kept in two saved values.', 'number'],
  ['RaceTutorial', 'Flying tutorial', 'For the race that teaches how to fly.', 'yes'],
  ['NoPause', 'No pause', 'The game cannot be paused at all.', 'yes'],
  ['NoPauseReturn', '"Save and quit" when paused', 'It takes the place of going back to the map. Use it in a hub.', 'yes'],
  ['NoPauseExit', 'No way out when paused', 'The pause menu only has the button to go back to the game.', 'yes'],
  ['PauseVol', 'Music while paused', '0 stops it; 0.5 plays it at half volume.', 'decimal'],
  ['PauseStarSource', 'Stars shown when paused', 'The pause menu shows the stars of this other galaxy.', 'galaxy'],
];
/** What the original game does in some of its galaxies because of their name: { galaxy: { star (-1: every star): rules } }. The engine
 *  does not look at names, so a galaxy that is taken over needs its rules written down: Peach's castle stops without its storybook. */
export const GAME_RULES = {
  PeachCastleGalaxy: { 1: { StoryLayout: 1, NoPauseReturn: 1, NoPauseExit: 1, NoWelcome: 1 }, 2: { StoryLayout: 1, NoPause: 1, NoPauseReturn: 1 }, 3: { StoryLayout: 1, NoPauseReturn: 1, NoPauseExit: 1, NoWelcome: 1 } },
  MarioFaceShipGalaxy: { [-1]: { NoPauseReturn: 1 }, 3: { StoryLayout: 1, NoPause: 1 } }, StaffRollGalaxy: { [-1]: { StoryLayout: 1, NoPause: 1, NoPauseReturn: 1 } }, ChildRoomGalaxy: { [-1]: { NoPause: 1, NoPauseReturn: 1 } },
  JungleGliderGalaxy: { [-1]: { RaceId: 1 }, 1: { RaceTutorial: 1 } }, ChallengeGliderGalaxy: { [-1]: { RaceId: 2 } },
  HoneyBeeVillageGalaxy: { 2: { ScoreAttack: 1, PlayAttackMan: 1 } }, MokumokuValleyGalaxy: { 2: { ScoreAttack: 1, PlayAttackMan: 1 } }, UnderGroundDangeonGalaxy: { 2: { ScoreAttack: 1, PlayAttackMan: 1 } }, TwisterTowerGalaxy: { 3: { ScoreAttack: 1, PlayAttackMan: 1 } }, KachikochiLavaGalaxy: { 3: { PlayAttackMan: 1 } }, WhiteSnowGalaxy: { 3: { PlayAttackMan: 1 } },
  BigTree2Galaxy: { [-1]: { ManualPurpleCoin: 1 } }, TamakoroSliderGalaxy: { [-1]: { ManualPurpleCoin: 1 } }, MemoryRoadGalaxy: { [-1]: { NoStarChance: 1 } }, OmoteuLandGalaxy: { 2: { NoStarChance: 1 }, 3: { NoStarChance: 1 } }, VsKoopaLv3Galaxy: { 1: { PeachStarGet: 1 } },
};
/** The same for the stars that these give (AppearPowerStarObj): the music goes on when they appear. */
export const QUIET_GIVERS = ['パマタリアンハンター', '花さか監視[パワースター]'];
/** Colours of the stars (PowerStarColor). */
export const STAR_COLORS = [[0, 'Yellow', '#ffd84a'], [2, 'Green', '#5fd35f'], [3, 'Red', '#ff5a4a']];
export const STAR_TYPES = [['Normal', 'Power Star'], ['Hidden', 'Hidden star'], ['Seeker', 'Green star to look for'], ['Grand', 'Grand Star']];
/** Planets with collision that are round, or nearly: the ones a new galaxy is best begun on. */
export const ROUND_PLANETS = ['FlowerBlossomRellayPlanet', 'BigRelayPlanetA', 'YoshiBoxBreakPlanet', 'HomeCenterRellayPlanet', 'BellyDragonLv2Planet', 'CannonRelayPlanet', 'YukkinaBodyPlanet', 'JewelRelayPlanetA', 'BellyDragonLv1Planet', 'SkateHolePlanet', 'WaterSphereCoralPlanet', 'WaterAcrossSpherePlanet', 'GoroRockSwanpAcrossPlanet', 'TamakoroPolePlanet', 'GhostMazePlanet', 'KoopaJrLv2FloatPlanet', 'VsKingTossinPlanet', 'BattleMerameraPlanet', 'BattleMogucchiPlanet', 'BattleUnizoLandPlanet', 'BattleWanwanSearchPlanet', 'BattleKaninaPlanet', 'BattleAsteroidStartPlanet', 'DinoPackunBabyBattlePlanet', 'DinoPackunBattlePlanet', 'DinoPackunBattleLv2Planet', 'KoopaBattleLv1Planet', 'KoopaBattleLv2Planet', 'KoopaBattleLv3Planet'];
export const MODES = [[0, 'Galaxy', 'A normal level with its stars.'], [2, 'Hub', 'The place that leads to the galaxies: Star Bits and coins go to the total, stars are brought back here, and its cutscenes can follow the progress.'], [1, 'Other scene', 'A place without stars of its own, for a prologue or the credits.']];
/** Where the game goes (StageInfo). */
export const EXITS = [
  ['OnStarGet', 'After a star', 'Back to the place Mario came from'], ['OnExit', 'When leaving from the pause menu or the star menu', 'Back to the place Mario came from'],
  ['OnDeath', 'When Mario dies', 'Back to the last checkpoint'], ['OnGameOver', 'At game over', 'To the last place the game was saved'],
];
/** Things the game remembers by itself: what they are, and how it writes them. */
export const GAME_FLAGS = [
  ['ハチマリオ初変身', 'Bee Mushroom found'], ['テレサマリオ初変身', 'Boo Mushroom found'], ['ホッパーマリオ初変身', 'Spring Mushroom found'], ['ファイアマリオ初変身', 'Fire Flower found'], ['アイスマリオ初変身', 'Ice Flower found'], ['無敵マリオ初変身', 'Rainbow Star found'], ['ゴロ岩マリオ初変身', 'Rock Mushroom found'], ['雲マリオ初変身', 'Cloud Flower found'],
  ['ドリル初ゲット', 'Spin Drill found'], ['ライフアップキノコ解説', 'Life Mushroom found'], ['１ＵＰキノコ解説', '1-Up Mushroom found'], ['ヨッシー出会い', 'Yoshi met'], ['コメットメダル解説', 'Comet Medal found'], ['タマコロチュートリアル', 'Starball tutorial done'], ['グライバードチュートリアル', 'Flying tutorial done'], ['銀行屋キノピオ初回', 'Bank Toad used'],
  ['スターピースカウンターストップ', 'All Star Bits that can be held'], ['コインカウンターストップ', 'All coins that can be held'], ['ルイージプレイ済', 'Played as Luigi'],
];
/** Saved values (GameEventValueTable): [id, title, what it is for, pattern, how to write it, value to start with]. {g} galaxy, {n} number, {i} second number. */
export const VALUES = [
  ['event', 'Cutscene of the hub', 'Remembers that this cutscene has been seen.', /^顔惑星イベント番号\/(\d+)$/, '顔惑星イベント番号/{n}'],
  ['chimpHigh', 'High score of the Chimp', 'The best score of the player in this star.', /^ベストスコア\[(.+)_(\d+)\]\/hi$/, 'ベストスコア[{g}_{n}]/hi'],
  ['chimpLow', 'High score of the Chimp, first value', 'Always 0.', /^ベストスコア\[(.+)_(\d+)\]\/lo$/, 'ベストスコア[{g}_{n}]/lo'],
  ['raceBest', 'Best time of a race', 'The best time of the player.', /^グライダー\[(\d+)\]\/hi$/, 'グライダー[{n}]/hi'],
  ['raceTime', 'Time to beat in a race', 'In sixtieths of a second: 1:30 is 5400.', /^グライダー\[(\d+)\]\/lo$/, 'グライダー[{n}]/lo'],
  ['silver', 'Silver star', 'Keeps a silver star that was taken, also after leaving.', /^StrayTico\[(.+?)(\d)_(\d+)\]$/, 'StrayTico[{g}{n}_{i}]'],
  ['lumaCoins', 'Hungry Luma, coins', 'How many coins it has eaten.', /^TicoFatCoin\[(.+)_(\d+)\]$/, 'TicoFatCoin[{g}_{n}]'],
  ['lumaBits', 'Hungry Luma, Star Bits', 'How many Star Bits it has eaten.', /^TicoFatStarPiece\[(.+)_(\d+)\]$/, 'TicoFatStarPiece[{g}_{n}]'],
  ['deaths', 'Times Mario died', 'Shown where a file is chosen.', /^累積死亡回数$/, '累積死亡回数'], ['overs', 'Game overs', '', /^累積ゲームオーバー回数$/, '累積ゲームオーバー回数'],
  ['timeLow', 'Play time, first half', 'Both halves are needed.', /^累積プレイ時間\/lo$/, '累積プレイ時間/lo'], ['timeHigh', 'Play time, second half', 'Both halves are needed.', /^累積プレイ時間\/hi$/, '累積プレイ時間/hi'], ['bank', 'Interest of the Bank Toad', 'Needed when the Bank Toad is used.', /^銀行屋キノピオ\[利子\]$/, '銀行屋キノピオ[利子]'],
];
/** Settings of the whole game (GameSettings): [type, title, text, kind, column]. */
export const SETTINGS = [
  ['PlayerLeft', 'Lives at the start', 'Also after a game over.', 'number', 'Param00Int'], ['Player', 'Who the game starts with', '', [['Mario', 'Mario'], ['Luigi', 'Luigi']], 'Data'], ['LoadIcon', 'Icon while loading', '', [['o', 'Shown'], ['x', 'Not shown']], 'Data'],
  ['AllCompleteMessage', 'Letter for finishing everything', 'Sent to the message board of the console.', [['o', 'Sent'], ['x', 'Not sent']], 'Data'], ['MaxPages', 'Pages of the star list', '', 'number', 'Param00Int'],
  ['StarColorStart', 'First Power Star in the font', 'The character of the yellow one; the other colours follow it.', 'number', 'Param00Int'], ['CometColorStart', 'First comet star in the font', '', 'number', 'Param00Int'], ['GrandColorStart', 'First Grand Star in the font', '', 'number', 'Param00Int'],
];
/** How a piece of music changes while it plays (TrackControl). */
export const CHANGE_TYPES = [[0, 'Only by areas'], [1, 'Drums while on Yoshi'], [2, 'Other version under water'], [3, 'Other version while time is slow'], [4, 'Drums on Yoshi, faster with a Dash Pepper'], [5, 'With a Fire Flower'], [6, 'With meteors in the air'], [7, 'Not used']];
export const MUTE_TYPES = [[5, 'Second version instead of the first (music areas)'], [6, 'Second version instead of the first (slow time)'], [8, 'Drums on track 15 of a sequence'], [11, 'Second part over the first'], [13, 'Second version, and drums on track 15'], [16, 'Drums on track 15 of a sequence (other)'], [17, 'Second part over the first (drums on Yoshi)'], [18, 'Second version instead of the first (gravity)']];

/** What characters can ask and do in a conversation: [first digit, id, title, text, what the other digits are]. */
export const FLOW_ASKS = [
  [0, 'Something of this character', 'Only some characters know how to answer.', null], [1, 'Has this many coins', 'The total when in a hub.', 'coins'], [2, 'Has this many purple coins', '', 'coins'], [3, 'Has this many Star Bits', 'The total when in a hub.', 'Star Bits'], [4, 'Has this much health', '', 'health'], [5, 'Has this many stars', '', 'stars'], [6, 'Has this power-up', '', 'power-up'], [7, 'A progress check is passed', 'One of the list of the galaxy.', 'check'], [15, 'Something of a script', 'Answered by code.', 'number'],
];
export const FLOW_DOES = [
  [0, 'Something of this character', 'Only some characters do something.', null], [1, 'Give the Power Star', '', null], [2, 'Put a number in the next message', '', [[0, 'Stars'], [1, 'Star Bits'], [2, 'Coins'], [3, 'Purple coins'], [4, 'Score']]], [3, 'Mario loses, as in a minigame', '', null], [4, 'Start the galaxy again', '', null], [5, 'Go somewhere', 'One of the warps of the galaxy.', 'warp'],
  [6, 'Give coins', '', 'coins'], [7, 'Give Star Bits', '', 'Star Bits'], [8, 'Take coins', 'It does not see whether there are enough.', 'coins'], [9, 'Take Star Bits', 'It does not see whether there are enough.', 'Star Bits'], [10, 'Information window', '', [[0, 'Open it'], [1, 'Wait until it is closed']]], [15, 'Something of a script', 'Done by code.', 'number'],
];

const YES = [[-1, 'No'], [1, 'Yes']], WIPES = [[-1, 'White'], [0, 'Black'], [1, 'Circle'], [2, "Mario's head"], [3, "Bowser's head"], [4, 'Game over']];
const o = (name, text = '', values = undefined) => ({ name, text, ...(values ? { values } : {}) });
const doc = (title, notes, options = {}) => ({ title, notes, options: Object.fromEntries(Object.entries(options).map(([i, v]) => [`Obj_arg${i}`, v])) });
/** Objects only this engine has: name → [kind, documentation]. */
export const NEW_OBJECTS = {
  ScenarioSwitch: ['object', doc('Progress switch', 'Before the level starts it looks at the progress of the player: when its check is passed it turns switch A on and B off; when it is not, the opposite. Those higher in the list go first. The checks are in the window of Galaxy Level Engine.', { 0: o('Check', 'Number of the check in the list of the galaxy.'), 1: o('Do nothing when it is not passed', '', YES) })],
  SetFlagSwitch: ['object', doc('Switch that saves', 'When switch A turns on, it writes something into the save file.', { 0: o('Entry', 'Number of the entry in the list of the galaxy.'), 1: o('Turn the flag', '', [[0, 'Off'], [1, 'On']]), 2: o('New value', 'For the saved value of the entry.') })],
  DemoSwitch: ['object', doc('Switch for cutscenes', 'Turns switches on and off during a cutscene. As an actor of the cutscene, its action 5 turns A on, 6 turns B on, 12 turns A off and 13 turns B off.')],
  InfoDisplayObj: ['object', doc('Information window', 'Shows a message when the switch it waits for turns on, or in a cutscene. Its message is called InfoDisplayObj and the number in "Message".', { 0: o('Place on the screen', '', [[0, 'Top'], [1, 'Middle'], [2, 'Bottom']]), 1: o('Wait before the A button', 'In sixtieths of a second.'), 2: o('Message shared by all galaxies', 'It is then read from SceneCommonMessage.', YES), 3: o('Stop the cutscene while it is open', '', YES) })],
  MiniComet: ['object', doc('Little comet', 'Only to be shown, for instance in the cutscene that tells about the comets.')],
  StageResultObj: ['object', doc('Results and saving', 'Shows the results and saves the game in the middle of a cutscene: its action 1 moves Mario here, action 3 starts it.', { 0: o('What is kept', '', [[-1, 'Coins, Star Bits and Comet Medal'], [0, 'Nothing'], [1, 'Coins'], [2, 'Star Bits'], [3, 'Coins and Star Bits'], [4, 'Comet Medal'], [5, 'Coins and Comet Medal'], [6, 'Star Bits and Comet Medal']]), 1: o('Do not save', '', YES), 2: o('Do not show the results', '', YES), 3: o('How it saves', '', [[0, 'By itself, with a message'], [1, 'After asking'], [2, 'By itself, without a word']]) })],
  GalaxyInfoArea: ['area', doc('Galaxy picture', 'Shows the picture and the stars of a galaxy while Mario is inside, or how many stars it still needs.', { 0: o('Galaxy', 'Its row in the star list, from 0.'), 1: o('Stars still needed', '', [[-1, 'All of them'], [0, 'Only those missing']]) })],
  QuickWarpArea: ['area', doc('Warp inside the galaxy', 'Takes Mario to a named position called QuickWarpPos and a number, without loading. At most 64 of these and of the warps to other galaxies in one level.', { 0: o('Position', 'Number of the named position (QuickWarpPos…).'), 1: o('Wait', 'How long the screen stays closed, in sixtieths of a second.'), 2: o('How the screen closes', '', WIPES), 3: o('Time to close', 'In sixtieths of a second.'), 4: o('How it opens again', '', WIPES.slice(0, 4)), 5: o('Time to open', 'In sixtieths of a second.'), 6: o('And also', '', [[0, 'Nothing'], [1, 'Loading icon'], [2, 'Lose the power-up'], [3, 'Loading icon, lose the power-up'], [4, 'Camera of the position'], [5, 'Loading icon, camera'], [6, 'Lose the power-up, camera'], [7, 'All three']]), 7: o('Nearest up to', 'When set, the nearest position between the first number and this one is used.') })],
  RestartArea: ['area', doc('Checkpoint', 'From here on Mario comes back at this start point.', { 0: o('Start point', 'Its number, in the same zone.') })],
};
/** Objects of the game that work in another way. */
export const CHANGED_OBJECTS = {
  SceneChangeArea: doc('Warp to another galaxy', 'Takes Mario to one of the warps listed in this zone (window of Galaxy Level Engine). At most 64 of these and of the warps inside a galaxy in one level.', { 0: o('Warp', 'Number of the warp in the list of this zone.'), 1: o('The picture freezes', '', [[-1, 'Yes'], [0, 'No']]), 2: o('How the screen closes', '', WIPES), 3: o('Time to close', 'In sixtieths of a second.'), 6: o('Time for the music to fade', 'It does not work in version 3.'), 7: o('Music goes on', 'Better not to use it.', YES) }),
  TicoFatCoin: doc('Hungry Luma (coins)', 'Wants coins. Use the switch it appears with, not the one that wakes it. What it has eaten is kept in a saved value.', { 0: o('Number', 'Its own in this galaxy: the saved value is called by it.'), 1: o('Coins', 'How many it wants (usually 5).'), 2: o('Comes back every time', '', [[-1, 'No'], [0, 'Yes']]), 6: o('Message afterwards', 'InformationTicoFat and this number.'), 7: o('Camera of its own', '', YES) }),
  TicoFatStarPiece: doc('Hungry Luma (Star Bits)', 'Wants Star Bits. Keep two of them well apart. What it has eaten is kept in a saved value.', { 0: o('Number', 'Its own in this galaxy: the saved value is called by it. Without one it comes back every time.'), 1: o('Star Bits', 'How many it wants (usually 25).'), 6: o('Message afterwards', 'InformationTicoFat and this number.') }),
  SuperDreamer: doc('Guide', 'Helps the player to finish the star, which then becomes bronze.', { 7: o('Stars that become bronze', 'Add the numbers of the stars: 1 is star 1, 2 star 2, 4 star 3, 8 star 4, 16 star 5, 32 star 6, 64 star 7, 128 star 8.', [[-1, 'All'], [0, 'None'], [1, 'Star 1'], [2, 'Star 2'], [4, 'Star 3'], [8, 'Star 4'], [16, 'Star 5'], [32, 'Star 6'], [64, 'Star 7'], [128, 'Star 8']]) }),
  MameMuimuiScorer: doc('Skating game', '', { 0: o('Score to reach', 'Usually 500.'), 1: o('Time', 'In seconds, usually 40.'), 2: o('File with the enemies', 'MameMuimuiScorerLv and this number. It must be set.'), 7: o('Power Star', 'Its number. It must be set.') }),
  TogepinScorer: doc('Bowling game', '', { 0: o('Score to reach', 'Usually 5000.'), 7: o('Power Star', 'Its number. It must be set.') }),
  GhostAttackGhost: doc('Luigi ghost', 'Up to 8 in a level. Use the switch that wakes it, not the one it appears with.', { 0: o('At the end', '', [[-1, 'Holds the star'], [1, 'Sleeps']]), 1: o('Under water in 2D', '', [[-1, 'No'], [0, 'Yes']]), 7: o('Recording', 'GhostAttackGhostData and this number, in the Ghost archive of the galaxy.') }),
  StaffRollDemoObj: doc('Credits', 'The credits run over the game when the switch it waits for turns on; switch B stops them for a while, and the "dead" switch turns on at the end.'),
  SuperSpinDriver: { options: {}, extra: 'With Galaxy Level Engine, switch B keeps it empty while it is on.' },
};
/** Objects the engine takes away: the game would crash or do nothing. */
/** What version 2 does not have: rules of a star, objects, and what it does with some of the game's own. */
export const ONLY_3 = { rules: ['NoBootOut', 'NoWelcome', 'NoScenarioTitle', 'PauseVol'], objects: ['SetFlagSwitch', 'InfoDisplayObj', 'StageResultObj', 'QuickWarpArea', 'GhostAttackGhost', 'StaffRollDemoObj', 'TicoFatCoin', 'TicoFatStarPiece', 'SuperDreamer'] };
export const GONE_OBJECTS = ['KinopioPostman', 'MarioFaceShipNpcRegister', 'GrandStarReturnDemoStarter', 'MarioFacePlanet', 'ItemRoomDoor', 'MarioFacePlanetTakeOffDemoObj', 'MarioFaceAfterGrandStarTakeOffDemoObj'];
/** The engine has put code of its own where the one of these was: the game stops as it makes them. */
export const DEADLY_OBJECTS = ['MarioFacePlanetPrevious', 'WorldMapAccessPanel'];
/** A slip in the code of the engine, up to version 3.0.1: the Queen Bee is given the wrong things as she is made, and the game stops in every galaxy she is in.
 *  mark: the line that is in the wrong place; lines: they put it where the engine's own source has it now. The later line counts. */
export const QUEEN_FIX = { mark: 0x8034bf18, done: 0x8034c0d4, lines: [[0x8034bf18, '7FE3FB78'], [0x802c7770, '396100D0'], [0x802c7774, '48084964'], [0x8034c0d4, '4BF7B694']] };
/** The planet of the ship had code of its own too: under another name it is a planet like any other. [name, name of the copy] */
export const SHIP_PLANET = ['MarioFaceShipPlanet', 'ShipPlanet'];
/** People whose words the engine gives to the cutscene they take part in; it has room for 8 of them. */
export const TALKERS = ['Tico', 'Kinopio', 'KinopioBank', 'LuigiTalkNpc', 'Meister', 'Peach', 'PenguinMaster', 'Rosetta'], MOST_TALKERS = 8;
/** Objects whose places in the program it has taken for its own: the game knows them again from its list of objects. [name, what kind it is] */
export const LISTED_OBJECTS = [['SkyIslandPartsA', 'SimpleMapObj'], ['SkyIslandPartsB', 'SimpleMapObj']];
