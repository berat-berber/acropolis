// Harbor — Canvas2D tile sea, ported verbatim from ~/Projects/harbor.html.
// Changes for the portfolio: element ids scoped to the component, page scrolls
// (no overflow:hidden), starts in night mode, rAF pauses while the tab is hidden.
const cv = document.getElementById('harbor-c'), ctx = cv.getContext('2d');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y, z = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
};
const RAMP = ' .:-=+*#%@';

// Night is two colours only: paper and ink, with everything else as ink at a different opacity (TONE).
// Day adds colour: DAYC gives each kind of thing its own colour. The toggle cross-fades between the two.
const DAY = { bg: [241, 236, 224], ink: [30, 46, 74] }, NIGHT = { bg: [26, 25, 23], ink: [236, 230, 214] };
const TONE = {
  star: 1, cloud: .2, sun: 1, moon: 1, crest: .5, wave: .5,
  ground: .5, groundD: .62, rock: .72, rockD: .86, wall: .42, wallD: .68, roof: .95,
  cypress: .92, cypressD: 1, olive: .6, oliveD: .75, win: 1, winoff: .55, lamp: 1, gull: 1, wood: .78, woodD: .95,
  mast: 1, sail: .28, deck: .5, bridge: .4, hull0: .9, hull1: .72, hull2: 1
};
// How cells are drawn: 'tiles' (squares only), 'both' (soft squares with a character on top) or 'glyphs' (characters only).
const MODE = 'tiles', TILE = .45; // TILE: how strong the squares are in 'both' mode
const DAYC = {
  sun: [255, 208, 84], moon: [255, 208, 84], star: [255, 255, 255], cloud: [255, 255, 255],
  ground: [148, 160, 88], groundD: [120, 138, 76], rock: [208, 190, 160], rockD: [176, 156, 128],
  wall: [248, 242, 230], wallD: [214, 200, 178], roof: [198, 92, 66],
  cypress: [46, 86, 62], cypressD: [36, 68, 50], olive: [126, 150, 102], oliveD: [100, 126, 84],
  win: [56, 80, 118], winoff: [140, 152, 170], lamp: [240, 196, 90], gull: [50, 64, 92], wood: [150, 112, 76], woodD: [112, 80, 54],
  mast: [110, 80, 56], sail: [250, 244, 228], deck: [214, 190, 150], bridge: [240, 238, 230],
  hull0: [176, 58, 48], hull1: [44, 70, 112], hull2: [66, 68, 76]
};
const DAYTONE = { cloud: .9 };   // day opacity multiplier per key (default 1: the colour does the work)
const DAYSKY = { top: [140, 194, 228], hor: [248, 232, 206] };
// The day sea is the exact negative of the night sea: the same water, ripples and foam, with every colour inverted.
const INV = c => c.map(v => 255 - Math.round(v)), nightSea = a => NIGHT.bg.map((b, i) => b + (NIGHT.ink[i] - b) * a);
// Pinned from the old navy night palette so recolouring night doesn't shift day.
const DAYSEA = { top: [226, 221, 207], bot: [197, 194, 183] };
DAYC.crest = DAYC.wave = INV(NIGHT.ink); DAYTONE.crest = DAYTONE.wave = .5;
let BGC = '', INK = '', SKYT = '', SKYH = '', SEAT = '', SEAB = '';
const KC = {}, KT = {};   // colour and opacity multiplier per key, for the current mix of day and night
function palette(n) {
  const m = (a, b) => [0, 1, 2].map(i => lerp(a[i], b[i], n) | 0), bg = m(DAY.bg, NIGHT.bg), ink = m(DAY.ink, NIGHT.ink);
  BGC = `rgb(${bg})`; INK = `rgb(${ink})`;
  for (const k in TONE) { KC[k] = `rgb(${m(DAYC[k], NIGHT.ink)})`; KT[k] = lerp(DAYTONE[k] ?? 1, TONE[k], n); }
  SKYT = `rgb(${m(DAYSKY.top, NIGHT.bg)})`; SKYH = `rgb(${m(DAYSKY.hor, NIGHT.bg)})`;
  const sea = (c, a) => `rgba(${m(c, NIGHT.ink)},${lerp(1, a, n)})`;   // night: ink at low opacity, as before
  SEAT = sea(DAYSEA.top, .07); SEAB = sea(DAYSEA.bot, .2);
}

