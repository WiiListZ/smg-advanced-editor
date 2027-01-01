export const LOOK = [
  {
    id: 'cameras', group: 'Cameras', title: 'Cameras while playing', summary: 'What the camera does in each part of a galaxy, tried without starting the game.', go: ['Open Cameras', 'level:cameras'],
    parts: [
      { title: 'See the ones that are there', steps: [
        ['Open the **Cameras** tab, then **While playing**.', 'Each camera has a small picture of what it shows, and says where it is used. `,` and `.` go from one to the next.'],
        ['Choose one: the 3D view shows what the player sees.', 'The bar under it says how the camera follows Mario and holds its dials.'],
        ['Click the ground in the picture to put Mario there.', 'You see at once where the camera turns too much or goes through a wall. Nothing in the galaxy changes, and **Back** puts him where he was.'],
        ['Press **Walk Mario** and walk with the arrow keys.', 'When he comes where another camera is used, that one takes over, as in the game.'],
      ] },
      { title: 'Change one', steps: [
        ['Drag the picture: the camera goes round Mario.', 'With the right button what it looks at moves, and the wheel goes closer or farther. The editor works out the numbers.'],
        ['Or turn the dials in the bar.', 'Distance, height, angle and **Zoom**, one at a time.'],
        ['Click the drawing in the bar to choose how it follows Mario.', '"Around a planet" for round ones, "Follow, fixed direction" for rooms and 2D parts, "Behind Mario" for open ground.'],
        ['Switch **Look through it** off to see the camera from outside.', 'Fly where it should be and press **Bring it here**, or the key `K`.'],
      ] },
      { title: 'A new one for a place', steps: [
        ['Go where the camera should work and press **New camera**.', 'It starts from what the 3D view shows.'],
        ['Leave **Add an area** on.', 'While Mario is in that box the game uses this camera. Set the size of the box with `R`.'],
        ['Press **Walk Mario** and go in and out.', 'Between two cameras the game blends by itself. Let the boxes overlap a little, with a higher **Order** for the more special one.'],
      ] },
    ],
    tips: ['A start point has a **First camera**: what the player sees at the very beginning.', 'Small field of view and large distance look like a 2D game.'],
    problems: [['The camera is never used in the game', 'No area calls it: press **Add an area around Mario**.'], ['Two areas share one camera', 'They have the same number. Select one, press **New camera ID** in the Inspector, then the button beside it to make its camera.'], ['It turns around wildly', 'On a small planet use the kind made for planets.']],
    next: ['intro', 'areas'],
  },
  {
    id: 'intro', group: 'Cameras', title: 'Intro of a star', summary: 'The flight over the galaxy when a star starts, with keyframes on a timeline.', go: ['Open Cameras', 'level:cameras'],
    parts: [
      { title: 'A first flight', steps: [
        ['Open the **Cameras** tab, **Intro**, and choose the star.', 'Each star can have its own.'],
        ['Press **Fly down to the start point**, or **Start from the 3D view**.', 'The first makes a finished flight you only have to adjust. The second begins with an empty timeline.'],
        ['Press `Space` to play it.', 'You see what the game shows, at the same speed: the picture comes out of white, and black bars close it one second before the end.'],
      ] },
      { title: 'Keyframes', steps: [
        ['Click a moment of the timeline, fly to the view you want and press `K`.', 'That is a keyframe: at this moment the camera is here.'],
        ['Do the same at another moment.', 'The camera flies from one to the next in a smooth curve.'],
        ['Drag a diamond to change its time, click it to change its camera, zoom and roll.', '`,` and `.` go to the one before and after.'],
        ['With **View follows playhead** on, moving the playhead moves the view too.', 'Turn it off to choose a moment and keep looking at something else.'],
      ] },
      { title: 'More than one shot', steps: [
        ['Go to a moment and press **Cut here**.', 'The camera jumps instead of flying: another shot starts from there.'],
        ['Show the star, then the way to it, then Mario.', 'Three shots of two or three seconds are what the original galaxies do.'],
        ['Set **Length of the intro** at the end.', 'Everything gets faster or slower to fit.'],
      ] },
      { title: 'The camera files of a galaxy', steps: [
        ['Open **Cameras** › **CANM files**.', 'The intros come first, then the flights the game plays in this galaxy, such as the arrival of a boss. The list has those of the open galaxy only.'],
        ['Click one.', 'It opens around its object, which plays the animation of that moment. Keyframes work as in an intro. A flight of a scene opens where the scene plays.'],
        ['**Shown around** chooses another copy of the object, or Mario\'s start point.', 'The game always puts the flight around the object of the scene, so the keyframes stay the same.'],
        ['The two buttons beside the name save the flight as a .canm file and put another one in its place.', 'They are there for the intros too. In **Files**, where those of all galaxies are, a file of this kind has the button **Open in the camera editor**.'],
      ] },
    ],
    tips: ['The dark end of the timeline is never seen in the game: the camera should be waiting there. A keyframe added after the last one gets this wait by itself; for other intros press **Wait 1 s at the last view**.', '**Copy another star\'s** brings its intro here, ready to be changed.', 'A slow flight looks better than a long one: let the camera move less, not faster.', '**Look at…** and a click point the camera at something without moving it.'],
    next: ['cameras', 'cutscenes'],
  },
  {
    id: 'textures', group: 'Models and textures', title: 'Paint on a model', summary: 'The texture editor: brushes, colours, and painting straight on the 3D model.', go: ['Open Models', 'models'],
    parts: [
      { title: 'Open it', steps: [
        ['Select an object in the galaxy and press **Textures** in the Inspector.', 'From **Tools** › **Models** the button is **Open the texture editor…**'],
        ['Choose a texture on the left, or click a part of the model.', 'Click a part with **Look** to find the texture it uses.'],
        ['Choose **Picture**, **Both** or **Model** at the top.', 'With both you paint on one and see the other change.'],
      ] },
      { title: 'Paint', steps: [
        ['Choose **Brush**, a colour and a size, and draw.', '`[` and `]` change the size, `Alt+click` takes a colour from the model.'],
        ['On the flat picture, `Shift` and a click draw a straight line from the last point.', 'Good for stripes and edges.'],
        ['**Tint** changes the colour and keeps lights and shadows.', 'The best tool for another colour of the same thing: a blue Goomba is a minute of work.'],
        ['**Fill**, **Lighten**, **Darken**, **Blur** and the rest do what they say. **Bring back** paints the original again.', 'Each stroke can be undone.'],
        ['Under **Colours of the whole picture** move **Colour shift**, **Vividness** and **Light**.', 'They change everything at once and can be set back at any time.'],
      ] },
      { title: 'Who changes', steps: [
        ['At the first stroke the editor asks whether every object like this one changes, or only yours.', 'Only yours: it becomes a copy with its own name and textures. See "Make one object different".'],
        ['Close the editor and look at it in the galaxy.', 'The change is there at once. Save to keep it.'],
      ] },
    ],
    tips: ['Turn **Outlines** on to see which part of the picture is which part of the model.', 'A texture of light and dark only takes its colour from the material: change it in Models, under **Materials**.', 'Two halves of a face often share the same half of the picture: painting one eye paints both.'],
    problems: [['Thin lines look dirty', 'The small kind of texture blurs them. Choose a better one in **Kind of texture**: it takes more memory.'], ['I paint and nothing shows', 'That part may use another texture. Click it with **Look**.']],
    next: ['pictures', 'unique', 'materials'],
  },
  {
    id: 'pictures', group: 'Models and textures', title: 'Use pictures of your own', summary: 'Replace a texture, put a drawing on a model, and choose the right size and kind.', go: ['Open Models', 'models'],
    parts: [
      { title: 'Replace a texture', steps: [
        ['Open the texture editor and choose the texture.', '**Save as PNG** gives you the original to draw over in another program.'],
        ['Drop your picture on the window, or press **Replace…**', 'The window shows the old and the new one side by side, as the game will draw it.'],
        ['Choose **Size** and **Kind of texture**.', 'Up to 256 pixels is right for most things. "Small" is what the game uses nearly everywhere; the others are for soft transparency and fine colours, and take four to eight times the memory.'],
      ] },
      { title: 'Put a picture on a part', steps: [
        ['Choose the tool **Picture** and one of your pictures.', 'A logo, a face, a sign.'],
        ['Press on the model, move it where you want and let go.', 'The size is the one of the brush. Undo and try again until it sits right.'],
      ] },
      { title: 'Repeat it', steps: [
        ['Under **How the game uses it** choose what happens past the edge.', 'Grass and stone repeat; a face does not.'],
        ['For a picture that repeats, make its left edge fit its right edge and the top fit the bottom.', 'Otherwise you see the squares from far away.'],
      ] },
    ],
    tips: ['See-through parts of a PNG stay see-through when the kind of texture and the material allow it.', '**Save all as PNG…** writes every texture of the model into a folder.'],
    next: ['textures', 'materials'],
  },
  {
    id: 'unique', group: 'Models and textures', title: 'Make one object different', summary: 'Why every Goomba turns blue, and how to have only one blue Goomba.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'The reason', text: 'Objects of one kind share one model file. Change it and all of them change, in every galaxy.', steps: [
        ['Select the object and press **Make unique**.', 'The question also comes by itself, the first time you paint an object that has others like it.'],
        ['Read the choices.', 'What they say depends on the object: how the game finds out what it does makes the difference.'],
      ] },
      { title: 'The choices', steps: [
        ['**Only this one**: a copy with its own files.', 'For scenery, planets and many simple objects this is all you need: the copy works like the first.'],
        ['As scenery: it looks the same but does nothing.', 'The game knows an enemy by its name. With another name it is only a model.'],
        ['@2 That still works: the copy does everything the first one does.', 'The editor adds a little code to the mod for it. You have nothing to install and nothing to write.'],
        ['Give the copy a name and press **Make the copy**.', 'It is in the catalogue too, under **Custom**, so you can place more of them.'],
      ] },
    ],
    tips: ['The same question comes for collisions: they belong to the model too.', 'Settings › **Ask which objects a new look is for** turns the question off: then every one changes.'],
    next: ['textures', 'collision'],
  },
  {
    id: 'materials', group: 'Models and textures', title: 'Materials: colours, see-through, both sides', summary: 'What a model has besides its textures.', go: ['Open Models', 'models'],
    parts: [{ steps: [
      ['Open **Tools** › **Models**, choose a model and then **Materials**.', 'A material is one part of the model with one way to be drawn: the cap, the skin, the eyes.'],
      ['Click the model to choose a material, or press **Where is it?** to make it blink.', 'Many have names in Japanese: the blink tells you more than the name.'],
      ['Change its **Colours**.', 'The base colour is multiplied with the texture: white changes nothing, red leaves only the red. The strength is how strongly the colour counts, or how see-through the part is.'],
      ['Set **Seen from both sides** for thin things such as flags and leaves.', 'Off: the back is invisible.'],
      ['Hide a part you do not want.', 'The hat of a character, for instance. It is not drawn in the game either.'],
    ] }],
    tips: ['A line under a colour says when an animation changes it: then change the animation, or nothing seems to happen.'],
    next: ['textures', 'animations'],
  },
  {
    id: 'models', group: 'Models and textures', title: 'Use your own 3D model', summary: 'From Blender or any other program to an object, a planet or a sky of the game.', go: ['Import a model', 'import'],
    parts: [
      { title: 'Prepare it', steps: [
        ['Keep it light: a few thousand triangles for an object, up to twenty thousand for a large planet.', 'The console draws everything sixty times a second.'],
        ['Give each kind of ground its own material: grass, stone, water.', 'The editor asks what each material does, so names you understand save time.'],
        ['Save it as .glb.', 'It holds the textures too. .fbx, .obj, .dae and .stl also work; drop their pictures together with them.'],
      ] },
      { title: 'Bring it in', steps: [
        ['Drop the file on the window, or press **Add** › **My 3D model…**', 'You see it at once beside Mario.'],
        ['Choose a **Name** and **What it is**.', 'A planet stays visible from far away, a sky follows the camera, scenery is only there to be seen.'],
        ['Check the size: turn **Mario beside it** on.', 'He is about 160 units tall. In **Size and direction** you can also turn a model that lies on its side.'],
        ['Under **Its position is** choose the middle for planets.', 'The gravity goes on that point. For things that stand on the ground choose the one under the middle.'],
      ] },
      { title: 'Its animations', steps: [
        ['Leave the bones and the animations in the file.', 'Two kinds work: a skeleton that bends the model, and whole parts that move, such as a wheel or a door. Shape keys do not: the game only moves bones.'],
        ['Under **Animations** choose the one that **Plays by itself**.', 'It begins with the galaxy. The buttons beside the names play them, and the arrows in a circle say whether one starts again at its end.'],
        ['Take out those you do not need.', 'The others stay in the object under their names, for cutscenes{2| and scripts}.'],
        ['Does it carry Mario? Leave **Goes with the animation** on.', 'The collision then follows the part that moves everything, so a lift takes him along. Otherwise it stays where the animation begins.'],
      ] },
      { title: 'What each material does', steps: [
        ['Leave **Mario can touch it** on and press **Next: materials**.', 'Each material has a card with its picture.'],
        ['Choose ground, walls, footsteps and camera for each one.', 'The editor has filled in what the names say: check it. The button beside the footsteps plays them.'],
        ['Turn off what Mario should pass through, such as leaves.', 'Click a part of the model to find its card.'],
        ['Tick several materials to change them together.', '**Surface** and **Footsteps** under the picture colour the model by what it does or by how steps sound on it.'],
        ['To paint single triangles, tick **Then open the collision editor**.', 'It opens as soon as the object is made.'],
        ['Press **Make the object** and click where it goes.', 'From now on it is in the catalogue under **Custom**, and in the category you chose.'],
      ] },
    ],
    tips: ['Textures up to 512 pixels are more than enough; 256 is what the game uses.', 'An animation moves the model on the spot. To move the object through the level give it a path{2|, or write a script with its model: see "Your first script"}.', 'To put it in the place of a model of the game, open that one in Models and use **Replace**.'],
    problems: [['The model is there but does not move', '**Bones and animations** is off, or nothing is chosen under **Plays by itself**. In Blender an animation has to be an action that is kept in the file: look at the export settings.'], ['The faces are inside out', 'Turn the normals around in your program, or make the material seen from both sides.'], ['It is white in the game', 'The file did not find its pictures. Save as .glb.'], ['The game becomes slow or stops', 'Too many triangles or too large textures: import a lighter version.'], ['@2 The editor says that the galaxy needs more memory', 'The game keeps a fixed part of the memory for the models of a galaxy. **Give the memory** makes that part larger. When there is no more to give, the message names the heaviest models: take one out, or import yours again with smaller textures.']],
    next: ['planet', 'solid', 'replace'],
  },
  {
    id: 'replace', group: 'Models and textures', title: 'Change a model in Blender', summary: 'Take a model out of the game, change it or make another one, and put it in its place.', go: ['Open Models', 'models'],
    parts: [{ title: 'Change it', steps: [
      ['In **Tools** › **Models** choose the model, then **Save as…** › the 3D file for Blender.', 'It comes with textures, bones and, if you want, animations.'],
      ['Open the .glb in Blender and change it.', 'Keep the names of the materials and of the bones. With the same bones all the animations of the game still fit.'],
      ['Save it as .glb and press **Replace** › **With my 3D model (.glb, .obj, .fbx)…**', 'It takes the place of the old model everywhere in the game.'],
      ['Choose whether it gets a **New collision too**.', 'Off: Mario still walks on the old shape. Fine for a small change of the look.'],
      ['Not happy? **Replace** › **Back to the original**.', 'It brings back model, textures, animations and collision.'],
    ] }, { title: 'Something else in its place', steps: [
      ['Press **Replace** › **With my 3D model (.glb, .obj, .fbx)…** and choose a model with other bones.', 'A fox in place of a bee, for example. The code of the bee stays: it flies, talks and is hit like before.'],
      ['Under **Animations** there is a row for each animation the game starts. Choose what your model does in it.', 'Names that fit, such as Walk or Wait, are already filled in. Without a choice it stands still for that long.'],
      ['Use **All of them** to choose one for every row, then change the single ones that matter.', 'Wait is what one sees most of the time.'],
      ['Make it about as big as the old one with **Times**.', 'Where it is touched and where its words appear stays as it was.'],
    ] }],
    tips: ['Characters and planets have simpler versions for when they are far away. They become your model too.', 'What the game looks for in the old model, such as the hand that holds something, stays at its old place. Give a bone of your own the same name, and it goes with that bone.'],
    problems: [['It is too high or in the ground', 'Choose another point under **Its position is**.'], ['It stands still', 'All rows say **Stands still**: choose an animation of your file.']],
    next: ['models', 'animations'],
  },
  {
    id: 'animations', group: 'Models and textures', title: 'Animations', summary: 'Play, change and make the movements of a model.', go: ['Open Models', 'models'],
    parts: [
      { title: 'Change one', steps: [
        ['Open a model in **Tools** › **Models**, then **Animations**. A click plays one.', 'Movement, colours, moving textures and changing pictures are separate files that play together.'],
        ['Press **Pause** and go to a moment on the line under the picture.', 'The speed of the preview can be lowered to look closely.'],
        ['Under **Joints** choose a bone and move or turn it.', 'That makes a key at that moment. Between two keys the movement is worked out by itself.'],
        ['Drag a key to another moment, or delete it.', 'Keys close together make a fast movement.'],
        ['Set **Length (seconds)** to make all of it faster or slower.', 'And **At the end** to let it repeat or stop.'],
      ] },
      { title: 'A new one', steps: [
        ['Press **New movement** and give it a name.', 'An animation with the same name as the model plays by itself on most objects. Other names play only when the game, a cutscene{2| or a script} asks for them.'],
        ['Make a first key at 0, another in the middle, and the first pose again at the end.', 'The end fits the beginning and it can repeat without a jump.'],
      ] },
      { title: 'From Blender', steps: [
        ['Press **Save as…** › the 3D file with animations, and open it in Blender.', 'Every movement of the model is there as an action, with its bones.'],
        ['Change an action, or make a new one, and save the file as .glb.', 'Do not rename the bones: they are found by their names.'],
        ['Press **Add a file…** and choose the file.', 'Choose one animation or all of them. One with the name of an animation that is already there takes its place, the others are added.'],
        ['To put one in the place of another, open that one in the list and press **Replace…**', 'Then the names do not matter.'],
      ] },
    ],
    tips: ['Animations of characters are often in an archive of their own: the list says which one and opens it.', 'In a galaxy, `Space` stops and starts all of them.'],
    next: ['script-look', 'cutscenes'],
  },
  {
    id: 'missing', group: 'Models and textures', title: 'When models are missing', summary: 'A mod without the object files still shows up complete.', go: ['Open the galaxy', 'level:outline'],
    parts: [{ steps: [
      ['Open the mod. When objects of a galaxy have no model, the editor says how many.', 'Mods hold only what they change, so most models are not in their folder.'],
      ['Press **Choose the folder…** and choose an ObjectData folder that has all of them.', 'The one of the game folder you already use is taken by itself when it is set.'],
      ['The models appear, and the folder is remembered.', 'It is only read. Nothing of it goes into the mod.'],
    ] }],
    tips: ['It can be changed in Settings, under **Folder for missing models**. **Ask when models are missing** turns the question off.'],
    next: ['othermods'],
  },
  {
    id: 'screens', group: 'Screens and HUD', title: 'Change the HUD and the menus', summary: 'The counters, menus, balloons and title cards of the game: move their parts, change pictures and colours, and how they appear.', go: ['Open Screens and HUD', 'screens'],
    parts: [
      { title: 'Move a part', steps: [
        ['Open **Tools** › **Screens and HUD** and choose a screen on the left.', 'They are called by what they are, with the name of the file below. With a mod open the list has its screens too; **Changed by this mod** shows only those.'],
        ['Click something on the picture and drag it.', 'A second click on the same spot goes to what is behind. The squares change its size, the round handle turns it, the arrow keys move it by one point and by ten with `Shift`.'],
        ['Write exact values on the right.', '**Across** and **Up** count from the part that holds it: moving a group moves everything in it.'],
        ['The eye in the list hides a part only here, while you work. **Shown** on the right is for the game.', 'Some parts stand once for each language. You see those of the language that is chosen; the others are marked with theirs.'],
      ] },
      { title: 'Languages', steps: [
        ['Choose the language above the list of screens.', 'The texts are then those the game writes, and the parts and screens that a language has of its own are shown.'],
        ['Select a text and press **Change…** beside **The game writes**.', 'It opens the message in **Dialogue**, where every language can be written.'],
        ['Press **Every language…** at the top right to take your changes into the other languages.', 'A list shows what was changed for one language only: places, sizes, colours, pictures, new parts, movements. Words are not ticked, because they usually differ. What is the same file for all languages is in all of them already.'],
      ] },
      { title: 'Pictures and colours', steps: [
        ['Select a part with a picture and choose another one from the list.', 'The list has the pictures of the same file.'],
        ['**Edit** paints on the picture, **Replace…** takes one from your PC.', 'Every part that shows this picture changes with it.'],
        ['**Add** › **Your picture…** puts a new one on the screen. You can also drop it on the window.', 'The arrows below the list put a part in front of another or behind it. `Ctrl+D` makes one more.'],
        ['Under **Colours** change **Light colour** and **Dark colour**.', 'A grey picture takes its colours from here: its light places the first, its dark places the second.'],
      ] },
      { title: 'How it moves', steps: [
        ['Choose an animation below, such as Appear or Wait, and press `Space`.', 'The game plays them by name: Appear when the screen comes, Wait while it stays, End when it goes.'],
        ['Click a part to see its keys, drag a key to change when it happens.', 'Without a part chosen there is one row for each part that moves.'],
        ['Go to a frame and move the part, or change a value: that makes a key.', 'The diamond beside each value puts a key there or takes it away. A new movement starts from what the part was.'],
        ['Choose how it goes through a key: **Slows down here**, **Goes through** or **Straight to the next**.', '**Length…** makes the whole animation longer or shorter.'],
      ] },
    ],
    tips: ['Most texts are written by the game from its messages: change those in **Dialogue**. Here you change their font, size, place and colour.', 'Choose **The screen itself** again before changing where things always are: with an animation chosen, changes go into it.', 'A single .brlyt or .brlan opens here too: double-click it in **Files**, or drop its folder on the window.'],
    problems: [['I moved a part and in the game it is where it was', 'An animation puts it back while it plays. Look for the part in Wait and Appear, and change it there too.'], ['The game stops when the screen appears', 'A part that the program looks for was deleted or renamed. Put it back and turn off **Shown** instead.']],
    next: ['dialogue', 'pictures', 'files'],
  },
];
