"use strict";

/* ============================================================
   Utilidades
   ============================================================ */
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DPR = Math.min(window.devicePixelRatio || 1, 2);

// sorteio com semente: o buquê sai sempre igual
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================
   Flores em 3D
   Cada pétala é uma pequena malha curva, iluminada e projetada.
   "o" vai de 0 (botão fechado) a 1 (flor aberta).
   ============================================================ */
const LIGHT = [-0.43, 0.62, 0.66];
const SHADE = [0.46, 0.26, 0.38];

function makeView(tilt, turn) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(turn), sr = Math.sin(turn);
  return (x, y, z) => {
    const y1 = y * ct + z * st;
    return [x * cr + y1 * sr, -x * sr + y1 * cr, -y * st + z * ct];
  };
}

function addPetal(items, view, p, nS, nU) {
  const rows = [];
  const cp = Math.cos(p.phi), sp = Math.sin(p.phi);
  let r = p.r0 || 0, z = p.z0 || 0;
  for (let i = 0; i <= nS; i++) {
    const s = i / nS;
    if (i) {
      const m = p.angle((i - 0.5) / nS);
      r += (Math.sin(m) * p.len) / nS;
      z += (Math.cos(m) * p.len) / nS;
    }
    const a = p.angle(s), w = p.width(s), rho = Math.max(0.03, p.bend(r, s));
    const row = [];
    for (let j = 0; j <= nU; j++) {
      const u = -1 + (2 * j) / nU;
      const g = clamp((u * w) / rho, -2.7, 2.7);
      const side = rho * Math.sin(g);
      const lift = rho * (1 - Math.cos(g)) + (p.ruffle || 0) * u * u * Math.sin(s * 15 + p.phi * 7 + u);
      const R = r - Math.cos(a) * lift, Z = z + Math.sin(a) * lift;
      row.push(view(R * cp - side * sp, R * sp + side * cp, Z));
    }
    rows.push(row);
  }
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nU; j++) {
      const A = rows[i][j], B = rows[i][j + 1], C = rows[i + 1][j + 1], D = rows[i + 1][j];
      const ax = C[0] - A[0], ay = C[1] - A[1], az = C[2] - A[2];
      const bx = D[0] - B[0], by = D[1] - B[1], bz = D[2] - B[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const n = Math.hypot(nx, ny, nz) || 1, f = (nz < 0 ? -1 : 1) / n;
      const lit = Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) * f);
      const s = (i + 0.5) / nS, u = -1 + (2 * (j + 0.5)) / nU;
      const v = clamp((0.34 + 0.8 * lit) * lerp(p.dark || 0.55, 1, clamp(s * 2.1)), 0, 1.08);
      const c = p.color(s, u), sh = Math.pow(lit, 10) * 16;
      items.push({
        d: (A[2] + B[2] + C[2] + D[2]) / 4,
        q: [A, B, C, D],
        c: rgb([0, 1, 2].map((k) => Math.min(255, c[k] * lerp((p.shade || SHADE)[k], 1, v) + sh))),
      });
    }
  }
  return rows;
}

function lily(o, hi, view, pal, rnd) {
  const items = [];
  const e = smooth(o);
  for (let k = 0; k < 6; k++) {
    const inner = k % 2, W = inner ? 0.27 : 0.19, wob = (rnd() - 0.5) * 12, curl = 84 + rnd() * 16;
    const rows = addPetal(items, view, {
      phi: rad(k * 60 + wob * 0.5),
      len: lerp(0.8, 1, e), r0: 0.03, z0: inner ? 0.02 : 0, dark: 0.5,
      angle: (s) => rad(lerp(13 * (1 - 2.1 * s), 24 + wob * 0.4 + curl * s, e)),
      width: (s) => W * 2.45 * Math.pow(s, 0.6) * Math.pow(1 - s, 0.7) + 0.035 * (1 - s),
      bend: (r) => lerp(Math.max(r, 0.07) * 1.05, 0.42, e),
      ruffle: 0.028 * e,
      color: (s, u) => {
        const stripe = Math.pow(1 - Math.abs(u), 1.3) * Math.sin(Math.PI * clamp(s * 1.02)) * pal.stripe;
        let c = mix(pal.edge, pal.mid, stripe);
        if (Math.abs(u) < 0.13) c = mix(c, pal.mid, 0.35 * (1 - s));
        c = mix(c, pal.throat, clamp(1 - s * 4.2) * 0.85);
        return mix(c, [176, 196, 128], (1 - e) * 0.55 * (1 - s));
      },
    }, hi ? 36 : 9, hi ? 18 : 6);
    const nS = rows.length - 1, nU = rows[0].length - 1;
    for (let n = 0; n < 16; n++) {
      const i = Math.round(lerp(0.2, 0.58, rnd()) * nS), j = Math.round(lerp(0.22, 0.78, rnd()) * nU), size = 0.007 + rnd() * 0.007;
      if (e > 0.6 && pal.spots) items.push({ d: rows[i][j][2] + 0.03, p: rows[i][j], r: size, c: rgb(pal.spots, 0.75) });
    }
  }
  if (e > 0.3) {
    const g = clamp((e - 0.3) / 0.7);
    for (let k = 0; k < 7; k++) {
      const pist = k === 6, ph = rad(k * 60 + 30), spread = pist ? 0.05 : 0.3, L = (pist ? 0.72 : 0.6) * lerp(0.6, 1, g), line = [];
      for (let i = 0; i <= 8; i++) {
        const s = i / 8, R = spread * Math.pow(s, 1.4) * g;
        line.push(view(R * Math.cos(ph), R * Math.sin(ph), 0.05 + L * s));
      }
      const tip = line[8];
      items.push({ d: (line[4][2] + tip[2]) / 2 + 0.12, l: line, w: pist ? 0.03 : 0.018, c: pist ? "#b9cf86" : "#dfe6b4" });
      items.push({ d: tip[2] + 0.16, p: tip, r: pist ? 0.036 : 0.045, e: pist ? 1 : 0.42, a: k * 1.1, c: pist ? "#8fae5c" : "#a34a1c" });
    }
  }
  return items;
}

function tulip(o, hi, view, pal, rnd) {
  const items = [];
  const e = smooth(o);
  for (let k = 0; k < 6; k++) {
    const inner = k % 2, wob = (rnd() - 0.5) * 7;
    addPetal(items, view, {
      phi: rad(k * 60 + 30 + wob), len: inner ? 0.98 : 1, r0: inner ? 0.015 : 0.035, dark: 0.6,
      angle: (s) => rad(82 * Math.exp(-s * 5.2) + lerp(-13, 2 + wob * 0.5, e) * Math.min(1, s * 3) + 12 * e * Math.pow(s, 4)),
      width: (s) => 0.4 * 2.05 * Math.pow(s, 0.45) * Math.pow(1 - s, 0.6),
      bend: (r) => r * 1.14 + 0.02,
      ruffle: 0.012 * e,
      color: (s, u) => {
        let c = mix(pal.mid, pal.edge, Math.pow(Math.abs(u), 2.4) * 0.75 + Math.pow(s, 5) * 0.3);
        c = mix(c, pal.deep, (0.5 + 0.5 * Math.sin(u * 13 + s)) * 0.16 + (Math.abs(u) < 0.1 ? 0.18 : 0));
        c = mix(c, pal.base, clamp(1 - s * 6) * 0.8);
        return mix(c, [128, 160, 84], (1 - e) * 0.6 * (1 - s));
      },
    }, hi ? 36 : 9, hi ? 22 : 6);
  }
  return items;
}

