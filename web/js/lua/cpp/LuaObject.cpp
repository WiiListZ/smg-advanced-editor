#include "LuaObject.h"

extern "C" {
	void setPadModeDreamer__23PlayResultInStageHolderFv(void*);
	void setPadModeSuperDreamer__23PlayResultInStageHolderFv(void*);
	void* getSaveDataHandleSequence__20GameSequenceFunctionFv();
	void* getCurrentUserFile__22SaveDataHandleSequenceFv(void*);
	void restoreUserFile__20GameSequenceFunctionFP8UserFilei(void*, int);
	bool isCreated__8UserFileCFv(const void*);
	int getPowerStarNum__8UserFileCFv(const void*);
	void resetAllData__8UserFileFv(void*);
	void forceMarioPlayer__16GameDataFunctionFv();
	void onGameEventFlagBeeMarioAtFirst__2MRFv();
	void onGameEventFlagTeresaMarioAtFirst__2MRFv();
	void onGameEventFlagHopperMarioAtFirst__2MRFv();
	void onGameEventFlagFireMarioAtFirst__2MRFv();
	void onGameEventFlagIceMarioAtFirst__2MRFv();
	void onGameEventFlagInvincibleMarioAtFirst__2MRFv();
	void onGameEventFlagRockMarioAtFirst__2MRFv();
	void onGameEventFlagCloudMarioAtFirst__2MRFv();
	void onGameEventFlagDrillAtFirst__2MRFv();
	void onGameEventFlagLifeUpAtFirst__2MRFv();
	void onGameEventFlagOneUpAtFirst__2MRFv();
	void onGameEventFlagTamakoroTutorialAtFirst__2MRFv();
	void onGameEventFlagGliBirdTutorialAtFirst__2MRFv();
	void onGameEventFlagYoshiAtFirst__2MRFv();
	void onGameEventFlagCometMedalAtFirst__2MRFv();
	void onGameEventFlagSupportTicoAtFirst__2MRFv();
}

// In the game, but not in Syati's headers.
class StageSwitchContainer {
public:
	void createAndAddZone(const SwitchIdInfo& rInfo);
};

namespace {
	const u32 SPARE_MEMORY = 0x20000; // what the scripts never take from a level
	const f32 RAD = 0.0174532925f;
	const char* const WORLD = "LuaWorld";
	const char* const CAMERA = "LuaCamera";
	const char* const CUTSCENE = "LuaScript";
	const s32 SWITCHES = 10; // the switches of the level, among the objects of a scene

	// What "kept" holds, from one level to the next until the game is turned off.
	struct Kept {
		char name[32];
		char text[96];
		lua::Value value;
	};
	Kept sKept[64];

	void changed(lua::Vm& m, lua::Str* pName, const lua::Value& rValue) {
		Kept* pFree = NULL;
		Kept* p = NULL;
		for (s32 i = 0; i < 64 && p == NULL; i++)
			if (sKept[i].name[0] == 0) {
				if (pFree == NULL)
					pFree = &sKept[i];
			} else if (strcmp(sKept[i].name, pName->text) == 0)
				p = &sKept[i];
		if (rValue.tag == lua::NIL) {
			lua::Vm* pOther = m.mForever ? (lua::gWorld != NULL ? &lua::gWorld->mVm : NULL) : lua::modMachine();
			if (pOther != NULL && pOther->mKept != NULL)
				pOther->set(pOther->mKept, pName->text, rValue);
			if (p != NULL)
				p->name[0] = 0;
			return;
		}
		if (p == NULL)
			p = pFree;
		if (p == NULL || pName->length >= sizeof(p->name) || pName->length == 0) {
			OSReport("[Lua] kept.%s cannot be kept: %s\n", pName->text, p == NULL ? "there are 64 things already" : "its name is too long");
			return;
		}
		strcpy(p->name, pName->text);
		p->value = rValue;
		if (rValue.tag == lua::STR) {
			strncpy(p->text, rValue.s->text, sizeof(p->text) - 1);
			p->text[sizeof(p->text) - 1] = 0;
		}
		// The level and the mod have a machine each, and both have to know.
		lua::Vm* pOther = m.mForever ? (lua::gWorld != NULL ? &lua::gWorld->mVm : NULL) : lua::modMachine();
		if (pOther != NULL && pOther->mKept != NULL)
			pOther->set(pOther->mKept, p->name, rValue.tag == lua::STR ? pOther->string(p->text) : rValue);
	}

}

namespace lua {
	void bringBack(Vm& m) {
		m.mChanged = NULL;
		for (s32 i = 0; i < 64; i++)
			if (sKept[i].name[0] != 0)
				m.set(m.mKept, sKept[i].name, sKept[i].value.tag == lua::STR ? m.string(sKept[i].text) : sKept[i].value);
		m.mChanged = changed;
	}
}

namespace {

	// A number set on the object in the level. -1 means it was not set.
	s32 readArg(const JMapInfoIter& rIter, s32 which) {
		s32 value = -1;
		switch (which) {
		case 0: MR::getJMapInfoArg0NoInit(rIter, &value); break;
		case 1: MR::getJMapInfoArg1NoInit(rIter, &value); break;
		case 2: MR::getJMapInfoArg2NoInit(rIter, &value); break;
		case 3: MR::getJMapInfoArg3NoInit(rIter, &value); break;
		case 4: MR::getJMapInfoArg4NoInit(rIter, &value); break;
		case 5: MR::getJMapInfoArg5NoInit(rIter, &value); break;
		case 6: MR::getJMapInfoArg6NoInit(rIter, &value); break;
		case 7: MR::getJMapInfoArg7NoInit(rIter, &value); break;
		}
		return value;
	}

	const char* const cHits[] = { "spin", "stomp", "pound", "star bit", "fireball", "explosion", "rock", "star", "drill", "kick", "shell" };
	bool isHit(s32 which, u32 msg) {
		switch (which) {
		case 0: return MR::isMsgPlayerSpinAttack(msg);
		case 1: return MR::isMsgPlayerTrample(msg);
		case 2: return MR::isMsgPlayerHipDrop(msg) || MR::isMsgPlayerHipDropFloor(msg);
		case 3: return MR::isMsgStarPieceAttack(msg);
		case 4: return MR::isMsgFireBallAttack(msg);
		case 5: return MR::isMsgExplosionAttack(msg);
		case 6: return MR::isMsgRockAttack(msg);
		case 7: return MR::isMsgInvincibleAttack(msg);
		case 8: return MR::isMsgDrillAttack(msg);
		case 9: return MR::isMsgPlayerKick(msg);
		case 10: return MR::isMsgToEnemyAttackBlow(msg);
		}
		return false;
	}

	// The objects of the game have a Japanese name too.
	bool isNamed(const LiveActor* pActor, const char* pName, const char* pOther) {
		return pActor->mName != NULL && (strcmp(pActor->mName, pName) == 0 || (pOther != NULL && strcmp(pActor->mName, pOther) == 0));
	}

