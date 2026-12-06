const CHUNK = 1024;
const BIOME_BONUS = [0, 1, 3, 5];
const BIOME_SHADOWS = [1, 2, 2, 3];
const BIOMES = [
  { name: "Луг", sky: ["#05041a", "#0b0a2e", "#161244", "#0e2f4a"], tint: "#9dff3f", g1: "#1d5a66", g2: "#123a4f", spark: "#9dff3f", dark: 0.7, decor: "grass" },
  { name: "Туманная низина", sky: ["#04061f", "#0a1030", "#12224a", "#0d3350"], tint: "#3fd8ff", g1: "#17506b", g2: "#0f3350", spark: "#7fe9ff", dark: 0.76, decor: "reed" },
  { name: "Кристальное поле", sky: ["#0a0420", "#170a35", "#241056", "#3a1160"], tint: "#ff4fd8", g1: "#4a2170", g2: "#2c1250", spark: "#ff8ae8", dark: 0.72, decor: "crystal" },
  { name: "Тёмная чаща", sky: ["#08030f", "#12061c", "#1c0a2a", "#2a0d24"], tint: "#ff5470", g1: "#3a1030", g2: "#220a20", spark: "#ffb703", dark: 0.86, decor: "thorn" }
];
const RELICS = [
  { name: "Вихрь", glyph: "◎", color: "#9dff3f", dur: 12000, desc: "магнит ×3" },
  { name: "Щит", glyph: "❖", color: "#3fd8ff", dur: 10000, desc: "тени не страшны" },
  { name: "Резонанс", glyph: "≋", color: "#ff4fd8", dur: 12000, desc: "поток и искры ×2" }
];
function hash32(a) { a = a | 0; a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); return (a ^ (a >>> 16)) >>> 0; }
function seedOf(str) { let h = 2166136261 | 0; const s = String(str || "main"); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return hash32(h) | 0; }
function chunkSeed(seed, cx, cy) { return hash32(hash32(seed) ^ Math.imul(cx, 0x27d4eb2d) ^ Math.imul(cy, 0x165667b1)) | 0; }
function mulberry32(a) { return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const World = {
  seed: seedOf("main"),
  cache: new Map(),
  limit: 300,
  setSeed(s) { const v = int(s, this.seed); if (v !== this.seed) { this.seed = v; this.cache.clear(); } },
  reset() { this.cache.clear(); },
  chunk(cx, cy) {
    cx = clampInt(cx); cy = clampInt(cy);
    const k = cx + ":" + cy;
    const hit = this.cache.get(k);
    if (hit) { this.cache.delete(k); this.cache.set(k, hit); return hit; }
    const rng = mulberry32(chunkSeed(this.seed, cx, cy));
    const origin = cx === 0 && cy === 0;
    let biome = Math.floor(rng() * 4);
    if (origin) biome = 0;
    let hasBeacon = rng() < 0.38;
    let bx = 0, by = 0;
    if (hasBeacon) { bx = 180 + rng() * 664; by = 180 + rng() * 664; }
    if (origin) { hasBeacon = true; bx = 512; by = 512; }
    const sparkCount = 6 + Math.floor(rng() * 9);
    const sparks = [];
    for (let i = 0; i < sparkCount; i++) sparks.push({ id: cx + ":" + cy + ":" + i, x: cx * CHUNK + 60 + rng() * 904, y: cy * CHUNK + 60 + rng() * 904, ph: rng() * 6.283, pending: false });
    let relic = null;
    if (rng() < 0.14) relic = { id: "r" + cx + ":" + cy, x: cx * CHUNK + 120 + rng() * 784, y: cy * CHUNK + 120 + rng() * 784, kind: Math.floor(rng() * 3) };
    let shadowCount = Math.floor(rng() * (BIOME_SHADOWS[biome] + 1));
    if (origin) shadowCount = 0;
    const shadows = [];
    for (let i = 0; i < shadowCount; i++) shadows.push({ id: "s" + cx + ":" + cy + ":" + i, ox: cx * CHUNK + 150 + rng() * 724, oy: cy * CHUNK + 150 + rng() * 724, rad: 80 + rng() * 220, spd: 0.15 + rng() * 0.35, ph: rng() * 6.283 });
    const ring = Math.max(Math.abs(cx), Math.abs(cy));
    const cap = origin ? 100 : 120 + 40 * Math.min(ring, 12);
    const B = BIOMES[biome];
    const decor = [];
    const grassN = biome === 3 ? 14 : 24;
    for (let i = 0; i < grassN; i++) decor.push({ t: B.decor, x: cx * CHUNK + rng() * CHUNK, y: cy * CHUNK + rng() * CHUNK, h: 12 + rng() * 20, ph: rng() * 6.283, c: rng() < 0.5 ? B.g1 : B.g2, s: 0.7 + rng() * 0.8 });
    for (let i = 0; i < 4; i++) decor.push({ t: "mush", x: cx * CHUNK + rng() * CHUNK, y: cy * CHUNK + rng() * CHUNK, h: 0, ph: rng() * 6.283, c: B.tint, s: 0.7 + rng() * 0.7 });
    const c = { cx, cy, biome, B, ring, cap, beacon: hasBeacon ? { id: cx + ":" + cy, x: cx * CHUNK + bx, y: cy * CHUNK + by, cap } : null, sparks, relic, shadows, decor };
    this.cache.set(k, c);
    while (this.cache.size > this.limit) { const first = this.cache.keys().next().value; if (first === k) break; this.cache.delete(first); }
    return c;
  },
  at(x, y) { return this.chunk(Math.floor(num(x, 0) / CHUNK), Math.floor(num(y, 0) / CHUNK)); },
  beaconById(id) {
    if (typeof id !== "string" || !ID_RE.test(id)) return null;
    const p = id.split(":");
    const c = this.chunk(parseInt(p[0], 10), parseInt(p[1], 10));
    return c.beacon;
  },
  sparkById(id) {
    if (typeof id !== "string" || !SPARK_RE.test(id)) return null;
    const p = id.split(":");
    const c = this.chunk(parseInt(p[0], 10), parseInt(p[1], 10));
    return c.sparks[parseInt(p[2], 10)] || null;
  },
  relicById(id) {
    if (typeof id !== "string" || !RELIC_RE.test(id)) return null;
    const p = id.slice(1).split(":");
    return this.chunk(parseInt(p[0], 10), parseInt(p[1], 10)).relic;
  },
  shadowPos(s, t) { return { x: s.ox + Math.cos(t * s.spd + s.ph) * s.rad, y: s.oy + Math.sin(t * s.spd * 1.3 + s.ph * 1.7) * s.rad * 0.7 }; }
};
function clampInt(v) { const n = int(v, 0); return n > 200000 ? 200000 : n < -200000 ? -200000 : n; }
