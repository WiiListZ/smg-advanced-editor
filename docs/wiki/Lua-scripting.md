**With Lua you give Super Mario Galaxy 2 objects, enemies, characters and rules it never had.** You write a text, try it in the editor, place it in a galaxy and press <kbd>F5</kbd>. There is no compiler to install and no C++ to learn.

This is a complete object:

```lua
-- Goes up, waits, and comes back down.
object {
  model = "KoopaJrLv2Lift",
  solid = true,
  args = { height = 500, seconds = 2 },
}

local low = self.position

function onStart()
  while true do
    self:moveTo(low + self.up * args.height, args.seconds)
    wait(1)
    self:moveTo(low, args.seconds)
    wait(1)
  end
end
```

`object { }` says what it is, `onStart` what it does. `height` and `seconds` appear as fields in the Inspector, so every platform you place can have its own.

## Your first script in five minutes

1. Open your folder of **Galaxy 2**, and make a mod: **Mods › New mod…**. Scripts are loaded together with a mod.
2. Go to **Code › Scripts** and press **New script**. Choose **Lift that goes up and down** and give it a name.
3. Look at **Try it** on the right: it already moves. Change `600` to `1200` in the text, and it goes higher.
4. Open a galaxy, press **Place** above the script, and click where it should be.
5. Press <kbd>F5</kbd>. The editor turns the script into code of the game and starts Dolphin.

Then go on with the first guide: [[Lua Your first custom object|Your first custom object]].

## The window

| Part | What it is for |
| --- | --- |
| **Code › Scripts** | Your scripts, the text, and beside it **Try it**, everything you can write, and the C++ the script becomes. |
| **Code › Learn** | The guides of this wiki, with a sandbox that runs the examples. |
| **Code › Modules** | Modules of Syati in C++: yours, and those of the library. |
| **Code › Build** | Whether the code of the mod is up to date, and what the last build said. |

While you write, <kbd>Ctrl</kbd>+<kbd>Space</kbd> suggests names: functions, models, the animations of the chosen model, sounds, other scripts. Mistakes are marked at once, with the line and what to do.

## Three kinds of scripts

| It begins with | It is | It has |
| --- | --- | --- |
| `object { … }` | something to place in a galaxy | `self`, options in the Inspector, all events |
| `mod {}` | a rule of the whole game, in no galaxy | the events `onStart`, `onUpdate`, `onLevelStart`, `onLevelEnd` |
| nothing special, and ends with `return { … }` | functions for other scripts | what the others get with `require("Name")` |

## All guides

<!-- LESSONS -->

## Look something up

- [[Lua reference]]: every function, with what it takes and gives back.
- [[Lua recipes]]: finished scripts to copy.
- [[How a script becomes code]]: what happens between the text and the game.

## Step by step in the editor

These shorter ones go through the buttons one after another.

<!-- SCRIPT_TUTORIALS -->

## What it cannot do

- Scripts are for **Galaxy 2** only. Syati, on which they are built, does not exist for Galaxy 1.
- The code is made for one region: that of the game you edit. Build it again with the files of another region for its discs.
- **Try it** shows movement, touches, switches, cameras, texts and paths. It has no sounds, no other objects of the level and no code of the game: what it cannot do is written in its log.
- Models are loaded while a level starts. What a script makes later has to be prepared at its top with `objects.prepare`.