	inline f32 clampOne(f32 x) { return x < -1.0f ? -1.0f : x > 1.0f ? 1.0f : x; }
}

namespace lua {
	World* gWorld = NULL;

	namespace port {
		void* memory(const Vm& m, u32 size) {
			// The heap of the whole game is made as small as what is in it when the game has started: the scripts
			// of the mod take their part before.
			static u8* sOwn = NULL;
			static u32 sLeft = 0;
			size = (size + 31) & ~31;
			JKRHeap* pHeap = m.mForever ? MR::getStationedHeapGDDR3() : MR::getSceneHeapGDDR3();
			if (m.mForever && sOwn == NULL && pHeap != NULL && pHeap->getFreeSize() >= cModRoom) {
				sOwn = new (pHeap, 0x20) u8[cModRoom];
				sLeft = cModRoom;
			}
			if (m.mForever && size <= sLeft) {
				u8* p = sOwn;
				sOwn += size;
				sLeft -= size;
				return p;
			}
			if (pHeap == NULL || pHeap->getFreeSize() < size + SPARE_MEMORY)
				return NULL;
			return new (pHeap, 0x20) u8[size];
		}

		u32 room(const Vm& m) { return m.mForever ? cModRoom : 0; }

		// The machine of the mod is there between a level and the next too.
		bool allowed(const Vm& m, const char* pKey) {
			static const char* const cLevel[] = { "camera.", "objects.", "world.", "self.", "switches.", "tell", "send" };
			for (s32 i = 0; i < 7 && gWorld == NULL; i++)
				if (strncmp(pKey, cLevel[i], strlen(cLevel[i])) == 0)
					return false;
			return true;
		}

		void print(const char* pText) { OSReport("%s\n", pText); }

		void date(s32* pParts) {
			OSCalendarTime time;
			OSTicksToCalendarTime(OSGetTime(), &time);
			pParts[0] = time.sec;
			pParts[1] = time.min;
			pParts[2] = time.hour;
			pParts[3] = time.mday;
			pParts[4] = time.mon;
			pParts[5] = time.year;
			pParts[6] = time.wday;
			pParts[7] = time.yday;
		}
	}

	f64 now() {
		s32 d[8];
		port::date(d);
		const s32 years = d[5] - 2000;
		const s32 days = years * 365 + (years + 3) / 4 - (years + 99) / 100 + (years + 399) / 400 + d[7];
		return days * 86400.0 + d[2] * 3600.0 + d[1] * 60.0 + d[0];
	}

	// ---- The world -------------------------------------------------------------------------------------

	World::World() : NameObj(WORLD) {
		mObjects = NULL;
		mReady = NULL;
		mMakingCount = 0;
		mFrame = 0;
		mCameraReady = mCameraOn = mCameraMoving = false;
		mCameraTimer = mCameraLength = 0;
		mVm.init(cNatives, cNativeCount, cModules, cModuleCount, OSGetTick());
		if (mVm.mKept != NULL)
			bringBack(mVm);
	}

	World* World::get() {
		gWorld = (World*)NameObjFinder::find(WORLD);
		if (gWorld == NULL)
			gWorld = new World();
		return gWorld;
	}

	// The first object that comes around again is where a new frame begins.
	void World::tick(Object* pObject) {
		if (pObject->mSeen == mFrame) {
			mFrame++;
			mVm.frame();
			film();
		}
		pObject->mSeen = mFrame;
	}

	void World::needCamera() {
		if (!mCameraReady)
			MR::declareEventCameraProgrammable(CAMERA);
		mCameraReady = true;
	}

	// One frame of the camera of the scripts.
	void World::film() {
		if (mCameraMoving) {
			mCameraTimer++;
			f32 part = mCameraTimer >= mCameraLength ? 1.0f : (f32)mCameraTimer / (f32)mCameraLength;
			if (mCameraSmooth)
				part = part * part * (3.0f - 2.0f * part);
			mCameraFrom[0] = mCameraFrom[1] + (mCameraFrom[2] - mCameraFrom[1]) * part;
			mCameraAt[0] = mCameraAt[1] + (mCameraAt[2] - mCameraAt[1]) * part;
			mCameraMoving = mCameraTimer < mCameraLength;
		}
		if (mCameraOn)
			MR::setProgrammableCameraParam(CAMERA, mCameraAt[0], mCameraFrom[0], *MR::getPlayerGravity() * -1.0f, true);
	}

	Object* World::find(const void* pActor) {
		for (Object* p = mObjects; p != NULL; p = p->mNext)
			if (p == pActor)
				return p;
		return NULL;
	}

	// ---- The object ------------------------------------------------------------------------------------

	Object::Object(const char* pName, const Script& rScript) : LiveActor(pName), mScript(rScript) {
		memset(&mHost, 0, sizeof(mHost));
		mHost.actor = (LiveActor*)this;
		mHost.mail = nil();
		mHost.hooks = nil();
		mNext = NULL;
		mCamera = NULL;
		mTalk = NULL;
		mHitBy = NULL;
		mMetCount = mMeetingCount = 0;
		mAge = 0;
		mSeen = -1;
		mZone = 0;
		mMails = 0;
		mHits = 0;
		for (s32 i = 0; i < HIT_MAX; i++)
			mHitAt[i] = -100;
		mStarted = mReturned = mTouched = mTouching = mSwitchA = mSwitchB = mGround = mWall = mPathEnd = false;
	}

	// The star an object gives: the one that waits for its name, or the one of the mission. 0: there is none. The game
	// looks for the name only, and writes beside its table when no star waits for it.
	s32 starOf(const NameObj* pObj) {
		const s32 now = MR::getCurrentScenarioNo();
		const s32 count = MR::getCurrentStagePowerStarNum();
		const GalaxyStatusAccessor galaxy = MR::makeCurrentGalaxyStatusAccessor();
		s32 star = 0;
		for (s32 i = 0; i <= count; i++) {
			const s32 no = i == 0 ? now : i; // that of the mission first
			if (no < 1 || no > count || !galaxy.isExistPowerStarAtScenario(now, no))
				continue;
			const char* pName = MR::getAppearPowerStarObjName(no);
			if (pName != NULL && pObj->mName != NULL && MR::isEqualString(pName, pObj->mName))
				return no;
			if (star == 0)
				star = no;
		}
		return star;
	}

	void dropStar(LiveActor* pActor) {
		const s32 star = starOf(pActor);
		if (star > 0)
			MR::requestAppearPowerStar(pActor, star, pActor->mTranslation);
		else
			OSReport("[Lua] This mission has no star for %s\n", pActor->mName);
	}

