// Three.js material that draws a J3D (Wii) material as the console does: texture coordinate
// generation, light channels, every TEV stage, alpha test, blending and depth. Colours stay in the
// console's gamma space. Indirect (distortion) stages are the one thing left out.
import * as THREE from 'three';

const DEPTH = [THREE.NeverDepth, THREE.LessDepth, THREE.EqualDepth, THREE.LessEqualDepth, THREE.GreaterDepth, THREE.NotEqualDepth, THREE.GreaterEqualDepth, THREE.AlwaysDepth];
const SRC = [THREE.ZeroFactor, THREE.OneFactor, THREE.DstColorFactor, THREE.OneMinusDstColorFactor, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor, THREE.DstAlphaFactor, THREE.OneMinusDstAlphaFactor];
const DST = [THREE.ZeroFactor, THREE.OneFactor, THREE.SrcColorFactor, THREE.OneMinusSrcColorFactor, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor, THREE.DstAlphaFactor, THREE.OneMinusDstAlphaFactor];
const FRACTION = [1, 7 / 8, 3 / 4, 5 / 8, 1 / 2, 3 / 8, 1 / 4, 1 / 8];
const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const REG = ['prev', 'c0', 'c1', 'c2'];
// What goes into a stage keeps only its lowest eight bits, as on the console: -122 counts as 134, and
// 383 as 127. Mario's eyes and eyelids are cut out this way.
const LOW8 = 'float fract8(float v) { return clamp(v - floor((v * 255.0 + 0.5) / 256.0) * (256.0 / 255.0), 0.0, 1.0); } vec3 fract8(vec3 v) { return clamp(v - floor((v * 255.0 + 0.5) / 256.0) * (256.0 / 255.0), 0.0, 1.0); }';
const COLOR_IN = ['prev.rgb', 'vec3(prev.a)', 'c0.rgb', 'vec3(c0.a)', 'c1.rgb', 'vec3(c1.a)', 'c2.rgb', 'vec3(c2.a)', 'tex.rgb', 'vec3(tex.a)', 'ras.rgb', 'vec3(ras.a)', 'vec3(1.0)', 'vec3(0.5)', 'konstC', 'vec3(0.0)'];
const ALPHA_IN = ['prev.a', 'c0.a', 'c1.a', 'c2.a', 'tex.a', 'ras.a', 'konstA', '0.0'];
const COMPARE = ['', '<', '==', '<=', '>', '!=', '>=', ''];

const konstColor = (s) => (s < 8 ? `vec3(${f(FRACTION[s])})` : s >= 0x0c && s <= 0x0f ? `uKonst[${s - 0x0c}].rgb` : s >= 0x10 && s < 0x20 ? `vec3(uKonst[${(s - 0x10) & 3}].${'rgba'[(s - 0x10) >> 2]})` : 'vec3(1.0)');
const konstAlpha = (s) => (s < 8 ? f(FRACTION[s]) : s >= 0x10 && s < 0x20 ? `uKonst[${(s - 0x10) & 3}].${'rgba'[(s - 0x10) >> 2]}` : '1.0');
const swizzle = (t) => (t || [0, 1, 2, 3]).map((c) => 'rgba'[c & 3]).join('');

function combine(inputs, [a, b, c, d], op, bias, scale, clamp, alpha) {
  const A = `fract8(${inputs[a]})`, B = `fract8(${inputs[b]})`, C = `fract8(${inputs[c]})`, D = inputs[d];
  let value;
  if (op >= 8) {
    // Compare stages: d + (a > b ? c : 0), on one, two, three or every channel.
    const equal = op & 1, zero = alpha ? '0.0' : 'vec3(0.0)', width = (op - 8) >> 1;
    if (alpha && width === 3) value = `${D} + ((${A} ${equal ? '==' : '>'} ${B}) ? ${C} : 0.0)`;
    else if (!alpha && width === 3) value = `${D} + ${C} * vec3(${equal ? 'equal' : 'greaterThan'}(${A}, ${B}))`;
    else { const key = ['dot(X, vec3(1.0, 0.0, 0.0))', 'dot(X, vec3(1.0, 256.0, 0.0))', 'dot(X, vec3(1.0, 256.0, 65536.0))'][width], ca = COLOR_IN, k = (e) => key.replace('X', `floor(fract8(${e}) * 255.0 + 0.5)`);
      value = `${D} + ((${k(alpha ? 'cmpA' : ca[a])} ${equal ? '==' : '>'} ${k(alpha ? 'cmpB' : ca[b])}) ? ${C} : ${zero})`; }
  } else value = `(${D} ${op === 1 ? '-' : '+'} mix(${A}, ${B}, ${C}) + ${['0.0', '0.5', '-0.5'][bias] ?? '0.0'}) * ${['1.0', '2.0', '4.0', '0.5'][scale]}`;
  return clamp ? `clamp(${value}, 0.0, 1.0)` : `clamp(${value}, -4.0, 4.0)`;
}
const test = (comp, ref) => (comp === 0 ? 'false' : comp === 7 ? 'true' : `(floor(prev.a * 255.0 + 0.5) ${COMPARE[comp]} ${f(Math.round(ref * 255))})`);

