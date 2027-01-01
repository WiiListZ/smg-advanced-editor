// Tutorials about scripts (Galaxy 2). The code in them is compiled by the tests: `name` is what the other
// pieces of the same tutorial call it with require.
export const CODE = [
  {
    id: 'script', group: 'Scripts', game: 'smg2', title: 'Your first script', summary: 'Make a new object with a behaviour of its own: a platform that goes up, waits and comes down. From the first line to the game.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Make it', steps: [
        ['Open **Mods** › **Code** and stay on **Scripts**.', 'A script is a new kind of object. You write it once and place it as often as you like, in any galaxy.'],
        ['Press **New script**, call it `MyLift` and under **Start from** choose **Empty**.', 'The name has letters, digits and _ only. It is also the name the object has in the galaxy.'],
        ['Press the button with the name of the model, above the script, and choose what it looks like.', 'Only models of the game or of your own are there. For something to stand on, choose one that has its own collision.'],
      ] },
      { title: 'Write what it does', steps: [
        ['Replace everything with these lines.', '`object { … }` says what it is. `onStart` is called when the object appears. `wait` and `moveTo` take time, and the lines after them only run when they are over.'],
        { name: 'MyLift', code: `-- Goes up, waits a little and comes back, for ever.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
}

local low = self.position

function onStart()
  while true do
    self:moveTo(low + self.up * 600, 2)
    wait(1)
    self:moveTo(low, 2)
    wait(1)
  end
end` },
        ['Look at **Try it** on the right.', 'The object already does it, on a flat ground. The buttons there touch it, spin at it and turn its switches on, and **What it does** writes down what cannot be seen.'],
        ['Change `600` to `1200` and look again.', 'It follows what you write. 100 units are about as tall as Mario.'],
        ['Press `Ctrl+Space` where you are not sure what to write.', 'It lists what fits there, with what each thing does. **What I can write** has all of it, in groups.'],
      ] },
      { title: 'Put it in a galaxy', steps: [
        ['Open a galaxy, then press **Place** above the script and click where it goes.', 'It is also in the list of objects, under **Your scripts**.'],
        ['Press `F5`.', 'The editor turns the scripts into code of the game by itself, saves and starts Dolphin.'],
      ] },
    ],
    tips: ['`self.up` is the direction away from the ground: the same script works on the side of a planet and under it.', 'The guides under **Learn** cover every part of the SMG2 scripting system with runnable examples.', 'A mistake is underlined and explained below the script, with the line it is in.'],
    problems: [['The object does not move in the game', 'A script with mistakes is left out of the build. Look at the marks in the list on the left.'], ['Mario falls through it', '`solid = true` uses the collision of the model. **Models** shows whether it has one, and can make one from its shape.'], ['It goes in a strange direction', 'Up and front follow the rotation of the placed object. Turn it in the 3D view, or press `G` to lay it on the ground.']],
    next: ['script-args', 'script-player', 'script-build'],
  },
  {
    id: 'script-args', group: 'Scripts', game: 'smg2', title: 'Options for each placed object', summary: 'One script, many platforms: each with its own height, speed and switch, set in the Inspector.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Give the script options', steps: [
        ['Write them in `args`, each with its usual value.', 'Up to eight. A number, or `true` and `false` for something to turn on. In the script they are read as `args.height`.'],
        { name: 'Lift', code: `-- Goes up and down. Each one has its own height and time.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  args = { height = 600, seconds = 2, fromAbove = false },
}

local low = self.position
local high = low + self.up * args.height

function onStart()
  if args.fromAbove then self.position = high end
  while true do
    self:moveTo(high, args.seconds)
    wait(1)
    self:moveTo(low, args.seconds)
    wait(1)
  end
end` },
      ] },
      { title: 'Set them', steps: [
        ['Place the object twice and select one of them.', 'The Inspector has a field for each option, with the name you gave it.'],
        ['Change the height of one only.', 'An option left alone keeps the usual value written in the script, also when you change that value later.'],
        ['Select both and change the seconds.', 'With several objects of the same kind selected, the value goes to all of them.'],
      ] },
    ],
    tips: ['The Inspector takes whole numbers, and -1 means the usual value. For a fraction ask for tenths: `args.tenths / 10`.', 'Order counts: adding an option at the end is safe, putting one in the middle moves the values of the objects already placed.'],
    problems: [['The Inspector shows Arg 0, Arg 1… instead of the names', 'The script has mistakes, or it was renamed and the object still has the old name. Correct it, then select the object again.']],
    next: ['script-switch', 'script-look'],
  },
  {
    id: 'script-player', group: 'Scripts', game: 'smg2', title: 'Touching, spinning, jumping on it', summary: 'React to what the player does, and do something to the player: throw, hurt, give, talk.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Hear what happens', steps: [
        ['Give the object a size for touches.', '`touch` is how far from its middle a touch counts, `touchHeight` moves that middle up. **Try it** draws it as a circle.'],
        ['Write a function for each thing to answer to.', '`onTouch`, `onLeave`, `onSpin`, `onStomp` when Mario jumps on it, `onGroundPound`, `onStarBit`. You write only the ones you need.'],
        { name: 'Drum', code: `-- Throws who jumps on it, breaks with a spin.
object {
  model = "DrumTrampoline",
  solid = true,
  touch = 650,
  touchHeight = 350,
}

local broken = false

function onStomp()
  player.jump(45)
  self:play("Bound")
  remote.rumble("weak")
end

function onSpin()
  if broken then return end
  broken = true
  self:dropStarBits(5)
  self:scaleTo(vec(0.1, 0.1, 0.1), 0.3)
  self:remove()
end` },
        ['Press **Jump on it** and **Spin** under the picture.', '`broken` remembers that it already happened: without it, a second spin while it shrinks would drop the Star Bits again.'],
      ] },
      { title: 'Look at the player all the time', steps: [
        ['Use `onUpdate` for what goes on for as long as the object is there.', 'It runs 60 times a second. `self:isNearPlayer(1000)` says whether Mario is closer than that.'],
        { name: 'Guard', code: `-- Turns to the player, and hurts who comes too close.
object {
  model = "Kuribo",
  touch = 90,
  touchHeight = 60,
  falls = true,
  shadow = 60,
  args = { sees = 1200, speed = 4 },
}

function onUpdate()
  if not self:isNearPlayer(args.sees) then return end
  self:turnTowards(player.position, 5)
  self.position = self.position + self.front * args.speed
end

function onTouch()
  self:hurtPlayer("normal")
end` },
        ['Pull **Player is at** to bring the player closer.', 'You see from which distance it starts to move.'],
      ] },
      { title: 'Things to give and to take', steps: [
        ['`self:dropCoins(5)`, `game.addLives(1)`, `player.heal(1)`, `player.become("fire")`.', 'The group **The player** under **What I can write** has everything that can be asked and done.'],
        ['`self:dropStar()` makes the Power Star of the mission appear there.', 'The star needs its own object in the galaxy, as any star that appears later. In **Stars**, **Who gives this star** finds the script by itself, and can go to its object or open the script.'],
      ] },
    ],
    tips: ['`falls = true` lets gravity pull it; with `bumps = true` it only stops at walls and at the ground.', '`onHit` answers to everything that can hit an object, also shells and fireballs, and says what it was.'],
    problems: [['Nothing happens when Mario touches it', '`touch` is measured from the middle of the object, not from its edge. For a big platform it must be big too: look at the circle in **Try it**.'], ['It happens many times in a row', 'Remember in a variable that it is already going on, as `broken` does above.']],
    next: ['script-look', 'script-switch', 'script-game'],
  },
  {
    id: 'script-look', group: 'Scripts', game: 'smg2', title: 'Animations, sounds and the camera', summary: 'Make an object of yours feel alive: play its animations, sounds and effects, and show it to the player.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Play an animation', steps: [
        ['Find the names of the animations of the model.', 'Open it in **Models**: they are listed under **Animations**. `Ctrl+Space` between the quotes of `self:play("")` lists them too.'],
        ['Play one with `self:play("Wait")`.', '`self:playAndWait("Hit")` also waits for its end before the next line.'],
        { name: 'Greeter', code: `-- Is glad to see the player, once for each visit.
object {
  model = "Kinopio",
  animation = "Wait",
  touch = 120,
  touchHeight = 80,
  shadow = 60,
}

local greeted = false

function onUpdate()
  local near = self:isNearPlayer(800)
  if near then self:turnTowards(player.position, 6) end
  if near and not greeted then
    greeted = true
    self:sound("SE_OJ_ONOFF_SWITCH_ON")
    self:play("Joy")
    wait(2)
    self:play("Wait")
  elseif not near then
    greeted = false
  end
end` },
      ] },
      { title: 'Show something with the camera', steps: [
        ['Start a cutscene, move the camera, give it back.', 'While it lasts Mario cannot move and enemies stop. `cutscene.start` says `false` when another one is going on: that is why it is asked again.'],
        { name: 'Gate', code: `-- When switch A goes on the camera looks at the gate while it rises.
object {
  model = "WaterFortressDoor",
  solid = true,
  args = { height = 1000 },
}

local low = self.position

function onSwitchOn()
  while not cutscene.start("bars") do wait() end
  camera.look(low + self.front * 2500 + self.up * 900, low + self.up * 300, 1)
  wait(1)
  camera.shake("weak")
  self:moveTo(low + self.up * args.height, 2)
  camera.back(1)
  cutscene.stop()
end` },
        ['Turn **Switch A** on in **Try it**.', 'The door moves there. The camera and the cutscene are written down under **What it does**: they can only be seen in the game.'],
      ] },
    ],
    tips: ['Moving, turning and scaling are smooth by themselves. `"steady"` as the last value keeps the same speed from start to end.', '`self.animationSpeed = 2` plays twice as fast, `0` holds the animation still.', 'A model made by you, or a copy with its own texture, can be used in a script like any other.'],
    problems: [['The animation does not start', 'A model only has its own animations. If the name is right, check that `onUpdate` does not start another one on every frame.'], ['No sound is heard', 'Some sounds are only loaded in some galaxies. `SE_OJ_ONOFF_SWITCH_ON` is always there: try with that first.']],
    next: ['script-switch', 'animations', 'unique'],
  },
  {
    id: 'script-switch', group: 'Scripts', game: 'smg2', title: 'Switches, paths and other objects', summary: 'Let scripts work together with the rest of the galaxy: answer to a switch, follow a path, call each other.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Switches', steps: [
        ['Answer to switch A with `onSwitchOn` and `onSwitchOff`.', 'Whatever turns that switch on starts it: a button, an area, the last enemy of a group.'],
        ['Or turn it on yourself with `self.switchA = true`.', 'Then the other objects that wait for the same switch start.'],
        { name: 'Button', code: `-- A ground pound turns switch A on for some seconds.
object {
  model = "HipDropSwitch",
  solid = true,
  touch = 200,
  touchHeight = 100,
  args = { seconds = 8 },
}

function onGroundPound()
  if self.switchA then return end
  self:play("On")
  self.switchA = true
  wait(args.seconds)
  self.switchA = false
  self:play("Wait")
end` },
        ['Place the button and what it should start. Select the button and, under **Switches** in the Inspector, press **New switch**.', 'It takes a number nobody uses. Then give the same number to the other object: under the field you see at once who else uses it.'],
      ] },
      { title: 'Paths', steps: [
        ['Draw a path with **Add** › **Path**, and choose it in the Inspector of the object.', 'As the level starts the object goes to the point of its path nearest to where you placed it.'],
        { name: 'Ferry', code: `-- Carries the player along its path while they stand on it.
object {
  model = "RailMoveNormalLift",
  solid = true,
  args = { speed = 10 },
}

function onUpdate()
  if self.carriesPlayer then self:followPath(args.speed, "back") end
end` },
        ['The last value says what happens at the end.', '`"loop"` starts again, `"back"` turns around, `"stop"` stays there. `onPathEnd` is called each time it gets there.'],
      ] },
      { title: 'Several objects together', steps: [
        ['Send a message with `objects.tell("open")`.', 'Every object with a script hears it in `onMessage(name, value, from)`.'],
        ['Make objects appear with `objects.prepare` and `objects.make`.', 'The game loads things only while a level starts: `prepare` goes at the top of the script, `make` wherever it is needed.'],
        { name: 'Spawner', code: `-- Up to three Goombas, one every five seconds, while switch A is on.
object {
  model = "PunchBox",
  solid = true,
}

objects.prepare("Kuribo", 3)

function onUpdate()
  if self.switchA and every(5) and objects.count("Kuribo") < 3 then
    objects.make("Kuribo", self.position + self.up * 300)
  end
end` },
      ] },
    ],
    tips: ['Switches 1000 to 1127 belong to the whole galaxy, 0 to 127 to one zone.', '`switches.isOn(1002)` asks for a switch by its number, without connecting anything.'],
    problems: [['`self.switchA` is always false', 'The placed object has no switch yet: give it a number in the Inspector.'], ['`objects.make` gives `nil`', 'All the prepared ones are already in the level, or `objects.prepare` is missing at the top.']],
    next: ['switches', 'paths', 'script-game'],
  },
  {
    id: 'script-game', group: 'Scripts', game: 'smg2', title: 'A script for the whole game', summary: 'Something that is always there, in every galaxy: a rule, a gift, a counter, a button that does something new.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Make it', steps: [
        ['Press **New script** and choose **Script of the whole game**.', 'It begins with `mod {}`. It is in no object, so it is not placed: it works as soon as the game starts.'],
        ['Use its own moments.', '`onStart` once for the whole game, `onLevelStart(galaxy)` when a level begins, `onLevelEnd` when it ends, `onUpdate` on every frame.'],
        { name: 'Helper', code: `-- Hold Z and press 1 up on the cross to be healed, three times in each level.
mod {}

local left = 3

function onLevelStart(galaxy)
  left = 3
  print("Level", galaxy)
end

function onUpdate()
  if left > 0 and remote.held("Z") and remote.pressed("up") then
    left = left - 1
    player.heal(1)
    screen.message("Healed! " .. left .. " left.")
    wait(2)
    screen.clear()
  end
end` },
        ['Try it with **In a level** and the buttons of the **Remote**.', 'What the player sees or gets is written under **What it does**.'],
      ] },
      { title: 'Remember from one level to the next', steps: [
        ['Put it in `kept`.', '`kept.met = true` can be read by every script, in every level, until the game is turned off. A normal variable begins again with each level.'],
        ['For something that must stay in the save file, use what the game saves.', 'Such as the stars: `game.hasStar("IslandFleetGalaxy", 1)`. With Galaxy Level Engine you can also add saved values of your own.'],
      ] },
    ],
    tips: ['One script of this kind can do many things, but separate ones are easier to turn off: just delete the script.', '`game.isGalaxy("IslandFleetGalaxy")` limits something to one galaxy.'],
    problems: [['It does something in the menus too', '`onUpdate` also runs out of the levels. Set a variable in `onLevelStart`, clear it in `onLevelEnd` and check it first.']],
    next: ['script-share', 'script-kamek'],
  },
  {
    id: 'script-share', group: 'Scripts', game: 'smg2', title: 'Share functions between scripts', summary: 'Write something once and use it in every script.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Make the shared script', steps: [
        ['Press **New script**, choose **Tools for other scripts** and call it `Shapes`.', 'It makes a table, puts functions into it and gives it back in the last line.'],
        { name: 'Shapes', code: `-- Places in a row and in a circle.
local shapes = {}

function shapes.circle(center, radius, count)
  local places = {}
  for i = 1, count do
    local angle = 2 * math.pi * i / count
    places[i] = center + vec(math.cos(angle), 0, math.sin(angle)) * radius
  end
  return places
end

return shapes` },
      ] },
      { title: 'Use it', steps: [
        ['Ask for it by its name with `require`.', '`Ctrl+Space` after `shapes.` lists its functions, like those of the game.'],
        { name: 'CoinRing', code: `-- A spin makes a ring of coins appear around it, once.
object {
  model = "PunchBox",
  solid = true,
  touch = 200,
}

local shapes = require("Shapes")
local done = false

objects.prepare("Coin", 8)

function onSpin()
  if done then return end
  done = true
  for _, place in ipairs(shapes.circle(self.position + self.up * 150, 400, 8)) do
    objects.make("Coin", place)
  end
end` },
      ] },
    ],
    tips: ['Each shared script is made once: what one script puts into its table is seen by the others.'],
    problems: [['It says that there is no script with that name', '`require` wants the name exactly as it is in the list, capital letters included.']],
    next: ['script-packs', 'script-game'],
  },
  {
    id: 'script-packs', group: 'Scripts', game: 'smg2', title: 'Keep scripts in packs', summary: 'Put scripts that belong together into one pack, turn it on and off, and give it to others with its models.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Make a pack', steps: [
        ['In **Scripts** press **New pack**.', 'Give it a name. Author, version and description are for the people you give it to.'],
        ['Drag scripts onto it in the list, or press **Add scripts…** on its page.', '**New script in it** begins one there. A script is in one pack at a time, and the galaxies that use its object do not notice the move.'],
        ['Click the name of the pack.', 'Its page has the scripts and, under **Goes along with it**, the models and other files that go with them.'],
        ['Change **Name** on that page to call it something else.', 'Press `Enter`. Its folder gets the new name too, and nothing changes in the galaxies.'],
        ['Look for something with **Find a script or a pack**, above the list.', 'It looks at names, authors, descriptions and the objects the scripts make. `Enter` opens the first one, `Esc` shows them all again.'],
      ] },
      { title: 'Turn it on and off', steps: [
        ['Use the switch beside the name.', 'The scripts of a pack that is off stay in the mod, but do not go into the game. Good for a rule you are still testing, or to find out which script causes something.'],
        ['Look at **Check** after turning one off.', 'It lists what is still placed in the galaxy and comes from that pack.'],
      ] },
      { title: 'Give it to others, and take theirs', steps: [
        ['On the page of the pack press **Export…**', 'It becomes one `.zip` with the scripts, their models and what you wrote about the pack.'],
        ['To add a pack of somebody else, drop its `.zip` on the window or press **Import…**', 'The window shows its scripts and files before anything is written.'],
        ['When you already have it, choose between the new version and yours.', 'Scripts you did not change are updated. For those you did, you decide: replace them, or keep both.'],
      ] },
    ],
    tips: ['`require("Name")` also finds scripts of other packs, as long as those are on.', 'A pack is a folder: `scripts`, then the name of the pack, inside the folder of the mod. A folder with `.lua` files that you put there yourself is a pack too.', '`Ctrl+Z` takes back an import, a move and a pack you deleted.'],
    problems: [['It says that two scripts change the same place', 'Two packs changed the same function of the game, or make an object with the same name. Only one of them works: turn the other off.']],
    next: ['script-files', 'convert', 'mod-code'],
  },
  {
    id: 'mod-code', group: 'Scripts', game: 'smg2', title: 'See the code of a mod you opened', summary: 'What **Code** shows of a mod made by somebody else, opened from its Riivolution XML or its folder.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'What is in the list', steps: [
        ['Open the mod, then **Code**.', 'It works with a Riivolution XML, the folder of a mod, and a `.zip`.'],
        ['Scripts and packs are there to be changed.', 'They are read from the folder `scripts` of the mod. With an XML, that can be beside the files of the mod.'],
        ['Below them are the **C++ modules of the mod**.', 'Every folder with a `ModuleInfo.json` that lies in the mod. Click one to read its files, and press **Convert to Lua…** to make scripts of it.'],
        ['Last comes the **Compiled code of the mod**.', 'Most mods only have this: the file `CustomCode` that the game loads. Click it to see which objects it makes and which functions of the game it changes.'],
      ] },
      { title: 'Add scripts of your own', steps: [
        ['Write a script or import a pack.', 'They are kept with the mod.'],
        ['When you start the game or build, the editor asks what to do with the code the mod came with.', 'The game loads one file only. **Replace it** puts your scripts there, and what the old code did is gone from the game. **Keep the mod\'s code** leaves your scripts out.'],
        ['To have both, turn the C++ modules into scripts first.', 'They have to be there in C++: ask the author for them when the mod only has the compiled file.'],
      ] },
    ],
    tips: ['The file that was replaced is under **Backups**, on the Home page.', 'The modules under **Modules** are those of your own folder, the same for every mod. **Use its folder**, below a module of the mod, puts those there.'],
    problems: [['The compiled code cannot be opened as text', 'It is made of instructions for the console: names of objects stay in it, the C++ it was written in does not.']],
    next: ['convert', 'script-packs', 'modules'],
  },
  {
    id: 'script-files', group: 'Scripts', game: 'smg2', title: 'Import and export scripts', summary: 'Save the Lua source as files, give it to others, and take over the scripts they give you.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Export', steps: [
        ['Open **Scripts** and press **Export…**', 'All your scripts are in the list: leave out those you do not want. For a single one, right-click it and choose **Export…**'],
        ['Save.', 'One script becomes a `.lua` file, several become one `.zip`. **Into a folder…** writes each one as a file of its own.'],
        ['Look at the lines under the list.', 'They tell when a script needs another one that is not chosen, and when it uses a model of yours: the model is not in the file and has to be given along.'],
      ] },
      { title: 'Import', steps: [
        ['Press **Import…** and choose `.lua` files or a `.zip`, or drop them on the window.', 'A single new script is taken over at once. Otherwise a list shows what comes in, with its mistakes if it has any.'],
        ['When you have another script with the same name, choose **Replace mine** or **Keep both**.', 'With both, the new one gets another name, also inside the scripts that use it.'],
        ['Read a script by others before you play it.', 'It runs inside the game with everything you can do from a script.'],
      ] },
    ],
    tips: ['`Ctrl+Z` takes back a whole import in one step.', 'The files are plain text: they open in any editor, and also outside this program.', 'A pack is given to others with its models: see the tutorial about packs.'],
    problems: [['It says that the file is compiled Lua', 'Such a file has no text to edit any more. Ask its author for the source.'], ['It says that a script is not here', 'The one you imported asks for it with `require`. Import that one too.']],
    next: ['script-packs', 'script-ide', 'script-build'],
  },
  {
    id: 'script-kamek', group: 'Scripts', game: 'smg2', title: 'Change the game itself with Kamek', summary: 'Put a function of yours in the place of one of the game, or change a value in its code.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Replace a function', steps: [
        ['Press **New script** and choose **Change the game with Kamek**.', 'It is what Kamek and Syati do for modules in C++, written in Lua.'],
        ['Take the name of the function from the list of symbols.', 'Press **Download it…** under the script the first time. Then the names are suggested while you write, and checked.'],
        { name: 'MoreStarBits', code: `-- Every coin the player takes also brings Star Bits.
mod {}

kamek.branch("noticeGetCoin__4CoinFv", "object", function(coin)
  kamek.original(coin)
  MR.addStarPiece(3)
end)` },
        ['The second text says what the function takes, and after `->` what it gives back.', '`object`, `int`, `float`, `bool`, `text`, `vec`, or the name of a class with a star.'],
        ['`kamek.original` runs what the game did there.', 'Leave it out and the game no longer does it.'],
      ] },
      { title: 'Use the functions of the game', steps: [
        ['`MR.` has more than two thousand of them.', 'Look for one under **What I can write**, in **Functions of the game**: write a part of the name.'],
        ['Any other function goes through `kamek.run(name, what it takes, …)`.', 'For classes with their members and virtual functions there is `cpp.class`: the ready-made script **A class as in C++** shows it whole.'],
      ] },
    ],
    tips: ['`kamek` has all the kinds of Kamek: branches, calls, single values and words written into the code. They are in **Kamek: changing the game\'s code** under **What I can write**.', 'Change one thing at a time and try it: here a mistake can stop the game, and the 3D try-out cannot show it.'],
    problems: [['The game stops when the function is called', 'What it takes or gives back is written wrong: with a missing value everything after it moves by one place. Compare it with the letters after `F` in the name of the symbol.'], ['It says that the game has nothing with that name', 'The name must be the one in the list of symbols, with the letters after the two lines. A few functions are missing in some regions: the check is made for the region of your game.']],
    next: ['script-game', 'script-build', 'modules'],
  },
  {
    id: 'script-ide', group: 'Scripts', game: 'smg2', title: 'Write in Visual Studio Code', summary: 'Use the program you prefer for the text, and keep the 3D try-out, the checks and the build here.', go: ['Open Code', 'syati'],
    parts: [
      { steps: [
        ['Open a script and press the button that begins with **Open in**, above it.', 'The arrow beside it lists the programs found on this computer. **Another program…** adds one that is not.'],
        ['The program opens the folder of all your scripts.', 'They are plain `.lua` files. The editor also writes there a description of everything a script can use: with the Lua extension the names are completed there as well.'],
        ['Save in the other program and look here.', 'The script is read again at once, and the 3D view and the list of mistakes follow.'],
        ['A new file in that folder becomes a new script.', 'And one deleted there disappears from the list.'],
      ] },
    ],
    tips: ['When the same script was changed in both places, the editor asks which one to keep, and the choice can be undone.'],
    problems: [['The program is not in the list', 'Choose its `.exe` with **Another program…**: it is remembered.']],
    next: ['script', 'script-share'],
  },
  {
    id: 'script-build', group: 'Scripts', game: 'smg2', title: 'From scripts to the game', summary: 'How scripts become code of the game, when it happens, and how to find a mistake while playing.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'It happens by itself', steps: [
        ['Press `F5`, or export the mod.', 'If a script changed since the last time, the code is made again first. Nothing has to be installed for this.'],
        ['To see how it went open **Build**.', 'It says whether the code is up to date, and the last build with its lines. **Build the code** does it at once.'],
        ['The first time a script names a place in the code of the game, the editor asks to download the list of names.', 'Only scripts with `kamek` or `cpp` need it. It comes from the page of its authors and stays on this computer.'],
      ] },
      { title: 'Find a mistake while playing', steps: [
        ['Write `print("here", args.speed)` in the script.', 'It appears in the log of Dolphin, and under **What it does** in the try-out.'],
        ['In Dolphin open the log and turn on the lines of the console.', 'A script that makes a mistake is stopped, and the line and the reason are written there. The game goes on without it.'],
      ] },
    ],
    tips: ['The code is made for the region of the game you edit. For a disc of another region, build it again with the files of that one.', 'A mod with scripts is shared like any other: whoever plays it needs nothing more.'],
    problems: [['One script is not in the game', 'Scripts with mistakes are left out. **Build** and the list of the scripts say which ones.'], ['The game does not start any more', 'Look for the last script changed with `kamek` or `cpp`: those can stop the game. Delete it, press `F5`, and bring it back with `Ctrl+Z`.']],
    next: ['play', 'export', 'modules'],
  },
  {
    id: 'modules', group: 'Scripts', game: 'smg2', title: 'Use modules written in C++', summary: 'Add code by others from the library of Syati modules, or write your own in C++.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Get modules', steps: [
        ['Open **Modules** and choose the folder where they are kept.', 'An empty folder is fine. Modules are used by every mod, so they are not inside one.'],
        ['Under **Library** look for one and press **Add to my folder**.', 'The list is the one of SyatiManager. The code comes from the page of its author and can be read here.'],
        ['Under **In my folder** turn on those you want.', 'What a module adds, such as new objects, is then in the list of objects or can be added with **Add** › **By name…**.'],
      ] },
      { title: 'What they need', steps: [
        ['Open **Build** and look at **C++ modules**.', 'C++ needs a compiler and the headers of the game. **Download the free parts** gets what can be downloaded, and **Check for changes** beside Syati keeps the headers up to date.'],
        ['The compiler, CodeWarrior, must be yours.', 'It is commercial software. The list says where its two files go. Scripts in Lua do not need it.'],
        ['Press **Build the code**.', 'Scripts and modules end up in the same file. When something is missing, the modules are left out and the scripts still work.'],
      ] },
    ],
    tips: ['**New module** makes one with its first files. The files can be changed here or in another program.'],
    problems: [['The build stops with an error of the compiler', 'The last lines say in which file. Turn that module off to go on with the others.']],
    next: ['convert', 'script-build', 'byname'],
  },
  {
    id: 'convert', group: 'Scripts', game: 'smg2', title: 'Turn C++ modules into Lua', summary: 'Read modules of Syati written in C++ and get packs of scripts that do the same, which need no compiler.', go: ['Open Code', 'syati'],
    parts: [
      { title: 'Convert it', steps: [
        ['Drop the `.zip` of the module on the window, as GitHub gives it, or press **From C++…** in **Scripts** and choose its folder.', 'The editor knows a module by its file `ModuleInfo.json`: the name, the author, the objects and the modules it needs are read from there. Several modules can come in together.'],
        ['The first time press **Download them**.', 'The headers of the game are needed to know what the classes and functions in the module are. They come from the page of Syati and stay on this computer. When that page has changes, a line at the top offers to update them.'],
        ['When it uses a module that is not there, press **Get it…**', 'Many modules lean on others, such as PTUtils or Syati_ObjectFactories. The editor finds them in the list of SyatiManager, downloads them after asking, and writes what is used of them into the script.'],
        ['Read what the window says about the module.', 'How many functions, which objects the galaxies can have after it, and what could not be translated, with the file and the line it is in.'],
        ['Choose where it goes and press **Keep the script**.', 'Usually each module becomes a pack of its own. **Turn the C++ module off** stays on when the module is one of yours: with both, the game would have everything twice.'],
      ] },
      { title: 'Use it', steps: [
        ['Place its objects.', 'They are in the list of objects under **Your scripts**, with the name the module gives them.'],
        ['Look at **Files for the game** before keeping it.', 'Models and other files that come with the module go into the mod together with the script. When a file of the game or one of yours has the same name, it says so and you choose.'],
        ['Press `F5` and try it.', 'The 3D try-out does not show code of this kind. In the log of Dolphin a script that stops says in which line.'],
      ] },
      { title: 'When something had no translation', steps: [
        ['Look for `unknown` in the script.', 'It is where that line of C++ was. The game goes on until it gets there, then the script stops with the reason.'],
        ['Write that part by hand.', 'The names around it are the same as in the C++: classes, members and functions keep theirs.'],
      ] },
    ],
    tips: ['Tick several modules on the left to take them over together. Those that share the same library become one script: in two, only one of them would work.', 'Numbers with a fraction are more precise in Lua than in the C++ of the game: in very long sums the last digits can differ.', 'The code still belongs to who wrote it: the first lines keep the names. Ask before sharing it.'],
    problems: [['What it uses is not in the list of SyatiManager', 'Get that module from the page of its author, put it beside this one and choose the folder with both.'], ['The script works but the object is invisible', 'Its model is missing: look for its name on the page of the module.']],
    next: ['script-packs', 'script-kamek', 'modules'],
  },
];