// ---- state ----
let W, H, dpr, cw, ch, R, cols, rows, Hh, sv0, kk;
let ic, iw, peak, LX, LHg, LHt, DK = [];
let T = 0, th = .5, night = 1, dark = true, lastN = -1; // th: sun/moon progress along its arc, 0..PI; site opens at night
let CH, KEY, AL, TA, SURF, SL;
let B = [], CL = [], GU = [], SH = [];
const CEL = [{ x: 0, y: 0, r: 4, k: 'sun', on: true }, { x: 0, y: 0, r: 3.2, k: 'moon', on: false }];
let rc = ' ', rk = '', ra = 0, rt = 0;
const DENS = { '@':1, '%':.95, '#':.9, '*':.8, '+':.7, '=':.65, '-':.5, ':':.4, '.':.3, '~':.6, '|':.8, '/':.7, '\\':.7, 'o':.9, 'O':1, '"':.6, 'w':.6, '^':.7, 'v':.7 };
// c: glyph, k: colour key, a: opacity, s: tile solidity (omit to derive from glyph density)
const set = (c, k, a, s) => { rc = c; rk = k; ra = a; rt = a * (s ?? DENS[c] ?? .85); };

const surf = x => sv0 + 1.6 * (Math.sin(x * .075 + T * .8) * .55 + Math.sin(x * .19 - T * 1.15) * .28 + Math.sin(x * .03 + T * .35) * .5);
// Acropolis: flat-topped hill that falls away to the sea.
const hgt = x => { const r = Math.abs(x - ic) / iw; return r < 1 ? peak * ss(1, .42, r) : 0; };