	void Object::init(const JMapInfoIter& rIter) {
		World& w = *World::get();
		Turn turn;
		Vm& m = w.mVm;
		const Script& s = mScript;
		const u32 uses = s.uses;
		const bool placed = MR::isValidInfo(rIter);
		if (placed) {
			MR::initDefaultPos(this, rIter);
			mZone = MR::getPlacedZoneId(rIter);
			if ((uses & USES_PATH) && MR::isConnectedWithRail(rIter)) {
				initRailRider(rIter);
				MR::moveCoordAndTransToNearestRailPos(this);
			}
		}

		// ---- What it looks like
		const bool pulled = s.falls || (uses & USES_GRAVITY);
		if (s.model[0] != 0) {
			initModelManagerWithAnm(s.model, NULL, NULL, false);
			if (s.solid)
				MR::connectToSceneCollisionMapObj(this);
			else
				MR::connectToSceneMapObj(this);
			MR::initLightCtrl(this);
		} else
			MR::connectToSceneMapObjMovement(this);
		if (pulled)
			MR::onCalcGravity(this);
		if (s.falls || s.bumps)
			initBinder(s.size, s.size, 0);

		// ---- What it feels
		bool body = s.solid || (uses & (USES_SENSOR | USES_TOUCH));
		for (s32 i = ON_TOUCH; i <= ON_OBJECT_LEAVE; i++)
			body = body || has(i);
		if (body) {
			initHitSensor(1);
			MR::addHitSensorMapObj(this, "body", 8, s.touch, TVec3f(0.0f, s.touchHeight, 0.0f));
			if (s.solid && s.model[0] != 0 && MR::isExistCollisionResource(this, s.model))
				MR::initCollisionParts(this, s.model, getSensor("body"), NULL);
		}
		if (uses & USES_POINTER)
			MR::initStarPointerTarget(this, s.touch, TVec3f(0.0f, s.touchHeight, 0.0f));
		if (uses & USES_SOUND)
			initSound(4, s.name, NULL, TVec3f(0.0f, 0.0f, 0.0f));
		if (uses & USES_EFFECT)
			initEffectKeeper(0, s.effects[0] != 0 ? s.effects : s.model[0] != 0 ? s.model : s.name, false);
		if (s.shadow > 0.0f) {
			MR::initShadowVolumeSphere(this, s.shadow);
			if (!pulled)
				MR::calcGravity(this);
		}
		if (s.distance > 0.0f) {
			const f32 around = s.touch > s.size ? s.touch : s.size;
			MR::setClippingTypeSphere(this, around > 500.0f ? around : 500.0f);
			MR::setClippingFar(this, s.distance);
		} else
			MR::invalidateClipping(this);

		// ---- What it is tied to
		if (placed) {
			if ((uses & USES_SWITCHA) || has(ON_SWITCH_ON) || has(ON_SWITCH_OFF))
				MR::useStageSwitchReadA(this, rIter);
			if ((uses & USES_SWITCHB) || has(ON_SWITCH_B_ON) || has(ON_SWITCH_B_OFF))
				MR::useStageSwitchReadB(this, rIter);
			MR::useStageSwitchWriteDead(this, rIter);
			if (uses & USES_SWITCHES) {
				SwitchIdInfo info(0, rIter);
				((StageSwitchContainer*)MR::getSceneObjHolder()->getObj(SWITCHES))->createAndAddZone(info);
			}
			if (uses & USES_OWN_CAMERA)
				MR::initActorCamera(this, rIter, &mCamera);
			if (s.talk[0] != 0) {
				memset(mTalkPlace, 0, sizeof(mTalkPlace));
				mTalkPlace[0][0] = mTalkPlace[1][1] = mTalkPlace[2][2] = 1.0f;
				mTalk = MR::createTalkCtrlDirect(this, rIter, s.talk, TVec3f(0.0f, s.touchHeight + 150.0f, 0.0f), mTalkPlace);
			}
		}
		if (uses & USES_CAMERA)
			w.needCamera();
		if (uses & USES_COINS)
			MR::declareCoin(this, 20);
		if (uses & USES_STARBITS)
			MR::declareStarPiece(this, 20);
		if ((uses & USES_STAR) && starOf(this) > 0)
			MR::declarePowerStar(this, starOf(this));

		// ---- The script
		mNext = w.mObjects;
		w.mObjects = this;
		mHost.env = m.open(s.program, (LiveActor*)this);
		m.add(mHost);
		if (mHost.env != NULL) {
			for (s32 i = 0; i < s.argCount; i++) {
				const Arg& a = s.args[i];
				const s32 set = placed ? readArg(rIter, i) : -1;
				const f64 x = set == -1 ? a.usual : (f64)set;
				m.set(mHost.env->args, a.name, a.yes ? boolean(x != 0.0) : number(x));
			}
			Func* pMain = m.newFunc(NULL, nil());
			pMain->proto = s.program->protos;
			pMain->env = mHost.env;
			Task* p = m.begin(mHost, func(pMain), NULL, 0, -1);
			if (p != NULL)
				m.run(p);
		} else
			OSReport("[Lua] There is no memory for %s\n", s.name);

		if (s.animation[0] != 0)
			play(this, s.animation);
		if (placed && MR::useStageSwitchReadAppear(this, rIter)) {
			MR::syncStageSwitchAppear(this);
			makeActorDead();
		} else if (s.appears)
			makeActorAppeared();
		else
			makeActorDead();
	}

	void Object::appear() {
		LiveActor::appear();
		if (mScript.animation[0] != 0)
			play(this, mScript.animation);
		mAge = 0;
		mStarted = mTouched = mTouching = mGround = mWall = mPathEnd = false;
		mHits = 0;
		for (s32 i = 0; i < HIT_MAX; i++)
			mHitAt[i] = -100;
		mMetCount = mMeetingCount = 0;
	}

	void Object::kill() {
		if (gWorld != NULL && mHost.env != NULL && !MR::isDead(this)) {
			fire(ON_REMOVE);
			gWorld->mVm.drop(mHost);
			mHost.mail = nil();
			mMails = 0;
			mReturned = true;
		}
		LiveActor::kill();
	}

	void Object::startClipped() {
		LiveActor::startClipped();
		fire(ON_SLEEP);
	}

	void Object::endClipped() {
		LiveActor::endClipped();
		fire(ON_WAKE);
	}

	// Runs an event at once, until the first time it waits.
	void Object::fire(s32 event, const Value* pValues, s32 count) {
		if (mHost.env == NULL || !has(event))
			return;
		Vm& m = gWorld->mVm;
		const Value f = mHost.env->slots[mScript.events[event]];
		if (f.tag != FUNC)
			return;
		Task* p = m.begin(mHost, f, pValues, count, event);
		if (p != NULL)
			m.run(p);
	}

	void Object::fireOnce(s32 event, const Value* pValues, s32 count) {
		if (has(event) && !gWorld->mVm.busy(mHost, event))
			fire(event, pValues, count);
	}

	void Object::turn(bool on, bool* pBefore, s32 onEvent, s32 offEvent) {
		if (on == *pBefore)
			return;
		*pBefore = on;
		gWorld->mVm.halt(mHost, onEvent);
		gWorld->mVm.halt(mHost, offEvent);
		fire(on ? onEvent : offEvent);
	}

