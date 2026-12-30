// What the game plays each musical effect for: [title, when it is heard, group, the effect heard instead when the
// music has no chords (or nothing)]. Taken from the program of Galaxy 2; the names are the same in both games.
export const ARPEGGIOS = {
  ME_MAGIC_L: ['Launch Star', 'When a Launch Star shoots Mario off.', 'Stars', 'SE_SY_S_SPIN_DRV_ME_ALT'],
  ME_MAGIC: ['Sling Star', 'When a Sling Star takes Mario, and when it shoots him off.', 'Stars', 'SE_SY_S_SPIN_DRV_ME_ALT'],
  ME_COIN_APPEAR_S: ['Coins appear', 'When coins come out of something.', 'Coins and the second player'],
  ME_DPD_HIT: ['Helper Luma hits', 'When the Luma of the second player hits something.', 'Coins and the second player'],
  ME_2P_ASSIST_JUMP: ['Helped jump', 'When the second player makes Mario jump.', 'Coins and the second player'],
  ME_2P_ASSIST_JUMP_L: ['Helped jump, at the right moment', 'When the second player makes Mario jump just as he jumps himself.', 'Coins and the second player'],
  ME_2P_ASSIST_ATTACK: ['Helped attack', 'When the second player makes Mario spin.', 'Coins and the second player'],
  ME_FLIP_PANEL_ON_FIRST: ['Flip panel on, the first', 'The first panel that turns to its other colour. It is remembered, and the next ones go on from its note.', 'Flip panels'],
  ME_FLIP_PANEL_ON: ['Flip panel on', 'Every other panel that turns to its other colour: each time a note of the chord higher.', 'Flip panels'],
  ME_FLIP_PANEL_OFF: ['Flip panel off', 'When a panel turns back.', 'Flip panels'],
  ME_FLIP_PANEL_INV_OFF_FIRST: ['Backward panel off, the first', 'For panels that start turned: the first that is put right.', 'Flip panels'],
  ME_FLIP_PANEL_INV_OFF: ['Backward panel off', 'For panels that start turned: every other that is put right.', 'Flip panels'],
  ME_FLIP_PANEL_INV_ON: ['Backward panel on', 'For panels that start turned: when one turns back.', 'Flip panels'],
  ME_RALLY_COMBO_FIRST: ['Coconut hit back, the first', 'When a coconut is hit back for the first time.', 'Coconuts'],
  ME_RALLY_COMBO_SECOND: ['Coconut hit back again', 'When it goes on being hit back and forth: each time a note higher.', 'Coconuts'],
  ME_RALLY_COMBO_LAST: ['Coconut hits King Kaliente', 'When the coconut gets through.', 'Coconuts'],
  ME_ASTRO_DOME_SELECT1: ['Choosing, 1', ['When a galaxy is chosen in a dome of the observatory. One of four, in turn.', 'When a file is chosen on the first screen. One of four, in turn.'], 'Menus'],
  ME_ASTRO_DOME_SELECT2: ['Choosing, 2', 'As the first one.', 'Menus'], ME_ASTRO_DOME_SELECT3: ['Choosing, 3', 'As the first one.', 'Menus'], ME_ASTRO_DOME_SELECT4: ['Choosing, 4', 'As the first one.', 'Menus'],
  ...Object.fromEntries([1, 2, 3, 4, 5].flatMap((n) => [[`ME_ASTRO_DOME_HIT_GALAXY${n}`, [`Pointing at a galaxy, ${n}`, 'When the pointer touches a galaxy in a dome of the observatory.', 'Domes']], [`ME_ASTRO_DOME_HIT_GALAXY_N${n}`, [`Pointing at a closed galaxy, ${n}`, 'When the pointer touches a galaxy that is not open yet.', 'Domes']], [`ME_ASTRO_DOME_CALCEL${n}`, [`Going back, ${n}`, 'When the choice of a galaxy is taken back.', 'Domes']]])),
  ME_FLOWER_FAIRY_GET0: ['Flower fairy, 1', 'It is in the files, but nothing is known to play it.', 'Others'], ME_FLOWER_FAIRY_GET1: ['Flower fairy, 2', 'It is in the files, but nothing is known to play it.', 'Others'],
  ME_MORPH_FIRE: ['Fire Mario', 'Two notes that are in the files. The game never plays them.', 'Others'], ME_TEST_01: ['Test, 1', 'Left over by the makers of the game.', 'Others'], ME_TEST_02: ['Test, 2', 'Left over by the makers of the game.', 'Others'],
  ME_TALKBLN_EXCLA: ['Empty, 1', 'It has no notes. The game never plays it.', 'Others'], ME_DUMMY_07: ['Empty, 2', 'It has no notes. The game never plays it.', 'Others'], ME_DUMMY_08: ['Empty, 3', 'It has no notes. The game never plays it.', 'Others'],
};
export const GROUPS = ['Your own', 'Stars', 'Coins and the second player', 'Flip panels', 'Coconuts', 'Menus', 'Domes', 'Others'];
/** The domes are only in the first game: Galaxy 2 has their effects, but never plays them. */
export const unusedIn2 = (name) => /^ME_ASTRO_DOME_(HIT|CALCEL)|^ME_(TEST|DUMMY|TALKBLN|MORPH)/.test(name);
/** When the game plays an effect: the two games use some for different things. */
export const arpeggioWhen = (name, game) => { const w = ARPEGGIOS[name]?.[1] || ''; return Array.isArray(w) ? w[game === 'smg1' ? 0 : 1] : w; };
export const arpeggioTitle = (name) => ARPEGGIOS[name]?.[0] || name.replace(/^ME_(OWN_)?/, '').split('_').join(' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
/** Which object plays which effect, for the button in its properties. */
export const ARPEGGIO_OF = { SuperSpinDriver: 'ME_MAGIC_L', SuperSpinDriverPink: 'ME_MAGIC_L', SuperSpinDriverGreen: 'ME_MAGIC_L', SpinDriver: 'ME_MAGIC', FlipPanel: 'ME_FLIP_PANEL_ON', FlipPanelReverse: 'ME_FLIP_PANEL_INV_OFF' };
/** What the program calls the instruments these effects have on the disc: where each is heard. */
export const INSTRUMENTS = { '0:16': 'As in the stars', '0:10': 'As in the helper Luma', '0:6': 'As in the coconuts', '0:8': 'As in the coconuts, deep', '0:12': 'Drums', '0:9': 'As in the tests', '0:13': 'As in Fire Mario', '9:1': 'As when pointing at a galaxy', '9:2': 'As when choosing', '9:3': 'As when going back', '9:4': 'As at a closed galaxy', '64:10': 'As in the coins', '72:11': 'As in the flip panels', '72:54': 'As in the flip panels, off' };
