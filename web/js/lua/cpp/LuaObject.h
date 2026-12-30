#pragma once

#include "LuaCpp.h"
#include "Game/System/AllData/GameSequenceFunction.h"
#include "Game/System/PlayResultInStageHolder.h"
#include "JSystem/JKernel/JKRDisposer.h"

class ActorCameraInfo;
class TalkMessageCtrl;

namespace MR {
	// In the game, but not in Syati's headers with this exact type.
	void setRotation(LiveActor* pActor, const TPos3f& rMtx);
	const char* getJapaneseObjectNameOrNull(const char* pName);
	void startGlobalEventCameraNoTarget(const char* pName, s32 frames);
	void setProgrammableCameraParamFovy(const char* pName, f32 fovy);
	void startSystemME(const char* pName);
}

// An object of the level that runs a script, and everything the scripts can ask the game.
namespace lua {
	// In the order the editor writes them.
	enum Event { ON_START, ON_UPDATE, ON_SWITCH_ON, ON_SWITCH_OFF, ON_SWITCH_B_ON, ON_SWITCH_B_OFF, ON_TOUCH, ON_LEAVE, ON_SPIN, ON_STOMP, ON_GROUND_POUND, ON_STAR_BIT, ON_HIT, ON_OBJECT_TOUCH, ON_OBJECT_LEAVE, ON_LAND, ON_WALL, ON_PATH_END, ON_MESSAGE, ON_APPEAR, ON_REMOVE, ON_SLEEP, ON_WAKE, EVENT_MAX };
	enum Uses { USES_GRAVITY = 1, USES_SENSOR = 2, USES_TOUCH = 4, USES_SWITCHA = 8, USES_SWITCHB = 0x10, USES_MODEL = 0x20, USES_SOLID = 0x40, USES_PATH = 0x80, USES_SOUND = 0x100, USES_EFFECT = 0x200, USES_REMOVE = 0x400, USES_STAR = 0x800, USES_COINS = 0x1000, USES_STARBITS = 0x2000, USES_TALK = 0x4000, USES_POINTER = 0x8000, USES_CAMERA = 0x10000, USES_OWN_CAMERA = 0x20000, USES_SWITCHES = 0x40000 };

	struct Arg {
		const char* name;
		bool yes;
		f64 usual;
	};
	struct Script {
		const char* name;
		const Program* program;
		const char* model;
		const char* animation;
		const char* effects;
		const char* talk;
		bool solid;
		bool falls;
		bool bumps;
		bool appears;
		f32 touch;
		f32 touchHeight;
		f32 size;
		f32 shadow;
		f32 distance;
		const Arg* args;
		s32 argCount;
		s16 events[EVENT_MAX];
		u32 uses;
	};

	class Object : public LiveActor {
	public:
		Object(const char* pName, const Script& rScript);

		virtual void init(const JMapInfoIter& rIter);
		virtual void appear();
		virtual void kill();
		virtual void control();
		virtual void startClipped();
		virtual void endClipped();
		virtual void attackSensor(HitSensor* pSender, HitSensor* pReceiver);
		virtual bool receiveMsgPlayerAttack(u32 msg, HitSensor* pSender, HitSensor* pReceiver);
		virtual bool receiveMsgEnemyAttack(u32 msg, HitSensor* pSender, HitSensor* pReceiver);
		virtual bool receiveOtherMsg(u32 msg, HitSensor* pSender, HitSensor* pReceiver);

		bool has(s32 event) const { return mScript.events[event] >= 0; }
		void fire(s32 event, const Value* pValues = NULL, s32 count = 0);
		void fireOnce(s32 event, const Value* pValues = NULL, s32 count = 0);
		void turn(bool on, bool* pBefore, s32 onEvent, s32 offEvent);
		bool hit(u32 msg, HitSensor* pSender);
		void meet(LiveActor* pActor);
		void events();

		const Script& mScript;
		Host mHost;
		Object* mNext;
		ActorCameraInfo* mCamera;
		TalkMessageCtrl* mTalk;
		Mtx mTalkPlace;
		static const s32 HIT_MAX = 11;
		LiveActor* mHitBy;
		LiveActor* mMet[8];
		LiveActor* mMeeting[8];
		s32 mMetCount;
		s32 mMeetingCount;
		s32 mAge;
		s32 mSeen;
		s32 mZone;
		s32 mMails;
		u32 mHits;
		s32 mHitAt[HIT_MAX]; // when each kind of hit came last
		bool mStarted;
		bool mReturned;
		bool mTouched;
		bool mTouching;
		bool mSwitchA;
		bool mSwitchB;
		bool mGround;
		bool mWall;
		bool mPathEnd;
	};

	// ---- Kamek: the code of the game, while it runs. The table is in LuaPlaces.cpp, which has a Symbol of its own.
	struct Symbol {
		const char* name;
		u32 address;
	};
	extern const Symbol cSymbols[];
	// What the game jumps to when it calls a function of a script. For a branch, also the first instruction of
	// the function it is in the place of and a jump to the second one.
	struct Lead {
		u32 code[3];
		u32 way[2];
	};
	extern Lead cLeads[];
	extern const s32 cLeadCount;

