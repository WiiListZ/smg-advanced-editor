**Between the text you write and the game there are five steps, and the editor does all of them.** You do not need this page to write scripts. It is for the curious, and for the moment something does not work.

```mermaid
flowchart LR
  A[Script in Lua] --> B[Check]
  B --> C[Program for a small machine]
  C --> F[Instructions of the console]
  F --> D[CustomCode file of the mod]
  D --> E[Syati loads it in the game]
```

1. **The script is checked.**

   Names, brackets, what functions take, waits in places that cannot wait. A script with a mistake is left out of the game, and all others still work.

2. **It becomes a program.**

   Not C++, but a compact list of instructions for a small machine that runs inside the game, as Lua does everywhere. The machine is part of the editor, already compiled for every region: that is why nobody needs a compiler.

3. **The program becomes instructions of the console.**

   Numbers, vecs, lists, names and calls are written as the instructions a C++ compiler would choose, so a loop no longer asks the machine at every step. What cannot be known before the game runs, such as a metatable or a text where a number was expected, is still done by the machine, and the instructions go on right after it. The result is always the same; only the time changes.

4. **Machine, programs and connections are put into one file.**

   It is `CustomCode/CustomCode_SB4E.bin` in your mod; the four letters are the region (`SB4E` America, `SB4P` Europe, `SB4J` Japan, `SB4K` Korea, `SB4W` Taiwan). The functions of the game that your scripts use are joined to their addresses in that region.

5. **Syati loads it.**

   [Syati](https://github.com/SMGCommunity/Syati) is the code loader of the Galaxy 2 community. A few memory patches in the Riivolution file of the mod start it before the first level. The new objects are then known to the game under the name of their script.

## When it happens

By itself, when you press <kbd>F5</kbd> or export the mod and a script has changed. **Code › Build** shows what is up to date, and **Build the code** does it at once.

## What runs when

| Moment | What happens |
| --- | --- |
| The level loads | `object { }` is read, the model and everything in `objects.prepare` is loaded, the lines outside of functions run. Nothing can wait here. |
| The object appears | `onAppear` (when it was away), then `onStart` begins. |
| Every frame | Touches, hits, switches and messages call their events; then what was waiting goes on; then `onUpdate`, unless the last one still waits. |
| The object goes away | `onRemove`, and everything it was doing ends. |
| The camera is far | With `distance`, the object sleeps: `onSleep`, and later `onWake`. |

Each event is a task of its own. When `onTouch` waits, `onUpdate` and all others go on. When the same event comes again while it still waits, a second one begins beside it: use a name such as `local busy = false` to prevent that.

## How fast it is

Measured in Galaxy 2 on Dolphin, for one turn of a loop. A frame has 12 million cycles.

| One turn of a loop that… | Cycles |
| --- | --- |
| adds a number of a list | 37 |
| moves a vec: `p = p + step * 0.5` | 22 |
| calls `thing:move(1)`, a function of a class of yours | 370 |
| reads a number of the game through `cpp` | 320 |
| joins a text and a number | 510 |
| adds a number in assembly, with `kamek.code` | 8 |

Calls of the game's functions cost what the game's function costs, and little more. When a script is heavy, look first at how often it asks: `objects.find` on every frame in fifty objects is fifty searches.

## When a script makes a mistake while playing

The task that made it stops, and the reason goes to the log of the console: `Lift:12: "door" is nothing (nil): it has no "remove"`. The game goes on. To read it in Dolphin open **View › Show Log**, and in **View › Show Log Configuration** tick **OSReport**. `print` writes there as well.

A wrong use of `kamek`, `cpp` or `MR` is different: that is code of the game itself, and it can stop the console. When the game no longer starts, look at the last script you changed with one of them.

Assembly given to `kamek.code` is no Lua: the editor turns it into the instructions of the console while it builds, and says there which line is wrong. It runs as fast as the game's own code, and nothing watches over it.

## Together with modules in C++

Scripts and C++ modules of a mod end up in the same file. Modules need CodeWarrior and the headers of the game: **Build** lists what is missing. When something is, the modules are left out and the scripts still work. [[Lua From C++ and Syati to Lua|From C++ and Syati to Lua]] shows how to bring a module over.

## Sharing

Whoever plays your mod needs nothing more: the file is in it. The scripts themselves stay with you, in the folder `scripts` of the mod. **Export…** in **Code › Scripts** saves them as `.lua` files or a `.zip` for others to learn from.
