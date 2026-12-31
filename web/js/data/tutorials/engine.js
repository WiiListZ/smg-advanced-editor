// Tutorials about how galaxies are reached: the world map of Galaxy 2, and Galaxy Level Engine for whole new games.
export const ENGINE = [
  {
    id: 'worldmap', group: 'World map and new games', game: 'smg2', title: 'The world map', summary: 'Change the maps the ship travels on: where galaxies are, which ways join them and when they open.', go: ['Open World map', 'worldmap'],
    parts: [
      { title: 'Look at a map', steps: [
        ['Open **Tools** › **World map** and choose a world.', 'Every point is a place where the ship can stop. A line between two points is a way. On a point there can be a galaxy, a star gate, a pipe, a portal or a Hungry Luma.'],
        ['Drag empty space or press `W` `A` `S` `D` to slide the map, use the right button to turn it.', '`Q` and `E` go nearer and farther, Shift is faster. **Seen from above** looks straight down, `F` shows the whole map. **Snap to a grid** moves points in the steps most of the game uses.'],
        ['Click something to see its values on the right.', 'The list on the left has everything of this world, by kind.'],
      ] },
      { title: 'Move and add', steps: [
        ['Drag a point.', 'What stands on it goes with it, and the ways follow.'],
        ['Choose a point and press **New connected point**.', 'Or take the tool **Add points**, `P`: each click on empty space adds one, connected to the one chosen.'],
        ['Join two points with **Connect**.', 'Click one and then the other. **New point in the middle** splits a way, to make it bend.'],
        ['On a point press **Put here** to add a galaxy, a gate or something else.', 'For a galaxy its miniature is chosen from the models of the map: **Change miniature** takes another one.'],
      ] },
      { title: 'Decide when a way opens', steps: [
        ['Click a way and look at **When it opens**.', '**With the galaxy beside it** opens it when that galaxy is finished. It can also wait for another galaxy, for one of its stars, or for a flag of the save file.'],
        ['For a star gate set **Power Stars needed**, for a Hungry Luma **Star Bits needed**.', 'Each gate of a world needs a number of its own: the save file remembers by it which ones are open.'],
      ] },
      { title: 'Check', steps: [
        ['Read **Check** on the left.', 'It finds galaxies that cannot be reached, ways to nowhere, and what makes the map stop.'],
        ['Press `F5` with a save file that has some stars.', 'With a new file most of the map is still closed.'],
      ] },
    ],
    tips: ['The ship starts on point 0 the first time a world opens: do not delete it.', '**Scenery** opens the background of the map. It is a galaxy like the others, with its own objects and lights.', 'The world a galaxy counts its stars for is written in the galaxy itself: **Shown as** changes it.'],
    problems: [['The galaxy is on the map but its name is wrong', 'Names are texts: **Names…** on the galaxy opens them, in every language. The name of the world itself is under **Name of this world…**, when nothing is chosen.'], ['The new way is not seen', 'If **Hidden until it opens** is on, nothing is drawn before. Turn it off to see a dotted line.'], ['There are no maps here', 'They are read from ObjectData. A mod folder without it needs the **Folder for missing models** in Settings.']],
    next: ['galaxy', 'names', 'gle'],
  },
  {
    id: 'gle', group: 'World map and new games', game: 'smg2', title: 'Make a new game of your own', summary: 'Your galaxies in the place of the world maps, a hub that leads to them, and your own star list. With Galaxy Level Engine.', go: ['Go to Home', 'home'],
    parts: [
      { title: 'Begin', steps: [
        ['Open **Mods** › **New mod…** and choose **A new game**.', 'It uses Galaxy Level Engine, made by SuperHackio. The editor downloads it once from its own page and sets it up.'],
        ['Leave **A hub and a first galaxy, joined**, and give both a name.', 'A hub is the place that leads to the galaxies. In its middle there will be a pipe to the first one.'],
        ['Press **Make the game**, then **Play in Dolphin**.', 'It can be played at once: jump into the pipe, take the star, and Mario is back in the hub.'],
      ] },
      { title: 'The map of your game', steps: [
        ['Look at the cards: each is a galaxy, and each arrow a way between two of them.', 'Double-click a card to edit that galaxy in 3D. The map is under **Map of your game** on Home, and in the menu **Mods**.'],
        ['On the right, **What is left to do** says what is still missing.', 'The step to do now is open, with its buttons. When nothing is left you can play.'],
      ] },
      { title: 'Add galaxies', steps: [
        ['Press **New galaxy…**.', 'Give it a name, choose a planet and a sky, or begin with a copy of another galaxy. Under **Mario gets there** the editor offers to put a pipe to it into the hub.'],
        ['Or press **From the original game…**.', 'Choose any galaxy of the game to have it in yours, as it is or to change it.'],
        ['Choose where **A new game begins in**, if it is not the hub.', 'It is the first place Mario sees after choosing a file.'],
      ] },
      { title: 'Join them your way', steps: [
        ['Drag from the dot of a card to the galaxy it should lead to.', 'Choose how Mario goes there: **Mario walks in**, **After a star**, or **When leaving**.'],
        ['For a place to walk into, press **Place it in 3D** and click on the ground.', 'A pipe is put there. If something else shows the way, such as a door or a launch star, choose **Nothing: only the area** and put the area over it.'],
        ['After a star Mario comes back by himself to where he entered.', 'You need a way of that kind only to send him somewhere else.'],
      ] },
    ],
    tips: ['There is room for 95 galaxies with up to 8 stars each. The file of the player holds a limited number of stars in all, and this page says when they no longer fit.', 'Cards can be moved freely, and **Tidy up** arranges them. Where they are changes nothing in the game.', 'The code of the engine is made for one region: the mod works with discs of that region only. Its saves are kept apart from those of the original game.', 'A mod you already have can become a new game too: open it, then **Mods** › **Galaxy Level Engine**. One made with the engine by others is imported like any mod.'],
    problems: [['The game stops at the beginning', 'There is no place where a new game begins, or its start point does not exist in that star. **What is left to do** shows both.'], ['The game stops as a galaxy opens, or in the star list', 'A galaxy or its star has no name, or the list has a galaxy that is gone. Press `F5` in the editor and choose **Mend and play**.'], ['Mario walks in and nothing happens', 'The area has no way yet: select it, and in the Inspector press **Choose where it leads…**.'], ['The galaxies are not in the star list', 'Turn on **Put it into the star list** in the card, or fill the pages under **Star list**.']],
    next: ['gle-stars', 'gle-hub', 'othermods'],
  },
  {
    id: 'gle-stars', group: 'World map and new games', game: 'smg2', title: 'Stars and rules of your galaxies', summary: 'When each star can be chosen, what is different while playing it, and what comes after it.', go: ['Open the engine', 'gle'],
    parts: [
      { title: 'Stars', steps: [
        ['Open the galaxy, then **Mods** › **Your game** › **Stars**.', 'The pages under the name of the galaxy are about that one only.'],
        ['For each star say when it opens.', '**Open from the start**, or conditions: a number of stars, a star of another galaxy, something that happened. With several conditions all must be true; **Another way to open it** adds an alternative.'],
        ['Choose its colour, and how many stars are in the first row of the star menu.', 'Four at most fit in it. The others are below.'],
      ] },
      { title: 'Rules', steps: [
        ['Open **Rules**.', '**Every star** has the rules of the galaxy. A star with rules of its own does not use those: it starts from a copy.'],
        ['Press **New** and choose a rule.', 'Such as a time limit, a race, another music or who plays. Each says what it does and what its values mean.'],
        ['Use **Only when** for a rule that depends on the progress.', 'For instance Luigi only after ten stars.'],
      ] },
      { title: 'Where the game goes', steps: [
        ['Open **Warps**: they are the places this galaxy leads to.', 'Ways drawn on the map are here too. An area, a conversation or the end of a star use one by its number.'],
        ['Open **Where the game goes**.', 'It says what comes after a star, after losing a life and when leaving. Where nothing is written, Mario goes back to where he entered.'],
      ] },
      { title: 'Progress in the level', steps: [
        ['Place **Add** › **Galaxy Level Engine** › **Switch that looks at the progress**.', 'It turns a switch of the galaxy on when a condition is true, such as a door that opens with five stars. In the Inspector press **Say what it waits for**.'],
        ['**Switch that saves something** writes into the save file.', 'Add the value first under **Saved values** with **A value of your own…**. Conditions, conversations and scripts can read it.'],
        ['**Checkpoint** changes where Mario comes back after losing a life.', 'Select it to choose the start point.'],
      ] },
    ],
    tips: ['More than 8 stars in one galaxy are possible: **Counts as another star** lets a star of this galaxy give one of another.', 'A galaxy that does not load may need more memory: see **Memory**.'],
    problems: [['A star never opens', 'Its conditions wait for something that cannot happen yet, such as a star that is in no list. The marks beside the pages count what does not fit together.']],
    next: ['stars', 'gle-hub', 'script-game'],
  },
  {
    id: 'gle-hub', group: 'World map and new games', game: 'smg2', title: 'A hub and the star list', summary: 'The place that leads to the galaxies, what plays when Mario comes back, and the list the player sees in the pause menu.', go: ['Open the engine', 'gle'],
    parts: [
      { title: 'Make a hub', steps: [
        ['Open the galaxy that should be the hub and go to **Kind of galaxy**.', 'Under **Mode** choose **Hub**. Star Bits and coins then go to the total, and stars are brought back here.'],
        ['Place the ways to the galaxies.', 'On the **Map** drag from its card to the others, then **Place it in 3D** for each. A galaxy made with **New galaxy…** can have its pipe put there by itself.'],
        ['Show where each one leads.', '**Add** › **Galaxy Level Engine** › **Picture of a galaxy** puts a miniature or a picture to look at beside the way.'],
        ['For ways that open later, use a switch.', 'Place a **Switch that looks at the progress**, and let the area or what blocks the door wait for its switch A.'],
      ] },
      { title: 'Coming back with a star', steps: [
        ['Open **Hub**.', '**Coming back with a star** chooses what plays for the first Grand Star, for the others and for any Power Star. You can give a single star of a galaxy its own cutscene.'],
        ['**Cutscenes that follow the progress** play when the player reaches something.', 'Such as a new door after ten stars. **New event** makes one, and its condition says when.'],
      ] },
      { title: 'The star list', steps: [
        ['Open **Star list**.', 'It is what the player sees when the game is paused: pages of seven lines, each a galaxy with its stars.'],
        ['Write the title of a page in every language that is there.', 'The language is chosen above the field.'],
        ['Choose how a line is shown.', '**Always shown**, **After some stars**, or **Secret, until a star is found**.'],
        ['In **Kind of galaxy** choose the page the list opens on.', 'A hub for each world can so open its own page.'],
      ] },
      { title: 'Where a saved game goes on', steps: [
        ['Open **Start and saving**.', 'Place 0 is where a new file begins. When the player saves, the first place that fits is remembered.'],
        ['Add a place for each hub.', 'Do not change the numbers after sharing the game: the save files remember them.'],
      ] },
    ],
    tips: ['Begin with one hub and two galaxies, and play it. Everything else can be added later.'],
    problems: [['After a star Mario goes back to the galaxy, not to the hub', 'He returns to where he entered. When you start the galaxy directly there is no such place: enter it from the hub.']],
    next: ['gle-stars', 'cutscenes', 'names'],
  },
];
