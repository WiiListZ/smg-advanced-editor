// Scripts to start from. Each one works as it is; the models are Galaxy 2's. kind: "mod" for one that is
// there in the whole game, "module" for one the others use; without it, an object of the levels.
export const SAMPLES = [
  { id: 'empty', title: 'Empty', text: 'Only the model and the two events every script needs.', model: 'KoopaJrLv2Lift', code: `object {
  model = "KoopaJrLv2Lift",
  solid = true,
}

function onStart()
end

function onUpdate()
end
` },
  { id: 'lift', title: 'Lift that goes up and down', text: 'Moves, waits and starts again. Height and time are set on each placed object.', model: 'KoopaJrLv2Lift', code: `-- Goes up and down for ever, or while switch A is on.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  args = { height = 600, seconds = 2, needsSwitch = false },
}

local low = self.position

function onStart()
  while true do
    if not args.needsSwitch or self.switchA then
      self:moveTo(low + self.up * args.height, args.seconds)
      wait(1)
      self:moveTo(low, args.seconds)
    end
    wait(1)
  end
end
` },
  { id: 'path', title: 'Platform on a path', text: 'Follows the path connected to it and turns around at the end.', model: 'RailMoveNormalLift', code: `-- Follows its path, back and forth. Connect a path to the object in the galaxy.
object {
  model = "RailMoveNormalLift",
  solid = true,
  args = { speed = 10 },
}

function onUpdate()
  if self:followPath(args.speed, "back") then
    self:sound("SE_OJ_ONOFF_SWITCH_ON")
  end
end
` },
  { id: 'spinner', title: 'Platform that turns', text: 'Turns all the time, faster while the player stands on it.', model: 'YoshiHomeLift', code: `-- Turns all the time, faster while the player touches it.
object {
  model = "YoshiHomeLift",
  solid = true,
  touch = 450,
  args = { speed = 1, faster = 3 },
}

function onUpdate()
  local step = args.speed
  if self.touched then step = args.faster end
  self.rotation.y = (self.rotation.y + step) % 360
end
` },
  { id: 'trampoline', title: 'Trampoline', text: 'Throws up who jumps on it, higher with a ground pound.', model: 'DrumTrampoline', code: `-- Throws the player up. A ground pound throws higher.
object {
  model = "DrumTrampoline",
  solid = true,
  touch = 650,
  touchHeight = 350,
  args = { power = 40 },
}

local function bounce(power)
  player.jump(power)
  self:play("Bound")
  remote.rumble("normal")
end

function onStomp()
  bounce(args.power)
end

function onGroundPound()
  bounce(args.power * 1.6)
end
` },
  { id: 'chaser', title: 'Enemy that chases', text: 'Runs after the player when close, and loses to a spin or a jump.', model: 'Kuribo', code: `-- Waits, runs after the player when they are close, and is beaten by a spin or a jump.
object {
  model = "Kuribo",
  touch = 90,
  touchHeight = 60,
  falls = true,
  shadow = 60,
  args = { speed = 6, sees = 1200 },
}

local beaten = false

function onUpdate()
  if beaten then return end
  if self:isNearPlayer(args.sees) then
    self:facePlayer()
    self.position = self.position + self.front * args.speed
    if not self:isPlaying("Run") then self:play("Run") end
  elseif not self:isPlaying("Wait") then
    self:play("Wait")
  end
end

function onTouch()
  if not beaten then self:hurtPlayer("normal") end
end

local function lose()
  if beaten then return end
  beaten = true
  self:playAndWait("Hit")
  self:dropStarBits(3)
  self:remove()
end

function onSpin()
  lose()
end

function onStomp()
  player.jump(20)
  lose()
end
` },
  { id: 'door', title: 'Door opened by a switch', text: 'Slides away when switch A goes on and comes back when it goes off.', model: 'WaterFortressDoor', code: `-- Opens when switch A goes on, closes when it goes off.
object {
  model = "WaterFortressDoor",
  solid = true,
  args = { height = 1000 },
}

local closed = self.position

function onSwitchOn()
  camera.shake("weak")
  self:moveTo(closed + self.up * args.height, 1.5)
end

function onSwitchOff()
  self:moveTo(closed, 0.6)
  camera.shake("normal")
end
` },
  { id: 'button', title: 'Button to ground-pound', text: 'Turns switch A on for some seconds.', model: 'HipDropSwitch', code: `-- A ground pound turns switch A on for some seconds.
object {
  model = "HipDropSwitch",
  solid = true,
  touch = 200,
  touchHeight = 100,
  args = { seconds = 8 },
}

local pressed = false

function onGroundPound()
  if pressed then return end
  pressed = true
  self:play("On")
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
  self.switchA = true
  wait(args.seconds)
  self.switchA = false
  self:play("Wait")
  pressed = false
end
` },
  { id: 'gift', title: 'Character with a gift', text: 'Looks at the player, and gives coins once when spun at.', model: 'Kinopio', code: `-- Looks at the player and gives coins the first time they spin next to it.
object {
  model = "Kinopio",
  touch = 120,
  touchHeight = 80,
  shadow = 60,
  args = { coins = 10 },
}

local given = false

function onUpdate()
  if self:isNearPlayer(1000) then self:facePlayer() end
end

function onSpin()
  if given then return end
  given = true
  self:play("Joy")
  self:dropCoins(args.coins)
  wait(2)
  self:play("Wait")
end
` },
  { id: 'taking-turns', title: 'Platforms that take turns', text: 'Touch one and it goes away, while the others with this script come back.', model: 'KoopaJrLv2Lift', code: `-- Touching one makes it go away; the others hear about it and come back.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  touch = 300,
  args = { seconds = 1 },
}

local gone = false

function onTouch()
  if gone then return end
  gone = true
  objects.tell("someone left")
  wait(args.seconds)
  self:scaleTo(vec(0.01, 0.01, 0.01), 0.4)
  self.solid = false
  self.visible = false
end

function onMessage(name, value, from)
  if name == "someone left" and from ~= self and gone then
    gone = false
    self.visible = true
    self.solid = true
    self:scaleTo(vec(1, 1, 1), 0.4)
  end
end
` },
  { id: 'nest', title: 'Nest of enemies', text: 'Lets a Goomba out from time to time, up to a number of them.', model: 'PunchBox', code: `-- Lets out a Goomba every few seconds while the player is near, never more than "most" at once.
object {
  model = "PunchBox",
  solid = true,
  args = { most = 3, seconds = 4, sees = 3000 },
}

-- The game loads things only while the level starts: what is made later is prepared here.
objects.prepare("Kuribo", args.most)

function onUpdate()
  if not every(args.seconds) or not self:isNearPlayer(args.sees) then return end
  if objects.count("Kuribo") < args.most then
    local angle = math.rad(math.random(0, 359))
    local place = self.position + vec(math.cos(angle), 0, math.sin(angle)) * 300 + self.up * 200
    if objects.make("Kuribo", place) then self:sound("SE_OJ_ONOFF_SWITCH_ON") end
  end
end
` },
  { id: 'scene', title: 'Something to look at', text: 'When switch A goes on, a cutscene shows this object while it rises.', model: 'WaterFortressDoor', code: `-- When switch A goes on everything stops, the camera shows this object and it rises.
object {
  model = "WaterFortressDoor",
  solid = true,
  args = { height = 1000 },
}

local low, done = self.position, false

function onSwitchOn()
  if done then return end
  done = true
  while not cutscene.start("bars") do wait() end
  local eye = low + self.front * 2500 + self.up * 900
  camera.look(eye, low + self.up * 300, 1)
  wait(1.2)
  camera.shake("weak")
  start(function() self:moveTo(low + self.up * args.height, 2) end)
  camera.move(eye, low + self.up * (300 + args.height), 2)
  wait(1)
  camera.back(1)
  cutscene.stop()
end
` },
  { id: 'talker', title: 'Character who talks', text: 'Says a text of the level, and remembers in the other levels that it was met.', model: 'Kinopio', code: `-- Talks to the player who presses A next to it. The text is one of the level: write its label in "talk".
object {
  model = "Kinopio",
  touch = 120,
  touchHeight = 80,
  shadow = 60,
  talk = "Kinopio_000",
  args = { coins = 5 },
}

function onUpdate()
  if self:isNearPlayer(1000) then self:turnTowards(player.position, 6) end
  if self:canTalk() and not kept.metKinopio then
    kept.metKinopio = true
    game.addCoins(args.coins)
  end
end
` },
  { id: 'whole-game', kind: 'mod', title: 'Script of the whole game', text: 'In no object: it is there in every level. This one gives a gift at the start of each.', code: `-- Is there from when the game starts. "kept" lasts from one level to the next.
mod {}

kept.levels = 0

function onLevelStart(galaxy)
  kept.levels = kept.levels + 1
  print("Level", kept.levels, galaxy)
  wait(3)
  game.addCoins(5)
end
` },
  { id: 'tools', kind: 'module', title: 'Tools for other scripts', text: 'Functions the other scripts use with require("its name").', code: `-- What is in this table can be used by every script of the mod:
--   local tools = require("Tools")
--   tools.circle(self.position, 300, 8)
local tools = {}

-- Places all around another one.
function tools.circle(center, radius, count)
  local places = {}
  for i = 1, count do
    local angle = 2 * math.pi * i / count
    places[i] = center + vec(math.cos(angle), 0, math.sin(angle)) * radius
  end
  return places
end

-- One of the values of a list, by chance.
function tools.pick(list)
  return list[math.random(1, #list)]
end

return tools
` },
  { id: 'patch', kind: 'mod', title: 'Change the game with Kamek', text: 'Puts a function in the place of one of the game: here each coin also brings Star Bits.', code: `-- Every coin the player takes also brings Star Bits.
mod {}

-- The name comes from Syati's list of symbols. "object" is what the function takes: the coin.
kamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)
  kamek.original(coin) -- what the game did there
  MR.addStarPiece(3)
end)
` },
  { id: 'class', kind: 'mod', title: 'A class as in C++', text: 'An object that comes from a class of the game, for those who know its code.', code: `-- An object made as in C++: a class that comes from LiveActor and takes the place of its functions.
mod {}

local LiveActor = cpp.class("LiveActor", 0x90, {
  __vt = "__vt__9LiveActor 0x70 @0",
  mTranslation = "vec @0x14",
  mRotation = "vec @0x20",
  construct = "__ct__9LiveActorFPCc (text)",
  init = "virtual 0xC init__7NameObjFRC12JMapInfoIter (JMapInfoIter*)",
  control = "virtual 0x50 control__9LiveActorFv ()",
  makeActorAppeared = "virtual 0x30 makeActorAppeared__9LiveActorFv ()",
})

-- 0x90 is where LiveActor ends: the new members come after it.
local FloatingCoin = cpp.class("FloatingCoin : LiveActor", 0x98, {
  mTime = "s32 @0x90",
  mHeight = "f32 @0x94",
})

function FloatingCoin:construct(name)
  LiveActor.construct(self, name)
  cpp.tie(self, FloatingCoin)
  self.mTime = 0
end

function FloatingCoin:init(iter)
  kamek.run("initDefaultPos__2MRFP9LiveActorRC12JMapInfoIter", "LiveActor*, JMapInfoIter*", self, iter)
  kamek.run("initModelManagerWithAnm__9LiveActorFPCcPCcPCcb", "LiveActor*, text, text, text, bool", self, "Coin", nil, nil, false)
  MR.connectToSceneMapObj(self)
  MR.invalidateClipping(self)
  self.mHeight = self.mTranslation.y
  self:makeActorAppeared()
end

function FloatingCoin:control()
  self.mTime = self.mTime + 1
  self.mTranslation = vec(self.mTranslation.x, self.mHeight + 50 * math.sin(self.mTime / 20), self.mTranslation.z)
  self.mRotation = self.mRotation + vec(0, 3, 0)
end

-- From now on the levels can have it, under this name.
cpp.object("FloatingCoin", FloatingCoin)
` },
];
