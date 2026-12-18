// Server-side AI bots: real server entities that walk a waypoint graph through the doorways/stairs, hold or plant/defuse objectives, and shoot.
import {OPERATORS} from '../src/operators/operators.js';import {T} from '../src/shared/weapon_table.js';

const N = {
  // Attacker Spawns (North Outdoor Driveway y=3.05)
  AS0: [-6, 3.05, -15], AS1: [-3, 3.05, -15], AS2: [0, 3.05, -15], AS3: [3, 3.05, -15], AS4: [6, 3.05, -15],

  // Outdoor Perimeter & Corners (keeps bots outside the building walls!)
  N_EXT: [0, 3.05, -11.5],
  NW_CORNER: [-14.2, 3.05, -12.5],
  NE_CORNER: [14.2, 3.05, -12.5],
  SW_CORNER: [-14.2, 3.05, 11.5],
  SE_CORNER: [14.2, 3.05, 11.5],
  NW_EXT: [-14.2, 3.05, -10.5],
  E_EXT: [14.2, 3.05, -5.6],
  S_EXT: [1.8, 3.05, 11.5],

  // Basement (y=0.05)
  B_STAIR_T: [-14.2, 3.05, -9.3],
  B_STAIR_B: [-14.2, 0.05, -5.4],
  B_DOOR: [-12.2, 0.05, -4.5],
  B_LAUNDRY: [-7.6, 0.05, -4.8],
  B_LS_DOOR: [-1.5, 0.05, -5.0],
  B_SUPPLY: [2.0, 0.05, -5.0],
  B_LB_DOOR: [-7.6, 0.05, 0.0],
  B_SB_DOOR: [4.3, 0.05, 0.0],
  B_BUNKER: [0.0, 0.05, 4.5],
  B_BLUE_B: [11.5, 0.05, 2.5],

  // 1st Floor (y=3.05)
  F1_BLUE_T: [11.5, 3.05, 8.8],
  F1_LOBBY: [0.0, 3.05, -5.5],
  F1_HALL: [0.0, 3.05, 1.5],
  F1_S_DOOR: [1.8, 3.05, 8.8],
  F1_KD_DOOR: [-4.1, 3.05, -1.6],
  F1_KITCHEN: [-8.5, 3.05, -5.5],
  F1_DINING: [-8.5, 3.05, 4.5],
  F1_EM_DOOR: [3.9, 3.05, 2.4],
  F1_E_DOOR: [11.5, 3.05, -5.6],
  F1_OFFICE: [8.5, 3.05, -4.5],
  SA: [8.5, 3.05, 3.5],

  // Main Staircase (1F y=3.05 -> 2F y=6.05)
  M_STAIR_B: [-1.0, 3.05, 2.5],
  M_STAIR_T: [-1.0, 6.05, 8.8],

  // 2nd Floor (y=6.05)
  F2_HALL_S: [0.0, 6.05, 5.5],
  F2_HALL_N: [0.0, 6.05, -4.5],
  F2_KD_DOOR: [-3.4, 6.05, -0.9],
  F2_KIDS: [-8.5, 6.05, -4.5],
  F2_DORMS_S: [-8.5, 6.05, 4.5],
  F2_AM_DOOR: [3.6, 6.05, -2.6],
  F2_ARMORY: [8.5, 6.05, -5.5],
  SB: [8.5, 6.05, 2.5],

  // Defender Spawns
  DS0: [8.5, 3.05, 3.5],
  DS1: [7.5, 3.05, -3.5],
  DS2: [-8.5, 3.05, -4.5],
  DS3: [8.5, 6.05, 2.5],
  DS4: [-8.5, 6.05, -4.5]
};

const ADJ = {};
const LINKS = [
  // Outdoor perimeter routing (around corners, never through walls)
  'AS0-NW_CORNER', 'AS0-N_EXT', 'AS1-N_EXT', 'AS2-N_EXT', 'AS3-N_EXT', 'AS4-N_EXT', 'AS4-NE_CORNER',
  'NW_CORNER-N_EXT', 'NE_CORNER-N_EXT',
  'NW_CORNER-NW_EXT', 'NW_EXT-B_STAIR_T', 'B_STAIR_T-B_STAIR_B', 'B_STAIR_B-B_DOOR',
  'NE_CORNER-E_EXT', 'E_EXT-F1_E_DOOR',
  'E_EXT-SE_CORNER', 'SE_CORNER-S_EXT', 'NW_EXT-SW_CORNER', 'SW_CORNER-S_EXT', 'S_EXT-F1_S_DOOR',

  // Basement Graph
  'B_DOOR-B_LAUNDRY', 'B_LAUNDRY-B_LS_DOOR', 'B_LS_DOOR-B_SUPPLY',
  'B_LAUNDRY-B_LB_DOOR', 'B_LB_DOOR-B_BUNKER', 'B_SUPPLY-B_SB_DOOR', 'B_SB_DOOR-B_BUNKER',
  'B_BUNKER-B_BLUE_B', 'B_BLUE_B-F1_BLUE_T',

  // 1st Floor Graph
  'N_EXT-F1_LOBBY', 'F1_LOBBY-F1_HALL', 'F1_HALL-F1_S_DOOR', 'F1_HALL-M_STAIR_B',
  'F1_LOBBY-F1_KD_DOOR', 'F1_KD_DOOR-F1_KITCHEN', 'F1_KITCHEN-F1_DINING',
  'F1_HALL-F1_EM_DOOR', 'F1_EM_DOOR-SA', 'SA-F1_OFFICE', 'F1_OFFICE-F1_E_DOOR',
  'SA-F1_BLUE_T',

  // 2nd Floor Graph
  'M_STAIR_T-F2_HALL_S', 'F2_HALL_S-F2_HALL_N',
  'F2_HALL_N-F2_KD_DOOR', 'F2_KD_DOOR-F2_KIDS', 'F2_KIDS-F2_DORMS_S',
  'F2_HALL_N-F2_AM_DOOR', 'F2_AM_DOOR-F2_ARMORY', 'F2_ARMORY-SB',

  // Defender Spawn Links
  'DS0-SA', 'DS1-F1_OFFICE', 'DS2-F1_KITCHEN', 'DS3-SB', 'DS4-F2_KIDS'
];

