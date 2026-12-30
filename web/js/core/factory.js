// The names of everything a game can put into a level, read from the game's own program. The lists of
// the editor come from the levels and from people who described objects: this one has the rest too.
const RUN = 30; // shorter lists of names and functions are about other things

/** @returns {{ name: string, kind: 'object'|'area'|'camarea'|'gravity' }[]} */
export function factoryNames(dol) {
  if (!dol || dol.length < 0x100) return [];
  const v = new DataView(dol.buffer, dol.byteOffset, dol.byteLength), sections = [];
  for (let i = 0; i < 18; i++) { const size = v.getUint32(0x90 + i * 4); if (size) sections.push({ off: v.getUint32(i * 4), at: v.getUint32(0x48 + i * 4), size, code: i < 7 }); }
  const inside = (a, s) => a >= s.at && a < s.at + s.size, isCode = (a) => sections.some((s) => s.code && inside(a, s));
  const text = (a) => {
    const s = sections.find((x) => !x.code && inside(a, x)); if (!s) return null; let o = s.off + a - s.at, out = '';
    for (; dol[o] && out.length < 64; o++) { const c = dol[o]; if (!(c >= 48 && c <= 57) && !(c >= 65 && c <= 90) && !(c >= 97 && c <= 122) && c !== 95) return null; out += String.fromCharCode(c); }
    return out.length > 2 && !dol[o] ? out : null;
  };
  // The lists are rows of a name, the function that makes it and, in Galaxy 1, the archive it needs.
  const out = new Map();
  for (const stride of [12, 8]) for (const s of sections) if (!s.code) for (let phase = 0; phase < stride; phase += 4) {
    let run = [];
    for (let o = s.off + phase; ; o += stride) {
      const name = o + stride <= s.off + s.size && isCode(v.getUint32(o + 4)) ? text(v.getUint32(o)) : null;
      if (name) { run.push(name); continue; }
      if (run.length >= RUN) { const first = run.indexOf('MarioActor'); run.forEach((n, i) => { if (!out.has(n)) out.set(n, { name: n, kind: kindOf(n, i < first) }); }); }
      if (o + stride > s.off + s.size) break; run = [];
    }
  }
  return [...out.values()];
}
const AREA = /Area(Box|Cube|Sphere|Cylinder|Cone|Center|Top|Bottom)*$|^(Mercator|TicoSeedGuidance|Warp|ForceDash|Haze|Falls|PlaneCollision)Cube$|^(TowerModeCylinder|AreaMoveSphere)$|^SoundEmitter(Cube|Sphere)|^StoryBookArea/;
function kindOf(name, early) {
  if (/^Global\w*Gravity|^ZeroGravity(Box|Sphere|Cylinder|Cone)$/.test(name)) return 'gravity';
  if (/^CubeCamera|^CameraArea$|^BigBubbleCamera/.test(name)) return 'camarea';
  if (/^(Mario|MarioActor|BlackHoleCube|ShootingStarArea)$/.test(name)) return 'object';
  return early || AREA.test(name) ? 'area' : 'object';
}