// ---- island & Greek city ----
// Buildings are measured upward from `base` (the ground at their centre). Widths are odd and columns sit on
// even tile offsets, so a colonnade lands cleanly on the grid. t: 0 temple, 1 house, 2 tholos, 3 stoa, 5 cypress, 6 olive.
function genCity() {
  B = []; let id = 0; LX = ic + iw * .8;
  const sc = clamp(Hh / 100, .6, 1.15), odd = n => Math.round((n - 1) / 2) * 2 + 1;
  const add = (t, x, w, h, ex) => {
    x = Math.round(x); const c = x + w / 2;
    B.push({ t, x, w, c, h, base: sv0 - hgt(c), id: id++, ...ex });
  };
  const tw = odd(clamp(iw * .5, 9, 19)), tx = Math.round(ic - tw / 2), rich = iw >= 26;
  const sw = odd(clamp(iw * .26, 7, 11)), sx = tx + tw + 2;
  const used = [[tx - 1, tx + tw + 1]];
  if (rich) used.push([tx - 12, tx - 1], [sx - 1, sx + sw + 1]);
  add(0, tx, tw, 0, { colH: Math.round(3 * sc) + 1, ph: Math.max(2, tw * .1) });   // Parthenon-style temple
  if (rich) add(2, tx - 11, 9, 0, { colH: Math.round(3 * sc) + 1, ph: 2.5 * sc + 1 });             // tholos
  if (rich) add(3, sx, sw, 0, { colH: Math.round(2 * sc) + 1, ph: 2 });                          // stoa
  for (let x = ic - iw * .8; x < LX - 3;) {
    const u = used.find(([a, b]) => x + 3 >= a && x < b);
    if (u) { x = u[1]; continue; }
    const r = hash(x * 7, 3);
    if (r < .14) { add(5, x, 2, 3 + hash(x, 4) * 1.5); x += 3; }
    else if (r < .26) { add(6, x, 4, 3); x += 5; }
    else { const w = 3 + (hash(x, 6) * 3 | 0); add(1, x, w, Math.max(3.2, (3 + hash(x * 3, 9) * 2.5) * sc)); x += w + (hash(x, 2) < .4 ? 1 : 0); }
  }
  LHg = sv0 - hgt(LX); LHt = LHg - 10;
  const edge = d => { let x = ic; while (hgt(x) >= .5 && Math.abs(x - ic) < iw) x += d; return x; };   // where the ground meets the water
  const len = Math.round(clamp(iw * .3, 6, 14));
  DK = [{ x0: edge(-1), dir: -1, len }, { x0: edge(1), dir: 1, len }];
}
function bCell(b, x, v, col, row) {
  const lx = x - b.x, k = Math.floor(lx), up = b.base - v, hw = b.w / 2, u = Math.abs(x - b.c) / hw;
  const solid = (key, g = '#') => { set(g, key, 1, 1); return 1; };
  if (up < 0) return solid('rockD');                                   // retaining wall down to the slope
  if (b.t >= 5) {                                                      // cypress and olive trees
    const e = (up - b.h / 2) / (b.h / 2), h = hash(col, row);
    if (up > b.h || Math.abs(x - b.c) > hw * Math.sqrt(Math.max(0, 1 - e * e)) + .3) return 0;
    return b.t === 5 ? solid(h < .5 ? 'cypress' : 'cypressD') : solid(h < .5 ? 'olive' : 'oliveD');
  }
  if (b.t === 1) {                                                     // whitewashed house, terracotta gable
    const ph = b.w * .38, rh = b.h + Math.max(1, ph * (1 - u));
    if (up < b.h) {
      if (k === (b.w >> 1) && up < 1.8) return solid('winoff');
      if (k % 2 === 1 && lx > 1 && lx < b.w - 1 && up >= b.h - 2.6 && up < b.h - 1.2)
        return hash(col, row, b.id) < .25 + .6 * night ? solid('win', 'o') : solid('winoff', ':');
      return solid(k >= b.w - 1 ? 'wallD' : 'wall');
    }
    return up < rh ? solid('roof', up >= rh - 1 ? (x < b.c ? '/' : '\\') : '#') : 0;
  }
  const step = b.t === 0 ? 2 : 1, e = step + b.colH;                   // temple, tholos, stoa
  if (up < step) return (b.t === 0 && up >= 1 && (k === 0 || k === b.w - 1)) ? 0 : solid(up < 1 ? 'wallD' : 'wall');
  if (up < e) {
    if (k % 2 === 0) return solid('wall');                             // column
    const a = b.t === 0 ? 4 : 2;
    if (b.t === 3 || (k >= a && k <= b.w - a - 1))                     // shaded wall between columns, torches at night
      return hash(col, row, b.id) < .35 * night ? solid('win', 'o') : solid('wallD');
    return 0;
  }
  if (up < e + 1.6) return solid(up < e + .8 ? 'wallD' : 'wall');      // architrave and frieze
  const f = e + 1.6, top = f + Math.max(1, b.ph * (1 - u));
  if (up >= top) return 0;
  const edge = up >= top - 1;                                          // pediment, cone roof or low gable
  return solid(b.t === 0 ? (edge ? 'wall' : 'wallD') : 'roof', edge ? (x < b.c ? '/' : '\\') : '#');
}
// Piers on each side of the acropolis: plank deck on pilings, with crates, bollards and a lantern at the end.
function dock(x, v, col, row) {
  const deckV = sv0 - 1.4;
  for (const D of DK) {
    const off = (x - D.x0) * D.dir, k = Math.floor(off);
    if (off < 0 || off >= D.len) continue;
    if (v >= deckV && v < deckV + 1) { set('=', (col & 1) ? 'wood' : 'woodD', 1, 1); return 1; }                // planks
    if (v >= deckV + 1 && v < sv0 + 3.5 && k % 3 === 0) { set('|', 'woodD', 1, 1); return 1; }                  // pilings
    if (v >= deckV - 2 && v < deckV && off >= 2 && off < 4) { set('#', 'wood', 1, 1); return 1; }               // crates
    if (k % 6 === 4 && v >= deckV - 1 && v < deckV) { set('T', 'woodD', 1, 1); return 1; }                      // bollards
    if (k === D.len - 1) {                                                                                      // lantern post
      if (v >= deckV - 4 && v < deckV - 1) { set('|', 'woodD', 1, 1); return 1; }
      if (v >= deckV - 5 && v < deckV - 4) { set('O', 'lamp', .45 + .55 * night, 1); return 1; }
    }
  }
  return 0;
}
function island(x, v, col, row) { return islandCore(x, v, col, row) || dock(x, v, col, row); }
function islandCore(x, v, col, row) {
  const r = (x - ic) / iw; if (r * r >= 1.05) return 0;
  const hg = hgt(x), gt = sv0 - hg;
  if (hg > .25 && v >= gt && v <= sv0 + 1 + hg * .1) {
    const dep = v - gt, h = hash(col, row);
    if (v > sv0) set('#', h < .5 ? 'rock' : 'rockD', 1, 1);
    else if (dep < 2.3) set('"', h < .5 ? 'ground' : 'groundD', 1, 1);
    else set('%', h < .5 ? 'rock' : 'rockD', 1, 1);
    return 1;
  }
  const dx = x - LX;                                                   // marble lighthouse
  if (Math.abs(dx) < 2.8 && v < LHg + .2) {
    const f = (v - LHt) / (LHg - LHt);
    if (v >= LHt && Math.abs(dx) < 1.2 + 1.1 * f) { set('#', ((((LHg - v) / 2.4) | 0) % 2) ? 'wall' : 'wallD', 1, 1); return 1; }
    if (v >= LHt - 2.4 && v < LHt && Math.abs(dx) < 1.1) { set('O', 'lamp', .6 + .4 * (night > .2 ? (Math.sin(T * 3) > -.4 ? 1 : .4) : 0), 1); return 1; }
    if (v >= LHt - 4 && v < LHt - 2.4 && Math.abs(dx) < (v - LHt + 4) / 1.6 * 1.3) { set('#', 'roof', 1, 1); return 1; }
  }
  if (v >= gt) return 0;                                               // nothing is built below the ground line
  for (const b of B) {
    if (x < b.x || x >= b.x + b.w) continue;
    if (bCell(b, x, v, col, row)) return 1;
  }
  return 0;
}