function gerbera(o, hi, view, pal, rnd) {
  const items = [];
  const e = smooth(o);
  const rings = [
    { n: 21, len: 1, r0: 0.17, z: 0, a: 82, W: 0.118, m: 0 },
    { n: 19, len: 0.82, r0: 0.17, z: 0.035, a: 70, W: 0.105, m: 0.25 },
    { n: 20, len: 0.34, r0: 0.2, z: 0.06, a: 50, W: 0.05, m: 0.55 },
  ];
  rings.forEach((g, ri) => {
    for (let k = 0; k < g.n; k++) {
      const j1 = rnd() - 0.5, j2 = rnd() - 0.5, tone = (rnd() - 0.5) * 0.24;
      addPetal(items, view, {
        phi: ((k + j1 * 0.35) / g.n) * TAU + ri * 0.4,
        len: g.len * lerp(0.4, 1 + j2 * 0.1, e), r0: g.r0 * lerp(0.75, 1, e), z0: g.z, dark: 0.42, shade: pal.shade,
        angle: (s) => rad(lerp(-4 + ri * 2, g.a + j2 * 12 + 16 * s, clamp(e * 1.15 - ri * 0.05))),
        width: (s) => g.W * (0.45 + 0.55 * Math.pow(s, 0.6)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 6))),
        bend: () => 0.16,
        color: (s, u) => {
          let c = mix(pal.mid, pal.edge, clamp(s * 0.9 + tone));
          c = mix(c, pal.deep, Math.abs(u) < 0.3 ? 0.16 : 0);
          return mix(mix(c, pal.deep, g.m * 0.5), [140, 165, 92], (1 - e) * 0.5);
        },
      }, hi ? 12 : 5, hi ? 5 : 2);
    }
  });
  const N = hi ? 230 : 80;
  for (let i = 0; i < N; i++) {
    const f = Math.sqrt((i + 0.5) / N), a = i * 2.39996, R = 0.215 * f;
    const p = view(R * Math.cos(a), R * Math.sin(a), 0.1 + 0.05 * (1 - f * f) + (f > 0.72 ? 0.03 : 0));
    const c = f > 0.72 ? mix(pal.disc, [255, 236, 170], rnd() * 0.6) : mix([52, 32, 22], [128, 92, 40], rnd() * 0.7 + f * 0.2);
    items.push({ d: p[2] + 0.05, p, r: (hi ? 0.0125 : 0.021) * (f > 0.72 ? 1.25 : 1), c: rgb(c) });
  }
  return items;
}

function paint(ctx, items, R) {
  items.sort((a, b) => a.d - b.d);
  ctx.lineJoin = ctx.lineCap = "round";
  for (const it of items) {
    ctx.fillStyle = ctx.strokeStyle = it.c;
    ctx.beginPath();
    if (it.q) {
      const q = it.q;
      ctx.moveTo(q[0][0] * R, -q[0][1] * R);
      for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0] * R, -q[i][1] * R);
      ctx.closePath();
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
    } else if (it.l) {
      it.l.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p[0] * R, -p[1] * R));
      ctx.lineWidth = it.w * R;
      ctx.stroke();
    } else {
      ctx.ellipse(it.p[0] * R, -it.p[1] * R, it.r * R * (it.e ? 1.25 : 1), it.r * R * (it.e || 1), it.a || 0, 0, TAU);
      ctx.fill();
    }
  }
}

const SPECIES = { lily, tulip, gerbera };
const COLORS = {
  blush:  { edge: [255, 246, 246], mid: [232, 92, 142], throat: [206, 216, 128], spots: [150, 24, 72], stripe: 0.95 },
  snow:   { edge: [255, 253, 246], mid: [250, 226, 176], throat: [190, 208, 116], spots: null, stripe: 0.6 },
  red:    { mid: [214, 24, 44], edge: [246, 82, 78], deep: [140, 6, 30], base: [240, 196, 90], disc: [240, 190, 70] },
  wine:   { mid: [168, 22, 82], edge: [226, 92, 140], deep: [98, 6, 52], base: [240, 214, 170], disc: [240, 190, 70] },
  coral:  { mid: [246, 104, 74], edge: [255, 158, 120], deep: [206, 52, 44], base: [255, 210, 120], disc: [250, 206, 90] },
  pink:   { mid: [232, 48, 118], edge: [255, 128, 172], deep: [168, 18, 82], base: [255, 210, 200], disc: [250, 206, 90] },
  butter: { mid: [255, 196, 48], edge: [255, 234, 128], deep: [224, 134, 20], base: [255, 230, 150], disc: [250, 214, 110], shade: [0.84, 0.6, 0.3] },
};

/* ============================================================
   Folhagens (desenhadas de baixo para cima, a partir de 0,0)
   ============================================================ */
const FOLIAGE = {
  leaf(c, L, rnd) {
    const w = L * 0.1, g = c.createLinearGradient(-w, 0, w, 0), k = rnd() * 16;
    g.addColorStop(0, rgb([58 + k, 112 + k, 72])); g.addColorStop(0.48, rgb([44, 92 + k, 58]));
    g.addColorStop(0.52, rgb([28, 66, 44])); g.addColorStop(1, rgb([40, 84 + k, 56]));
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(-w * 0.5, -L * 0.4, -w * 1.7, -L * 0.7, 0, -L);
    c.bezierCurveTo(w * 1.7, -L * 0.7, w * 0.5, -L * 0.4, 0, 0); c.fill();
    c.strokeStyle = "rgba(168,206,160,.45)"; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(0, -L * 0.3); c.lineTo(0, -L * 0.97); c.stroke();
  },
  eucalyptus(c, L, rnd) {
    c.strokeStyle = "#7d6a58"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L); c.stroke();
    for (let y = L * 0.42; y < L; y += lerp(24, 13, y / L)) {
      const size = lerp(25, 7, Math.pow((y - L * 0.42) / (L * 0.58), 1.2));
      for (const s of [-1, 1]) {
        c.save(); c.translate(0, -y); c.rotate(s * (0.95 + rnd() * 0.35));
        const k = rnd() * 30, g = c.createLinearGradient(-size, -size * 2, size, 0);
        g.addColorStop(0, rgb([166 + k, 196 + k, 178 + k])); g.addColorStop(1, rgb([84 + k, 124 + k, 108 + k]));
        c.fillStyle = g;
        c.beginPath(); c.ellipse(0, -size, size * 0.74, size, 0, 0, TAU); c.fill();
        c.strokeStyle = "rgba(232,245,234,.5)"; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -size * 1.7); c.stroke();
        c.restore();
      }
    }
  },
  pine(c, L, rnd) {
    const twig = (len, start, wide) => {
      c.strokeStyle = "#5c4430"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -len); c.stroke();
      for (let y = start; y <= len; y += 2.1) {
        const n = wide * lerp(1, 0.55, (y - start) / (len - start));
        for (const s of [-1, 1]) {
          const a = s * (0.5 + rnd() * 0.5), l = n * (0.75 + rnd() * 0.4), k = rnd();
          c.strokeStyle = k > 0.9 ? "#dcebf0" : rgb([24 + k * 44, 82 + k * 62, 58 + k * 34]);
          c.lineWidth = 1.7;
          c.beginPath(); c.moveTo(0, -y); c.lineTo(Math.sin(a) * l, -y - Math.cos(a) * l); c.stroke();
        }
      }
    };
    twig(L, L * 0.42, 34);
    for (const [f, a, l] of [[0.56, -0.62, 0.27], [0.62, 0.62, 0.25], [0.76, -0.55, 0.16], [0.8, 0.55, 0.14]]) {
      c.save(); c.translate(0, -L * f); c.rotate(a); twig(L * l, 6, 24); c.restore();
    }
  },
  berries(c, L, rnd) {
    const tips = [];
    c.strokeStyle = "#5a3a2a"; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L); c.stroke();
    c.lineWidth = 1.8;
    for (let y = L * 0.55, s = 1; y < L; y += 15, s = -s) {
      const x = s * (13 + rnd() * 17), yy = -y - 12 - rnd() * 12;
      c.beginPath(); c.moveTo(0, -y); c.quadraticCurveTo(x * 0.7, -y - 2, x, yy); c.stroke();
      tips.push([x, yy]);
    }
    tips.push([0, -L]);
    for (const [x, y] of tips) {
      const r = 7 + rnd() * 2.4, g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0.5, x, y, r);
      g.addColorStop(0, "#ff9a94"); g.addColorStop(0.28, "#dd2136"); g.addColorStop(1, "#7a0618");
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  },
  gypsophila(c, L, rnd) {
    const dots = [];
    const branch = (x, y, a, l, n) => {
      const x2 = x + Math.sin(a) * l, y2 = y - Math.cos(a) * l;
      c.lineWidth = 0.7 + n * 0.4;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      if (!n) return dots.push([x2, y2]);
      for (let i = 0; i < 3; i++) branch(lerp(x, x2, 0.6 + i * 0.2), lerp(y, y2, 0.6 + i * 0.2), a + (i - 1) * 0.55 + (rnd() - 0.5) * 0.4, l * (n === 4 ? 0.36 : 0.5 + rnd() * 0.2), n - 1);
    };
    c.strokeStyle = "#8fae86";
    branch(0, 0, 0, L * 0.5, 4);
    for (const [x, y] of dots) {
      c.fillStyle = "rgba(255,255,255,.92)";
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.257) * 2.1, y + Math.sin(i * 1.257) * 2.1, 1.9, 0, TAU); c.fill(); }
      c.fillStyle = "#e6dca8"; c.beginPath(); c.arc(x, y, 1.1, 0, TAU); c.fill();
    }
  },
};