	void Object::events() {
		Vm& m = gWorld->mVm;
		if (!mStarted) {
			mStarted = true;
			if (mReturned)
				fire(ON_APPEAR);
			if (MR::isDead(this))
				return;
			fire(ON_START);
			if (MR::isDead(this))
				return;
		}

		if (has(ON_SWITCH_ON) || has(ON_SWITCH_OFF))
			turn(MR::isValidSwitchA(this) && MR::isOnSwitchA(this), &mSwitchA, ON_SWITCH_ON, ON_SWITCH_OFF);
		if (has(ON_SWITCH_B_ON) || has(ON_SWITCH_B_OFF))
			turn(MR::isValidSwitchB(this) && MR::isOnSwitchB(this), &mSwitchB, ON_SWITCH_B_ON, ON_SWITCH_B_OFF);
		if (MR::isDead(this))
			return;

		const bool before = mTouched;
		mTouched = mTouching;
		mTouching = false;
		if (mTouched != before)
			fireOnce(mTouched ? ON_TOUCH : ON_LEAVE);
		if (MR::isDead(this))
			return;

		if (mHits != 0) {
			const u32 hits = mHits;
			mHits = 0;
			for (s32 i = 0; i < 11; i++) {
				if (!(hits & 1 << i))
					continue;
				if (i < 4)
					fireOnce(ON_SPIN + i);
				if (MR::isDead(this))
					return;
				Value values[2];
				values[0] = m.string(cHits[i]);
				values[1] = object(mHitBy);
				fireOnce(ON_HIT, values, 2);
				if (MR::isDead(this))
					return;
			}
		}

		if (has(ON_OBJECT_TOUCH) || has(ON_OBJECT_LEAVE)) {
			// The game does not compare two objects of the same kind: the ones with a script are compared here.
			for (Object* p = gWorld->mObjects; p != NULL; p = p->mNext)
				if (p != this && !MR::isDead(p) && p->mTranslation.distance(mTranslation) < p->mScript.touch + reach(this))
					meet(p);
			LiveActor* old[8];
			const s32 oldCount = mMetCount;
			for (s32 i = 0; i < oldCount; i++)
				old[i] = mMet[i];
			mMetCount = mMeetingCount;
			for (s32 i = 0; i < mMetCount; i++)
				mMet[i] = mMeeting[i];
			mMeetingCount = 0;
			for (s32 pass = 0; pass < 2; pass++) {
				LiveActor* const* ppNew = pass == 0 ? mMet : old;
				LiveActor* const* ppOld = pass == 0 ? old : mMet;
				const s32 newCount = pass == 0 ? mMetCount : oldCount;
				const s32 otherCount = pass == 0 ? oldCount : mMetCount;
				for (s32 i = 0; i < newCount; i++) {
					bool known = false;
					for (s32 j = 0; j < otherCount; j++)
						known = known || ppOld[j] == ppNew[i];
					if (known)
						continue;
					const Value who = object(ppNew[i]);
					fire(pass == 0 ? ON_OBJECT_TOUCH : ON_OBJECT_LEAVE, &who, 1);
					if (MR::isDead(this))
						return;
				}
			}
		}

		const bool ground = onGround(this);
		if (ground && !mGround)
			fireOnce(ON_LAND);
		mGround = ground;
		const bool wall = onWall(this);
		if (wall && !mWall)
			fireOnce(ON_WALL);
		mWall = wall;
		if (mPathEnd) {
			mPathEnd = false;
			fireOnce(ON_PATH_END);
		}
		if (MR::isDead(this))
			return;

		if (mMails > 0 && mHost.mail.tag == TAB) {
			Table* pMail = mHost.mail.t;
			const s32 n = mMails;
			mHost.mail = nil();
			mMails = 0;
			for (s32 i = 0; i < n; i++) {
				Value values[3];
				for (s32 k = 0; k < 3; k++)
					values[k] = m.get(pMail, number(i * 3 + k + 1));
				fire(ON_MESSAGE, values, 3);
				if (MR::isDead(this))
					return;
			}
		}

		const Value seconds = number(1.0 / 60.0);
		fireOnce(ON_UPDATE, &seconds, 1);
	}

	void Object::control() {
		Turn turn;
		gWorld->tick(this);
		if (mTalk != NULL) {
			mTalkPlace[0][3] = mTranslation.x;
			mTalkPlace[1][3] = mTranslation.y;
			mTalkPlace[2][3] = mTranslation.z;
		}
		if (mHost.env != NULL) {
			gWorld->mVm.step(mHost);
			if (MR::isDead(this))
				return;
			events();
			if (MR::isDead(this))
				return;
		}
		if (mScript.falls) {
			if (onGround(this))
				MR::attenuateVelocity(this, 0.9f);
			MR::addVelocityToGravity(this, 1.5f);
		}
		mAge++;
	}

	void Object::meet(LiveActor* pActor) {
		if (pActor == NULL || pActor == this || mMeetingCount >= 8)
			return;
		for (s32 i = 0; i < mMeetingCount; i++)
			if (mMeeting[i] == pActor)
				return;
		mMeeting[mMeetingCount++] = pActor;
	}

	void Object::attackSensor(HitSensor* pSender, HitSensor* pReceiver) {
		if (MR::isSensorPlayer(pReceiver) || (MR::isSensorYoshi(pReceiver) && MR::isPlayerElementModeYoshi()))
			mTouching = true;
		else if ((has(ON_OBJECT_TOUCH) || has(ON_OBJECT_LEAVE)) && !MR::isSensorEye(pReceiver))
			meet(MR::getSensorHost(pReceiver));
	}

	bool Object::hit(u32 msg, HitSensor* pSender) {
		if (!has(ON_HIT) && !has(ON_SPIN) && !has(ON_STOMP) && !has(ON_GROUND_POUND) && !has(ON_STAR_BIT))
			return false;
		for (s32 i = 0; i < HIT_MAX; i++)
			if (isHit(i, msg)) {
				if (!has(ON_HIT) && (i > 3 || !has(ON_SPIN + i)))
					return false;
				// A hit that goes on, such as a spin or a kick, comes again every frame: it counts once.
				const bool again = mAge - mHitAt[i] <= 3;
				mHitAt[i] = mAge;
				if (again)
					return false;
				mHits |= 1 << i;
				mHitBy = pSender != NULL ? MR::getSensorHost(pSender) : NULL;
				return true;
			}
		return false;
	}
	bool Object::receiveMsgPlayerAttack(u32 msg, HitSensor* pSender, HitSensor* pReceiver) { return hit(msg, pSender); }
	bool Object::receiveMsgEnemyAttack(u32 msg, HitSensor* pSender, HitSensor* pReceiver) { return hit(msg, pSender); }
	bool Object::receiveOtherMsg(u32 msg, HitSensor* pSender, HitSensor* pReceiver) { return hit(msg, pSender); }

