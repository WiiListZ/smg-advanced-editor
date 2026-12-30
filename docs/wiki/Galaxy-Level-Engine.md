**Galaxy Level Engine turns Galaxy 2 into a base for a whole new game**: your hub instead of the world maps, your galaxies, your star list, and rules for every star without code. It is made by SuperHackio and the Super Mario Galaxy modding community. The editor downloads it once from its own page, sets it up, and gives it windows of its own.

## In ten minutes

1. **Mods › New mod…**, and choose **A new game**.
2. Leave **A hub and a first galaxy, joined**, and give both a name.
3. Press **Make the game**, then **Play in Dolphin**. Jump into the pipe, take the star, and Mario is back in the hub.

Then follow the tutorials in this order:

- [[Make a new game of your own]]: the map of your game, more galaxies, ways between them.
- [[Stars and rules of your galaxies]]: when a star opens, what is different while playing it, what comes after it.
- [[A hub and the star list]]: coming back with a star, cutscenes that follow the progress, the pages of the list, save places.
- [[Your first script]]: scripts in Lua work together with the engine.

## Words you will meet

| Word | What it means |
| --- | --- |
| **Hub** | The place that leads to the galaxies. Star Bits and coins go to the total there, and stars are brought back to it. |
| **Way** | How Mario gets from one galaxy to another: he walks in, or it happens after a star, or when leaving. |
| **Rule** | Something that is different for one star or for all of a galaxy: a time limit, a race, another music, who plays. |
| **Condition** | What must be true for a star to open or a cutscene to play: a number of stars, a star of another galaxy, a saved value. |
| **Saved value** | A number or a yes/no of your own in the save file, such as "the gate was opened". Objects, conversations and scripts read and write it. |

## What is different from the original game

- The world maps, the ship of the original and a few of its characters are not used. When you take a galaxy of the original over, the editor adapts what the engine wants differently and says what it did.
- All common objects are loaded with each galaxy, and the memory is shared out in another way. The editor gives each galaxy its share.
- The code is made for **one region**. The mod works with discs of that region, and its saves are kept apart from those of the original.

## Limits

| What | How many |
| --- | --- |
| Galaxies | 95 |
| Stars in one galaxy | 8, and more with **Counts as another star** |
| Stars in the first row of the star menu | 4 |
| Lines on a page of the star list | 7 |

## Open a game someone else made

Use **Mods › Import a mod…**, or **Open folder…** with the folder of the mod. The map shows its galaxies, hub and star list. Ask before you share changes to the work of somebody else.
