export const START = [
  {
    id: 'first', group: 'First steps', title: 'Your first change', summary: 'Open a galaxy, move something, add a few coins, save and play. Ten minutes from nothing to your own level in the game.', go: ['Choose a galaxy', 'galaxies'],
    parts: [
      { title: 'Open a galaxy', steps: [
        ['On **Home** press **Open folder…** and choose the folder of the game you want to edit.', 'One game is enough, Galaxy 1 or Galaxy 2: the editor sees by itself which one it is, and opens it again the next time.'],
        ['Open **{1|Domes}{2|Worlds} and galaxies** and click a galaxy.', 'It opens in a window of its own, so Home and other galaxies can stay open beside it.{2| For a first try take a small one, such as Sky Station.}{1| For a first try take a small one, such as Sweet Sweet Galaxy.}'],
        ['Wait for the models to appear.', 'The first time takes a little longer. What you see is what the console draws: the real models, textures, lights and animations.'],
      ] },
      { title: 'Look around', steps: [
        ['Hold the right mouse button on the 3D view and move the mouse.', 'With the button still held, `W` `A` `S` `D` fly, `Q` and `E` go down and up, `Shift` is faster and the wheel changes the speed.'],
        ['Press `Home` to go back to where Mario starts.', '`F` goes to what is selected, `T` looks straight down.'],
      ] },
      { title: 'Change something', steps: [
        ['Click a coin, an enemy or a tree to select it.', 'The Inspector on the right fills with everything that can be changed about it. A line under each field says what it does.'],
        ['Drag it with the left button.', 'It follows the ground. To move it in one direction only press `W` and pull one of the three arrows.'],
        ['Press **Add** › **Coin** and click on the ground.', 'Hold `Shift` while you click to place several, one per click. `Esc` stops.'],
        ['Made a mistake? Press `Ctrl+Z`.', 'Every change can be undone, one by one, in every part of the editor.'],
      ] },
      { title: 'See it in the game', steps: [
        ['Press `Ctrl+S` to save.', 'There is nothing to choose: the change goes into the files of the game. The originals are kept, so that everything can be put back.'],
        ['Press `F5`.', 'Dolphin starts the game as it is now. Go to the galaxy you edited and look for your coins.'],
      ] },
    ],
    tips: ['The dot before the title of a window means there are changes that are not saved.', 'The star at the top of the window chooses which star of the galaxy you are looking at: something you cannot find may belong to another one.'],
    problems: [['Dolphin does not start', 'Open **Settings** and choose its program under **Dolphin**.'], ['The change is not in the game', 'Look at the star you are playing: under **Layer** the Inspector says in which stars the object is shown. **Always there** is every star.']],
    next: ['around', 'objects', 'galaxy'],
  },
  {
    id: 'around', group: 'First steps', title: 'Find your way in a galaxy', summary: 'Fly, select, hide what is in the way, and work on one planet at a time.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Move the camera', steps: [
        ['Hold the right button to look, and fly with `W` `A` `S` `D`.', 'The wheel changes the flying speed while the button is held. Without the button the wheel goes closer or farther.'],
        ['Hold the middle button to slide.', '`Alt` and a drag go round what is in the middle of the view: the best way to look at a planet from every side.'],
        ['Double-click something to go there.', 'It works in the 3D view and in the list on the left.'],
      ] },
      { title: 'Select', steps: [
        ['Click selects one thing. `Shift+click` adds others, `Ctrl+click` adds or takes out.', 'With several things of the same kind selected, a field of the Inspector changes all of them at once.'],
        ['Press `Q` and drag on empty space to draw a box around many things.', 'With `Shift` the box can start anywhere, also on a planet.'],
        ['Click with the right button for the menu of what is under the pointer.', '**Select all of this kind** and the other lines there save a lot of clicks.'],
      ] },
      { title: 'See only what you need', steps: [
        ['Press **Show** in the bar at the top and take the ticks away from what is in the way.', 'Areas and gravity fields are large boxes and spheres: hiding them makes objects easier to click. The eye beside each group of the list does the same.'],
        ['Choose a star in the bar.', 'Every star shows different things. **All layers** shows everything at once, also what never appears together.'],
        ['Choose a zone in the bar, or press the target beside it in the list.', 'A galaxy is made of zones, often one planet each. Alone, a zone is easier to work on, and what you add goes into it.'],
        ['Write in **Find in this galaxy** to look for something.', 'A name, a number of an ID, or a word such as "launch star".'],
      ] },
    ],
    tips: ['`C` changes between models, collision, and both together.', '`Space` stops all animations: moving platforms are easier to click then.', 'Every key is in **Help** › **Keyboard and mouse**.'],
    problems: [['A click takes the wrong thing', 'Hide its kind in **Show**, or select it by its name in the list.'], ['Everything disappeared', 'Press `Home` to go back to the start, and look whether only one zone is shown.']],
    next: ['objects', 'zones'],
  },
  {
    id: 'changes', group: 'First steps', title: 'Where your changes are', summary: 'What saving does, how to put something back, and when a mod is useful.', go: ['Open your changes', 'mod'],
    parts: [
      { title: 'What saving does', steps: [
        ['Edit and press `Ctrl+S`. That is all.', 'The files of the game are changed, in the folder you chose on Home. The first time a file changes, its original goes into a folder called "My changes to…", in your documents.'],
        ['Open **Tools** › **Your changes** to see the list.', 'Each file is there with what is different inside it: which objects were added, which texts changed.'],
      ] },
      { title: 'Put something back', steps: [
        ['For the last things you did use `Ctrl+Z`.', 'It works until the window is closed, also after saving.'],
        ['For a whole file choose it in **Your changes** and press **Put the original back…**', 'The original takes its place again. Everything you changed in that file is gone, the rest stays.'],
        ['To begin from nothing press **Put everything back…**', 'The editor asks first: this one cannot be undone.'],
      ] },
      { title: 'Leave the game untouched', text: 'If you prefer that the files of the game never change.', steps: [
        ['Open **Settings** and turn on **Keep my changes apart from the game**.', 'What you change then goes into a folder of its own, and `F5` loads it over the game. What you changed already goes along, in both directions.'],
      ] },
      { title: 'A mod', text: 'You do not need one to edit the game. It is for {2|what the game alone cannot have, such as scripts and Galaxy Level Engine, and for }giving your work to others{1|, or for keeping it apart from the game}.', steps: [
        ['Press **Share as a mod…** in Your changes, or `Ctrl+N`.', 'Give it a name. **Put in what I changed until now** copies your changes into it.'],
        ['From now on you work in that mod: its name is in the title of the window.', 'Home shows what a mod has more than the game, such as **Export…**. **Close mod** goes back to editing the game itself.'],
      ] },
    ],
    tips: ['Do not move or delete the folder "My changes to…": without it the originals cannot be put back.', 'The folder of a mod can be copied to keep a safe version of it.', 'The editor always starts with the game itself. To find the last mod open instead, turn on **Go on with the last mod** in the Settings.'],
    next: ['play', 'export', 'othermods'],
  },
  {
    id: 'play', group: 'First steps', title: 'Try it in Dolphin', summary: 'Start the game with your changes, and find out why something does not show up.', go: ['Open your changes', 'mod'],
    parts: [
      { title: 'Start', steps: [
        ['Press `F5`, or the play button in the bar.', 'The editor saves{2|, puts the code of your scripts together when there is any,} and starts Dolphin. If it finds something that would stop the game and can mend it, it asks first: choose **Mend and play**.'],
        ['The first time, look at **Settings** › **Dolphin**.', 'The editor looks for the emulator by itself. If it finds an old one, choose another: mods need a version from 2022 or later.'],
        ['Play up to the galaxy you changed.', 'A save file that already has the galaxy open saves a lot of time. Keep a copy of it for your tests.'],
      ] },
      { title: 'Go faster', steps: [
        ['Move the start point close to what you are testing.', 'It is under **Start points** in the list, with the number 0. Remember to put it back.'],
        ['Press **Check** before you start.', 'What it lists would stop the game or make a star impossible.'],
        ['Leave Dolphin open while you edit? Close it before you press `F5` again.', 'The game reads its files when it needs them, and a changed file in the middle of a level can stop it.'],
      ] },
    ],
    problems: [['The game stops while loading the galaxy', 'Undo your last changes one at a time. The usual reasons are an object the game does not know, a model with too many triangles, or too many different objects in one galaxy.'], ['An object is missing in the game', 'It may be in a layer that this star does not show, or it waits for a switch: look at **Layer** and at **Appears when**.'], ['Nothing changed at all', 'Check that the region of the game in Dolphin is the one of the folder on Home.']],
    next: ['mistakes', 'export'],
  },
  {
    id: 'mistakes', group: 'First steps', title: 'Let the editor look for mistakes', summary: 'The Check tab finds what crashes the game or makes a star impossible.', go: ['Open Check', 'level:check'],
    parts: [{ steps: [
      ['Open the **Check** tab. The number beside it is how many things there are to look at.', 'It is counted again while you work, so a mistake shows up as soon as you make it.'],
      ['Click a line to go to what it is about.', 'The line says what is wrong and what happens in the game because of it.'],
      ['Press the button of a line to fix it, or **Fix all**.', 'Only mistakes with one sensible answer have a button. A fix can be undone like everything else.'],
      ['Before you share your work open **Your changes** and press **Check** there.', 'It looks at every galaxy you changed, not only the open one.'],
    ] }],
    tips: ['Red lines can stop the game. Yellow ones are allowed, but usually not what you wanted.', 'The original galaxies have some yellow lines too: Nintendo left things behind.'],
    next: ['play', 'switches'],
  },
];
