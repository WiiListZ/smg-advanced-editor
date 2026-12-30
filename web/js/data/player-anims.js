// Which animation (.bck of MarioAnime.arc) belongs to each action of the player. A recording names the action,
// or has the number made of its name (nameHash in core/ghosts.js), which is what stands here. The actions with
// several files are mixed: slow walk, walk, run and rest, as much of each as the four tracks of the recording say.
const LIST = `
1yz09qh WalkSoft,Walk,Run,Wait;px7bpb SwimWait,SwimFlutterSurface,SwimFlutter,SwimDrift;15ath6v WalkSoft,Walk,TennisRun,TennisWait;
11slzho SlideHipForWard,SlideHipBackward,SlideHipLeft,SlideHipRight;wsh5o SlideHipForWard,SlideHipBackward,SlideHipLeft,SlideHipRight;ry8323 BallIdle,BallWalkSoft,BallWalk,BallRun;
f8ehhg Wait,WaitSlopeL,WaitSlopeR;u90gd0 Wait,WaitSlopeD,WaitSlopeU;11ql2e4 TubeSlide,TubeSlideLeft,TubeSlideRight;t5h4yi GliBirdGlideWait,GliBirdGlideTurnL,GliBirdGlideTurnR;
t55ax3 GliBirdGlideDown,GliBirdGlideTurnL,GliBirdGlideTurnR;t56af5 GliBirdGlideDownFast,GliBirdGlideTurnL,GliBirdGlideTurnR;
t2tjnk GliBirdGlideUp,GliBirdGlideTurnL,GliBirdGlideTurnR;1ak7fvi SquatWait,SquatWalk;14mea9x Run,Wait;16xdk03 BallSquat,BallWalk;rzo5ef Jump;fcfzrf Jump2;fcfzrg JumpRoll;
rfj9j0 JumpTurn;caedxs AirControl;m40ts9 Rise;wet2rt FlickAir;plv413 Rolling;19yqa8g Bounce;1s37k30 GravityChange;18a8qff JumpTwin;dtjdl BeeBallHit;19sw29c Bury;16n9bab Bury;
ivwcj2 BuryStandWait;181d201 BuryStandEnd;hclkd4 CannonFlyLand;1kc3gjx HopperWaitA;1kc3gjy HopperWaitB;1pawl9d HopperWaitA;1pawl9e HopperWaitB;t0zdnb HopperRunA;t0zdnc HopperRunB;
q4lio2 HopperJumpA;q4lio3 HopperJumpB;btuoqu HopperWallJump;14c8fj2 HopperMarioHipDropStart;zlceta HopperMarioHipDrop;xpk6ha Jump;xpk6hb JumpPress2nd;xpk6hc JumpPress3rd;
1kfgdcl PullBack;15qv4x0 PullBackLand;1pmv4c6 WarpPodStart;1pmyalu WarpPodEnd;isl4mz JumpBroad;1yz37nz Land;1xadyfn Jump2Land;1xadyfo JumpRollLand;5dmub8 JumpTurnLand;
ay9bey JumpBroadLand;1qye5uh LandStiffen;2sx1mn LandSlope;pkq6g4 Land;71ac5d HipDropStart;en1e5d HipDrop;71be28 HipDropLand;716ddz LandRotation;1jkoted LandRotation;1latkg6 Fall;
1owgfg6 HipDropHomingStart;1ajht3q HipDropHoming;1owhhd1 HipdropHomingLand;18zqhsu SlipUp;1f9pvnb HangSlipUpStart;1u8496t HangSlipUp;1m6bz6o BeeFly;11uioyk BeeFlyWait;
1x1til BeeLand;1vhrgyp BeeWait;1gi5yps BeeCreepWallWalk;1udeqsf BeeJump;13e4p9t BeeWallJump;b653on BeeCreepWait;992c8k BeeCreepWalk;98ytho BeeCreepLand;1oe3mix BeeHipDropStart;
v8iap5 BeeHipDrop;1oe4ofs BeeHipDropLand;7d5ydm BeeHipDropLand;14is9fw WalkBury;1spg4eq WalkSticky;1yz6kx4 Fall;fk6ln6 FooStart;ihfvqq FooFly;fk5r49 FooFlyStart;ihccz5 FooWait;
ih8taa FooEnd;ihcd25 LandSlope;1ye1ncz FooSpin;joo7qh WallJump;1v8xhky WallSlide;1h8pdyd WallKeep;jfs5iz Push;1f3sq7 WallWalkL;1pjw02 WallWalkR;16lumf0 WallWait;f0giu2 Push;
1ykccir WallHit;10hrnn6 WallHitLand;1vl0a4a WallHit;1819vlm Stagger;q8hvez WaitHold;fajhk8 WaitSlopeL;flbid7 WaitSlopeR;19tru0t WaitSlopeD;mznid2 WaitSlopeU;1yytpau Run;
1yz6zzl Walk;1yz5nsg WalkSoft;paly4x RunDash;181cw0v WalkBury;1v6cun0 WalkBuryJumpLow;1v6cun1 WalkBuryJumpLow2;1ularc WalkBuryJumpHi;ad2zi2 Press;1k6c94n PressRecover;1k66bji Jump;
169xbvi Brake;cvsg1x Run;15psg03 Turn;p2c016 Run;93f42p RunEnd;duxmo8 Brake;loue0s SkateL;loue1b SkateR;ijk3bh SkateSwitchL;ijk3c0 SkateSwitchR;gtg0ql SkateBackL;gtg0r4 SkateBackR;
effy9o SkateTurn;11e8eol SquatWait;1ak9bw5 SquatStart;1akci5t SquatEnd;nzyj8d SlideStmach;7cmcjy SlideStmachEnd;18wa42z SlideHipEnd;1fe3c04 Sleep;1fe3c05 SleepLie;
198w3b4 BattleWait;1yz10c2 Run;akskt3 CarryStart;197ar4j CarryAirStart;lnrws CarryStartShort;amhv9d CarryWait;1hz8bls PullOut;y7culf PullOutWait;pg3u3v CarryDrillStart;
671t5s CarryDrillShortStart;1rkqrr2 CarryDrillWait;1hcqjay Swing;1wxbvrl SwingThrow;s63shc CoinGet;dhs41m Spin2nd;1y7ps2 Spin2nd;gmm003 Spin2nd;ulbi17 Spin2nd;10qongs Kick;
13umr4u Jump;d6ll89 SquatEnd;1bl91ka SpinLow;1yz3xtx Throw;1kquw6p Throw;14wo0o4 ThrowBoth;1btzc2p FireSpin;1v8gjfh FireSpin;ssj77z HangStartUnder;3fh9cz HangWait;ssmdhn HangUp;
150goow HangUp;ssm6cm HangStart;1ck4y3w JumpBack;oqyhq3 JumpBackLand;1ake5pl SquatWalk;1wlpcyc RunSlope;6o9ke SlideStomachRecover;a3bipk SlideHipRecover;jl3d9g RunSlope;
10f0n4b Stagger;ucvkhk Walk;1a2zkrk SwimWait;1diqk7i SwimBreast;gqqfup SwimBreastSurface;pxbayq SwimDive;oi4kxn LandWater;5rwxt9 LandWaterDive;miaa2i SwimRise;
ogia46 SwimStartSurface;g1qj6m SwimSpinSurface;1ctqnjf SwimSpin;11nzl2w SwimSpinAttack;dokmwb SwimSpinAttackSurface;t73oxu SwimJump;1xiun0e SwimDamageSmall;
1760luv SwimFlutterBoardDamageSmall;1760lv6 SwimDamageMiddle;j6lnol SwimDamageMiddleSurface;127yw49 SwimDamageMiddleSurfaceLand;q55b9s SwimFlutterboard;1fmyijw SwimDamageMiddle;
1gk1vc4 SwimFlutterboardThrow;1fmvca8 SwimFlutterBoardStart;1l0ijwn SwimFlutterboardTurn;1cxk9l0 SwimDie;1l85f50 SwimTurnL;1l85f5j SwimTurnR;1tqhd7d SwimWallHit;
1l85f1o SwimTurnForward;dbrham SlideStmachEnd;ruworv DiveWait;sdl1ao Dive;syatwt DiveBack;c9i4pd Land;8aq5tv LandRotation;djl8pf SwimDashRing;1t2qfyd SwimDashRingStart;
10zmrk6 SwimFlutterBoardDashRingStart;z7kln8 SwimFlutterBoardDashRing;15wfsto SwimGetUp;7y6y09 DamageSmallFront;5k7ig2 DamageSmallBack;cxoi28 Rise;twth18 DamageMiddleFront;
sap5rs DamageMiddleFrontAir;sardaj DamageMiddleFrontLand;kzd1sj DamageMiddleBack;bfahb DamageMiddleBackAir;bhi02 DamageMiddleBackLand;amh4yx DamageFire;eaexvw DamageBit;
j9wgap FireRun;mza8a1 FireRunStart;6dw7yp DamageElectric;q5m48d DamageElectricEnd;1bxpaa5 FireRun;3blkco DamageStart;88zis7 Land;11g26pe DamageWait;xay1ww Wait;1yz9grm Freeze;
1wnha6u IceFlick;a5xlka DamageNumb;19kvi55 DamageNumbEnd;1aj6ngd DamageFlick;1u0syxl DamageFlickEnd;fb7j1g DamageWeakFront;vao1eo DamageWeakFrontAir;vaq8xf DamageWeakFrontLand;
w0kmx3 Blow;kv3lmv DieSit;5yy3t DieElectric;10lndf3 DieFire;1g6y4le DieOver;1xsx9so DieUnder;mlqsuo DieFall;rq8bur DieBlackHole;1v8vm6g DieSit;t54lpn DieOver;1yd76hl DieEvent;
ma31oi DieSwimEvent;1e9vgvw DieBury;dziiu9 TennisShotL;dziius TennisShotR;dziix8 TennisShotM;dziiu8 TennisShotAir;7wrjmw TennisWait;99j0r4 ElementGet;umvay2 ElementGetGround;
91oqk9 Spin;36t4nh SpinGround;cydmsw IceSpin;jilgql IceSkateSpin;jiq3mb IceSpin;ag3mpl BeeSpin;1foh0sd BeeSpinGround;12tlht3 CloudSpin;11hdtyj CloudSpinGround;jinw6k IceSpinAir;
qjxr33 IceJump;56tzh7 IceJump2;56tzh8 IceJump3;1ui8okv IceJumpLand;1d95tsi IceJumpStopLand;15hxznj TubeSlideWallHit;12g3u97 TubeSlideLand;1xyduib TubeSlideJump;
19ab9gk TubeSlideDamage;6kcilv TubeSlideDamageLand;1yz03yc Watch;1yd23do Watch;1tfzhan EarthenPipeJumpQuick;q67s1p RollingRockEnd;sr9pmj RollingRockHitEnd;m4qx6v YoshiGetOff;
j1e6r8 Wait;1yyyiuk Wait;tz902 Wait;17lgs55 Wait;r38he9 Wait;moml76 Wait;8o4hco Wait;nogut3 Wait;ykrcp7 Wait;ykpp5f Wait;6u24tc Wait;aicr0u Throw;k3iwar Throw;1fbq5t7 Wait;
1sihk4s Wait;c6mpjo Wait;18phaqp RunDash;ai35wn Run;aiggle Walk;aif4e9 WalkSoft;1txt06g Jump;mym7n7 BoneBreakStart;myo9pz BoneBreakWait;mypdwv BoneBreakEnd;1vwue0c StageStartGround;
1vwue0d LandScenarioStart;hj6u7w GoThrough;1yd456g RaceStart;ijho90 RaceStartCrouch;3mrb2z RaceStartGhost;1cgjpv8 WinGhost;1cgnzv6 AppearGhost`;
export const PLAYER_ANIMS = new Map(LIST.trim().split(/[;\n]+/).map((l) => { const [h, f] = l.split(' '); return [parseInt(h, 36), f.split(',')]; }));
/** Luigi has some of his own. */
export const LUIGI_ANIMS = { Run: 'LuigiRun', Jump: 'LuigiJump', JumpRoll: 'LuigiJumpRoll', JumpBack: 'LuigiJumpBack', RunEnd: 'LuigiRunEnd', Spin: 'LuigiSpin', SpinGround: 'LuigiSpinGround', SpaceFlyShort: 'LuigiSpaceFlyShort', Wait: 'LuigiWait', WaitSlopeL: 'LuigiWaitSlopeL', WaitSlopeR: 'LuigiWaitSlopeR', WaitSlopeU: 'LuigiWaitSlopeU', WaitSlopeD: 'LuigiWaitSlopeD' };