// ---- sky ----
function skyCell(x, v, col, row) {
  if (night > .2) { const h = hash(col, row, 1); if (h < .014) set('*', 'star', night * (.45 + .55 * Math.sin(T * 2 + h * 900)), 1); }
  for (const c of CL) {
    const dx = (x - c.cx) / c.rx, dy = (v - c.y) / c.ry, q = 1 - dx * dx - dy * dy + .18 * Math.sin(x * .55 + c.p);
    if (q > 0) set(q > .55 ? '=' : q > .25 ? '~' : '-', 'cloud', (.25 + .45 * clamp(q * 1.5, 0, 1)) * (1 - .55 * night), 1);
  }
  for (const o of CEL) {
    if (!o.on) continue;
    const d = Math.hypot(x - o.x, v - o.y);
    if (d < o.r) set(d < o.r * .55 ? '@' : '#', o.k, 1, 1);
    else if (d < o.r * 1.7 && rc === ' ') set('.', o.k, .22, 1);
  }
}

// ---- sea ----
function seaCell(x, v, col, row, d) {
  const depth = clamp((v - sv0) / (Hh - sv0), 0, 1);
  if (d < 1.2) {
    const sl = SL[col];
    set(d < .65 ? (sl > .05 ? '\\' : sl < -.05 ? '/' : '~') : '-', 'crest', d < .65 ? .7 : .4, 1);
  } else {
    const w = Math.sin(x * .33 + T * 1.1 + d * .9) + Math.sin(x * .15 - T * .7 + d * 1.5);
    set(w > 1.35 ? '~' : w > .85 ? '-' : '.', 'wave', clamp((w + .4) / 2.6, 0, 1) * .6 * (1 - .5 * depth), 1);
  }
  for (const S of SH) {
    const bx = (S.x - x) * S.dir, e = S.hl * S.s * .7, len = 14 * S.s, mv = S.mv ?? 1;
    if (mv > .12 && bx > e && bx < e + len) {
      const dd = v - (S.wl + S.m * (x - S.x));
      if (dd > -.3 && dd < 2) set(dd < 1 ? '~' : '.', 'crest', (1 - (bx - e) / len) * .8 * mv, 1);
    }
  }
}

