<p align="center"><img src="web/icon.png" alt="SMG Advanced Editor icon" width="96" height="96"></p>

# SMG Advanced Editor

A level and mod editor for **Super Mario Galaxy** and **Super Mario Galaxy 2**, for Windows.

Open the folder of your game, choose a galaxy, and it is there in 3D with the models, textures, colours and animations of the game. Move things, add new ones, paint the ground, direct a cutscene, change a text or a song, save, and press one key to play it. Nothing else has to be installed, and the original of every file you change is kept.

![A galaxy open in the editor: list on the left, 3D view, Inspector on the right](docs/images/editor.png)

**[Download](https://github.com/WiiListZ/smg-advanced-editor/releases/latest)** · **[Wiki](https://github.com/WiiListZ/smg-advanced-editor/wiki)** · **[Discord: help, questions, news](https://discord.gg/jwwVKASW2n)**

## Contents

**Start here**
- [What you can do with it](#what-you-can-do-with-it)
- [Install it](#install-it)
- [Your first change, step by step](#your-first-change-step-by-step)
- [What saving does](#what-saving-does)
- [The window and the keys](#the-window-and-the-keys)

**Every kind of work**
- [Editing a galaxy](#editing-a-galaxy): [objects](#objects), [paths](#paths), [gravity and areas](#gravity-and-areas), [stars](#stars-and-layers), [cameras](#cameras), [Launch Stars](#launch-stars-and-sling-stars), [collision](#collision), [Check](#check-finds-mistakes)
- [Models and textures](#models-and-textures): [their collision](#the-collision-of-a-model), [your own 3D models](#your-own-3d-models)
- [Screens and HUD](#screens-and-hud)
- [Cutscenes, dialogue and movies](#cutscenes-dialogue-and-movies)
- [Music and sounds](#music-and-sounds)
- [Tables and files](#tables-and-files)
- [New objects with Lua](#new-objects-with-lua)

**Bigger projects**
- [A galaxy of your own](#a-galaxy-of-your-own)
- [Mods](#mods)
- [A whole new game](#a-whole-new-game)
- [Play and share](#play-and-share)

**Good to know**
- [Questions and problems](#questions-and-problems)
- [What was tried, and limits](#what-was-tried-and-limits)
- [For developers](#for-developers)
- [Credits and licence](#credits-and-licence)

## What you can do with it

| | Galaxy 1 | Galaxy 2 |
| --- | :---: | :---: |
| Levels in 3D: objects, gravity, areas, paths, switches, stars, lights, sky | ✓ | ✓ |
| Cameras while playing, and the intro flight of each star on a timeline | ✓ | ✓ |
| Collision: paint ice, lava, sand and all other surfaces, draw new ones | ✓ | ✓ |
| Models: paint on them, change materials and animations | ✓ | ✓ |
| Your own 3D models, also with bones and animations | ✓ | ✓ |
| The HUD, menus and title cards, with their animations | ✓ | ✓ |
| Cutscenes, and everything characters say | ✓ | ✓ |
| Movies: cut those of the story, make your own | ✓ | |
| Languages that the disc does not have | | ✓ |
| Music, sound effects, sounds of objects, musical effects of the stars | ✓ | ✓ |
| More music tracks, and which one each galaxy plays | | ✓ |
| A new galaxy in place of another one | ✓ | ✓ |
| A new galaxy on a world map, in a new world, or behind a pipe | | ✓ |
| The maps of the worlds | | ✓ |
| New objects with a behaviour of their own, written in Lua | | ✓ |
| Recordings of you playing, for Ghost Luigi and the Cosmic Spirits | | ✓ |
| A whole new game with your own hub, on Galaxy Level Engine | | ✓ |
| Import and export mods, for Dolphin and Riivolution | ✓ | ✓ |

The menus only show what the open game has.

## Install it

**You need**

- Windows 10 or 11, 64 bit.
- The files of your own copy of Super Mario Galaxy or Super Mario Galaxy 2, in a folder. They are not included.
- To play with one key, [Dolphin](https://dolphin-emu.org/) from the end of 2021 or later. The editor also works without it.

**Then**

1. Download **SMGAdvancedEditor.exe** from the [latest release](https://github.com/WiiListZ/smg-advanced-editor/releases/latest) and put it in a folder of its own. It is one file; there is no installer.
2. Start it. The program is not signed, so the first time Windows may show "Windows protected your PC": choose *More info › Run anyway*.
3. Press **Open folder…** and choose the folder of your game. One game is enough. The editor sees which one it is and its region, and opens it by itself from then on.

![Home, with the open game and the tools](docs/images/home.png)

**Updates.** The editor looks for a new version when it starts and shows what is new. It downloads one only when you say so, checks it against the checksum of the release, and asks again before it restarts to install it. **Later** keeps the download ready. All of this is also in **Settings** and in **Help › About**.

The release called [Auto](https://github.com/WiiListZ/smg-advanced-editor/releases/tag/auto) is made from the newest source code at every change. It is there to try things early; the editor never offers it as an update.

## Your first change, step by step

1. In **Home**, open **Worlds and galaxies** (in Galaxy 1 **Domes and galaxies**). The galaxies have the pictures and the names of the game, with the name of their files in brackets. Click one: it opens in a window of its own.
2. Hold the **right mouse button** to look around, and press **W A S D** with it to fly. The wheel goes closer and farther.
3. **Click a coin or an enemy.** On the right, the Inspector shows everything about it, with an explanation beside each value.
4. **Drag it** somewhere else. It follows the ground under the pointer.
5. Press **Shift+A** for the catalogue, choose an object, turn its preview around, press the button to place it and click where it should go.
6. Press **Ctrl+S**. The galaxy is saved into the game.
7. Press **F5**. Dolphin starts with your change in it.
8. To go back, press **Ctrl+Z**, or open **Your changes** in Home and put the original of a file back.

![Galaxies by world, with their pictures](docs/images/galaxies.png)

**Help › Tutorials** has more than fifty tutorials like this one, from the first change to a whole new game. **Follow it step by step** keeps a small window with the steps beside your work. The [Wiki](https://github.com/WiiListZ/smg-advanced-editor/wiki) has them to read, above all those about scripts in Lua.

![A tutorial](docs/images/tutorials.png)

## What saving does

There are three ways to work. You can change from one to another at any time.

| | Where Ctrl+S writes | Choose it when |
| --- | --- | --- |
| **The game** (as the editor starts) | Into the folder of your game | You want to change levels and play them |
| **Settings › Keep my changes apart from the game** | Into a folder of its own; the game stays as it is | You do not want the game folder touched |
| **A mod** (menu **Mods**) | Into the folder of the mod | You want to share your work, write scripts, or make a new game |

When you leave an editor with changes that are not saved, it asks whether to save them. **Do not save** takes back what was changed there and leaves the rest. **Settings › Windows** turns the question off.

Whatever you choose, there are two ways back:

- **Your changes** lists every file that differs from the game and puts back the original, one file or all of them.
- **File › Backups…** keeps a copy of a file each time the editor overwrites or deletes it, and puts any of them back.

| What | Where it is |
| --- | --- |
| Originals of the files you changed, your mods | `Documents\Galaxy mods`, one folder each. Without the folder `My changes to…` the originals cannot be put back |
| Settings and backups | `%APPDATA%\SMGAdvancedEditor` |

## The window and the keys

A galaxy has its own window with four parts:

- **Bar on top**: the menus, and in the middle the open galaxy; a click there goes to another one. Under it are the tools: select, move, rotate, scale, **Add**, the star whose level is shown, and what is visible.
- **List on the left**: everything the galaxy has, with a search box. **Cameras** and **Check** are beside it.
- **3D view** in the middle. Each kind of thing has a colour of its own, for example red for cameras and green for gravity.
- **Inspector** on the right: the values of what is selected.

Tools such as Models, Cutscenes or Audio take the whole page when they are opened from Home. Opened from a galaxy or from the world map, they are a large window over it: **Esc** goes back to the galaxy just as you left it.

In every editor the parts can be made wider or narrower: drag the line between two of them, and double-click it to put it back. The sizes are kept for the next time.

![An object selected, with its values in the Inspector](docs/images/selected.png)

| Keys | What they do |
| --- | --- |
| **Q W E R** | Select, move, rotate, scale |
| **Right button**, with **W A S D** | Look around and fly; Shift is faster |
| **Middle button**, **Alt+drag** | Slide; go round the middle |
| **F**, **T**, **Home** | Look at the selection, from above, go to the start |
| **Click**, **Shift+click**, **drag on empty space** | Select, select more, select in a box |
| **Shift+A** | Catalogue of objects |
| **G** | Put the selection on the ground |
| **Ctrl+D**, **Delete** | Duplicate, delete |
| **C** | Show the models, the collision, or both |
| **Space** | Stop and start the animations |
| **Ctrl+S**, **F5** | Save; save and play |
| **Ctrl+Z**, **Ctrl+Y** | Undo, redo |
| **Ctrl+/** | The list of all keys |

## Editing a galaxy

### Objects

- **Add › Object…** (Shift+A) is the catalogue: every object by category, with a description and a 3D preview you can turn. Hold Shift while clicking to place several.
- **Add › By name…** places something that is not in the lists, such as an object added by code.
- Drag objects freely along the ground, use the arrows, or type numbers. An option in Settings also turns them to stand on the surface.
- Drop a `.glb`, `.obj` or `.fbx` file on the view to make an object of your own: see [Models and textures](#models-and-textures).

The Inspector has the same order for every object: what it is, what it says (**Message**), what it follows (**Path**), which switches it reads and turns on, then its options and its place. What a field means depends on the object, and the explanation beside it says so.

Some objects stop the game when something is missing. The editor takes care of the two most common cases when you place one: a character that must talk gets a first text, and an object that needs a path gets one.

![The catalogue of objects](docs/images/catalogue.png)

### Paths

A path is a line of points that enemies, platforms, coins and cameras follow. **Add › Path** draws one, and **A** adds a point after the selected one.

To make an object follow a path, select it. **Path**, under **Message**, opens a list in which you can search by number, by name, or by what already follows a path. Typing a number that does not exist yet uses it anyway. **New path** draws one starting at the object, **Show it** goes to it. Select a path to see everything that follows it.

### Gravity and areas

**Add › Gravity** has every shape: ball, disc, cylinder, box, cone, plane and more. The view shows its shape, how far it pulls and in which direction. **Add › Area** has water, death, music, light, and all the others, each with its colour.

Black holes turn and draw things in, and a line shows where they swallow Mario, often much farther out than the whirl one sees.

### Stars and layers

**Stars**, at the top of the list, opens a window with each star of the galaxy: its name, its comet, its time limit in hours, minutes and seconds (for Mario and, with one click, for Luigi too), what it shows and who gives it: a boss when it is beaten, a crystal when it breaks, one of your own scripts, or nobody. Choose a star in the bar over the view to see the level as it is with that star. A star that the mission gives and nobody placed is found, and placed with one click.

![The stars of a galaxy, with what the chosen one gives](docs/images/stars.png)

Everything in a galaxy is either always there or in a **layer**, a group that each star shows or hides. **What this star shows** lists these groups by what is in them, with a picture, the layer and the other stars that have them: tick the ones this star should have. **New layer for this star** makes a place for things that only belong to this star.

![What a star shows, group by group](docs/images/star-shows.png)

Over the list there are also the **Sky** (every sky of the game, seen before you choose it), the **Lights** (seen as you change them), the **Switches** with what turns each one on and what waits for it, and the **Music**, the **Cutscenes** and the **Dialogue** of this galaxy.

Each of these opens in a window of its own over the 3D view and, when it closes, asks what to do with changes that are not saved.

![The skies of the game, with the one of this galaxy](docs/images/sky.png)

A galaxy is made of **zones**, often one planet each. **Edit…** beside a zone shows it alone, and what you add goes into it; **Whole galaxy** brings the rest back, seen from where you left it.

**Add zone…** adds one in front of the camera: an empty one with the planet you choose, a copy of any zone of the game, or a zone of the game as it is. The editor makes the files and tells the galaxy about them. **Make unique** gives this galaxy a copy of a zone that others use too, and **Take out** removes one.

![Adding a zone to a galaxy](docs/images/add-zone.png)

A galaxy can have 24 zones, itself included, and a zone stands in one place of each star. **Check** finds what goes past that, and in Galaxy 2 it also says when the models of a new zone do not fit in the memory.

![One zone of a galaxy, alone](docs/images/zone.png)

**Switches** connect things: one turns a switch on, others wait for it. The Inspector says whose switch it is, of this zone or of the whole galaxy, and who else uses it. **New switch** gives a free one of either kind, and can also turn a switch of one zone into one that every zone sees, with everything that uses it. A camera area gets a free number with **New camera ID**.

### Cameras

**Cameras › While playing** lists the cameras of the game, each with a small picture and the place where it is used. Choose one and the 3D view shows what the player sees:

- **Drag the picture** to take the camera round Mario, drag with the right button to move what it looks at, use the wheel to go closer.
- **The bar under the view** has the same as dials, with the zoom and the way the camera follows Mario.
- **Click the ground** to put Mario somewhere else, or press **Walk Mario** and walk with the arrow keys: the cameras take turns as in the game.
- Switch **Look through it** off to see the camera from outside, and **Bring it here** to put it where you are.

![A camera of the game, moved in its own picture](docs/images/camera-playing.png)

**Cameras › Intro** is the flight that opens a star, on a timeline: press **K** to make a keyframe from what you see.

**Cameras › CANM files** lists the camera files of the open galaxy: its intros, and the flights the game plays there, such as the arrival of a boss. Click one and it opens where the game shows it, around its object, which moves as in its scene. The keyframes work as in an intro, and each flight can be saved as a `.canm` file or replaced with one.

![A camera file of the game, open with its keyframes](docs/images/camera-file.png)

![The intro of a star on its timeline](docs/images/cameras.png)

### Launch Stars and Sling Stars

Place a star and fly Mario from it to where he should land: the way becomes the path, linked, timed, and with few points. **Watch it** plays the flight of any star as the game does.

![Flying the path of a Launch Star](docs/images/flight.png)

In Galaxy 2, **Ghosts** does the same for Ghost Luigi, the Cosmic Spirits and the Tip Networks. It starts the level in Dolphin and records you while you play. Choose the best try, look at it in the 3D view, cut it, and the game plays it.

![Watching the run of Ghost Luigi](docs/images/ghost-run.png)

### Collision

The collision says where Mario can stand and what the ground does. Select an object and press **Collision**:

- **Paint** ice, lava, sand, quicksand and all the other surfaces, with a brush, a fill, a flat side, or **whole materials** at once: tick one or more.
- **Footsteps** does the same for how steps sound.
- **Change its shape**: move, delete and draw triangles, or add boxes, cylinders and other shapes.
- **Take it away**, or make it again from the model.

**In a window** opens the same collision in the [editor for one model](#the-collision-of-a-model), with more room and without the rest of the galaxy.

In these games the collision belongs to the model, so every object with that model shares it, in every galaxy. The editor asks whether to change all of them or to give this object a copy of its own.

**Add › Invisible solid** makes a wall or a floor that can be touched and not seen.

![The collision of one object, with its materials and surfaces](docs/images/collision.png)

![The surfaces to paint with](docs/images/collision-paint.png)

### Check finds mistakes

**Check** lists what can break the galaxy, and mends most of it with one click: switches nobody turns on, objects without the path or the text they need, stars nobody gives, cameras that do not exist, and more. **F5** looks for what would stop the game before it starts, and offers to mend it first.

In Galaxy 2 it also weighs the models of the galaxy. The game keeps a fixed part of its memory for them and stops when it is full: the editor makes that part larger while there is room, and otherwise tells you which of the models you added are the heaviest.

![Check, with a mistake it can mend](docs/images/check.png)

## Models and textures

**Models** has every model of the game, with six tabs: **Textures**, **Collision**, **Materials**, **Animations**, **Joints** and **Whole**.

- **Paint** on the model and on the flat picture at the same time, or replace a texture with a picture of your own.
- **Collision**: choose what each material does when Mario touches it, or open the [collision editor](#the-collision-of-a-model).
- **Materials**: colours, see-through parts, both sides, how a texture repeats.
- **Animations**: play them, change their keys, make new ones, or add those of a 3D file.
- **Save as…** gives a `.glb` for Blender, with bones and animations.
- **Back to the original** is always there.

![Models: textures, materials, animations and joints](docs/images/models.png)

![Painting on the model and on its picture](docs/images/textures.png)

### The collision of a model

Every object and model has a collision editor, in a window as large as the one for textures. Open it from **Models › Collision**, or with a right click on an object of a galaxy.

- **Paint** ice, lava, sand and the other surfaces on the model: one triangle, a round brush, a fill, a flat side or a whole material.
- **Whole materials**: tick one or more and choose the ground, the walls, the footsteps and how the camera treats them, in one go. The loudspeaker plays the footsteps. The **Collision** page of Models has the same fields, without opening the window.
- **Footsteps** shows the sound of the steps in place of the surfaces. Colours, lists and brushes then work on the sound, and you hear each one as you choose it.
- **Select** triangles and move, turn, scale, copy or delete them. **Add a shape** draws new ones on the model.
- **Give a collision** to something Mario passes through: like the model, simpler, or a box. Or draw it yourself.
- Things made of several moving parts have one collision for each: choose the part, and it is shown on its joint.
- **Put the original collision back** brings back the one of the game, and leaves textures and animations as they are.

![The collision editor: a planet of ice, with a deadly place painted on it](docs/images/collision-editor.png)

![The same planet by its footsteps](docs/images/collision-steps.png)

### Your own 3D models

`.glb`, `.gltf`, `.obj`, `.fbx`, `.dae` and `.stl` files can be used. `.glb` is best, because it holds its textures. Drop the file on the 3D view, or choose **Add › My 3D model…**, and you get a new object for the catalogue.

1. **The object**: its name, its size beside Mario, its direction, and what it is (ground, a moving platform and others).
2. **Its animations**: choose which one plays by itself. Bones and moving parts are both used. If the model carries Mario, its collision moves with it.
3. **What each material does**: ground, ice, lava, the sound of the steps, which you can hear. Tick several to change them together. For single triangles, the [collision editor](#the-collision-of-a-model) opens on the finished object.

![A windmill with an animation of its own becomes an object](docs/images/import-moves.png)

![What its materials do, and how steps sound on them](docs/images/import-materials.png)

**Replace › With my 3D model** in Models gives a new look to something of the game. Choose what the new model does in each animation the game starts: a fox in place of a bee can look around while it waits and run while it flies. A model saved from the editor and changed in Blender keeps all its animations.

Textures and models belong to every object of the same kind. When you change one, the editor asks: all of them, or a copy only for this one. In Galaxy 1 such a copy can only be scenery, because the game knows what an object does by its name.

## Screens and HUD

**Screens and HUD** has everything the game draws over the picture: counters, health, menus, balloons, title cards. Each has its name and a small picture, and the screens of an open mod are there with those of the game.

- **Move, resize and turn** the parts on the picture, as the game draws it, or write exact values.
- **Pictures**: paint on them, replace them, or add one of your own. Colours, fonts and the place of texts too.
- **Languages**: choose one to see the screens with its texts and its own parts. **Every language…** takes what you changed for one into the others.
- **Animations** on a timeline: play them, drag their keys, or go to a frame and move a part to make a new key.
- It edits the files themselves: `.brlyt`, `.brlan`, and the pictures in `.tpl` and `.bti`. What is not changed stays byte for byte as it was.

![The counter of star bits, with the keys of its animation](docs/images/screens.png)

## Cutscenes, dialogue and movies

**Cutscenes** are told as a story: one card for each step, with its picture, who does what and the words, written right there. A new scene only asks what happens first. Choose who talks and it is made: Mario stands before them, the shots are framed, and it plays when he comes near. Then say what happens next.

![A new scene in three steps](docs/images/cutscene-new.png)

The rest happens in the picture itself: drag the characters and the camera, cut or glide to another shot, choose an animation while the character tries it. Click a step to go there, also while the scene plays.

Under the picture you say how the camera of a shot behaves: it **stands still**, **turns after** somebody, **follows** them, or **moves**. A camera that moves has its keyframes right there: go to a moment, drag the picture, and there is one. **Ready moves** make a whole flight with one click, and the flights of the game's own scenes (CANM) are changed in the same way: drag the picture or a diamond on the time line, or type the numbers of a keyframe on the right. The galaxy does not have to be open for that.

![The camera of a shot moves from one keyframe to the next](docs/images/cutscene-camera.png)

The time line shows the same scene in seconds, with sounds and fades. A list says what is still missing. Scenes of the game open in the same way. In both games only a few characters may talk in a scene; one click lets everybody.

![A cutscene of the game on the time line](docs/images/cutscenes.png)

**Dialogue** has every text, with a preview of the balloon in the letters of the game. A talk is a row of cards: messages, questions, conditions and actions, joined by lines. Click a character in a galaxy to change its words right there. In Galaxy 2, **Add a language…** adds one that the disc does not have, such as Italian in the American version: translated here, in a spreadsheet, or taken from another copy of the game.

![Dialogue](docs/images/text.png)

**Tools › Movies…** (Galaxy 1) is a small film studio. Cut and arrange the movies of the story, drop your own videos, pictures and sounds on the timeline, write over the picture, add subtitles in every language, then press **Make the movie**. **Put it in a galaxy…** makes it start where Mario walks.

![A movie on the timeline: a piece of the story, a black screen and words](docs/images/movies.png)

## Music and sounds

| Tab of **Audio** | What it is for |
| --- | --- |
| **Music** | Listen to a track, replace it, set what repeats and how loud it is, and see every galaxy, star and area where it plays. In Galaxy 2 also add tracks and choose which one each galaxy and each star plays |
| **Sounds** | Every sound effect: listen to its recordings, replace them, set what repeats and how loud it is |
| **Objects** | Which sound an object makes, and when, on the timeline of its animations: drag it, make it shorter or longer at its ends, duplicate, copy and paste, also into another object |
| **Musical effects** | The notes that Launch Stars, flip panels and coins play over the music |
| **Wii Remote** | The sounds of its small speaker |

Drag the white line on the wave to listen from any point, or type the time. **Save as…** writes a track or a recording as WAV, FLAC, AIFF, MP3, M4A, OGG or BRSTM, and music also as the game's own AST.

Drop a sound file on what it replaces. Tracks that the game plays note by note, without an audio file, can be chosen for a galaxy but not edited.

![Music, with what repeats](docs/images/audio.png)

**Musical effects.** A Launch Star plays a pattern of notes in the chord of the music, so it sounds different from galaxy to galaxy. You can change the pattern (notes, instrument, speed, echo), the chords of a music, or give one galaxy a pattern of its own (Galaxy 2). When you put in a song of your own, the editor listens to it and finds its beat and chords, so that the stars go with it. **Beat and chords** shows them under the music and lets you correct them.

![The musical effect of the Launch Star](docs/images/arpeggio.png)

![The beat and the chords of a track](docs/images/beat-and-chords.png)

![The sounds of an object on the timeline of its animation](docs/images/object-sounds.png)

## Tables and files

- **Tables** opens every BCSV table as a spreadsheet, with names and notes for the known columns. Copy and paste work with other spreadsheets.
- **Files** opens every archive, file by file: look inside, take a file out, put another one in.
- **Object database** has the names, categories, descriptions and options that the editor shows. Write your own, and share them.
- **Galaxy settings** has the picture, the names and the music of a galaxy. The picture has an editor of its own: take a photo of the galaxy in 3D, paint on it, or use an image from your PC.

### Opening files from anywhere

Files of the two games also open on their own, wherever they are: archives, models, tables, text, collision, textures, screens, animations, music and movies.

- **Drag** files or a whole folder onto the window, or use **File › Open files…** (Ctrl+Shift+O). Folders show their files as in Explorer, and a folder with the files of a galaxy opens in the 3D view.
- **Double click** in Windows works too, after **Settings › Associate game files**: it covers every kind of file the editor opens, adds it to **Open with**, and applies to your Windows user only. Windows may keep a program you chose before for some kind; then right-click such a file › **Open with** › **SMG Advanced Editor** › **Always** once. **Remove association** gives them all back.
- **Ctrl+S** writes into the files you opened, where they are. The game is only read, for what is missing beside them.

![A folder opened by itself, with an archive in it](docs/images/opened-files.png)

![A table of the game](docs/images/tables.png)

![The settings of a galaxy](docs/images/galaxy.png)

![A photo for the picture of a galaxy](docs/images/picture-photo.png)

## New objects with Lua

In Galaxy 2 you can write objects that the game never had. This is a whole one, a platform that goes up and down:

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

`height` and `seconds` appear in the Inspector, so each platform you place can have its own. Press **F5** and the editor turns the script into code of the game. **No compiler is needed.**

- **Code › Learn** has 30 guides, from the first line of Lua to an enemy that thinks, a race and a boss, with scripts that run beside the text. The [Wiki](https://github.com/WiiListZ/smg-advanced-editor/wiki/Lua-scripting) has them too, with a list of every function.
- **Try it** runs a script in the editor, before you start the game. Objects, sounds and the camera do what the script says: looking, moving and shaking.
- Scripts can react to Mario, follow paths, use switches, give and take things, play sounds, start cutscenes, make other objects, be there in the whole game, and share functions.
- They can call every function of the game by name, and change its code as Kamek does: whole functions, single calls, the middle of a function, numbers. They can have classes as in C++ and pieces in assembly. What a Syati module does in C++ has a way in Lua.
- They open in VS Code or another code editor on your PC. **Import…** and **Export…** move them between projects as `.lua` or `.zip`.

![The scripting lessons](docs/images/syati.png)

**Packs.** Scripts that belong together can live in a pack: an enemy and its helper, a set of rules, a whole library. A switch turns the pack on or off in the game without deleting anything. **Export…** makes one `.zip` with the scripts, their models and your notes; whoever drops it on the window has the pack, and a newer version updates it without losing what they changed. A search above the list finds packs and scripts by name, author or the objects they make.

**Mods of others.** Open a mod from its Riivolution XML or its folder, and **Code** shows what it has: its scripts and packs, its Syati modules in C++, ready to be read or turned into Lua, and the compiled file the game loads, with the objects in it and the functions of the game it changes. A build never replaces that file without asking.

![Packs of scripts](docs/images/packs.png)

**Modules in C++.** The community writes modules in C++ for [Syati](https://github.com/SMGCommunity/Syati), its code loader. **Modules** gets them, turns them on and off, and starts new ones. **From C++…**, or a module's `.zip` dropped on the window, turns it into a pack: a Lua script that does the same, with the models of the module. The editor reads `ModuleInfo.json`, takes several modules at once, and offers to download the ones they need. What has no translation is listed with its file and line.

When Syati gets new headers and names, the editor says so and updates your copy: only the files that are different are written.

Modules left in C++ need a compiler: **Build** lists what is missing and can download Syati, the [Kamek](https://github.com/Treeki/Kamek) linker and the module build tool from their own pages. The compiler, CodeWarrior, is a commercial program; the editor neither includes nor downloads it.

## A galaxy of your own

**File › New galaxy…** (Ctrl+Shift+N) starts from a planet under a sky, or from a copy of another galaxy. The planet, the sky, the miniature on the map, the music and the picture can be files of your own. Then it asks where the player finds it:

| Where | What happens | Game |
| --- | --- | --- |
| **In place of a galaxy** | Whatever led to the old one leads to yours. The original can be put back | 1 and 2 |
| **On a world map** | A new point beside a galaxy of your choice | 2 |
| **In a new world** | One of the seven worlds starts over, with its own name and your galaxy on it | 2 |
| **Through a pipe in the hub** | In a new game of your own, see [below](#a-whole-new-game) | 2 |

Without Galaxy Level Engine, Galaxy 2 holds 65 galaxies and comes with 62. A galaxy that is on no map any more can give its files to a new one, which then takes no room. The game knows seven worlds and its save file has no room for more. The domes of Galaxy 1 are fixed in its program, so there a new galaxy always replaces another.

![Making a galaxy](docs/images/new-galaxy.png)

**World map** edits the maps the ship travels on: points, ways, galaxies, star gates, pipes and portals, when a way opens, and the names of the worlds. **W A S D** slides the map, **Q** and **E** go nearer and farther.

![The map of a world](docs/images/worldmap.png)

## Mods

You need a mod only for code, for a new game, or to share your work. The menu **Mods** has everything:

- **New mod…** (Ctrl+N) asks what you want to make: changes to the game, or a new game with only your galaxies. It can start with what you changed until now.
- **Your mods…** lists them. The one with the dot is the one you are working on; the first line is the game itself. The three dots rename a mod, copy it, show its folder or remove it.
- **Import a mod…** takes a `.zip` or `.7z`, a folder, or the XML of a mod for Riivolution, made here or with other tools. **Open folder…** (Ctrl+O) opens one where it is.
- **Riivolution menu…** makes a mod with several options that the player chooses.
- **Close mod** goes back to the game.

When a mod does not have the models of all its objects, the editor offers to read them from another ObjectData folder.

![The list of mods](docs/images/mods.png)

![Home while a mod is open](docs/images/home-mod.png)

## A whole new game

**New mod… › A new game** makes a game of your own on top of Galaxy 2: a hub, a first galaxy, and a pipe that joins them. It can be played at once. It uses [Galaxy Level Engine](https://github.com/SuperHackio/GalaxyLevelEngine) by SuperHackio, which the editor downloads once from its page and sets up: up to 95 galaxies with up to 8 stars each, hubs, warps, a star list and rules.

**Map of your game** shows each galaxy as a card. Drag from one card to another to make a way between them. A new galaxy gets its pipe in the hub by itself, and any galaxy of the original game can be taken over. A list on the right says what is left to do before the game can be played.

- The engine by itself has room for 64 galaxies and 100 tracks. When you need more, the editor makes the tables of the game longer: 95 galaxies and 256 tracks. The save file limits the stars of all the galaxies together, and the window says when they no longer fit.
- Games already made with the engine are imported like any mod. Versions 2 and 3 are edited in this window; the lists of version 1 only as tables.
- A mod you already have can become a new game too.

![The map of a new game](docs/images/gle.png)

## Play and share

- **F5** starts Dolphin with the game, and with the mod over it when one is open.
- **Export…** has three ways: a `.zip` for players, with a text that says how to start it; an SD card or a folder, ready for Riivolution on a console; or the whole project, to go on with it on another computer. It contains only what you changed. If the game itself has changes that are not in the mod, the editor lists them and offers to put them in.
- **Your changes › Share as a mod…** makes a mod of what you changed in the game itself.

![Exporting a mod](docs/images/export.png)

![What a mod changes](docs/images/mod.png)

## Questions and problems

**The window does not open, or the editor opens in Microsoft Edge.** It needs **WebView2**, which is part of Windows 11; on Windows 10 it comes with Edge, or from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/). The window also needs the [Visual C++ Redistributable (x64)](https://aka.ms/vs/17/release/vc_redist.x64.exe), which many programs install.

**The game stops while my galaxy loads.** Open the galaxy and look at **Check**. If it finds nothing, take back the last things you added: **Your changes** shows what differs from the game. Many *different* models are heavier than many copies of one, and a texture of 256 by 256 needs a quarter of the memory of one of 512 by 512.

**I changed one object and all the others changed too.** Things of the same kind share one model and one collision, and zones are shared between galaxies. Choose the copy when the editor asks, or press **Make unique** in the Inspector.

**An object is only a small box in the view.** Its model is not in the folder. Choose another ObjectData folder in **Settings**. Some objects have no model at all and are boxes for that reason.

**How do I get the original back?** **Your changes** for a file, **Replace › Back to the original** for a model, **File › Backups…** for an older version of something.

**Can I use it for a game someone else modded?** Yes: **Import a mod…**, or **Open folder…** with the folder of the mod.

**My question is not here.** Ask on [Discord](https://discord.gg/jwwVKASW2n), or [report a problem](https://github.com/WiiListZ/smg-advanced-editor/issues) with what you did and what you saw.

## What was tried, and limits

Try a mod before you share it. What follows says what was played in Dolphin and what was only checked by reading the saved files back.

| Played in Dolphin | With |
| --- | --- |
| Scripts, copied objects, new models with collision, new galaxies in all places, a new game with its hub, pipe and star list | Galaxy 2, American version |
| Scripts with a race, a boss, a star to win, a lift on a path; scripts that change the code of the game, with assembly | Galaxy 2, American version |
| Packs, one of them off; six C++ modules turned into scripts, with two areas and three objects | Galaxy 2, American version |
| Collision with another surface on every material, and a box drawn on it | Galaxy 2, American version |
| Characters and objects with a path placed in a level | Galaxy 1 European, Galaxy 2 American |
| Cutscenes with new characters | Galaxy 1 European, Galaxy 2 American |
| A new galaxy in place of another, movies | Galaxy 1, European version |
| Models with bones and animations, new and in place of a character | Galaxy 1 European, Galaxy 2 American |
| Musical effects, sounds of objects, recordings of Ghosts, added languages | Galaxy 2, American version |

The other regions, and a real console, were not tried.

- **Code is made for one region**: that of the game you edit. Galaxy 1 has no scripts, because Syati is for Galaxy 2 only.
- **Scripts made from C++**: all the 205 public modules used to test the converter give a script without mistakes. In two of them a few places have no translation, because they were written for older headers of Syati. Only a few were played. Virtual base classes and `.s` files are not translated: no module of the test had them. Lua counts fractions with more digits than the C++ of the game, so very long sums can differ in the last ones.
- **The compiled code of other mods** can be looked at, but not changed or turned back into text. Reading it was tried with files made for the test, not with a published mod.
- **The picture of cutscenes**: much of what actors do is only in the game's code. For those moments the picture shows the likeliest animation, and the details of the clip say so.
- **Recordings of Ghosts** need Windows. Those for a Cosmic Spirit or a Tip Network repeat the buttons with Mario, without the pointer. The races against a Jibberjay cannot be recorded.
- **Added languages**: the consoles have no setting for them, so **F5** and the option *Language* of an exported mod turn them on. The HOME menu stays in the language of the console.
- **Galaxy 1 music**: which track plays where is written in the game's program. The audio can be replaced, the choice cannot.
- **Musical effects** need a music with chords. The world maps and some other tracks have none until you let the editor find them. What it finds is a guess: on 124 tracks of the two games the tempo was right in about four out of five, and so were three quarters of the notes of the chords.
- **What repeats in a recording** of **Sounds** is written the way the game writes its own, and was heard in the editor only, not in the game yet.
- **Sounds of objects**: some recordings are in memory only in certain galaxies, and the editor says which. Galaxy 1 has only the sounds that go with animations.

## For developers

Built with [Bun](https://bun.sh) (backend and executable), React and shadcn/ui for the interface, Three.js for the 3D view and the system's WebView2 for the window.

```bash
bun install
bun start                              # builds the interface and opens the editor
bun run dev                            # the same, in Microsoft Edge
bun run src/main.ts --server-only      # only prints the local address
bun run build                          # release/SMGAdvancedEditor.exe, a single file
```

You need Bun 1.4.3 or newer. `Start.bat` does the first two lines for you.

| Folder | What is in it |
| --- | --- |
| `src/` | The program around the interface: window, files, Dolphin, updates |
| `web/js/formats/` | Reading and writing the files of the games: archives, tables, models, collision, texts, sounds, movies |
| `web/js/core/` | What the editor knows about the games: galaxies, stars, mods, cutscenes, checks |
| `web/js/editor/` | The 3D view, models, painting, importing |
| `web/js/lua/` | The scripts: checking, trying and turning them into code, the lessons, the converter from C++ |
| `web/js/data/` | Descriptions, colours, keys and tutorials |
| `web/src/` | The interface |
| `tests/` | Tests |

```bash
bun test tests                         # formats, collision, scripts, mods, galaxies, tutorials and more
bun run test:ui                        # the real interface, in a headless Edge
bun run test:ui --shots                # the same, and takes most pictures of this page
bun run tests/updates.smoke.ts         # the offer, the download and the installation of an update
```

The interface test needs the folder of at least one game in `SMG1_ROOT` or `SMG2_ROOT`; without them it is skipped. It only reads the game: it works on a temporary mod, and on a small copy to try saving into the game itself, and deletes both at the end. `EDGE_PATH` chooses another Edge.

The code that runs the scripts in the game is compiled in advance, in `web/lua-machine.bin`. After a change in `web/js/lua/cpp` or in the lists of functions, make it again with clang or Zig and a copy of Syati:

```bash
bun run scripts/build-lua-machine.ts <zig.exe or clang++> <Syati folder>
```

The [Wiki](https://github.com/WiiListZ/smg-advanced-editor/wiki) is made from the tutorials, the guides and the list of functions of the editor, and from the pages in `docs/wiki`. After changing any of them, write it into a copy of the wiki's repository and push that:

```bash
bun run scripts/build-wiki.ts <folder of the wiki>
```

Every push to `main` is tested and built by GitHub Actions, which replaces the **Auto** release. A tag such as `v1.0.0`, equal to the version in `package.json`, publishes that version with the notes in `docs/releases/v1.0.0.md`.

**Settings › Discord activity status** shows on your Discord profile that you are using the editor, and can be turned off. The name Discord displays belongs to the application ID in `src/discord-presence.ts`; `SMG_DISCORD_APPLICATION_ID` sets another one.

## Credits and licence

This editor owes much to the people who studied these games:

- [Petari](https://github.com/SMGCommunity/Petari), how the first game works inside
- [Galaxy database](https://github.com/SMGCommunity/galaxydatabase), names and descriptions of objects. It is downloaded only if you ask for it
- [Syati](https://github.com/SMGCommunity/Syati) and [SyatiManager](https://github.com/SMGCommunity/SyatiManager), code for Galaxy 2 and its modules
- [Kamek](https://github.com/Treeki/Kamek), the linker
- [Galaxy Level Engine](https://github.com/SuperHackio/GalaxyLevelEngine) by SuperHackio. It is downloaded only if you ask for it

MP3 files are made by [lamejs](https://github.com/zhuker/lamejs) (the package [@breezystack/lamejs](https://www.npmjs.com/package/@breezystack/lamejs)), a version of the LAME encoder in JavaScript, under the GNU LGPL 3.0. The licences of the included libraries are in `dist/licenses` and in the executable.

The editor is released under the [MIT license](LICENSE). It is not made or endorsed by Nintendo. Super Mario Galaxy and its characters belong to Nintendo.
