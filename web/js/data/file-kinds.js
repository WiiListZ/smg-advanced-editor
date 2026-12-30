// What every kind of file of the game is. Each kind: { id, label, text }.
const K = {
  model: ['3D model', 'Shape, materials and textures (BMD, BDL).'], materials: ['Material table', 'A second set of materials for a model.'],
  bones: ['Animation', 'Moves the bones of a model (BCK).'], look: ['Texture animation', 'Slides or turns the textures of a model (BTK).'], swap: ['Texture change', 'Changes one texture for another over time (BTP).'], colour: ['Colour animation', 'Changes the colours of a material (BRK, BPK).'], shown: ['Visibility animation', 'Shows and hides parts of a model (BVA).'],
  collision: ['Collision', 'The surfaces Mario walks on (KCL).'], surfaces: ['Surface types', 'What each surface of the collision does (PA).'],
  table: ['Table', 'Rows and columns, like a spreadsheet (BCSV).'], text: ['Text', 'What the game writes, in one language (MSBT, BMG).'], flow: ['Conversation', 'The order a talk goes on in (MSBF).'],
  picture: ['Picture', 'A texture on its own (BTI, TPL).'], layout: ['Screen layout', 'Where the parts of a menu are (BRLYT).'], layoutAnim: ['Screen animation', 'Moves the parts of a menu (BRLAN).'], font: ['Font', 'The letters of the game (BRFNT).'],
  camera: ['Camera movement', 'The path of a camera (CANM).'], sound: ['Sounds of an animation', 'Which sound plays at which frame (BAS).'], music: ['Music', 'A song, with its loop (AST).'], samples: ['Sound samples', 'Recorded sounds used by effects and instruments (AW).'], sequence: ['Music notes', 'Music played with the game\'s own instruments.'], chords: ['Chords', 'Which notes suit each moment of a song.'],
  movie: ['Movie', 'A video (THP).'], particles: ['Effects', 'All the sparks, smoke and splashes (JPC, JPA).'], ghost: ['Recorded run', 'The movements of a ghost or a racer (GST, PAD).'], fur: ['Fur settings', 'How the fur of a model looks.'], plain: ['Text file', 'Left by the developers, or read by the game as it is.'], version: ['Version mark', 'Says which tool made the collision. Keep it as it is.'], code: ['Code', 'Part of the game\'s program.'], archive: ['Archive', 'Files packed together (ARC).'], other: ['File', 'The editor has no name for this kind.'],
};
export const FILE_KINDS = Object.fromEntries(Object.entries(K).map(([id, [label, text]]) => [id, { id, label, text }]));
const BY_EXT = {
  bdl: 'model', bmd: 'model', bmt: 'materials', bck: 'bones', btk: 'look', btp: 'swap', brk: 'colour', bpk: 'colour', bva: 'shown', kcl: 'collision', pa: 'surfaces', bcsv: 'table', bcam: 'table', banmt: 'table', tbl: 'table', msbt: 'text', bmg: 'text', msbf: 'flow', bti: 'picture', tpl: 'picture', brlyt: 'layout', brlan: 'layoutAnim', brfnt: 'font', canm: 'camera', bas: 'sound', ast: 'music', aw: 'samples', cit: 'chords', szs: 'sequence', thp: 'movie', jpa: 'particles', jpc: 'particles', gst: 'ghost', pad: 'ghost', arc: 'archive', rso: 'code', sel: 'code',
  txt: 'plain', csv: 'plain', 'csv~': 'plain', 'csv#': 'plain', ini: 'plain', xnim: 'plain', dck: 'plain', dtp: 'plain', dva: 'plain', anmt___: 'plain',
};
export function kindOfFile(path) {
  const name = path.split('/').pop().toLowerCase(), ext = name.match(/\.([^.]+)$/)?.[1] || '';
  if (/\.fur\.txt$/.test(name)) return FILE_KINDS.fur; if (/(^|\/)jmp\//i.test(path)) return FILE_KINDS.table; if (/^collisionversion$/.test(name)) return FILE_KINDS.version;
  return FILE_KINDS[BY_EXT[ext] || 'other'];
}
/** What the folders of the disc hold: [title, explanation]. */
export const DISC_FOLDERS = {
  stagedata: ['Galaxies and zones', 'Where everything is, cameras, light and stars.'], objectdata: ['Objects', 'One archive for each object: model, animations, collision.'], audiores: ['Audio', 'Music, sound effects and their tables.'], layoutdata: ['Menus and screens', 'What is drawn over the game.'], localizedata: ['Languages', 'Text and menus of each language.'], lightdata: ['Light', 'The light of each galaxy.'], mappartsdata: ['Moving parts', 'The pieces that move along paths.'], particledata: ['Effects', 'Sparks, smoke, water.'], systemdata: ['System', 'Tables read when the game starts.'], moviedata: ['Movies', 'The videos of the story.'], customcode: ['Your code', 'Made by the Code section.'], moduledata: ['Program', 'Parts of the game\'s program.'], homebutton2: ['HOME menu', 'The menu of the HOME button.'], debug: ['Debug', 'Left by the developers.'], alltargetaddressmap: ['Program', 'Addresses, for the developers.'], alltargetmoduledata: ['Program', 'Parts of the game\'s program.'],
  eudutch: ['Dutch', 'Text and menus.'], euenglish: ['English', 'Text and menus.'], eufrench: ['French', 'Text and menus.'], eugerman: ['German', 'Text and menus.'], euitalian: ['Italian', 'Text and menus.'], euspanish: ['Spanish', 'Text and menus.'],
};