/* ============================================================
   Composição do buquê (desenho de 600 x 840, de trás para a frente)
   ============================================================ */
const BASE = [300, 622];
const F = (type, x, y, R, color, tilt = null, turn = null) => ({ type, x, y, R, color, tilt, turn });
const G = (kind, angle, len) => ({ kind, angle, len });

const ARRANGEMENT = [
  G("eucalyptus", -44, 470), G("eucalyptus", 44, 470), G("eucalyptus", -15, 570), G("eucalyptus", 17, 565),
  G("pine", -30, 520), G("pine", 31, 520), G("pine", 1, 580), G("pine", -56, 375), G("pine", 56, 375),
  G("gypsophila", -23, 560), G("gypsophila", 24, 560), G("gypsophila", -39, 500), G("gypsophila", 39, 500), G("gypsophila", 6, 590),
  G("leaf", -50, 370), G("leaf", 50, 370), G("leaf", -34, 420), G("leaf", 35, 420), G("leaf", -9, 470), G("leaf", 10, 470), G("leaf", -22, 420), G("leaf", 22, 420),
  G("berries", -35, 535), G("berries", 9, 575), G("berries", 36, 530),
  F("tulip", 300, 168, 118, "red"),
  F("tulip", 196, 192, 112, "wine"),
  F("tulip", 404, 192, 112, "wine"),
  F("tulip", 118, 270, 104, "red"),
  F("tulip", 484, 272, 104, "red"),
  G("leaf", -28, 330), G("leaf", 28, 330), G("leaf", 0, 360), G("gypsophila", -10, 440), G("gypsophila", 13, 440),
  F("lily", 246, 236, 100, "blush"),
  F("lily", 368, 240, 100, "snow"),
  F("lily", 142, 350, 92, "snow"),
  F("lily", 462, 354, 92, "blush"),
  G("leaf", -40, 270), G("leaf", 40, 270), G("leaf", -15, 260), G("leaf", 15, 260),
  G("berries", -20, 330), G("berries", 17, 330),
  F("gerbera", 304, 326, 66, "coral"),
  F("gerbera", 208, 402, 60, "pink"),
  F("gerbera", 398, 408, 60, "butter"),
  G("pine", -51, 285), G("pine", 51, 285),
  F("tulip", 116, 432, 78, "red", 1.05, -0.85),
  F("tulip", 486, 434, 78, "wine", 1.05, 0.85),
  G("pine", -10, 215), G("pine", 13, 215),
  F("lily", 304, 448, 80, "blush", 0.35, 0.3),
];

const GROW = 2.6, BLOOM = 3.2;
let bloomEnd = 0;
{
  const rnd = random(24);
  let n = 0;
  for (const it of ARRANGEMENT) {
    it.phase = rnd() * TAU;
    it.seed = (rnd() * 1e6) | 0;
    if (it.type) {
      const dx = it.x - 300, dy = 400 - it.y;
      it.turn ??= Math.atan2(dx, Math.max(60, dy + 40)) * (it.type === "tulip" ? 0.75 : 1);
      it.tilt ??= it.type === "tulip" ? 1.12 : it.type === "lily" ? 0.55 : 0.32;
      it.start = 0.5 + rnd() * 0.5;
      it.open = 2.2 + n++ * 0.27;
      bloomEnd = Math.max(bloomEnd, it.open + BLOOM);
    } else {
      it.start = rnd() * 0.9;
    }
  }
}

const stage = $("stage"), flowersCanvas = $("flowers"), fctx = flowersCanvas.getContext("2d");
const PADX = 120, PADY = 60; // folga para a folhagem que passa do desenho (igual ao CSS)
let K = 1; // pixels por unidade do desenho

function sprite(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return c;
}

function renderFlower(it, o) {
  const hi = o >= 1, half = it.R * 1.32 * K;
  it.img ??= sprite(half * 2, half * 2);
  const c = it.img.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, it.img.width, it.img.height);
  c.translate(half, half);
  const items = SPECIES[it.type](o, hi, makeView(it.tilt, it.turn), COLORS[it.color], random(it.seed));
  paint(c, items, it.R * K);
  it.drawn = o;
}

function setupBouquet() {
  const w = stage.clientWidth;
  K = (w / 600) * DPR;
  flowersCanvas.width = Math.round((600 + PADX * 2) * K);
  flowersCanvas.height = Math.round((840 + PADY) * K);
  for (const it of ARRANGEMENT) {
    it.img = null; it.drawn = -1;
    if (it.kind) {
      it.half = 140;
      it.img = sprite(it.half * 2 * K, (it.len + 45) * K);
      const c = it.img.getContext("2d");
      c.scale(K, K); c.translate(it.half, it.len + 40); c.lineCap = "round";
      FOLIAGE[it.kind](c, it.len, random(it.seed));
    }
  }
}

let frame = 0;
function drawBouquet(time) {
  const c = fctx;
  frame++;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, flowersCanvas.width, flowersCanvas.height);
  ARRANGEMENT.forEach((it, index) => {
    const g = easeOut(clamp((time - it.start) / GROW));
    if (g <= 0) return;
    const sway = still ? 0 : Math.sin(time * 0.95 + it.phase * 0.35) * 0.008 + Math.sin(time * 1.7 + it.phase) * 0.004;
    c.setTransform(K, 0, 0, K, (BASE[0] + PADX) * K, (BASE[1] + PADY) * K);
    c.rotate(sway);
    if (it.kind) {
      c.rotate(rad(it.angle) * lerp(0.6, 1, g));
      c.scale(g, g);
      c.drawImage(it.img, -it.half, -(it.len + 40), it.half * 2, it.len + 45);
      return;
    }
    // haste crescendo
    const hx = it.x - BASE[0], hy = it.y - BASE[1], qx = hx * 0.35, qy = hy * 0.55;
    const x = 2 * (1 - g) * g * qx + g * g * hx, y = 2 * (1 - g) * g * qy + g * g * hy;
    c.lineCap = "round";
    for (const [col, w] of [["#2c5a34", 9], ["#5f9a52", 4]]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(qx * g, qy * g, x, y); c.stroke();
    }
    const o = clamp((time - it.open) / BLOOM);
    if (it.drawn < 0 || (o !== it.drawn && (o === 1 || (frame + index) % 2))) renderFlower(it, o);
    const size = lerp(0.12, 0.5, g) + 0.5 * easeOut(o), h = it.R * 1.32;
    // sombra suave sobre o que está atrás
    const sr = it.R * 1.3 * size, sg = c.createRadialGradient(x, y + 8, sr * 0.3, x, y + 8, sr);
    sg.addColorStop(0, "rgba(6,20,18,.5)"); sg.addColorStop(1, "rgba(6,20,18,0)");
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = sg; c.fillRect(x - sr, y + 8 - sr, sr * 2, sr * 2);
    c.globalCompositeOperation = "source-over";
    c.translate(x, y); c.scale(size, size);
    c.drawImage(it.img, -h, -h, h * 2, h * 2);
  });
}

