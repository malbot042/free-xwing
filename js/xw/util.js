// Utilities from xwing: math, noise, polygons and saved preferences.
// ---------- utilidades ----------
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const rand = (a, b) => a + Math.random() * (b - a);
export const rint = (a, b) => Math.floor(rand(a, b + 1));
export const pick = a => a[Math.random() * a.length | 0];
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);
export const turnTo = (a, t, d) => { const df = wrap(t - a); return Math.abs(df) <= d ? t : a + Math.sign(df) * d; };
export function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function hash(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi + s * 31, yi), b = hash(xi + 1 + s * 31, yi), c = hash(xi + s * 31, yi + 1), d = hash(xi + 1 + s * 31, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, s, oct = 3) { let v = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2; } return v / n; }
// distancia de un punto a un segmento (para disparos rápidos sin atravesar)
export function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = clamp(t, 0, 1); return Math.hypot(px - ax - dx * t, py - ay - dy * t); }
// polígonos (naves capitales): punto dentro y empuje hacia fuera
export function polyIn(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
export function polyNearest(poly, x, y) {
  let best = 1e9, bx = 0, by = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [cx, cy] = poly[i], dx = cx - ax, dy = cy - ay, l = dx * dx + dy * dy;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1), qx = ax + dx * t, qy = ay + dy * t, d = Math.hypot(x - qx, y - qy);
    if (d < best) { best = d; bx = qx; by = qy; }
  }
  return { d: best, x: bx, y: by };
}
export const store = {
  get(k, d) { try { const v = localStorage.getItem('fxw_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('fxw_' + k, JSON.stringify(v)); } catch (e) { } },
};