	// A script of the mod itself, in no object: it is there from when the game starts.
	enum ModEvent { MOD_START, MOD_UPDATE, MOD_LEVEL_START, MOD_LEVEL_END, MOD_EVENT_MAX };
	struct Mod {
		const char* name;
		const Program* program;
		s16 events[MOD_EVENT_MAX];
	};
	extern const Mod* const cMods[];
	extern const s32 cModCount;
	extern const u32 cModRoom;
	void startGame(void* pGame);
	void readyGame(void* pGame);
	void updateGame(void* pGame);
	void closeCameras(void* pDirector);
	void startLevel(void* pScene);
	void levelOver(Vm& m);
	NameObj* build(const char* pObject, const char* pName);
	void dropStar(LiveActor* pActor);
	Vm* modMachine(); // NULL when there is no script of the mod
	void bringBack(Vm& m);

	// One thread at a time in the machines: the game loads its levels in another one.
	class Turn {
	public:
		explicit Turn(bool wait = true);
		~Turn();
		bool mTaken; // without waiting it can be somebody else's
	};

	// While it is there, other threads can use the machines: for calls into the game that take long or
	// wait for another thread. What this one was doing is kept, and goes on afterwards.
	class Away {
	public:
		explicit Away(Vm& m);
		~Away();

	private:
		Vm& mVm;
		Task* mTask;
		Block* mBlocks;
		void* mEntry;
		void* mRegs;
		s32 mLeft;
		s32 mNested;
		s32 mLocks;
	};

	// The game takes it apart together with the heap of the level.
	class Guard : public JKRDisposer {
	public:
		virtual ~Guard();
	};

	// One in each level: the machine, and what belongs to no object.
	class World : public NameObj {
	public:
		World();
		static World* get();
		void tick(Object* pObject);
		void needCamera();
		void film();
		Object* find(const void* pActor);

		struct Ready {
			const char* name;
			LiveActor* actor;
			Ready* next;
		};

		Vm mVm;
		Object* mObjects;
		Ready* mReady;
		const char* mMaking[4];
		s32 mMakingCount;
		s32 mFrame;
		TVec3f mCameraFrom[3]; // now, at the start of a move, at its end
		TVec3f mCameraAt[3];
		s32 mCameraTimer;
		s32 mCameraLength;
		bool mCameraSmooth;
		bool mCameraReady;
		bool mCameraOn;
		bool mCameraMoving;
		Guard mGuard;
	};
	extern World* gWorld;

	// ---- From values to what the game takes, and back
	inline TVec3f toVec(const Value& v) { return TVec3f(v.xy[0], v.xy[1], v.z); }
	inline Value fromVec(const TVec3f& v) { return vec(v.x, v.y, v.z); }
	inline Value fromVec(const TVec3f* p) { return p != NULL ? vec(p->x, p->y, p->z) : nil(); }
	inline LiveActor* actor(const Value& v) { return (LiveActor*)v.p; }
	inline LiveActor* host(Vm& m) { return (LiveActor*)m.host(); }
	inline TVec3f place(const Value& v) { return v.tag == VEC ? toVec(v) : v.tag == OBJ ? actor(v)->mTranslation : TVec3f(0.0f, 0.0f, 0.0f); }
	inline HitSensor* sensor(const Value& v) { return !isActor(v) ? (HitSensor*)v.p : actor(v)->mSensorKeeper != NULL ? MR::getSensor(actor(v), 0) : NULL; }
	inline LayoutActor* screen(const Value& v) { return (LayoutActor*)v.p; }

	// A place a function of the game may do without.
	class Maybe {
	public:
		Maybe(const Value& v) : mThere(v.tag == VEC), mPlace(toVec(v)) {}
		operator const TVec3f*() const { return mThere ? &mPlace : NULL; }
		operator TVec3f*() { return mThere ? &mPlace : NULL; }
	private:
		bool mThere;
		TVec3f mPlace;
	};

	// Something a function of the game gives back through one of its values.
	template<typename T>
	class Out {
	public:
		Out() {}
		Out(const T& rValue) : v(rValue) {}
		operator T*() { return &v; }
		operator T&() { return v; }
		T v;
	};
	template<>
	inline Out<TVec3f>::Out() : v(0.0f, 0.0f, 0.0f) {}
	template<>
	inline Out<f32>::Out() : v(0.0f) {}
	template<>
	inline Out<s32>::Out() : v(0) {}
	template<>
	inline Out<bool>::Out() : v(false) {}

	// ---- What the functions of the scripts call
	inline f64 huge() {
		union { u32 w[2]; f64 n; } u;
		u.w[0] = 0x7FF00000;
		u.w[1] = 0;
		return u.n;
	}
	f64 now();