	// ---- self ------------------------------------------------------------------------------------------

	TVec3f unit(const TVec3f& rVec) {
		const f32 length = rVec.length();
		return length > 0.0001f ? rVec * (1.0f / length) : TVec3f(0.0f, 0.0f, 0.0f);
	}

	TVec3f up(const LiveActor* pActor) {
		const TVec3f away = pActor->mGravity * -1.0f;
		return away.length() > 0.0001f ? unit(away) : TVec3f(0.0f, 1.0f, 0.0f);
	}

	TVec3f front(const LiveActor* pActor) {
		MtxPtr mtx = gWorld->find(pActor) == NULL ? pActor->getBaseMtx() : NULL;
		if (mtx != NULL)
			return unit(TVec3f(mtx[0][2], mtx[1][2], mtx[2][2]));
		const f32 x = pActor->mRotation.x * RAD;
		const f32 y = pActor->mRotation.y * RAD;
		const f32 z = pActor->mRotation.z * RAD;
		const f32 sx = (f32)sin(x), cx = (f32)cos(x), sy = (f32)sin(y), cy = (f32)cos(y), sz = (f32)sin(z), cz = (f32)cos(z);
		return TVec3f(cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy);
	}

	f64 age(Vm& m, LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		return p != NULL ? p->mAge / 60.0 : m.seconds();
	}

	f32 reach(LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		if (pActor->mSensorKeeper != NULL)
			return MR::getSensorRadius(MR::getSensor(pActor, 0));
		return p != NULL ? p->mScript.touch : 0.0f;
	}

	void setReach(LiveActor* pActor, f32 radius) {
		if (pActor->mSensorKeeper != NULL)
			MR::setSensorRadius(MR::getSensor(pActor, 0), radius);
	}

	bool touched(Vm& m, LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		return p != NULL && p->mTouched;
	}

	void setSwitchA(LiveActor* pActor, bool on) {
		if (!MR::isValidSwitchA(pActor))
			return;
		if (on)
			MR::onSwitchA(pActor);
		else
			MR::offSwitchA(pActor);
	}

	void setSwitchB(LiveActor* pActor, bool on) {
		if (!MR::isValidSwitchB(pActor))
			return;
		if (on)
			MR::onSwitchB(pActor);
		else
			MR::offSwitchB(pActor);
	}

	void setVisible(LiveActor* pActor, bool on) {
		if (pActor->mModelManager == NULL)
			return;
		if (on)
			MR::showModelIfHidden(pActor);
		else
			MR::hideModelIfShown(pActor);
	}

	bool isSolid(LiveActor* pActor) { return pActor->mCollisionParts != NULL && MR::isValidCollisionParts(pActor); }

	void setSolid(LiveActor* pActor, bool on) {
		if (pActor->mCollisionParts == NULL)
			return;
		if (on)
			MR::validateCollisionParts(pActor);
		else
			MR::invalidateCollisionParts(pActor);
	}

	// ---- Paths

	void setPathAt(LiveActor* pActor, f32 at) {
		if (!hasPath(pActor))
			return;
		MR::setRailCoord(pActor, at);
		pActor->mTranslation = MR::getRailPos(pActor);
	}

	TVec3f pathPoint(LiveActor* pActor, s32 which) {
		TVec3f place(pActor->mTranslation);
		if (hasPath(pActor) && which >= 1 && which <= MR::getRailPointNum(pActor))
			MR::calcRailPointPos(&place, pActor, which - 1);
		return place;
	}

	TVec3f pathPlace(LiveActor* pActor, f32 at) {
		TVec3f place(pActor->mTranslation);
		if (hasPath(pActor))
			MR::calcRailPosAtCoord(&place, pActor, at);
		return place;
	}

	// atEnd: 0 starts again, 1 comes back, 2 stays there
	bool followPath(Vm& m, LiveActor* pActor, f32 speed, s32 atEnd) {
		if (!hasPath(pActor))
			return false;
		const bool there = MR::isRailReachedGoal(pActor);
		if (!there || atEnd != 2)
			MR::moveCoord(pActor, speed);
		pActor->mTranslation = MR::getRailPos(pActor);
		if (!MR::isRailReachedGoal(pActor))
			return false;
		if (atEnd == 1)
			MR::reverseRailDirection(pActor);
		else if (atEnd == 0 && !MR::isLoopRail(pActor))
			MR::moveCoordToStartPos(pActor);
		Object* p = gWorld->find(pActor);
		if (p != NULL && !(there && atEnd == 2))
			p->mPathEnd = true;
		return true;
	}

	s32 travelling(Vm& m, void* pWho, f32 speed, Value* pResult) {
		LiveActor* pActor = (LiveActor*)pWho;
		if (!hasPath(pActor))
			return 0;
		const f32 before = MR::getRailCoord(pActor);
		if (MR::isRailReachedGoal(pActor))
			MR::moveCoordToStartPos(pActor);
		if (!followPath(m, pActor, speed, 2))
			return speed > 0.0f || MR::getRailCoord(pActor) != before ? 1 : 0;
		return 0;
	}

	// ---- The model

	void play(LiveActor* pActor, const char* pName) {
		if (pActor->mModelManager == NULL)
			return;
		MR::startBckIfExist(pActor, pName);
		MR::startBtkIfExist(pActor, pName);
		MR::startBrkIfExist(pActor, pName);
		MR::startBtpIfExist(pActor, pName);
		MR::startBvaIfExist(pActor, pName);
	}

	bool hasAnimation(LiveActor* pActor, const char* pName) { return pActor->mModelManager != NULL && MR::isExistBck(pActor, pName); }
	bool isPlaying(LiveActor* pActor, const char* pName) { return hasAnimation(pActor, pName) && MR::isBckPlaying(pActor, pName); }

	const char* animation(LiveActor* pActor) {
		const char* pName = moves(pActor) ? MR::getPlayingBckName(pActor) : NULL;
		return pName != NULL ? pName : "";
	}

	s32 playing(Vm& m, void* pActor, f32 unused, Value* pResult) { return MR::isBckStopped((LiveActor*)pActor) ? 0 : 1; }

	void playAndWait(Vm& m, LiveActor* pActor, const char* pName) {
		play(pActor, pName);
		if (!hasAnimation(pActor, pName))
			m.sleep(0.0);
		else if (MR::isBckLooped(pActor)) {
			const f32 speed = MR::getBckRate(pActor);
			m.sleep(MR::getBckFrameMax(pActor) / 60.0f / (speed > 0.01f ? speed : 1.0f));
		} else
			m.until(playing, pActor);
	}

	TVec3f joint(LiveActor* pActor, const char* pName) {
		TVec3f place(pActor->mTranslation);
		if (pActor->mModelManager != NULL && MR::isExistJoint(pActor, pName))
			MR::copyJointPos(pActor, pName, &place);
		return place;
	}