// ---- ships (local coords: lx along ship, bow +, ly up from waterline) ----
const D = 3;
function hull(lx, ly, hl) {
  const a = Math.abs(lx); if (a > hl) return 0;
  const top = D + 1.5 * ss(.45, 1, lx / hl), bot = 1.4 * Math.pow(a / hl, 2.6);
  return ly <= top && ly >= bot ? (ly > top - .7 ? 8 : 1) : 0;
}
function fSail(lx, ly) {
  const m = hull(lx, ly, 7.5); if (m) return m;
  if (Math.abs(lx + .3) < .45 && ly > D && ly < D + 16) return 4;
  const f = (ly - D - 1) / 13, w = Math.sin(ly * .45 + T * 1.3) * .35;
  if (f >= 0 && f <= 1) {
    if (lx < -.8 + w && lx > -.8 - 7 * (1 - f) + w) return 2;
    if (lx > .2 - w && lx < .2 + 7.2 * (1 - f * .95) - w) return 2 + 16;
  }
  return 0;
}
function fFish(lx, ly) {
  const m = hull(lx, ly, 5.6); if (m) return m;
  if (lx > -3.4 && lx < .6 && ly > D && ly < D + 3.2) return (lx > -2.6 && lx < -1 && ly > D + 1 && ly < D + 2.2) ? 7 : 5;
  if (Math.abs(lx - 1.9) < .4 && ly > D && ly < D + 9) return 4;
  if (Math.abs(ly - (D + 7)) < .4 && lx > 1.9 && lx < 5.4) return 4;
  return 0;
}
function mkShip(f, hl, top, z, dir, sp, hc, id) {
  const s = kk * (.8 + z * .04);
  return { f, hl, z, s, dir, sp: sp * kk, x: Math.random() * cols, hc, id,
           rr: (hl + 4) * s, hh: (D + top) * s, wl: sv0, m: 0, th: 0, c: 1, sn: 0 };
}
function shipSet(m, cov, S) {
  const st = (c, k, al) => set(c, k, al, 1);
  const b = m & 15, a = clamp(.4 + cov * .9, 0, 1), i = n => RAMP[clamp(Math.round(cov * n), 1, n)];
  switch (b) {
    case 1: st(i(9), 'hull' + S.hc, a); break;
    case 8: st('=', 'deck', a); break;
    case 2: st(i(5), 'sail', a); break;
    case 4: st('|', 'mast', a); break;
    case 5: st('#', 'bridge', a); break;
    case 7: st('o', 'win', 1); break;
  }
}
// Ferries shuttle between the screen edge and a pier: sail in, slow down, moor for a few seconds, sail out, turn round off-screen.
function mkFerry(idx, f, hl, top, z, sp, hc, id) {
  const P = DK[idx], side = P.dir, S = mkShip(f, hl, top, z, -side, sp, hc, id), dock = P.x0 + side * P.len * .6;
  S.ferry = { side, dock, ph: 0, t: 0 }; S.vel = S.sp; S.x = lerp(side < 0 ? -S.rr : cols + S.rr, dock, .35);
  if (side > 0) { S.ferry.ph = 1; S.ferry.t = 4; S.vel = 0; S.x = dock; }   // one starts already moored
  return S;
}
function ferryStep(S, dt) {
  const F = S.ferry, side = F.side;
  if (F.ph === 0) {                                              // sailing in, easing off towards the pier
    S.dir = -side;
    const left = (F.dock - S.x) * S.dir;
    S.vel += (S.sp * (.14 + .86 * ss(0, 16, left)) - S.vel) * Math.min(1, dt * 2);
    S.x += S.dir * S.vel * dt;
    if (left < .2) { S.x = F.dock; S.vel = 0; F.ph = 1; F.t = 5 + Math.random() * 4; }
  } else if (F.ph === 1) {                                       // moored
    if ((F.t -= dt) <= 0) { F.ph = 2; S.dir = side; }
  } else if (F.ph === 2) {                                       // sailing out, picking up speed
    S.vel += (S.sp - S.vel) * Math.min(1, dt * .9);
    S.x += S.dir * S.vel * dt;
    if (side < 0 ? S.x < -S.rr : S.x > cols + S.rr) { F.ph = 3; F.t = 2 + Math.random() * 4; }
  } else if ((F.t -= dt) <= 0) { F.ph = 0; S.dir = -side; S.vel = S.sp; }   // off-screen: turn and come back
  S.mv = Math.abs(S.vel) / S.sp;
}
const cnt = new Uint8Array(128), seen = new Uint8Array(9);   // (not `ms`: frame(ms) already uses that name)