	TVec3f unit(const TVec3f& rVec);
	TVec3f up(const LiveActor* pActor);
	TVec3f front(const LiveActor* pActor);
	f64 age(Vm& m, LiveActor* pActor);
	f32 reach(LiveActor* pActor);
	void setReach(LiveActor* pActor, f32 radius);
	bool touched(Vm& m, LiveActor* pActor);
	inline bool onGround(const LiveActor* pActor) { return pActor->mBinder != NULL && MR::isOnGround(pActor); }
	inline bool onWall(const LiveActor* pActor) { return pActor->mBinder != NULL && MR::isBindedWall(pActor); }
	void setSwitchA(LiveActor* pActor, bool on);
	void setSwitchB(LiveActor* pActor, bool on);
	void setVisible(LiveActor* pActor, bool on);
	bool isSolid(LiveActor* pActor);
	void setSolid(LiveActor* pActor, bool on);

	inline bool hasPath(const LiveActor* pActor) { return pActor->mRailRider != NULL; }
	inline f32 pathLength(LiveActor* pActor) { return hasPath(pActor) ? MR::getRailTotalLength(pActor) : 0.0f; }
	inline f32 pathAt(LiveActor* pActor) { return hasPath(pActor) ? MR::getRailCoord(pActor) : 0.0f; }
	inline s32 pathPoints(LiveActor* pActor) { return hasPath(pActor) ? MR::getRailPointNum(pActor) : 0; }
	void setPathAt(LiveActor* pActor, f32 at);
	TVec3f pathPoint(LiveActor* pActor, s32 which);
	TVec3f pathPlace(LiveActor* pActor, f32 at);
	bool followPath(Vm& m, LiveActor* pActor, f32 speed, s32 atEnd);
	s32 travelling(Vm& m, void* pActor, f32 speed, Value* pResult);

	inline bool moves(const LiveActor* pActor) { return pActor->mModelManager != NULL && MR::isExistBck(pActor, (const char*)NULL); }
	void play(LiveActor* pActor, const char* pName);
	void playAndWait(Vm& m, LiveActor* pActor, const char* pName);
	s32 playing(Vm& m, void* pActor, f32 unused, Value* pResult);
	bool isPlaying(LiveActor* pActor, const char* pName);
	bool hasAnimation(LiveActor* pActor, const char* pName);
	const char* animation(LiveActor* pActor);
	inline f32 frame(LiveActor* pActor) { return moves(pActor) ? MR::getBckFrame(pActor) : 0.0f; }
	inline void setFrame(LiveActor* pActor, f32 at) { if (moves(pActor)) MR::setBckFrame(pActor, at); }
	inline f32 rate(LiveActor* pActor) { return moves(pActor) ? MR::getBckRate(pActor) : 0.0f; }
	inline void setRate(LiveActor* pActor, f32 speed) { if (moves(pActor)) MR::setBckRate(pActor, speed); }
	TVec3f joint(LiveActor* pActor, const char* pName);
	void showPart(LiveActor* pActor, const char* pName, bool on);

	bool pointed(LiveActor* pActor);
	bool moveTowards(TVec3f& rFrom, const TVec3f& rTo, f32 step);
	bool faceTo(LiveActor* pActor, const TVec3f& rPlace, f32 degrees);
	inline void glide(Vm& m, TVec3f* pWhat, const TVec3f& rTo, f64 seconds, bool smooth) { m.glide(pWhat, &rTo.x, seconds, smooth); }
	void sound(LiveActor* pActor, const char* pName);
	void levelSound(LiveActor* pActor, const char* pName);
	void effect(LiveActor* pActor, const char* pName, bool on);
	typedef bool (*HurtFn)(HitSensor* pReceiver, HitSensor* pSender);
	void hurt(HurtFn how, LiveActor* pActor);
	bool talking(Vm& m, LiveActor* pActor);
	void talk(Vm& m, LiveActor* pActor);
	bool canTalk(Vm& m, LiveActor* pActor);
	void bring(Vm& m, LiveActor* pActor);
	void remove(Vm& m, LiveActor* pActor);

	void setPlayerVelocity(const TVec3f& rVelocity);
	TVec3f playerFront();
	void setPlayerVisible(bool on);
	void setPlayerControl(bool on);
	void goTo(const char* pGalaxy, s32 star, s32 start, s32 zone, bool there);
	s32 loadProgress(s32 file);
	void knowItems();
	void showTips(const char* pGalaxy, s32 star, s32 start, s32 zone, bool spirit);
	bool switchOn(Vm& m, s32 which);
	void setSwitch(Vm& m, s32 which, bool on);

	LiveActor* find(const char* pName);
	s32 count(const char* pName);
	void prepare(Vm& m, const char* pName, s32 count);
	LiveActor* make(Vm& m, const Value* a, s32 n);
	void send(Vm& m, LiveActor* pActor, const Value& rName, const Value& rValue);
	void tell(Vm& m, const Value& rName, const Value& rValue);

	TVec3f gravityAt(Vm& m, const TVec3f& rPlace);
	TVec3f motion();
	void look(Vm& m, const TVec3f& rFrom, const TVec3f& rAt, f64 seconds);
	void moveCamera(Vm& m, const TVec3f& rFrom, const TVec3f& rAt, f64 seconds, bool smooth);
	void zoom(Vm& m, f32 angle);
	void endLook(Vm& m, f64 seconds);
	void ownCamera(Vm& m, f64 seconds, bool on);
	void endCutscene(Vm& m);
	void counters(bool on);
}
