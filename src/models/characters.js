import * as THREE from 'three';
import { OPERATORS } from '../operators/operators.js';
import { T } from '../shared/weapon_table.js';
import { gunModel, LEN } from './guns.js';

// High-detail procedural tactical operators (~1.75 m, facing -z, feet at y=0) with combat & Siege gadget animations.
const WP = Object.fromEntries(T.map(r => [r[0], { id: r[0], cat: r[2], supp: !!r[12] }]));

const SKIN_LIGHT = 0xd6a684;
const SKIN_TAN   = 0xb67e5a;
const SKIN_DARK  = 0x68432f;

const CFG = {
  RAVEN:     { cloth: 0x262b33, pants: 0x20242b, vest: 0x171a20, skin: SKIN_LIGHT, gear: 'gasmask',    back: 'rope_hammer', holster: true },
  VOLT:      { cloth: 0xc2c7ce, pants: 0x4b5546, vest: 0x8f7c5e, skin: SKIN_LIGHT, gear: 'volt_gog',   back: 'drone', shortSleeve: true, holster: true },
  BLAZE:     { cloth: 0x24282f, pants: 0x1e2127, vest: 0x181b21, skin: SKIN_DARK,  gear: 'collar',     back: 'heavy_pack', big: true },
  GHOST:     { cloth: 0x14161a, pants: 0x121418, vest: 0x0e1013, skin: SKIN_LIGHT, gear: 'balaclava',  back: 'nvg_rig', slim: true, holster: true },
  TORQUE:    { cloth: 0xd15d1d, pants: 0xbf5117, vest: 0x6e462b, skin: SKIN_TAN,   gear: 'beanie_gog', back: 'sledge' },
  BASTION:   { cloth: 0x3b444f, pants: 0x2c3644, vest: 0x917c5d, skin: SKIN_DARK,  gear: 'none',       back: 'canister', big: true, shortSleeve: true },
  STATIC:    { cloth: 0xcbc6b6, pants: 0x545d49, vest: 0x4b5741, skin: SKIN_LIGHT, gear: 'hair',       back: 'hammer', shortSleeve: true },
  BULWARK:   { cloth: 0x2b3037, pants: 0x24282f, vest: 0x20242a, skin: SKIN_TAN,   gear: 'juggernaut', back: 'shield', big: true },
  ECHO:      { cloth: 0x2a3d50, pants: 0x202f3f, vest: 0x192029, skin: SKIN_LIGHT, gear: 'echo_mask',  back: 'tablet', holster: true },
  FROSTBITE: { cloth: 0xd4dae2, pants: 0xbec6d1, vest: 0x21262e, skin: SKIN_LIGHT, gear: 'winter',     back: 'trap_case' }
};

