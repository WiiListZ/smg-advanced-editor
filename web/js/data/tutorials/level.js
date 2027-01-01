export const LEVEL = [
  {
    id: 'galaxy', group: 'Build a level', title: 'Make a galaxy of your own', summary: 'From a planet under a sky, or from a copy: {2|on a world map, in the place of another galaxy, in a new world, or in a new game}{1|it takes the place of another galaxy}.', go: ['Open {1|Domes}{2|Worlds} and galaxies', 'galaxies'],
    parts: [
      { title: 'Where it goes', text: '{2|This is the first choice, because it decides how the player gets there.}{1|The domes have a fixed number of places, so a new galaxy takes the one of another.}', steps: [
        ['Open **{1|Domes}{2|Worlds} and galaxies** and press **New galaxy…**.', '`Ctrl+Shift+N` opens the same window from anywhere.'],
        ['@2 **On a world map**: a galaxy more, on a new point of the map.', 'Choose the galaxy it stands beside and which star opens the way.'],
        ['**In place of a galaxy**: whatever led to the old one leads to the new one.', 'The new galaxy has as many stars as the old one, so that the stars of the game still add up.'],
        ['@2 **In a new world**: one of the seven worlds is started over, with your galaxy on it and a name of its own.', 'The program of the game and its save file have room for seven worlds. The galaxies that were on it leave the map; you can put them back, or use their files for new ones.'],
        ['@2 **With Galaxy Level Engine**: for a whole new game.', 'It goes into a mod, with its own star list instead of the world maps.'],
      ] },
      { title: 'What it begins with', steps: [
        ['Give it a name and choose a planet and a sky.', 'The picture on the right shows them. You get the planet with its gravity, a start point and the stars: enough to walk around at once.'],
        ['Or choose **A copy of a galaxy** under **Begin with**.', 'Everything is copied: objects, cameras, texts of the stars, music. The zones it uses stay shared with the original.'],
        ['Write how many stars it has and what they are called.', 'Each star is on a layer of its own and only shows up in its own mission.'],
        ['Press **Create and open**.', 'The files are written, and the galaxy opens in the 3D view.'],
      ] },
      { title: 'With files of your own', text: 'Beside the planet, the sky, the miniature, the music and the picture there is a button with an arrow: it takes a file from your PC.', steps: [
        ['For the planet and the sky choose a 3D file.', 'The planet asks for its materials, as any imported model does. A sky is made as wide as those of the game, and you look at it from the inside.'],
        ['The **Miniature** is the small model {2|on the world map}{1|in the dome}.', 'A ring, a cube, a tree: simple shapes are the easiest to recognize from far away.'],
        ['For **Music** choose a song and what repeats.', '{2|It is added after the tracks of the game.}{1|It takes the place of the track of the galaxy you replace.}'],
        ['For **Picture** choose the part of an image that is shown.', 'It is the wide picture in the lists of the game. A photo of the finished level can take its place later.'],
      ] },
      { title: 'Go on from there', steps: [
        ['Build the level as in any other galaxy.', 'The tutorial "Build a small planet" is a good next step.'],
        ['Open **Picture and name** for the preview picture.', 'A new galaxy begins with the picture of the one its files were made from.'],
        ['Save and press `F5`.', '{2|On a world map the point is there from the start, if the way to it is open.}{1|It is in the dome, where the old one was.}'],
      ] },
    ],
    tips: ['@2 The game holds 65 galaxies and comes with 62; with Galaxy Level Engine 95. When there is no room left, give the new one the files of a galaxy that is on no map: **Its files** lists them.', 'The three dots beside a galaxy in **{1|Domes}{2|Worlds} and galaxies** delete one of yours, with the miniature, the track and the picture only it had, or put the original of a replaced one back.', '@2 A world can have any name: the game\'s title letters only include those of its own texts, and the editor adds the ones that are missing.'],
    problems: [['@2 The galaxy is not on the map in the game', 'The way to it opens later: look at **When it opens** in **World map**.'], ['The star does not end the level', 'The first option of the Power Star has to be the number of the star being played.']],
    next: ['planet', 'worldmap', 'galaxy-picture'],
  },
  {
    id: 'planet', group: 'Build a level', title: 'Build a small planet', summary: 'A project from nothing: a planet to walk on, gravity, some enemies and a star to win.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'The ground', text: 'Work in a galaxy you do not mind changing, away from the other planets.', steps: [
        ['Fly to an empty place and press `Shift+A`.', 'The catalogue opens. The category with the planets is on the left.'],
        ['Choose a round planet, look at it in 3D, press **Add** and click where it goes.', 'Without ground under the pointer it is placed at the distance of what you were looking at.'],
        ['In the Inspector read its position and write it down, or keep the planet selected.', 'The gravity goes in the same place.'],
      ] },
      { title: 'The gravity', steps: [
        ['Press **Add** › **Gravity** and choose the point gravity.', 'It pulls towards its centre from every side: what a round planet needs.'],
        ['Click on the planet, then copy the three numbers of the planet\'s **Position** into those of the gravity.', 'The centre of the field has to be the centre of the planet, or Mario stands crooked.'],
        ['Set **Surface distance** to the radius of the planet and **Range** to how far it should pull.', 'A range of twice the radius lets Mario jump high without flying away. The outline in the 3D view shows it.'],
        ['Put a coin on the planet and press `G`.', 'It falls to the ground the way Mario would. When it goes the wrong way, another field is stronger there: raise **Priority**.'],
      ] },
      { title: 'Something to do', steps: [
        ['Add some Goombas, coins and a few trees from the catalogue.', 'With **Settings** › **Align to the ground** on, everything you add or drag turns to stand on the planet.'],
        ['Add a **Power Star** and set its first option to the number of the star.', 'The number says which star of the galaxy Mario gets.'],
        ['Place a **Launch Star** on the planet before this one, and one here to go on.', 'The tutorial "Launch Stars and pipes" explains their flight.'],
      ] },
      { title: 'Finish', steps: [
        ['Open **Check** and correct what it lists.', 'It knows whether the star can be taken and whether Mario can fall out of every gravity.'],
        ['Save, press `F5` and play it.', 'For a quick test move the start point number 0 onto your planet.'],
      ] },
    ],
    tips: ['A planet of your own can come from Blender: see "Use your own 3D model".', 'Large planets do not follow the pointer until they are selected, so that you do not move them by mistake.'],
    problems: [['Mario falls through the planet', 'The model has no collision: select it, press **Collision** and give it one.'], ['Mario floats away when he jumps', 'Make the **Range** of the gravity larger.']],
    next: ['gravity', 'travel', 'stars'],
  },
  {
    id: 'objects', group: 'Build a level', title: 'Add and set up objects', summary: 'The catalogue, what the options mean, layers, copies and quick placing.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Find an object', steps: [
        ['Press `Shift+A`, or **Add** › **Object…**', 'Every object has a picture and a category. **Custom** holds what you made yourself.'],
        ['Write what you look for, or choose a category.', 'Plain words work as well as the names of the game: "goomba" finds Kuribo.'],
        ['Click an object to see it in 3D and read what it does.', 'Turn it with the pointer. The options it has are listed below, before you add it.'],
        ['Press **Add** and click in the galaxy. Or drag it straight from the list into the view.', '`Shift` keeps adding, one for each click.'],
      ] },
      { title: 'Set it up', steps: [
        ['Look at the Inspector: position, rotation, scale, then the options.', 'Options are eight numbers that mean something different for every object. Where the meaning is known it is written under the field, often with a list to choose from. -1 is the normal value.'],
        ['Choose the **Layer**.', '**Always there** is in every star. A letter is shown only in the stars that use that layer.'],
        ['Under **Links** choose the path it follows, its camera, or the moving part it rides on.', 'The button beside each one shows the other end in the 3D view.'],
      ] },
      { title: 'Work quickly', steps: [
        ['`Ctrl+D` copies what is selected right there; `Ctrl+C` and `Ctrl+V` carry it to another zone or galaxy.', 'Between two windows too: copy in one galaxy, paste in the other.'],
        ['`G` puts it on the ground under it.', '"Under" follows the gravity of that point, also on the bottom of a planet.'],
        ['Press **Snap** to move in exact steps.', 'Useful for floors made of blocks. **Stick to ground** keeps things on the surface while they move.'],
        ['**Change…** in the Inspector turns an object into another one in the same place.', 'Position, switches and links stay. Options can mean something else in the new one.'],
      ] },
    ],
    tips: ['With **Describe objects before adding them** off in the Settings, one click in the catalogue adds the object.', 'The community has described over 2,000 objects: download the descriptions from Home or from the **Object database…**.', '`Alt` during a drag stands the object on the surface, or keeps its rotation: the opposite of the setting.'],
    problems: [['The object is a grey box', 'Its model is not in this folder. Choose a **Folder for missing models** in the Settings.'], ['It does nothing in the game', 'Many objects wait for a switch, a path or a group. Read its description and look at the same object in a galaxy of the game.']],
    next: ['byname', 'paths', 'switches'],
  },
  {
    id: 'byname', group: 'Build a level', title: 'Objects that are not in the list', summary: 'Add anything by its internal name: unused objects, areas nobody has described, objects of a module.', go: ['Open the galaxy', 'level:outline'],
    parts: [{ steps: [
      ['Press **Add** › **By name…**', 'It is also inside the Gravity and Area menus and at the bottom of the catalogue.'],
      ['Write the name exactly as the game writes it.', 'Capital letters count: `Kuribo` is the Goomba, `kuribo` is nothing.'],
      ['Read what the editor says about it.', 'It knows whether the game creates an object with this name, whether there is only a model, or whether nobody knows it.'],
      ['Under **Add it as** choose object, area or gravity, press **Add** and click in the galaxy.', 'For areas choose the shape too. An unknown object is drawn as a box when it has no model.'],
      ['Try it in the game at once, alone.', 'A wrong name is simply left out by the game. A right one with wrong options can stop it.'],
    ] }],
    tips: ['Give it a name and a description of your own: **Edit** beside its name opens the object database. From then on it is in the catalogue.', '@2 An object made by a script or by a C++ module is added this way when the editor does not list it.'],
    next: ['database', 'script'],
  },
  {
    id: 'gravity', group: 'Build a level', title: 'Gravity', summary: 'Which way is down: round planets, floors, tubes, walls to walk on, and how fields work together.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Choose a shape', text: 'Down is decided only by gravity fields, never by the ground itself.', steps: [
        ['Press **Add** › **Gravity**.', 'Point: round planets. Flat in a box: floors, rooms, 2D parts. Bar: long capsules. Disk: flat round planets with two sides. Cube: cubes with six floors. Ring: donuts. Path: tubes that bend.'],
        ['Click near what it is for, then move it to the middle with `W`.', 'Fields are easier to place seen from above, with `T`.'],
        ['Turn (`E`) and scale (`R`) it until it covers the place.', 'For boxes the green arrow is up: Mario falls against it.'],
      ] },
      { title: 'How far it pulls', steps: [
        ['Set **Range**.', 'In units, measured from the shape. Mario is about 160 tall and jumps about 400 high. -1 pulls everywhere.'],
        ['Set **Surface distance** for round shapes.', 'It is the radius of the planet: it makes the strength right near the ground.'],
      ] },
      { title: 'Where fields meet', steps: [
        ['Give the inner one the higher **Priority**.', 'The highest number wins. A room inside a planet needs a number above that of the planet.'],
        ['Leave the same number to blend two fields.', 'Equal numbers are added together: useful between two planets that touch.'],
        ['Test it: select a coin in the overlap and press `G`.', 'It lands where Mario would.'],
      ] },
      { title: 'Turn it on and off', steps: [
        ['Give the field a switch under **Works when**.', 'With a ground-pound switch this turns a room upside down.'],
        ['**Push instead of pull** turns the direction around.', 'Mario walks on the inside of a ball.'],
      ] },
    ],
    tips: ['Outside every field Mario floats away and loses a life: planets close to each other should overlap a little.', '**Affects** can limit a field to shadows, so that they fall the right way while Mario is not touched.', 'The arrows inside the fields show the pull. **Show** › **Gravity arrows** hides them.'],
    problems: [['Mario stands crooked', 'The centre of the field is not the centre of the planet: copy the position.'], ['He sticks to the wrong planet', 'The other field reaches too far or has a higher priority.']],
    next: ['planet', 'areas'],
  },
  {
    id: 'areas', group: 'Build a level', title: 'Areas: water, death, music and more', summary: 'Invisible volumes that do something to whoever is inside.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Place one', steps: [
        ['Press **Add** › **Area** and choose what it does.', 'The most used are in the menu, the rest under **All of them…**'],
        ['Click where it goes, then set its size with `R`.', 'The size is the scale times 1000 units. **Shape** changes between box, sphere, cylinder and half sphere.'],
        ['Read the options in the Inspector.', 'They are different for each area: how strong the current is, which light, which start point.'],
      ] },
      { title: 'Useful ones', steps: [
        ['Water: Mario swims inside.', 'The area is only the water itself. The surface you see is a model, such as a water plane from the catalogue.'],
        ['Death: under platforms, and all around a level.', 'Without one Mario falls for a long time before he loses the life.'],
        ['Restart: where Mario comes back after losing a life.', 'Its first option is the number of a start point. Add that one with **Add** › **Mario** › **Start point** and give it the same number.'],
        ['Switch: turns something on when Mario walks in.', 'An invisible button. See "Switches".'],
        ['Light and music: a cave gets darker, a boss gets his song.', 'The light number comes from **Lights**; the music number from **Galaxy settings** › **Extra tracks**.'],
      ] },
      { title: 'Black holes', text: 'They swallow whoever comes near. How near is not what one sees: the whirl and the place where it swallows have a size each.', steps: [
        ['Press **Add** › **Object** and look for "black hole".', 'The first swallows in a ball around it, **Black hole with a box** in a box: that one goes under a whole level, instead of a death area.'],
        ['Set its reach with `R`, or type it in the Inspector.', 'The outline in the 3D view is exactly where the game catches Mario.'],
        ['Change **Width of the whirl** if it should look smaller or larger.', 'The game itself often puts a small whirl in a very wide box.'],
        ['Press **Show it swallow Mario**.', 'He turns around the middle, gets smaller and disappears, as when one plays. In a very large one the preview starts near the middle, so that he can be seen.'],
      ] },
      { title: 'Only at the right moment', steps: [
        ['Use **Works when** and **Off when**.', 'A lava floor that turns harmless after a switch is a death area with **Off when**.'],
      ] },
    ],
    tips: ['Too many boxes in the way? **Show** hides areas; the list on the left still selects them.', 'Where two areas of one kind overlap, look for an option called **Order**: the higher number wins.'],
    next: ['switches', 'lights', 'cameras'],
  },
  {
    id: 'paths', group: 'Build a level', title: 'Paths and moving things', summary: 'Lifts, patrols, rows of coins, tubes of gravity: everything that follows a line.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Draw the line', steps: [
        ['Press **Add** › **Path** and click its points in the 3D view, one after the other.', 'They land on the ground under the pointer. `Esc` ends it.'],
        ['Select a point and move it. The two small cubes are its handles: they bend the line.', '**Sharp corner** puts both handles on the point, for straight pieces.'],
        ['Press `A` to add a point after the one selected.', 'With the right button on a point there is also **Add a point at the end**.'],
        ['Select the path itself and choose whether it is **Closed**.', 'A closed path goes back to its first point: good for a round trip. **Turn around** makes everything go the other way.'],
      ] },
      { title: 'Let something follow it', steps: [
        ['Select the lift, the enemy or the platform and open **Path**, in the Inspector.', 'Search by number, by name, or by what already follows a path. Not every object can follow one: its description says so, or try with the same object of a galaxy of the game.'],
        ['Or press **New path** to draw one that begins at the object.', '**Show it** goes to the path. Select a path to see everything that follows it.'],
        ['Set the speed. It is an option of the object or of the points, depending on the object.', 'For moving parts of the ground, options of a point set the speed of the piece after it and how long to wait there.'],
        ['Press `Space` in the 3D view.', 'Many objects already move along their path in the editor, so you see the way before trying the game.'],
      ] },
      { title: 'A platform that carries others', steps: [
        ['Place a moving part of the ground from the catalogue and give it a path.', 'These are in the list as **Moving parts**.'],
        ['On the other objects choose it under **Attached to**.', 'Coins and enemies travel with it. Place them where they should be when the galaxy starts.'],
      ] },
    ],
    tips: ['Objects that stop the game without a path get one as soon as you place them. Move its points where you like.', 'You can type a number no path has yet, for a path you make later: the list offers **Use number**.', 'Coins on a path need only their number and the path: they spread by themselves.', 'A path for a camera has **Used for** set to cameras.'],
    problems: [['The object stays where it is', 'It may start only **When Mario stands on it**, or wait for its switch.'], ['It jumps at the end of the path', 'Close the path, or use an object that turns back at the end.']],
    next: ['switches', 'travel'],
  },
  {
    id: 'switches', group: 'Build a level', title: 'Switches: make something happen', summary: 'Defeat the enemies and a star appears. One number connects who starts and who waits.', go: ['Open Switches', 'level:switches'],
    parts: [
      { title: 'How they work', text: 'A switch is only a number that is on or off. Somebody turns it on, somebody else waits for it. They never need to know each other.', steps: [
        ['Switches 0 to 127 belong to one zone.', 'Two zones can both have a switch 1 and they are not the same.'],
        ['Switches 1000 to 1127 belong to the whole galaxy.', 'Use these when the button is in one zone and the door in another.'],
        ['**New switch**, in the Inspector, asks which of the two you want.', 'Under the number you read whose switch it is. The same menu changes a switch you have from one kind to the other, with everything in the zone that uses it.'],
      ] },
      { title: 'A star after three enemies', steps: [
        ['Place three Goombas and select all of them with `Shift+click`.', 'What you change in the Inspector now changes all three.'],
        ['Give them the same **Group**, and under **Turns on when gone** choose **New switch**.', 'With a group the switch turns on when the last one is gone, not at the first. Not every enemy knows groups: when one is enough, leave the group out.'],
        ['Place a **Power Star** and choose the same number under **Appears when**.', 'It stays hidden until then and arrives with its own little scene.'],
        ['Give the star a camera under **Camera**, so that the player sees where it appears.', 'Without one the view stays where it is.'],
      ] },
      { title: 'Other starts', steps: [
        ['A ground-pound switch turns on its **Switch A**.', 'Find it in the catalogue as "Ground-pound switch".'],
        ['A switch area turns it on when Mario walks in.', 'Its options say whether it goes off again when he leaves.'],
        ['A lever, a timer switch, a character after a talk…', 'Look for "switch" in the catalogue, and in conversations for the actions.'],
      ] },
      { title: 'See the connections', steps: [
        ['Press **Edit…** beside **Switches** in the Galaxy tab.', 'Each number shows on the left what turns it on and on the right what waits for it. A click closes the window and selects them in the 3D view.'],
        ['Look for lines without a left or a right side.', 'They are the reason why something never happens. **Check** lists them too.'],
      ] },
    ],
    tips: ['Choose **New switch** instead of a number: the editor takes a free one.', '**Sleeps when** hides something as long as a switch is on: good for things that go away.'],
    problems: [['The star is there from the start', 'Its **Appears when** is empty.'], ['It never appears', 'The two sides are in different zones: select one, choose **New switch** › **For the whole galaxy**, and give the other side the same number.']],
    next: ['stars', 'script-switch'],
  },
  {
    id: 'stars', group: 'Build a level', title: 'Stars and layers', summary: 'One galaxy, several missions: decide what each star shows, and make a new one.', go: ['Open Stars', 'level:stars'],
    parts: [
      { title: 'What a layer is', text: 'Everything placed in a zone is in a layer. A star is a list of the layers that are on.', steps: [
        ['Things in **Always there** are in every star.', 'The planets, the gravity and the start point usually are.'],
        ['Things in Layer A, B, C… appear only when the star shows that layer.', 'A boss, or the coins of a purple coin mission.'],
      ] },
      { title: 'Change a star', steps: [
        ['In the Galaxy tab press **Edit…** beside **Stars** and choose one.', 'The window shows its settings, and a small picture of the galaxy as it is in that star.'],
        ['Under **What this star shows** tick the groups this star should have.', 'Each one says what is in it, which layer it is and which other stars have it. What is always there is only counted.'],
        ['Point at a group and press the button at its end to find it.', 'The small picture goes there and marks its objects.'],
        ['Select objects and change their **Layer** in the Inspector.', 'Objects for one star only go into a layer that no other star uses.'],
      ] },
      { title: 'A new star', steps: [
        ['Press **New from this one**.', 'It starts with the same layers, and with a Power Star of its own beside the first one. A galaxy can have eight stars at most.'],
        ['Under **Who gives this star** choose a boss, a crystal or something else.', 'The star stays hidden until then. With **Nobody** it is there from the start.'],
        ['Press **New layer for this star** under **What this star shows**.', 'It takes a layer no other star uses. Select the things that belong only to this star and choose that **Layer** in the Inspector, then move its Power Star to where the mission ends.'],
        ['Press **Rename…** to give it a name in every language.', 'The name appears when the star is chosen and in the pause menu.'],
        ['Set **Comet**, **Colour of the star** and **Music** when it needs them.', 'A comet brings its own rules, such as a time limit.'],
        ['@2 Write the **Time limit** in hours, minutes and seconds.', '**Same time for Luigi** copies it to the time Luigi has. With everything at 0 there is no limit.'],
        ['@2 For a green star, add a Green Star in the 3D view and press **Make a green star** in the Inspector.', 'It gets a number of its own, and is looked for while another star is played. In the 3D view it is green, as in the game.'],
      ] },
    ],
    tips: ['Stars shown in the bar at the top and in this window are the same: changing one changes the other.', 'Deleting a star leaves the objects of its layers in the galaxy.'],
    problems: [['The new star cannot be chosen in the game', 'A star usually opens after others. Try it in a save file that has the rest.']],
    next: ['switches', 'intro', 'names'],
  },
  {
    id: 'travel', group: 'Build a level', title: 'Launch Stars and pipes', summary: 'Bring Mario from one planet to the next.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'A Launch Star', steps: [
        ['Press **Add** › **Launch Star** and click where it stands.', 'Leave room above it: Mario spins and flies off along its path.'],
        ['Press **Fly the path** in the Inspector. Now you move Mario: `W` `A` `S` `D` ahead, back and to the sides, `E` and `Q` up and down, and drag with the right button to steer.', 'The wheel changes the speed, `Shift` is faster, `Backspace` goes back along the way. Leave the star upwards and take a wide curve: too close to a planet it looks like a crash.'],
        ['Stop near the ground where he should land and press `Enter`.', 'The way you took becomes the path, down to the ground, linked to the star. The trembling of the hand is taken out.'],
        ['Press **Watch it** to see the flight as the game shows it.', '**Flight time** makes it faster or slower, in sixtieths of a second. The points of the path can still be moved by hand.'],
        ['Give it a camera under **Camera** when the flight should be seen from a certain side.', 'Without one the camera follows from behind.'],
      ] },
      { title: 'Let it appear later', steps: [
        ['Set **Appears when** to the switch of the task before.', 'The usual rhythm of these games: finish the planet, the Launch Star comes.'],
      ] },
      { title: 'A pipe', steps: [
        ['Place two pipes and give both the same pair number.', 'Their options say which is an entrance, which an exit, and how strongly Mario is pushed out.'],
        ['Turn the second one the way Mario should come out.', 'Its up arrow is the way out. The place needs gravity, or he floats away.'],
      ] },
    ],
    tips: ['A **Sling Star** from the catalogue is the small one: without a path it throws Mario straight ahead, and a path is flown in the same way.', 'A path with only two points is an arc: the first point is its greatest height, the second the landing. From three points on Mario follows the line.', 'Look at the last point: Mario must land inside a gravity field.'],
    next: ['paths', 'cameras'],
  },
  {
    id: 'ghosts', group: 'Build a level', game: 'smg2', title: 'Ghost Luigi, Cosmic Spirits and Tip Networks', summary: 'Play a part of your level in Dolphin and let the game show it to the player.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'What plays a recording', text: 'Three objects do. Ghost Luigi runs a way the player can follow. A Cosmic Spirit finishes the star for a player who lost many lives. A Tip Network is the screen that shows how something is done.', steps: [
        ['Open **Ghosts** on top of the Galaxy list.', 'It lists all of them in this galaxy, and how long the recording of each one is.'],
        ['Press **Add to the galaxy**, choose one, and click where it goes.', 'A Tip Network and a Cosmic Spirit also need the start point where their recording begins: put it just before the difficult part and choose it in their options.'],
      ] },
      { title: 'Record it', steps: [
        ['Choose it in the list and press **Record in Dolphin**.', 'Dolphin opens the galaxy, at that start point, with the changes you made. Your own progress in the game is only read, never written.'],
        ['Play. Every time the level begins, a new try appears in the window.', 'When it goes wrong, lose a life and begin again: the earlier tries stay in the list.'],
        ['Press button `2` of the Wii Remote to mark the end.', 'For Ghost Luigi press it where he should begin, and again where he should end. Marks can be left out: the end is then where you stop.'],
        ['Press **Use it** next to the try you like.', 'It is now in the galaxy, in place of the one before. `Ctrl+Z` takes it back.'],
      ] },
      { title: 'Look at it and cut it', steps: [
        ['Press **Look and cut** next to a try.', 'The player runs the recorded way in the 3D view. `Space` stops it, `,` and `.` go one frame back and on.'],
        ['Go to the moment where it should end and press **End here**, then **Use it**.', 'Ghost Luigi can also be cut at the front with **Begin here**. The other two always begin with the level.'],
        ['For a Cosmic Spirit or a Tip Network, press **Watch in Dolphin**.', 'The game itself plays it, as the player will see it.'],
      ] },
    ],
    tips: ['Ghost Luigi has a recording of his own for every star he is in.', 'The game plays the buttons of a Cosmic Spirit and a Tip Network again, not the way. Record them last: when you move something in the level afterwards, Mario may run into it.', 'Recordings can be saved as .gst and .pad files with **Export…**, and brought into another galaxy with **Import…**.'],
    problems: [['Ghost Luigi is not there in the game', 'He appears only after the player has taken that star once.'], ['Mario does something else than in the recording', 'The recording repeats only the buttons, not where you pointed at the screen, and always with Mario. Record it again without the pointer, and leave out what depends on luck.'], ['Dolphin does not go to the level by itself', 'With Galaxy Level Engine or modules in C++ the game starts normally. Go to the star yourself: the tries are recorded all the same.'], ['The recording does not begin', 'It works on Windows, and only while Dolphin plays the second Galaxy.']],
    next: ['travel', 'stars', 'objects'],
  },
  {
    id: 'zones', group: 'Build a level', title: 'Zones: a galaxy made of pieces', summary: 'How to add one, move it as a whole, and work on it alone.', go: ['Open the galaxy', 'level:outline'],
    parts: [{ title: 'Work with the zones of a galaxy', steps: [
      ['Look at the bottom of the Galaxy tab: the main zone comes first, the others are placed inside it.', 'Each has its own objects, gravity, areas, cameras and switches below 1000.'],
      ['Press **Edit…** beside a zone to edit it alone.', 'What you add then goes into that zone. **Whole galaxy**, over the 3D view, or `Esc` brings the rest back.'],
      ['Open **Where the zones are** to move a whole zone.', 'Everything in it moves together: the quickest way to shift a planet with all that stands on it.'],
      ['Choose where new things go with **Zone for new objects** in the catalogue.', 'Usually the zone of the planet they stand on, so that they move with it.'],
      ['A zone can be used by several galaxies.', 'A change shows up in all of them. **Make it unique**, in the menu **…** beside its name, gives this galaxy a copy of its own.'],
    ] }, { title: 'Add a zone', steps: [
      ['Press **Add zone…** beside the word Zones.', 'It is under **Add** in the top bar too.'],
      ['**New** is an empty zone, with a planet and its gravity if you choose one.', 'Give it a name. What you add to the galaxy next goes into it.'],
      ['**Copy of a zone** takes any zone of the game with everything in it, what its characters say included.', 'It has files of its own, so you can change it freely.'],
      ['**Zone of the game** adds one as it is.', 'It stays shared with the galaxies that have it.'],
      ['The zone appears in front of the camera: move and turn it as one piece.', 'It is there in every star. To show it in some stars only, move it to another **Layer** in the Inspector.'],
      ['**Take it out of the galaxy**, in the same menu, removes it wherever it stands.', 'Its files stay in the game, and you can add it again.'],
    ] }],
    problems: [['Everything of a zone is in the wrong place', 'It stands twice in the same star, and the game shows a zone only once in a star. Delete one of the two and add a copy of the zone instead.'], ['@2 The game stops while the galaxy loads', 'A zone brings its models, and the memory is full. Open **Check**: it says so, and **Give the memory** makes the room when there is enough.']],
    tips: ['Zones without a galaxy of their own can be opened from {1|Domes}{2|Worlds} and galaxies too, under **Zones**.', 'Moving something to another zone: `Ctrl+C`, choose the zone, `Ctrl+V`.'],
    next: ['around', 'stars'],
  },
  {
    id: 'lights', group: 'Build a level', title: 'Sky and lights', summary: 'Another sky, another mood, and a different light in one place only.', go: ['Open Lights', 'level:lights'],
    parts: [
      { title: 'The sky', steps: [
        ['In the Galaxy tab press **Edit…** beside **Sky**.', 'It shows every sky of the game. Click one to turn it around.'],
        ['Press **Use this sky**.', 'The small picture shows the galaxy with it. One sky at a time: two of them flicker into each other.'],
        ['For a sky of your own press **Textures…**, or import a model as a sky.', 'Make a copy of it first when the original is used in other galaxies.'],
      ] },
      { title: 'The light', steps: [
        ['Press **Edit…** beside **Lights**.', 'There are four lights: for Mario, for characters, a weak one, and for planets.'],
        ['Change a colour or a direction and watch the picture above.', '**Try it on everything** shows the whole galaxy in that light. Every light has two lamps and a colour for the shade.'],
        ['Many galaxies share a set of lights: press **Make a copy** to change only this one.', 'Without a copy every galaxy with that set changes.'],
      ] },
      { title: 'A cave with its own light', steps: [
        ['Press **Add a light number** and choose or make its set.', 'The zone now knows a second light with that number.'],
        ['Add a light area around the cave and choose the number in its first option.', 'The light blends while Mario walks in; **Blend time** says how slowly.'],
      ] },
    ],
    tips: ['**Try it on everything** shows the light you are changing on the whole galaxy for a moment.', 'Strong light from the side shows the shape of a planet best.'],
    next: ['areas', 'textures'],
  },
  {
    id: 'collision', group: 'Collision', title: 'Paint what the ground does', summary: 'Ice, lava, sand, walls that cannot be climbed, the sound of the steps.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Open the collision', steps: [
        ['Select a planet, a platform or any other object and press **Collision** in the Inspector.', 'The surfaces Mario can touch appear over the model, coloured by what they do.'],
        ['Click a triangle to read what it does.', 'Ground, wall, footsteps and camera are four separate things on each triangle.'],
      ] },
      { title: 'Paint', steps: [
        ['Press **Paint** and choose a surface: ice, lava, sand…', 'The help has the whole list with what each one does, under **Collision types**.'],
        ['Choose a brush.', '**Triangle** paints one, **Round** everything in its radius, **Fill** the joined surface of one type, **Flat area** what lies on one plane, **Material** everything on the same material of the model.'],
        ['Click or drag on the object.', 'Nothing else in the galaxy changes while you paint, and each stroke is one step to undo.'],
        ['When other objects share this collision, the first stroke asks which ones change.', '**Only this one** gives the object a copy of its own.'],
      ] },
      { title: 'A whole material at once', steps: [
        ['Press **Show** and look at the **Materials** list.', 'All the grass, all the stone: the quickest way to turn a green planet into ice.'],
        ['Choose a surface beside a material.', '**Different** means that its triangles do not all do the same.'],
        ['For several at once tick them, or use `Ctrl+click` and `Shift+click`. Then choose what they do under the list: **Ground**, **Walls**, **Footsteps**, **Camera**. With none ticked these are about all of them.', 'All of them change in one step to undo.'],
      ] },
      { title: 'The sound of the steps', steps: [
        ['Press **Footsteps** above the list.', 'Colours, lists and brushes are about the sound now: grass, wood, metal, snow… What the ground does stays as it is.'],
        ['Choose a sound beside a material, for the ticked ones, or paint it with any brush.', 'You hear it when you choose it. **Surface** goes back.'],
      ] },
    ],
    tips: ['`Alt+click` takes the surface under the pointer, to paint the same one elsewhere.', '`[` and `]` change the size of the round brush.', 'Footsteps and Camera can be left as they are, or painted together with the surface.', '**Highlight** colours in yellow everything that hurts, slides or bounces.'],
    problems: [['Mario does not slide on my ice', 'He may stand on a second collision, of another object in the same place.'], ['The change shows up in another galaxy too', 'The collision belongs to the model. Undo, and choose **Only this one** when the editor asks.']],
    next: ['solid', 'model-collision', 'unique'],
  },
  {
    id: 'model-collision', group: 'Collision', title: 'The collision of any model', summary: 'A large window for the collision of one model, like the one for its textures. No galaxy has to be open.', go: ['Open Models', 'models'],
    parts: [
      { title: 'Open it', steps: [
        ['Open **Tools** › **Models**, choose a model and then **Collision**.', 'What can be touched lies over the model, coloured by what it does. At the bottom you read how many triangles of each surface there are.'],
        ['Choose a surface beside a material.', 'For a whole material that is all: the grass is ice now, the stone is not.'],
        ['Tick several materials to change them together, what they do and how steps sound on them.', 'Under the list are **Ground**, **Walls**, **Footsteps**, **Camera** and **Camera number**. The button beside Footsteps plays them. With no material ticked they are about all of them.'],
        ['For everything else press **Open the collision editor…**', 'From a galaxy it is a right click on the object, then **Edit its collision in a window…**'],
      ] },
      { title: 'In the window', steps: [
        ['Turn the model with the left button, or with the right one while you paint. The wheel comes closer.', '`F` looks at what is selected. **Model**, **Both** and **Collision** choose what you see, **Opacity** how strongly.'],
        ['To paint, choose **Triangle**, **Round**, **Fill**, **Flat area** or **Material**, then a surface on the right, and click or drag on the model.', '**Pick**, or `Alt+click`, takes the surface under the pointer.'],
        ['To change the shape, press **Select** and click a triangle. `Shift+click` adds more, `Shift+drag` takes all those in a box.', 'Then `W`, `E` and `R` move, turn and scale them, and `Del` deletes them.'],
        ['**Add a shape** draws a new piece: click its corners on the model.', 'A box, a cylinder or a rectangle is enough for most things.'],
        ['Some things have several collisions, one for each part that moves. Choose the part beside the title.', 'It is shown on its joint, where the game puts it.'],
      ] },
      { title: 'All of it', steps: [
        ['Mario passes through the model? Press **Give it a collision…** and choose **Like the model**, **Like the model, simpler** or **A box**.', 'Or draw its first piece with **Add a shape**.'],
        ['**Make it again, or take it away…** does the same for one that has a collision.', 'Useful after you put a model of your own in its place.'],
        ['Not happy? **Put the original collision back**.', 'It brings back the collision of the game, and leaves your textures and animations as they are.'],
      ] },
    ],
    tips: ['Opened from an object of a galaxy, the first change asks who it is for: **Only this one** or all of them.', 'Enemies and characters are run by code that never looks for a collision. The editor offers a copy that can be touched, which is only scenery.', 'The Mario button in the 3D view puts him beside the model, to see how large a step is.'],
    next: ['solid', 'textures', 'models'],
  },
  {
    id: 'solid', group: 'Collision', title: 'Add, remove and draw collision', summary: 'Decide what can be touched, move triangles, and build invisible walls.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Give or take away', steps: [
        ['Click an object with the right button and choose **Add or remove its collision…**', 'Trees, scenery, giant letters: anything with a model can become solid, or stop being so.'],
        ['Choose **Like the model**, **Like the model, simpler** or **A box**.', 'The simpler one is lighter for the console and often feels better under Mario\'s feet.'],
        ['Choose the surface and the footsteps, then who changes.', 'It can be only this object or every one like it.'],
      ] },
      { title: 'Change its shape', steps: [
        ['Open the collision, press **Show** and click a triangle. `Shift+click` adds others, `Shift+drag` takes all those in a box.', 'With the right button there are **Select the flat area** and **Select the whole material**.'],
        ['Move, rotate or scale them with the arrows, or type the corners under **Vertex coordinates**.', '`Del` deletes them: Mario passes through there.'],
        ['**Flip normal** when Mario falls through a face you can see.', 'A triangle is solid only on the side it looks at.'],
      ] },
      { title: 'Draw a new surface', steps: [
        ['Press **Add** in the collision bar, choose a shape and click its corners.', '`Enter` closes it. It becomes part of that object.'],
        ['For something solid that belongs to no object use **Add** › **Invisible solid** in the galaxy.', 'Click the corners, then set the **Height**. In the editor it looks like pale glass, in the game nobody sees it.'],
      ] },
    ],
    tips: ['An invisible solid is an object: move it, copy it and delete it like any other.', 'Some objects are run by code that never looks for a collision. There the editor puts an invisible solid of the same shape in their place.', 'Fewer triangles are better: a box is enough for most things.'],
    next: ['collision', 'model-collision', 'models'],
  },
];
