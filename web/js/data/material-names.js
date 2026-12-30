// What a material of a model made by the person is likely to be, from the words of its name. It fills
// in the import window; everything can be changed there.
const W = (words) => new RegExp(`\\b(${words})s?\\b`);
// First match wins. Codes the open game does not have are left out (codesIn in formats/pa.js).
const WORDS = [
  [W('quicksand|sabbie mobili'), { Floor_code: 17, Sound_code: 11 }], [W('lava|magma'), { Floor_code: 10 }], [W('spike|needle|thorn|spina|spine|aculei'), { Floor_code: 24 }],
  [W('snow|snowy|neve'), { Floor_code: 26, Sound_code: 8 }], [W('ice|icy|frozen|ghiaccio'), { Floor_code: 5, Sound_code: 9 }], [W('beach|shore|spiaggia'), { Floor_code: 13, Sound_code: 12 }], [W('sand|sandy|desert|dune|sabbia|deserto'), { Floor_code: 13, Sound_code: 11 }],
  [W('grass|grassy|lawn|turf|moss|meadow|erba|prato|muschio'), { Floor_code: 37, Sound_code: 2 }], [W('honeycomb|favo'), { Wall_code: 7, Sound_code: 15 }], [W('honey|miele'), { Sound_code: 15 }], [W('mud|muddy|swamp|fango'), { Sound_code: 14 }],
  [W('carpet|rug|cloth|fabric|wool|tappeto|stoffa'), { Sound_code: 13 }], [W('metal|metallic|iron|steel|gold|copper|chrome|grate|metallo|ferro|acciaio|oro'), { Sound_code: 7 }], [W('wood|wooden|plank|bark|log|timber|legno|tronco|assi'), { Sound_code: 5 }],
  [W('glass|crystal|vetro|cristallo'), { Floor_code: 14, Sound_code: 4 }], [W('marble|tile|ceramic|marmo|piastrella|piastrelle'), { Sound_code: 4 }], [W('stone|rock|rocky|brick|cliff|cobble|cobblestone|concrete|cement|asphalt|pietra|roccia|mattone|mattoni|cemento'), { Sound_code: 3 }],
  [W('cloud|nuvola|nuvole'), { Floor_code: 38 }], [W('dirt|soil|earth|ground|terrain|terra|terreno|suolo'), { Sound_code: 1 }],
];
/**
 * Codes for a material called `name`, or null when its name says nothing. known: does the game have a code.
 * @param {string} name
 * @param {(field: string, value: number) => boolean} known
 */
export function surfaceFromName(name, known = (_field, _value) => true) {
  const words = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[^A-Za-z]+/g, ' ').toLowerCase(), hit = WORDS.find(([re]) => re.test(words)); if (!hit) return null;
  const codes = Object.fromEntries(Object.entries(hit[1]).filter(([field, value]) => known(field, value))); return Object.keys(codes).length ? codes : null;
}