for (const e of LINKS) {
  const [a, b] = e.split('-');
  (ADJ[a] ??= []).push(b);
  (ADJ[b] ??= []).push(a);
}

const W = Object.fromEntries(T.map(r => [r[0], { dmg: r[3], pel: r[10] }]));
const DIFF = { easy: [1.2, 0.2], normal: [0.7, 0.35], hard: [0.4, 0.55] };
const SP = { ATK: ['AS0', 'AS1', 'AS2', 'AS3', 'AS4'], DEF: ['DS0', 'DS1', 'DS2', 'DS3', 'DS4'] };
const SITE = ['SA', 'SB'];

function path(a, b) {
  const prev = { [a]: null }, q = [a];
  while (q.length) {
    const n = q.shift();
    if (n === b) break;
    for (const m of ADJ[n] || []) if (!(m in prev)) { prev[m] = n; q.push(m); }
  }
  if (!(b in prev)) return [];
  const p = [];
  for (let n = b; n !== a; n = prev[n]) p.unshift(n);
  return p;
}

const nearest = s => {
  let b = null, d = 1e9;
  for (const k in N) {
    const n = N[k];
    if (Math.abs(n[1] - s.y) > 1.8) continue;
    const e = Math.hypot(n[0] - s.x, n[2] - s.z);
    if (e < d) { d = e; b = k; }
  }
  return b;
};

export function spawnBot(p) {
  const n = N[SP[p.team][p.idx % 5]];
  p.node = SP[p.team][p.idx % 5];
  p.st = { x: n[0], y: n[1], z: n[2], yaw: p.team === 'ATK' ? 0 : Math.PI, pitch: 0, cr: false, sp: false, ln: 0, rp: false, vt: false, w: 0 };
  p.path = []; p.goal = null; p.react = 0; p.cool = 0; p.hold = false;
}

export function botTick(r, dt, p, api) {
  if (!p.alive) return;
  const [react, acc] = DIFF[r.diff] || DIFF.normal, w = W[OPERATORS[p.op].primary], a = nearest(p.st);
  let tg = null, bd = 16;
  for (const e of api.list(r)) {
    if (e.team !== p.team && e.alive && e.st) {
      const d = Math.hypot(e.st.x - p.st.x, e.st.z - p.st.z), b = nearest(e.st);
      if (d < bd && Math.abs(e.st.y - p.st.y) < 1.8 && (a === b || ADJ[a]?.includes(b))) { bd = d; tg = e; }
    }
  }
  if (tg) {
    const dx = tg.st.x - p.st.x, dz = tg.st.z - p.st.z;
    p.st.yaw = Math.atan2(-dx, -dz); p.react += dt; p.cool -= dt; p.hold = false; p.st.sp = false;
    if (p.react >= react && p.cool <= 0) { p.cool = 0.3; if (Math.random() < acc * (1 - bd / 25)) api.dmg(r, p, tg, w.dmg * (w.pel > 1 ? 3 : 1)); }
    return;
  }
  p.react = 0;
  const goal = r.bomb ? SITE[r.bomb.site] : SITE[p.idx % 2];
  if (p.node === goal && !p.path.length) {
    p.hold = (p.team === 'ATK' && !r.bomb) || (p.team === 'DEF' && !!r.bomb);
    p.st.sp = false;
    return;
  }
  p.hold = false;
  if (p.goal !== goal || !p.path.length) { p.goal = goal; p.path = path(p.node, goal); }
  const t = N[p.path[0]];
  if (!t) return;
  const dx = t[0] - p.st.x, dy = t[1] - p.st.y, dz = t[2] - p.st.z, d = Math.hypot(dx, dy, dz), s = 3.5 * dt;
  p.st.sp = true;
  if (d <= s) { p.st.x = t[0]; p.st.y = t[1]; p.st.z = t[2]; p.node = p.path.shift(); }
  else { p.st.x += dx / d * s; p.st.y += dy / d * s; p.st.z += dz / d * s; }
  p.st.yaw = Math.atan2(-dx, -dz);
}
