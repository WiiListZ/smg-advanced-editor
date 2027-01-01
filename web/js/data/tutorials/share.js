// Tutorials about the tables and files behind everything, and about giving a mod to other people.
export const SHARE = [
  {
    id: 'database', group: 'Tables and files', title: 'Names and descriptions of objects', summary: 'Write what an object does and what its options mean, so that the Inspector and the list of objects tell you next time.', go: ['Open the galaxy', 'level:outline'],
    parts: [
      { title: 'Get what the community knows', steps: [
        ['Open **Tools** › **Object database…** and press **Download the community\'s**.', 'It describes over 2,000 objects, with their options. It stays on this computer and can be updated with the same button.'],
      ] },
      { title: 'Write your own', steps: [
        ['Select an object in the galaxy and, beside its description in the Inspector, press **Edit**.', 'Or look for it in the database. What you write is only for the editor: nothing changes in the game.'],
        ['Change its name, its category and what it does.', '**New category…** makes one of yours. It appears in the list of objects, under **Custom**.'],
        ['Give a name to its options.', 'An object has eight numbers. For one with a few fixed values press **Add a choice**: the Inspector then shows a list to pick from instead of a number.'],
      ] },
      { title: 'Share them', steps: [
        ['Press **Export mine…**.', 'It saves only what you wrote. **Import…** takes in the file of someone else, and says how many objects are in it first.'],
      ] },
    ],
    tips: ['Found out what a number does by trying? Write it down at once: it is shown for every object of that kind, in all galaxies.', '**As it was** brings back the description from before your changes.'],
    problems: [['The options have no names', 'Nobody has written them yet. Try values one at a time in a small galaxy, and see what changes.']],
    next: ['objects', 'byname', 'tables'],
  },
  {
    id: 'tables', group: 'Tables and files', title: 'Tables', summary: 'Every list the game keeps, cell by cell: positions, options, names, times. For what has no window of its own.', go: ['Open Tables', 'tables'],
    parts: [
      { title: 'Find the right table', steps: [
        ['Open **Tools** › **Tables**.', 'On the left they are grouped: **Whole game**, **Open galaxy**, **Objects**, **Galaxies and zones** and **Other archives**. Each has a name in plain words.'],
        ['Write in **Find a table or an archive**.', 'It looks in the names of the game too, such as `StageInfo`.'],
        ['Hold the pointer over the name of a column.', 'It says what the column is. **One row at a time** shows every value of a row with what it means.'],
      ] },
      { title: 'Change it', steps: [
        ['Click a cell and type.', '`Enter` goes down, `Tab` to the right, `Delete` clears.'],
        ['Drag to choose many cells and press `Ctrl+D`.', 'The first row is repeated downwards. **Set in every row shown…** in the menu of a column writes one value everywhere: with a word in **Find in this table** only the rows found change.'],
        ['Copy and paste with `Ctrl+C` and `Ctrl+V`.', 'It works with any spreadsheet. **Export as CSV** and the import do it for a whole table.'],
        ['Add, repeat, move or delete rows with the buttons above.', 'In some tables the order counts: the text beside the title says so.'],
      ] },
    ],
    tips: ['Tables, the 3D view and the other windows show the same things: a change made in one is seen in the others at once.', '`Ctrl+Z` works here too, cell by cell.', 'Drag the line between two parts to make one of them wider, and double-click it to put it back. This works in every editor, and the sizes are kept.'],
    problems: [['The game stops after a change', 'Use **Put the original back**, then make the changes again a few at a time. A name the game does not know is the usual reason.'], ['The CSV gives strange letters', 'Save it from the spreadsheet as CSV UTF-8.']],
    next: ['files', 'database'],
  },
  {
    id: 'files', group: 'Tables and files', title: 'Files and archives', summary: 'Open any file of the game, take out what is in it, replace it, and go back to the original.', go: ['Open Files', 'files'],
    parts: [
      { title: 'Look inside', steps: [
        ['Open **Tools** › **Files** and choose a file.', 'Most are archives (.arc): their files are listed, and choosing one shows it: a picture, a sound, a table, a text.'],
        ['Press the button that opens it in its own window.', '**Open in Models**, **Open in Screens and HUD**, **Edit the picture**, **Open in Dialogue**, **Open in Tables**, **Open in Audio**, **Open in the galaxy editor**. It is easier there than on the bytes.'],
        ['Turn on **Only what the mod changes** to see your files alone.', 'They are marked with **Changed by you** in the whole list as well.'],
      ] },
      { title: 'Files from anywhere', steps: [
        ['Drop files or a whole folder on the window, or press **File** › **Open files…**', 'An archive, a model, a table, a text, a song: the editor sees what it is. A folder is shown with everything in it, and each of its files opens.'],
        ['Change them with the same windows as always, then save.', 'They are written where they are. The game and your mods are not touched.'],
        ['Press **Associate game files** in **Settings**.', 'From then on Explorer opens every kind of file the editor knows here with a double click. **Remove association** gives them back.'],
        ['Press **File** › **Close** to go back to the game.', 'A file that belongs to your game or to one of your mods opens there from the start, with everything around it.'],
      ] },
      { title: 'Take out and put in', steps: [
        ['Press **More** › **Save a copy…**.', 'For the whole archive or for one file inside it. Pictures can be saved as PNG.'],
        ['Drop files on an open archive to add them.', 'Those with the same name are replaced, after a question. **Replace…** does it for one file.'],
        ['**Use another picture…** takes a PNG for a texture.', 'It is drawn at the size of the old one, in the form the console wants.'],
        ['**Add a file to the disc…** adds a new one.', 'The game only opens files that something names: a table{2|, an object, a script}{1| or an object}.'],
      ] },
      { title: 'Go back', steps: [
        ['Press **Back to the original** on a file.', 'Or in **Your changes**, where every changed file is listed with what changed in it.'],
      ] },
    ],
    tips: ['@1 A movie has a window of its own: choose the file and press **Edit this movie**.', 'Files inside an archive usually have to keep their name: the game looks for it.'],
    problems: [['It says that this looks like another kind of file', 'The game expects the same kind that is there now. A PNG in the place of a BTI, for instance, stops it: use the button for pictures instead.']],
    next: ['tables', 'changes', 'pictures'],
  },
  {
    id: 'export', group: 'Share', title: 'Export a mod and share it', summary: 'One file for whoever wants to play, an SD card for the console, or the project to go on with elsewhere.', go: ['Open your changes', 'mod'],
    parts: [
      { title: 'Before', steps: [
        ['Press **Check** in **Your changes**.', 'It looks in all the galaxies you changed for what crashes the game or makes a star impossible to get. Many problems have a button that corrects them.'],
        ['Play the changed parts once with `F5`.', 'Each star you touched, and the way into the galaxy.'],
      ] },
      { title: 'For others', steps: [
        ['Press **Export…** beside the name of the mod on Home.', 'It is also in the menu **Mods**, and beside each mod in **Your mods**.'],
        ['Choose **To share**, then **Save the .zip…**.', 'Everything is in that one file, with a text that says how to start it on a Wii and in Dolphin.{2| Scripts are turned into code first, by themselves.}'],
        ['Say which region it was made for.', 'Only what you changed is in it: whoever plays it uses their own game. Text folders and code differ between regions, so the option for other regions is off.'],
      ] },
      { title: 'For your console', steps: [
        ['Choose **SD card or folder** and the main folder of the card.', 'Two things are made there: `riivolution`, with the XML, and the folder of your files.'],
        ['Start Riivolution with the disc of the game inside, turn the mod on and start.', 'The disc and the saves of the game do not change.'],
      ] },
      { title: 'For another computer', steps: [
        ['Choose **The project**.', 'This .zip has everything needed to go on working: also the {2|scripts and the }details of the mod.'],
        ['On the other computer press **Import…** and choose it.', 'Two people can pass a mod to each other this way. Work on it one at a time: the files are not put together by themselves.'],
      ] },
    ],
    tips: ['For Dolphin, the **Riivolution menu…** can also make a small launcher: a file that Dolphin lists like a game and that starts with the mod.'],
    problems: [['The mod is not in the menu of Riivolution', 'It is shown only for the game and the region written in the XML. Check the disc, and that the XML is in the `riivolution` folder in the main folder of the card.'], ['The menu shows it but nothing changes', 'The folder of the files must stand beside `riivolution`, with the same name as when it was exported.']],
    next: ['riivolution', 'separate', 'othermods'],
  },
  {
    id: 'riivolution', group: 'Share', title: 'Several options in one mod', summary: 'Build the menu Riivolution shows: sections, options, choices, and the files each of them replaces.', go: ['Open your changes', 'mod'],
    parts: [
      { title: 'The window', steps: [
        ['Open **Mods** › **Riivolution menu…**.', 'On one side is the menu as the player sees it, on the other what each choice does. It starts with your changes as one option.'],
        ['Write the **Mod name** and choose the regions.', 'The mod is shown only for the discs chosen here.'],
      ] },
      { title: 'Make the menu', steps: [
        ['Press **New section**, then **New option**.', 'A section is a title in the menu. An option is a line the player can change.'],
        ['Add choices to an option.', 'Such as Off, Easy and Hard. Each choice says which patches it applies. **On from the start** decides what is chosen the first time.'],
      ] },
      { title: 'Fill the patches', steps: [
        ['Press **Add edited files** in a patch.', 'One row for each file you changed, or one for each folder. For something else use **Add file…** and **Add folder…**.'],
        ['Split what belongs to different options.', 'For instance a patch with the new music and one with the galaxies, so the player can choose either.'],
        ['**Memory patch** writes a value into the code.', 'With an address and a value in hex. With the old value too, it is written only where it is the right one.'],
      ] },
      { title: 'Export it', steps: [
        ['Look at the line below: it says what is missing.', 'Files that are not on this computer, choices that turn on nothing, patches nobody uses.'],
        ['Press **Export mod folder…**, or save the XML alone.', 'With **Game for the launcher** a launcher for Dolphin is made as well.'],
      ] },
    ],
    tips: ['Two options that replace the same file cannot be on together: the last one wins. Make them two choices of the same option.', '**Open XML…** opens the mod of anybody, to see how it is made or to change its menu.'],
    problems: [['An option does nothing', 'It applies no patch: look under its choices.']],
    next: ['export', 'separate'],
  },
  {
    id: 'separate', group: 'Share', title: 'Make mods and choose which one to work on', summary: '{2|For scripts, for a new game of your own, to share your work,}{1|To share your work} or to keep two ideas apart.', go: ['Go to Home', 'home'],
    parts: [
      { title: 'When you need one', steps: [
        ['You do not need a mod to edit the game.', 'What you save goes into the files of the game. A mod is {2|for code, which Riivolution or Dolphin has to load, for a new game with Galaxy Level Engine, and }for a new game or level that others play over their own copy.'],
        ['The editor asks for one when it is time.', '{2|Building a script, making a new game or sharing}{1|Sharing} opens the same window.'],
      ] },
      { title: 'Make it', steps: [
        ['Open **Mods** › **New mod…**, or press `Ctrl+N`.', '{2|Choose what you want to make: **Changes to the game**, or **A new game** with only your galaxies.}{1|A name is enough.} Your name, a description and another folder are under **Author, description and folder**.'],
        ['Decide where it starts from.', 'With **Put in what I changed until now** your changes are copied into it. Without it, the mod starts empty: what you changed in the game is still there while you play, but others would not get it.'],
        ['Press **Make the mod**.', 'From now on everything goes into it, and the files of the game stay as they are. Its name is in the middle of the title bar.'],
      ] },
      { title: 'Choose what to work on', steps: [
        ['Press **Your mods…** on Home, or click the name in the title bar.', 'The editor starts with the game itself. Here are your mods, with what is in each, when it was changed, and its folder.'],
        ['Click a mod to work on it.', 'The dot shows the one that is open. The first line is the game itself, without any mod.'],
        ['Look at Home: under **This mod** is what only a mod has.', '{2|Code, Galaxy Level Engine, the}{1|The} menu players see in Riivolution, its name and details. **Close mod** goes back to the game.'],
      ] },
      { title: 'Keep them in order', steps: [
        ['Press the three dots beside a mod.', '**Name and details…** changes what it is called, **Make a copy…** is for trying something without touching the first one.'],
        ['**Take it off this list** leaves its folder where it is.', '**Delete…** moves the folder to the Recycle Bin.'],
      ] },
    ],
    tips: ['New mods are made in one folder, written below the list in **Your mods**: a mod copied there by hand is found the next time.', 'When a mod is exported and the game itself has other changes, the editor lists them and offers to put them in.'],
    problems: [['My changes have disappeared', 'Another mod is open, or none is. Look at the name in the title bar, and choose the right one.'], ['A mod in the list is crossed out', 'Its folder was moved, renamed or deleted. If you moved it, take it off the list and import the folder from where it is now.']],
    next: ['changes', 'export', 'othermods'],
  },
  {
    id: 'othermods', group: 'Share', title: 'Import a mod', summary: 'Go on with a mod from another computer or from somebody else: a .zip, a folder, a Riivolution XML{2|, or a game made with Galaxy Level Engine}.', go: ['Go to Home', 'home'],
    parts: [
      { title: 'Import it', steps: [
        ['Open **Mods** › **Import a mod…**.', 'Or drop the .zip or .7z anywhere on the window. For a mod that is a folder, **Open folder…** on Home does the same.'],
        ['Press **Choose a file…** for a .zip, a .7z or an XML, **Choose a folder…** for a mod that is unpacked already.', 'The editor finds by itself what is in it: a mod of this editor, a Riivolution XML, or files laid out like the disc. If there are several, it asks which.'],
        ['The mod opens and is in your list.', 'An archive is unpacked into your folder of mods. A folder stays where it is.'],
        ['It is saved back in its own form.', 'With an XML, changed files go where it says and new ones are added to it. Loose files are copied into a new mod instead.'],
      ] },
      { title: 'When something is missing', steps: [
        ['Some objects are grey boxes.', 'A mod often holds only what it changes. If the folder of the game is not set, or its models are elsewhere, choose a **Folder for missing models** when the editor asks.'],
        ['Text or code is not found.', 'The mod may be for another region: the editor says so when it opens it.'],
      ] },
    ],
    tips: ['@2 Games made with Galaxy Level Engine open like the others, and **Map of your game** then shows their galaxies, hub and star list.', 'Ask before sharing changes to the work of someone else.'],
    problems: [['It says that no mod was found', 'Choose the folder that contains `riivolution`, or the one with folders like `StageData` and `ObjectData`.'], ['It is a .rar', 'The editor does not read these. Unpack it with the program you use for it, then import the folder.']],
    next: ['missing', 'gle', 'separate'],
  },
];