	void showPart(LiveActor* pActor, const char* pName, bool on) {
		if (pActor->mModelManager == NULL || !MR::isExistJoint(pActor, pName))
			return;
		if (on)
			MR::showJointAndChildren(pActor, pName);
		else
			MR::hideJointAndChildren(pActor, pName);
	}

	bool pointed(LiveActor* pActor) { return pActor->mPointerTarget != NULL && MR::isStarPointerPointing1P(pActor, NULL, true, false); }

	// ---- Moving

	bool moveTowards(TVec3f& rFrom, const TVec3f& rTo, f32 step) {
		const TVec3f way = rTo - rFrom;
		const f32 length = way.length();
		if (length <= step) {
			rFrom = rTo;
			return true;
		}
		rFrom = rFrom + way * (step / length);
		return false;
	}

	bool faceTo(LiveActor* pActor, const TVec3f& rPlace, f32 degrees) {
		const TVec3f top = up(pActor);
		TVec3f dir = rPlace - pActor->mTranslation;
		dir = dir - top * dir.dot(top);
		if (dir.length() < 0.01f)
			return true;
		dir = unit(dir);
		bool there = true;
		if (degrees < 180.0f) {
			TVec3f from = front(pActor);
			from = unit(from - top * from.dot(top));
			const f32 along = clampOne(from.dot(dir));
			if (from.length() > 0.5f && acos(along) > degrees * RAD) {
				TVec3f side = dir - from * along;
				if (side.length() < 0.001f)
					side = top.cross(from);
				side = unit(side);
				dir = from * (f32)cos(degrees * RAD) + side * (f32)sin(degrees * RAD);
				there = false;
			}
		}
		TPos3f mtx;
		MR::makeMtxUpFront(&mtx, top, dir);
		MR::setRotation(pActor, mtx);
		return there;
	}

	// ---- Sounds, effects, talking

	void sound(LiveActor* pActor, const char* pName) {
		if (pActor->mSoundHolder != NULL)
			MR::startSound(pActor, pName, -1, -1);
		else
			MR::startSystemSE(pName, -1, -1);
	}

	void levelSound(LiveActor* pActor, const char* pName) {
		if (pActor->mSoundHolder != NULL)
			MR::startLevelSound(pActor, pName, -1, -1, -1);
		else
			MR::startSystemLevelSE(pName, -1, -1);
	}

	void effect(LiveActor* pActor, const char* pName, bool on) {
		if (pActor->mEffectKeeper == NULL || !MR::isRegisteredEffect(pActor, pName))
			return;
		if (on)
			MR::emitEffect(pActor, pName);
		else
			MR::deleteEffect(pActor, pName);
	}

	void hurt(HurtFn how, LiveActor* pActor) {
		if (pActor->mSensorKeeper == NULL)
			return;
		// The player only takes a hit from what is right on him: for this moment the sensor is there.
		HitSensor* pSensor = MR::getSensor(pActor, 0);
		const TVec3f place = pSensor->mPosition;
		const TVec3f centre = *MR::getPlayerCenterPos();
		pSensor->mPosition = centre + unit(place - centre) * 10.0f;
		how(MR::getPlayerBodySensor(), pSensor);
		pSensor->mPosition = place;
	}

	namespace {
		s32 saying(Vm& m, void* pWho, f32 unused, Value* pResult) { return MR::tryTalkForceAtEnd((TalkMessageCtrl*)pWho) ? 0 : 1; }
	}

	bool talking(Vm& m, LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		return p != NULL ? p->mTalk != NULL && !MR::isTalkNone(p->mTalk) && !MR::isTalkEntry(p->mTalk) : MR::getTalkingActor() == pActor;
	}

	void talk(Vm& m, LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		if (p != NULL && p->mTalk != NULL)
			m.until(saying, p->mTalk);
		else
			m.sleep(0.0);
	}

	bool canTalk(Vm& m, LiveActor* pActor) {
		const Object* p = gWorld->find(pActor);
		return p != NULL && p->mTalk != NULL && MR::tryTalkNearPlayerAtEnd(p->mTalk);
	}

	// ---- Coming and going

	void bring(Vm& m, LiveActor* pActor) {
		if (MR::isDead(pActor))
			pActor->appear();
	}

	void remove(Vm& m, LiveActor* pActor) {
		if (MR::isDead(pActor))
			return;
		if (MR::isValidSwitchDead(pActor))
			MR::onSwitchDead(pActor);
		pActor->kill();
	}

	// ---- The player and the game -----------------------------------------------------------------------

	TVec3f playerFront() {
		TVec3f dir;
		MR::getPlayerFrontVec(&dir);
		return dir;
	}

	void setPlayerVelocity(const TVec3f& rVelocity) {
		if (!MR::isOnGroundPlayer() || rVelocity.dot(*MR::getPlayerGravity()) < -1.0f)
			MR::forceJumpPlayer(rVelocity);
		else
			MR::pushPlayer(rVelocity);
	}

	void setPlayerVisible(bool on) {
		if (on)
			MR::showPlayer();
		else
			MR::hidePlayer();
	}

	void setPlayerControl(bool on) {
		if (on)
			MR::onPlayerControl(true);
		else
			MR::offPlayerControl();
	}

	void goTo(const char* pGalaxy, s32 star, s32 start, s32 zone, bool there) {
		char path[128];
		snprintf(path, sizeof(path), "/StageData/%s/%sScenario.arc", pGalaxy, pGalaxy);
		if (MR::isFileExist(path, false)) {
			// A hidden or green star has no place of its own: the game opens the star in which it is looked for.
			s32 scene = MR::makeGalaxyStatusAccessor(pGalaxy).isNotNormalStar(star) ? MR::getPlacedHiddenStarScenarioNo(pGalaxy, star) : star;
			if (there) // the mark of the first time in a level, when Mario flies in
				GameSequenceFunction::getPlayResultInStageHolder()->_74 = 0;
			GameSequenceFunction::requestChangeStage(pGalaxy, scene, star, JMapIdInfo(start, zone));
		}
		else
			OSReport("[Lua] There is no galaxy named \"%s\"\n", pGalaxy);
	}

	// Each file is put in place of the running progress in turn, as the screen where one is chosen does.
	s32 loadProgress(s32 file) {
		void* pNow = getCurrentUserFile__22SaveDataHandleSequenceFv(getSaveDataHandleSequence__20GameSequenceFunctionFv());
		s32 best = 0, most = -1;
		for (s32 i = 1; i <= 3; i++) {
			if (file && file != i)
				continue;
			restoreUserFile__20GameSequenceFunctionFP8UserFilei(pNow, i);
			s32 stars = isCreated__8UserFileCFv(pNow) ? getPowerStarNum__8UserFileCFv(pNow) : -1;
			if (stars > most) {
				most = stars;
				best = i;
			}
		}
		if (best)
			restoreUserFile__20GameSequenceFunctionFP8UserFilei(pNow, best);
		else
			resetAllData__8UserFileFv(pNow);
		forceMarioPlayer__16GameDataFunctionFv();
		return best;
	}

