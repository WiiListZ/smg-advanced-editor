// More of the scripting guides: the language itself, thinking enemies, things that work together, the code of the game
// and whole projects. lessons.js puts them in their order. Every example here is run by the tests.
const start = (code) => `${code.trim()}\n`, example = (code, caption, more = {}) => ({ code: code.trim(), caption, ...more });

export const MORE = [
  {
    id: 'language', title: 'The Lua you need in ten minutes',
    summary: 'Values, decisions, loops, functions and lists: enough of the language to read and write every script here.',
    text: [
      'You do not need to have programmed before. A script is a text read from top to bottom, and nearly everything is made of the six things on this page. Change the numbers in the **Live sandbox** next to this text: what `print` says appears in the log of **Try it**.',
      { heading: '1. Names for values' },
      example(`local coins = 3            -- a number
local name = "Goomba"      -- a text, in quotes
local open = false         -- true or false
local home = vec(0, 500, 0) -- a place: three numbers
local nobody = nil         -- nothing at all

coins = coins + 1
print(name .. " has " .. coins .. " coins")  -- .. joins texts`, 'Names and what they hold'),
      { list: [
        ['local name = value', 'Makes a name. `local` keeps it to this script, or to the block it is in: write it every time you make a new one.'],
        ['name = value', 'Changes a name that is there already. The editor marks a name that was never made: most of the time it is a typing mistake.'],
        ['-- text', 'A note for people. The game never sees it.'],
      ] },
      { heading: '2. Decisions' },
      example(`local coins = 3

if coins >= 10 then
  print("rich")
elseif coins > 0 then
  print("some")
else
  print("none")
end`, 'if, elseif, else'),
      { list: [
        ['==  ~=  <  <=  >  >=', 'Equal, different, less, less or equal, more, more or equal. One `=` gives a value, two `==` ask.'],
        ['and   or   not', 'Both, one of the two, the opposite: `if near and not beaten then`.'],
        ['value or 5', 'The value, or 5 when it is `nil`. `kept.visits or 0` is the usual way to start a count.'],
      ] },
      { heading: '3. Doing it again' },
      example(`for i = 1, 3 do print(i) end          -- 1, 2, 3
for i = 10, 0, -5 do print(i) end     -- 10, 5, 0

function onStart()
  while not self.switchA do           -- until something happens
    wait(0.5)
  end
end`, 'for and while'),
      { warn: 'A `while true do` loop must have a `wait()` or a movement in it. Without one the game never gets on with the frame: the script is stopped, and the log says so. It also belongs inside a function: what is outside of every function cannot wait.' },
      { heading: '4. Functions' },
      example(`local function reward(count)
  self:dropCoins(count)
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
end

function onSpin()
  reward(3)
end`, 'A piece of work with a name'),
      'Functions you make are `local`. Those the game calls, such as `onSpin`, are not: their names are fixed, and the list is in **What I can write**.',
      { heading: '5. Lists and tables' },
      example(`local steps = { 200, 400, 800 }        -- a list: steps[1] is 200
for number, height in ipairs(steps) do print(number, height) end
steps[#steps + 1] = 1000               -- #steps is how many there are

local enemy = { hp = 3, name = "Boss" } -- a table with names
enemy.hp = enemy.hp - 1`, 'Many values in one'),
      { heading: '6. The dot and the colon' },
      { list: [
        ['self.position', 'A dot reads or changes something an object **has**.'],
        ['self:play("Run")', 'A colon tells an object to **do** something.'],
        ['player.jump(30), game.addCoins(5)', '`player`, `game`, `camera`, `sound` and the others are not objects of yours but collections of functions: always a dot.'],
      ] },
      { tips: ['Lists start at 1, not at 0.', '`Ctrl+Space` shows what can go where the caret is, with an explanation.'] },
    ],
    start: start(`
-- Try the language: change something and run it again. The log is under the picture.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
}

local steps = { 150, 300, 600 }

local function describe(height)
  if height >= 500 then return "high" end
  return "low"
end

function onStart()
  local home = self.position
  for number, height in ipairs(steps) do
    print("step " .. number .. " is " .. describe(height))
    self:moveTo(home + self.up * height, 0.6)
    wait(0.4)
  end
  self:moveTo(home, 1)
  print("done")
end`),
  },
  {
    id: 'mistakes', title: 'When something does not work',
    summary: 'Read what the editor says, find out what a script is doing with print, and the ten mistakes everybody makes.',
    text: [
      'There are three kinds of mistakes, and each shows up in a different place. Look for yours in this order.',
      { steps: [
        ['The script is written wrong: the editor marks it while you type.', 'A line under the text and a message below it, with the number of the line. Press the message to go there. A script with such a mistake is left out of the game, all others still work.'],
        ['The script stops while it runs: **Try it** says why.', 'The log shows the reason and the line, for example that something is `nil`. In the game the same message goes to the log of Dolphin.'],
        ['The script runs but does something else: ask it.', 'Put `print` where you are not sure, with the values that decide: `print("near", self:distanceToPlayer(), stunned)`. In `onUpdate` put it under `if every(1) then`, or it writes sixty lines a second.'],
      ] },
      { heading: 'What the messages mean' },
      { list: [
        ['"door" is nothing (nil): it has no "remove"', 'Something is asked of nothing. `objects.find("Door")` gives `nil` when there is no Door: check with `if door then` before you use it.'],
        ['"foo" does not exist', 'A name that was never made. Look at its letters: capitals count.'],
        ['"onstart" is not something that happens in the game', 'The names of events are fixed, and the message says which one you meant: `onStart`.'],
        ['"end" is expected here', 'An `if`, `for`, `while` or `function` is still open. Each of them needs its own `end`: the message says which line it began in.'],
        ['Nothing can wait up here: put it in onStart', 'What is outside of every function happens while the level is loading. Only functions can wait.'],
        ['This never ends, so the game would freeze', 'A loop that never lets go. Put `wait()` in it.'],
      ] },
      { heading: 'It works in Try it and not in the game' },
      { list: [
        ['Mario falls through', '`solid = true` needs a model with a collision. Open the model in **Models** and give it one.'],
        ['Nothing happens on touch', '`touch` is too small, or its centre is at the feet of the model: raise it with `touchHeight`. `self.touch = 300` changes it while playing.'],
        ['The object is not there', 'It sleeps when the camera is far: raise `distance`, or give 0 to keep it awake. `appears = false` keeps it away until it is called.'],
        ['objects.make gives nil', 'All the copies prepared are in use, or `objects.prepare` is inside a function: it belongs at the top of the script.'],
        ['It has no sound', 'Some sounds belong to certain galaxies and are not loaded in others. Take one whose name starts with `SE_SY_` or `SE_OJ_`, or hear it in **Audio**.'],
        ['The change is not in the game', 'Read the **Build** tab: a script with a mistake is left out.'],
      ] },
      example(`object { touch = 200 }

local touches = 0

function onUpdate()
  if every(1) then print("touches", touches, "distance", math.floor(self:distanceToPlayer())) end
end

function onTouch()
  touches = touches + 1
  local door = objects.find("Door")
  if door then door:remove() else print("there is no Door in this level") end
end`, 'A script that says what it is doing', { try: true }),
      { tips: ['Take half of the script away with `--` in front of the lines. When the mistake is gone, it was in that half.', 'A script that stopped does not stop the game: the object only stands still.'] },
    ],
    start: start(`
-- Press Touch in Try it and read the log.
object {
  model = "HipDropSwitch",
  touch = 200,
}

local touches = 0

function onUpdate()
  if every(1) then print("touches", touches, "distance", math.floor(self:distanceToPlayer())) end
end

function onTouch()
  touches = touches + 1
  local door = objects.find("Door")
  if door then
    door:remove()
  else
    print("there is no Door in this level")
  end
end`),
  },
  {
    id: 'directions', title: 'Places and directions on round planets',
    summary: 'What vec can do, why "up" is not always Y, circles with sine and cosine, and how to measure and aim.',
    text: [
      'A `vec` is three numbers. It can be a **place** (`self.position`), a **direction** (`self.up`), a **speed** (`self.velocity`) or three **angles** in degrees (`self.rotation`). On a round planet the ground is at the side or above as often as below, so scripts ask the object for its directions instead of using X, Y and Z.',
      { list: [
        ['self.up, self.front', 'Away from the ground, and where the object looks. Both are 1 long.'],
        ['self.front:cross(self.up)', 'The direction to the side: at right angles to both.'],
        ['place + direction * 300', 'The place 300 units that way. Mario is about 150 high, a jump about 300.'],
        ['(target - self.position):unit()', 'The direction from here to there, 1 long.'],
        ['a:distance(b), v:length()', 'How far two places are apart, how long a direction is.'],
        ['a:dot(b)', '1 when two directions are the same, 0 at right angles, -1 when opposite. `self.front:dot(way) > 0.7` means "it is in front of me".'],
        ['a:angle(b), v:turn(around, degrees)', 'The angle between two directions, and a direction turned around another.'],
        ['self:faceTo(place), self:facePlayer()', 'Turns it there at once. `self:turnTowards(place, 5)` turns five degrees and is called on every frame.'],
        ['self:isNear(place, 300), self:distanceTo(other)', 'The same questions for places and other objects as `isNearPlayer` and `distanceToPlayer` for Mario.'],
        ['self:pathPlace(500), self:pathPoint(2)', 'The place 500 units along its path, and the second point of it.'],
        ['a:lerp(b, 0.1), lerp(1, 5, 0.5)', 'Something in between: 0 is the first, 1 the second. A tenth on every frame makes a soft follow.'],
      ] },
      { heading: 'Circles and waves' },
      'Sine and cosine turn a time into a movement that goes back and forth without edges. Two of them at right angles make a circle.',
      example(`-- Goes in a circle around the place it was put in, and bobs up and down.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  args = { radius = 600, seconds = 6 },
}

local center = self.position
local side = self.front:cross(self.up)

function onUpdate()
  local angle = self.time / args.seconds * 2 * math.pi
  local round = self.front * math.cos(angle) + side * math.sin(angle)
  self.position = center + round * args.radius + self.up * math.sin(angle * 3) * 60
end`, 'A circle that works on every side of a planet', { try: true }),
      { heading: 'Does it see Mario?' },
      example(`object { model = "Kuribo", touch = 90 }

local function sees(range)
  local way = player.position - self.position
  if way:length() > range or self.front:dot(way:unit()) < 0.5 then return false end
  return world.ray(self.position + self.up * 80, player.center) == nil -- no wall in between
end

function onUpdate()
  if every(0.5) then print(sees(1500) and "I see him" or "where is he?") end
end`, 'In front, near enough and no wall in between', { try: true }),
      { warn: 'A direction must be 1 long before you multiply it with a distance. When in doubt add `:unit()`.' },
      { tips: ['Take `center`, `side` and the like at the top of the script, once. When the object turns, `self.front` turns too.', '`self.velocity` is per frame: 10 is 600 units a second.'] },
    ],
    start: start(`
-- Goes in a circle around the place it was put in, and bobs up and down.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  shadow = 140,
  args = { radius = 600, seconds = 6 },
}

local center = self.position
local side = self.front:cross(self.up)

function onUpdate()
  local angle = self.time / args.seconds * 2 * math.pi
  local round = self.front * math.cos(angle) + side * math.sin(angle)
  self.position = center + round * args.radius + self.up * math.sin(angle * 3) * 60
end`),
  },
  {
    id: 'states', title: 'An enemy that thinks: states',
    summary: 'Guard, chase, rest, go home: write behaviour that stays easy to read however much it can do.',
    text: [
      'An enemy that only chases is one `if`. One that guards, notices, charges, gets tired and goes home soon becomes a knot of `if`s. The way out: at every moment it is in **one state**, and each state is a small function that says which one comes next.',
      example(`-- Guards its place, charges at Mario, rests, and goes back home.
object {
  model = "Kuribo",
  touch = 90,
  touchHeight = 60,
  falls = true,
  shadow = 60,
  args = { sees = 1000, speed = 9 },
}

local home = self.position
local states, state = {}, "guard"

local function animate(name)
  if self:hasAnimation(name) and not self:isPlaying(name) then self:play(name) end
end

function states.guard()
  animate("Wait")
  if self:isNearPlayer(args.sees) then return "notice" end
end

function states.notice()
  self:facePlayer()
  self:jump(12)
  wait(0.5)
  return "charge"
end

function states.charge()
  local target = player.position
  animate("Run")
  for i = 1, 90 do
    if self:moveTowards(target, args.speed) then break end
    self:turnTowards(target, 10)
    wait()
  end
  return "rest"
end

function states.rest()
  animate("Wait")
  wait(1)
  if self:distanceTo(home) > args.sees * 1.5 then return "goHome" end
  return "guard"
end

function states.goHome()
  animate("Run")
  while not self:moveTowards(home, args.speed / 2) do
    self:turnTowards(home, 10)
    wait()
  end
  return "guard"
end

function onUpdate()
  local nextState = states[state]()
  if nextState then
    print(state, "->", nextState)
    state = nextState
  end
end

function onTouch()
  if state == "charge" then self:hurtPlayer() end
end

function onSpin()
  self:dropStarBits(3)
  self:remove()
end`, 'Five states', { try: true }),
      { heading: 'How it works' },
      { steps: [
        ['`states` is a table of functions, `state` the name of the one that is on.', '`states[state]()` runs it. What it gives back is the next one, and nothing means: stay.'],
        ['A state may take its time.', '`onUpdate` waits when something in it waits, and is called again only when it is over. So `states.notice` can jump, wait half a second and then go on, like a sentence.'],
        ['The other events still come.', '`onTouch` and `onSpin` are called while a state waits. Here a touch only hurts during a charge.'],
        ['The charge goes to where Mario **was**.', '`target` is taken once. That gives the player a chance to step aside: aiming at `player.position` on every frame feels unfair.'],
      ] },
      { heading: 'Add a state' },
      'Write `function states.sleep() … end`, and give back `"sleep"` in the one it comes after. Nothing else changes.',
      { tips: ['`print(state, "->", nextState)` tells the whole story of an enemy in the log.', 'Give the speeds and distances in `args`: the same script then makes a lazy enemy and a nasty one.'] },
    ],
    start: null,
  },
  {
    id: 'talking', title: 'Characters who talk and remember',
    summary: 'Say a text of the galaxy, ask for something, give a reward once and remember it in other galaxies.',
    text: [
      'What a character says is a text of the galaxy, so it can be in every language. Write it in **Dialogue**, and give its label to the script.',
      { steps: [
        ['Make the text.', 'Open **Dialogue**, choose the galaxy and add a message. Its label is what the script needs, for example `Kinopio_000`.'],
        ['Write `talk = "Kinopio_000"` in `object { }`.', 'That prepares the words when the level starts.'],
        ['Call `self:canTalk()` in `onUpdate`.', 'It shows the balloon when Mario is near and lets him talk with A. It gives back `true` once, when he has read everything.'],
        ['Or call `self:talk()` to begin by yourself.', 'It waits until the player is done. Good at the end of a race or when a switch goes on.'],
      ] },
      example(`-- Asks for Star Bits, and opens the way (switch A) when Mario has enough.
object {
  model = "Kinopio",
  animation = "Wait",
  touch = 120,
  touchHeight = 80,
  shadow = 60,
  talk = "Kinopio_000",
  args = { price = 30 },
}

function onUpdate()
  if self:isNearPlayer(900) then self:turnTowards(player.position, 6) end
  if not self:canTalk() or self.switchA then return end
  if game.starBits < args.price then
    self:sound("SE_SY_CAMERA_NG")
    return
  end
  game.addStarBits(-args.price)
  self:play("Joy")
  self.switchA = true
  kept.helpedToad = true
end`, 'A toll', { try: true }),
      { heading: 'Three kinds of memory' },
      { list: [
        ['local x', 'Of this object. Gone when the galaxy is left or started again.'],
        ['shared.x', 'Of all scripts of this galaxy. Gone with it too.'],
        ['kept.x', 'Of all scripts, in all galaxies, until the console is turned off. It is not written to the save file. It holds up to 64 names, with numbers, texts, true or false and vecs: no tables.'],
      ] },
      { warn: 'A label that is not in the galaxy has no words: the check of the editor and **Try it** cannot know, so look it up in **Dialogue** before you play.' },
      { tips: ['A name in `kept` belongs to all scripts: `kept.helpedToad` is better than `kept.done`.', 'For something that must stay after the console is turned off, ask for what the game saves: `game.hasStar("IslandFleetGalaxy", 1)`.'] },
    ],
    start: null,
  },
  {
    id: 'together', title: 'Objects that work together',
    summary: 'Find other objects, send messages, share a number, and open a door when all enemies are gone.',
    text: [
      'A galaxy comes alive when things know about each other. There are four ways, from the simplest to the most free.',
      { list: [
        ['Switches', '`self.switchA = true`. Also understood by every object of the game: use them first. Several objects with the same number share one switch. `switches.turnOn(12)`, `switches.turnOff(12)` and `switches.isOn(12)` work with any number, without setting it on the object.'],
        ['Messages', '`objects.tell("open", 3)` reaches every object with a script, `other:send("open", 3)` only one. They get them in `onMessage(name, value, from)`.'],
        ['Shared values', '`shared.found = 5`: every script of the galaxy can read and change it.'],
        ['Finding', '`objects.find("Door")` is the first one with that name or `nil`, `objects.all("Door")` a list, `objects.near(place, 500)` those around a place, `objects.count("Kuribo")` how many are still there.'],
      ] },
      example(`-- Opens when all Goombas of the level are beaten.
object {
  model = "WaterFortressDoor",
  solid = true,
  args = { height = 900 },
}

function onStart()
  wait(1) -- the level is still putting its objects in place
  local all = objects.count("Kuribo")
  print("enemies to beat:", all)
  waitUntil(function() return objects.count("Kuribo") == 0 end)
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
  self:moveBy(self.up * args.height, 2)
end`, 'A door that counts enemies, also those of the game', { try: true }),
      { heading: 'Collect them all' },
      'The same script in five places. Each one adds itself to the count, and the last one that is taken tells the others.',
      example(`object {
  model = "Coin",
  touch = 100,
  distance = 0,
}

shared.rings = (shared.rings or 0) + 1 -- once for each copy

function onUpdate()
  self.rotation = self.rotation + vec(0, 4, 0)
end

function onTouch()
  shared.rings = shared.rings - 1
  self:sound("SE_SY_ITEM_APPEAR")
  if shared.rings == 0 then objects.tell("all rings") end
  self:remove()
end`, 'One of several things to collect', { try: true }),
      { heading: 'Making objects while playing' },
      { steps: [
        ['`objects.prepare("Kuribo", 3)` at the top of the script.', 'The game loads models only while a level starts. This makes three of them and hides them.'],
        ['`objects.make("Kuribo", place)` later.', 'One of the three comes out at that place. It gives `nil` when all are in use.'],
        ['When one is beaten it can be made again.', 'So three are enough for an endless stream, never more than three at once.'],
      ] },
      { heading: 'Away and back' },
      '`self:remove()` takes an object out of the level and turns its dead switch on. Another script can bring it back: `objects.find("Door"):appear()`. It then begins again with `onAppear` and `onStart`, at the place it was made.',
      { tips: ['`from ~= self` in `onMessage` leaves out the messages an object sent itself.', 'Objects of your own can be made too: give them `appears = false` when they should not be in the level before.'] },
    ],
    start: start(`
-- Opens when all Goombas of the level are beaten (Try it has none: it opens at once).
object {
  model = "WaterFortressDoor",
  solid = true,
  args = { height = 900 },
}

function onStart()
  wait(1)
  local all = objects.count("Kuribo")
  print("enemies to beat:", all)
  waitUntil(function() return objects.count("Kuribo") == 0 end)
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
  self:moveBy(self.up * args.height, 2)
end`),
  },
  {
    id: 'camera', title: 'Camera and scenes from a script',
    summary: 'Show something, fly along it, shake, zoom and give the camera back safely.',
    text: [
      'Three things together make a scene: the level stands still (`cutscene`), the camera goes somewhere (`camera`), something happens. All of it is in order from top to bottom, because every step waits for the one before.',
      example(`-- When switch A goes on: bars, a look from above, a slow flight, and back to Mario.
object {
  model = "WaterFortressDoor",
  solid = true,
}

local low = self.position

function onSwitchOn()
  while not cutscene.start("bars") do wait() end   -- everything stands still
  camera.look(low + self.front * 2600 + self.up * 1200, low, 1)
  wait(1.2)
  start(function() self:moveTo(low + self.up * 900, 2) end) -- moves while the camera flies
  camera.move(low + self.front * 1500 + self.up * 400, low + self.up * 900, 2, "smooth")
  camera.shake("strong")
  camera.zoom(30)
  wait(0.8)
  camera.zoom(45)
  camera.back(1)
  cutscene.stop()
end`, 'A complete scene', { try: true }),
      { steps: [
        ['`camera.look(from, at, seconds)` puts the camera in a place.', 'It gets there in that time and the script goes on at once: `wait` as long as you want it to look.'],
        ['`camera.move(from, at, seconds)` flies from there to another place.', 'It waits until it has arrived. `"smooth"` starts and ends softly, `"steady"` keeps its speed: use it to join several flights.'],
        ['`camera.back(seconds)` and `cutscene.stop()` end it.', 'Always both, and on every way out of the function.'],
      ] },
      { heading: 'You do not have to guess the places' },
      { list: [
        ['Fly there', 'With a galaxy open, the button with the camera above the script puts the view you are looking at into the text, as `camera.look` or `camera.move`.'],
        ['Edit visually…', 'The **Cutscene builder** makes the whole script from steps with a picture of each.'],
        ['camera.start()', 'Shows the camera that is connected to the object in the galaxy: made in **Cameras**, no numbers in the script.'],
        ['cutscene.play("Name")', 'Starts a scene of the galaxy made in **Cutscenes**, with its actors, texts and sounds.'],
      ] },
      { list: [
        ['camera.position, camera.front', 'Where the camera is and where it looks, to begin a flight from what the player sees.'],
        ['camera.stop()', 'Leaves the camera of `camera.start()`.'],
        ['cutscene.active, cutscene.isPart("Name")', 'A scene is going on, or this part of one: wait for it with `waitUntil(function() return not cutscene.active end)`.'],
      ] },
      { heading: 'Cover the picture' },
      '`screen.close(0.5, "circle")` waits until it is dark, `screen.open(0.5, "circle")` brings the picture back. In between, change things nobody should see: put Mario somewhere else with `player.position`, or turn a whole room on with a switch.',
      { warn: 'When the script stops with a mistake in the middle of a scene, nobody gives the camera back. Try scenes in **Try it** first: it shows the same picture.' },
    ],
    start: null,
  },
  {
    id: 'sounds', title: 'Sounds, music and effects',
    summary: 'Which sound comes from where, sounds that go on, music over the music, and sparks.',
    text: [
      { list: [
        ['self:sound("SE_OJ_…")', 'Once, from the object: louder when near.'],
        ['self:loopSound("SE_OJ_LV_…")', 'As long as you call it, on every frame. For engines, wind and fire. Those with `LV` in their name are made to go on.'],
        ['sound.play("SE_SY_…"), sound.loop("…")', 'The same, heard everywhere: for signals.'],
        ['player.sound("SE_PM_…")', 'From Mario.'],
        ['sound.arpeggio("ME_MAGIC_L")', 'A musical effect whose notes follow the chords of the music that is playing, as the Launch Stars do.'],
      ] },
      'Every name can be heard in **Audio**, and `Ctrl+Space` between the quotes suggests them.',
      { heading: 'Music' },
      { list: [
        ['music.play("STM_SMG2_BOSS_01A")', 'Changes the music. `music.back()` returns to the one of the galaxy.'],
        ['music.over("…"), music.stopOver(1)', 'Plays a second one over it, as when Mario is a star.'],
        ['music.volume(0.3, 1), music.stop(2)', 'Softer within a second, or away within two.'],
      ] },
      '`music.playing` says whether the music of the galaxy can be heard.',
      { heading: 'Effects' },
      'An effect belongs to a group with the name of a model. `self:effect("Hit")` looks in the group of the own model, or in that of `effects = "…"` in `object { }`. `self:stopEffect` ends those that go on. The groups can be seen under **Effects**.',
      example(`-- A fan: hums and pushes while switch A is off, and slows down when it goes on.
object {
  model = "YoshiHomeLift",
  touch = 800,
  args = { force = 6 },
}

local speed = 12

function onUpdate()
  local wanted = self.switchA and 0 or 12
  speed = lerp(speed, wanted, 0.03)
  self.rotation = self.rotation + vec(0, speed, 0)
  if speed > 1 then self:loopSound("SE_OJ_LV_BIG_FAN") end
  if speed > 6 and self.touched then player.push(self.up * args.force) end
end

function onSwitchOn()
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
  music.volume(0.4, 1)
  wait(3)
  music.volume(1, 1)
end`, 'A sound that goes on, and music that steps back', { try: true }),
      { tips: ['Some sounds are only loaded in the galaxies that use them. When one is silent in the game, take one the galaxy has, or a `SE_SY_` one.', 'New sounds of your own can take the place of existing ones in **Audio**.'] },
    ],
    start: null,
  },
  {
    id: 'remote', title: 'Buttons, pointer and shaking',
    summary: 'Things that react to the Wii Remote: held and pressed buttons, the stick, pointing at objects.',
    text: [
      { list: [
        ['remote.held("B")', 'As long as the button is down.'],
        ['remote.pressed("B")', 'Only on the frame it goes down.'],
        ['remote.stickX, remote.stickY', 'The stick of the Nunchuk, from -1 to 1.'],
        ['remote.shaken', 'The remote is being shaken.'],
        ['self.pointed', 'The pointer is on this object.'],
        ['remote.motion', 'How the remote is held, as a `vec`: lying flat, tilted to the side, pointing up. Write it with `print` and see what your movement gives.'],
        ['remote.rumble("weak")', 'Shakes the remote in the hand.'],
      ] },
      'Buttons keep doing what they do in the game: A still jumps, B still shoots Star Bits. Take a combination such as Z held and a button of the cross, or take the control away from Mario while your object needs them.',
      example(`-- Stand on it and press Z + right: the stick now steers the platform. Again to let go.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  distance = 0,
  args = { speed = 12, reach = 2500 },
}

local home, steering = self.position, false

function onUpdate()
  if remote.held("Z") and remote.pressed("right") and (steering or self.carriesPlayer) then
    steering = not steering
    player.control = not steering
    self:sound("SE_OJ_ONOFF_SWITCH_ON")
  end
  if not steering then return end
  local side = self.up:cross(self.front)
  local way = self.front * remote.stickY + side * remote.stickX
  local place = self.position + way * args.speed
  if place:distance(home) < args.reach then self.position = place end
end

function onRemove()
  if steering then player.control = true end
end`, 'A platform you steer', { try: true }),
      { heading: 'Point and pull' },
      example(`-- Comes closer while the pointer is on it and B is held.
object {
  model = "Coin",
  touch = 120,
}

function onUpdate()
  self.scale = self.pointed and vec(1.3, 1.3, 1.3) or vec(1, 1, 1)
  if self.pointed and remote.held("B") then self:moveTowards(player.center, 15) end
end

function onTouch()
  game.addCoins(1)
  self:remove()
end`, 'self.pointed', { try: true }),
      { warn: 'Whoever takes `player.control` away must give it back, also when the object goes away: that is what `onRemove` is for here. It cannot wait.' },
      { tips: ['Every button a script asks for appears under **Remote** in **Try it**.'] },
    ],
    start: null,
  },
  {
    id: 'screen', title: 'Counters, clocks and messages',
    summary: 'Count something for the player, run a clock, and write on the screen.',
    text: [
      '`screen.message` puts a text in the middle of the screen, where it stays until `screen.clear()`. Calling it again changes it, so a clock is only a message that is written again every second.',
      example(`-- Touch it: ten seconds to get away and come back.
object {
  model = "HipDropSwitch",
  touch = 200,
  args = { seconds = 10 },
}

local running = false

function onTouch()
  if running then return end
  running = true
  for left = args.seconds, 1, -1 do
    screen.message(tostring(left))
    if left <= 3 then sound.play("SE_SY_TIMER_A_1") end
    wait(1)
  end
  screen.message("Time!")
  self.switchA = true
  wait(1.5)
  screen.clear()
  running = false
end`, 'A countdown that turns switch A on', { try: true }),
      { heading: 'A time with minutes and hundredths' },
      example(`mod {}

local function clock(seconds)
  local minutes = math.floor(seconds / 60)
  return string.format("%d:%05.2f", minutes, seconds - minutes * 60)
end

function onLevelStart()
  local frames = 0
  while frames < 180 do
    frames = frames + 1
    if frames % 6 == 0 then screen.message(clock(frames / 60)) end
    wait()
  end
  screen.clear()
end`, 'string.format', { try: true }),
      { list: [
        ['string.format("%d", n)', 'A whole number. `%03d` fills up with zeros, `%.1f` has one decimal, `%s` is a text.'],
        ['tostring(x), tonumber("12")', 'From a value to a text and back.'],
        ['"Coins: " .. game.coins', 'Texts and numbers joined.'],
        ['screen.counters(false)', 'Hides coins, lives and the others, for a scene.'],
      ] },
      { warn: 'A message has the same words in every language. For longer texts that should be translated, use a character or a sign with a text of the galaxy.' },
      { tips: ['Two scripts that write messages at the same time overwrite each other. Let one do it, and send it `objects.tell("show", text)` from the others.', 'Count frames for a clock and not `wait` calls: a wait is over at the next frame, never in between.'] },
    ],
    start: null,
  },
  {
    id: 'hooks', title: 'Kamek step by step: change what the game does',
    summary: 'Find a function of the game, read its name, put your own in its place, and change numbers in the code.',
    text: [
      'Everything so far added new things. **Kamek** is the way to change what the game itself does: it puts a function of your script in the place of one of the game. In C++ mods these are `kmBranch`, `kmCall`, `kmWritePointer` and `kmWrite32`; here they are functions with the same meaning.',
      { heading: '1. Read a name' },
      'The game knows its functions by names like `noticeGetCoin__4CoinFv`. They look worse than they are:',
      { list: [
        ['noticeGetCoin', 'What it is called in C++.'],
        ['__4Coin', 'The class it belongs to, with the number of its letters before it: `Coin`. `Q2…` or `2MR` are names inside others.'],
        ['F…', 'What it takes: `v` nothing, `i` a whole number, `l` a long one, `f` a number with decimals, `b` true or false, `PCc` a text, `P9LiveActor` an object, `RCQ29JGeometry8TVec3<f>` a place.'],
      ] },
      'A function of a class always gets the object first, though its name does not say so. What it **gives back** is not in the name: look in the headers of Syati, or in the list under **What I can write**.',
      { heading: '2. Say what goes in and out' },
      'The second value of every `kamek.` function: what it takes, an arrow, what it gives back. `"object"`, `"object, int -> bool"`, `"text, float"`, `"-> int"`. Kinds are `int`, `float`, `bool`, `text`, `vec`, `object`, the exact ones `s32 u32 s16 u8 f32`, and classes with a star.',
      { heading: '3. Put yours in its place' },
      example(`-- With fewer than 3 lives, every coin counts twice.
mod {}

kamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)
  kamek.original(coin)              -- what the game did there
  if game.lives < 3 then game.addCoins(1) end
end)`, 'kamek.branch: a whole function', { try: true }),
      { list: [
        ['kamek.branch(name, takes, function)', 'Instead of a whole function, wherever it is called from. `kamek.original(…)` runs the old one: leave it out and it never happens.'],
        ['kamek.call("name+0x44", takes, function)', 'Instead of one single call inside a function: the others stay as they are.'],
        ['kamek.pointer("__vt__4Coin+0x24", takes, function)', 'Instead of an entry in the table of a class: only for objects of that class, not of those it comes from.'],
        ['kamek.write32("name+0x18", 0x60000000)', 'Another instruction or number, 4 bytes long. `kamek.nop("name+0x18")` is the same as this one: it takes the instruction away.'],
        ['kamek.writeFloat("0x806F1234", 1.5)', 'A number with decimals, such as a speed kept in the data.'],
        ['kamek.run("kill__9LiveActorFv", "object", coin)', 'Calls a function of the game.'],
        ['kamek.write16, kamek.write8', 'As `write32`, with 2 bytes and with 1.'],
        ['kamek.read32, read16, read8, readFloat, address', 'What is in the memory at a name or an address, and where a name is.'],
      ] },
      { heading: '4. Try it' },
      { steps: [
        ['Get the names once.', 'Press **Download it…** under the script. From then on names are suggested and checked, and a wrong one is marked before you play.'],
        ['Change one thing at a time and press `F5`.', 'A wrong function or a wrong kind of value stops the game at once. Then you know which line it was.'],
        ['Write `print` into the function.', 'The log of Dolphin shows whether it is called at all, how often and with what.'],
      ] },
      { warn: 'Addresses such as `0x806F1234` hold for one region of the disc only. Names work in all of them: use names wherever there is one.' },
      { tips: ['In a script with `mod {}` a patch lasts for good. In an object it lasts while its level does.', 'To change something in the middle of a function, or with assembly, see the next guide.'] },
    ],
    start: start(`
-- With fewer than 3 lives, every coin counts twice.
mod {}

kamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)
  kamek.original(coin)
  if game.lives < 3 then game.addCoins(1) end
end)`),
  },
  {
    id: 'assembly', title: 'The middle of a function, and assembly',
    summary: 'Change one instruction among many, decide where the game goes on, and write machine code when Lua is too slow or not exact enough.',
    text: [
      'This guide is for those who read assembly. It covers what `kmBranchDefCpp`, `kmPatchExitPoint` and `asm` functions do in C++. You need a program that shows the code of the game, such as Ghidra or the code view of Dolphin.',
      { heading: 'One instruction among many' },
      'With an offset after the name, `kamek.branch` goes to your function from the middle of another one. The fourth value is where the game goes on afterwards. Here is the end of the function that counts a coin:',
      { code: `incCoin__2MRFiP9LiveActor
  …
  +0x70   mr  r3, r30              how many coins
  +0x74   bl  incPlayerLife__2MRFUl
  +0x78   lwz r0, 0x14(r1)         the function ends
  …`, caption: 'What the game has there' },
      example(`-- A coin heals only while Mario has one life left.
mod {}

kamek.branch("incCoin__2MRFiP9LiveActor+0x70", "()", function()
  local r = kamek.registers()
  r.r3 = r.r30                        -- the instruction that was here
  if player.life > 1 then             -- go on after the line that heals
    r.pc = kamek.address("incCoin__2MRFiP9LiveActor+0x78")
  end
end, "incCoin__2MRFiP9LiveActor+0x74")`, 'A function in the place of one instruction', { try: true }),
      { list: [
        ['The instruction under the branch is gone', 'Do in your function what it did, as the line with `r.r30` does here.'],
        ['The fourth value', 'Where the game goes on. Without it your function ends the one it is in, which is right only at its first or at its last instruction.'],
        ['kamek.registers()', '`r0` to `r31`, `f0` to `f31`, `cr`, `lr`, `ctr`. All of them are as the game left them, and what you write into them is what it finds afterwards.'],
        ['r.pc', 'Where to go on this time: it wins over the fourth value.'],
        ['What it takes', '`"(object, f32)"` reads r3 and f1, as at the start of a function. In the middle of one the registers hold other things: `"()"` and `kamek.registers()` say it better.'],
      ] },
      'When your function has a mistake, the game goes on with the instruction that was there, and the log says what happened.',
      { heading: 'Assembly' },
      '`kamek.code` turns assembly into instructions while the module is built, and gives back where they are. Given to `kamek.branch` in the place of what a function takes, the game goes there by itself, without any Lua:',
      example(`mod {}

kamek.branch("incCoin__2MRFiP9LiveActor+0x70", kamek.code([[
    bl getPlayerLife__2MRFv
    cmpwi r3, 1
    bgt incCoin__2MRFiP9LiveActor+0x78   # after the line that heals
    mr r3, r30
    b incCoin__2MRFiP9LiveActor+0x74
]]))`, 'The same change in assembly', { try: true }),
      { list: [
        ['Every instruction of the console', 'Also those for two numbers at once, such as `psq_l` and `ps_madd`, and the short names, such as `slwi` or `beq`.'],
        ['Labels and names', '`again:` and `bdnz again`. A jump can lead to every name of Syati\'s list, also with an offset, and `lis r3, name@ha` with `lwz r4, name@l(r3)` reads something of the game.'],
        ['Data', '`.long 1, 2, 3` and `.float 0.5`, after the last instruction.'],
        ['How it ends', 'With `blr`, or with `b` to the place where the game goes on.'],
      ] },
      { heading: 'Fast functions' },
      'Scripts become instructions of the console when the module is built, so most loops need no help: adding up 1,000 numbers of a Lua list takes 0.05 of the 16.7 milliseconds of a frame, measured in Dolphin. Numbers that belong to the game, read through `cpp`, take 0.45, because Lua looks at their type each time. Assembly takes 0.01. When a loop over the game\'s own data runs many times on every frame, write that one in assembly and call it.',
      example(`mod {}

local sum = kamek.code([[
    mtctr r4          # how many
    li r5, 0
    subi r6, r3, 4
  again:
    lwzu r0, 4(r6)
    add r5, r5, r0
    bdnz again
    mr r3, r5
    blr
]])

local list = cpp.static("u32[1000]")
for i = 0, 999 do list[i] = i end
print("the sum is", kamek.run(sum, "(u32*, u32) -> u32", list, 1000))`, 'Assembly called from Lua', { try: true }),
      { warn: 'Assembly has no net: a register that the game still needed, or a stack that is not put back, stops the console. Functions may use r0, r3 to r12 and f0 to f13 freely, and have to give the others back as they were.' },
      { tips: ['**Try it** cannot run code of the console: it says so, and `kamek.run` gives back nothing. Press `F5`.', 'Assembly works in the levels too: in an object the branch lasts while its level does.'] },
    ],
    start: start(`
-- A coin heals only while Mario has one life left.
mod {}

kamek.branch("incCoin__2MRFiP9LiveActor+0x70", "()", function()
  local r = kamek.registers()
  r.r3 = r.r30
  if player.life > 1 then
    r.pc = kamek.address("incCoin__2MRFiP9LiveActor+0x78")
  end
end, "incCoin__2MRFiP9LiveActor+0x74")`),
  },
  {
    id: 'engine', title: 'The game\'s own functions: MR.',
    summary: 'More than 2,000 functions Nintendo wrote for its own objects, ready to be called from Lua.',
    text: [
      'The programmers of Galaxy 2 had a collection of helpers called `MR`. The functions of these guides, such as `player.jump`, are made of them with simpler names. All the others can be called directly: `MR.name(values)`.',
      { steps: [
        ['Look for one.', 'Open **What I can write** and search in **MR & Kamek**, or type `MR.` and press `Ctrl+Space`. Names are English and say what they do: `isPlayer…`, `getPlayer…`, `start…`, `request…`.'],
        ['Read what it takes.', '`MR.emitEffect(actor, effectName)`: an `actor` is an object, so give it `self`.'],
        ['Read what it gives back.', 'A place that the game writes into a value comes back as a result: `local front = MR.getPlayerFrontVec()`.'],
      ] },
      example(`object {
  model = "HipDropSwitch",
  touch = 200,
}

function onTouch()
  print("lives", MR.getPlayerLeft(), "bits", MR.getStarPieceNum())
  if MR.isPlayerElementModeBee() then
    MR.addStarPiece(10)
  end
end`, 'Asking and doing', { try: true }),
      { heading: 'Take the simple one when there is one' },
      { list: [
        ['player, game, world, camera, screen, music, sound', 'Check what they are given, wait when they have to, and are shown in **Try it**.'],
        ['MR.', 'Does what it says and nothing more. Some work only in certain places: with a model, while a scene goes on, in `onStart`. Given nonsense, they stop the game.'],
        ['kamek.run', 'For functions that are not in `MR`: those of classes, such as `kill__9LiveActorFv`.'],
      ] },
      { warn: 'Functions whose names begin with `init`, `create` or `connectTo` belong to the moment an object is made. Your object is already made: they are for classes of your own (see the guide on classes).' },
      { tips: ['**Try it** cannot run these functions: it writes in the log that they were called, and gives back nothing or zero.'] },
    ],
    start: null,
  },
  {
    id: 'classes', title: 'Classes of the game, as in C++',
    summary: 'Read members of the game\'s objects, and make a class of your own that comes from LiveActor.',
    text: [
      'This is for those who know the code of the game or bring a C++ module along. Everything else can be done without it.',
      { heading: 'Look into an object of the game' },
      'A class is a list of members with their type and their place in memory. Say only those you need:',
      example(`mod {}

local LiveActor = cpp.class("LiveActor", 0x90, {
  mTranslation = "vec @0x14",
  mScale = "vec @0x2C",
})

-- Says where each coin was when Mario takes it.
kamek.branch("noticeGetCoin__4CoinFv", "LiveActor*", function(coin)
  print("a coin was here:", coin.mTranslation)
  kamek.original(coin)
end)`, 'Members have a type and a place', { try: true }),
      { list: [
        ['"f32 @0x90"', 'A number with decimals at 0x90. Types: `s8 u8 s16 u16 s32 u32 f32 bool text vec`, `Class*` for an object, `s32[4]` for several.'],
        ['"name__5ClassFv (s32) -> bool"', 'A function: its name in the list, what it takes, what it gives back.'],
        ['"virtual 0x50 name__5ClassFv ()"', 'One of the table of the class, 0x50 into it: a class of yours can put its own there.'],
      ] },
      { heading: 'Tools for values' },
      { list: [
        ['cpp.cast("u8", object)[0x90]', 'Looks at the memory of an object as something else: here the byte at 0x90.'],
        ['cpp.new(Class, …), cpp.temp("s32[4]"), cpp.static("f32")', 'Room for a value: as long as the level, until the game\'s function ends, or for good. `cpp.newIn(heap, align, Class)` asks for a certain heap, `cpp.delete` gives one back.'],
        ['cpp.ref(actor, "mTranslation"), cpp.address(actor)', 'The place of a member instead of its value, for functions that write into it, and an address as a number.'],
        ['cpp.copy, cpp.fill, cpp.sizeof(Class)', 'As the assignment of a struct, `memset` and `sizeof` in C++.'],
        ['cpp.text(address), cpp.chars("abc"), cpp.wide("abc")', 'Texts of the game: read one, go through its letters, make one with two bytes for each letter.'],
        ['cpp.fn(name, "(object) -> bool"), cpp.callback(f, "(object)")', 'A function of the game to keep under a short name, and one of yours that the game can call.'],
        ['cpp.div(a, b), cpp.mod(a, b)', 'Whole numbers divided as in C++, without what is left over, and what is left over.'],
        ['cpp.s32(x), u32, s16, u16, s8, u8, f32', 'A number as this type holds it, with what does not fit cut off.'],
      ] },
      { heading: 'A class of your own' },
      { steps: [
        ['`cpp.class("Lift : LiveActor", 0x98, { … })`', 'Comes from LiveActor and is 0x98 bytes long. Its own members begin where LiveActor ends, at 0x90.'],
        ['`function Lift:construct(name)`', 'Calls the one of the parent, then `cpp.tie(self, Lift)`: from there on your functions are used.'],
        ['`function Lift:init(iter)`', 'What the game does when it places the object: position, model, collision.'],
        ['`function Lift:control()`', 'On every frame.'],
        ['`cpp.object("Lift", Lift)`', 'Now galaxies can have it: it is in the list under **Your scripts**.'],
      ] },
      'A whole one is in the list under **New script**: *A class as in C++*.',
      { heading: 'When to use which' },
      { list: [
        ['object { }', 'Nearly always. Shorter, checked, shown in **Try it**, and a mistake does not stop the game.'],
        ['cpp.class', 'When a function of the game wants a certain class, when you change members of the game\'s objects, or when you translate C++ word by word.'],
      ] },
      { warn: 'A wrong place or type reads or writes something else in memory. Nothing checks that: take the numbers from the headers of Syati, never guess them.' },
    ],
    start: start(`
-- Says where each coin was, by reading a member of the game's own object.
mod {}

local LiveActor = cpp.class("LiveActor", 0x90, {
  mTranslation = "vec @0x14",
})

kamek.branch("noticeGetCoin__4CoinFv", "LiveActor*", function(coin)
  print("a coin was here:", coin.mTranslation)
  kamek.original(coin)
end)`),
  },
  {
    id: 'fromcpp', title: 'From C++ and Syati to Lua',
    summary: 'What every piece of a Syati module becomes in a script, and how the editor translates one for you.',
    text: [
      'If you already write modules for Syati you know most of this language: the same names, the same functions. This is what each piece looks like here.',
      { list: [
        ['class Lift : public LiveActor', '`object { model = "…" }`. The class, its constructor and `init` are made for you.'],
        ['init(const JMapInfoIter&)', '`function onStart()`'],
        ['getJMapInfoArg0NoInit(iter, &mSpeed)', '`args = { speed = 10 }` and then `args.speed`'],
        ['control(), exeWait(), exeMove()', '`function onUpdate()`, or simply the lines one after the other with `wait` between them. A spine with nerves is a table of states: see the guide on states.'],
        ['MR::isFirstStep(this)', 'Not needed: what is above the loop happens once.'],
        ['attackSensor, receiveMsgPlayerAttack', '`onTouch()`, `onHit(how, by)`'],
        ['MR::isValidSwitchA, listenStageSwitchOnOffA', '`self.switchA`, `onSwitchOn()`'],
        ['mTranslation += mFrontVec * 5.0f', '`self.position = self.position + self.front * 5`'],
        ['TVec3f, PSVECDistance, vecBlendSphere', '`vec(x, y, z)`, `a:distance(b)`, `a:lerp(b, 0.5)`'],
        ['MR::startActionSound(this, "…")', '`self:sound("…")`, or the same function: `MR.startActionSound(self, "…")`'],
        ['OSReport("%d\\n", x)', '`print(x)`'],
        ['kmBranch, kmCall, kmWrite32', '`kamek.branch`, `kamek.call`, `kamek.write32`'],
        ['new Lift("…")', '`objects.prepare` and `objects.make`, or `cpp.new` for classes'],
      ] },
      { heading: 'The rest of C++' },
      'Everything a module can do, a script can do. What has no simpler form here has an exact one:',
      { list: [
        ['kmWritePointer, kmCondWrite32', '`kamek.pointer`, and `kamek.write32` with the old value as the third one'],
        ['kmBranchDefCpp(place, exit, void, …) { }', '`kamek.branch(place, "(…)", function(…) … end, exit)`'],
        ['kmCallDefCpp(place, bool, …) { }', '`kamek.call(place, "(…) -> bool", function(…) … end)`'],
        ['kmPatchExitPoint(f, place)', 'The fourth value of `kamek.branch` and `kamek.call`, or `kamek.registers().pc`'],
        ['asm void f() { }, kmBranchDefAsm', '`kamek.code([[ … ]])`, in the place of what a function takes'],
        ['A class with virtual functions, templates, two bases', '`cpp.class`, with `"virtual 0x50 name (…)"` for the table and `cpp.tie` in the constructor'],
        ['A pointer to a member, an address, volatile', '`cpp.ref`, `cpp.address`, `cpp.cast("u32*", 0xCC008000)[0]`'],
        ['union, bit fields', '`"f32 @0x90"` and `"u32 @0x90"` in the same class, `"u8 @0x10:3:1"` for some bits'],
        ['static OSThread, OSMutex, alarms, DVDOpen, NANDOpen', '`cpp.static("u8[0x318]")` as the room for a thread, `kamek.run` for the functions, and `cpp.callback(f, "(…)")` for the one the console calls'],
        ['GXBegin, GXPosition3f32', 'The same functions with `kamek.run`, from `draw` of a class of yours'],
        ['__attribute__((aligned(32)))', 'Nothing: what takes 32 bytes or more always begins at a multiple of 32.'],
        ['Several .cpp files and headers', 'Several scripts: one ends with `return`, the others say `require("Name")`.'],
      ] },
      'Two things are different. A script is slower than C++ where it reads the game\'s own data, so long loops over that go into `kamek.code`. And virtual base classes (`class A : virtual public B`) are not translated, nor are files in assembly (`.s`): none of the 205 public modules we tried uses either.',
      { heading: 'Let the editor do it' },
      { steps: [
        ['Press **From C++…** in **Scripts** and choose the folder of the module, or drop its `.zip` on the window.', 'The first time it needs the headers of Syati: **Download them**. If the module uses another one that is not there, **Get it…** finds it.'],
        ['Read the report.', 'Which functions were translated, which objects it brings, and what it could not do, with file and line.'],
        ['Press **Keep the script**.', 'It is a script like any other. It uses `cpp.class` and `kamek.`, so it is long: it does exactly what the C++ did.'],
      ] },
      { heading: 'Or write it again' },
      'A script that was translated works. One that was written again is ten times shorter. A lift from C++ with about a hundred lines in two files is this:',
      example(`-- Goes from its place to the end of its path and waits there.
object {
  model = "RailMoveNormalLift",
  solid = true,
  args = { speed = 10, waitSeconds = 1 },
}

function onStart()
  if not self.hasPath then return end
  while true do
    self:travelPath(args.speed)
    wait(args.waitSeconds)
    self.pathPosition = 0
  end
end`, 'The same lift in Lua', { try: true }),
      { tips: ['C++ modules and Lua scripts can be in one mod. **Modules** turns each of them on and off.', 'The code belongs to who wrote it: ask before you share a translation.'] },
    ],
    start: null,
  },
  {
    id: 'race', title: 'Project: a race against time',
    summary: 'Start, rings along a path, a clock, a reward for a good time: everything in one script.',
    text: [
      'A small game inside the galaxy. One object starts it, places rings along its path one after another, counts the time and gives the star.',
      { heading: 'What it needs in the galaxy' },
      { steps: [
        ['Place the script where the race begins and draw a path through the course.', 'The rings appear at the points of the path: put one wherever the player should pass.'],
        ['Connect the path to the object.', 'In the Inspector, or with **New path** while it is selected.'],
        ['Set the time.', 'Play it once yourself, and give a little more than you needed.'],
      ] },
      example(`-- A race: touch the start, follow the rings, be faster than the clock.
object {
  model = "HipDropSwitch",
  touch = 180,
  distance = 0,
  args = { seconds = 40, ringSize = 250 },
}

objects.prepare("Coin", 1) -- the ring: any small object will do

local racing = false

local function clock(seconds) return string.format("%.1f", math.max(0, seconds)) end

local function race()
  local frames = 0
  local limit = args.seconds * 60
  for number = 1, self.pathPoints do
    local place = self:pathPoint(number)
    local ring = objects.make("Coin", place)
    while player.position:distance(place) > args.ringSize do
      frames = frames + 1
      if frames % 6 == 0 then screen.message(clock((limit - frames) / 60)) end
      if frames >= limit or player.dead then
        if ring then ring:remove() end
        return false
      end
      wait()
    end
    if ring and not ring.removed then ring:remove() end
    sound.arpeggio("ME_MAGIC_L")
  end
  return true, frames / 60
end

function onTouch()
  if racing or not self.hasPath then return end
  racing = true
  for count = 3, 1, -1 do
    screen.message(tostring(count))
    sound.play("SE_SY_TIMER_A_1")
    wait(1)
  end
  local won, time = race()
  if won then
    kept.bestTime = math.min(kept.bestTime or time, time)
    screen.message("You made it! Best: " .. clock(kept.bestTime))
    self:dropStar()
  else
    screen.message("Too slow!")
  end
  wait(2)
  screen.clear()
  racing = false
end`, 'The whole race', { try: true }),
      { heading: 'How it is built' },
      { steps: [
        ['`race()` does the race and nothing else.', 'It gives back whether it was won and in what time. The start, the words and the reward are in `onTouch`.'],
        ['The loop inside waits one frame at a time.', 'So it can count the time, look for Mario and notice that he is lost, all at once.'],
        ['`return false` in the middle ends it.', 'What was put into the level is taken away before: the ring.'],
      ] },
      { heading: 'Go on from here' },
      { list: [
        ['A ghost to race', 'Move a second object with `followPath` at the speed of the time to beat.'],
        ['A gate', 'Give `self.switchA = true` instead of the star, and connect a door to that switch.'],
        ['Medals', '`if time < 30 then … elseif time < 40 then …` with different rewards.'],
      ] },
    ],
    start: null,
  },
  {
    id: 'boss', title: 'Project: a small boss',
    summary: 'Three rounds, attacks you can read, a weak moment, an entrance and an end.',
    text: [
      'A boss is an enemy with states whose rules change when it is hurt. Three things make it fair: the player sees every attack coming, there is a moment to hit back, and something always happens.',
      example(`-- Three hits. Each one makes it faster. It can only be hurt while it is dizzy.
object {
  model = "Kuribo",
  touch = 260,
  touchHeight = 200,
  falls = true,
  shadow = 200,
  distance = 0,
  args = { sees = 1500, hits = 3 },
}

local left, fighting, dizzy = args.hits, false, false
local home = self.position
self.scale = vec(4, 4, 4)

local function pose(name)
  if self:hasAnimation(name) then self:play(name) end
end

local function entrance()
  while not cutscene.start("bars") do wait() end
  camera.look(home + self.front * 1800 + self.up * 500, home + self.up * 200, 0.8)
  wait(1)
  pose("Run")
  camera.shake("strong")
  self:sound("SE_OJ_ONOFF_SWITCH_ON")
  wait(1)
  camera.back(0.8)
  cutscene.stop()
  music.play("STM_SMG2_BOSS_01A")
end

local function charge(speed)
  self:facePlayer()
  self:scaleTo(vec(4.4, 3.4, 4.4), 0.5) -- crouches first: the player sees it coming
  self:scaleTo(vec(4, 4, 4), 0.1)
  local target = self.position + self.front * 1600
  pose("Run")
  for i = 1, 70 do
    if self:moveTowards(target, speed) then break end
    wait()
  end
  camera.shake("normal")
end

local function rest(seconds)
  dizzy = true
  pose("Wait")
  for i = 1, seconds * 60 do
    if not dizzy then return end -- it was hit
    self.rotation = self.rotation + vec(0, 6, 0)
    wait()
  end
  dizzy = false
end

function onUpdate()
  if not fighting then
    if not self:isNearPlayer(args.sees) then return end
    entrance()
    fighting = true
  end
  if left <= 0 then return end
  local round = args.hits - left        -- 0, 1, 2
  for i = 1, round + 1 do charge(18 + round * 6) end
  rest(3 - round * 0.5)
end

function onTouch()
  if fighting and not dizzy and left > 0 then self:hurtPlayer("strong") end
end

function onHit(how)
  if not dizzy or left <= 0 then return end
  dizzy = false
  left = left - 1
  game.freeze(0.1)
  camera.shake("strong")
  self:dropStarBits(5)
  if how == "stomp" then player.jump(35) end
  if left > 0 then return end
  music.stop(1)
  self:scaleTo(vec(0.1, 0.1, 0.1), 1.5)
  self:dropStar()
  self:remove()
end`, 'The whole fight', { try: true }),
      { steps: [
        ['Every attack begins with a sign.', 'Half a second in which it crouches. Without it the player can only be hit, not learn.'],
        ['`dizzy` is the only moment it can be hurt.', '`onHit` looks at it first, and `onTouch` does not hurt during it: the player can walk up to it.'],
        ['`round` changes the numbers.', 'More charges, faster, less rest. The same code, another fight.'],
        ['`game.freeze(0.1)` stops everything for a blink.', 'With a shake of the camera a hit feels heavy.'],
        ['At the end: music, shrink, star, remove.', 'The star first: nothing runs after `self:remove()`.'],
      ] },
      { tips: ['Put a wall around the place, or an area of its own gravity: a boss that can be left is not one.', 'Use a model with animations for each part: `Ctrl+Space` in `self:play("")` lists what it has.'] },
    ],
    start: null,
  },
  {
    id: 'faster', title: 'Project: tools to test faster',
    summary: 'Jump straight into the galaxy you work on, skip explanations, and give yourself what you need with two buttons.',
    text: [
      'You will start the game hundreds of times. A script of the whole game can bring you to the place you are working on within seconds. Take it out before you share the mod.',
      example(`-- For testing only. Z + a button of the cross: coins, power, warp, life.
mod {}

local PLACE = "IslandFleetGalaxy" -- where to go, and which star
local STAR = 1

local gone = false

function onStart()
  game.loadProgress()  -- the save file with the most stars, without the screen to choose it
  game.knowItems()     -- no explanations of things met for the first time
end

function onLevelStart(galaxy)
  print("in", galaxy, "star", game.mission)
  if not gone and galaxy ~= PLACE then
    gone = true
    game.goTo(PLACE, STAR)
  end
end

function onUpdate()
  if not remote.held("Z") then return end
  if remote.pressed("up") then player.become("cloud") end
  if remote.pressed("left") then player.heal(3) end
  if remote.pressed("right") then game.addStarBits(100) end
  if remote.pressed("down") then game.goTo(PLACE, STAR) end
end`, 'A script to work with', { try: true }),
      { heading: 'See places and numbers while you play' },
      example(`-- Z + minus: writes where Mario is, to put it into a script.
mod {}

local inLevel = false
function onLevelStart() inLevel = true end
function onLevelEnd() inLevel = false end

function onUpdate()
  if not inLevel or not remote.held("Z") or not remote.pressed("minus") then return end
  local p = player.position
  print(string.format("vec(%.0f, %.0f, %.0f)", p.x, p.y, p.z), game.galaxy)
  screen.message(string.format("%.0f  %.0f  %.0f", p.x, p.y, p.z))
  wait(2)
  screen.clear()
end`, 'Where am I?', { try: true }),
      { steps: [
        ['Read the log of Dolphin.', '**View › Show Log**, and in the configuration of the log tick **OSReport**. The places are there to be copied.'],
        ['Keep two mods, or two versions of one.', 'Or leave the script out: **Export…** it into a file, delete it, and import it again next time.'],
      ] },
      { tips: ['`game.goTo(galaxy, star, start)` takes the number of a start point as third value: put one next to the thing you are working on.', '`onUpdate` of such a script also runs in menus. Ask for things of the level only between `onLevelStart` and `onLevelEnd`.'] },
    ],
    start: null,
  },
];
for (const l of MORE) l.start ??= `${l.text.find((p) => p?.try && p.code).code}\n`;