// ---- setup ----
function init() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const refW = Math.min(1100, W - 32); // tile grain pinned to the content column, not the viewport
  cw = ch = clamp(Math.round(refW / 125), 7, 12); // square cells
  ctx.font = '600 ' + Math.round(ch * .95) + 'px "DejaVu Sans Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  cols = Math.ceil(W / cw) + 1; rows = Math.ceil(H / ch) + 1; R = ch / cw; Hh = rows * R;
  sv0 = Hh * .68; kk = clamp((Math.ceil(refW / cw) + 1) / 170, .45, 1.15);
  ic = cols * .5; iw = cols * .3; peak = Hh * .03;
  CH = new Array(cols * rows).fill(' '); KEY = new Array(cols * rows).fill(''); AL = new Float32Array(cols * rows); TA = new Float32Array(cols * rows);
  SURF = new Float32Array(cols); SL = new Float32Array(cols);
  genCity();
  CL = Array.from({ length: 5 }, () => ({ x0: Math.random() * cols, y: sv0 * (.1 + Math.random() * .45), rx: 8 + Math.random() * 14,
    ry: 2 + Math.random() * 2, s: .6 + Math.random() * 1.2, p: Math.random() * 6, cx: 0 }));
  GU = Array.from({ length: 5 }, () => ({ x: Math.random() * cols, y: sv0 * (.15 + Math.random() * .35),
    v: 2 + Math.random() * 3, f: 6 + Math.random() * 3, ph: Math.random() * 6 }));
  SH = [
    mkShip(fFish, 5.6, 9.5, 9, -1, 2.4, 2, 2),
    mkShip(fSail, 7.5, 17, 13, 1, 3.6, 1, 3),
    mkShip(fSail, 7.5, 17, 23, -1, 4.2, 0, 5),
    mkFerry(0, fSail, 7.5, 17, 3, 3.4, 1, 6), mkFerry(1, fFish, 5.6, 9.5, 3.5, 2.8, 2, 7)
  ].sort((a, b) => a.z - b.z);
}