	void knowItems() {
		onGameEventFlagBeeMarioAtFirst__2MRFv();
		onGameEventFlagTeresaMarioAtFirst__2MRFv();
		onGameEventFlagHopperMarioAtFirst__2MRFv();
		onGameEventFlagFireMarioAtFirst__2MRFv();
		onGameEventFlagIceMarioAtFirst__2MRFv();
		onGameEventFlagInvincibleMarioAtFirst__2MRFv();
		onGameEventFlagRockMarioAtFirst__2MRFv();
		onGameEventFlagCloudMarioAtFirst__2MRFv();
		onGameEventFlagDrillAtFirst__2MRFv();
		onGameEventFlagLifeUpAtFirst__2MRFv();
		onGameEventFlagOneUpAtFirst__2MRFv();
		onGameEventFlagTamakoroTutorialAtFirst__2MRFv();
		onGameEventFlagGliBirdTutorialAtFirst__2MRFv();
		onGameEventFlagYoshiAtFirst__2MRFv();
		onGameEventFlagCometMedalAtFirst__2MRFv();
		onGameEventFlagSupportTicoAtFirst__2MRFv();
	}

	void showTips(const char* pGalaxy, s32 star, s32 start, s32 zone, bool spirit) {
		PlayResultInStageHolder* pResult = GameSequenceFunction::getPlayResultInStageHolder();
		if (spirit)
			setPadModeSuperDreamer__23PlayResultInStageHolderFv(pResult);
		else
			setPadModeDreamer__23PlayResultInStageHolderFv(pResult);
		goTo(pGalaxy, star, start, zone, true);
	}

	namespace {
		// A switch below 1000 belongs to the zone of the object that asks: a script of the whole game is in none.
		void useSwitch(Vm& m, s32 which, s32 how, bool* pOn) {
			struct Info {
				JMapIdInfo* id;
				bool global;
			};
			const Object* p = gWorld->find(m.host());
			if (which < 0 || which >= 1128 || (which >= 128 && which < 1000) || (which < 1000 && p == NULL))
				return;
			JMapIdInfo id(which, p == NULL ? 0 : p->mZone);
			Info info;
			info.id = &id;
			info.global = which >= 1000;
			const SwitchIdInfo& rInfo = *(const SwitchIdInfo*)&info;
			if (how == 0)
				*pOn = StageSwitchFunction::isOnSwitchBySwitchIdInfo(rInfo);
			else if (how == 1)
				StageSwitchFunction::onSwitchBySwitchIdInfo(rInfo);
			else
				StageSwitchFunction::offSwitchBySwitchIdInfo(rInfo);
		}
	}

	bool switchOn(Vm& m, s32 which) {
		bool on = false;
		useSwitch(m, which, 0, &on);
		return on;
	}
	void setSwitch(Vm& m, s32 which, bool on) { useSwitch(m, which, on ? 1 : 2, NULL); }

	// ---- The other objects -----------------------------------------------------------------------------

	LiveActor* find(const char* pName) {
		for (Object* p = gWorld->mObjects; p != NULL; p = p->mNext)
			if (strcmp(p->mName, pName) == 0)
				return p;
		const char* pOther = MR::getJapaneseObjectNameOrNull(pName);
		const AllLiveActorGroup* pAll = MR::getAllLiveActorGroup();
		for (s32 i = 0; i < pAll->mNumObjs; i++)
			if (isNamed((LiveActor*)pAll->mObjs[i], pName, pOther))
				return (LiveActor*)pAll->mObjs[i];
		return NULL;
	}

	s32 count(const char* pName) {
		const char* pOther = MR::getJapaneseObjectNameOrNull(pName);
		const AllLiveActorGroup* pAll = MR::getAllLiveActorGroup();
		s32 n = 0;
		for (s32 i = 0; i < pAll->mNumObjs; i++)
			if (isNamed((LiveActor*)pAll->mObjs[i], pName, pOther) && !MR::isDead((LiveActor*)pAll->mObjs[i]))
				n++;
		return n;
	}

	s32 objects_all(Vm& m, Value* a, s32 n) {
		Table* t = m.newTable();
		s32 at = 0;
		if (a[0].tag == NIL) {
			for (Object* p = gWorld->mObjects; p != NULL; p = p->mNext)
				m.set(t, number(++at), object((LiveActor*)p));
		} else {
			const char* pOther = MR::getJapaneseObjectNameOrNull(a[0].s->text);
			const AllLiveActorGroup* pAll = MR::getAllLiveActorGroup();
			for (s32 i = 0; i < pAll->mNumObjs; i++)
				if (isNamed((LiveActor*)pAll->mObjs[i], a[0].s->text, pOther))
					m.set(t, number(++at), object((LiveActor*)pAll->mObjs[i]));
		}
		a[0] = table(t);
		return 1;
	}

	s32 objects_near(Vm& m, Value* a, s32 n) {
		const TVec3f where = place(a[0]);
		const f32 around = (f32)a[1].n;
		const void* pSelf = a[0].tag == OBJ ? a[0].p : NULL;
		const char* pName = a[2].tag == NIL ? NULL : a[2].s->text;
		const char* pOther = pName != NULL ? MR::getJapaneseObjectNameOrNull(pName) : NULL;
		const AllLiveActorGroup* pAll = MR::getAllLiveActorGroup();
		Table* t = m.newTable();
		s32 at = 0;
		for (s32 i = 0; i < pAll->mNumObjs; i++) {
			LiveActor* p = (LiveActor*)pAll->mObjs[i];
			if (p == pSelf || MR::isDead(p) || (pName != NULL && !isNamed(p, pName, pOther)))
				continue;
			const f32 far = p->mTranslation.distance(where);
			if (far > around)
				continue;
			// Each one goes before those that are farther.
			s32 to = ++at;
			for (; to > 1; to--) {
				const Value other = m.get(t, number(to - 1));
				if (other.tag != OBJ || actor(other)->mTranslation.distance(where) <= far)
					break;
				m.set(t, number(to), other);
			}
			m.set(t, number(to), object(p));
		}
		a[0] = table(t);
		return 1;
	}