export function buildOperator(name) {
  const o = OPERATORS[name];
  const c = CFG[name] || CFG.RAVEN;
  const g = new THREE.Group();
  const S = c.slim ? 0.94 : c.big ? 1.09 : 1.0;

  const mat = (col, r = 0.76, m = 0.08, e = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color: col, roughness: r, metalness: m, emissive: e, ...extra });

  const shirtMat = mat(c.cloth, 0.80, 0.05);
  const pantsMat = mat(c.pants, 0.84, 0.05);
  const vestMat  = mat(c.vest, 0.58, 0.18);
  const skinMat  = mat(c.skin, 0.70, 0.02);
  const blkMat   = mat(0x111317, 0.52, 0.28);
  const gearMat  = mat(0x2e343d, 0.42, 0.45);
  const tanPouch = mat(0x826d52, 0.70, 0.06);
  const hairMat  = mat(0x281c15, 0.85, 0.02);
  const glassMat = mat(0x162b3d, 0.12, 0.88, 0x0b2236);

  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cap = (r, len) => new THREE.CapsuleGeometry(r, len, 10, 18);
  const Cyl = (rt, rb, h, seg = 18) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const Sph = (r, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);

  const upper = new THREE.Group();
  g.add(upper);

  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = upper) => {
    const e = new THREE.Mesh(geo, m);
    e.position.set(x, y, z);
    e.rotation.set(rx, ry, rz);
    e.castShadow = true;
    parent.add(e);
    return e;
  };

  const UP = new THREE.Vector3(0, 1, 0);
  const limb = (a, b, r, m, parent = upper) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - r * 0.45), 10, 16), m);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // 1. ARTICULATED LEGS, THIGH HOLSTERS, KNEEPADS, SHIN GUARDS & COMBAT BOOTS
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.096 * S, 0.88, 0);

    // Muscular thigh & calf
    add(Cap(0.075 * S, 0.27), pantsMat, 0, -0.18, 0, 0, 0, 0, leg);
    add(Cap(0.063 * S, 0.29), pantsMat, 0, -0.55, 0.005, 0, 0, 0, leg);

    // Thigh strap + Drop-leg pistol holster (right leg) / mag pouch (left leg)
    add(Cyl(0.078 * S, 0.076 * S, 0.022, 16), blkMat, 0, -0.14, 0, 0, 0, 0, leg);
    add(Cyl(0.073 * S, 0.071 * S, 0.018, 16), blkMat, 0, -0.25, 0, 0, 0, 0, leg);
    if (s === -1 && c.holster) {
      add(B(0.036, 0.14, 0.095), blkMat, -0.076 * S, -0.19, -0.01, 0, 0, 0.05, leg);
      add(B(0.028, 0.055, 0.045), gearMat, -0.078 * S, -0.12, 0.01, -0.35, 0, 0, leg);
    } else {
      add(B(0.028, 0.11, 0.088), gearMat, s * 0.075 * S, -0.18, 0, 0, 0, 0, leg);
    }

    // Sculpted tactical kneepad + straps
    const kp = add(Sph(0.068 * S, 14, 12), blkMat, 0, -0.37, -0.024, 0, 0, 0, leg);
    kp.scale.set(0.95, 1.15, 0.72);
    add(B(0.085 * S, 0.055, 0.024), gearMat, 0, -0.37, -0.064 * S, 0, 0, 0, leg);

    // Heavy operators get armored shin plates
    if (c.big) {
      add(B(0.095 * S, 0.22, 0.032), gearMat, 0, -0.56, -0.056 * S, 0.04, 0, 0, leg);
    }

    // Combat boot ankle, toe box & lugged sole
    add(Cyl(0.060 * S, 0.068 * S, 0.14, 16), blkMat, 0, -0.77, 0, 0, 0, 0, leg);
    const boot = add(Cap(0.060 * S, 0.115), blkMat, 0, -0.82, -0.038, Math.PI / 2, 0, 0, leg);
    boot.scale.set(1.02, 1.0, 0.72);
    add(B(0.128 * S, 0.028, 0.225), gearMat, 0, -0.86, -0.035, 0, 0, 0, leg);

    g.add(leg);
    legs.push(leg);
  }
  // 2. TAPERED TORSO, BALLISTIC PLATE CARRIER & MOLLE WEBBING
  const pelvis = add(Cap(0.116 * S, 0.145 * S), pantsMat, 0, 0.90, 0, 0, 0, Math.PI / 2);
  pelvis.scale.set(1.02, 1.0, 0.74);

  // V-taper upper chest & trapezius yoke
  const torso = add(Cyl(0.172 * S, 0.142 * S, 0.44, 22), shirtMat, 0, 1.17, 0);
  torso.scale.set(1.16, 1.0, 0.68);
  const shoulders = add(Cap(0.088 * S, 0.24 * S), shirtMat, 0, 1.35, 0, 0, 0, Math.PI / 2);
  shoulders.scale.set(1.0, 0.85, 0.78);

  // Fitted tactical vest + beveled ballistic front & back plates
  const vestCore = add(Cyl(0.176 * S, 0.154 * S, 0.34, 22), vestMat, 0, 1.18, 0);
  vestCore.scale.set(1.16, 1.0, 0.75);
  add(B(0.21 * S, 0.26, 0.028), vestMat, 0, 1.21, -0.124 * S, -0.05);
  add(B(0.17 * S, 0.18, 0.018), gearMat, 0, 1.24, -0.134 * S, -0.05);
  add(B(0.21 * S, 0.28, 0.028), vestMat, 0, 1.20, 0.124 * S, 0.04);

  // Shoulder straps & quick-release buckles
  for (const s of [-1, 1]) {
    add(Cap(0.024, 0.17 * S), vestMat, s * 0.098 * S, 1.38, 0, Math.PI / 2, 0, 0);
    add(B(0.036, 0.042, 0.018), blkMat, s * 0.098 * S, 1.31, -0.125 * S);
  }

  // Tactical duty belt + hip utility pouches
  const belt = add(Cyl(0.156 * S, 0.156 * S, 0.056, 22), blkMat, 0, 0.94, 0);
  belt.scale.set(1.13, 1.0, 0.73);
  add(B(0.065, 0.052, 0.022), gearMat, 0, 0.94, -0.118 * S);
  for (const bx of [-0.145, 0.145]) {
    add(B(0.058, 0.080, 0.062), gearMat, bx * S, 0.94, -0.075 * S);
  }

  // Triple front mag pouches + radio/admin pouch
  const pouchMat = (c.vest === 0x8f7c5e || c.vest === 0x917c5d) ? tanPouch : gearMat;
  for (const px of [-0.072, 0, 0.072]) {
    add(B(0.058 * S, 0.095, 0.034), pouchMat, px * S, 1.10, -0.136 * S);
    add(B(0.062 * S, 0.022, 0.038), blkMat, px * S, 1.145, -0.137 * S);
  }
  add(B(0.042, 0.085, 0.028), blkMat, 0.085 * S, 1.27, -0.134 * S);
  add(Cyl(0.005, 0.005, 0.11, 8), blkMat, 0.098 * S, 1.34, -0.134 * S);

  // 3. WEAPON, SHOULDER PAULDRONS & TWO-HANDED COMBAT GRIP
  const w = WP[o.primary];
  const gun = gunModel(w.cat, { id: w.id, supp: w.supp, accent: o.color });
  const gunPos = new THREE.Vector3(-0.085 * S, 1.22, -0.26);
  gun.position.copy(gunPos);
  gun.rotation.y = 0.06;
  gun.scale.setScalar(0.92);
  upper.add(gun);

  const forearmMat = c.shortSleeve ? skinMat : shirtMat;
  const gunLen = LEN[w.cat] || 0.5;

  const combatArms = new THREE.Group();
  upper.add(combatArms);

  const rSh = new THREE.Vector3(-0.185 * S, 1.33, 0.00);
  const rEl = new THREE.Vector3(-0.220 * S, 1.14, -0.07);
  const rHd = new THREE.Vector3(gunPos.x, gunPos.y - 0.062, gunPos.z - 0.028);
  add(Sph(0.052 * S, 16, 12), shirtMat, rSh.x, rSh.y, rSh.z, 0, 0, 0, combatArms);
  add(B(0.032, 0.11, 0.085), gearMat, rSh.x - 0.036 * S, rSh.y - 0.02, rSh.z, 0, 0, 0.18, combatArms);
  limb(rSh, rEl, 0.043 * S, shirtMat, combatArms);
  add(Sph(0.039 * S, 12, 10), gearMat, rEl.x, rEl.y, rEl.z, 0, 0, 0, combatArms);
  limb(rEl, rHd, 0.035 * S, forearmMat, combatArms);
  add(Sph(0.038, 12, 10), blkMat, rHd.x, rHd.y, rHd.z, 0, 0, 0, combatArms);

  const lSh = new THREE.Vector3(0.185 * S, 1.33, 0.00);
  const lEl = new THREE.Vector3(0.148 * S, 1.13, -0.20);
  const lHd = new THREE.Vector3(gunPos.x - 0.015, gunPos.y - 0.018, gunPos.z - gunLen * 0.42);
  add(Sph(0.052 * S, 16, 12), shirtMat, lSh.x, lSh.y, lSh.z, 0, 0, 0, combatArms);
  add(B(0.032, 0.11, 0.085), gearMat, lSh.x + 0.036 * S, lSh.y - 0.02, lSh.z, 0, 0, -0.18, combatArms);
  limb(lSh, lEl, 0.043 * S, shirtMat, combatArms);
  add(Sph(0.039 * S, 12, 10), gearMat, lEl.x, lEl.y, lEl.z, 0, 0, 0, combatArms);
  limb(lEl, lHd, 0.035 * S, forearmMat, combatArms);
  add(Sph(0.038, 12, 10), blkMat, lHd.x, lHd.y, lHd.z, 0, 0, 0, combatArms);

  // Third-person Siege Barricading / Reinforcing Animated Arms
  const workArms = new THREE.Group();
  workArms.visible = false;
  upper.add(workArms);
  const workPivots = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.188 * S, 1.33, 0);
    add(Sph(0.050 * S, 12, 10), shirtMat, 0, 0, 0, 0, 0, 0, sh);
    add(Cap(0.041 * S, 0.18), shirtMat, 0, -0.04, -0.10, Math.PI / 2.4, 0, 0, sh);
    add(Cap(0.035 * S, 0.19), forearmMat, -s * 0.03, 0.02, -0.26, Math.PI / 2.1, 0, 0, sh);
    add(Sph(0.038, 10, 8), blkMat, -s * 0.05, 0.05, -0.37, 0, 0, 0, sh);
    workArms.add(sh);
    workPivots.push(sh);
  }
  // 4. NECK, SCULPTED HEAD & SIGNATURE HEADGEAR
  add(Cyl(0.045, 0.056, 0.08, 16), skinMat, 0, 1.42, 0);
  const hy = 1.545;
  const head = add(Sph(0.096, 22, 18), (c.gear === 'balaclava' || c.gear === 'gasmask') ? blkMat : skinMat, 0, hy, -0.005);
  head.scale.set(0.91, 1.11, 0.98);

  const dome = (r, y, m) => {
    const d = add(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, y, -0.005);
    d.scale.set(0.94, 1.05, 1.0);
    return d;
  };
  const faceFeatures = () => {
    // Nose bridge + brow ridge + eyes for realistic human faces
    add(B(0.018, 0.032, 0.024), skinMat, 0, hy - 0.005, -0.096, -0.15);
    add(B(0.078, 0.012, 0.016), hairMat, 0, hy + 0.024, -0.092);
    for (const s of [-1, 1]) {
      add(Sph(0.012, 10, 8), mat(0xf4f6f8, 0.3), s * 0.033, hy + 0.010, -0.091);
      add(Sph(0.007, 10, 8), blkMat, s * 0.033, hy + 0.010, -0.097);
    }
  };

  if (c.gear === 'gasmask') {
    // RAVEN: Ballistic helmet + twin-filter respirator + reflective dark goggles
    dome(0.106, hy + 0.005, gearMat);
    add(Cap(0.044, 0.042), gearMat, 0, hy - 0.048, -0.082, 0.32);
    add(Cyl(0.020, 0.024, 0.032, 14), blkMat, 0, hy - 0.072, -0.102, Math.PI / 2.2);
    for (const s of [-1, 1]) {
      const filt = add(Cyl(0.029, 0.029, 0.046, 16), blkMat, s * 0.052, hy - 0.058, -0.102, Math.PI / 2);
      filt.rotation.y = s * 0.38;
      add(Cyl(0.031, 0.031, 0.010, 16), gearMat, s * 0.062, hy - 0.058, -0.120, Math.PI / 2, s * 0.38);
      add(Cyl(0.021, 0.021, 0.016, 16), glassMat, s * 0.035, hy + 0.012, -0.096, Math.PI / 2);
      add(new THREE.TorusGeometry(0.022, 0.004, 8, 16), gearMat, s * 0.035, hy + 0.012, -0.103);
    }
  } else if (c.gear === 'volt_gog') {
    // VOLT: Hair + tactical comms headset + flip-down multi-lens recon goggles
    dome(0.101, hy + 0.01, hairMat);
    add(Cap(0.034, 0.068), hairMat, 0, hy + 0.088, -0.02, 0.15, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.104, 0.009, 8, 20, Math.PI), gearMat, 0, hy + 0.01, 0.01);
    for (const s of [-1, 1]) {
      add(Cyl(0.028, 0.028, 0.024, 14), gearMat, s * 0.100, hy, 0.01, 0, 0, Math.PI / 2);
      add(Cyl(0.020, 0.020, 0.032, 16), glassMat, s * 0.037, hy + 0.044, -0.106, Math.PI / 2);
      add(new THREE.TorusGeometry(0.021, 0.004, 8, 16), tanPouch, s * 0.037, hy + 0.044, -0.120);
    }
    add(B(0.112, 0.032, 0.026), gearMat, 0, hy + 0.044, -0.095);
    add(Cyl(0.004, 0.004, 0.08, 8), blkMat, -0.095, hy - 0.02, -0.05, 0.4, 0, -0.5);
    faceFeatures();
  } else if (c.gear === 'collar') {
    // BLAZE: Short crop hair + heavy EOD blast collar
    dome(0.100, hy + 0.01, hairMat);
    const collar = add(Cyl(0.182, 0.205, 0.11, 22, 1, true), vestMat, 0, 1.40, 0);
    collar.scale.set(1.08, 1.0, 0.80);
    faceFeatures();
  } else if (c.gear === 'balaclava') {
    // GHOST: Full matte-black tactical balaclava with eye cutout
    add(B(0.092, 0.025, 0.020), skinMat, 0, hy + 0.010, -0.093);
    faceFeatures();
  } else if (c.gear === 'beanie_gog') {
    // TORQUE: Knit beanie + wide amber-tinted snow goggles + full beard
    dome(0.105, hy + 0.012, mat(0x4a3525));
    add(new THREE.TorusGeometry(0.098, 0.014, 10, 22), mat(0x3a281c), 0, hy + 0.016, -0.005, Math.PI / 2);
    add(B(0.138, 0.036, 0.032), glassMat, 0, hy + 0.056, -0.096);
    const beard = add(Sph(0.092, 16, 12), hairMat, 0, hy - 0.042, -0.016);
    beard.scale.set(0.94, 0.88, 0.96);
    faceFeatures();
  } else if (c.gear === 'juggernaut') {
    // BULWARK: Armored juggernaut neck guard + heavy shoulder pauldrons
    dome(0.100, hy + 0.01, hairMat);
    const collar = add(Cyl(0.195, 0.218, 0.13, 22, 1, true), gearMat, 0, 1.41, 0);
    collar.scale.set(1.08, 1.0, 0.80);
    for (const s of [-1, 1]) {
      add(B(0.082, 0.14, 0.19), gearMat, s * 0.232, 1.33, 0, 0, 0, -s * 0.16);
    }
    faceFeatures();
  } else if (c.gear === 'echo_mask') {
    // ECHO: Spiky dark hair + comms headset with antenna + lower tactical mask
    dome(0.102, hy + 0.02, hairMat);
    add(Cap(0.036, 0.075), hairMat, 0, hy + 0.096, -0.02, 0.2, 0, Math.PI / 2);
    for (const s of [-1, 1]) add(Cyl(0.026, 0.026, 0.024, 14), blkMat, s * 0.100, hy, 0.01, 0, 0, Math.PI / 2);
    add(Cyl(0.004, 0.004, 0.18, 8), blkMat, -0.100, hy + 0.115, 0.02);
    const mask = add(Sph(0.092, 16, 12), blkMat, 0, hy - 0.04, -0.018);
    mask.scale.set(0.94, 0.85, 0.96);
    faceFeatures();
  } else if (c.gear === 'winter') {
    // FROSTBITE: Black knit cap + face gaiter + white fur-lined parka hood
    dome(0.104, hy + 0.012, blkMat);
    const gaiter = add(Sph(0.092, 16, 12), gearMat, 0, hy - 0.04, -0.018);
    gaiter.scale.set(0.94, 0.85, 0.96);
    const hood = add(new THREE.TorusGeometry(0.134, 0.042, 12, 22), mat(0xeaf0f6), 0, 1.40, 0, Math.PI / 2);
    hood.scale.set(1.12, 0.84, 1.0);
    faceFeatures();
  } else {
    // BASTION / STATIC: Clean tactical hair + full face
    dome(0.100, hy + 0.01, hairMat);
    faceFeatures();
  }
  // 5. SIGNATURE BACKPACKS & GADGETS
  let droneGrp = null;
  const wristPos = new THREE.Vector3().lerpVectors(lEl, lHd, 0.52);

  if (c.back === 'rope_hammer') {
    const rope = add(new THREE.TorusGeometry(0.068, 0.018, 10, 18), tanPouch, -0.185, 0.92, -0.02);
    rope.rotation.y = Math.PI / 2;
    add(Cyl(0.012, 0.012, 0.30, 10), blkMat, 0.185, 0.86, 0);
    add(B(0.098, 0.034, 0.034), gearMat, 0.185, 0.71, 0);
  } else if (c.back === 'drone') {
    add(B(0.048, 0.018, 0.064), mat(0x103848, 0.2, 0.8, 0x187090), wristPos.x + 0.022, wristPos.y + 0.018, wristPos.z, 0, 0.3, -0.35, combatArms);
    droneGrp = new THREE.Group();
    droneGrp.position.set(0.27, 1.52, 0.02);
    add(B(0.098, 0.028, 0.098), blkMat, 0, 0, 0, 0, 0, 0, droneGrp);
    for (const rx of [-0.088, 0.088]) {
      for (const rz of [-0.088, 0.088]) {
        limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(rx, 0.01, rz), 0.006, blkMat, droneGrp);
        add(Cyl(0.046, 0.046, 0.005, 16), gearMat, rx, 0.016, rz, 0, 0, 0, droneGrp);
      }
    }
    upper.add(droneGrp);
  } else if (c.back === 'heavy_pack') {
    add(B(0.38, 0.48, 0.060), vestMat, 0, 1.22, 0.145);
    add(B(0.28, 0.36, 0.030), gearMat, 0, 1.22, 0.178);
  } else if (c.back === 'nvg_rig') {
    add(B(0.068, 0.092, 0.046), gearMat, 0.08, 1.24, -0.142);
    add(Cyl(0.023, 0.023, 0.054, 14), glassMat, 0.08, 1.20, -0.172, Math.PI / 2);
    add(B(0.084, 0.115, 0.084), gearMat, 0.175, 0.84, 0.02);
  } else if (c.back === 'sledge') {
    add(Cyl(0.015, 0.015, 0.68, 10), tanPouch, -0.04, 1.26, 0.145, 0, 0, 0.55);
    add(B(0.18, 0.080, 0.080), gearMat, -0.20, 1.53, 0.145, 0, 0, 0.55);
  } else if (c.back === 'canister') {
    add(B(0.26, 0.33, 0.078), tanPouch, 0, 1.18, 0.145);
    add(Cyl(0.052, 0.052, 0.20, 16), mat(0xc22828, 0.38, 0.42), 0.185, 0.93, 0.02);
  } else if (c.back === 'hammer') {
    add(Cyl(0.011, 0.011, 0.25, 10), tanPouch, 0.175, 0.88, 0);
    add(B(0.088, 0.028, 0.028), gearMat, 0.175, 1.00, -0.02);
  } else if (c.back === 'shield') {
    const shieldGlass = mat(0x3a4856, 0.15, 0.7, 0, { transparent: true, opacity: 0.55 });
    add(B(0.48, 0.86, 0.032), gearMat, 0, 1.14, 0.165, 0, 0, 0.12);
    add(B(0.22, 0.18, 0.040), shieldGlass, 0, 1.35, 0.170, 0, 0, 0.12);
  } else if (c.back === 'tablet') {
    add(B(0.155, 0.105, 0.024), mat(0x153545, 0.2, 0.8, 0x156585), 0, 1.20, -0.142, -0.35);
    add(B(0.048, 0.018, 0.064), mat(0x154565, 0.2, 0.8, 0x2088cc), wristPos.x + 0.022, wristPos.y + 0.018, wristPos.z, 0, 0.3, -0.35, combatArms);
  } else if (c.back === 'trap_case') {
    add(B(0.068, 0.27, 0.23), gearMat, -0.215, 0.90, -0.08);
    add(B(0.075, 0.17, 0.16), blkMat, -0.215, 0.90, -0.08);
  }

  // Procedural walk/run stride + Third-Person Siege Barricade & Reinforce Animations
  let phase = Math.random() * 6.28;
  g.userData.animate = (dt, speed, busy = 0) => {
    if (droneGrp) {
      droneGrp.position.y = 1.52 + Math.sin(performance.now() * 0.005) * 0.025;
    }
    if (busy > 0) {
      combatArms.visible = false;
      workArms.visible = true;
      gun.position.set(0, 1.12, -0.14);
      gun.rotation.set(0.4, 1.1, 0.4);
      const lift = Math.sin(Math.min(1, busy * 1.4) * Math.PI * 0.5) * 0.55;
      const hammer = busy > 0.65 ? Math.sin(busy * 28) * 0.22 : 0;
      workPivots[0].rotation.x = lift + hammer;
      workPivots[1].rotation.x = lift - hammer;
      upper.rotation.x = -0.08;
    } else {
      combatArms.visible = true;
      workArms.visible = false;
      gun.position.copy(gunPos);
      gun.rotation.set(0, 0.06, 0);
      upper.rotation.x = 0;
    }

    if (speed > 0.2 && busy <= 0) {
      phase += dt * Math.min(14, speed * 3.2);
      const swing = Math.sin(phase) * Math.min(0.65, speed * 0.16);
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      upper.position.y = Math.abs(Math.cos(phase)) * 0.022;
      upper.rotation.z = Math.sin(phase) * 0.022;
    } else {
      const damp = Math.max(0, 1 - dt * 10);
      legs[0].rotation.x *= damp;
      legs[1].rotation.x *= damp;
      upper.position.y *= damp;
      upper.rotation.z *= damp;
    }
  };

  return g;
}
let cache = null;
export function portraits() {
  if (cache) return cache;
  cache = {};
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(300, 380);
    r.setClearColor(0, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 300 / 380, 0.1, 20);
    cam.position.set(-0.95, 1.42, 2.55);
    cam.lookAt(0, 1.02, 0);

    // 3-point studio lighting so dark gear (Raven, Blaze, Ghost) shows crisp edge highlights
    sc.add(new THREE.HemisphereLight(0xdce8ff, 0x384454, 1.5));
    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.5);
    keyLight.position.set(-2.2, 3.2, 3.0);
    sc.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x55aaff, 1.8);
    rimLight.position.set(2.5, 2.4, -2.2);
    sc.add(rimLight);

    for (const n of Object.keys(OPERATORS)) {
      const m = buildOperator(n);
      m.rotation.y = 0.52;
      sc.add(m);
      r.render(sc, cam);
      cache[n] = r.domElement.toDataURL();
      sc.remove(m);
    }
    r.dispose();
    r.forceContextLoss?.();
  } catch {}
  return cache;
}