/* ============================================================
   Céu, colinas e pinheiros
   ============================================================ */
const sky = $("sky"), trees = $("trees"), snowBack = $("snow-back"), snowFront = $("snow-front");
let W = 0, H = 0, stars = [], bulbs = [], litTrees = [], moon = { x: 0, y: 0, r: 0 };

function fir(c, x, base, h, color, snow, lights, rnd) {
  const w = h * 0.5, tiers = 5;
  c.fillStyle = "#2b2430";
  c.fillRect(x - h * 0.025, base - h * 0.08, h * 0.05, h * 0.09);
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, bw = w * lerp(0.5, 0.13, f), by = base - h * lerp(0.06, 0.78, f), ty = by - h * 0.32;
    const edge = (drop) => {
      c.beginPath(); c.moveTo(x, Math.max(ty, base - h));
      c.quadraticCurveTo(x + bw * 0.35, lerp(ty, by, 0.65), x + bw, by - drop);
      for (let k = 1; k <= 6; k++) {
        const px = x + bw - (2 * bw * k) / 6;
        c.quadraticCurveTo(px + bw / 6, by + h * 0.022 - drop * 1.6, px, by - drop);
      }
      c.quadraticCurveTo(x - bw * 0.35, lerp(ty, by, 0.65), x, Math.max(ty, base - h));
      c.fill();
    };
    c.fillStyle = color; edge(0);
    c.fillStyle = snow; edge(h * 0.035);
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x, ty + h * 0.05);
    c.quadraticCurveTo(x + bw * 0.25, lerp(ty, by, 0.7), x + bw * 0.72, by - h * 0.03);
    c.quadraticCurveTo(x, by - h * 0.005, x - bw * 0.88, by - h * 0.028);
    c.quadraticCurveTo(x - bw * 0.3, lerp(ty, by, 0.7), x, ty + h * 0.05); c.fill();
    if (lights) {
      const n = 7 - i;
      for (let k = 0; k < n; k++) {
        const u = lerp(-0.78, 0.78, n > 1 ? k / (n - 1) : 0.5);
        bulbs.push({ x: x + bw * u, y: by - h * 0.035 - Math.cos(u * 1.5) * h * 0.012, r: h * 0.009, c: [[255, 206, 110], [255, 92, 92], [122, 220, 150], [130, 190, 255]][(k + i) % 4], p: rnd() * TAU });
      }
    }
  }
  if (lights) bulbs.push({ x, y: base - h, r: h * 0.024, c: [255, 220, 130], p: 0, star: true });
}

function hill(c, y0, amp, seed, top, bottom) {
  const g = c.createLinearGradient(0, y0 - amp, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
  const y = (x) => y0 + Math.sin(x * 0.0032 + seed) * amp + Math.sin(x * 0.0075 + seed * 2.3) * amp * 0.35;
  for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, y(x));
  c.lineTo(W, H); c.fill();
  return y;
}

function cottage(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const glow = c.createRadialGradient(0, -14, 4, 0, -14, 95);
  glow.addColorStop(0, "rgba(255,190,96,.42)"); glow.addColorStop(1, "rgba(255,190,96,0)");
  c.fillStyle = glow; c.fillRect(-100, -110, 200, 200);
  c.fillStyle = "#4a2f30"; c.fillRect(-34, -36, 68, 40);
  c.fillStyle = "#6e4a42"; c.fillRect(16, -78, 11, 28);
  c.fillStyle = "#eef5ff"; c.fillRect(13, -82, 17, 7);
  c.beginPath(); c.moveTo(-46, -30); c.quadraticCurveTo(-14, -52, 0, -74); c.quadraticCurveTo(14, -52, 46, -30); c.quadraticCurveTo(0, -36, -46, -30); c.fill();
  c.fillStyle = "#ffd27c"; c.fillRect(-26, -24, 14, 14); c.fillRect(12, -24, 14, 14);
  c.fillStyle = "#7f1a26"; c.fillRect(-6, -24, 12, 28);
  c.strokeStyle = "#4a2f30"; c.lineWidth = 1.6; c.beginPath();
  for (const wx of [-19, 19]) { c.moveTo(wx, -24); c.lineTo(wx, -10); c.moveTo(wx - 7, -17); c.lineTo(wx + 7, -17); }
  c.stroke();
  c.restore();
}

function setupScene() {
  W = innerWidth; H = innerHeight;
  for (const cv of [sky, trees, snowBack, snowFront]) { cv.width = W * DPR; cv.height = H * DPR; cv.getContext("2d").setTransform(DPR, 0, 0, DPR, 0, 0); }
  const c = sky.getContext("2d"), rnd = random(7), narrow = W < 700;
  bulbs = [];

  const g = c.createLinearGradient(0, 0, 0, H * 0.85);
  g.addColorStop(0, "#06122a"); g.addColorStop(0.45, "#12305c"); g.addColorStop(0.8, "#3f6491"); g.addColorStop(1, "#8ba6c4");
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  stars = Array.from({ length: Math.min(190, (W * H) / 5200) }, () => ({ x: rnd() * W, y: Math.pow(rnd(), 1.5) * H * 0.62, r: 0.4 + rnd() * 1.1, p: rnd() * TAU }));

  moon = { x: W * (narrow ? 0.8 : 0.83), y: H * (narrow ? 0.115 : 0.19), r: clamp(Math.min(W, H) * 0.075, 30, 74) };
  const halo = c.createRadialGradient(moon.x, moon.y, moon.r * 0.8, moon.x, moon.y, moon.r * 4.6);
  for (const [p, a] of [[0, 0.32], [0.15, 0.2], [0.35, 0.1], [0.6, 0.035]]) halo.addColorStop(p, `rgba(255,240,206,${a})`); halo.addColorStop(1, "rgba(255,240,206,0)");
  c.fillStyle = halo; c.fillRect(0, 0, W, H);
  const mg = c.createRadialGradient(moon.x - moon.r * 0.3, moon.y - moon.r * 0.3, 2, moon.x, moon.y, moon.r);
  mg.addColorStop(0, "#fffaf0"); mg.addColorStop(1, "#ecdcb6");
  c.fillStyle = mg; c.beginPath(); c.arc(moon.x, moon.y, moon.r, 0, TAU); c.fill();
  c.fillStyle = "rgba(196,174,128,.28)";
  for (const [x, y, r] of [[-0.35, -0.2, 0.2], [0.25, 0.3, 0.26], [0.4, -0.35, 0.13], [-0.2, 0.45, 0.12]]) { c.beginPath(); c.arc(moon.x + x * moon.r, moon.y + y * moon.r, r * moon.r, 0, TAU); c.fill(); }

  // três planos de colinas com pinheiros
  const u = clamp(H / 900, 0.6, 1.2);
  let y = hill(c, H * 0.66, 26 * u, 1.2, "#5f82aa", "#6f90b5");
  for (let x = -10; x < W + 20; x += 20 + rnd() * 26) fir(c, x, y(x) + 6, (50 + rnd() * 46) * u, "#36557c", "#7d9cc0", false, rnd);
  y = hill(c, H * 0.75, 22 * u, 3.4, "#a9c0da", "#8eabca");
  if (!narrow) cottage(c, W * 0.25, y(W * 0.25) + 14, 1.15 * u);
  for (let x = 0; x < W + 30; x += 48 + rnd() * 80) {
    if (!narrow && Math.abs(x - W * 0.25) < 75) continue;
    fir(c, x, y(x) + 8, (92 + rnd() * 70) * u, "#1f4258", "#a9c4dc", false, rnd);
  }
  y = hill(c, H * 0.85, 14 * u, 5.1, "#e6effa", "#b9cee6");
  const big = narrow ? (W * 0.46) / u : 330; // no celular, os pinheiros cabem inteiros na largura
  const spots = narrow ? [[0.145, 1], [0.865, 0.9]] : [[0.08, 1.05], [0.17, 0.66], [0.9, 1], [0.81, 0.62]];
  // ficam numa camada só deles, para o duende poder se esconder atrás
  litTrees = spots.map(([fx, s]) => ({ x: W * fx, base: y(W * fx) + 16, h: big * s * u }));
  for (const t of litTrees) fir(trees.getContext("2d"), t.x, t.base, t.h, "#174a3c", "#dbe8f5", true, rnd);
}

