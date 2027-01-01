// Step-by-step guides to using Lua on SMG2 inside SMG Advanced Editor.
// Focused on real galaxy objects, workflows, testing in Try it, and connecting scripts to the game.
import { Trial } from './run.js';
import { MORE } from './lessons-more.js';

/** Runs a script for some seconds in the built-in Trial simulator. */
export function play(result, seconds, events = [], { args = {}, path = null, look = null } = {}) {
  const t = new Trial(result, { args, path }), todo = [...events].sort((a, b) => a[0] - b[0]);
  for (let f = 0; f < seconds * 60; f++) { while (todo.length && todo[0][0] * 60 <= f) todo.shift()[1](t); t.step(); look?.(t); }
  return t;
}

const FIRST = [
  // ============================================================================================
  // 1. FIRST OBJECTS & HOW THE SYSTEM WORKS
  // ============================================================================================
  {
    id: 'object', title: 'Your first custom object',
    summary: 'How a Lua script becomes a real object you can place in any Galaxy 2 level — starting with a working moving platform.',
    text: [
      'In SMG Advanced Editor, each object script is a brand-new kind of Galaxy 2 object. You write the script once, test it live in **Try it** on the right, and then place as many copies as you want inside any galaxy.',
      'Look at the working platform script already running in the **Live sandbox** next to this text:',
      { code: '-- Goes up, waits, and comes back down.\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  shadow = 140,\n}\n\nlocal startPos = self.position\n\nfunction onStart()\n  while true do\n    self:moveTo(startPos + self.up * 500, 2)\n    wait(0.8)\n    self:moveTo(startPos, 2)\n    wait(0.8)\n  end\nend', caption: 'A complete custom platform script', try: true },
      { heading: 'How each part works' },
      { steps: [
        ['Line 1 (`-- Goes up…`) is the description.', 'A comment on the very first line is shown next to your script in the script list and in the galaxy catalogue.'],
        ['`object { … }` configures what the object has.', '`model` chooses its 3D look from ObjectData (any game model or custom model you imported). `solid = true` turns on its collision so Mario can stand on it. `shadow` adds a drop shadow underneath.'],
        ['`local startPos = self.position` saves where it was placed.', 'Code outside any function runs once when the galaxy loads, right after the object is placed at its position in the level.'],
        ['`function onStart()` begins as soon as the object appears.', 'Inside it, `self:moveTo(place, seconds)` slides the platform smoothly, and `wait(seconds)` pauses before the next line.'],
        ['`self.up * 500` always points away from the planet.', 'Instead of assuming "up" is always `+Y`, using `self.up` makes your platform work sideways or upside down on round planets too!'],
      ] },
      { heading: 'Putting it in a galaxy' },
      { steps: [
        ['Try changing `500` to `900` in the Live sandbox.', 'Watch **Try it** on the right update right away. If you want to save it into your mod, press **Keep in my mod** above the sandbox.'],
        ['Place it in any open galaxy.', 'In **Scripts**, press **Place** above your script (or in the 3D editor open **Add › Object › Your scripts**).'],
        ['Press `F5` to test in Dolphin.', 'The editor compiles your Lua scripts into the game automatically — no C++ compiler is needed.'],
      ] },
      { heading: 'Most useful options inside object { }' },
      { list: [
        ['model = "Name"', 'Model name from ObjectData (leave empty `""` for an invisible trigger/controller).'],
        ['solid = true', 'Lets Mario stand on the model and collide with it (requires collision on the model).'],
        ['animation = "Wait"', 'Starts an animation automatically when the object spawns.'],
        ['touch = 150', 'Size of the touch area that detects Mario touching, spinning, or stomping it.'],
        ['falls = true', 'Turns on gravity so the object falls and lands on floors.'],
        ['distance = 5000', 'Hides/pauses the object beyond this distance (`0` = always stays active).'],
      ] },
      { tips: [
        'Each copy you place in a galaxy gets its own separate `startPos` and variables — moving one never breaks the others.',
        'If Mario falls through a `solid = true` object in-game, open that model in **Models** to check whether it has collision (or generate collision from its mesh).',
      ] },
    ],
    start: '-- Goes up, waits, and comes back down.\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  shadow = 140,\n}\n\nlocal startPos = self.position\n\nfunction onStart()\n  while true do\n    self:moveTo(startPos + self.up * 500, 2)\n    wait(0.8)\n    self:moveTo(startPos, 2)\n    wait(0.8)\n  end\nend\n',
  },

  {
    id: 'events', title: 'Events, waits & doing two things at once',
    summary: 'When the game calls your functions, how wait() works without freezing the game, and how to run two motions together with start().',
    text: [
      'Your script does not have to check everything manually. Instead, you write named **event functions** (like `onStart`, `onUpdate`, `onTouch`, `onSwitchOn`), and the game calls them for you whenever those moments happen.',
      { code: '-- Spins non-stop, and lifts up whenever Mario steps on it.\nobject {\n  model = "YoshiHomeLift",\n  solid = true,\n  touch = 450,\n}\n\nlocal home = self.position\nlocal rising = false\n\nfunction onStart()\n  start(function()\n    while true do\n      self:turnBy(vec(0, 360, 0), 4, "steady")\n    end\n  end)\nend\n\nfunction onTouch()\n  if rising then return end\n  rising = true\n  self:moveTo(home + self.up * 450, 1.5)\n  wait(1)\n  self:moveTo(home, 1.5)\n  rising = false\nend', caption: 'Spinning continuously while also reacting to onTouch()', try: true },
      { heading: 'How the event system works' },
      { steps: [
        ['Only write the events you actually need.', 'If you only need `onTouch()`, leave out all the other events. Press **Touch** in **Try it** to test the example above!'],
        ['`wait()` and glides only pause their own event.', 'While `onTouch()` is waiting inside `self:moveTo(...)`, Mario still moves at 60 FPS and the spin loop keeps spinning.'],
        ['Use a flag (`rising`) to prevent overlapping triggers.', 'Without `if rising then return end`, touching the lift twice while it is moving would run `onTouch()` again on top of itself.'],
        ['Use `start(function() … end)` to run two loops at once.', '`start()` launches a background task on this object and returns a handle you can cancel anytime with `stop(task)`.'],
        ['Use `every(seconds)` inside `onUpdate()` for timers.', 'Because `onUpdate()` runs 60 times a second, calling `wait()` inside it pauses `onUpdate()` until the wait finishes. Use `if every(2) then … end` when you want a periodic check without pausing the rest of `onUpdate()`.'],
      ] },
      { heading: 'Main events on an object' },
      { list: [
        ['onStart()', 'Runs once when the object appears in the level.'],
        ['onUpdate(seconds)', 'Runs every frame (60 times per second; `seconds` is `1/60`).'],
        ['onTouch() / onLeave()', 'Mario enters or leaves the `touch` radius.'],
        ['onSpin() / onStomp() / onGroundPound() / onStarBit()', 'Mario attacks the object in a specific way.'],
        ['onSwitchOn() / onSwitchOff()', 'The object\'s Switch A turns on or off (plus `onSwitchBOn` / `onSwitchBOff` for Switch B).'],
        ['onLand() / onWall() / onPathEnd()', 'Hits the floor, bumps a wall, or reaches the end of a path.'],
        ['onMessage(name, value, from)', 'Receives a message sent by another script.'],
        ['onHit(how, by)', 'Anything hits it: `how` says with what, `by` is the thing that did it. In place of the four events above when you want one function for all.'],
        ['onObjectTouch(other) / onObjectLeave(other)', 'Another object, not Mario, begins or stops touching it: a Koopa shell, a crate, an enemy.'],
        ['onAppear() / onRemove()', 'It comes back after it was away, or goes away. `onRemove` cannot wait: give back what you took, such as the camera or `player.control`.'],
        ['onSleep() / onWake()', 'It falls asleep far from the camera (with `distance`) and wakes up again: stop and start what should not go on unseen. `self.asleep` tells another script whether it does.'],
      ] },
      { tips: [
        'If an object is removed with `self:remove()`, all of its running `wait()` calls and `start()` tasks stop automatically.',
        'Switch events automatically cancel the opposite switch event — so if Switch A turns off while a door is still opening, `onSwitchOff()` smoothly takes over.',
      ] },
    ],
    start: '-- Spins non-stop, and lifts up whenever Mario steps on it.\nobject {\n  model = "YoshiHomeLift",\n  solid = true,\n  touch = 450,\n}\n\nlocal home = self.position\nlocal rising = false\n\nfunction onStart()\n  start(function()\n    while true do\n      self:turnBy(vec(0, 360, 0), 4, "steady")\n    end\n  end)\nend\n\nfunction onTouch()\n  if rising then return end\n  rising = true\n  self:moveTo(home + self.up * 450, 1.5)\n  wait(1)\n  self:moveTo(home, 1.5)\n  rising = false\nend\n',
  },

  {
    id: 'args', title: 'Per-object settings in the Inspector (args)',
    summary: 'Make one script reusable everywhere by giving each placed copy its own Inspector options.',
    text: [
      'You do not need separate scripts for a short lift, a tall lift, and a fast lift. By adding `args = { … }` inside `object { }`, the galaxy Inspector automatically shows named fields for every copy you place.',
      { code: '-- One lift script, configurable per placed object in the Inspector.\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  args = {\n    height = 600,\n    timeTenths = 20,\n    startAtTop = false,\n  },\n}\n\nlocal low = self.position\nlocal high = low + self.up * args.height\nlocal duration = math.max(0.2, args.timeTenths / 10)\n\nfunction onStart()\n  if args.startAtTop then self.position = high end\n  while true do\n    self:moveTo(high, duration)\n    wait(0.8)\n    self:moveTo(low, duration)\n    wait(0.8)\n  end\nend', caption: 'Inspector options via args = { … }', try: true },
      { heading: 'How args work in the galaxy editor' },
      { steps: [
        ['Declare up to 8 options with their default values.', 'Each entry maps in order to Galaxy 2\'s `Obj_arg0` through `Obj_arg7`. Numbers become number fields; `true`/`false` become checkboxes.'],
        ['Read them anywhere in your script as `args.name`.', 'Look at **Try it** on the right: every option in `args` already shows up as a live control so you can test different values right away!'],
        ['Leave a field untouched to keep the script\'s default.', 'In Galaxy 2, `-1` means "use the default". If you later change `height = 600` to `height = 800` in the script, every placed object that didn\'t override it updates automatically.'],
        ['Use tenths when you need decimals.', 'Galaxy 2 stores `Obj_arg` values as whole numbers. Asking for `timeTenths = 20` and dividing by `10` gives smooth `0.1`-second steps in the Inspector.'],
      ] },
      { warn: 'Always add new options at the **end** of `args = { … }`. Inserting a new option in the middle shifts the slot numbers of objects already placed in your galaxies.' },
      { tips: [
        'If the Inspector shows `Arg 0`, `Arg 1` instead of your names, check the Problems bar at the bottom of your script — a syntax mistake prevents the Inspector from reading `args`.',
      ] },
    ],
    start: '-- Configurable lift: tweak height, timeTenths, and startAtTop in Try it!\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  args = {\n    height = 500,\n    timeTenths = 15,\n    startAtTop = false,\n  },\n}\n\nlocal low = self.position\nlocal high = low + self.up * args.height\nlocal duration = math.max(0.2, args.timeTenths / 10)\n\nfunction onStart()\n  if args.startAtTop then self.position = high end\n  while true do\n    self:moveTo(high, duration)\n    wait(0.6)\n    self:moveTo(low, duration)\n    wait(0.6)\n  end\nend\n',
  },

  // ============================================================================================
  // 2. MOVEMENT, PATHS & WORLD PHYSICS
  // ============================================================================================
  {
    id: 'motion', title: 'Moving, turning & scaling on planets',
    summary: 'Move smoothly relative to planet gravity using self.up, self.front, easing modes, and 3D vec math.',
    text: [
      'In Super Mario Galaxy 2, planets curve in every direction. Instead of guessing world `X / Y / Z`, use `self.up` (away from the ground) and `self.front` (the direction the object faces) so your object works at any angle.',
      { code: '-- Glides up, spins around, pulses its size, and returns smoothly.\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n}\n\nlocal home = self.position\n\nfunction onStart()\n  while true do\n    self:moveTo(home + self.up * 450, 1.5, "smooth")\n    self:turnBy(vec(0, 180, 0), 1.0, "smooth")\n    self:scaleTo(vec(1.2, 1.2, 1.2), 0.35)\n    wait(0.4)\n    self:scaleTo(vec(1, 1, 1), 0.35)\n    self:moveTo(home, 1.5, "steady")\n    wait(0.6)\n  end\nend', caption: 'Combining moveTo, turnBy, and scaleTo', try: true },
      { heading: 'Working with positions & directions' },
      { steps: [
        ['Choose `"smooth"` or `"steady"` easing.', 'By default, `moveTo`, `moveBy`, `turnTo`, `turnBy`, and `scaleTo` ease in and out (`"smooth"`). Pass `"steady"` at the end for constant speed — ideal for continuous spinning or elevators.'],
        ['Use `self.position`, `self.rotation`, `self.scale` for frame-by-frame motion.', 'Inside `onUpdate()`, you can update them directly (for example `self.rotation.y = self.rotation.y + 2` or `math.sin(self.time)` bobbing).'],
        ['Combine directions with `vec` math.', 'Multiply a unit direction (`self.up`, `self.front`) by a distance in SMG units, or compute a sideways axis with `self.up:cross(self.front):unit()`.'],
      ] },
      { code: '-- Side-to-side sway perpendicular to planet gravity\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n}\n\nlocal home = self.position\n\nfunction onUpdate()\n  local side = self.up:cross(self.front):unit()\n  self.position = home + side * (math.sin(self.time * 1.8) * 350)\nend', caption: 'Planet-safe sideways oscillation using :cross() and :unit()', try: true },
      { heading: 'Useful transform & vec helpers' },
      { list: [
        ['self.up / self.front', 'Unit vectors pointing away from gravity and forward along the object\'s rotation.'],
        ['self:moveTo / moveBy', 'Smooth glide to an exact spot or by a relative offset.'],
        ['self:turnTo / turnBy', 'Smooth rotation in degrees (e.g. `vec(0, 90, 0)` turns 90° around Y).'],
        ['self:scaleTo(size, sec)', 'Smoothly scales the model (avoid `0` if solid — shrink to `vec(0.01, 0.01, 0.01)` then hide).'],
        ['a:distance(b) / v:length()', 'Distance between two points, or length of a vector.'],
        ['v:unit() / a:cross(b)', 'Normalizes a vector to length 1, or finds the direction perpendicular to two vectors.'],
      ] },
      { tips: [
        'Size guide for SMG2 units: Mario is ~150 units tall, a Coin is ~70 units wide, and a normal long jump covers ~700–900 units.',
        'In the 3D galaxy view, press `G` to align a placed object to the planet surface so `self.up` points straight out of the ground.',
      ] },
    ],
    start: '-- Glides up, spins around, pulses its size, and returns smoothly.\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n}\n\nlocal home = self.position\n\nfunction onStart()\n  while true do\n    self:moveTo(home + self.up * 450, 1.5, "smooth")\n    self:turnBy(vec(0, 180, 0), 1.0, "smooth")\n    self:scaleTo(vec(1.2, 1.2, 1.2), 0.35)\n    wait(0.4)\n    self:scaleTo(vec(1, 1, 1), 0.35)\n    self:moveTo(home, 1.5, "steady")\n    wait(0.6)\n  end\nend\n',
  },

  {
    id: 'path', title: 'Following paths drawn in the galaxy',
    summary: 'Drive moving platforms and actors along 3D paths from the galaxy editor, and detect when Mario rides them.',
    text: [
      'When you want a platform to follow curves around a planet or weave between obstacles, draw a path in the 3D editor (**Add › Path**) and link it to your scripted object.',
      { code: '-- Ferry that waits until Mario stands on it, rides to the end, and returns.\nobject {\n  model = "RailMoveNormalLift",\n  solid = true,\n  args = { speed = 14 },\n}\n\nfunction onUpdate()\n  if not self.hasPath then return end\n  if self.carriesPlayer or self.pathPosition > 0 then\n    if self:followPath(args.speed, "back") then\n      self:sound("SE_OJ_ONOFF_SWITCH_ON")\n    end\n  end\nend', caption: 'Rider-activated shuttle along a galaxy path', try: true },
      { heading: 'Step by step: connecting a path' },
      { steps: [
        ['Draw a path in the 3D editor.', 'Use **Add › Path**, place your control points, and note the path number.'],
        ['Link the path in the Inspector.', 'Select your placed scripted object in the galaxy and assign that path under **Path** (`CommonPath_ID`).'],
        ['Check `self.hasPath` before moving.', 'That way, if you forget to assign a path on one copy, the script stays safe instead of doing nothing unexpectedly.'],
        ['Pick how it moves at the end.', 'Call `self:followPath(speed, "loop")` to wrap back to the start, `"back"` to bounce back and forth, or `"stop"` to halt at the end. It returns `true` on the frame an end is reached!'],
        ['Use `self.carriesPlayer` for rider-triggered lifts.', 'Whenever `solid = true`, `self.carriesPlayer` is `true` while Mario is standing on your platform.'],
      ] },
      { heading: 'Path properties & methods' },
      { list: [
        ['self:followPath(speed, atEnd)', 'Moves `speed` units along the path for one frame (use in `onUpdate`).'],
        ['self:travelPath(speed)', 'Moves from start to end and waits until finished (use in `onStart` or `onSwitchOn`).'],
        ['self.hasPath / self.pathLength', 'Whether a path is linked, and its total length in SMG units.'],
        ['self.pathPosition', 'Current distance along the path (you can assign `self.pathPosition = 0` to jump to the start).'],
        ['self:pathPoint(n) / pathPlace(d)', '3D position of control point `n` (1-based) or at distance `d`.'],
      ] },
      { tips: [
        'In **Try it**, any script that mentions `followPath`, `travelPath`, or `hasPath` automatically gets a yellow test rail so you can watch it travel right here.',
        'When the level starts, the game automatically snaps a path-following object onto the closest point of its assigned path.',
      ] },
    ],
    start: '-- Continuous moving platform along its linked path.\nobject {\n  model = "RailMoveNormalLift",\n  solid = true,\n  args = { speed = 14 },\n}\n\nfunction onUpdate()\n  if not self.hasPath then return end\n  if self:followPath(args.speed, "loop") then\n    self:sound("SE_OJ_ONOFF_SWITCH_ON")\n    print("Finished lap of", math.floor(self.pathLength), "units")\n  end\nend\n',
  },

  {
    id: 'physics', title: 'Gravity, walls & checking the world',
    summary: 'Make objects fall, hop, stop at walls, detect ledges before walking off, and check water or line of sight.',
    text: [
      'Platforms float wherever you tell them to go, but enemies, crates, and bouncing objects need real gravity and floor/wall collisions. Enabling `falls = true` or `bumps = true` turns on SMG2\'s physics solver for your object.',
      { code: '-- Walks forward, turns around before walking off a ledge, and bounces off walls.\nobject {\n  model = "Kuribo",\n  falls = true,\n  bumps = true,\n  size = 60,\n  shadow = 60,\n  args = { speed = 5 },\n}\n\nfunction onUpdate()\n  if not self.onGround then return end\n  local ahead = self.position + self.front * 90 + self.up * 60\n  if not world.ground(ahead, 180) then\n    self.rotation.y = (self.rotation.y + 180) % 360\n  else\n    self.position = self.position + self.front * args.speed\n  end\nend\n\nfunction onWall()\n  self.rotation.y = (self.rotation.y + 180) % 360\nend', caption: 'Ledge-aware patrolling character', try: true },
      { heading: 'How it works' },
      { steps: [
        ['Turn on physics in `object { }`.', '`falls = true` pulls the object toward the planet and lands it on floors. `bumps = true` stops it at walls. `size` sets the collision sphere radius (match roughly half the width of your model).'],
        ['Use `self:jump(power)` to hop.', 'Works automatically whenever `falls = true`. When the object touches back down, `onLand()` fires.'],
        ['Check for floors ahead with `world.ground(pos, depth)`.', 'In the example above, we look slightly ahead and above the character (`ahead`), then cast 180 units down. If `world.ground` returns `nil`, there is a pit ahead, so it turns 180°!'],
        ['Check walls or line of sight with `world.ray(from, to)`.', 'Returns the first solid hit point between two positions, or `nil` if the view is clear — great for making enemies spot Mario only when no wall is in the way.'],
      ] },
      { heading: 'Physics & world query helpers' },
      { list: [
        ['self.onGround / self.onWall', 'True while touching a floor or wall (`onLand()` and `onWall()` fire on impact).'],
        ['self:jump(power)', 'Launches this object upward against local planet gravity.'],
        ['world.ground(pos, depth)', 'Finds the floor below `pos` (up to `depth` units), or returns `nil`.'],
        ['world.ray(from, to)', 'Checks for solid collision along a straight line; returns the hit point or `nil`.'],
        ['world.gravity(pos)', 'Unit vector pointing in the direction gravity pulls at `pos`.'],
        ['world.inWater(pos) / world.inArea("Name", pos)', 'Checks if a spot is inside water or any named Area (like `"DeathArea"`).'],
      ] },
      { tips: [
        'In the sandbox right now, the hopping Goomba uses `onLand()` + `self:jump()` so you can see gravity physics working live in **Try it**.',
      ] },
    ],
    start: '-- Hops continuously whenever it lands on the ground.\nobject {\n  model = "Kuribo",\n  falls = true,\n  size = 60,\n  shadow = 60,\n  args = { jumpPower = 24 },\n}\n\nfunction onStart()\n  self:jump(args.jumpPower)\nend\n\nfunction onLand()\n  self:sound("SE_OJ_ONOFF_SWITCH_ON")\n  wait(0.5)\n  self:jump(args.jumpPower)\nend\n',
  },

  // ============================================================================================
  // 3. PLAYER, ENEMIES, VISUALS & GALAXY WIRING
  // ============================================================================================
  {
    id: 'player', title: 'Reacting to Mario, power-ups & Wii Remote',
    summary: 'Set up touch areas, launch or transform Mario, and react to Wii Remote & Nunchuk buttons.',
    text: [
      'Scripts can interact directly with Mario (or Luigi) — bouncing him into the air, pushing him like wind, giving him any power-up, or reacting to buttons on the Wii Remote.',
      { code: '-- Trampoline: normal stomp bounces, ground pound launches extra high, Z+B gives Fire Mario.\nobject {\n  model = "DrumTrampoline",\n  solid = true,\n  touch = 650,\n  touchHeight = 350,\n  args = { power = 42 },\n}\n\nfunction onStomp()\n  player.jump(args.power)\n  self:play("Bound")\n  remote.rumble("normal")\nend\n\nfunction onGroundPound()\n  player.throw(self.front * 18 + self.up * (args.power * 1.5))\n  self:play("Bound")\n  remote.rumble("strong")\nend\n\nfunction onUpdate()\n  if remote.held("Z") and remote.pressed("B") then\n    if player.is("fire") then player.losePower() else player.become("fire") end\n  end\nend', caption: 'Interactive launch pad + button combo power-up', try: true },
      { heading: 'Tuning touch areas & player actions' },
      { steps: [
        ['Size `touch` and `touchHeight` visually in **Try it**.', 'Click the **Touch area** button in **Try it** to see the exact hit sphere around your model. If Mario doesn\'t trigger your object in-game, `touch` is usually too small or `touchHeight` is too low!'],
        ['Bounce or launch Mario with `player.jump` and `player.throw`.', '`player.jump(45)` launches straight up; `player.throw(vec)` launches in any 3D direction. Use `player.push(vec)` every frame in `onUpdate` for wind or conveyor belts.'],
        ['Change power-ups anytime.', '`player.become("cloud")` transforms Mario (`"normal"`, `"bee"`, `"boo"`, `"spring"`, `"fire"`, `"ice"`, `"cloud"`, `"rock"`, `"rainbow"`). Check his form with `player.is("fire")` or `player.is("yoshi")`.'],
        ['Read Wii Remote & Nunchuk inputs with `remote.*`.', '`remote.held("Z")` stays true while held; `remote.pressed("B")` is true only on the single frame it was pressed — combine them for clean button combos!'],
      ] },
      { heading: 'Useful player & remote helpers' },
      { list: [
        ['player.position / player.velocity', 'Mario\'s feet position and velocity (both writable — assign `player.position` to teleport him!). `player.center` is the middle of his body: aim at that.'],
        ['player.up / player.front / player.rotation', 'Away from the ground he stands on, where he looks, and his angles.'],
        ['player.onGround / player.rising / player.flying / player.swimming', 'Where he is: standing, going up in a jump, flying, in the water.'],
        ['player.spinning / player.pounding / player.crouching / player.hanging / player.carrying', 'What he is doing.'],
        ['player.life / player.hurt / player.dead / player.luigi', 'How he is, and whether it is Luigi.'],
        ['player.control = false / player.visible = false', 'Locks player movement for custom gimmicks, or hides him (always set back to `true` when done!).'],
        ['player.play("Name")', 'Plays one of his animations, for example in a cutscene.'],
        ['player.inArea("WaterArea")', 'He is inside an area of this kind. `world.inArea` asks the same for any place.'],
        ['player.heal(n) / player.kill()', 'Restores health or triggers instant defeat.'],
        ['remote.held / pressed(btn)', 'Buttons: `"A"`, `"B"`, `"C"`, `"Z"`, `"up"`, `"down"`, `"left"`, `"right"`, `"plus"`, `"minus"`.'],
        ['remote.stickX / stickY / shaken / rumble(how)', 'Nunchuk stick (`-1` to `1`), shake detection, and `"weak"` / `"normal"` / `"strong"` rumble.'],
      ] },
      { tips: [
        'Any button you use in `remote.held(...)` or `remote.pressed(...)` automatically appears as a clickable test button under **Remote** in **Try it**!',
      ] },
    ],
    start: '-- Trampoline: test Jump on it, Ground pound, and Z+B in Try it!\nobject {\n  model = "DrumTrampoline",\n  solid = true,\n  touch = 650,\n  touchHeight = 350,\n  args = { power = 42 },\n}\n\nfunction onStomp()\n  player.jump(args.power)\n  self:play("Bound")\n  remote.rumble("normal")\nend\n\nfunction onGroundPound()\n  player.throw(self.front * 18 + self.up * (args.power * 1.5))\n  self:play("Bound")\n  remote.rumble("strong")\nend\n\nfunction onUpdate()\n  if remote.held("Z") and remote.pressed("B") then\n    if player.is("fire") then player.losePower() else player.become("fire") end\n  end\nend\n',
  },

  {
    id: 'combat', title: 'Enemies, attacks (onHit) & rewards',
    summary: 'Build a multi-HP enemy that chases Mario, handles every attack type, drops coins or a Power Star, and triggers SW_DEAD.',
    text: [
      'When making custom enemies or destructible targets, **`onHit(how, by)`** handles every attack Mario can perform in one place — spin, stomp, ground pound, Star Bits, fireballs, Koopa shells, explosions, drills, and more.',
      { code: '-- 3-HP enemy that chases Mario, takes damage, drops loot, and disappears.\nobject {\n  model = "Kuribo",\n  touch = 110,\n  touchHeight = 70,\n  falls = true,\n  shadow = 60,\n  args = { hp = 3, sees = 1200, speed = 5 },\n}\n\nlocal hp = args.hp\nlocal stunned = false\n\nfunction onUpdate()\n  if stunned then return end\n  if self:isNearPlayer(args.sees) then\n    self:turnTowards(player.position, 8)\n    self.position = self.position + self.front * args.speed\n    if not self:isPlaying("Run") then self:play("Run") end\n  elseif not self:isPlaying("Wait") then\n    self:play("Wait")\n  end\nend\n\nfunction onTouch()\n  if not stunned then self:hurtPlayer("normal") end\nend\n\nfunction onHit(how)\n  if stunned then return end\n  local dmg = (how == "pound" or how == "explosion") and 2 or 1\n  if how == "stomp" then player.jump(26) end\n  hp = hp - dmg\n  if hp <= 0 then\n    self:dropCoins(5)\n    self:dropStarBits(5)\n    self:remove()\n    return\n  end\n  stunned = true\n  self:jump(22)\n  wait(0.7)\n  stunned = false\nend', caption: 'Complete multi-HP custom enemy', try: true },
      { heading: 'Step by step: building fair combat' },
      { steps: [
        ['Move toward Mario only when nearby.', '`self:isNearPlayer(1200)` checks distance cleanly, and `self:turnTowards(player.position, 8)` rotates smoothly up to 8° per frame toward him.'],
        ['Hurt Mario on contact in `onTouch()`.', '`self:hurtPlayer("normal")` deals damage (`"normal"`, `"strong"`, `"fire"`, `"electric"`, or `"freeze"`). Galaxy 2 automatically handles Mario\'s invulnerability frames.'],
        ['Handle every attack inside `onHit(how)`.', '`how` tells you what hit it: `"spin"`, `"stomp"`, `"pound"`, `"star bit"`, `"fireball"`, `"shell"`, `"explosion"`, `"rock"`, `"star"`, `"drill"`, or `"kick"`.'],
        ['Give brief stun/invulnerability after a hit.', 'Setting `stunned = true`, hopping up with `self:jump(22)`, and waiting `0.7` seconds stops a single attack from draining all HP at once.'],
        ['Drop loot BEFORE calling `self:remove()`.', '`self:remove()` immediately kills the object, stops its script, and turns on its Dead Switch (`SW_DEAD`) so native doors or stars can react!'],
      ] },
      { heading: 'Reward & removal helpers' },
      { list: [
        ['self:dropCoins(n)', 'Pops `n` coins out of the object\'s position.'],
        ['self:dropStarBits(n)', 'Scatters `n` Star Bits around the object.'],
        ['self:dropStar()', 'Spawns the mission\'s Power Star here (make sure a Power Star is placed in the galaxy!).'],
        ['self:remove()', 'Removes the object and activates its `SW_DEAD` switch.'],
      ] },
      { warn: 'Always call `self:dropCoins()`, `self:dropStarBits()`, or `self:dropStar()` **before** `self:remove()` — no code runs after `self:remove()`.' },
    ],
    start: '-- Multi-HP enemy: drag Player is at closer, then click Jump on it or Spin in Try it!\nobject {\n  model = "Kuribo",\n  touch = 110,\n  touchHeight = 70,\n  falls = true,\n  shadow = 60,\n  args = { hp = 3, sees = 1200, speed = 5 },\n}\n\nlocal hp = args.hp\nlocal stunned = false\n\nfunction onUpdate()\n  if stunned then return end\n  if self:isNearPlayer(args.sees) then\n    self:turnTowards(player.position, 8)\n    self.position = self.position + self.front * args.speed\n    if not self:isPlaying("Run") then self:play("Run") end\n  elseif not self:isPlaying("Wait") then\n    self:play("Wait")\n  end\nend\n\nfunction onTouch()\n  if not stunned then self:hurtPlayer("normal") end\nend\n\nfunction onHit(how)\n  if stunned then return end\n  local dmg = (how == "pound" or how == "explosion") and 2 or 1\n  if how == "stomp" then player.jump(26) end\n  hp = hp - dmg\n  print("Hit by", how, "— HP left:", hp)\n  if hp <= 0 then\n    self:dropCoins(5)\n    self:dropStarBits(5)\n    self:remove()\n    return\n  end\n  stunned = true\n  self:jump(22)\n  wait(0.7)\n  stunned = false\nend\n',
  },

  {
    id: 'models', title: 'Animations, parts, visibility & dialogue',
    summary: 'Play model animations, hide parts or disable collision at runtime, and make custom NPCs speak real galaxy messages.',
    text: [
      'A custom object can use any model in Galaxy 2 — including custom models you imported or unique retextured copies. You can play its animations, toggle its visibility and collision on the fly, and even attach real galaxy dialogue.',
      { code: '-- Talking Toad NPC who greets Mario and hands out coins on the first chat.\nobject {\n  model = "Kinopio",\n  animation = "Wait",\n  touch = 130,\n  touchHeight = 80,\n  shadow = 60,\n  talk = "Kinopio000",\n  args = { coins = 10 },\n}\n\nfunction onUpdate()\n  if self:isNearPlayer(900) then\n    self:turnTowards(player.position, 6)\n  end\n  if self:canTalk() and not kept.paidByToad then\n    kept.paidByToad = true\n    self:play("Joy")\n    self:dropCoins(args.coins)\n    wait(1.5)\n    self:play("Wait")\n  end\nend', caption: 'Animated talking NPC linked to a galaxy Dialogue entry', try: true },
      { heading: 'Animations, collision & parts' },
      { steps: [
        ['Find animation and bone names easily.', 'Press `Ctrl+Space` inside the quotes of `self:play("")` to see every animation inside the chosen model — or open the model in **Models** to preview its animations and skeleton bones.'],
        ['Avoid restarting animations every frame.', 'Inside `onUpdate()`, check `if not self:isPlaying("Run") then self:play("Run") end` so the animation doesn\'t reset to frame 0 sixty times a second.'],
        ['Toggle visibility and collision for disappearing platforms.', 'Set `self.visible = false` and `self.solid = false` to make a platform vanish cleanly, then turn both back to `true` when it returns.'],
        ['Connect galaxy dialogue with `talk = "Label"`.', 'Create or inspect the message label in the **Dialogue** workspace for that galaxy. Calling `self:canTalk()` in `onUpdate()` shows the speech prompt when Mario walks up and returns `true` when he finishes reading!'],
      ] },
      { code: '-- Disappearing platform that warns, shrinks away, and comes back\nobject {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  touch = 320,\n  args = { staySeconds = 2, goneSeconds = 3 },\n}\n\nlocal active = false\n\nfunction onTouch()\n  if active then return end\n  active = true\n  wait(args.staySeconds)\n  self:scaleTo(vec(0.01, 0.01, 0.01), 0.3)\n  self.solid = false\n  self.visible = false\n  wait(args.goneSeconds)\n  self.visible = true\n  self.solid = true\n  self:scaleTo(vec(1, 1, 1), 0.3)\n  active = false\nend', caption: 'Toggling self.visible and self.solid cleanly', try: true },
      { heading: 'Visual & dialogue helpers' },
      { list: [
        ['self:play("Name") / self:playAndWait("Name")', 'Starts an animation, or plays it and waits until it finishes. `self.animation` is the one going on.'],
        ['self.animationSpeed / self.animationFrame', 'Speed multiplier (`2` = double speed, `0` = freeze) and current frame number.'],
        ['self:jointPosition("Bone")', 'Live 3D world position of a skeleton bone (great for spawning projectiles from a hand!).'],
        ['self:showPart("Bone") / self:hidePart("Bone")', 'Shows or hides one bone and its geometry at runtime.'],
        ['self:effect("Name") / stopEffect("Name")', 'Starts or stops a particle effect (`effects = "Group"` overrides the default model effect group).'],
        ['self:canTalk() / self:talk()', 'Prompts Mario to press A (`onUpdate`), or opens the dialogue immediately (`onTouch` / cutscene). `self.talking` is true while it speaks.'],
      ] },
      { warn: 'The label in `talk = "…"` must exist in **that galaxy\'s** dialogue file (check or add it under **Dialogue**).' },
    ],
    start: '-- Talking Toad NPC: turn Player is at closer to watch him turn and greet Mario.\nobject {\n  model = "Kinopio",\n  animation = "Wait",\n  touch = 130,\n  touchHeight = 80,\n  shadow = 60,\n  talk = "Kinopio000",\n  args = { coins = 10 },\n}\n\nfunction onUpdate()\n  if self:isNearPlayer(900) then\n    self:turnTowards(player.position, 6)\n  end\n  if self:canTalk() then\n    self:play("Joy")\n    self:dropCoins(args.coins)\n    wait(1.5)\n    self:play("Wait")\n  end\nend\n',
  },

  {
    id: 'galaxy', title: 'Switches, cutscenes, audio & spawning',
    summary: 'Wire scripted objects to native galaxy switches, direct camera reveals, play sounds/music, and spawn objects safely.',
    text: [
      'Your scripts can connect seamlessly to every built-in Galaxy 2 feature — doors, stars, switches, camera cutscenes, music, and other objects in the level.',
      { code: '-- Door that opens with a camera reveal when Switch A turns on (flip Switch A in Try it!).\nobject {\n  model = "WaterFortressDoor",\n  solid = true,\n  args = { height = 900 },\n}\n\nlocal low = self.position\nlocal opened = false\n\nfunction onSwitchOn()\n  if opened then return end\n  opened = true\n  while not cutscene.start("bars") do wait() end\n  local eye = low + self.front * 2200 + self.up * 800\n  camera.look(eye, low + self.up * 300, 1)\n  wait(1)\n  camera.shake("normal")\n  sound.arpeggio("ME_MAGIC_L")\n  self:moveTo(low + self.up * args.height, 2)\n  wait(0.5)\n  camera.back(1)\n  cutscene.stop()\nend', caption: 'Switch-triggered door with cinematic camera & arpeggio', try: true },
      { heading: '1. Switches (zone vs galaxy)' },
      { steps: [
        ['Wire switches in the galaxy Inspector.', 'Under **Switches**, assign `SW_A` or `SW_B` to link your script with native doors, stars, or buttons. Read or change them via `self.switchA` / `self.switchB`, or react in `onSwitchOn()` / `onSwitchOff()`.'],
        ['Remember switch ranges.', 'Switches `0` to `127` only work inside the same zone; `1000` to `1127` are shared across the whole galaxy. There are no others. You can also read/trigger any switch number directly with `switches.isOn(id)` and `switches.turnOn(id)`.'],
      ] },
      { heading: '2. Cutscenes, camera, screen & audio' },
      { steps: [
        ['Always loop `while not cutscene.start("bars") do wait() end`.', 'This waits cleanly if another cutscene is already playing, freezes Mario and enemies, and adds cinema bars.'],
        ['Always finish with `camera.back()` and `cutscene.stop()`.', 'Never return early in the middle of a cutscene without calling `cutscene.stop()`, or Mario will stay frozen!'],
        ['Play sounds, music, and screen fades.', 'Use `self:sound("SE_…")` for 3D sounds from the object, `sound.play("SE_SY_…")` for UI sounds, `music.play("…")` / `music.back()` for BGM, and `screen.close(0.5, "fade")` / `screen.open(0.5, "fade")` for transitions.'],
      ] },
      { heading: '3. Spawning objects & talking between scripts' },
      'Galaxy 2 only lets objects load their models when the galaxy opens — creating an uncached object mid-level would crash on Wii. So spawning always uses two simple steps: **`objects.prepare()` at the top of the file**, and **`objects.make()` when you want to spawn one**.',
      { code: '-- Box that spawns up to 3 Goombas when spun, and clears them on a "reset" message.\nobject {\n  model = "PunchBox",\n  solid = true,\n  touch = 150,\n  touchHeight = 75,\n  args = { maxAlive = 3 },\n}\n\nobjects.prepare("Kuribo", args.maxAlive)\n\nfunction onSpin()\n  if objects.count("Kuribo") >= args.maxAlive then return end\n  local enemy = objects.make("Kuribo", self.position + self.front * 300 + self.up * 80)\n  if enemy then self:sound("SE_OJ_ONOFF_SWITCH_ON") end\nend\n\nfunction onMessage(name)\n  if name == "reset" then\n    for _, e in ipairs(objects.all("Kuribo")) do e:remove() end\n  end\nend', caption: 'Pre-allocated object pool + message listener', try: true },
      { heading: 'Messaging & shared level data' },
      { list: [
        ['objects.tell("name", value)', 'Broadcasts a message to every scripted object (`onMessage(name, value, from)`).'],
        ['other:send("name", value)', 'Sends a message to one specific object returned by `objects.make`, `find`, or `near`.'],
        ['shared.myKey = value', 'A table shared by all scripts inside the current galaxy (resets when leaving the galaxy).'],
      ] },
      { tips: [
        'In **Try it**, whenever your script checks `name == "reset"` inside `onMessage`, a clickable **reset** button appears automatically so you can test it!',
      ] },
    ],
    start: '-- Flip Switch A in Try it to preview this camera reveal door!\nobject {\n  model = "WaterFortressDoor",\n  solid = true,\n  args = { height = 900 },\n}\n\nlocal low = self.position\nlocal opened = false\n\nfunction onSwitchOn()\n  if opened then return end\n  opened = true\n  while not cutscene.start("bars") do wait() end\n  local eye = low + self.front * 2200 + self.up * 800\n  camera.look(eye, low + self.up * 300, 1)\n  wait(1)\n  camera.shake("normal")\n  sound.arpeggio("ME_MAGIC_L")\n  self:moveTo(low + self.up * args.height, 2)\n  wait(0.5)\n  camera.back(1)\n  cutscene.stop()\nend\n',
  },

  // ============================================================================================
  // 4. WHOLE-GAME MODS, ENGINE HOOKS & BUILDING
  // ============================================================================================
  {
    id: 'mod', title: 'Whole-game scripts (mod {}), kept & modules',
    summary: 'Add rules that run across every galaxy, keep data between levels with kept, and share helper code with require().',
    text: [
      'Not every script needs to be a placed object. SMG Advanced Editor supports **three kinds of scripts**, chosen automatically from the first lines you write:',
      { list: [
        ['object { … }', 'A placeable galaxy object with `self`, a model, and Inspector `args`.'],
        ['mod {}', 'A global script that stays active across the entire game (menus and every galaxy — no `self`).'],
        ['return { … }', 'A reusable helper module loaded by other scripts via `local tools = require("MyTools")`.'],
      ] },
      { code: '-- Global mod rule: press Z + Up inside any galaxy to heal up to 3 times per level.\nmod {}\n\nlocal inLevel = false\nlocal healsLeft = 0\n\nfunction onLevelStart(galaxy)\n  inLevel = true\n  healsLeft = 3\n  kept.visits = (kept.visits or 0) + 1\n  print("Entered", galaxy, "— total level visits:", kept.visits)\nend\n\nfunction onLevelEnd()\n  inLevel = false\nend\n\nfunction onUpdate()\n  if not inLevel or healsLeft <= 0 then return end\n  if remote.held("Z") and remote.pressed("up") then\n    healsLeft = healsLeft - 1\n    player.heal(1)\n    screen.message("Healed! (" .. healsLeft .. " left)")\n    wait(1.5)\n    screen.clear()\n  end\nend', caption: 'Global mod {} script with level guard and kept state', try: true },
      { heading: 'How whole-game scripts & modules work' },
      { steps: [
        ['Guard gameplay code with `onLevelStart` / `onLevelEnd`.', 'A `mod {}` script\'s `onUpdate()` runs even on the title screen and file select! Tracking `local inLevel = false` makes sure you only touch `player.*` while inside a galaxy.'],
        ['Keep values across galaxies with `kept`.', 'Normal variables reset when a galaxy reloads, and `shared` only lasts for the current galaxy. Anything stored in `kept.myValue` stays alive across the entire play session and can be read by every script!'],
        ['Control game flow with `game.*`.', 'Read `game.galaxy`, `game.stars`, `game.coins`, `game.lives`, add coins/lives, or warp straight to a level with `game.goTo("AbekobeGalaxy", 1)` (great for quick-testing!).'],
        ['Ask where you are.', '`game.isGalaxy("IslandFleetGalaxy")`, `game.mission` for the number of the star, `game.language` for the language of the texts, `game.hasStar(galaxy, star)` for what was already won.'],
        ['Give and take.', '`game.addCoins(5)`, `game.addStarBits(20)`, `game.addLives(1)`, and `game.purpleCoins` to know how many purple ones there are already. `game.showTips(galaxy, star, start)` plays the recording of a start point, as a Tip Network does.'],
        ['Share code between scripts with `require("Name")`.', 'Create a **Tools for other scripts** module under **New script** that ends with `return { ... }`. Any object or mod script can load it with `local lib = require("MyTools")`, with full autocomplete!'],
      ] },
      { tips: [
        'Use `game.loadProgress(0)` and `game.knowItems()` inside `onStart()` of a `mod {}` script to build an instant quick-boot test script that skips intro popups.',
      ] },
    ],
    start: '-- Global mod script: test Z+Up under Remote in Try it!\nmod {}\n\nlocal inLevel = false\nlocal healsLeft = 0\n\nfunction onLevelStart(galaxy)\n  inLevel = true\n  healsLeft = 3\n  kept.visits = (kept.visits or 0) + 1\n  print("Entered", galaxy, "— visit #" .. kept.visits)\nend\n\nfunction onLevelEnd()\n  inLevel = false\nend\n\nfunction onUpdate()\n  if not inLevel or healsLeft <= 0 then return end\n  if remote.held("Z") and remote.pressed("up") then\n    healsLeft = healsLeft - 1\n    player.heal(1)\n    screen.message("Healed! (" .. healsLeft .. " left)")\n    wait(1.5)\n    screen.clear()\n  end\nend\n',
  },

  {
    id: 'advanced', title: 'Building, Dolphin logs & engine hooks (MR / Kamek)',
    summary: 'How automatic builds and Dolphin debugging work, plus calling built-in MR. functions and writing Kamek hooks in Lua.',
    text: [
      'You never need CodeWarrior or external compilers to build Lua scripts. SMG Advanced Editor compiles your scripts directly into the game\'s code binary whenever you press `F5` (Play in Dolphin), export your mod, or click **Build the code** in the **Build** tab.',
      { heading: 'Building & debugging in Dolphin' },
      { steps: [
        ['Watch for mistakes as you type.', 'Any script with errors is marked in the script list and safely skipped during builds until fixed. Switch the right panel in **Scripts** to **C++** anytime to inspect the generated code.'],
        ['Read `print(...)` output live in Dolphin.', 'In Dolphin, open **View › Show Log** and **View › Show Log Configuration**, set Verbosity to Notice/Info, and tick **OSReport (OSREPORT)** and **OSReport HLE**. Every `print(...)` call — and any runtime error with its exact file & line number — appears there!'],
        ['Edit in Visual Studio Code if you prefer.', 'Press **Open in** above any script in **Scripts**. The editor automatically generates Lua type definitions so VS Code gives full SMG2 autocomplete, and reloads your saves live.'],
        ['Share or reuse scripts easily.', 'Use **Export…** to save a `.lua` file or `.zip` pack, and **Import…** (or drag-and-drop) to bring scripts into another mod.'],
      ] },
      { heading: 'Advanced: calling MR. functions & Kamek hooks' },
      'When you want to change Galaxy 2\'s built-in actors or rules directly, you can call over 2,000 built-in `MR.` engine functions or hook game functions with `kamek.` — right from Lua:',
      { code: '-- Every collected coin in the game also gives 3 Star Bits.\nmod {}\n\nkamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)\n  kamek.original(coin)\n  MR.addStarPiece(3)\nend)', caption: 'Hooking a built-in Galaxy 2 function with kamek.branch()', try: true },
      { list: [
        ['MR.functionName(...)', 'Calls native SMG2 `MR::` functions directly (search them in **What I can write › MR & Kamek**).'],
        ['kamek.branch(sym, sig, fn)', 'Replaces a game function; call `kamek.original(...)` inside `fn` to run the original code too.'],
        ['kamek.call / write32 / writeFloat / nop', 'Replaces a single call instruction or patches memory/constants directly.'],
        ['From C++…', 'Button in **Scripts** that converts an existing C++ Syati module into a Lua script automatically!'],
      ] },
      { warn: 'When using `kamek.` or `cpp.`, click **Download it…** below the script editor once to fetch symbol names for your game region (`SB4E` / `SB4P` / `SB4J`). Test Kamek hooks one change at a time in Dolphin (`F5`), as wrong signatures or addresses can crash the game.' },
    ],
    start: '-- Kamek hook example: every collected coin also awards 3 Star Bits.\nmod {}\n\nkamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)\n  kamek.original(coin)\n  MR.addStarPiece(3)\nend)\n',
  },
];

// The order they are read in.
const CHAPTERS = [
  ['1. The first steps', 'object language events args mistakes'],
  ['2. Movement and the level', 'motion directions path physics'],
  ['3. Mario, enemies and characters', 'player combat states models talking'],
  ['4. Things that work together', 'galaxy together camera sounds remote screen'],
  ['5. The whole game and its code', 'mod advanced hooks assembly engine classes fromcpp'],
  ['6. Whole projects', 'race boss faster'],
];
export const LESSONS = CHAPTERS.flatMap(([chapter, ids]) => ids.split(' ').map((id) => ({ ...[...FIRST, ...MORE].find((l) => l.id === id), chapter })));
/** Whether the first column of a list is something to write, and not words. */
export const isCode = (term) => !/^([A-Z][a-z]+|A)( |$)|^From C|^"\w+" (is|does) |gives nil$/.test(term);
