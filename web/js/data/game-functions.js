// Every function of Galaxy 2 a script can call by its real name, taken from Syati's headers: MR.startSystemSE(…).
// Only those the game has and whose values a script can give or receive. One line for each name:
//   name result:values | the same name with other values
// result: - nothing · n number · i whole number · b yes or no · s text · w text to show · v place · P place (pointer) · o object · h sensor · y screen
// values: the same letters, and p place that may be missing · 0 none · t none (a triangle) · m none (a matrix) · V N I B given back (place, number, whole number, yes or no) · X Y Z W given and given back
export const GAME_FUNCTIONS = `
# MR
accelerateRailCoordSpeed -:o,n
acosEx n:n
activateChipLayout -:
activateDefaultGameLayout -:
activeStarPointerGuidance -:
addBodyMessageSensor h:o actor,i sensorType
addBodyMessageSensorEnemy h:o actor
addBodyMessageSensorMapObj h:o actor
addBodyMessageSensorMapObjPress h:o actor
addBodyMessageSensorReceiver h:o actor
addCometTimer -:i
addEffect -:o actor,s effectName
addEffectHitNormal -:o actor,s effectName
addHitSensor h:o actor,s sensorName,i sensorType,i receiverCount,n radius,v offset
addHitSensorAtJoint h:o actor,s sensorName,s jointName,i sensorType,i receiverCount,n radius,v offset
addHitSensorAtJointEnemy h:o actor,s sensorName,s jointName,i receiverCount,n radius,v offset
addHitSensorAtJointEnemyAttack h:o actor,s sensorName,s jointName,i receiverCount,n radius,v offset
addHitSensorAtJointMapObj h:o actor,s sensorName,s jointName,i receiverCount,n radius,v offset
addHitSensorAtJointMapObjSimple h:o actor,s sensorName,s jointName,i receiverCount,n radius,v offset
addHitSensorAtJointNpc h:o actor,s sensorName,s jointName,i receiverCount,n radius,v offset
addHitSensorBinder h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorCallback h:o actor,s sensorName,i sensorType,i receiverCount,n radius
addHitSensorCallbackBinder h:o actor,s sensorName,i receiverCount,n radius
addHitSensorCallbackEnemyAttack h:o actor,s sensorName,i receiverCount,n radius
addHitSensorCallbackEye h:o actor,s sensorName,i receiverCount,n radius
addHitSensorCallbackMapObj h:o actor,s sensorName,i receiverCount,n radius
addHitSensorCallbackPriorBinder h:o actor,s sensorName,i receiverCount,n radius
addHitSensorCallbackRide h:o actor,s sensorName,i receiverCount,n radius
addHitSensorEnemy h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorEnemyAttack h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorEye h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorMapObj h:o actor,s sensorName,i receiverCount,n radius,v offset | h:o actor,s sensorName
addHitSensorMapObjMoveCollision h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorMapObjSimple h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorMtx h:o actor,s sensorName,i sensorType,i receiverCount,n radius,m mtx,v offset
addHitSensorMtxAnimal h:o actor,s sensorName,i receiverCount,n radius,m mtx,v offset
addHitSensorMtxEnemy h:o actor,s sensorName,i receiverCount,n radius,m mtx,v offset
addHitSensorMtxEnemyAttack h:o actor,s sensorName,i receiverCount,n radius,m mtx,v offset
addHitSensorMtxRide h:o actor,s sensorName,i receiverCount,n radius,m mtx,v offset
addHitSensorNpc h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorPriorBinder h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorPush h:o actor,s sensorName,i receiverCount,n radius,v offset
addHitSensorRide h:o actor,s sensorName,i receiverCount,n radius,v offset
addMessageSensorReceiver h:o actor,s sensorName
addPlayerLeft -:i lives
addRandomVector -:V,v,n
addShadowVolumeBox -:o actor,s shadowName,v size | -:o actor,s shadowName,v size,m dropPosMtx
addShadowVolumeCylinder -:o actor,s shadowName,n radius
addShadowVolumeFlatModel -:o actor,s shadowName,s shadowModelName,m dropPosMtx
addShadowVolumeLine -:o actor,s shadowName,o startActor,s startShadowName,n fromWidth,o endActor,s endShadowName,n toWidth
addShadowVolumeOval -:o actor,s shadowName,v size,m dropPosMtx
addStarPiece -:i itemCount
addToAttributeGroupSearchTurtle -:o actor
addToClippingTarget -:o
addTransMtx -:m,v
addTransMtxLocal -:m,v
addTransMtxLocalX -:m,n
addTransMtxLocalY -:m,n
addTransMtxLocalZ -:m,n
addVelocity -:o,v
addVelocityAwayFromTarget -:o,v,n
addVelocityClockwiseToTarget -:o,v,n
addVelocityFromPush -:o,n,h,h
addVelocityFromPushHorizon -:o,n,h,h
addVelocityJump -:o,n
addVelocityKeepHeight -:o,v,n,n | -:o,v,n,n,n
addVelocityKeepHeightUseShadow -:o,n,n,n,s | -:o,n,n,n,n,s
addVelocityLimit -:o,v
addVelocityMoveToDirection -:o,v,n
addVelocityMoveToTarget -:o,v,n | -:o,v,n,n,n,n
addVelocityMoveToTargetHorizon -:o,v,n | -:o,v,n,n,n,n
addVelocitySeparateHV -:o,v,n,n | -:o,h,h,n,n
addVelocityToCollisionNormal -:o,n
addVelocityToGravity -:o,n
addVelocityToGravityOrGround -:o,n
adjustmentRailCoordSpeed -:o,n,n
appearAirBubble -:v,i
appearClipAreaDrop b:v,n
appearCoinAgainstGravity b:o host,v position,i numItems
appearCoinCircle b:o host,v position,i numItems
appearCoinPop b:o host,v,i numItems
appearCoinPopToDirection b:o host,v position,v direction,i numItems
appearCoinToVelocity b:o host,v position,v velocity,i numItems
appearEventPowerStar -:s,i,p,b,b,b
appearInformationMessage -:w message,b
appearInformationMessageCenter -:s messageName,b
appearInformationMessageDown -:s messageName,b
appearInformationMessageUp -:s messageName,b
appearPowerStarContinueCurrentDemo -:o host,v position
appearPowerStarWithoutDemo -:o host
appearStarPiece b:o host,v position,i numItems,n radius,n height,b
appearStarPieceToDirection b:o host,v position,v direction,i numItems,n radius,n height,b
applyVelocityDampAndGravity -:o,n,n,n,n,n
attachSupportTicoToTarget b:o target
attenuateVelocity -:o,n
attenuateVelocityExceptDirection -:o,v,n
becomeContinuousBckPlayer -:
becomePlayerNormalJumpStatus -:
blendAngle b:n,n,n
calcActorAxis -:V,V,V,o
calcActorAxisY -:V,o
calcActorAxisZ -:V,o
calcAndSetBaseTRMtxFromGravityAndZAxis -:o actor,v zAxis
calcAnimDirect -:o actor
calcAreaMoveVelocity b:V velocity,v position
calcAttractMarioLauncherOrZero b:o actor,V dest,0 info,i host
calcCameraDistanceZ n:v
calcClippingRangeIncludeShadow -:V clippingPos,N clippingRadius,o actor,n minRadius
calcDemoPartStepRate n:s
calcDifferenceRailCoord -:o,n,n | -:o,n
calcDistance n:h,h,V | n:o,v | n:o,o
calcDistanceHorizonToCurrentPos -:o
calcDistanceHorizontal n:o,v,v | n:o,v
calcDistanceToCurrentAndNextRailPoint -:o,N,N
calcDistanceToNextRailPoint -:o,N
calcDistanceToPlayer n:o | n:v
calcDistanceToPlayerH n:o
calcDistanceToPlayerVGravity n:o
calcDistanceVertical n:o,v,v | n:o,v
calcDropShadowVector b:o actor,V dest,0 info,i host | b:o actor,v position,V dest,0 info,i host
calcDropShadowVectorOrZero b:o actor,v position,V dest,0 info,i host
calcFrontVec -:V,o
calcGravity -:o actor | -:o actor,v position
calcGravityAndDropShadowVector b:o actor,V dest,0 info,i host
calcGravityAndDropShadowVectorOrZero b:o actor,V dest,0 info,i host
calcGravityOrZero -:o actor | -:o actor,v position
calcGravitySpeed n:o
calcGravitySpeedAbs n:o
calcGravityVector b:o actor,V dest,0 info,i host | b:o actor,v position,V dest,0 info,i host
calcGravityVectorOrZero b:o actor,V dest,0 info,i host | b:o actor,v position,V dest,0 info,i host
calcHitPowerToWall n:o actor
calcJ3DModel -:o
calcMapGroundUpper b:V,o
calcModelBoundingRadius -:N dest,o actor
calcMomentRollBall -:V,v,v,n
calcMovingDirectionAlongRail -:o,X,v,n,b,W
calcMovingDirectionAlongRailH -:o,X,v,n,W
calcNearestRailCoord n:o,v
calcNearestRailDirection -:V,o,v
calcNearestRailPos -:V,o,v
calcNearestRailPosAndDirection -:V,V,o,v
calcNerveEaseInOutRate n:o actor,i step | n:o actor,i minStep,i maxStep
calcNerveEaseInOutValue n:o actor,i step,n min,n max | n:o actor,i minStep,i maxValue,n min,n max
calcNerveEaseInRate n:y layout,i | n:o actor,i step
calcNerveEaseInValue n:y layout,i,i,n,n | n:o actor,i step,n min,n max | n:o actor,i minStep,i maxValue,n min,n max
calcNerveEaseOutRate n:o actor,i step | n:o actor,i minStep,i maxStep
calcNerveEaseOutValue n:y layout,i,n,n | n:o actor,i step,n min,n max | n:o actor,i minStep,i maxValue,n min,n max
calcNerveParabolaValue n:o actor,i step
calcNerveRate n:o actor,i step | n:o actor,i minStep,i maxStep
calcNerveValue n:o actor,i step,n min,n max | n:o actor,i minStep,i maxValue,n min,n max
calcParabolicFunctionParam -:N,N,n,n
calcPerpendicFootToLine n:V,v,v,v
calcPerpendicFootToLineInside n:V,v,v,v
calcPlayerSpinPullVelocity -:V,v
calcPlayerWorldPadDir -:V,n,n
calcPointRadius2D n:v,n
calcPosBetweenSensors -:V position,h sensorA,h sensorB,n offset
calcPositionFrontOffset -:V,o,n
calcPositionUpOffset -:V,o,n
calcRailClippingInfo -:V,N,o,n,n
calcRailClippingInfoForMercator n:V,N,o,n,n
calcRailDirection -:V,o
calcRailDirectionAtCoord -:V,o,n
calcRailDirectionAtNextPoint -:V,o
calcRailEndPointDirection -:V,o
calcRailEndPointPos -:V,o
calcRailEndPointPosAndDirection -:V,V,o
calcRailEndPos -:V,o
calcRailPointPos -:V,o,i
calcRailPosAndDirectionAtCoord -:V,V,o,n
calcRailPosAtCoord -:V,o,n
calcRailPosFrontCoord -:V,o,n
calcRailStartPointPos -:V,o
calcRailStartPointPosAndDirection -:V,V,o
calcRailStartPos -:V,o
calcReboundVelocity b:V,v,n | b:V,v,n,n
calcReflectionVector b:V,v,n,n
calcRotate -:o,v,n
calcRotateY n:n,n
calcScreenPosition b:V,v
calcSensorDirection -:V direction,h fromSensor,h toSensor
calcSensorDirectionNormalize -:V direction,h fromSensor,h toSensor
calcSensorDistance n:h sensorA,h sensorB
calcSensorHorizonNormalize -:V horizon,v gravity,h fromSensor,h toSensor
calcSideVec -:V,o
calcStarPointerPosOnPlane -:V,v,v,i,b
calcStarPointerScreenDistanceToTarget b:o,N,i
calcStarPointerStrokeRotateMoment b:V,v,n,i
calcStarPointerWorldPointingPos -:V,v,i
calcStarPointerWorldVelocityDirectionOnPlane -:V,v,v,i
calcUpVec -:V,o
calcVecFromPlayerH -:V,o
calcVecFromTargetPosH -:V,o,v,p
calcVecToPlayer -:V,o
calcVecToPlayerH -:V,o,p
calcVecToTargetPosH -:V,o,v,p
calcVelocityAreaMoveOnGround b:V,o
calcVelocityAreaOrRailMoveOnGround b:V,o
calcVelocityLength n:o
calcVelocityMoveToDirection -:V,o,v,n | -:V,o,v,n,n,n,n
calcVelocityMoveToDirectionHorizon -:V,o,v,n | -:V,o,v,n,n,n,n
calcVelocityMoveToTarget -:V,o,v,n
calcVelocityRailMoveOnGround b:V,o
calcWhirlPoolAccelInfo b:v position,V accel
calcWorldStickDirectionXZ -:N,N,i | -:V,i
callAppearAllGroupMember -:o actor
callInvalidateClippingAllGroupMember -:o actor
callKillAllGroupMember -:o actor
callMakeActorAppearedAllGroupMember -:o actor
callMakeActorDeadAllGroupMember -:o actor
callRequestMovementOnAllGroupMember -:o actor
callValidateClippingAllGroupMember -:o actor
canStartDemo b:
captureScreenIfAllow -:s
changePlayerAnimAndStartBvaIfExist b:s
changePlayerItemLifeUp -:
changePlayerModeBee -:
changePlayerModeCloud -:
changePlayerModeFire -:
changePlayerModeFoo -:
changePlayerModeHopper -:
changePlayerModeIce -:
changePlayerModeInvincible -:
changePlayerModeRock -:
changePlayerModeTeresa -:
changePlayerModeYoshi -:
changeShowModelFlagSyncNearClipping b:o actor,n nearDistance
checkHitSegmentSphere b:v,v,v,n,V
checkHitSemilinePlane b:V,v,v,v,v
checkPassBckFrame b:o,n
checkPlayerSwingTrigger b:
checkStrikeBallToMap b:v,n
clamp i:i val,i min,i max | n:n val,n min,n max
clampLength -:V,v,n
clampVecAngleDeg -:V,v,n
cleanEventCameraTarget_temporally -:
clearBgmQueue -:
clearCurrentPlacementZoneId -:
clearFileLoaderRequestFileInfo -:b
clearGotCountStarPieceReceiver -:o host
clearHitSensors -:o actor
clearTextBoxMessageRecursive -:y layout,s paneName
clearZBuffer -:
closeSystemWipeCircle -:i
closeSystemWipeCircleWithCaptureScreen -:i
closeSystemWipeFade -:i
closeSystemWipeFadeWithCaptureScreen -:i
closeSystemWipeMario -:i
closeSystemWipeWhiteFade -:i
closeWipeCircle -:i
closeWipeFade -:i
closeWipeWhiteFade -:i
completeCameraParameters -:
connectToClippedMapParts -:o actor
connectToDrawTemporarily -:o obj
connectToScene -:o actor,i movementType,i calcAnimType,i drawBufferType,i drawType
connectToScene3DModelFor2D -:o actor
connectToSceneAir -:o actor
connectToSceneAreaObj -:o obj
connectToSceneCamera -:o obj
connectToSceneCollisionEnemy -:o actor
connectToSceneCollisionEnemyNoShadowedMapObjStrongLight -:o actor
connectToSceneCollisionEnemyStrongLight -:o actor
connectToSceneCollisionMapObj -:o actor
connectToSceneCollisionMapObjStrongLight -:o actor
connectToSceneCollisionMapObjWeakLight -:o actor
connectToSceneEnemy -:o actor
connectToSceneEnemyDecoration -:o actor
connectToSceneEnemyDecorationMovement -:o obj
connectToSceneEnemyDecorationMovementCalcAnim -:o obj
connectToSceneEnemyMovement -:o obj
connectToSceneEnvironment -:o actor
connectToSceneEnvironmentStrongLight -:o actor
connectToSceneIndirectEnemy -:o actor
connectToSceneIndirectMapObj -:o actor
connectToSceneIndirectMapObjStrongLight -:o actor
connectToSceneIndirectNpc -:o actor
connectToSceneItem -:o actor
connectToSceneItemStrongLight -:o actor
connectToSceneLayout -:o obj
connectToSceneLayoutDecoration -:o obj
connectToSceneLayoutFileSelect -:o obj
connectToSceneLayoutMovement -:o obj
connectToSceneLayoutMovementCalcAnim -:o obj
connectToSceneLayoutOnPause -:o obj
connectToSceneMapObj -:o actor
connectToSceneMapObjDecoration -:o actor
connectToSceneMapObjDecorationMovement -:o obj
connectToSceneMapObjDecorationStrongLight -:o actor
connectToSceneMapObjMovement -:o obj
connectToSceneMapObjMovementCalcAnim -:o obj
connectToSceneMapObjNoCalcAnim -:o actor
connectToSceneMapObjNoCalcAnimStrongLight -:o actor
connectToSceneMapObjNoMovement -:o actor
connectToSceneMapObjStrongLight -:o actor
connectToSceneMirrorMapObj -:o actor
connectToSceneMirrorMapObjDecoration -:o actor
connectToSceneNoShadowedMapObj -:o actor
connectToSceneNoShadowedMapObjStrongLight -:o actor
connectToSceneNoSilhouettedMapObj -:o actor
connectToSceneNoSilhouettedMapObjStrongLight -:o actor
connectToSceneNoSilhouettedMapObjStrongLightCalcAnim -:o actor
connectToSceneNoSilhouettedMapObjWeakLightCalcAnim -:o actor
connectToSceneNpc -:o actor
connectToSceneNpcMovement -:o actor
connectToScenePlanet -:o actor
connectToSceneRide -:o actor
connectToSceneScreenEffectMovement -:o obj
connectToSceneSky -:o actor
connectToSceneSun -:o actor
connectToSceneSuperDreamer -:o actor
connectToSceneSwitchingScreenEffect -:o actor
connectToSceneTalkLayout -:o obj
connectToSceneTemporarily -:o obj
connectToSceneWipeLayout -:o obj
connectToSceneWorldMapIcon -:o actor
connectToSceneWorldMapMiniObj -:o actor
convergeRadian n:n,n,n
copyJointAnimation -:o,o
copyJointPos -:o,s,V | -:o,i,V
copyJointScale -:o,s,V
copyPlayerTR -:o
copyTransRotate -:o toActor,o fromActor
copyTransRotateScale -:o toActor,o fromActor
cos n:n
cosDegree n:n
createAreaPolygonList i:t,i,v,v
createAreaPolygonListArray i:t,i,V,i
createBloomModel o:o host,m mtx
createBloomModel2 o:o host,m mtx
createClipAreaDropHolder o:
createCoin o:o host,s name
createCoinHolder -:
createDemoObj o:s name,s modelName,m mtx | o:s name,s modelName,s funcName,m mtx
createDemoObjWithAnimArc o:s name,s modelName,s animArcName,m mtx | o:s name,s modelName,s animArcName,s funcName,m mtx
createDirectSetCoin o:s name
createDirectSetPurpleCoin o:s name
createGlobalBarrelGravityObj o:s name
createGlobalConeGravityObj o:s name
createGlobalCubeGravityObj o:s name
createGlobalDiskGravityObj o:s name
createGlobalDiskTorusGravityObj o:s name
createGlobalPlaneGravityObj o:s name
createGlobalPlaneInBoxGravityObj o:s name
createGlobalPlaneInCylinderGravityObj o:s name
createGlobalPointGravityObj o:s name
createGlobalSegmentGravityObj o:s name
createGlobalWireGravityObj o:s name
createIndirectModel o:o host,m mtx
createIndirectPlanetModel o:o host,m mtx
createLightFruitClipArea -:
createLowModelObjName s:o actor
createModelObjBloomModel o:s name,s modelName,m mtx,b
createModelObjEnemy o:s name,s modelName,m mtx
createModelObjIndirectMapObj o:s name,s modelName,m mtx
createModelObjMapObj o:s name,s modelName,m mtx
createModelObjMapObjDecoration o:s name,s modelName,m mtx
createModelObjMapObjStrongLight o:s name,s modelName,m mtx
createModelObjNoSilhouettedMapObj o:s name,s modelName,m mtx
createModelObjNoSilhouettedMapObjStrongLight o:s name,s modelName,m mtx
createModelObjPlayerDecoration o:s name,s modelName,m mtx
createPartsModelEnemy o:o host,s name,s modelName,m mtx
createPartsModelIndirectNpc o:o host,s name,s modelName,m mtx
createPartsModelMapObj o:o host,s name,s modelName,m mtx
createPartsModelMapObj2 o:o host,s name,s modelName,m mtx
createPartsModelMapObjStrongLight o:o host,s name,s modelName,m mtx
createPartsModelNoSilhouettedMapObj o:o host,s name,s modelName,m mtx
createPartsModelNpc o:o host,s name,s modelName,m mtx
createPowerStarDemoModel o:o host,s name,m mtx
createPurpleCoin o:o host,s name
createPurpleCoinCounter -:
createSceneObj o:i sceneObjId
createSimpleLayout y:s,s,i
createSimpleLayoutTalkParts y:s,s,i
createStarPointerLayout -:
createSuperSpinDriverPink o:s
createSuperSpinDriverYellow o:s
createWaterModel o:o host,m mtx
createZeroGravityBoxObj o:s name
createZeroGravityCylinderObj o:s name
createZeroGravitySphereObj o:s name
crossToPolar -:v,v,N,N,N
curePlayerElementMode -:
deactivateDefaultGameLayout -:
deactiveStarPointerGuidance -:
decCoin -:i itemCount
decCometTimer -:i
decPlayerLeft -:
declareBlackHoleCamera -:s
declareCoin -:o host,i numItems
declareEventCameraProgrammable -:s
declareGlobalEventCamera -:s
declareGlobalEventCameraAbyss -:s
declareGlobalEventCameraDead -:s,n,i,i
declareGlobalEventCameraFixedThere -:s,b,n
declarePowerStar -:o host | -:o host,i powerStarId
declarePowerStarCoin100 -:
declareStarPiece -:o host,i numItems
declareStarPieceReceiver -:o host,i
deleteEffect -:o actor,s effectName | -:y,s
deleteEffectAll -:o actor | -:y
deleteEffectPlayer -:s
diffAngleAbs n:n,n | n:v,v
diffAngleAbsFast n:v,v
diffAngleAbsHorizontal n:v,v,v
diffAngleSigned n:v,v,v
diffAngleSignedHorizontal n:v,v,v
disableCloseInformationMessage -:
disableStarPointerShootStarPiece -:
disappearCoinCounterForTicoFat -:
disappearInformationMessage -:
disappearStarPieceCounterForTicoFat -:
disconnectToDrawTemporarily -:o obj
disconnectToSceneTemporarily -:o obj
drawInit -:
drawInitFor2DModel -:
drawSpiderThreadBloom -:
emitEffect -:o actor,s effectName | -:y,s
emitEffectHit -:o actor,v position,s effectName | -:o actor,v position,v upVec,s effectName
emitEffectHitBetweenSensors -:o actor,h sensorA,h sensorB,n offset,s effectName
emitEffectPlayer -:s
emitEffectWithScale -:o actor,s effectName,n scale,i emitterIndex
enableGroupAttack b:o actor,n,n
enablePlayerResourceBee -:
enablePlayerResourceCloud -:
enablePlayerResourceFire -:
enablePlayerResourceFreezeIce -:
enablePlayerResourceHairAndHead -:
enablePlayerResourceHopper -:
enablePlayerResourceHopperComet -:
enablePlayerResourceIce -:
enablePlayerResourceInvincible -:
enablePlayerResourceInvincibleComet -:
enablePlayerResourceNoHat -:
enablePlayerResourceRock -:
enablePlayerResourceTeresa -:
enablePlayerResourceTornado -:
enablePlayerResourceYoshi -:
enableStarPointerShootStarPiece -:
endActorCameraProgrammable b:o actor,i,b
endBindAndPlayerAcidDamage -:o
endBindAndPlayerDamage -:o,v
endBindAndPlayerDamageMsg -:o,i | -:o,i,v
endBindAndPlayerElectricDamage -:o
endBindAndPlayerFireDamage -:o
endBindAndPlayerFlip -:o,v
endBindAndPlayerForceJump -:o,v,i
endBindAndPlayerForceWeakGravityJump -:o,v
endBindAndPlayerForceWeakGravityJumpInputOff -:o,v
endBindAndPlayerFreezeDamage -:o
endBindAndPlayerJump -:o,v,i
endBindAndPlayerJumpWithRollLanding -:o,v,i
endBindAndPlayerWait -:o
endBindAndPlayerWeakGravityJump -:o,v
endBindAndPlayerWeakGravityLimitJump -:o,v
endBindAndSpinDriverJump -:o,v
endDemo -:o,s
endDemoWaitCameraInterpolating -:o,s
endGalaxyCometEvent -:
endGlobalEventCamera -:s,i,b
endInitLiveActorSystemInfo -:
endPlayerTalk -:
endStartAnimCamera -:
endStartPosCamera -:
endToCaptureScreen -:s
endYoshiLightFruit -:
escapeFromPlayer -:o,X,n,n,n,n
excludeCalcShadowToActorAll -:o actor,o excludeActor
excludeCalcShadowToMyCollision -:o actor,s shadowName
excludeCalcShadowToSensorAll -:o actor,h excludeSensor
executeOnWelcomeAndRetry -:
executeRequirementConnectDraw -:
executeRequirementConnectMovement -:
executeRequirementDisconnectDraw -:
executeRequirementDisconnectDrawDelay -:
executeRequirementDisconnectMovement -:
explainBeeMarioIfAtFirst -:
explainCloudMarioIfAtFirst -:
explainCometMedalIfAtFirst -:o host
explainDrillIfAtFirst -:
explainFireMarioIfAtFirst -:
explainFlyingMarioIfAtFirst -:
explainHopperMarioIfAtFirst -:
explainIceMarioIfAtFirst -:
explainInvincibleMarioIfAtFirst -:
explainLifeUpIfAtFirst -:
explainMarioFacePlanetAtFirst -:o host
explainOneUpIfAtFirst -:
explainRockMarioIfAtFirst -:
explainTeresaMarioIfAtFirst -:
explainYoshiIfAtFirst -:o host
findActorLightInfo -:o actor
findNamePos b:s posName,V position,V rotation
flyAndTurnAlongRailSearchingPlayer -:o,X,n,n,n,n,n,b
forceAppearCoinCounterForTicoFat -:
forceAppearDefaultGameLayout -:
forceAppearStarPieceCounterForTicoFat -:
forceBindOnGround -:o,n,n
forceClearFootPrint -:o actor
forceCloseSystemWipeCircle -:
forceCloseSystemWipeFade -:
forceCloseSystemWipeWhiteFade -:
forceCloseWipeCircle -:
forceCloseWipeFade -:
forceDeleteEffect -:o actor,s effectName | -:y,s
forceDeleteEffectAll -:o actor | -:y
forceFlyPlayer -:v,v,i
forceJumpPlayer -:v
forceKillPlayerByAbyss -:
forceKillPlayerByGroundRace -:
forceKillPlayerByWaterOrGroundRace -:
forceOpenSystemWipeFade -:
forceOpenSystemWipeMario -:
forceOpenSystemWipeWhiteFade -:i
forceOpenWipeCircle -:
forceOpenWipeFade -:
forceSyncCoinCounter -:
forceSyncStarPieceCounter -:
forceToBlankCinemaFrame -:
forceToFrameCinemaFrame -:
getAnimFrame n:y layout,i
getAnimFrameMax n:y layout,i | n:y layout,s animName
getAppearPowerStarObjName s:i
getAspect n:
getBasename s:s string
getBckFrame n:o actor
getBckFrameMax n:o actor | n:o,s
getBckFrameMaxPlayer n: | n:s
getBckRate n:o actor
getBindedFixReactionVector v:o actor
getBindedHitPos v:o actor
getBindedNormal v:o actor
getBindedPlaneNormal P:o actor,i
getBindedPlaneNum i:o actor
getBindedPlaneSensor h:o actor,i
getBinderRadius n:o actor
getBodySensor h:o actor
getBpkRate n:o actor
getBrkFrame n:o actor
getBrkFrameMax n:o actor | n:o,s
getBrkRate n:o actor
getBtkFrame n:o actor
getBtkFrameMax n:o actor
getBtkRate n:o actor
getBtpFrame n:o actor
getBtpFrameMax n:o actor
getBtpRate n:o actor
getBvaFrame n:o actor
getBvaFrameMax n:o actor | n:o,s
getBvaRate n:o actor
getCSSoundID i:s cSSoundName
getCamPos v:
getCamXdir v:
getCamYdir v:
getCamZdir v:
getCameraWatchPos P:
getCoinNum i:
getCollisionBoundingSphereRange n:o actor
getConvergeVibrationValue n:n,n,n,n,n
getCorePadAcceleration b:V,i
getCorePadDistanceToDisplay n:i
getCorePadEnablePastCount i:i
getCurrentDemoPartNameMain s:s
getCurrentGalaxyNameOnCurrentLanguage w:
getCurrentLanguagePrefix s:
getCurrentPlacementZoneId i:
getCurrentRailPointArg0NoInit b:o,I | b:o,N
getCurrentRailPointArg0WithInit b:o,I
getCurrentRailPointArg1NoInit b:o,I | b:o,N | b:o,B
getCurrentRailPointArg1WithInit b:o,I
getCurrentRailPointArg2NoInit b:o,N
getCurrentRailPointArg3NoInit b:o,N
getCurrentRailPointArg3WithInit b:o,I
getCurrentRailPointArg4NoInit b:o,B
getCurrentRailPointArg5NoInit b:o,I
getCurrentRailPointArg6NoInit b:o,N
getCurrentRailPointArg7NoInit b:o,I | b:o,N
getCurrentRailPointNo i:o
getCurrentRegionPrefix s:
getCurrentRushActor o:
getCurrentRushSensor h:
getCurrentScenarioNameOnCurrentLanguage w:
getCurrentScenarioNo i:
getCurrentSelectedScenarioNo i:
getCurrentStageName s:
getCurrentStagePowerStarNum i:
getCurrentStartZoneId i:
getDeadClipAreaDrop o:
getDecidedLanguageFromIPL i:
getDeclareRemnantCoinCount i:o host
getDeclareRemnantStarPieceCount i:o host
getDeclareRemnantStarPieceCountNotExist i:o host
getDefaultMessageOrActorSensor h:o actor
getDemoPartStep i:s
getDemoPartTotalStep i:s
getDistanceToMirror n:v position
getDummyDisplayModelId i:o
getEaseInOutValue n:n,n,n,n
getEaseInValue n:n,n,n,n
getEaseOutValue n:n,n,n,n
getEffect -:o actor,s effectName
getEventPowerStarID i:s
getFarZ n:
getFileCacheSizeForGalaxy i:s sceneName,s stageName,i scenarioNum
getFileSize i:s,b
getFirstPolyNormalOnLineToMap b:V,v,v,V,h
getFirstPolyOnLineBFast b:v,v,V,t
getFirstPolyOnLineToMap b:V,t,v,v
getFirstPolyOnLineToMapAndMoveLimit b:V,t,v,v
getFirstPolyOnLineToMapExceptActor b:V,t,v,v,o
getFirstPolyOnLineToMapExceptSensor b:V,t,v,v,h
getFirstPolyOnLineToWaterSurface b:V,t,v,v
getFootPoint n:v,v,v,V
getFovy n:
getFrameBufferHeight i:
getFrameBufferWidth i:
getGalaxyNameOnCurrentLanguage w:s galaxyName
getGalaxyNameShortOnCurrentLanguage w:s galaxyName
getGameMessageDirect w:s label
getGeneralPosNum i:
getGotChipCount i:i,i
getGroundActor o:o actor
getGroundHitPos v:o actor
getGroundNormal v:o actor
getGroundSensor h:o actor
getHashCode i:s
getHashCodeLower i:s
getInterpolateValue n:n,n,n
getJapaneseObjectName s:s
getJointIndex i:o,s
getJointNum i:o
getLanguage i:
getLanguageFromIPL i:
getLanguageNum i:
getLanguagePrefixByIndex s:i index
getLightNumMax i:o actor
getLinerValue n:n,n,n,n
getLinerValueFromMinMax n:n,n,n,n,n
getLinkedActor o:o actor
getMapPartsArgAccelTime b:I dest,o actor
getMapPartsArgMovePosture b:I dest,o actor
getMapPartsArgMoveSnap b:I dest,o actor
getMapPartsArgMoveSpeed b:N dest,o actor
getMapPartsArgMoveStopType b:I dest,o actor
getMapPartsArgMoveTimeToNextPoint b:I dest,o actor
getMapPartsArgRailGuideType b:I dest,o actor
getMapPartsArgRailInitPosType b:I dest,o actor
getMapPartsArgRailRotateAngle b:N dest,o actor,i pointIndex
getMapPartsArgRailRotateAxis b:I dest,o actor,i pointIndex
getMapPartsArgRailRotateSpeed b:N dest,o actor,i pointIndex
getMapPartsArgRailRotateTime b:I dest,o actor,i pointIndex
getMapPartsArgRailRotateType b:I dest,o actor,i pointIndex
getMapPartsArgSpeedCalcType b:I dest,o actor | b:I dest,o actor,i pointIndex
getMapPartsArgStopTime b:I dest,o actor
getMaterialNum i:o
getMaxAbsElement n:v
getMaxAbsElementIndex i:v
getMaxElement n:v
getMaxElementIndex i:v
getMessageSensor h:
getModelResName s:o actor
getNearZ n:
getNextRailPointArg0NoInit b:o,N
getNextRailPointArg0WithInit b:o,I
getNextRailPointArg1NoInit b:o,N
getNextRailPointArg2NoInit b:o,N
getNextRailPointArg2WithInit b:o,B
getNextRailPointArg3NoInit b:o,N
getNextRailPointArg6NoInit b:o,N
getNextRailPointArg7NoInit b:o,N
getNextRailPointNo i:o
getPaneAnimFrame n:y layout,s paneName,i animTrackId
getPaneAnimFrameMax n:y layout,s paneName,i animTrackId
getPlacedHiddenStarScenarioNo i:s,i
getPlayerBodySensor h:
getPlayerCenterPos P:
getPlayerCurrentBckName s:
getPlayerFrontVec -:V
getPlayerGravity P:
getPlayerGroundNormal P:
getPlayerGroundPos -:V
getPlayerGroundingPolygon -:
getPlayerHitRadius n:
getPlayerLastMove P:
getPlayerLeft i:
getPlayerLevelA b:
getPlayerLevelB b:
getPlayerLevelC b:
getPlayerLevelZ b:
getPlayerLife i:
getPlayerMovementTimer i:
getPlayerPos P:
getPlayerRotate P:
getPlayerShadowRotate P:
getPlayerSideVec -:V
getPlayerStickX n:
getPlayerStickY n:
getPlayerTakePos P:V
getPlayerThrowVec -:V
getPlayerTriggerA b:
getPlayerTriggerB b:
getPlayerTriggerC b:
getPlayerTriggerZ b:
getPlayerUpVec -:V
getPlayerVelocity P:
getPlayingBckName s:o actor
getPowerStarNum i:
getPowerStarNumOwnedInStage i:s stageName
getPurpleCoinNum i:
getRaceBestTime i:i raceId
getRaceCurrentTime i:
getRailArg0NoInit b:o,I
getRailArg0WithInit b:o,I
getRailArg1NoInit b:o,I
getRailArg3NoInit b:o,I
getRailArg7WithInit b:o,I
getRailCoord n:o
getRailCoordSpeed n:o
getRailDirection v:o
getRailPartLength n:o,i
getRailPointArg0NoInit b:o,i,I
getRailPointArg0WithInit b:o,i,I
getRailPointArg1NoInit b:o,i,N
getRailPointArg2WithInit b:o,i,I
getRailPointArg4NoInit b:o,i,I
getRailPointArg6NoInit b:o,i,I
getRailPointArg7NoInit b:o,i,I
getRailPointCoord n:o,i
getRailPointNum i:o
getRailPointPosEnd v:o
getRailPointPosStart v:o
getRailPos v:o
getRailTotalLength n:o
getRandom n: | n:n,n | i:i,i
getRandomDegree n:
getRandomVector -:V,n
getReduceVibrationValue n:n,n,n,n,n
getRoofNormal v:o actor
getRoofSensor h:o actor
getRotatedAxisY -:V,v
getRotatedAxisZ -:V,v
getSafetyFrameLeft i:
getSafetyFrameRight i:
getSafetyFrameWidth i:
getScaleWithReactionValueZeroToOne n:n,n,n
getScenarioNameOnCurrentLanguage w:s galaxyName,i scenario
getSceneMessageDirect w:s label,i zoneId
getScreenHeight i:
getScreenWidth i:
getSensor h:o actor,i index
getSensorHost o:h sensor
getSensorHostGravity P:h sensor
getSensorHostPos P:h sensor
getSensorNum i:o actor
getSensorPos P:h sensor | P:o actor,s sensorName
getSensorPos2 P:h sensor | P:o actor,s sensorName
getSensorRadius n:h sensor | n:o actor,s sensorName
getSensorWithIndex h:o actor,i index
getShadowNearProjectionLength n:o actor
getShadowProjectedSensor h:o actor,s shadowName
getShadowProjectionLength n:o actor,s shadowName
getShadowProjectionNormal -:o actor,s shadowName,V dest
getShadowProjectionPos -:o actor,s shadowName,V dest
getSignHalfProbability n:
getStarPieceGiftCount i:i msg
getStarPieceNum i:
getStarPiecePlayer -:
getStarPointerRadius n:i
getStarPointerScreenPositionOrEdge -:i
getStarPointerScreenSpeed n:i
getStarPointerWorldPosUsingDepth P:i
getStartPosNum i:
getStringLengthWithMessageTag i:w string
getSubPadAcceleration b:V,i
getSubPadStickX n:i
getSubPadStickY n:i
getSystemMessageDirect w:s label
getTaken h:o actor
getTalkingActor o:
getTextLineNumMaxRecursive i:y layout,s
getUncollectedCoinCount i:o host
getWPadMaxCount i:
getWallHitPos v:o actor
getWallNormal v:o actor
getWallSensor h:o actor
getZoneIdFromZoneName i:s
getZoneNameFromZoneId s:i
getZoneNum i:
hasActorParam b:o actor
hasAllNormalPowerStarWithoutComet b:s stageName
hasGrandStar b:i grandStarId
hasMapPartsMoveStartSignMotion b:i signMotionType
hasMapPartsShadow b:i shadowType
hasPowerStarInCurrentStage b:i powerStarId
hasPowerStarInCurrentStageWithDeclarer b:s declarer,i powerStarId
hasProductMapCreator b:s modelName
hasStartAnimCamera b:
hasStringSpace b:s string
hideChipCounter -:i,i
hideCometTimer -:
hideJoint -:o,s
hideJointAndChildren -:o,s
hideLayout -:y layout
hideMaterial -:o,s
hideModel -:o actor
hideModelAndEffects -:o actor
hideModelAndOnCalcAnim -:o actor
hideModelAndOnCalcAnimIfShown -:o actor
hideModelIfShown -:o actor
hidePane -:y layout,s paneName
hidePaneRecursive -:y layout,s paneName
hidePlayer -:
hidePlayerJoint -:s
hidePlayerTryDeleteEffect -:
hideScreen -:y layout
hopCoin b:o host,v position,v direction
hopStarPiece b:o host,v,v
incCoin -:i itemCount,o host
incPlayerGameOverNum -:
incPlayerLife -:i
incPlayerOxygen -:i
incPurpleCoin -:
incYoshiFruitEaten -:
initAcosTable -:
initActorCameraProgrammable -:o actor
initCollisionParts -:o actor,s collisionName,h bodySensor,m mtx
initCollisionPartsAutoEqualScale -:o actor,s collisionName,h bodySensor,m mtx
initCollisionPartsAutoEqualScaleOne -:o actor,s collisionName,h bodySensor,m mtx
initConnectting -:
initDLMakerChangeTex -:o actor,s texName
initDLMakerFog -:o actor,b
initDLMakerTexMtx -:o actor,s texName
initEffectAfterPlacement -:o actor,m mtx
initHitSensorGroup -:h sensor
initJointTransform -:o actor
initLightCtrl -:o actor
initLightCtrlForPlayer -:o actor
initMirrorReflection -:o actor
initSceneMessage -:
initSensors -:o actor,s modelName,s funcName
initShadowControllerList -:o actor,i shadowCount
initShadowFromCSVWithInitShadowVolumeSphere -:o actor,s shadowName
initShadowFromCSVWithoutInitShadowVolumeSphere -:o actor,s shadowName
initShadowSurfaceCircle -:o actor,n radius
initShadowVolumeCylinder -:o actor,n radius
initShadowVolumeFlatModel -:o actor,s shadowModelName,m dropPosMtx
initShadowVolumeOval -:o actor,v size
initShadowVolumeSphere -:o actor,n radius
initStarPieceGetCSSound -:
initStarPointerGameScene -:
initStarPointerTarget -:o,n,v
initStarPointerTargetAtJoint -:o,s,n,v
invalidateClipping -:o actor
invalidateCollisionParts -:o actor
invalidateExCollisionParts -:o actor
invalidateHitSensor -:h sensor | -:o actor,s sensorName
invalidateHitSensors -:o actor
invalidateParentAnim -:y layout
invalidateShadow -:o actor,s shadowName
invalidateShadowAll -:o actor
isActionContinuous b:o
isActionEnd b:o
isActiveDefaultGameLayout b:
isActorOnPlayer b:o
isAlreadyVisitedCurrentStageAndScenario b:
isAngleBetween b:n,n,n
isAnimStopped b:y layout,i
isAnyAnimOneTimeAndStopped b:o,s
isAnyAnimPlaying b:o,s
isAnyAnimStopped b:o,s
isBckLooped b:o
isBckOneTimeAndStopped b:o
isBckOneTimeAndStoppedPlayer b:
isBckPlaying b:o,s
isBckPlayingIfExist b:o,s
isBckStopped b:o
isBckStoppedPlayer b:
isBeginScenarioStarter b:
isBinded b:o actor
isBindedDamageFire b:o
isBindedGround b:o actor
isBindedGroundAreaMove b:o
isBindedGroundBrake b:o
isBindedGroundDamageElectric b:o
isBindedGroundDamageFire b:o
isBindedGroundIce b:o
isBindedGroundRailMove b:o
isBindedGroundSand b:o
isBindedGroundSinkDeath b:o
isBindedGroundSlip b:o
isBindedGroundSnow b:o
isBindedGroundWater b:o
isBindedGroundWaterBottomH b:o
isBindedGroundWaterBottomL b:o
isBindedGroundWaterBottomM b:o
isBindedRoof b:o actor
isBindedWall b:o actor
isBindedWallOfMap b:o actor
isBindedWallOfMoveLimit b:o actor
isBpkPlaying b:o,s
isBpkPlayingIfExist b:o,s
isBpkStopped b:o
isBrkOneTimeAndStopped b:o
isBrkPlaying b:o,s
isBrkPlayingIfExist b:o,s
isBrkStopped b:o
isBtkOneTimeAndStopped b:o
isBtkPlaying b:o,s
isBtkPlayingIfExist b:o,s
isBtkStopped b:o
isBtpPlaying b:o,s
isBtpPlayingIfExist b:o,s
isBtpStopped b:o
isBvaPlaying b:o,s
isBvaPlayingIfExist b:o,s
isBvaStopped b:o
isCalcGravity b:o actor
isCameraControlNG b:
isCameraInWater b:
isCameraInterpolatingNearlyEnd b:
isCameraPossibleToRoundLeft b:
isCameraPossibleToRoundRight b:
isCeilingPolygon b:n
isClipped b:o actor
isClockwiseToDir b:o,v,v
isClockwiseToPlayer b:o,v
isConnectToDrawTemporarily b:o obj
isConnectedWPad i:i
isCorePadPointInScreen b:i
isCorePadSwing b:i
isCorePadSwingTrigger b:i
isCreatePlayerResourceBee b:
isCreatePlayerResourceCloud b:
isCreatePlayerResourceFire b:
isCreatePlayerResourceFreezeIce b:
isCreatePlayerResourceHairAndHead b:
isCreatePlayerResourceHopper b:
isCreatePlayerResourceIce b:
isCreatePlayerResourceInvincible b:
isCreatePlayerResourceRock b:
isCreatePlayerResourceTeresa b:
isCreatePlayerResourceTornado b:
isCreatePlayerResourceYoshi b:
isCurrentRushActor b:s
isCurrentRushItemDrill b:
isCurrentRushRockMario b:
isCurrentRushSpinDriver b:
isCurrentRushTamakoro b:
isDead b:y layout | b:o actor
isDeadInformationMessage b:
isDemoActive b: | b:s
isDemoActiveRegistered b:o
isDemoCast b:o,s
isDemoExist b:s
isDemoLastStep b:
isDemoPartActive b:s
isDemoPartExist b:o,s
isDemoPartFirstStep b:s
isDemoPartGreaterStep b:s,i
isDemoPartLastStep b:s
isDemoPartStep b:s,i
isDestroySceneKeepAllSound b:
isDigitStringTail b:s string,i
isDrawSpinDriverPathAtOpa -:
isEffectValid b:o actor,s effectName
isEnableStarPointerShootStarPiece b:i
isEndFunctionAsyncExecute b:s
isEndPowerStarAppearDemo b:o host
isEqualSceneName b:s
isEqualSensor b:h otherSensor,o actor,s sensorName
isEqualStageName b:s
isEqualString b:s stringA,s stringB
isEqualStringCase b:s stringA,s stringB
isEqualSubString b:s stringA,s stringB
isEventCameraActive b:
isExecScenarioStarter b:
isExecuteCalcAnimLayout b:y layout
isExecuteDrawLayout b:y layout
isExistAction b:o actor,s animName
isExistAnim b:o,s
isExistAreaObj b:s areaName
isExistBck b:o,s
isExistBinder b:o actor
isExistBpk b:o,s
isExistBrk b:o,s
isExistBtk b:o,s
isExistBtp b:o,s
isExistBva b:o,s
isExistCollisionParts b:o actor
isExistCollisionResource b:o,s
isExistEffect b:o actor,s effectName
isExistEffectKeeper b:o actor | b:y layout
isExistEffectTexMtx b:o
isExistInAttributeGroupSearchTurtle b:o actor
isExistJoint b:o,s
isExistMapCollision b:v,v
isExistMapCollisionExceptActor b:v,v,o
isExistMapCollisionExceptSensor b:v,v,o
isExistMario b:
isExistMirrorCamera b:
isExistModel b:s name
isExistMoveLimitCollision b:v,v
isExistPaneCtrl b:y,s
isExistRail b:o
isExistSceneObj b:i sceneObjId
isExistShadow b:o actor,s shadowName
isExistShadows b:o actor
isExistStarPointerGuidance b:
isExistStarPointerGuidanceFrame1P b:
isExistStarPointerTarget b:o
isExistSubModel b:s name,s subName
isExistTexture b:o actor,s texName
isFaceToPlayerDegree b:o,v,n | b:o,n
isFaceToPlayerDegreeHV b:o,v,n,n
isFaceToPlayerHorizontalDegree b:o,v,n
isFaceToTargetDegree b:o,v,v,n | b:o,v,n
isFaceToTargetHorizontalDegree b:o,v,v,n
isFallOrDangerNextMove b:o,n,n,n | b:v,v,v,n,n,n
isFileExist b:s,b
isFirstGrandStarReturnBGMStage b:
isFirstPersonCamera b:
isFirstStep b:y layout | b:o actor
isFloorPolygon b:v,v | b:n
isFloorPolygonCos b:v,v,n
isFpViewChangingFailure b:
isGalaxyCometEvent b:
isGalaxyCompletedNoGreen b:s stageName
isGalaxyCompletedWithGreen b:s stageName
isGalaxyDarkCometAppearInCurrentStage b:
isGalaxyHorrorCometAppearInCurrentStage b:
isGalaxyPurpleCometAppearInCurrentStage b:
isGalaxyQuickCometAppearInCurrentStage b:
isGalaxyRainbowCometAppearInCurrentStage b:
isGamePadStickOperated b:i
isGhostLuigiOpenInCurrentStage b:
isGrandStarInCurrentStage b:i powerStarId
isGrandStarInCurrentStageWithDeclarer b:s declarer,i powerStarId
isGreaterEqualStep b:y layout,i step | b:o actor,i step
isGreaterStep b:y layout,i step | b:o actor,i step
isHalfProbability b:
isHiddenLayout b:y layout
isHiddenModel b:o actor
isHiddenPane b:y layout,s paneName
isInAreaObj b:s areaName,v position
isInDarkMatter b:v position
isInDeath b:o,v | b:v position
isInPlaneModeCube b:v position
isInRange b:n,n,n
isInSightConePlayer b:o,v,n,n
isInSightFanPlayer b:o,v,n,n,n
isInSpinStormRange b:i msg,h sender,h receiver,n range
isInTowerModeCylinder b:v position,V centerPos,V upVec,N radius
isInWater b:o,v | b:v position
isInitializeStateEnd b:
isInitializeStatePlacementSomething b:
isIntervalStep b:y layout,i step | b:o actor,i step
isInvalidClipping b:o actor
isIslandFleetGalaxy1FirstTime b:
isJudgedToClipFrustum b:v position,n radius
isJudgedToClipFrustum300m b:v position,n radius
isJudgedToClipFrustum50m b:v position,n radius
isJudgedToNearClip b:v position,n radius
isLeftSideFromPlayer b:o
isLessEqualStep b:o actor,i step
isLessStep b:y layout,i step | b:o actor,i step
isLoopRail b:o
isMapPartsRailInitPosTypePoint0 b:i initPosType
isMapPartsRailInitPosTypeRailPoint b:i initPosType
isMapPartsRailInitPosTypeRailPos b:i initPosType
isMapPartsRailSpeedCalcTypeTime b:i speedCalcType
isMapPartsShadowTypeNone b:i shadowType
isMapPartsSignMotionTypeMoveStart b:i signMotionType
isMapPartsSignMotionTypeMoveWait b:i signMotionType
isMessageEditorNextTag b:w string
isMissLayoutAnimEnd b:
isMoveStartTypePlayerOnStopEnd b:i moveStartType
isMoveStartTypeUnconditional b:i moveStartType
isMsgAutoRushBegin b:i msg
isMsgBallDashGround b:i msg
isMsgBallDashWall b:i msg
isMsgCeilTouch b:i msg
isMsgDamageOrRushDrop b:i msg
isMsgDashYoshiAttack b:i msg
isMsgDrillAttack b:i msg
isMsgEnemyAttack b:i msg
isMsgEnemyAttackElectric b:i msg
isMsgEnemyAttackFire b:i msg
isMsgEnemyAttackFireStrong b:i msg
isMsgExplosionAttack b:i msg
isMsgFireBallAttack b:i msg
isMsgFloorTouch b:i msg
isMsgFreezeAttack b:i msg
isMsgGroupHide b:i msg
isMsgGroupMoveStart b:i msg
isMsgGroupMoveStop b:i msg
isMsgGroupShow b:i msg
isMsgHitmarkEmit b:i msg
isMsgInhaleBlackHole b:i msg
isMsgInvincibleAttack b:i msg
isMsgIsRushTakeOver b:i msg
isMsgItemEndMove b:i msg
isMsgItemEndMoveOrDrop b:i msg
isMsgItemGet b:i msg
isMsgItemHide b:i msg
isMsgItemNigeroDrop b:i msg
isMsgItemNigeroTake b:i msg
isMsgItemPull b:i msg
isMsgItemRushBegin b:i msg
isMsgItemShow b:i msg
isMsgItemStartMove b:i msg
isMsgItemSupportTicoDemoHide b:i msg
isMsgItemSupportTicoDemoShow b:i msg
isMsgItemSupportTicoDrop b:i msg
isMsgJetTurtleAttack b:i msg
isMsgLockOnStarPieceShoot b:i msg
isMsgPlayerHipDrop b:i msg
isMsgPlayerHipDropFloor b:i msg
isMsgPlayerHitAll b:i msg
isMsgPlayerHitProjectiles b:i msg
isMsgPlayerJump b:i msg
isMsgPlayerKick b:i msg
isMsgPlayerSpinAttack b:i msg
isMsgPlayerSpinAttackOrSupportTico b:i msg
isMsgPlayerTrample b:i msg
isMsgPlayerUpperPunch b:i msg
isMsgRaceReady b:i msg
isMsgRaceReset b:i msg
isMsgRaceStart b:i msg
isMsgReflect b:i msg
isMsgReflectV b:i msg
isMsgRockAttack b:i msg
isMsgRushBegin b:i msg
isMsgRushCancel b:i msg
isMsgRushEnd b:i msg
isMsgRushForceCancel b:i msg
isMsgSearchlightAttack b:i msg
isMsgSnowBallAttack b:i msg
isMsgSpinStormRange b:i msg
isMsgStarLightGrow b:i msg
isMsgStarLightShrink b:i msg
isMsgStarPieceAttack b:i msg
isMsgStarPieceGift b:i msg
isMsgStarPieceReflect b:i msg
isMsgStartDemo b:i msg
isMsgStartPowerStarGet b:i msg
isMsgSuccess b:i msg
isMsgSupportPlayGroupStart b:i msg
isMsgSupportPlayGroupStop b:i msg
isMsgSupportTicoSpin b:i msg
isMsgTaken b:i msg
isMsgThrow b:i msg
isMsgToEnemyAttackBlow b:i msg
isMsgToEnemyAttackRoll b:i msg
isMsgToEnemyAttackShockWave b:i msg
isMsgToEnemyAttackTrample b:i msg
isMsgToEnemyAttackTrampleDeath b:i msg
isMsgTouchPlantItem b:i msg
isMsgUpdateBaseMtx b:i msg
isMsgWallTouch b:i msg
isMsgWaterDrop b:i msg
isMsgYoshiAutoEatEnd b:i msg
isMsgYoshiAutoEatStart b:i msg
isMsgYoshiCancelEaten b:i msg
isMsgYoshiEat b:i msg
isMsgYoshiLoopTongue b:i msg
isMsgYoshiProjectile b:i msg
isMsgYoshiProjectileOrEat b:i msg
isMsgYoshiReleaseEaten b:i msg
isMsgYoshiReleaseOrCancelEaten b:i msg
isMsgYoshiStartEaten b:i msg
isMsgYoshiStartTongue b:i msg
isName b:o obj,s name
isNan b:v
isNear b:h,h,n | b:o,o,n | b:o,v,n
isNearAngleDegree b:v,v,n
isNearAngleDegreeHV b:v,v,v,n,n
isNearAngleRadian b:v,v,n
isNearAngleRadianHV b:v,v,v,n,n
isNearPlayer b:o,n | b:v,n
isNearPlayerAnyTime b:o,n
isNearPlayerHorizontal b:o,n
isNearPlayerPose b:o,n,n
isNearPlayerVerticalGravity b:o,n
isNearZero b:n,n | b:v,n
isNeedExplainSupportTico b:
isNewNerve b:y layout
isNoBind b:o actor
isNoCalcAnim b:o actor
isNoCalcView b:o actor
isNoEntryDrawBuffer b:o actor
isNormalBloomForEachModel b:
isNormalBloomOn b:
isNormalTalking b:
isNormalize b:v,n
isNullOrEmptyString b:s string
isOffPlayerControl b:
isOnAlreadyDoneFlag b:s name
isOnGameEventFlag120PowerStarsEnding b:
isOnGameEventFlagBeeMarioAtFirst b:
isOnGameEventFlagCloudMarioAtFirst b:
isOnGameEventFlagCometMedalAtFirst b:
isOnGameEventFlagDrillAtFirst b:
isOnGameEventFlagFireMarioAtFirst b:
isOnGameEventFlagFlyingMarioAtFirst b:
isOnGameEventFlagGliBirdTutorialAtFirst b:
isOnGameEventFlagHopperMarioAtFirst b:
isOnGameEventFlagIceMarioAtFirst b:
isOnGameEventFlagInvincibleMarioAtFirst b:
isOnGameEventFlagKinopioBankAtFirst b:
isOnGameEventFlagLifeUpAtFirst b:
isOnGameEventFlagNormalEnding b:
isOnGameEventFlagOneUpAtFirst b:
isOnGameEventFlagPowerStarSuccess b:s declarer,i powerStarId
isOnGameEventFlagRockMarioAtFirst b:
isOnGameEventFlagSupportTicoAtFirst b:
isOnGameEventFlagTamakoroTutorialAtFirst b:
isOnGameEventFlagTeresaMarioAtFirst b:
isOnGround b:o actor
isOnGroundCos b:o actor,n cos
isOnGroundPlayer b:
isOnPlayer b:o | b:h
isOnPlayerShadow b:o
isOnSwitchA b:o actor
isOnSwitchAppear b:o actor
isOnSwitchB b:o actor
isOnSwitchParam b:o actor
isOperatingWPad i:i
isOppositeDirection b:v,v,n
isPadSwing b:i
isPaneAnimStopped b:y layout,s paneName,i animTrackId
isPauseTimeKeepDemo b:o
isPlacementLocalStage b:
isPlayerBury b:
isPlayerCarryAny b:
isPlayerConfrontDeath b:
isPlayerDamaging b:
isPlayerDead b:
isPlayerDisableFpView b:
isPlayerElementModeBee b:
isPlayerElementModeCloud b:
isPlayerElementModeFire b:
isPlayerElementModeHopper b:
isPlayerElementModeIce b:
isPlayerElementModeInvincible b:
isPlayerElementModeNormal b:
isPlayerElementModeRock b:
isPlayerElementModeTeresa b:
isPlayerElementModeTornado b:
isPlayerElementModeYoshi b:
isPlayerElementModeYoshiDash b:
isPlayerElementModeYoshiLight b:
isPlayerExistDown b:o,n,n
isPlayerExistSide b:o,n,n
isPlayerExistUp b:o,n,n
isPlayerFlying b:
isPlayerGCaptured b:
isPlayerHanging b:
isPlayerHidden b:
isPlayerHipDropFalling b:
isPlayerHipDropLand b:
isPlayerInAreaObj b:s
isPlayerInRush b:
isPlayerInWaterMode b:
isPlayerJumpRising b:
isPlayerLeftSide b:o
isPlayerLifeOne b:
isPlayerLuigi b:
isPlayerNeedBrakingCamera b:
isPlayerOnWaterSurface b:
isPlayerParalyzing b:
isPlayerPointedBy2POnTriggerButton b:
isPlayerRecovering b:
isPlayerRefuseTalk b:
isPlayerSleeping b:
isPlayerSquat b:
isPlayerStaggering b:
isPlayerSwimming b:
isPlayerSwingAction b:
isPlayerTeresaDisappear b:
isPlayingAnim b:o,s
isPlayingStageBgm b:
isPlayingStageBgmID b:i
isPlayingStageBgmName b:s
isPlayingSubBgmID b:i
isPossibleToShiftToFirstPersonCamera b:
isPowerStarBronze b:s stageName,i powerStarId
isPowerStarBronzeInCurrentStage b:i powerStarId
isPowerStarBronzeInCurrentStageWithDeclarer b:s declarer,i powerStarId
isPowerStarGetDemoActive b:
isPowerStarGreen b:s stageName,i powerStarId
isPowerStarGreenInCurrentStage b:i powerStarId | b:
isPowerStarGreenInCurrentStageWithDeclarer b:s declarer,i powerStarId
isPowerStarWithDeclarer b:s declarer,i powerStarId
isPreparedStageBgm b:
isPressedBetweenWalls b:o actor
isPressedRoofAndGround b:o actor
isPreventDisplayInformationMessage b:
isPurpleCoinNum100 b:
isRailGoingToEnd b:o
isRailReachedEdge b:o
isRailReachedGoal b:o
isRailReachedHorizonCurrentPos b:o,n
isRailReachedNearGoal b:o,n
isRailReachedNearNextPoint b:o,n
isRegisteredDemoActionAppear b:o
isRegisteredDemoActionNerve b:o
isRegisteredEffect b:o actor,s effectName | b:y,s
isSame b:o objA,o objB
isSameDirection b:v,v,n
isScenarioDecided b:
isScenarioOpenInCurrentStageWithDeclarer b:s declarer
isScreen16Per9 b:
isSensorAutoRush b:h sensor
isSensorBinder b:h sensor
isSensorEnemy b:h sensor
isSensorEnemyAttack b:h sensor
isSensorEye b:h sensor
isSensorGhost b:h sensor
isSensorItem b:h sensor
isSensorMapObj b:h sensor
isSensorNpc b:h sensor
isSensorPlayer b:h sensor
isSensorPlayerOrRide b:h sensor
isSensorPlayerOrYoshi b:h sensor
isSensorPlayerOrYoshiOrRide b:h sensor
isSensorPressObj b:h sensor
isSensorPush b:h sensor
isSensorReceiver b:h sensor
isSensorRide b:h sensor
isSensorRush b:h sensor
isSensorType b:h sensor,i msg
isSensorValid b:h sensor
isSensorYoshi b:h sensor
isShadowProjected b:o actor,s shadowName
isShadowProjectedAny b:o actor
isStageBossParade b:
isStageDimensionBigCastle b:s
isStageDisablePauseMenu b:
isStageFileSelect b:
isStageGlider b:
isStageJungleGliderGalaxyExplainDemo b:
isStageKoopaVs b:
isStageKoopaVs3 b:
isStageMarioFaceShip b:
isStageMarioFaceShipAfterFinalKoopa b:
isStageMarioFaceShipAfterGrandStar b:
isStageMarioFaceShipNormal b:
isStageMarioFaceShipOrWorldMap b:
isStageNoPauseMenuStars b:
isStagePlayStarChance b:i
isStagePurpleCoinsMoreThan100 b:s
isStageScoreAttack b:
isStageStaffRoll b:
isStageStarPieceFollowGroupLimit b:
isStageStatePowerStarAppeared b:
isStageStateScenarioOpeningCamera b:
isStageStoryBook b:
isStageSuddenDeathDodoryu b:
isStageTwisterTowerGalaxy b:
isStageWorldMap b:
isStarPointer1PInvalid2PValidMode b:
isStarPointer2PTransparencyMode b:
isStarPointerInScreen b:i
isStarPointerInScreenAnyPort b:I
isStarPointerModeBlueStarReady b:
isStarPointerModeErrorWindow b:
isStarPointerModeHomeButton b:
isStarPointerModeMarioLauncher b:
isStarPointerModeStarPieceTarget b:
isStarPointerPointing b:o,i,b,s | b:v,n,i,b
isStarPointerPointing1P b:o,s,b,b
isStarPointerPointing1PWithoutCheckZ b:o,s,b,b
isStarPointerPointing1Por2P b:o,s,b,b
isStarPointerPointing2P b:o,s,b,b
isStarPointerPointing2PAttachTarget b:o
isStarPointerPointing2POnPressButton b:o,s,b,b
isStarPointerPointing2POnTriggerButton b:o,s,b,b
isStarPointerPointingFileSelect b:o
isStarPointerPointingPane b:y,s,i,b,s
isStarPointerPointingPaneForMeterLayout b:y,s,i,b,s
isStarPointerPointingTarget b:y,s,i,b,s
isStartAnimCameraEnd b:
isStep b:y layout,i step | b:o actor,i step
isStopAnimFrame b:y layout
isStopCinemaFrame b:
isSubPadSwing b:i
isSupportPlayActive b:
isSupportTicoShow b:
isSystemTalking b:
isSystemWipeActive b:
isTimeKeepDemoActive b:
isUseWorldMapHeapForGalaxy b:s sceneName,s stageName,i scenarioNum
isValidCalcAnim b:o actor
isValidCalcViewAndEntry b:o actor
isValidCollisionParts b:o actor
isValidDraw b:o actor
isValidInitActorCsv b:s modelName,s funcName
isValidMovement b:o actor
isValidStarPointerTarget b:o
isValidSwitchA b:o actor
isValidSwitchAppear b:o actor
isValidSwitchB b:o actor
isValidSwitchDead b:o actor
isValidSwitchParam b:o actor
isValidZoneName b:s
isWallPolygon b:v,v | b:n
isWipeActive b:
isWipeBlank b:
isWipeOpen b:
isYesNoSelected b:
isYesNoSelectedYes b:
isZeroGravity b:o actor
joinSupportPlayGroup -:o actor
joinToNameObjGroup -:o obj,s groupName
jumpPlayer -:v
killAtAnimStopped -:y layout,i
killClipAreaDrop b:v,i,i,i,n
killVelocityOnGroundCosH -:o,n
killVelocityOnGroundH -:o
killVelocityToTarget -:o,v
lerp n:n,n,n
limitedStarPieceHitSound -:
loadActorLight -:o actor
loadProjectionMtx -:
loadProjectionMtxFor2D -:
loadViewMtx -:
makeAxisAndCosignVecToVec b:V,N,v,v
makeAxisCrossPlane b:V,V,v
makeAxisFrontSide -:V,V,v,v
makeAxisFrontUp -:V,V,v,v
makeAxisUpFront -:V,V,v,v
makeAxisUpSide -:V,V,v,v
makeAxisVerticalZX -:V,v
max n:n,n
min n:n,n
miniTornadoJumpPlayer -:
mod n:n,n
moveAndTurnAlongRail -:o,n,n,n,n,n,W
moveAndTurnToDirection -:o,X,v,n,n,n,n | -:o,v,n,n,n,n
moveAndTurnToPlayer -:o,X,n,n,n,n | -:o,n,n,n,n
moveAndTurnToTarget -:o,X,v,n,n,n,n | -:o,v,n,n,n,n
moveCoord -:o,n
moveCoordAndCheckPassPointNo i:o,n speed
moveCoordAndFollowTrans -:o,n | -:o
moveCoordAndFollowTransAndCheckPassPointNo i:o,n speed | i:o
moveCoordAndFollowTransXZ -:o
moveCoordAndTransToNearestRailPoint -:o
moveCoordAndTransToNearestRailPos -:o | -:o,v
moveCoordAndTransToNextPoint -:o
moveCoordAndTransToRailPoint -:o,i
moveCoordAndTransToRailStartPoint -:o
moveCoordAndTransToStartPos -:o
moveCoordToEndPos -:o
moveCoordToNearestPos -:o,v
moveCoordToRailPoint -:o,i
moveCoordToStartPos -:o
moveRailRider -:o
moveRailToNextPoint -:o
moveTransToCurrentRailPos -:o
moveTransToOtherActorRailPos -:o,o
moveTransXZToCurrentRailPos -:o
moveVolumeStageBGM -:n,i
moveVolumeStageBGMForNoteFairy -:n,i
moveVolumeSubBGM -:n,i
newDifferedDLBuffer -:o actor
normalize -:X | -:V,v | n:n,n,n
normalizeAbs n:n,n,n
normalizeAngleAbs -:n
normalizeClamp n:n,n,n
normalizeOrZero b:X | b:v,V
noticeEndChipCompleteDemo -:i,i
noticeInTouchableRange -:
notifyDirectGetStarPiecePlayer -:
offBind -:o actor
offCalcAnim -:y layout | -:o actor
offCalcEmitter -:o actor
offCalcGravity -:o actor
offCalcShadow -:o actor,s shadowName
offCalcShadowAll -:o actor
offCalcShadowDropPrivateGravity -:o actor,s shadowName
offDestroySceneKeepAllSound -:
offDrawEffect -:o actor
offDrawSpinDriverPathAtOpa -:
offEntryDrawBuffer -:o actor
offPlayerControl -:
offShadowVisibleSyncHost -:o actor,s shadowName
offShadowVisibleSyncHostAll -:o actor
offSupportTicoControl -:
offSwitchA b:o actor
offSwitchB b:o actor
offSwitchDead b:o actor
offSwitchingScreenEffect -:
offTimeStopScreenEffect -:
offUpdateCollisionParts -:o actor
onAlreadyDoneFlag -:s name | -:i index
onBind -:o actor
onCalcAnim -:y layout | -:o actor
onCalcEmitter -:o actor
onCalcGravity -:o actor
onCalcShadow -:o actor,s shadowName
onCalcShadowAll -:o actor
onCalcShadowDropGravity -:o actor,s shadowName
onCalcShadowDropGravityOneTime -:o actor,s shadowName
onCalcShadowDropPrivateGravity -:o actor,s shadowName
onCalcShadowDropPrivateGravityOneTime -:o actor,s shadowName
onCalcShadowOneTime -:o actor,s shadowName
onCalcShadowOneTimeAll -:o actor
onDestroySceneKeepAllSound -:
onDrawEffect -:o actor
onDrawSpinDriverPathAtOpa -:
onEmitEffectSyncClipping -:o actor,s effectName
onEntryDrawBuffer -:o actor
onForceDeleteEffectSyncClipping -:o actor,s effectName
onGameEventFlagBeeMarioAtFirst -:
onGameEventFlagCloudMarioAtFirst -:
onGameEventFlagCometMedalAtFirst -:
onGameEventFlagDrillAtFirst -:
onGameEventFlagFireMarioAtFirst -:
onGameEventFlagFlyingMarioAtFirst -:
onGameEventFlagGliBirdTutorialAtFirst -:
onGameEventFlagHopperMarioAtFirst -:
onGameEventFlagIceMarioAtFirst -:
onGameEventFlagInvincibleMarioAtFirst -:
onGameEventFlagKinopioBankAtFirst -:
onGameEventFlagLifeUpAtFirst -:
onGameEventFlagOneUpAtFirst -:
onGameEventFlagRockMarioAtFirst -:
onGameEventFlagSupportTicoAtFirst -:
onGameEventFlagTamakoroTutorialAtFirst -:
onGameEventFlagTeresaMarioAtFirst -:
onGameEventFlagYoshiAtFirst -:
onPlayerControl -:b
onShadowFollowHostScale -:o actor,s shadowName
onShadowFollowHostScaleAll -:o actor
onShadowVisibleSyncHostAll -:o actor
onShadowVolumeCutDropLength -:o actor,s shadowName
onStarPointerSceneOut -:
onSupportTicoControl -:
onSwitchA b:o actor
onSwitchB b:o actor
onSwitchDead b:o actor
onSwitchingScreenEffect -:
onTimeStopScreenEffect -:
onUpdateCollisionParts -:o actor
onUpdateCollisionPartsOneTimeImmediately -:o actor
openSystemWipeCircle -:i
openSystemWipeFade -:i
openSystemWipeMario -:i
openSystemWipeWhiteFade -:i
openWipeCircle -:i
openWipeFade -:i
openWipeWhiteFade -:i
overlayWithPreviousScreen -:i
pauseCometTimer -:
pauseOffCameraDirector -:
pauseOffEffectAll -:o actor | -:y
pauseOffLensFlare -:
pauseTimeKeepDemo -:o
playSceneForScenarioOpeningCamera -:
polarToCross -:v,V,n,n,n
polarToCrossDegree -:v,V,n,n,n
processInitFunction -:o actor,s modelName,b | -:o actor,s modelName,s funcName,b
processInitFunctionWithAnimArc -:o actor,s modelName,s animArcName,b | -:o actor,s modelName,s animArcName,s funcName,b
progressPlayerBckOnPause -:
pushPlayer -:v
pushPlayerFromArea -:v
reboundVelocityFromCollision b:o,n,n,n
reboundVelocityFromEachCollision b:o,n,n,n,n
receiveItemHideMsg -:i msg,h sender,h receiver
receiveItemShowMsg -:i msg,h sender,h receiver
reflectVelocityH b:o,h,h,n
registerDemoSimpleCastAll -:o | -:y
registerNameObjToExecuteHolder -:o obj,i movementType,i calcAnimType,i drawBufferType,i drawType
reinitGX -:
releaseAnimFrame -:y layout | -:o actor
removeFromClippingTarget -:o
repeat n:n value,n min,n max
repeatDegree n:Y value
requestAppearPowerStar -:o host | -:o host,v position | -:o host,i powerStarId,v position | -:o host,o fromActor,n
requestAppearPowerStarCoin100 -:
requestAppearPowerStarFromBelow -:o host
requestBlueStarGuidance b:
requestCalcActorShadow -:o
requestCalcActorShadowAppear -:o
requestChangeArchivePlayer -:b
requestCounterLayoutAppearanceForTicoEat -:b
requestEffectStopSceneEnd -:
requestEffectStopSceneStart -:
requestEffectStopSceneStartAndDelete -:
requestEndGameOverDemo -:
requestEndMissDemo -:
requestFileSelectGuidance b:
requestForceAppearHPMeter -:
requestGrandStarGetDemo -:
requestMarioLauncherGuidance b:
requestMovementOff -:o obj | -:y layout
requestMovementOffWithCategory -:i movementType
requestMovementOn -:o obj | -:y layout
requestMovementOnAreas -:s areaName
requestMovementOnImageEffect -:
requestMovementOnWithCategory -:i movementType
requestPowerStarGetDemo -:
requestPowerUpHPMeter -:
requestStartChipCompleteDemo -:i,i
requestStartGameOverDemo -:
requestStartTimeKeepDemo b:o,s,s
requestStartTimeKeepDemoMarioPuppetable b:o,s,s
requestSupportTicoHide -:
requestSupportTicoMovementOn -:
requestSupportTicoShow -:
requestTicoFatGuidance b:
requestYoshiCaptureGuidance b:
resetAllCollisionMtx -:o actor
resetCameraMan -:
resetPlayerEffect -:
resetPlayerStatus -:
resetPosition -:o | -:o,v | -:o,s
resetSupportTicoAttachRangeGliBird -:
resetSupportTicoAttachRangeTubeSlider -:
resetSupportTicoFollowPlayerYDir -:
resetTextureCacheSize -:
resetYesNoSelectorSE -:
restrictVelocity -:o,n
resumeAllSceneNameObj -:
resumeAsyncExecuteThread -:s
resumeCometTimer -:
resumeTimeKeepDemo -:o
reverseRailDirection -:o
rotateAroundActor -:X rotated,v rotateOffset,o actor
rotateDirectionGravityDegree -:o,X,n
rotateVecDegree -:V,v,n | -:V,v,v,n
rotateVecRadian -:V,v,n | -:V,v,v,n
scaleAllSensorRadius -:o actor,n scale
scaleBinderRadius -:o actor,n scale
scatterStarPiecePlayer -:i
sendArbitraryMsg b:i msg,h receiver,h sender
sendMsgAwayJump b:h receiver,h sender
sendMsgDrillAttack b:h receiver,h sender
sendMsgEnemyAttack b:h receiver,h sender
sendMsgEnemyAttackCounterHipDrop b:h receiver,h sender
sendMsgEnemyAttackCounterSpin b:h receiver,h sender
sendMsgEnemyAttackElectric b:h receiver,h sender
sendMsgEnemyAttackExplosion b:h receiver,h sender
sendMsgEnemyAttackExplosionToBindedSensor b:o senderActor,h sender
sendMsgEnemyAttackFire b:h receiver,h sender
sendMsgEnemyAttackFireStrong b:h receiver,h sender
sendMsgEnemyAttackFlip b:h receiver,h sender
sendMsgEnemyAttackFlipJump b:h receiver,h sender
sendMsgEnemyAttackFlipMaximumToDir b:h receiver,h sender,v direction
sendMsgEnemyAttackFlipRot b:h receiver,h sender
sendMsgEnemyAttackFlipToDir b:h receiver,h sender,v direction
sendMsgEnemyAttackFlipVeryWeak b:h receiver,h sender
sendMsgEnemyAttackFlipWeak b:h receiver,h sender
sendMsgEnemyAttackFlipWeakJump b:h receiver,h sender
sendMsgEnemyAttackFreeze b:h receiver,h sender
sendMsgEnemyAttackMaximum b:h receiver,h sender
sendMsgEnemyAttackMaximumToDir b:h receiver,h sender,v direction
sendMsgEnemyAttackMsgToDir b:i msg,h receiver,h sender,v direction
sendMsgEnemyAttackOrPush b:h receiver,h sender
sendMsgEnemyAttackRollToBindedSensor b:o senderActor,h sender
sendMsgEnemyAttackStrong b:h receiver,h sender
sendMsgEnemyAttackStrongOrPush b:h receiver,h sender
sendMsgEnemyAttackStrongToDir b:h receiver,h sender,v direction
sendMsgEnemyAttackToBindedSensor b:o senderActor,h sender
sendMsgEnemyAttackTrampleDeathToGroundSensor b:h sender
sendMsgExplosionToNearActor b:h sender,n range
sendMsgFireDance b:h receiver,h sender
sendMsgGorogoroReflect b:h receiver,h sender
sendMsgGroupHideToMember b:o groupActor,h sender,s sensorName
sendMsgGroupMoveStartToMember b:o groupActor,h sender,s sensorName
sendMsgGroupMoveStopToMember b:o groupActor,h sender,s sensorName
sendMsgGroupShowToMember b:o groupActor,h sender,s sensorName
sendMsgInvincibleAttack b:h receiver,h sender
sendMsgIsRushEnable b:h receiver,h sender
sendMsgJump b:h receiver,h sender
sendMsgLockOnStarPieceShoot b:h receiver,h sender
sendMsgPlayerPunch b:h receiver,h sender
sendMsgPlayerTrample b:h receiver,h sender
sendMsgPush b:h receiver,h sender
sendMsgPushAndKillVelocityToTarget -:o,h,h
sendMsgReflect b:h receiver,h sender
sendMsgReflectV b:h receiver,h sender
sendMsgRockAttack b:h receiver,h sender
sendMsgRushEnd b:h receiver,h sender
sendMsgStarPieceAttack b:h receiver,h sender
sendMsgStarPieceGift b:h receiver,h sender,i giftCount
sendMsgStartDemo b:o actor
sendMsgSupportPlayGroupStart b:o actor
sendMsgSupportPlayGroupStop b:o actor
sendMsgSupportTicoSpin b:h sender,h receiver
sendMsgTaken b:h receiver,h sender
sendMsgToAllLiveActor b:i msg,o senderActor
sendMsgToBindedSensor b:i msg,o,h | b:i msg,h
sendMsgToEnemyAttackBlow b:h receiver,h sender
sendMsgToEnemyAttackBlowOrTrample b:h receiver,h sender,n trampleThreshold
sendMsgToEnemyAttackBlowToDir b:h receiver,h sender,v direction
sendMsgToEnemyAttackRoll b:h receiver,h sender
sendMsgToEnemyAttackShockWave b:h receiver,h sender
sendMsgToEnemyAttackTrample b:h receiver,h sender
sendMsgToEnemyAttackTrampleDeath b:h receiver,h sender
sendMsgToGroundSensor b:i msg,h
sendMsgToGroupMember b:i msg,o groupActor,h sender,s sensorName
sendMsgToRoofSensor b:i msg,h
sendMsgToWallSensor b:i msg,h
sendMsgTouchJump b:h receiver,h sender
sendSimpleMsgToActor b:i msg,o actor
separateScalarAndDirection -:N,V,v
setAllAnimFrame -:o,s,n
setAllAnimFrameAndStop -:o,s,n
setAllAnimFrameAtEnd -:o,s
setAllEffectDrawOrder -:o actor,i drawOrder
setAnimFrame -:y layout,n frame,i
setAnimFrameAndStop -:y layout,n,i
setAnimFrameAndStopAdjustTextHeight -:y layout,s,i
setAnimFrameAndStopAdjustTextWidth -:y layout,s,i
setAnimFrameAndStopAtEnd -:y layout,i
setAnimRate -:y layout,n rate,i
setBaseScale -:o actor,v scale
setBckBlendWeight -:n,n | -:n,n,n | -:n,n,n,n
setBckFrame -:o,n
setBckFrameAndStop b:o,n
setBckFrameAtRandom b:o
setBckFrameEndAndStop b:o
setBckRate -:o,n
setBckRatePlayer -:n
setBinderExceptActor -:o actor,o exceptActor
setBinderExceptSensorType -:o actor,i exceptSensorType
setBinderIgnoreMovingCollision -:o actor
setBinderRadius -:o actor,n radius
setBodySensorType -:o actor,i sensorType
setBpkFrame -:o,n
setBpkFrameAndStop b:o,n
setBpkRate -:o,n
setBrkFrame -:o,n
setBrkFrameAndStop b:o,n
setBrkFrameEndAndStop b:o
setBrkRate -:o,n
setBtkFrame -:o,n
setBtkFrameAndStop b:o,n
setBtkFrameAtRandom b:o
setBtkRate -:o,n
setBtpFrame -:o,n
setBtpFrameAndStop b:o,n
setBtpRate -:o,n
setBvaFrame -:o,n
setBvaFrameAndStop b:o,n
setBvaRate -:o,n
setClippingFar -:o actor,n farDistance
setClippingFar100m -:o actor
setClippingFar200m -:o actor
setClippingFar300m -:o actor
setClippingFar50m -:o actor
setClippingFarMax -:o actor
setClippingTypeSphereContainsModelBoundingBox -:o actor,n radiusExtension
setCollisionMtx -:o actor
setCubeBgmChangeInvalid -:
setCurrentPlacementZoneId -:i
setCurrentScenarioNo -:i,i
setDefaultViewportAndScissor -:
setDepthOfFieldBlurIntensity -:n
setEffectBaseScale -:o actor,s effectName,n baseScale
setEffectColor -:o actor,s effectName,i prmR,i prmG,i prmB,i envR,i envG,i envB
setEffectDirectionalSpeed -:y,s,n
setEffectEnvColor -:o actor,s effectName,i r,i g,i b
setEffectLocalScale -:o actor,s effectName,v localScale
setEffectName -:o actor,s oldEffectName,s newEffectName
setEffectPrmColor -:o actor,s effectName,i r,i g,i b
setEffectRate -:y,s,n
setFollowTypeAdd -:y layout,s str
setFollowTypeReplace -:y layout,s str
setFovy -:n
setGameCameraTargetToPlayer -:
setImageEffectControlAuto -:
setInfluencedAlphaToChild -:y
setInformationMessageReplaceString -:w replaceString,i index
setInitializeStateAfterPlacement -:
setInitializeStatePlacement -:
setInitializeStatePlacementHighPriority -:
setInitializeStatePlacementPlayer -:
setKameckBeamCollisionFilter -:o
setLayoutAlphaFloat -:y,n
setLayoutDefaultAllocator -:
setMirrorReflectionInfoFromModel -:o actor
setNearZ -:n
setNormalBloomBlurIntensity1 -:i
setNormalBloomBlurIntensity2 -:i
setNormalBloomIntensity -:i
setNormalBloomThreshold -:i
setPaneAnimFrame -:y layout,s paneName,n frame,i animTrackId
setPaneAnimFrameAndStop -:y layout,s paneName,n frame,i animTrackId
setPaneAnimRate -:y layout,s paneName,n rate,i animTrackId
setPaneRotate -:y layout,n,n,n,s paneName
setPlayerFrontTargetVec -:v,i
setPlayerFrontVec -:v,i
setPlayerJumpVec -:v
setPlayerLinkPosAndWait -:o,s,b
setPlayerPos -:v | -:s
setPlayerPosAndWait -:v,b | -:s
setPlayerPosOnGround -:s
setPlayerPosOnGroundAndWait -:s
setPlayerSpot -:n,i
setPlayerStateWait -:
setPlayerSwingInhibitTimer -:i
setPlayerSwingPermission -:b
setPlayerUpperRotateY -:n
setPosition -:o actor,v position | -:o actor,n x,n y,n z
setProgrammableCameraParam -:o actor,v,v,v | -:s,v,v,v,b
setProgrammableCameraParamFovy -:o actor,n fovy
setRailCoord -:o,n
setRailCoordSpeed -:o,n
setRailDirectionCloseToCoord -:o,n
setRailDirectionCloseToNearestPos -:o,v
setRailDirectionToEnd -:o
setRailDirectionToStart -:o
setRotation -:o actor,v rotation | -:o actor,n x,n y,n z | -:o actor,n xyz
setScale -:o actor,v | -:o actor,n,n,n | -:o actor,n
setSensorOffset -:o actor,s sensorName,v offset
setSensorPos -:h sensor,v position | -:o actor,s sensorName,v position
setSensorRadius -:h sensor,n radius | -:o actor,s sensorName,n radius
setSensorType -:o actor,s sensorName,i msg
setShadowDropDirection -:o actor,s shadowName,v dropDir
setShadowDropLength -:o actor,s shadowName,n length
setShadowDropPosition -:o actor,s shadowName,v dropPos
setShadowDropPositionAtJoint -:o actor,s shadowName,s jointName,v offset
setShadowProjection -:o actor,s shadowName,v projPos,v projNormal,b fix
setShadowSurfaceOvalAlpha -:o actor,s shadowName,i alpha
setShadowVolumeBoxSize -:o actor,s shadowName,v size
setShadowVolumeCylinderRadius -:o actor,s shadowName,n radius
setShadowVolumeEndDropOffset -:o actor,s shadowName,n endDropOffset
setShadowVolumeSphereRadius -:o actor,s shadowName,n radius
setShadowVolumeStartDropOffset -:o actor,s shadowName,n startDropOffset
setShakeOffset -:n,n
setSpinDriverPathColorGreen -:
setSpinDriverPathColorNormal -:
setSpinDriverPathColorPink -:
setStageBGMState -:i,i
setStageBGMStateBit -:i
setStarPointerCameraMtxAtGameScene -:
setStarPointerDrawSyncToken -:
setStarPointerModeBase -:
setStarPointerTargetRadius3d -:o,n
setSupportTicoAttachRangeGliBird -:
setSupportTicoAttachRangeTubeSlider -:
setSupportTicoFollowPlayerYDir -:
setTextBoxArgNumberRecursive -:y layout,s paneName,i,i
setTextBoxArgStringRecursive -:y layout,s paneName,w,i
setTextBoxGameMessageRecursive -:y layout,s paneName,s messageLabel
setTextBoxMessageRecursive -:y layout,s paneName,w value
setTextBoxNumberRecursive -:y layout,s paneName,i value
setTextBoxSystemMessageRecursive -:y layout,s paneName,s messageLabel
setTextBoxVerticalPositionBottomRecursive -:y layout,s paneName
setTextBoxVerticalPositionCenterRecursive -:y layout,s paneName
setVelocity -:o,v
setVelocityJump -:o,n
setVelocitySeparateHV -:o,v,n,n | -:o,h,h,n,n
setWipeCircleCenterPos -:v
setYesNoSelectorSE -:s,s,s
setupDrawForNW4RLayout -:n
setupShadowVolumeDraw -:
shakeCameraInfinity -:o host,n,n
shakeCameraNormal -:
shakeCameraNormalStrong -:
shakeCameraNormalWeak -:
shakeCameraStrong -:
shakeCameraVeryStrong -:
shakeCameraVeryWeak -:
shakeCameraWeak -:
showChipCounter -:i,i
showCometTimer -:
showJoint -:o,s
showJointAndChildren -:o,s
showLayout -:y layout
showMaterial -:o,s
showModel -:o actor
showModelAndEffects -:o actor
showModelIfHidden -:o actor
showPane -:y layout,s paneName
showPaneRecursive -:y layout,s paneName
showPlayer -:
showPlayerJoint -:s
showScreen -:y layout
sign n:n
sin n:n
sinDegree n:n
slowDownRailCoordSpeed -:o,n
start2PAttackAssistSound -:
start2PJumpAssistJustSound -:
start2PJumpAssistSound -:
startAction -:o,s
startActionIfExist b:o actor,s animName
startActionSound -:o actor,s name,i pitch,i velocity,i volume
startActorCameraProgrammable -:o actor,i
startAfterBossRushBGM -:
startAnim -:y layout,s animName,i
startAnimAndSetFrameAndStop -:y layout,s animName,n frame,i
startAnimAtFirstStep -:y,s animName,i
startAtmosphereLevelSE -:s,i,i
startAtmosphereSE -:s,i,i
startBalloonYoshiMode -:
startBck -:o,s,s
startBckAndSetFrameAndStop -:o,s,n
startBckAtFirstStep -:o,s
startBckIfExist b:o,s
startBckNoInterpole -:o,s
startBckPlayer -:s,s
startBckWithInterpole -:o,s,i
startBlowHitSound -:o
startBossBGM -:i
startBossRushBGM -:
startBpk -:o,s
startBpkIfExist b:o,s
startBrk -:o,s
startBrkAndSetFrameAndStop -:o,s,n
startBrkIfExist b:o,s
startBtk -:o,s
startBtkAndSetFrameAndStop -:o,s,n
startBtkIfExist b:o,s
startBtp -:o,s
startBtpAndSetFrameAndStop -:o,s,n
startBtpIfExist b:o,s
startBva -:o,s
startBvaAndSetFrameAndStop -:o,s,n
startBvaIfExist b:o,s
startCSSound -:i csSoundID,s csSoundName,i,i wiimote,n volume | -:s csSoundName,s systemSoundName,i wiimote,i,n volume
startCSSound1P -:s csSoundName,i,n volume
startCSSound2P -:s csSoundName,s systemSoundName,i,n volume
startCSSoundAfterPlayed -:s csSoundName,i wiimote
startCameraInterpolation -:i
startCenterScreenBlur -:i,n,i,i,i
startCurrentStageBGM -:b
startDPDFreezeLevelSound -:o
startDPDHitSound -:
startDashYoshiMode -:
startDepartBGM -:
startDownWipe -:
startGalaxyCometEvent -:
startGameOverWipe -:
startGliderBGM -:
startGrandStarGetJingle -:
startGrandStarReturnBGM -:
startInitLiveActorSystemInfo -:
startLastStageBGM -:
startLevelSound -:o,s,i=-1,i=-1,i=-1
startLevelSoundPlayer -:s,i,i
startLevelSoundPlayerOrYoshi -:s playerSoundName,s yoshiSoundName,i
startMarioFaceShipBGM -:
startMinigameBGM -:
startMissLayout -:
startPaneAnim -:y layout,s paneName,s animName,i animTrackId
startPaneAnimAndSetFrameAndStop -:y layout,s paneName,s animName,n frame,i animTrackId
startPaneAnimAtFirstStep -:y layout,s paneName,s animName,i animTrackId
startPaneAnimAtStep -:y layout,s paneName,s animName,i step,i animTrackId
startPlayerDownWipe -:
startPlayerEvent -:s
startPlayerTalk -:o
startRumbleWithShakeCameraNormalWeak -:o actor,s,s,n,n
startRumbleWithShakeCameraStrong -:o actor,s,s,n,n
startRumbleWithShakeCameraWeak -:o actor,s,s,n,n
startSound -:o,s,i=-1,i=-1
startSoundInCameraDistance -:o actor,s soundName,i pitch,i velocity,n validDistToCamera
startSoundInPlayerDistance -:o actor,s soundName,i pitch,i velocity,n validDistToPlayer
startSoundPlayer -:s,i,i
startSpinHitSound -:o
startStageBGM b:s,b | b:i,b
startStageBGMIfNotPlaying b:s,b
startStarChanceBGM -:b
startStarGetJingle -:
startStartAnimCamera -:
startSubBGM -:s,b
startSystemLevelSE -:s,i,i
startSystemSE -:s,i,i
startSystemWipeCircleWithCaptureScreen -:i
startToCaptureScreen -:s
startYoshiLightFruit -:
stopAndStartCSSound1P -:s csSoundName,i fadeTime,s systemSoundName,i,n volume
stopAndStartCSSound2P -:s csSoundName,i fadeTime,s systemSoundName,i,n volume
stopAnim -:y layout,i
stopAnimFrame -:y layout | -:o actor
stopBck -:o
stopBrk -:o
stopBtk -:o
stopBtp -:o
stopBva -:o
stopCSSound -:i fadeTime,i wiimote
stopPaneAnim -:y layout,s paneName,i animTrackId
stopPlayerFpView -:
stopScene -:i duration
stopSceneAtStep -:o actor,i step,i stopDuration
stopSceneForDefaultHit -:i duration
stopSceneForScenarioOpeningCamera -:
stopShakingCamera -:o host
stopSound -:o,s,i
stopSoundPlayer -:s,i
stopStageBGM -:i
stopSubBGM -:i
stopSystemSE -:s,i
strcasecmp i:s stringA,s stringB
suspendAllSceneNameObj -:
suspendAsyncExecuteThread -:s
syncMaterialAnimation -:o,o
syncStageSwitchAppear -:o actor
testCorePadButtonA b:i
testCorePadButtonB b:i
testCorePadButtonDown b:i
testCorePadButtonLeft b:i
testCorePadButtonMinus b:i
testCorePadButtonPlus b:i
testCorePadButtonRight b:i
testCorePadButtonUp b:i
testCorePadTrigger1 b:i
testCorePadTrigger2 b:i
testCorePadTriggerA b:i
testCorePadTriggerAnyWithoutHome b:i
testCorePadTriggerB b:i
testCorePadTriggerDown b:i
testCorePadTriggerHome b:i
testCorePadTriggerLeft b:i
testCorePadTriggerMinus b:i
testCorePadTriggerPlus b:i
testCorePadTriggerRight b:i
testCorePadTriggerUp b:i
testDPDMenuPadDecideTrigger b:
testFpViewOutTrigger b:
testFpViewStartTrigger b:
testPadButtonAnyWithoutHome b:i
testPlayer1TriggerA b:
testSubPadButtonC b:i
testSubPadButtonZ b:i
testSubPadStickTriggerLeft b:i
testSubPadStickTriggerRight b:i
testSubPadTriggerC b:i
testSubPadTriggerZ b:i
testSystemPadTriggerDecide b:
testSystemTriggerA b:
testSystemTriggerB b:
tornadoJumpPlayer -:
tryBlankToFrameCinemaFrame -:
tryDeleteEffect b:o actor,s effectName
tryDeleteEffectAll b:o actor
tryEmitEffect b:o actor,s effectName
tryEndFunctionAsyncExecute b:s
tryFindLinkNamePos b:o linkedObj,s posName,V position,V rotation
tryFindNamePos b:s posName,V position,V rotation
tryForceDeleteEffect b:o actor,s effectName
tryForceDeleteEffectAll b:o actor
tryForceKillIfMsgStartPowerStarGet b:o actor,i msg
tryFrameToBlankCinemaFrame -:
tryFrameToScreenCinemaFrame -:
tryGetItem b:h,h
tryInvalidateHitSensor b:o actor,s sensorName
tryKillAndForceDeleteEffectAll b:o actor
tryPlayerCoinPull -:
tryPlayerDropTakingActor -:
tryPlayerKillTakingActor -:
tryPlayerPullActor -:h
tryRegisterStarLightReceiver b:h receiver
tryRumblePadAndCameraDistanceMiddle -:o actor,n,n,n
tryRumblePadAndCameraDistanceStrong -:o actor,n,n,n
tryScreenToFrameCinemaFrame -:
trySetMoveLimitCollision b:o
tryStarPointerCheckWithoutRumble b:o,b
tryStartActionNotPlaying b:o,s
tryStartAllAnim b:o,s
tryStartBck b:o,s,s
tryStartBckAndBtp b:o,s,s
tryStartDemo b:o,s | b:y,s
tryStartDemoMarioPuppetable b:o,s
tryStartDemoMarioPuppetableWithoutCinemaFrame b:o,s
tryStartDemoRegistered b:o,s
tryStartDemoRegisteredMarioPuppetable b:o,s
tryStartDemoWithoutCinemaFrame b:o,s
tryStartTimeKeepDemo b:o,s,s
tryStartTimeKeepDemoMarioPuppetable b:o,s,s
tryToUpdatePlayerRestartIdInfo -:v position
tryUpdateHitSensorsAll b:o actor
tryValidateHitSensor b:o actor,s sensorName
turnDirection b:o,X,v,n
turnDirectionDegree b:o,X,v,n
turnDirectionFromPlayerDegree b:o,X,n
turnDirectionFromPlayerDegreeHorizon b:o,X,n
turnDirectionToGround -:o,X
turnDirectionToPlayerDegree b:o,X,n
turnDirectionToPlayerDegreeHorizon b:o,X,n
turnDirectionToTarget b:o,X,v,n
turnDirectionToTargetDegree b:o,X,v,n
turnDirectionToTargetDegreeHorizon b:o,X,v,n
turnDirectionToTargetUseGroundNormalDegree b:o,X,v,n
turnOffDOFInSubjective -:
turnOffImageEffect -:
turnOnDOFInSubjective -:
turnOnDepthOfField -:b
turnOnNormalBloom -:
turnRandomVector -:V,v,n
turnVecToPlane -:V,v,v
turnVecToVecCos b:V,v,v,n,v,n
turnVecToVecCosOnPlane b:V,v,v,v,n | b:V,v,v,n
turnVecToVecDegree n:V,v,v,n,v
turnVecToVecRadian n:V,v,v,n,v
unlockPlayerAnimation -:
unlockStageBGM -:
updateActorState b:o executor
updateClearTimeTextBox -:y layout,s,i
updateEffectFloorCodeLineToMap -:o actor,v start,v end | -:o actor,n start,n end
updateHitSensorsAll -:o actor
updateLightCtrl -:o actor
updateLightCtrlDirect -:o actor
updateMaterial -:o
updateMinuteAndSecondTextBox -:y layout,s,i
updateModelAnimPlayer -:o
updateModelDiffDL -:o
updateStorageSpinDriverPathDrawRange -:i,n
validateClipping -:o actor
validateCollisionParts -:o actor
validateExCollisionParts -:o actor
validateHitSensor -:h sensor | -:o actor,s sensorName
validateHitSensors -:o actor
validatePurpleCoinCounter -:
validateShadow -:o actor,s shadowName
validateShadowAll -:o actor
validateShadowGroup -:o actor,s shadowName
vecBlend -:V,v,v,n
vecBlendNormal -:V,v,v,n
vecBlendSphere b:V,v,v,n
vecKillElement n:v,v,V
waitEndChangeArchivePlayer -:
waitForEndFunctionAsyncExecute -:s
zeroVelocity -:o
# ActorShadow
initShadowFromCSV -:o actor,s shadowName,b defaultVolumeSphere
# BigFanFunction
calcWindInfo -:V,v,N
# CameraLocalUtil
getDummyVecRegName s:
getVecReg P:s
recalcUpVec -:V,v
testCameraPadButtonReset b:
testCameraPadTriggerReset b:
testCameraPadTriggerRoundLeft b:
testCameraPadTriggerRoundRight b:
tryCameraReset b:
tryCameraResetTrigger b:
# CategoryList
entryDrawBuffer2D -:
entryDrawBuffer3D -:
entryDrawBufferMirror -:
# ElectricRailFunction
isTouchRail b:h,V,V
# EventFunction
isStartCometEvent b:s
# FloaterFunction
isExistImpactOnRide b:s objName
isExistSpeedUpLanding b:s objName
# GameDataConst
getWorldNo i:s
isGrandStar b:s,i
# GameDataFunction
addPlayerLeft -:i
calcCurrentGrandStarNum i:
calcCurrentPowerStarNum i:
calcTicoCoinNum i:
existsGameEventFlagOpenScenario b:s stageName,i scenario
forceLuigiPlayer -:
forceMarioPlayer -:
getBestScoreAttackCurrentStage i:
getCumulativePlayTime i:
getCurrentWorldId i:
getNormalPowerStarNumOwned i:s stageName
getPlayerLeft i:
getPlayerMissNum i:
getPowerStarNumMax i:
getPowerStarNumOwned i:s stageName
getRaceBestTime i:s stageName
getStageSavedBestTime i:s,i
getStockedCoinNum i:
getStockedStarPieceNum i:
hasBronzeStar b:s stageName,i scenario
hasGrandStar b:i
hasPowerStar b:s stageName,i scenario
incCumulativePlayTime -:
incPlayerMissNum -:
isGalaxyStateClosed b:s stageName
isGalaxyStateNew b:s stageName
isGalaxyStateOpened b:s stageName
isLuigiPlayer b:
isOnGalaxyFlagComet b:s stageName
isOnGalaxyFlagTicoCoin b:s stageName
isOnGalaxyScenarioFlagAlreadyVisited b:s stageName,i scenario
isOnGalaxyScenarioFlagGhostLuigi b:s stageName,i scenario
isOnGameEventFlag b:s stageName
isOnGameEventFlagCoinCounterStop b:
isOnGameEventFlagCometExplain b:
isOnGameEventFlagEnding120Stars b:
isOnGameEventFlagFinalGalaxyAppearance b:
isOnGameEventFlagOpenScenario b:s stageName,i scenario
isOnGameEventFlagStarPieceCounterStop b:
isOnGameEventFlagWorld1Entered b:
isTicoCoinFeed b:s stageName
offGalaxyFlagComet -:s stageName
offGameEventFlag -:s stageName
onGalaxyFlagComet -:s stageName
onGalaxyFlagTicoCoin -:s stageName
onGalaxyScenarioFlagAlreadyVisited -:s stageName,i scenario
onGalaxyScenarioFlagGhostLuigi -:s stageName,i scenario
onGameEventFlag -:s stageName
onGameEventFlagOpenScenario -:s stageName,i scenario
onTicoCoinFeed -:s stageName
resetAllGameData -:
setBestScoreAttackCurrentStage -:
setBronzeStar -:s stageName,i scenario
setGalaxyStateNew -:s stageName
setGalaxyStateOpened -:s stageName
setPowerStar -:s stageName,i scenario
setRaceBestTime -:s stageName,i bestTime
tryOnDimensionBigCastleGalaxyComet -:
tryOnGameEventFlagCoinCounterStop i:i
tryOnGameEventFlagStarPieceCounterStop i:i
updateStorageSpinDriverPathDrawRange -:s stageName,i,i,n
# GameSequenceFunction
checkAppearGhostLuigi b:s stageName,i scenarioNo
clearFaceShipClearedScenariosCount -:
clearFaceShipRespondGameOver -:
clearPadModeDreamer -:
clearPadModeSuperDreamer -:
closeWipeCircleAndPrepareDreamer -:o dreamer,i spawnId
closeWipeCircleToPlayerHead -:
collectTicoCoinIfSaved -:
collectTicoCoinInStage -:
getClearedCoinNum i:
getClearedPowerStarId i:
getClearedStageName s:
getClearedStarPieceNum i:
getFaceShipClearedScenariosCount i:
getResultBestTime i:
hasRetryGalaxySequence b:
hasStageResultSequence b:
incFaceShipClearedScenariosCount -:
isActiveSaveDataHandleSequence b:
isAllowDreamerInStage b:
isAllowDreamerMissNum b:i missNum
isClearedGrandStarVsKoopaLv3GalaxyFirstTime b:
isClearedIslandFleetGalaxyFirstTime b:
isClearedPowerStar b:s stageName,i scenarioId
isClearedVsKoopaLv3Galaxy1 b:
isClearedVsKoopaLv3GalaxyFirstTime b:
isCollectTicoCoinInStage b:
isCollectTicoCoinSaved b:
isEnableToResetNWC24 b:
isFaceShipRespondGameOver b:
isFaceShipSkipBankInfo b:
isPadMode b:
isPadMode2 b:
isPadModeDreamer b:
isPadModeSuperDreamer b:
isResultNewBestTime b:
isResultNotifyTicoCoin b:
isResultUnlockGhostLuigi b:
isStageStatePowerStarAppeared b:
isSuccessSaveDataHandleSequence b:
notifyToGameSequenceProgressToEndScene -:
prepareStageResetChangeRoom -:i spawnId,b isLuigi
prepareStageResetChangeRoomLuigi -:i spawnId
prepareStageResetChangeRoomMario -:i spawnId
prepareStageResetLuigiIntrusively -:b isLuigi,v wipePos
prepareStageResetLuigiIntrusivelyLuigi -:v wipePos
prepareStageResetLuigiIntrusivelyMario -:v wipePos
requestChangeScenarioSelect -:s stageName
requestChangeScene -:s sceneName
requestChangeStageAfterFileSelect -:
requestChangeStageAfterMiss -:
requestChangeStageChildRoom -:
requestChangeStageMarioFaceShip -:i spawnId,i scenarioId
requestChangeStageMarioFaceShipBeforeKoopaVs3 -:
requestChangeStageStaffRoll -:
requestChangeStageWorldMap -:
requestPrepareResetNWC24 -:
resetNWC24 -:
resetPlayResultHolders -:
resetPlayResultInStage -:
restartCurrentStageAndClearAfterMiss -:
setClearedPowerStarNum -:i
setFaceShipRespondGameOver -:
setFaceShipSkipBankInfo -:
startCreateUserFileSequence -:i
startDeleteUserFileSequence -:i
startGameDataSaveSequence -:b,b,b
startPreLoadSaveDataSequence -:
tryNANDErrorSequence b:i
# GameSystemFunction
initAfterStationedResourceLoaded -:
isLoadedAudioStaticWaveData b:
loadAudioStaticWaveData -:
onPauseBeginAllRumble -:
onPauseEndAllRumble -:
resetCurrentScenarioNo -:
setPermissionToCheckWiiRemoteConnectAndScreenDimming b:b
setSceneNameObjHolderToNameObjRegister -:
# InformationObserverFunction
explainBee -:
explainCloud -:
explainCometMedal -:o host
explainDrill -:
explainFire -:
explainFlying -:
explainHopper -:
explainIce -:
explainInvincible -:
explainLifeUp -:
explainMarioFacePlanet -:o host
explainOneUp -:
explainRock -:
explainTeresa -:
explainYoshi -:o host
isActive b:
# LodCtrlFunction
isExistLodLowModel b:s
# NameObjFunction
requestMovementOff -:o actor
requestMovementOn -:o actor
# OnimasuFunction
getPolygonOnRailPoint -:V,V,o,i
# PlanetMapCreatorFunction
isLoadArchiveAfterScenarioSelected b:s
isRegisteredObj b:s
# RaceManagerFunction
entryPlayerRide -:o
getRaceId i:s
getRaceRank i:
getRaceTime i:
startRaceImmediately -:
startRaceWithWipe -:
updateRank -:
# ScenarioDataFunction
getCurrentCommonLayers i:s
getCurrentScenarioLayers i:s,i
# SceneFunction
allocateDrawBufferActorList -:
executeCalcAnimList -:
executeCalcViewAndEntryList -:
executeDrawAfterIndirect -:
executeDrawAlphaShadow -:
executeDrawBufferListNormalOpa -:
executeDrawBufferListNormalOpaBeforeSilhouette -:
executeDrawBufferListNormalOpaBeforeVolumeShadow -:
executeDrawBufferListNormalXlu -:
executeDrawImageEffect -:
executeDrawList2DNormal -:
executeDrawListOpa -:
executeDrawListXlu -:
executeDrawSilhouetteAndFillShadow -:
executeMovementList -:
initAfterScenarioSelected -:
initEffectSystem -:i,i
initForLiveActor -:
initForNameObj -:
movementStopSceneController -:
startActorFileLoadCommon -:
startActorFileLoadScenario -:
startActorPlacement -:
startStageFileLoad -:
waitDoneStageFileLoad -:
# SceneWipeHolderFunction
closeWipe -:s,i
forceCloseWipe -:s
forceOpenWipe -:s
openWipe -:s,i
# ScoreAttackFunction
score1000Points -:o host
score100Points -:o host
score10PointsMultiply -:i factor
score300Points -:o host
# SpinDriverUtil
setShadowAndClipping -:o,V,n,n,N
# StageSwitchFunction
onGlobalSwitchById -:i
# StarPointerFunction
canShoot b:i
getNumStarPointer i:
# StarPointerUtil
setConnectionMovePositionDown -:s,s
setConnectionMovePositionDown2Way -:s,s
setConnectionMovePositionRight -:s,s
setConnectionMovePositionRight2Way -:s,s
setDefaultAllMovePosition -:s
# WaterAreaFunction
createWaterAreaHolder -:
getCameraWaterDepth n:
isCameraInWaterForCameraUtil b:
pauseOffWaterArea -:
# YoshiFunction
deleteGlowEffect -:
emitGlowEffect -:
`;