/* ============================================================
   Neve e brilhos
   ============================================================ */
let flakesBack = [], flakesFront = [], sparks = [];
function setupSnow() {
  const make = (n, r0, r1, v) => Array.from({ length: n }, () => {
    const d = Math.random();
    return { x: Math.random() * W, y: Math.random() * H, r: lerp(r0, r1, d * d), v: v * lerp(0.6, 1.3, d), p: Math.random() * TAU, a: lerp(0.45, 0.95, d) };
  });
  flakesBack = make(Math.min(210, (W * H) / 5200), 0.8, 3, 42);
  flakesFront = make(W < 700 ? 16 : 30, 2.4, 5.4, 82);
}

function drawFlakes(c, list, dt, time) {
  c.fillStyle = "#fff";
  for (const f of list) {
    if (!still) { f.y += f.v * dt; f.x += Math.sin(time * 0.7 + f.p) * f.v * 0.28 * dt; }
    if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; }
    if (f.x > W + 8) f.x = -8; else if (f.x < -8) f.x = W + 8;
    c.globalAlpha = f.a;
    c.beginPath(); c.arc(f.x, f.y, f.r, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
}

function drawBack(dt, time) {
  const c = snowBack.getContext("2d");
  c.clearRect(0, 0, W, H);
  c.fillStyle = "#fffdf2";
  for (const s of stars) {
    if (Math.hypot(s.x - moon.x, s.y - moon.y) < moon.r * 1.2) continue;
    c.globalAlpha = 0.5 + 0.45 * Math.sin(time * 1.3 + s.p);
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
  }
  for (const b of bulbs) {
    const a = b.star ? 1 : 0.62 + 0.38 * Math.sin(time * 2 + b.p);
    c.fillStyle = rgb(b.c); c.globalAlpha = a * 0.1;
    for (const k of [3.4, 2.5, 1.7]) { c.beginPath(); c.arc(b.x, b.y, b.r * k, 0, TAU); c.fill(); }
    c.globalAlpha = a;
    c.beginPath();
    if (b.star) for (let i = 0; i < 10; i++) { const r = b.r * (i % 2 ? 0.8 : 1.9), t = (i * TAU) / 10 - Math.PI / 2; c.lineTo(b.x + Math.cos(t) * r, b.y + Math.sin(t) * r); }
    else c.arc(b.x, b.y, b.r, 0, TAU);
    c.fill();
  }
  sparks = sparks.filter((s) => (s.life -= dt) > 0);
  c.fillStyle = "#ffe2a0";
  for (const s of sparks) {
    s.y += s.v * dt;
    c.globalAlpha = clamp(s.life / 1.6);
    c.beginPath(); c.arc(s.x, s.y, s.r * clamp(s.life), 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
  drawFlakes(c, flakesBack, dt, time);
}

/* ============================================================
   Papai Noel, trenó e renas (olhando para a direita)
   ============================================================ */
const santa = $("santa");
function reindeer(x, y, lead) {
  const leg = (lx, ly, b, back) => `<g transform="translate(${lx} ${ly})"><g class="leg ${b}"><path d="${back ? "M0 0 Q-7 12 0 20 L-7 38" : "M0 0 Q7 12 3 20 L9 37"}" fill="none" stroke="${b ? "#6b4226" : "#8a5a34"}" stroke-width="6.500" stroke-linecap="round" stroke-linejoin="round"/></g></g>`;
  return `<g transform="translate(${x} ${y})">
    ${leg(36, 56, "b", true)}${leg(86, 54, "b", false)}
    <g fill="none" stroke="#e0c69a" stroke-width="3" stroke-linecap="round">
      <path d="M103 10 C104 0 110 -6 111 -16 M106 -1 C112 -2 117 -6 119 -11"/>
      <path d="M99 11 C96 1 86 -3 84 -15 M92 0 C97 -5 98 -10 97 -17 M87 -7 C81 -7 77 -10 75 -15"/></g>
    <path d="M21 48 C12 46 11 38 14 34 C20 36 25 40 27 44Z" fill="#f3e6d2"/>
    <path d="M22 54 C18 40 34 36 50 39 C64 41 74 39 82 32 C88 26 90 18 95 13 C100 7 109 9 113 15 L122 21 C126 25 122 30 116 29 L106 29 C102 36 101 46 94 55 C87 65 70 65 56 62 C42 66 26 68 22 54Z" fill="#a06a3e"/>
    <path d="M84 34 C90 42 96 44 101 40 C99 48 96 53 92 57 C86 53 83 44 84 34Z" fill="#d8b48a"/>
    <path d="M96 14 C90 12 85 14 82 18 C88 22 94 21 98 18Z" fill="#8a5a34"/>
    <circle cx="108" cy="17" r="2" fill="#1c0f0a"/>
    ${lead ? '<circle cx="123" cy="24" r="11" fill="#ff4a4a" opacity=".35"/><circle cx="123" cy="24" r="5" fill="#ff3b3b"/>' : '<circle cx="123" cy="23" r="3.600" fill="#2a1712"/>'}
    ${leg(30, 57, "", true)}${leg(82, 57, "", false)}
    <path d="M84 31 C88 41 94 45 102 41 M60 40 C57 48 58 56 62 63" fill="none" stroke="#c8203a" stroke-width="4"/>
    <circle cx="92" cy="43" r="3" fill="#ffd166"/>
  </g>`;
}
santa.innerHTML = `<svg viewBox="0 0 640 200">
  <path d="M136 92 C200 116 250 100 306 92 S440 84 580 72" fill="none" stroke="#e7c36a" stroke-width="2.500"/>
  ${reindeer(222, 66, false)}${reindeer(350, 52, false)}${reindeer(478, 38, true)}
  <path d="M20 104 C2 66 26 32 48 30 C46 24 50 19 57 21 C64 19 68 25 64 31 C84 42 92 76 78 106Z" fill="#4c7a4e"/>
  <path d="M48 31 Q56 35 65 31" stroke="#ffd166" stroke-width="4" fill="none"/>
  <g transform="rotate(-14 32 40)"><rect x="16" y="30" width="26" height="24" fill="#e9b949"/><path d="M29 30 V54 M16 42 H42" stroke="#b81631" stroke-width="4"/></g>
  <path d="M74 116 C70 82 80 62 102 61 C124 62 134 84 130 116Z" fill="#cf2138"/>
  <path d="M75 101 H131" stroke="#2a1712" stroke-width="7"/><rect x="97" y="96" width="12" height="10" fill="#ffd166"/>
  <path d="M108 76 C120 86 128 90 142 90" stroke="#a8142a" stroke-width="15" stroke-linecap="round" fill="none"/>
  <path d="M137 83 V98" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="146" cy="91" r="7" fill="#26402f"/>
  <circle cx="105" cy="44" r="16" fill="#f4c7a4"/>
  <path d="M90 42 C86 62 92 78 109 80 C124 76 126 60 121 47 C115 53 108 49 103 50 C97 51 92 48 90 42Z" fill="#fff"/>
  <path d="M106 50 C112 46 120 48 123 53 C116 56 110 55 106 50Z" fill="#fffdf6"/>
  <circle cx="119" cy="45" r="3.600" fill="#e88f79"/><circle cx="112" cy="40" r="2" fill="#2a1712"/>
  <path d="M88 35 C88 16 104 8 116 18 C122 24 122 30 121 34Z" fill="#cf2138"/>
  <path d="M96 17 C82 8 66 16 62 28 C74 24 82 28 90 32Z" fill="#cf2138"/>
  <circle cx="62" cy="30" r="6.500" fill="#fff"/><path d="M89 36 Q105 28 121 35" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none"/>
  <path d="M8 98 C2 76 6 62 20 62 C32 62 32 84 50 92 C82 104 124 104 148 96 C170 88 168 64 188 62 C204 62 206 82 192 82 C186 82 188 76 184 78 C184 118 166 142 130 143 L52 143 C24 143 12 122 8 98Z" fill="#a8142a"/>
  <path d="M14 90 C22 118 44 124 90 125 C140 126 168 114 176 92" fill="none" stroke="#ffd166" stroke-width="3.500"/>
  <path d="M54 143 L48 162 M126 143 L132 162" stroke="#d9a83f" stroke-width="5"/>
  <path d="M8 162 H152 C188 162 206 146 202 126 C199 116 188 120 191 128" fill="none" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/>
</svg>`;

let flight = { t: -0.12, dir: 1 };
function flySanta(dt) {
  const w = santa.offsetWidth, h = w * 0.3125, span = W + w * 1.3;
  santa.style.visibility = "visible";
  if (still) { santa.style.transform = `translate(${W * 0.06}px,${H * 0.09}px)`; return; }
  flight.t += dt / clamp(span / 105, 9, 19);
  if (flight.t > 1.25) flight = { t: 0, dir: -flight.dir };
  const t = flight.t, path = (q) => H * (W < 700 ? 0.125 : 0.17) - Math.sin(q * Math.PI) * H * 0.07 + Math.sin(q * 15) * H * 0.008;
  const px = lerp(-w * 1.15, W + w * 0.15, t), y = path(t);
  const slope = Math.atan2(path(t + 0.01) - y, span * 0.01);
  const x = flight.dir > 0 ? px : W - px - w;
  santa.style.transform = `translate(${x}px,${y}px) rotate(${slope * flight.dir}rad) scaleX(${flight.dir})`;
  if (t > 0 && t < 1 && Math.random() < dt * 34)
    sparks.push({ x: x + (flight.dir > 0 ? w * 0.03 : w * 0.97) + (Math.random() - 0.5) * 14, y: y + h * (0.5 + Math.random() * 0.35), r: 0.8 + Math.random() * 1.8, v: 8 + Math.random() * 18, life: 1.2 + Math.random() * 1.4 });
}

/* ============================================================
   Resmungo, o duende rabugento (olhando para a direita)
   ============================================================ */
const ELF_PAUSE = 10; // segundos de intervalo entre uma aparição e outra
const SAY_BOUQUET = "Mulher que buquê grande!";
const SAY_LETTER = "Aff eu nem queria mesmo, mulher de sorte eu hein";

const elf = $("elf"), grip = $("grip"), bubble = $("bubble");
{
  const skin = "#3f9f74", dark = "#2a7857", light = "#6cc597";
  const hand = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})" stroke="${skin}" stroke-width="6" stroke-linecap="round"><path d="M-5 -4 L-8 -13 M0 -5 V-16 M5 -4 L9 -12"/><circle r="6.500" fill="${skin}"/></g>`;
  const arm = (d, x, y, hx, hy, r) => `<path d="${d}" fill="none" stroke="#a8142a" stroke-width="21" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#cf2138" stroke-width="17" stroke-linecap="round"/>${hand(hx, hy, r)}<circle cx="${x}" cy="${y}" r="10.500" fill="#fff"/>`;
  const leg = (id) => `<g id="${id}"><path d="M0 -6 V38" stroke="${id === "legB" ? dark : skin}" stroke-width="17" stroke-linecap="round"/><g class="foot"><path d="M-10 -3 C-13 12 -8 16 0 16 L25 16 C34 12 27 3 9 -5Z" fill="${id === "legB" ? dark : skin}"/><path d="M17 15 V10 M24 15 V10" stroke="${id === "legB" ? "#1d5a41" : dark}" stroke-width="2" stroke-linecap="round"/></g></g>`;
  const eye = (x) => `<circle cx="${x}" cy="108" r="13.500" fill="#fffdf2" stroke="${dark}" stroke-width="2"/>`;
  elf.innerHTML = `<svg viewBox="0 0 220 300">
    <g id="elfAll">
      <g class="body">
        <g class="opt sack"><path d="M78 158 C28 146 -4 196 12 236 C34 256 82 250 92 214Z" fill="#a9794a"/><path d="M78 158 C58 156 42 162 30 174" fill="none" stroke="#7d5530" stroke-width="4" stroke-linecap="round"/><rect x="26" y="200" width="22" height="20" rx="2" fill="#e0a94f" transform="rotate(-12 37 210)"/></g>
        ${leg("legB")}${leg("legA")}
        <path d="M84 150 C68 176 60 206 62 232 H158 C160 206 152 176 136 150Z" fill="#cf2138"/>
        <path d="M84 150 C68 176 60 206 62 232 H84 C80 204 84 176 96 150Z" fill="#a8142a"/>
        <path d="M113 150 V232" stroke="#fff" stroke-width="13"/>
        <path d="M64 206 H156" stroke="#2a1712" stroke-width="11"/><rect x="102" y="197" width="23" height="18" rx="3" fill="#ffd166"/><rect x="108" y="202" width="11" height="8" fill="#2a1712"/>
        <rect x="55" y="225" width="110" height="19" rx="9.500" fill="#fff"/>
        <g class="opt a-cross">${arm("M146 174 Q148 204 96 194", 94, 193, 84, 188, -70)}${arm("M76 174 Q74 208 128 198", 130, 197, 141, 192, 70)}</g>
        <g class="opt a-sneak">${arm("M78 174 Q94 204 140 186", 142, 184, 152, 177, 50)}${arm("M144 172 Q172 190 178 164", 178, 161, 179, 149, 14)}</g>
      </g>
      <g id="elfHead">
        <path d="M66 104 C44 84 14 84 -2 98 C14 122 42 132 68 126Z M154 104 C176 84 206 84 222 98 C206 122 178 132 152 126Z" fill="${dark}"/>
        <path d="M62 109 C44 96 24 94 12 100 C26 114 44 120 64 118Z M158 109 C176 96 196 94 208 100 C194 114 176 120 156 118Z" fill="#d98a8f"/>
        <path d="M102 146 L110 176 L117 160 L125 174 L134 146Z" fill="#ef8b3c"/>
        <path d="M58 106 C58 74 80 64 111 64 C142 64 164 76 164 108 C164 138 140 158 112 158 C82 158 58 138 58 106Z" fill="${skin}"/>
        <path d="M70 92 C80 76 96 72 112 72" stroke="${light}" stroke-width="5" stroke-linecap="round" fill="none"/>
        <g fill="${dark}"><circle cx="78" cy="128" r="2.500"/><circle cx="86" cy="134" r="2.500"/><circle cx="75" cy="137" r="2"/><circle cx="152" cy="130" r="2.500"/><circle cx="147" cy="137" r="2"/></g>
        ${eye(98)}${eye(137)}
        <g id="elfPupils" fill="#2b1a2e"><circle cx="99" cy="109" r="6"/><circle cx="138" cy="109" r="6"/><circle cx="101" cy="106.500" r="2" fill="#fff"/><circle cx="140" cy="106.500" r="2" fill="#fff"/></g>
        <g id="elfLids" fill="${dark}"><circle cx="98" cy="14" r="14.500"/><circle cx="137" cy="14" r="14.500"/></g>
        <ellipse cx="119" cy="124" rx="14" ry="11.500" fill="#d9707e"/><ellipse cx="114" cy="120" rx="4.500" ry="3" fill="#f5a9ae"/>
        <g class="opt m-sly"><path d="M94 139 Q120 157 146 137" fill="none" stroke="#17452f" stroke-width="4" stroke-linecap="round"/><path d="M103 144 L107 154 L112 147Z" fill="#fff"/></g>
        <g class="opt m-grump"><path d="M98 149 Q120 136 142 148" fill="none" stroke="#17452f" stroke-width="4" stroke-linecap="round"/><path d="M106 145 L109 135 L114 142Z" fill="#fff"/></g>
        <g class="opt m-wow"><ellipse cx="119" cy="147" rx="9" ry="8.500" fill="#17452f"/><ellipse cx="119" cy="151" rx="5.500" ry="3.500" fill="#e8687a"/></g>
        <path d="M152 78 C148 42 118 20 86 25 C58 29 40 46 34 68 C52 56 66 60 72 80Z" fill="#cf2138"/>
        <path d="M72 80 C66 60 52 56 34 68 C48 48 74 44 88 78Z" fill="#a8142a"/>
        <circle cx="34" cy="70" r="12" fill="#fff"/>
        <path d="M66 83 Q110 66 156 83" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/>
        <g id="elfBrows" stroke="#ef8b3c" stroke-width="6" stroke-linecap="round"><path id="browL"/><path id="browR"/></g>
      </g>
      <g class="body"><g class="opt a-awe">${arm("M80 178 Q50 184 58 160", 59, 158, 64, 147, 12)}${arm("M142 178 Q172 184 163 160", 162, 158, 157, 147, -12)}</g></g>
    </g></svg>`;
  grip.innerHTML = `<svg viewBox="0 0 40 70"><g stroke="${skin}" stroke-width="13" stroke-linecap="round"><path d="M-8 10 H18 M-8 26 H24 M-8 42 H22 M-8 57 H15"/></g></svg>`;
}
const legA = $("legA"), legB = $("legB"), elfAll = $("elfAll"), elfHead = $("elfHead"), pupils = $("elfPupils"), lids = $("elfLids"), browL = $("browL"), browR = $("browR");
const elfHeight = () => clamp(H * 0.255, 118, W < 700 ? Math.min(165, W * 0.42) : 235);

// Desenha o duende numa pose. x, y = ponto do chão entre os pés.
function poseElf(p) {
  const h = p.h || elfHeight(), w = (h * 220) / 300, set = (el, v) => el.setAttribute("transform", v);
  elf.className = `${p.arms || "sneak"} ${p.mouth || "sly"} ${p.extra || ""}`;
  elf.style.visibility = "visible";
  elf.style.width = w + "px";
  elf.style.transform = `translate(${p.x - w / 2}px,${p.y - h * 0.9667}px) rotate(${p.lean || 0}deg) scaleX(${p.dir || 1})`;
  const tip = p.tip || 0, s = p.step === undefined ? null : p.step * TAU;
  const leg = (el, hx, a) => {
    const swing = a === null ? 0 : Math.sin(a) * 27, up = a === null ? 0 : Math.max(0, Math.cos(a)) * 17;
    set(el, `translate(${hx} ${236 - up}) rotate(${-swing})`);
    set(el.querySelector(".foot"), `translate(0 38) rotate(${tip * 36 + swing * 0.6})`);
  };
  leg(legA, 96, s); leg(legB, 126, s === null ? null : s + Math.PI);
  set(elfAll, `translate(0 ${-tip * 12 - (s === null ? 0 : Math.abs(Math.sin(s)) * 5)})`);
  set(elfHead, `rotate(${p.nod || 0} 112 150)`);
  set(pupils, `translate(${(p.look || 0) * 5.5} ${(p.lookY || 0) * 5.5})`);
  // pálpebras: 0 = abertas, 1 = fechadas
  const lid = clamp(Math.max(p.lid || 0, clock % 3.1 < 0.13 ? 1 : 0));
  set(lids, `translate(0 94) scale(1 ${lid})`);
  const b = p.brow || 0; // 1 = bravo, -1 = encantado
  browL.setAttribute("d", `M84 ${92 - b * 3} L108 ${92 + b * 5}`);
  browR.setAttribute("d", `M127 ${92 + b * 5} L151 ${92 - b * 3}`);
}
lids.innerHTML = lids.innerHTML.replaceAll('cy="14"', 'cy="14.5"');

function hideElf() {
  elf.style.visibility = grip.style.visibility = "hidden";
  bubble.classList.remove("on");
}

// lugar onde ele para: à esquerda do embrulho
function elfSpot() {
  const r = stage.getBoundingClientRect(), u = r.width / 600, w = (elfHeight() * 220) / 300;
  return { x: Math.max(w * 0.47, r.left + 192 * u - w * 0.62), y: r.top + 794 * u };
}

function say(text) {
  if (bubble.classList.contains("on")) return;
  bubble.textContent = text;
  const spot = elfSpot(), bw = bubble.offsetWidth, x = clamp(spot.x - bw * 0.72, 8, W - bw - 8);
  bubble.style.left = x + "px";
  bubble.style.top = spot.y - elfHeight() * 0.93 - bubble.offsetHeight - 14 + "px";
  bubble.style.setProperty("--tail", clamp(spot.x - x, 24, bw - 24) + "px");
  bubble.classList.add("on");
}

let hearts = [];
function drawHearts(c, dt) {
  hearts = hearts.filter((q) => (q.life -= dt) > 0);
  for (const q of hearts) {
    q.y -= 34 * dt;
    c.save();
    c.translate(q.x + Math.sin(q.life * 4) * 6, q.y); c.scale(q.r, q.r);
    c.globalAlpha = clamp(q.life);
    c.fillStyle = "#ff6f8d";
    c.beginPath(); c.moveTo(0, 1); c.bezierCurveTo(-1.6, -0.2, -1, -1.3, 0, -0.5); c.bezierCurveTo(1, -1.3, 1.6, -0.2, 0, 1); c.fill();
    c.restore();
  }
}

// Cada cena recebe o tempo desde o início e devolve true quando termina.
const SCENES = {
  // espia pela lateral, só com a cabeça e os dedos
  corner(t, s) {
    const h = elfHeight() * 1.15, k = h / 300, inn = smooth(clamp(t / 1.6)) - smooth(clamp((t - 4.8) / 0.35));
    const x = lerp(-135, 38, inn) * k, look = t < 2 ? 0.4 : Math.sin((t - 2) * 2.6);
    poseElf({ x: s.side > 0 ? x : W - x, y: H * 0.8 + h * 0.3, h, dir: s.side, lean: s.side * 5 * inn, extra: "head", look, nod: look * 5, brow: 0.5 });
    const gw = 40 * k * 1.15, gx = lerp(-gw * 1.6, 0, clamp(inn * 1.5));
    grip.style.visibility = "visible"; grip.style.width = gw + "px";
    grip.style.transform = `translate(${s.side > 0 ? gx : W - gw - gx}px,${H * 0.8 - h * 0.23}px) scaleX(${s.side})`;
    return t > 5.2;
  },
  // aparece de trás de um pinheiro, pisca e se esconde
  tree(t, s) {
    const i = s.pick % litTrees.length, tr = litTrees[i], inward = tr.x < W / 2 ? 1 : -1;
    const side = litTrees.length > 2 && i % 2 === 0 ? -inward : inward; // foge do pinheiro vizinho
    const out = smooth(clamp((t - 0.2) / 1.1)) - smooth(clamp((t - 4.4) / 0.4));
    const blink = (t > 2.3 && t < 2.5) || (t > 2.7 && t < 2.9) ? 1 : 0;
    poseElf({ x: tr.x + side * tr.h * 0.19 * out, y: tr.base - tr.h * 0.02, h: Math.min(elfHeight(), tr.h * 0.62), dir: inward, lean: side * 15 * out, extra: "behind", look: t > 3.2 ? -0.8 : 0.8, lid: blink, brow: 0.4 });
    return t > 4.9;
  },
  // atravessa a neve na ponta dos pés, com o saco nas costas
  tiptoe(t, s) {
    const h = elfHeight(), w = h * 0.75, dist = t * clamp(W * 0.105, 60, 150);
    const x = -w + dist;
    poseElf({ x: s.side > 0 ? x : W - x, y: elfSpot().y - H * 0.012, dir: s.side, step: dist / (h * 0.36), tip: 1, lean: s.side * 5, extra: "loot", look: Math.sin(t * 1.4), nod: Math.sin(t * 1.4) * 4, brow: 0.6 });
    return x > W + w;
  },
  // chega de mansinho, olha o buquê e se encanta
  admire(t, s, dt) {
    const spot = elfSpot(), h = elfHeight(), from = -h * 0.5, walk = 2.8, leave = 9.4;
    if (t < walk) {
      const x = lerp(from, spot.x, 1 - Math.pow(1 - t / walk, 1.6));
      poseElf({ x, y: spot.y, step: (x - from) / (h * 0.36), tip: 1, lean: 5, look: 0.7, brow: 0.5 });
    } else if (t < leave) {
      const k = smooth(clamp((t - walk) / 0.7));
      poseElf({ x: spot.x, y: spot.y, arms: "awe", mouth: "wow", tip: k * 0.6, lean: 5 * k + Math.sin(t * 2.4), nod: -11 * k, look: 0.8, lookY: -0.8 * k, brow: -k });
      if (t > walk + 0.8) say(SAY_BOUQUET);
      if (t > walk + 1 && Math.random() < dt * 2.6) hearts.push({ x: spot.x + (Math.random() - 0.5) * h * 0.5, y: spot.y - h * 0.75, r: 5 + Math.random() * 5, life: 1.8 });
    } else return walkAway(t - leave, spot, true);
  },
  // depois que a carta fecha: braços cruzados e cara de despeito
  sulk(t) {
    const spot = elfSpot(), leave = 6.6;
    if (t >= leave) return walkAway(t - leave, spot, false);
    const away = t > 1 ? 1 : 0;
    poseElf({ x: spot.x, y: spot.y, dir: away ? -1 : 1, arms: "cross", mouth: "grump", lid: 0.42, brow: 1, look: away ? -0.9 : 0.8, nod: Math.sin(t * 3) * 2 - 3 });
    if (t > 0.35) say(SAY_LETTER);
  },
};
function walkAway(t, spot, happy) {
  bubble.classList.remove("on");
  const h = elfHeight(), d = t * h * 0.62, x = spot.x - d;
  poseElf({ x, y: spot.y, dir: -1, step: d / (h * 0.36), tip: happy ? 1 : 0, lean: -5, arms: happy ? "sneak" : "cross", mouth: happy ? "sly" : "grump", brow: happy ? 0 : 1, lid: happy ? 0 : 0.35 });
  return x < -h * 0.5;
}

let scene = null, sceneWait = 2, bag = [], sceneCount = 0;
function startScene(name) {
  hideElf();
  scene = { name, t: 0, side: Math.random() < 0.5 ? 1 : -1, pick: sceneCount++ };
}
function runElf(dt) {
  if (still) { // sem animação: ele só fica parado admirando o buquê
    if (!opened) { poseElf({ ...elfSpot(), arms: "awe", mouth: "wow", look: 0.8, lookY: -0.8, brow: -1 }); say(SAY_BOUQUET); }
    return;
  }
  if (dialog.open || clock < bloomEnd) return; // espera enquanto ela lê o bilhete
  if (!scene) {
    if ((sceneWait -= dt) > 0) return;
    if (!bag.length) bag = ["corner", "tree", "tiptoe", "admire"].sort(() => Math.random() - 0.5);
    startScene(bag.pop());
  }
  scene.t += dt;
  if (SCENES[scene.name](scene.t, scene, dt)) { hideElf(); scene = null; sceneWait = ELF_PAUSE; }
}

/* ============================================================
   Laço principal
   ============================================================ */
let clock = 0, last = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now; clock += dt;
  drawBack(dt, clock);
  flySanta(dt);
  drawBouquet(still ? bloomEnd + 1 : clock);
  const c = snowFront.getContext("2d");
  c.clearRect(0, 0, W, H);
  drawFlakes(c, flakesFront, dt, clock);
  runElf(dt);
  drawHearts(c, dt);
  if (!opened && (still || clock > bloomEnd)) $("hint").classList.add("on");
  if (!still) requestAnimationFrame(loop);
}