	// Gets objects ready while the level loads. They wait out of the level until make() takes them.
	void prepare(Vm& m, const char* pName, s32 count) {
		World& w = *gWorld;
		if (MR::isInitializeStateEnd()) {
			OSReport("[Lua] objects.prepare(\"%s\") works at the top of a script only\n", pName);
			return;
		}
		for (s32 i = 0; i < w.mMakingCount; i++)
			if (strcmp(w.mMaking[i], pName) == 0)
				return;
		if (w.mMakingCount == 4)
			return;
		const char* pOther = MR::getJapaneseObjectNameOrNull(pName);
		CreateActorFunc* pCreator = NameObjFactory::getCreator(pName);
		if (pCreator == NULL) {
			OSReport("[Lua] There is no object called \"%s\"\n", pName);
			return;
		}
		w.mMaking[w.mMakingCount++] = pName;
		const AllLiveActorGroup* pAll = MR::getAllLiveActorGroup();
		for (s32 i = 0; i < count && i < 100; i++) {
			const s32 before = pAll->mNumObjs;
			NameObj* p;
			{
				Away away(m); // its model is made by the main thread, which must not wait for this one
				p = pCreator(pOther != NULL ? pOther : pName);
				if (p != NULL)
					p->initWithoutIter();
			}
			if (p == NULL)
				break;
			// Only what stands in the level can be moved and called: areas and the like cannot.
			for (s32 k = before; k < pAll->mNumObjs; k++) {
				if (pAll->mObjs[k] != p)
					continue;
				LiveActor* pActor = (LiveActor*)p;
				pActor->makeActorDead();
				World::Ready* pReady = (World::Ready*)m.take(sizeof(World::Ready));
				if (pReady == NULL)
					break;
				pReady->name = pName;
				pReady->actor = pActor;
				pReady->next = w.mReady;
				w.mReady = pReady;
				break;
			}
		}
		w.mMakingCount--;
	}

	LiveActor* make(Vm& m, const Value* a, s32 n) {
		for (World::Ready* p = gWorld->mReady; p != NULL; p = p->next) {
			if (strcmp(p->name, a[0].s->text) != 0 || !MR::isDead(p->actor))
				continue;
			LiveActor* pActor = p->actor;
			pActor->mTranslation = toVec(a[1]);
			if (a[2].tag == VEC)
				pActor->mRotation = toVec(a[2]);
			pActor->mVelocity = TVec3f(0.0f, 0.0f, 0.0f);
			pActor->appear();
			return pActor;
		}
		return NULL;
	}

	namespace {
		void post(Vm& m, Object* p, const Value& rName, const Value& rValue) {
			if (!p->has(ON_MESSAGE) || p->mHost.env == NULL || MR::isDead(p))
				return;
			if (p->mHost.mail.tag != TAB) {
				p->mHost.mail = table(m.newTable());
				p->mMails = 0;
			}
			const s32 at = p->mMails++ * 3;
			m.set(p->mHost.mail.t, number(at + 1), rName);
			m.set(p->mHost.mail.t, number(at + 2), rValue);
			m.set(p->mHost.mail.t, number(at + 3), object(host(m)));
		}
	}

	void send(Vm& m, LiveActor* pActor, const Value& rName, const Value& rValue) {
		Object* p = gWorld->find(pActor);
		if (p != NULL)
			post(m, p, rName, rValue);
	}

	void tell(Vm& m, const Value& rName, const Value& rValue) {
		for (Object* p = gWorld->mObjects; p != NULL; p = p->mNext)
			post(m, p, rName, rValue);
	}

	// ---- The level -------------------------------------------------------------------------------------

	TVec3f gravityAt(Vm& m, const TVec3f& rPlace) {
		TVec3f down(0.0f, 0.0f, 0.0f);
		MR::calcGravityVector(host(m), rPlace, &down, NULL, 0);
		return unit(down);
	}

	s32 world_ground(Vm& m, Value* a, s32 n) {
		const TVec3f from = toVec(a[0]);
		TVec3f down = gravityAt(m, from);
		if (down.length() < 0.5f)
			down = TVec3f(0.0f, -1.0f, 0.0f);
		TVec3f hit;
		a[0] = MR::getFirstPolyOnLineToMap(&hit, NULL, from, down * (f32)a[1].n) ? fromVec(hit) : nil();
		return 1;
	}

	s32 world_ray(Vm& m, Value* a, s32 n) {
		const TVec3f from = toVec(a[0]);
		TVec3f hit;
		a[0] = MR::getFirstPolyOnLineToMap(&hit, NULL, from, toVec(a[1]) - from) ? fromVec(hit) : nil();
		return 1;
	}

	TVec3f motion() {
		TVec3f way(0.0f, 0.0f, 0.0f);
		MR::getCorePadAcceleration(&way, 0);
		return way;
	}

	// ---- The camera ------------------------------------------------------------------------------------

	void look(Vm& m, const TVec3f& rFrom, const TVec3f& rAt, f64 seconds) {
		World& w = *gWorld;
		if (!w.mCameraReady)
			return;
		w.mCameraFrom[0] = rFrom;
		w.mCameraAt[0] = rAt;
		w.mCameraMoving = false;
		MR::setProgrammableCameraParam(CAMERA, rAt, rFrom, *MR::getPlayerGravity() * -1.0f, true);
		if (!w.mCameraOn)
			MR::startGlobalEventCameraNoTarget(CAMERA, frames(seconds));
		w.mCameraOn = true;
	}

	namespace {
		s32 cameraMoving(Vm& m, void* pWho, f32 unused, Value* pResult) { return gWorld->mCameraMoving ? 1 : 0; }
	}

	void moveCamera(Vm& m, const TVec3f& rFrom, const TVec3f& rAt, f64 seconds, bool smooth) {
		World& w = *gWorld;
		if (!w.mCameraOn) {
			look(m, rFrom, rAt, seconds);
			m.sleep(seconds);
			return;
		}
		w.mCameraFrom[1] = w.mCameraFrom[0];
		w.mCameraAt[1] = w.mCameraAt[0];
		w.mCameraFrom[2] = rFrom;
		w.mCameraAt[2] = rAt;
		w.mCameraTimer = 0;
		w.mCameraLength = frames(seconds) > 0 ? frames(seconds) : 1;
		w.mCameraSmooth = smooth;
		w.mCameraMoving = true;
		m.until(cameraMoving, &w);
	}

	void zoom(Vm& m, f32 angle) {
		if (gWorld->mCameraReady)
			MR::setProgrammableCameraParamFovy(CAMERA, angle);
	}

	void endLook(Vm& m, f64 seconds) {
		World& w = *gWorld;
		if (!w.mCameraOn)
			return;
		w.mCameraOn = w.mCameraMoving = false;
		MR::endGlobalEventCamera(CAMERA, frames(seconds), true);
	}

	void ownCamera(Vm& m, f64 seconds, bool on) {
		const Object* p = gWorld->find(m.host());
		if (p == NULL || p->mCamera == NULL || !MR::isExistActorCamera(p->mCamera))
			return;
		if (on)
			MR::startActorCameraTargetSelf(p, p->mCamera, frames(seconds));
		else
			MR::endActorCamera(p, p->mCamera, true, frames(seconds));
	}

	void endCutscene(Vm& m) {
		if (MR::isDemoActive(CUTSCENE))
			MR::endDemo(host(m), CUTSCENE);
	}

	void counters(bool on) {
		if (on)
			MR::activateDefaultGameLayout();
		else
			MR::deactivateDefaultGameLayout();
	}
}