export function setTexMatrix(m, t, scale = t.scale, rotation = t.rotation, translation = t.translation) {
  const c = Math.cos(rotation), s = Math.sin(rotation), [sx, sy] = scale, [tx, ty] = translation, [cx, cy] = t.center;
  if (t.maya) return m.set(sx * c, sx * s, sx * (-0.5 * c - (0.5 * s - 0.5) - tx), -sy * s, sy * c, sy * (0.5 * s - 0.5 * c - 0.5 + ty) + 1, 0, 0, 1);
  const a = sx * c, b = -sx * s, d = sy * s, e = sy * c;
  return m.set(a, b, tx + cx - (a * cx + b * cy), d, e, ty + cy - (d * cx + e * cy), 0, 0, 1);
}

// Every light set of the game's light table as one small texture: a copy of an object only needs the
// number of its set, so things in different light areas can still be drawn together.
export const LIGHT_KINDS = ['Player', 'Strong', 'Weak', 'Planet'];
const byte = (v) => ((v ?? 0) & 0xff) / 255;
const PLAIN = Object.fromEntries(LIGHT_KINDS.flatMap((w) => [[`${w}Light0PosX`, 40000], [`${w}Light0PosY`, 60000], [`${w}Light0PosZ`, 50000], ...['R', 'G', 'B'].flatMap((c) => [[`${w}Light0Color${c}`, 170], [`${w}Light1Color${c}`, 40], [`${w}Ambient${c}`, 100]]), [`${w}AmbientA`, 110], [`${w}Alpha2`, 180], [`${w}Light0FollowCamera`, 1]]));
export class LightTable {
  constructor() { this.uniform = { value: null }; this.set([]); }
  set(rows) {
    const list = rows.length ? rows : [PLAIN], h = list.length * 4, d = new Float32Array(h * 5 * 4);
    list.forEach((row, i) => LIGHT_KINDS.forEach((who, k) => {
      const at = (i * 4 + k) * 20, put = (x, ...v) => d.set(v, at + x * 4);
      // A third light at the camera only fills the alpha: materials turn it into bright edges.
      for (const n of [0, 1]) { const L = `${who}Light${n}`; put(n * 2, row[`${L}PosX`] || 0, row[`${L}PosY`] || 0, row[`${L}PosZ`] || 0, row[`${L}FollowCamera`] ? 1 : 0); put(n * 2 + 1, byte(row[`${L}ColorR`]), byte(row[`${L}ColorG`]), byte(row[`${L}ColorB`]), n ? 0 : byte(row[`${who}Alpha2`])); }
      put(4, byte(row[`${who}AmbientR`]), byte(row[`${who}AmbientG`]), byte(row[`${who}AmbientB`]), byte(row[`${who}AmbientA`]));
    }));
    const old = this.uniform.value;
    if (old && old.image.height === h) { old.image.data.set(d); old.needsUpdate = true; return; }
    old?.dispose(); const t = new THREE.DataTexture(d, 5, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.uniform.value = t;
  }
  dispose() { this.uniform.value?.dispose(); }
}

/** textures: THREE.Texture per texture of the model. shape: which arrays the mesh has. */
export function makeTEV(mat, { textures, shape, pose, lights, kind = 'Strong', billboard = 0 }) {
  const uvs = shape.uvs.map((u, i) => (u ? i : -1)).filter((i) => i >= 0), hasColor = shape.colors.map(Boolean), hasNormal = !!shape.normal;
  const maps = new Map();
  for (const o of mat.orders) { const no = o && o.map < 8 ? mat.texNo[o.map] : null; if (no !== null && no !== undefined && textures[no]) maps.set(o.map, no); }
  const channel = (i) => {
    const part = (c, comp) => {
      if (!c) return comp === 'rgb' ? 'vec3(1.0)' : '1.0';
      const vertex = hasColor[i] ? `aColor${i}` : hasColor[0] ? 'aColor0' : 'vec4(1.0)', base = c.matVertex ? `${vertex}.${comp}` : `uMat[${i}].${comp}`;
      if (!c.lit) return base;
      const amb = c.ambVertex ? `${vertex}.${comp}` : `lAmb.${comp}`;
      const facing = (to) => { const nl = `dot(N, normalize(${to}))`; return c.diffuse === 0 ? '1.0' : c.diffuse === 2 ? `max(${nl}, 0.0)` : nl; };
      const lit = comp === 'rgb' ? [0, 1].filter((k) => c.lights >> k & 1).map((k) => `lCol${k} * ${facing(`lPos${k} - P`)}`) : c.lights & 4 ? [`lEdge * ${facing('-P')}`] : [];
      return `${base} * clamp(${[amb, ...lit].join(' + ')}, 0.0, 1.0)`;
    };
    return `vec4(${part(mat.chans[i * 2], 'rgb')}, ${part(mat.chans[i * 2 + 1], 'a')})`;
  };

  const vs = ['#include <common>', '#include <logdepthbuf_pars_vertex>', 'attribute float aMtx;', 'attribute float iSel;', 'uniform highp sampler2D uPose;', 'attribute float iLight;', 'uniform vec4 uMat[2]; uniform highp sampler2D uLights; uniform int uWho;', 'uniform mat3 uTexMtx[10]; uniform mat4 uEffect[10];', 'varying vec4 vRas0; varying vec4 vRas1; varying float vSel; varying float vRim;'];
  for (const u of uvs) vs.push(`attribute vec2 aUv${u};`);
  hasColor.forEach((h, i) => h && vs.push(`attribute vec4 aColor${i};`));
  mat.texGens.forEach((_, i) => vs.push(`varying vec3 vTc${i};`));
  vs.push('void main() {', 'ivec2 at = ivec2(0, int(aMtx + 0.5));', 'mat4 J = transpose(mat4(texelFetch(uPose, at, 0), texelFetch(uPose, at + ivec2(1, 0), 0), texelFetch(uPose, at + ivec2(2, 0), 0), vec4(0.0, 0.0, 0.0, 1.0)));',
    'mat4 M = modelMatrix;', '#ifdef USE_INSTANCING', 'M = M * instanceMatrix;', '#endif', 'mat4 W = M * J;', 'vec4 world = W * vec4(position, 1.0);', 'vec4 mvPosition = viewMatrix * world;');
  if (billboard) vs.push('vec4 centre = viewMatrix * W[3]; vec3 grow = vec3(length(W[0].xyz), length(W[1].xyz), length(W[2].xyz));',
    billboard === 2 ? 'vec3 up = normalize((viewMatrix * vec4(W[1].xyz, 0.0)).xyz); vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0))); mvPosition = vec4(centre.xyz + side * position.x * grow.x + up * position.y * grow.y + cross(side, up) * position.z * grow.z, 1.0);' : 'mvPosition = vec4(centre.xyz + position * grow, 1.0);');
  vs.push('gl_Position = projectionMatrix * mvPosition;', '#include <logdepthbuf_vertex>', `vec3 nWorld = ${hasNormal ? 'normalize(transpose(inverse(mat3(W))) * normal)' : 'vec3(0.0, 1.0, 0.0)'};`,
    `vec3 N = normalize((viewMatrix * vec4(nWorld, 0.0)).xyz); vec3 P = mvPosition.xyz; vec3 V = normalize(length(P) > 1e-4 ? -P : vec3(0.0, 0.0, 1.0)); vSel = iSel; vRim = ${hasNormal ? 'pow(max(1e-4, 1.0 - abs(dot(N, V))), 1.6)' : '0.0'};`,
    'int li = int(iLight + 0.5) * 4 + uWho; vec4 l0 = texelFetch(uLights, ivec2(0, li), 0), l1 = texelFetch(uLights, ivec2(1, li), 0), l2 = texelFetch(uLights, ivec2(2, li), 0), l3 = texelFetch(uLights, ivec2(3, li), 0), lAmb = texelFetch(uLights, ivec2(4, li), 0);',
    'vec3 lPos0 = l0.w > 0.5 ? l0.xyz : (viewMatrix * vec4(l0.xyz, 1.0)).xyz, lPos1 = l2.w > 0.5 ? l2.xyz : (viewMatrix * vec4(l2.xyz, 1.0)).xyz, lCol0 = l1.rgb, lCol1 = l3.rgb; float lEdge = l1.a;',
    `vRas0 = ${channel(0)};`, `vRas1 = ${channel(1)};`);
  mat.texGens.forEach((g, i) => {
    if (!g) { vs.push(`vTc${i} = vec3(0.0, 0.0, 1.0);`); return; }
    const mi = g.mtx >= 30 && g.mtx < 60 ? ((g.mtx - 30) / 3) | 0 : -1, info = mi >= 0 ? mat.texMtx[mi] : null, mode = info?.mode ?? 0;
    let src;
    if (g.type === 10) { vs.push(`vTc${i} = vec3(vRas${g.src === 20 ? 1 : 0}.rg, 1.0);`); return; }
    if (g.src === 0) src = 'vec3(world.xyz)';
    else if (g.src === 1) src = 'N';
    else if (g.src >= 4 && g.src <= 11) src = uvs.includes(g.src - 4) ? `vec3(aUv${g.src - 4}, 1.0)` : 'vec3(0.0, 0.0, 1.0)';
    else src = 'vec3(0.0, 0.0, 1.0)';
    if (info && [1, 4, 5, 6, 7, 10, 11].includes(mode)) vs.push(`vTc${i} = uTexMtx[${mi}] * vec3(N.xy * vec2(0.5, -0.5) + 0.5, 1.0);`);
    else if (info && (mode === 2 || mode === 8)) vs.push(`{ vec4 e = uEffect[${mi}] * vec4(world.xyz, 1.0); vTc${i} = uTexMtx[${mi}] * vec3(e.xy * vec2(0.5, -0.5) + 0.5 * e.z, e.z); }`);
    else if (info && (mode === 3 || mode === 9)) vs.push(`vTc${i} = uTexMtx[${mi}] * vec3(gl_Position.xy * vec2(0.5, -0.5) + 0.5 * gl_Position.w, gl_Position.w);`);
    else vs.push(info ? `vTc${i} = uTexMtx[${mi}] * vec3((${src}).xy, 1.0);` : `vTc${i} = vec3((${src}).xy, 1.0);`);
  });
  vs.push('}');

  const fs = ['#include <common>', '#include <logdepthbuf_pars_fragment>', 'uniform vec4 uRegs[4]; uniform vec4 uKonst[4]; uniform float uFade; uniform vec3 uTint; varying vec4 vRas0; varying vec4 vRas1; varying float vSel; varying float vRim;', LOW8];
  for (const k of maps.keys()) fs.push(`uniform sampler2D uTex${k};`);
  mat.texGens.forEach((_, i) => fs.push(`varying vec3 vTc${i};`));
  fs.push('void main() {', '#include <logdepthbuf_fragment>', 'vec4 c0 = uRegs[0], c1 = uRegs[1], c2 = uRegs[2], prev = uRegs[3], tex = vec4(1.0), ras = vec4(1.0); vec3 konstC, cmpA, cmpB; float konstA;');
  mat.stages.forEach((s, i) => {
    if (!s) return;
    const o = mat.orders[i], sw = mat.swaps[i] || { ras: 0, tex: 0 };
    const sampled = o && maps.has(o.map) && o.coord < mat.texGens.length;
    fs.push(`tex = ${sampled ? `texture2D(uTex${o.map}, vTc${o.coord}.xy / vTc${o.coord}.z).${swizzle(mat.swapTables[sw.tex])}` : 'vec4(1.0)'};`);
    fs.push(`ras = ${o && (o.chan === 4 || o.chan === 0 || o.chan === 2) ? 'vRas0' : o && (o.chan === 5 || o.chan === 1 || o.chan === 3) ? 'vRas1' : 'vec4(0.0)'}.${swizzle(mat.swapTables[sw.ras])};`);
    fs.push(`konstC = ${konstColor(mat.kColorSel[i])}; konstA = ${konstAlpha(mat.kAlphaSel[i])};`);
    if (s.aop >= 8 && s.aop < 14) fs.push(`cmpA = ${COLOR_IN[s.ci[0]]}; cmpB = ${COLOR_IN[s.ci[1]]};`);
    fs.push(`{ vec3 rc = ${combine(COLOR_IN, s.ci, s.cop, s.cbias, s.cscale, s.cclamp, false)}; float ra = ${combine(ALPHA_IN, s.ai, s.aop, s.abias, s.ascale, s.aclamp, true)}; ${REG[s.creg & 3]}.rgb = rc; ${REG[s.areg & 3]}.a = ra; }`);
  });
  if (!mat.stages.length) fs.push('prev = vRas0;');
  fs.push('prev = vec4(fract8(prev.rgb), fract8(prev.a));');
  const at = mat.alphaTest;
  if (at && !(at.comp0 === 7 && at.comp1 === 7)) fs.push(`if (!((${test(at.comp0, at.ref0)}) ${['&&', '||', '!=', '=='][at.op] || '&&'} (${test(at.comp1, at.ref1)}))) discard;`);
  const blends = mat.blend?.type === 1, additive = blends && mat.blend.dst === 1;
  fs.push(
    'vec3 shown = prev.rgb;',
    'if (vSel > 0.5) {',
    '  bool sel = vSel > 1.5;',
    '  float same = 1.0 - smoothstep(0.18, 0.58, distance(prev.rgb, uTint));',
    `  float k = ${additive ? 'clamp(max(prev.r, max(prev.g, prev.b)) * 2.0, 0.0, 1.0)' : '1.0'};`,
    '  vec3 tint = mix(uTint, vec3(1.0, 0.97, 0.90), same);',
    '  vec3 rim = mix(vec3(1.0, 0.90, 0.55), vec3(0.28, 0.82, 1.0), same);',
    '  shown = mix(prev.rgb, tint, (sel ? (0.42 + 0.16 * same) : (0.22 + 0.08 * same)) * k);',
    '  shown = mix(shown, rim, (sel ? 0.85 : 0.55) * vRim * k);',
    '}',
    `gl_FragColor = vec4(shown, ${blends ? 'prev.a * uFade' : 'uFade'});`,
    '}',
  );

  const texMtx = mat.texMtx.map((t) => (t ? setTexMatrix(new THREE.Matrix3(), t) : new THREE.Matrix3()));
  const v4 = (c, d = [1, 1, 1, 1]) => new THREE.Vector4(...(c || d));
  const uniforms = {
    uPose: { value: pose }, uMat: { value: [v4(mat.matColor[0]), v4(mat.matColor[1])] }, uLights: lights.uniform, uWho: { value: LIGHT_KINDS.indexOf(kind) },
    uTexMtx: { value: texMtx }, uEffect: { value: mat.texMtx.map((t) => (t ? new THREE.Matrix4().set(...t.effect) : new THREE.Matrix4())) },
    uRegs: { value: mat.regs.map((c) => v4(c)) }, uKonst: { value: mat.konst.map((c) => v4(c)) }, uFade: { value: 1 }, uTint: { value: new THREE.Color(1, 0.62, 0.15) },
  };
  for (const [k, no] of maps) uniforms[`uTex${k}`] = { value: textures[no] };
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: vs.join('\n'), fragmentShader: fs.join('\n') });
  m.name = mat.name;
  // The console calls clockwise triangles the front ones, Three.js the others.
  m.side = mat.cull === 0 ? THREE.DoubleSide : mat.cull === 1 ? THREE.FrontSide : THREE.BackSide;
  m.visible = mat.cull !== 3;
  m.transparent = mat.mode === 4 || (blends && !mat.z.write);
  if (blends) { m.blending = THREE.CustomBlending; m.blendSrc = SRC[mat.blend.src] ?? THREE.SrcAlphaFactor; m.blendDst = DST[mat.blend.dst] ?? THREE.OneMinusSrcAlphaFactor; }
  else if (mat.blend?.type === 3) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.ReverseSubtractEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.transparent = true; }
  m.depthTest = mat.z.test; m.depthWrite = mat.z.write; m.depthFunc = DEPTH[mat.z.func] ?? THREE.LessEqualDepth;
  m.onBeforeRender = () => { m.uniformsNeedUpdate = true; };
  m.userData = { mat, texMtx, maps };
  return m;
}