// ---- frame ----
let last = 0;
function frame(ms) {
  const dt = Math.min((ms - last) / 1000 || 0, .05); last = ms;
  T += dt;
  th = (th + dt * .015) % Math.PI;                       // half the old speed; wraps back to the start at the horizon
  const goal = dark ? 1 : 0;
  night += (goal - night) * Math.min(1, dt * 3); if (Math.abs(goal - night) < .002) night = goal;   // quick fade between modes
  palette(night);
  if (night !== lastN) {                                 // keep the page and the button in the same two colours
    lastN = night; const st = document.documentElement.style; st.setProperty('--bg', BGC); st.setProperty('--ink', INK);
  }

  for (const o of CEL) {                                 // light mode shows the sun, dark mode the moon
    o.on = (o.k === 'moon') === dark;
    const y0 = sv0 + o.r + 2;                            // both ends of the arc sit below the horizon, so the reset is never seen
    o.x = cols * .5 - Math.cos(th) * cols * .46; o.y = y0 - Math.sin(th) * (y0 - sv0 * .15);
  }
  for (const c of CL) c.cx = ((c.x0 + T * c.s) % (cols + 2 * c.rx + 20)) - c.rx - 10;
  for (let c = 0; c < cols; c++) { const x = c + .5; SURF[c] = surf(x); SL[c] = (surf(x + .5) - surf(x - .5)); }
  for (const S of SH) {
    if (S.ferry) ferryStep(S, dt);
    else {
      S.x += S.dir * S.sp * dt;
      if (S.dir > 0 && S.x > cols + S.rr) S.x = -S.rr; else if (S.dir < 0 && S.x < -S.rr) S.x = cols + S.rr;
    }
    const e = S.hl * S.s * .6, a = surf(S.x - e), b = surf(S.x + e);
    S.wl = (a + b) / 2 + S.z; S.m = (b - a) / (2 * e); S.th = -Math.atan(S.m) * .85; S.c = Math.cos(S.th); S.sn = Math.sin(S.th);
  }

  for (let row = 0; row < rows; row++) {
    const v = (row + .5) * R;
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col, x = col + .5;
      rc = ' '; rk = ''; ra = 0; rt = 0;
      if (v < sv0 + 2) skyCell(x, v, col, row);
      const hit = island(x, v, col, row), d = v - SURF[col];
      if (!hit && d >= 0) seaCell(x, v, col, row, d);
      for (const S of SH) {
        if (Math.abs(x - S.x) > S.rr || v < S.wl - S.hh || v > S.wl + 3) continue;
        let n = 0, tot = 0;
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
          const dx = x + (a - 1) / 3 - S.x, dy = -(v + (b - 1) / 3 * R - S.wl);
          let lx = (dx * S.c + dy * S.sn) / S.s; const ly = (-dx * S.sn + dy * S.c) / S.s;
          if (ly < 0) continue;
          if (S.dir < 0) lx = -lx;
          const m = S.f(lx, ly, S);
          if (m) { tot++; if (++cnt[m] === 1) seen[n++] = m; }
        }
        if (tot) {
          let best = seen[0];
          for (let k = 0; k < n; k++) if (cnt[seen[k]] > cnt[best]) best = seen[k];
          for (let k = 0; k < n; k++) cnt[seen[k]] = 0;
          shipSet(best, tot / 9, S);
        }
      }
      CH[i] = rc; KEY[i] = rk; AL[i] = ra; TA[i] = rt;
    }
  }

  const put = (c, r, g, k, a) => {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const i = r * cols + c; if (CH[i] !== ' ') return; CH[i] = g; KEY[i] = k; AL[i] = a; TA[i] = a;
  };
  // lighthouse beam
  if (night > .2) {
    const s = Math.sin(T * .9), lc = LX | 0, lr = ((LHt - 1.2) / R) | 0, side = s > 0 ? 1 : -1;
    for (let k = 3; k < 50; k++) {
      const a = night * Math.abs(s) * (1 - k / 50) * .8;
      put(lc + side * k, lr + (k > 20 ? 1 : 0), k % 2 ? '-' : '=', 'lamp', a);
    }
  }
  // gulls
  for (const g of GU) {
    const gx = ((g.x + g.v * T) % (cols + 20)) - 10, gy = g.y + Math.sin(T * .6 + g.ph) * 2, c0 = Math.floor(gx), fr = gx - c0;
    const up = Math.sin(T * g.f + g.ph) > 0, r0 = Math.round(gy / R - .5), al = 1 - night;
    for (let dx = -1; dx <= 1; dx++) { // three tiles: wings up (V) or down (inverted V)
      const rr = r0 + (dx === 0 ? (up ? 0 : -1) : (up ? -1 : 0));
      put(c0 + dx, rr, up ? 'v' : '^', 'gull', (1 - fr) * al); put(c0 + dx + 1, rr, up ? 'v' : '^', 'gull', fr * al);
    }
  }

  // draw
  ctx.globalAlpha = 1; ctx.fillStyle = BGC; ctx.fillRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, sv0 * cw);
  sky.addColorStop(0, SKYT); sky.addColorStop(1, SKYH);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, sv0 * cw);
  const sea = ctx.createLinearGradient(0, sv0 * cw, 0, H);
  sea.addColorStop(0, SEAT); sea.addColorStop(1, SEAB);
  ctx.fillStyle = sea; ctx.fillRect(0, sv0 * cw, W, H - sv0 * cw);
  let lk = '';
  const tiles = MODE !== 'glyphs', glyphs = MODE !== 'tiles';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, g = CH[i];
    if (g === ' ' || TA[i] <= .02) continue;
    const k = KEY[i], a = TA[i] * KT[k];
    if (k !== lk) ctx.fillStyle = KC[lk = k];
    if (tiles) {
      ctx.globalAlpha = a * (MODE === 'both' ? TILE : 1) * (.86 + .14 * hash(c, r, 7)); // slight per-tile variation
      if (k === 'star') ctx.fillRect(c * cw + cw * .3, r * ch + ch * .3, cw * .4, ch * .4);
      else ctx.fillRect(c * cw + 1, r * ch + 1, cw - 1, ch - 1);
    }
    if (glyphs) { ctx.globalAlpha = Math.min(1, a * 1.25); ctx.fillText(g, c * cw + cw / 2, r * ch + ch / 2); }
  }
  ctx.globalAlpha = 1;
  if (!document.hidden) requestAnimationFrame(frame);
}
// Pause the loop in background tabs; resume on return (dt clamp absorbs the gap).
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); }
});

window.addEventListener('resize', init);
const btn = document.getElementById('harbor-mode');
btn.addEventListener('click', () => {
  dark = !dark;
  btn.textContent = dark ? '☀' : '☾';
  btn.setAttribute('aria-pressed', String(dark));
  btn.setAttribute('aria-label', dark ? 'Switch to day mode' : 'Switch to night mode');
});
init();
requestAnimationFrame(frame);
