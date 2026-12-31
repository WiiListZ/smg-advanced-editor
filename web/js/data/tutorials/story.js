export const STORY = [
  {
    id: 'dialogue', group: 'Story and sound', title: 'What characters say', summary: 'Change a text right where the character stands, with colours, icons and pauses.', go: ['Open Dialogue', 'text'],
    parts: [
      { title: 'Change a text', steps: [
        ['In a galaxy, click a character or a sign and press **Messages** in the Inspector.', 'The text opens in Dialogue, with a preview balloon drawn with the letters of the game so you see at once what does not fit.'],
        ['Write in it.', 'Three lines fit in a normal balloon. The line under it warns you when there are too many.'],
        ['Use the buttons above: **Colour**, **Picture**, **New page**, **Pause**, big and small letters.', 'Select words first to colour only those. A picture is a button, a star, a coin or a face.'],
        ['In the conversation below, press **Start a conversation** or click a card dot to add another balloon after it.', 'The player goes on with A.'],
      ] },
      { title: 'A character that says nothing yet', steps: [
        ['Place a character, for instance a Toad, and select it.', ''],
        ['Press **Messages** and write its first line.', 'The text is added to the zone in every language, with the right name for this character, and opens in Dialogue. Characters that stop the game when they have nothing to say begin with "Hello!" by themselves.'],
        ['Or set its **Message** number in the Inspector to give it a text that is already there.', 'Two characters can say the same.'],
      ] },
      { title: 'Languages', steps: [
        ['Choose the language at the top of the list in **Dialogue**.', 'The languages on the disc of your game are there, and those you add.'],
        ['**Same in every language** copies the text to all of them.', 'Better than leaving the old words in the others.'],
      ] },
    ],
    tips: ['**Shown in** changes the kind of balloon: a talk, a sign, a short call from far away.', 'With **Voice** a sound plays when the balloon opens.'],
    next: ['conversation', 'language', 'cutscenes'],
  },
  {
    id: 'conversation', group: 'Story and sound', title: 'A talk with a question', summary: 'Messages, questions, conditions and actions joined by lines.', go: ['Open Dialogue', 'text'],
    parts: [
      { title: 'Read the cards', steps: [
        ['Select a character and press **Messages**.', 'Below the text, the talk is a row of cards joined by lines, read from left to right.'],
        ['Messages are what is said. Questions have two answers. Conditions choose a way by themselves. Actions make something happen.', 'For example: has the player 30 stars? Then this, otherwise that.'],
      ] },
      { title: 'Add a question', steps: [
        ['Click the dot of the last card and choose **A question**.', 'Write what is asked, then choose the pair of answers.'],
        ['Drag each of its two dots to what comes next, or click them to add new cards.', 'One can go back to an earlier card: the character asks again.'],
        ['End a way with **End here**, or leave it open.', 'The talk is over there.'],
      ] },
      { title: 'Make something happen', steps: [
        ['Click a dot and choose **An action**.', 'Turn a switch on, give a star, start a cutscene, play an animation: the list says what each one needs.'],
        ['For a switch, give the character a number under **Switch A**.', 'The door that waits for the same number opens after the talk.'],
        ['Add **Two ways, by condition** before it when he should not do it twice.', 'The switch itself can be the condition.'],
      ] },
    ],
    tips: ['The answers "Yes" and "No" are shared by the whole game: changing the words of a pair changes them everywhere it is used.', 'Drag empty space to move the picture, the wheel makes it larger.'],
    next: ['switches', 'cutscenes'],
  },
  {
    id: 'language', group: 'Story and sound', game: 'smg2', title: 'Add a language', summary: 'Italian, German or Dutch in a game whose disc does not have them, translated here or in a spreadsheet.', go: ['Open Dialogue', 'text'],
    parts: [
      { title: 'Put it in', text: 'The game knows more languages than the disc of each region has. It shows them as soon as their texts are there.', steps: [
        ['Open **Tools** › **Dialogue**, and choose **Add a language…** in the list of languages at the top.', 'It is there only while there is a language to add.'],
        ['Choose the language, and where its **Words** come from.', 'Those of a language you have, to be translated. Or **From another copy of the game, or a mod** that already speaks it: what you changed yourself in the texts stays.'],
        ['Press **Add** and wait a moment.', 'Its folder is made, with the texts, the letters and the pictures of the menus.'],
      ] },
      { title: 'Translate it', steps: [
        ['Turn on **Only what is still in** English above the list.', 'What you translate leaves the list. The original words stay under the field you write in.'],
        ['For many texts, open the menu with the three dots and press **Save all the texts as a table…**.', 'It opens in Excel, LibreOffice and Google Sheets. Change only the column of your language.'],
        ['Put it back with **Read the texts from a table…**.', 'Only what is different changes, in one step that can be undone. An empty cell leaves the text as it is.'],
      ] },
      { title: 'Play it', steps: [
        ['Save and press `F5`.', 'The game speaks the language chosen in the editor, whatever Dolphin is set to.'],
        ['To share it, make a mod and export it, as in the tutorial "Export for a console and share".', 'American consoles have no Italian in their settings, so the mod gets an option **Language** in the menu of Riivolution.'],
      ] },
    ],
    tips: ['Words in [brackets] are colours, pictures and pauses: leave them as they are.', 'Letters that the big titles do not have, such as accented ones, are drawn when you save.', '**Remove** in the same menu deletes the whole language again.'],
    problems: [['Some words stay in English', 'The HOME menu follows the console. A few words are pictures: look for them in **Textures**.'], ['There is no language to add', 'The European disc has all of them, and Super Mario Galaxy only knows those on its disc.']],
    next: ['dialogue', 'export'],
  },
  {
    id: 'cutscenes', group: 'Story and sound', title: 'Cutscenes', summary: 'Tell a scene step by step, direct it in the picture, or change one of the game.', go: ['Open Cutscenes', 'cutscenes'],
    parts: [
      { title: 'Your first scene', steps: [
        ['Open the galaxy where it plays, then **Tools** › **Cutscenes**, and press **New cutscene**.', 'It opens over the 3D view. Whoever you had selected there is offered first.'],
        ['Choose what happens first, such as **Somebody talks**, then click who.', 'Point at somebody to see them in the picture. **The camera shows something** can also start from what the 3D view shows, and **The same as another scene** copies one of the game.'],
        ['Write what they say in the second card.', 'The scene is made already: Mario stands before the character, the first shot shows both, and it plays when Mario comes near. One undo takes the whole scene away.'],
        ['Press `Space` to see it.', 'Click its name at the top to give it another one.'],
      ] },
      { title: 'Tell the story', steps: [
        ['Each card is a step of the scene: its picture, who does what, and the words.', 'Click the picture to go there, also while the scene plays. Click a line to see everything about it on the right.'],
        ['Under **What happens next?** choose what comes after the last step.', 'Somebody talks or does something, the camera shows something, the picture closes to black, or nothing for a moment. When it needs a new shot, the shot is made too.'],
        ['The **+** between two cards puts a step there.', 'To change the order, drag a card by its top.'],
        ['**At the same time…** adds something to a step.', 'A sound while somebody talks, a second character that waves.'],
        ['The camera on the picture says what a step shows. Click it for another shot.', 'Steps marked **Same camera** go on with the shot before them.'],
        ['**−** and **+** make a step shorter or longer.', 'A step where somebody talks also waits until the player has read everything.'],
      ] },
      { title: 'Direct it in the picture', steps: [
        ['Click somebody in the picture, then drag them where they should stand.', 'The small arrow beside the name turns them. They are there from the moment under the playhead.'],
        ['Drag anywhere else to turn the camera around; drag with the right button to slide it; use the wheel to go closer.', 'This changes the shot you are looking at. **Zoom** under the picture sets how wide it sees.'],
        ['Move the playhead and press **New shot** to cut to another view.', 'Choose whom it shows, how much of them and from which side: the picture shows it while you point at a button. The camera goes a little round when something stands in the way.'],
        ['A new shot cuts. To let the camera travel there, set **Comes in** to **Glides there** and say how long it takes.', 'The last shot also says how the picture goes back to the game, under **After the scene**.'],
      ] },
      { title: 'Let the camera move', steps: [
        ['Under the picture choose how the camera of this shot behaves.', '**Stands still** stays as it is. "Turns after" stays in its place and looks at somebody wherever they go. "Follows" goes along with them. What you see at this moment stays the same.'],
        ['Choose **Moves**, then drag the picture.', 'The shot gets a line with a keyframe at both ends, and the playhead waits at the last one: drag to where the camera should arrive.'],
        ['Click the line in the middle and drag the picture again.', 'That makes another keyframe. The key `K` makes one that changes nothing yet.'],
        ['Drag a diamond to another time; click it and press `Delete` to take it away.', 'The list beside the line says how the camera passes it: smooth, straight, or with a stop.'],
        ['Or take one of the **Ready moves**.', 'Closer, away, round to the left or right, up, or past. Its keyframes can be changed like your own.'],
        ['Flights of the game work in the same way, also while the galaxy of the scene is not open.', 'They are camera files (CANM) kept with a boss or a character, and their name is on the right. Go to a moment and drag the picture, or drag a diamond on the line **Shots**.'],
        ['On the right, under **Camera keyframes**, type the numbers of a keyframe.', 'Its time, where the camera is, what it looks at, roll and zoom. The buttons beside the name save the file on your PC, put another one in its place, or open the flight in the 3D view, where its path is seen too.'],
      ] },
      { title: 'Say what happens', steps: [
        ['Press **Add**, or the key `A`.', 'Somebody talks, plays an animation, changes place, appears or disappears; music, a sound, a fade; more time. It happens at the playhead.'],
        ['Point at an animation in the list on the right.', 'The character tries it in the picture. Click it to keep it.'],
        ['Write the words on the right, under **What it says**.', 'The balloon in the picture shows them as the game does. The scene waits there until the player has read everything.'],
        ['Press **Bring somebody in…** for others of the galaxy, or for a new character.', 'In the scene they get a line of their own.'],
      ] },
      { title: 'The time line', steps: [
        ['Press **Time line** beside **Story**.', 'It is the same scene, measured in seconds. Go from one to the other whenever you like.'],
        ['Each line is somebody or something: the shots, Mario, every character, sound, fades.', 'Double-click a line to add there.'],
        ['Drag a clip to move it, and its right edge to make it longer.', '**Starts at** and **Lasts** on the right take seconds.'],
        ['The steps are at the top. Drag the edge of one to make it longer.', 'All that comes later moves along. **Split step** cuts one in two at the playhead.'],
        ['Look at **Still to do**.', 'It says what is missing, such as a character without words or a scene nothing starts, with a button that does it.'],
      ] },
      { title: 'When it plays', steps: [
        ['Click an empty place of the picture: on the right the whole scene is shown, with **When it plays**.', 'Mario walks somewhere, a switch turns on, or a talk{2| or a script}.'],
        ['For a switch, set the same number on what turns it on.', 'A button, an enemy that is beaten, a chest. "Turned on by" shows what does.'],
        ['To start it from a talk, add **An action** in the conversation.', '{2|From a script use the line of **Copy the line for a script**.}{1|Choose the action that starts a cutscene.}'],
      ] },
      { title: 'Rename, copy, delete', steps: [
        ['Click the name of the scene to write another one.', 'What starts it, its cameras and its places follow.'],
        ['**Make a copy in this galaxy** and **Delete the cutscene** are in the "…" menu at the top right.', 'Deleting also takes away the area that started only this scene. Undo brings everything back.'],
      ] },
      { title: 'A scene of the game', steps: [
        ['Choose it in the list. **All** shows those of the other galaxies too.', 'Talks, arrivals, bosses that enter: whatever the game shows by itself is here. Its galaxy has to be open to change it.'],
        ['Press `Space` to play it.', 'With its actors, cameras, words and sounds. When the open star does not play this scene, the editor shows a star that does, and goes back to yours when you leave.'],
        ['Change it as one of your own.', 'What the game named itself, such as steps and roles, is under **More** and **Steps and tables**.'],
      ] },
    ],
    tips: ['Much of what actors do is only in the code of the game. For those moments the picture shows the likeliest animation of the model, and the details of the clip say so. Play the scene in the game before you call it finished.', 'A picture marked "No shot here yet" is not a camera of the scene: there the game goes on with its own, which follows Mario. **Make a shot** takes over.', 'Two characters of the same kind need two numbers in the field **Cutscene role** of the object, so that the right one waves. The number of a clip is under **More**.', '`Ctrl` and the wheel zoom the time line.', 'After a fade that closes the picture add one that opens it, or the player goes on in the dark. **Still to do** reminds you.'],
    problems: [['An actor does not move', 'Its object has another role number, or it is in a layer that this star does not show. When only the code of the game moves it, the details of its clip say so.'], ['The scene never starts', 'Look under **When it plays**: nothing turns its switch on, or nobody walks into its area.'], ['Somebody has no line', 'The game has no name for that object, so its tables cannot call it. Choose another one.']],
    next: ['intro', 'conversation', 'script-player', 'movies'],
  },
  {
    id: 'movies', group: 'Story and sound', game: 'smg1', title: 'Movies', summary: 'Cut the movies of the story, put your own videos into them, or make a new one that starts in a galaxy.', go: ['Open Movies', 'movies'],
    parts: [
      { title: 'A movie of your own', steps: [
        ['Open **Tools** › **Movies…** and press **New** beside **Yours**.', 'Its name is only for you: the game never shows it.'],
        ['Drop videos, pictures and sounds on the window.', 'Or press **Add** › **Videos or pictures…**. A new clip goes after the one you chose, or after the one under the red line. A picture stays for four seconds; drag its end to change that.'],
        ['Press `Space` to play it.', 'The preview has the shape the game gives it.'],
        ['Press **Make the movie**, then save.', 'Only then is there a file for the game. Pictures that need no change are copied, so this is quick for pieces of other movies and takes longer for videos.'],
        ['Press **Put it in a galaxy…** and click the place Mario walks into.', 'An area that turns on a switch and a **Movie Starter** that waits for it are put there. The galaxy stops while the movie plays, and goes on with its music afterwards.'],
      ] },
      { title: 'Cut and arrange', steps: [
        ['Move the red line, then press `S` or **Cut**.', 'The arrow keys go one picture at a time; with `Shift`, a second.'],
        ['To take a piece out, cut before and after it, choose it and press `Delete`.', 'What comes later moves up. Words, sounds, subtitles and the shakes of the controller stay with their picture.'],
        ['Drag a clip to another place, or its ends to make it shorter.', 'Nothing is lost: drag the end back and what was cut returns.'],
        ['Choose a clip to change its volume, or to fade it from and to black.', 'A picture that is not as wide as the movie has **Shape**: black bars, filled or stretched.'],
        ['To mix movies choose **Add** › **A movie that is here**.', 'The ending may begin with the festival.'],
      ] },
      { title: 'Words and sound', steps: [
        ['**Add** › **Words in the picture** writes over the movie.', 'With size, place, colour and time. They are part of the picture, so they are the same in every language.'],
        ['**Add** › **Subtitle of the game** uses a text of the game, in the language of the player.', 'Only for the movies of the story, up to five in each. **Change its text in every language** opens it in Dialogue.'],
        ['**Add** › **Music, a voice or a sound…** puts a sound under it, and **Music of the game** any track.', 'Lower the volume of the clips to hear it better, or to 0 to hear nothing else.'],
      ] },
      { title: 'The movies of the story', steps: [
        ['Choose one under **Of the game** and change it in the same way.', 'It keeps its place in the story: what comes after it stays the same.'],
        ['Some have a version with Luigi.', 'Subtitles and shakes are the same for both: keep both equally long.'],
        ['**Save as…** gives a video for any player, or one picture.', ''],
        ['**Put the original back** is in the menu of a movie you changed.', 'It appears when you point at its name.'],
      ] },
    ],
    tips: ['Movies are drawn over the whole width of the screen. **Black bars above and below** is how those of the story look; **The whole screen** suits videos in 16:9.', 'In the Inspector of the **Movie Starter** you choose the movie by its name, and whether pressing A ends it.', 'A movie can also start after a talk, an enemy or a button: give the **Movie Starter** the switch they turn on.', 'A minute takes about 150 MB. The 30 pictures a second you can choose for a new movie make it half as big.'],
    problems: [['The movie never starts', 'Nothing turns on the switch of its Movie Starter, or the movie was not made again after the last change. The Check tab finds both a missing switch and a missing file.'], ['A video cannot be added', 'This computer has nothing to play it with. MP4 with H.264, or WebM, always works.'], ['A picture has too much detail', 'The game has room for so much in each picture and no more. The editor lowers the quality of that moment by itself; when even that is not enough, use a calmer picture.'], ['It starts again and again', 'It plays once each time its switch goes on. Let the area turn the switch on for good.']],
    next: ['cutscenes', 'switches', 'music'],
  },
  {
    id: 'names', group: 'Story and sound', title: 'Name, picture and music of a galaxy', summary: 'What the player sees when choosing your level, and what he hears in it.', go: ['Open the galaxy', 'level:outline'],
    parts: [{ steps: [
      ['Open a galaxy and press **Galaxy settings** in the bar at the top.', 'Or the picture in the corner of the galaxy in **{1|Domes}{2|Worlds} and galaxies**.'],
      ['Under **Preview picture** choose another one.', 'A picture from your PC, or one of the 3D view. Drag it to choose the part shown. **Edit…** opens it to paint on it.'],
      ['Under **Names** press **Rename…** for the galaxy and for each star.', 'One name for each language; **Same text in all of them** saves time.'],
      ['Under **Music** choose the track of the galaxy.', 'Any track of the game, the one of another galaxy, or **Your own track, only here…**, which leaves those of the game alone.'],
      ['**Music of each star** gives a star its own.', 'For a race, or a comet.'],
      ['**Extra tracks** are the songs started inside the level by music areas, restart areas and pipes.', 'They name a track by its number, the one written beside it here.{2| Number 0 is the music of the galaxy.}'],
    ] }],
    next: ['galaxy-picture', 'music', 'stars'],
  },
  {
    id: 'galaxy-picture', group: 'Story and sound', title: 'The picture of a galaxy', summary: 'Take a photo of the level, paint on it, or use an image of yours.', go: ['Open {1|Domes}{2|Worlds} and galaxies', 'galaxies'],
    parts: [
      { title: 'Take a photo', steps: [
        ['Open the galaxy, press **Galaxy settings** and, under the picture, **Edit…**.', 'All the galaxies are in the list on the left: you can go from one to the next.'],
        ['Press **Photo…**.', 'The galaxy opens in 3D in the shape of the picture. Turn the camera as in the level, choose the **Star** and the **Lens**.'],
        ['Press **Take the picture**.', '**What the 3D view shows** does the same with the galaxy you have open, just as you left the camera.'],
      ] },
      { title: 'Change it', steps: [
        ['Paint with the tools at the top.', 'They are those of the texture editor. The picture is only 256 by 72 pixels, so big shapes work best.'],
        ['**File…** takes an image from your PC.', 'It can also be dropped on the window. You choose the part that is shown.'],
        ['Under **Colours of the whole picture** move **Colour shift**, **Vividness** and **Light**.', 'The game shows the pictures small: a little more light helps.'],
        ['If fine lines come out dirty, set **Kind** to **Exact**.', 'It keeps every pixel and takes four times the memory.'],
      ] },
    ],
    tips: ['**Put the original picture back** returns to the one of the game.', '**Save as PNG…** gives you the picture to change in another program.'],
    next: ['names', 'textures'],
  },
  {
    id: 'music', group: 'Story and sound', title: 'Your own music', summary: 'Put a song in, choose what repeats, and check the join.', go: ['Open Audio', 'audio'],
    parts: [
      { title: 'Replace a track', steps: [
        ['Open **Tools** › **Audio** and find the track.', 'By its name or by the galaxy where it plays. Press Play to listen. **Where it plays** lists each galaxy, star or extra track that uses it, and changes the music of that one place.'],
        ['Press **Replace…** and choose a song: MP3, OGG, WAV or another common kind.', 'The window says which galaxies play this track: all of them will play yours.'],
        ['For one galaxy only, choose for it a track nobody else needs, then replace that one.', 'In **Galaxy settings** the track of a galaxy can be any of the game.'],
      ] },
      { title: 'Listen from where you want', steps: [
        ['Hold the left button on the wave and move the white line.', '**Play** begins there. If it is playing, it goes on from where you let go.'],
        ['Or type the time in the box beside **Stop**, such as `1:05.5`.', '**Stop** goes back to that point; pressed again, to the beginning. `Left` and `Right` move the line by one second.'],
      ] },
      { title: 'The repeat', steps: [
        ['Play the track and press **Repeat from here** where the repeat begins, **Repeat to here** where it ends.', 'Or the keys `I` and `O`, also while it plays. What stands before the blue part is an opening and is heard once.'],
        ['Drag the edges of the blue part to correct it.', 'It is the same part, in the drawing of the sound. Each edge has a small handle at the bottom, for when the white line stands on it.'],
        ['Press **Hear the join**.', 'It plays the last three seconds and goes back. Move the edges until you hear nothing strange.'],
        ['For exact places type the seconds.', 'Whole bars make the best joins.'],
      ] },
      { title: 'Take it out', steps: [
        ['Press **Save as…** and choose a format.', 'WAV, FLAC and AIFF lose nothing; MP3, M4A and OGG are smaller. BRSTM is for other Wii games, AST is the file of this one.'],
        ['To work on it elsewhere and put it back, take WAV or FLAC.', 'They keep what repeats, and the editor finds it again when you bring the file in. OGG, BRSTM and AST do too.'],
      ] },
      { title: 'Let the stars follow it', text: 'The notes of Launch Stars, coins and flip panels go with the chords of the music. The game reads them from two small files beside the audio, and the editor writes those of your song.', steps: [
        ['Leave **Find them** on when you put the song in.', 'The editor listens to it. Afterwards the page of the track says what it found: how many beats a minute, the key, how many chords.'],
        ['Press **Edit…** under **Beat and chords**, then **Listen**.', 'With **Beats** and **Chords** on you hear a tick at each beat and the chords held over the music. What was found is a guess: the tempo is right for most songs, some chords are not.'],
        ['Ticks twice as fast, or half as fast? Press **÷2** or **×2**.', 'Ticks beside the music? Drag the strip with the numbers until they fall on it.'],
        ['Click a chord to change it, drag its left edge to have it come earlier or later.', '**Split here**, or `S`, makes two of one where the white line is. **Delete** takes one away.'],
        ['Choose the {2|galaxy}{1|track} in **Musical effects** and press **Listen**.', 'That is how a Launch Star will sound over your song.'],
      ] },
      { title: '@2 Add a track', text: 'The game can have more tracks than those on its disc.', steps: [
        ['Press **New track** and choose a song.', 'It comes after the tracks of the game, with a file of its own.'],
        ['Choose it in **Galaxy settings**, for the galaxy or for one star.', '**Your own track, only here…** in the same menu does both at once.'],
      ] },
      { title: 'Layers', steps: [
        ['Some tracks have more than one recording, {2|such as the drums with Yoshi}{1|which the game turns up and down}.', 'Choose whether your song plays on all of them, or only on the first with silence on the others.'],
      ] },
    ],
    tips: ['@2 The game holds 100 tracks and comes with 76; with Galaxy Level Engine 256.', 'Songs of an unusual rate are converted by the editor.', '**Volume in the game** is separate from the volume of the file.', '**Original** brings back the song of the game.'],
    next: ['sounds', 'names'],
  },
  {
    id: 'sounds', group: 'Story and sound', title: 'Sound effects', summary: 'Find a sound, listen to it, replace it, and use it somewhere else.', go: ['Open Audio', 'audio'],
    parts: [{ steps: [
      ['Open **Tools** › **Audio** and choose **Sounds**.', 'Thousands of short recordings, by kind.'],
      ['Write what you look for: "jump", "coin", "door".', 'Click one: each of its recordings has a **Play** button. **Also heard in** lists the other effects with the same recording.'],
      ['Press **Replace…** to use one of yours.', 'About the same length is safest: these are kept in the memory of the console.'],
      ['Open a recording to set what repeats: **Repeats**, then **Repeat from here** and **Repeat to here**.', 'A sound that repeats goes on until the game stops it: an engine, a flame, a held note. Without it the recording is heard once.'],
      ['Set how loud the game plays it with **Volume**.', 'It counts wherever the sound is used.'],
      ['The button with the arrow beside **Replace…** saves the recording.', 'As WAV, FLAC, AIFF, MP3, M4A, OGG or BRSTM.'],
      ['Press **Use it** to copy the name of the sound.', 'Paste it in a text (**Play a sound**), in a cutscene{2|, in a sound object or in a script}{1| or in a sound object}.'],
      ['**Original sound** brings the old one back.', ''],
    ] }, { title: 'The speaker of the Wii Remote', steps: [
      ['Choose **Wii Remote** in **Audio**.', 'These are the sounds of the small speaker in the hand of the player.'],
      ['Press **Play** to hear one, replace it, or change its volume.', 'The speaker plays 6000 samples a second: low notes and long sounds are lost. The editor converts your file, and you hear it as the speaker plays it.'],
    ] }],
    next: ['object-sounds', 'arpeggios', 'music'],
  },
  {
    id: 'arpeggios', group: 'Story and sound', title: 'Musical effects', summary: 'Change the notes that stars, flip panels and coins play over the music, for the whole game{2| or for one galaxy}.', go: ['Open Audio', 'audio'],
    parts: [
      { title: 'Hear it', steps: [
        ['Open **Tools** › **Audio** and choose **Musical effects**.', 'Or click a Launch Star in the 3D view and press **Musical effect** in the Inspector.'],
        ['Look at the grid: it is a pattern of notes, not a recording.', 'The first note is the root of the chord, the others go up from there. Each music has its own chords, so the same star sounds different in each galaxy.'],
        ['Press **Listen**.', 'It plays over the music of the open galaxy. Choose another music, or another chord of it with the arrows, to hear how it follows.'],
      ] },
      { title: 'Change the pattern', steps: [
        ['Drag a note up or down.', 'It goes through the notes of the chord, the lighter rows. The others stay where they are; hold `Shift` to take the next ones along.'],
        ['Double click an empty place to put a note, or a note to take it away.', 'The bars below are the loudness.'],
        ['Press one of the **Ready patterns** to start from something else.', 'Up, down, zigzag and others. You hear it at once.'],
        ['Choose another **Instrument**, or another **Speed**.', 'Under **Recordings of the instrument** you can put a sound of your own in its place.'],
        ['Press **Add a part**.', 'An echo of the first part, later and softer, is what gives the Launch Star its trail.'],
      ] },
      { title: 'Only in one galaxy', steps: [
        ['@2 Look at the tabs under the title: **All galaxies**, and the galaxy that is open.', 'What you change is changed for the tab you see. The `+` beside them adds any other galaxy.'],
        ['@2 Change anything: a note, a pattern, the instrument.', 'From then on that galaxy has its own notes, and a dot on its tab says so. The others keep theirs. The editor writes the script that this takes, and puts it in when you play or export the mod.'],
        ['@2 Press **Copy to** to give the same notes to another galaxy, or **Same as all galaxies** to take them away.', 'The notes of the whole game are in the tab **All galaxies**.'],
        ['Press **Change the chord** for the harmony.', '{1|The notes are the same in every galaxy, the chords are not. }It belongs to the music: every musical effect changes where that music plays. The music itself stays as it is.'],
      ] },
    ],
    tips: ['**Original** puts the pattern of the game back, **Original chords of this music** its chords.', 'Flip panels go on from the last note: listen more than once to hear them climb.', '@2 In a script, `sound.arpeggio("ME_MAGIC_L")` plays one of them.'],
    problems: [['The star plays a plain sound in the game', 'The music there has no chords: {2|the world maps and a few other tracks}{1|a few tracks} have none, and so has a song put in with **Find them** off. The page says so when you open it from that galaxy, and **Find its chords** listens to the music and writes them.'], ['The notes do not fit my own music', 'What the editor heard in it is a guess, and a song put in with **Find them** off keeps the chords of the old one. Choose the track in **Music**, press **Edit…** under **Beat and chords**, and correct them while you listen.']],
    next: ['sounds', 'music', 'script'],
  },
  {
    id: 'object-sounds', group: 'Story and sound', title: 'Sounds of an object', summary: 'Decide what is heard when a Goomba walks, a door opens or a platform moves, and at which moment.', go: ['Open Audio', 'audio'],
    parts: [
      { title: 'Find them', steps: [
        ['Click the object in the 3D view and press **Sounds** in the Inspector.', 'Or open **Tools** › **Audio** and choose **Objects**, where they are all listed.'],
        ['Choose an animation and press `Space`.', 'The model moves and its sounds are heard. Each one is a bar on the line below: yellow lasts as long as its recording, blue is held for a time of its own.'],
      ] },
      { title: 'Change them', steps: [
        ['Drag a bar along the line.', 'It is heard at another moment and lasts as long as before. A step should be heard when the foot touches the ground.'],
        ['Drag one of the two ends of a bar.', 'The sound gets shorter or longer. A yellow one turns blue: the game cuts it there, or starts its recording again until the end of the bar. The thin lines are where it starts again.'],
        ['To have the whole recording once, drag the end back to where it ends by itself.', 'The bar catches there and is yellow again. `,` and `.` move the end by one frame.'],
        ['Press **Choose another…** for a different sound.', 'Any effect of the game, or one you have replaced with a file of yours.'],
        ['Put the white line where you want a sound and press `A`.', 'The list begins with the sounds the object has already. **Add a sound** can also put it on an action of the object, or on a name its program asks for.'],
        ['Set **Where it comes from**.', 'From the object it grows as the camera comes near; everywhere it is always as loud.'],
        ['For an engine or the wind choose a sound with LV in its name.', 'Its recording is made to go on, and repeats without a gap. Others can be heard starting again.'],
      ] },
      { title: 'Copy them', steps: [
        ['Choose a bar and press `Ctrl+D`.', 'There is another one right after it.'],
        ['Press `Ctrl+C`, go somewhere else and press `Ctrl+V`.', 'It is pasted at the white line, also in another animation or in another object, as loud and as high as it was.'],
        ['Press `Delete` to take the chosen one away.', 'The buttons over the line and the right mouse button do the same things.'],
      ] },
      { title: 'Only for one object', steps: [
        ['Press **Make unique…**.', 'All the objects with the same name share their sounds. This gives the one you selected a model and sounds of its own.'],
      ] },
    ],
    tips: ['**Original** puts the sounds of the game back for this object.', 'With the keys: `Up` and `Down` choose a sound, `Ctrl+Left` and `Ctrl+Right` move it by one frame, `,` and `.` make it shorter and longer. `Shift` does ten frames.', '@1 This game has no list for actions and calls: only the sounds of animations can change.'],
    problems: [['The sound is not heard in the game', 'Some recordings are there only in the galaxies that use them; the window says so under the sound. Choose another one.'], ['It is heard too often', 'The animation goes round. Take one that is played once, or put the sound on an action.']],
    next: ['sounds', 'unique'],
  },
];
