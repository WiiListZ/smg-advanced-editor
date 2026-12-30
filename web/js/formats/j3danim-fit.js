// Movements given picture by picture, as other programs write them, made into the few keys the game wants.
const TURN = Math.PI * 2;
/**
 * A track (see parseAnim) through a row of values, one for each frame, that is never further from them than `near`.
 * angle: the values are angles, so a whole turn more or less is the same place.
 */
export function fitTrack(values, near, { loop = false, angle = false } = {}) {
  const n = values.length - 1; let lo = Infinity, hi = -Infinity; for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; } if (n < 1 || hi - lo <= near) return { const: values[0] };
  let apart = values[n] - values[0]; if (angle) apart -= Math.round(apart / TURN) * TURN; const round = loop && n > 2 && Math.abs(apart) <= near, slope = (i) => (i > 0 && i < n ? (values[i + 1] - values[i - 1]) / 2 : round ? (values[1] - values[0] + values[n] - values[n - 1]) / 2 : i ? values[n] - values[n - 1] : values[1] - values[0]);
  const at = new Set([0, n]), open = [[0, n]];
  while (open.length) {
    const [a, b] = open.pop(), len = b - a; if (len < 2) continue; const p = values[a], q = values[b], u = slope(a) * len, w = slope(b) * len; let worst = near, where = -1;
    for (let i = a + 1; i < b; i++) { const x = (i - a) / len, x2 = x * x, x3 = x2 * x, e = Math.abs((2 * x3 - 3 * x2 + 1) * p + (x3 - 2 * x2 + x) * u + (3 * x2 - 2 * x3) * q + (x3 - x2) * w - values[i]); if (e > worst) { worst = e; where = i; } }
    if (where > 0) { at.add(where); open.push([a, where], [where, b]); }
  }
  return { keys: [...at].sort((a, b) => a - b).map((i) => [i, values[i], slope(i), slope(i)]) };
}
/** The same turn written so that it is as near as it can be to the one before: x, y, z one after the other, as the game does. */
export function nearAngles([x, y, z], last) {
  if (!last) return [x, y, z]; const to = (v, w) => v + Math.round((w - v) / TURN) * TURN, far = (e) => Math.abs(e[0] - last[0]) + Math.abs(e[1] - last[1]) + Math.abs(e[2] - last[2]);
  const one = [to(x, last[0]), to(y, last[1]), to(z, last[2])], two = [to(x + Math.PI, last[0]), to(Math.PI - y, last[1]), to(z + Math.PI, last[2])]; return far(two) < far(one) ? two : one;
}