let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const stageChanged = Math.abs((stage.clientWidth / 600) * DPR - K) > 0.002;
    if (stageChanged) setupBouquet();
    if (innerWidth !== W || innerHeight !== H) { setupScene(); setupSnow(); }
    if (still) requestAnimationFrame(loop);
  }, 160);
});

/* ============================================================
   Cartinha: vem até a tela, abre e mostra o bilhete
   ============================================================ */
let opened = false, busy = false;
const dialog = $("letter"), card = $("card"), envelope = $("envelope"), note = $("note"), veil = dialog.querySelector(".veil");
const flap = envelope.querySelector(".env-flap"), seal = envelope.querySelector(".seal");

function play(el, frames, duration, easing = "cubic-bezier(.3,.7,.2,1)") {
  return el.animate(frames, { duration: still ? 1 : duration, easing, fill: "forwards" }).finished;
}
// transformação que põe o envelope grande exatamente sobre a cartinha
function onCard() {
  const a = card.getBoundingClientRect(), w = envelope.offsetWidth;
  const x = a.left + a.width / 2 - innerWidth / 2, y = a.top + a.height / 2 - innerHeight / 2;
  return `translate(${x}px,${y}px) rotate(-10deg) scale(${card.offsetWidth / w})`;
}

async function openLetter() {
  if (busy || dialog.open) return;
  busy = opened = true;
  $("hint").classList.remove("on");
  for (const el of [veil, envelope, note, flap, seal]) el.getAnimations().forEach((a) => a.cancel());
  bubble.classList.remove("on");
  dialog.showModal();
  note.scrollTop = 0;
  envelope.style.zIndex = 1; note.style.zIndex = 0; note.style.opacity = 0;
  const from = onCard(), eh = envelope.offsetHeight;
  const small = Math.min((eh * 0.92) / note.offsetHeight, (envelope.offsetWidth * 0.92) / note.offsetWidth);
  card.classList.add("away");

  play(veil, [{ opacity: 0 }, { opacity: 1 }], 900);
  await play(envelope, [{ transform: from }, { transform: "translate(0,0) rotate(0) scale(1)" }], 1100);
  play(seal, [{ opacity: 1, transform: "translate(-50%,-50%) scale(1)" }, { opacity: 0, transform: "translate(-50%,-50%) scale(1.5)" }], 300);
  await play(flap, [{ transform: "perspective(900px) rotateX(0)" }, { transform: "perspective(900px) rotateX(178deg)" }], 600, "ease-in-out");
  note.style.opacity = 1; note.style.zIndex = 2;
  play(envelope, [{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(0,${eh * 0.9}px)`, opacity: 0 }], 850);
  await play(note, [
    { transform: `translate(0,0) scale(${small})`, clipPath: "inset(0 0 100% 0)" },
    { transform: `translate(0,${-eh * 0.22}px) scale(${lerp(small, 1, 0.35)})`, clipPath: "inset(0 0 0 0)", offset: 0.5 },
    { transform: "translate(0,0) scale(1)", clipPath: "inset(-80px -80px -80px -80px)" },
  ], 1100);
  $("close").focus({ preventScroll: true });
  busy = false;
}

async function closeLetter() {
  if (busy || !dialog.open) return;
  busy = true;
  // o duende já está ao lado do buquê quando a carta se fecha
  startScene("sulk");
  SCENES.sulk(0);
  if (still) say(SAY_LETTER);
  play(veil, [{ opacity: 1 }, { opacity: 0 }], 650);
  const a = card.getBoundingClientRect();
  const x = a.left + a.width / 2 - innerWidth / 2, y = a.top + a.height / 2 - innerHeight / 2;
  await play(note, [
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { opacity: 1, offset: 0.7 },
    { transform: `translate(${x}px,${y}px) rotate(-10deg) scale(${card.offsetWidth / note.offsetWidth})`, opacity: 0 },
  ], 700, "cubic-bezier(.5,0,.4,1)");
  card.classList.remove("away");
  dialog.close();
  busy = false;
}

card.addEventListener("click", openLetter);
$("close").addEventListener("click", closeLetter);
veil.addEventListener("click", closeLetter);
dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeLetter(); });

setupScene();
setupSnow();
setupBouquet();
requestAnimationFrame((t) => { last = t; loop(t); });
