## Starting

**The window does not open, or the editor opens in Microsoft Edge.**
It needs WebView2, which is part of Windows 11. On Windows 10 it comes with Edge, or from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/). The window also needs the [Visual C++ Redistributable (x64)](https://aka.ms/vs/17/release/vc_redist.x64.exe).

**Windows says that it protected my PC.**
The file is not signed. Choose *More info › Run anyway*, or build it yourself: the README says how.

**An object is only a small box.**
Its model is not in the folder. Choose another ObjectData folder in **Settings**. Some objects have no model at all.

## Changing things

**I changed one object and all others changed too.**
Things of the same kind share one model and one collision. Choose the copy when the editor asks, or press **Make unique** in the Inspector. See [[Make one object different]].

**How do I get the original back?**
**Your changes** for a file, **Replace › Back to the original** for a model, **File › Backups…** for an older version of something.

**Can I use a model with animations?**
Yes: `.glb` is best. See [[Use your own 3D model]], and [[Change a model in Blender]] to put one in place of a character.

## Playing

**The game stops while my galaxy loads.**
Open the galaxy and look at **Check**, or press <kbd>F5</kbd>: the editor looks for what would stop the game before it starts it. When it finds nothing, take back the last things you added.

**It says that my galaxy has more models than fit in the memory.**
Galaxy 2 keeps a fixed part of its memory for the models of a galaxy. What counts is how many *different* ones there are, not how many copies. Take out the heaviest in the list, or import your own again with smaller textures: a texture of 512 by 512 is four times as heavy as one of 256 by 256.

**My mod does not work on somebody else's console.**
Text and code are made for one region. Look at the region of their disc.

## Scripts

**My script is not in the game.**
Is a mod open? Scripts need one. Then look at **Code › Build**: a script with a mistake is left out. More under [[Lua When something does not work|When something does not work]].

**Can I use scripts in Galaxy 1?**
No. Syati, the code loader they are built on, is for Galaxy 2.

**Do players need anything for a mod with scripts?**
No, everything is in the mod.

## Still stuck?

Ask on [Discord](https://discord.gg/jwwVKASW2n), or [report a problem](https://github.com/WiiListZ/smg-advanced-editor/issues) with what you did and what you saw.
