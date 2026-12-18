import * as THREE from 'three';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map();

const getMat = (c, rough = 0.85, metal = 0.05, style = 'concrete', repX = 2, repY = 2) => {
  const rx = Math.max(1, Math.min(6, Math.round(repX)));
  const ry = Math.max(1, Math.min(6, Math.round(repY)));
  const key = `${c}_${rough}_${metal}_${style}_${rx}_${ry}`;
  if (matCache.has(key)) return matCache.get(key);

  const k = document.createElement('canvas');
  k.width = k.height = 64;
  const g = k.getContext('2d');
  g.fillStyle = c;
  g.fillRect(0, 0, 64, 64);

  if (style === 'wood') {
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 64; y += 12) g.fillRect(0, y, 64, 1);
  } else if (style === 'metal') {
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 1, 64);
  } else if (style === 'snow') {
    for (let i = 0; i < 120; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(180,205,230,0.12)' : 'rgba(255,255,255,0.18)';
      g.fillRect((i * 19) % 64, (i * 29) % 64, 2, 1);
    }
  } else {
    g.strokeStyle = 'rgba(0,0,0,0.14)';
    g.lineWidth = 1;
    g.strokeRect(0, 0, 64, 64);
  }

  const t = new THREE.CanvasTexture(k);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: rough, metalness: metal });
  matCache.set(key, mat);
  return mat;
};

export function buildMap(scene) {
  const colliders = [];
  const shootables = [];
  const openings = [];
  let nid = 0;
  let oid = 0;

  scene.background = new THREE.Color(0xb8cade);
  scene.fog = new THREE.Fog(0xb8cade, 35, 110);

  const box = (x0, y0, z0, x1, y1, z1, color, o = {}) => {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const dz = Math.abs(z1 - z0);
    if (dx < 0.001 || dy < 0.001 || dz < 0.001) return null;
    const horiz = Math.max(dx, dz);
    const repX = o.repX ?? Math.max(1, horiz / 3.0);
    const repY = o.repY ?? Math.max(1, (dy > 0.35 ? dy : Math.min(dx, dz)) / 3.0);
    const style = o.style ?? (o.metal >= 0.4 ? 'metal' : (color === '#c29258' || color === '#9e7447' || color === '#b8864b' ? 'wood' : 'concrete'));

    const m = new THREE.Mesh(
      UNIT_BOX,
      getMat(color, o.rough ?? 0.85, o.metal ?? 0.05, style, repX, repY)
    );
    m.scale.set(dx, dy, dz);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = !!o.castShadow;
    m.receiveShadow = !o.noReceive;
    scene.add(m);

    if (!o.noshoot) shootables.push(m);
    const c = { id: 'w' + nid++, x0, y0, z0, x1, y1, z1, mesh: m, ...o };
    m.userData.c = c;
    if (!o.nocol) colliders.push(c);
    return c;
  };

  const doorOpening = (x0, y0, z0, x1, y1, z1) => {
    openings.push({ id: 'o' + oid++, type: 'door', box: [x0, y0, z0, x1, y1, z1] });
    const alongX = (x1 - x0) > (z1 - z0);
    const f = 0.08, pad = 0.025;
    if (alongX) {
      box(x0, y0 + 0.01, z0 - pad, x0 + f, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x1 - f, y0 + 0.01, z0 - pad, x1, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0, y1 - f, z0 - pad, x1, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
    } else {
      box(x0 - pad, y0 + 0.01, z0, x1 + pad, y1, z0 + f, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0 - pad, y0 + 0.01, z1 - f, x1 + pad, y1, z1, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0 - pad, y1 - f, z0, x1 + pad, y1, z1, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
    }
  };

  const winOpening = (x0, y0, z0, x1, y1, z1) => {
    openings.push({ id: 'o' + oid++, type: 'window', box: [x0, y0, z0, x1, y1, z1] });
    const alongX = (x1 - x0) > (z1 - z0);
    const f = 0.08, pad = 0.025;
    if (alongX) {
      box(x0, y0, z0 - pad, x0 + f, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x1 - f, y0, z0 - pad, x1, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0, y0, z0 - pad, x1, y0 + f, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0, y1 - f, z0 - pad, x1, y1, z1 + pad, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
    } else {
      box(x0 - pad, y0, z0, x1 + pad, y1, z0 + f, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0 - pad, y0, z1 - f, x1 + pad, y1, z1, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0 - pad, y0, z0, x1 + pad, y0 + f, z1, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
      box(x0 - pad, y1 - f, z0, x1 + pad, y1, z1, '#262b33', { nocol: true, noshoot: true, metal: 0.7 });
    }
  };

  const makeWallHelpers = (y0, y1, doorH) => ({
    wallX: (x0, x1, z, dX0 = null, dX1 = null, col = '#c29258', hard = false) => {
      const props = hard ? { kind: 'hard' } : { kind: 'soft', hp: 100 };
      const z0 = z - 0.15, z1 = z + 0.15;
      if (dX0 === null) {
        box(x0, y0, z0, x1, y1, z1, col, props);
      } else {
        if (dX0 > x0) box(x0, y0, z0, dX0, y1, z1, col, props);
        if (dX1 < x1) box(dX1, y0, z0, x1, y1, z1, col, props);
        box(dX0, y0 + doorH, z0, dX1, y1, z1, col, props);
        doorOpening(dX0, y0, z0 + 0.05, dX1, y0 + doorH, z1 - 0.05);
      }
    },
    wallZ: (x, z0, z1, dZ0 = null, dZ1 = null, col = '#c29258', hard = false) => {
      const props = hard ? { kind: 'hard' } : { kind: 'soft', hp: 100 };
      const x0 = x - 0.15, x1 = x + 0.15;
      if (dZ0 === null) {
        box(x0, y0, z0, x1, y1, z1, col, props);
      } else {
        if (dZ0 > z0) box(x0, y0, z0, x1, y1, dZ0, col, props);
        if (dZ1 < z1) box(x0, y0, dZ1, x1, y1, z1, col, props);
        box(x0, y0 + doorH, dZ0, x1, y1, dZ1, col, props);
        doorOpening(x0 + 0.05, y0, dZ0, x1 - 0.05, y0 + doorH, dZ1);
      }
    }
  });

  const snowSlab = (x0, z0, x1, z1) => {
    box(x0, -0.5, z0, x1, 3.0, z1, '#dde6f0', { rough: 0.95, style: 'snow' });
  };

  // Exterior Snow Ground & Frozen Lakes (Carved out over Expanded Basement & East Ramp)
  snowSlab(-150, -150, 150, -10);
  snowSlab(-150, 24, 150, 150);
  snowSlab(39, -10, 150, 24);
  snowSlab(-150, -10, -28, 24);
  snowSlab(-28, 12, -18, 24);
  snowSlab(26, 12, 39, 24);
  snowSlab(34, 2.5, 39, 12);

  // Frozen Lakes
  box(16, 3.0, -28, 36, 3.03, -14, '#7ea6c4', { rough: 0.2, metal: 0.25, noshoot: true });
  box(-10, 3.0, 25, 12, 3.03, 38, '#7ea6c4', { rough: 0.2, metal: 0.25, noshoot: true });

  // Perimeter Walkways (Split cleanly around West & East Ramps)
  box(-22, 3.0, -14, 39, 3.04, -10, '#5a626e', { noshoot: true });
  box(-22, 3.0, 12, 39, 3.04, 16, '#5a626e', { noshoot: true });
  box(34, 3.0, -10, 39, 3.04, -8.0, '#5a626e', { noshoot: true });
  box(34, 3.0, 2.5, 39, 3.04, 12, '#5a626e', { noshoot: true });
  box(-22, 3.0, -10, -18.3, 3.04, 12, '#5a626e', { noshoot: true });

  // Exterior Cover: Snowdrifts, Barriers, Railcars & East Substation
  box(34.5, 3.0, 4.5, 37.5, 4.2, 8.0, '#eef4fa', { vault: true, style: 'snow' });
  box(-11.0, 3.0, 13.0, -6.0, 4.1, 14.8, '#eef4fa', { vault: true, style: 'snow' });
  box(12.0, 3.0, 13.0, 17.0, 4.1, 14.8, '#eef4fa', { vault: true, style: 'snow' });
  box(-16.0, 3.0, -13.5, -11.0, 4.1, -12.0, '#4f5763', { vault: true });
  box(20.0, 3.0, -13.5, 25.0, 4.1, -12.0, '#4f5763', { vault: true });

  box(-28.0, 3.0, -12.0, -24.5, 6.2, -1.0, '#364554', { kind: 'hard', metal: 0.5, castShadow: true });
  box(-28.0, 3.0, 1.0, -24.5, 6.2, 12.0, '#4d392c', { kind: 'hard', style: 'wood', castShadow: true });
  box(-28.0, 6.2, -12.0, -24.5, 6.5, 12.0, '#e6eef7', { style: 'snow' });
  box(39.5, 3.0, -8.5, 43.0, 5.4, -4.5, '#3e4650', { kind: 'hard', metal: 0.6, castShadow: true });
  box(39.5, 3.0, 4.5, 43.0, 5.4, 8.5, '#3e4650', { kind: 'hard', metal: 0.6, castShadow: true });
  // =========================================================================
  // LEVEL 0: EXPANDED UNDERGROUND FACILITY (Zero-Overlap Walls & Ramps)
  // =========================================================================
  const L0 = makeWallHelpers(0, 2.98, 2.3);

  // 1. West Frozen Maintenance Exit Ramp (x: -18.2 to -14.0, z: 3.8 to 11.2)
  box(-18.2, -0.3, 3.8, -14.0, 0.05, 11.2, '#3d444e');
  box(-18.2, 0, 3.8, -18.0, 3.85, 11.2, '#4c5460');
  box(-18.2, 0, 11.0, -14.0, 3.85, 11.2, '#4c5460');
  box(-18.2, 3.0, 3.8, -14.0, 3.85, 4.0, '#4c5460');
  for (let i = 0; i < 12; i++) {
    box(-18.0, 0, 4.0 + i * 0.35, -14.0, 3.0 - i * 0.25, 4.0 + (i + 1) * 0.35, '#5a626e');
  }

  // 2. East Access Ramp (Descends North-to-South from z=-8.0 at y=3.0 to landing at z=-2.0..2.5 at y=0.0)
  box(34.0, -0.3, -8.0, 39.0, 0.05, 2.5, '#3d444e');
  box(38.8, 0, -8.0, 39.0, 3.85, 2.5, '#4c5460');
  box(34.0, 0, 2.3, 39.0, 3.85, 2.5, '#4c5460');
  box(34.0, 3.0, -8.0, 39.0, 3.85, -7.8, '#4c5460');
  for (let i = 0; i < 12; i++) {
    box(34.0, 0, -7.8 + i * 0.45, 38.8, 3.0 - i * 0.25, -7.8 + (i + 1) * 0.45, '#5a626e');
  }

  // 3. Basement Floors & Underground Roof Slabs
  box(-28.0, -0.3, -10.0, 34.0, 0.05, 12.0, '#313740');
  box(-18.0, -0.3, 12.0, 26.0, 0.05, 24.0, '#313740');

  box(-28.0, 2.85, -10.0, -18.2, 3.0, 12.0, '#454c57');
  box(-18.2, 2.85, -10.0, -14.0, 3.0, 3.8, '#454c57');
  box(-18.0, 2.85, 12.0, 26.0, 3.0, 24.0, '#454c57');
  box(26.0, 2.85, -10.0, 34.0, 3.0, 12.0, '#454c57');

  // 4. Outer Perimeter Walls of Expanded Basement
  box(-28.0, 0, -10.0, 34.0, 2.98, -9.7, '#434a54', { kind: 'hard' });
  box(-28.0, 0, -10.0, -27.7, 2.98, 12.0, '#434a54', { kind: 'hard' });
  box(-28.0, 0, 11.7, -18.0, 2.98, 12.0, '#434a54', { kind: 'hard' });
  box(-18.0, 0, 12.0, -17.7, 2.98, 24.0, '#434a54', { kind: 'hard' });
  box(-18.0, 0, 23.7, 26.0, 2.98, 24.0, '#434a54', { kind: 'hard' });
  box(25.7, 0, 12.0, 26.0, 2.98, 24.0, '#434a54', { kind: 'hard' });
  box(26.0, 0, 11.7, 34.0, 2.98, 12.0, '#434a54', { kind: 'hard' });

  // East & West Ramp Entry Doorways
  L0.wallZ(33.85, -9.7, 11.7, 0.0, 2.0, '#434a54', true);
  L0.wallZ(-13.85, 3.8, 11.7, 8.2, 10.2, '#434a54', true);

  // Zone A: Expanded Deep Utility Tunnels (West)
  L0.wallZ(-21.5, -9.7, 11.7, -4.0, -2.0, '#49505a', true);
  L0.wallX(-27.7, -14.0, 2.0, -25.5, -23.5, '#49505a', true);
  L0.wallZ(-13.85, -9.7, 3.8, -6.5, -4.5, '#9e7447', false);

  // Zone B: Electrical Vault 0.1 & Pumping Station 0.2 (North)
  L0.wallX(-13.7, -2.0, -2.4, -7.5, -5.5, '#49505a', true);
  L0.wallX(-2.0, 12.0, -2.4, 3.5, 5.5, '#9e7447', false);
  L0.wallX(12.0, 33.7, -2.4, 17.5, 19.5, '#49505a', true);
  L0.wallZ(-2.0, -9.7, -2.4, -7.2, -5.2, '#49505a', true);
  L0.wallZ(12.0, -9.7, -2.4, -6.5, -4.5, '#9e7447', false);

  // Zone C: Central Utility Corridor
  L0.wallZ(-4.5, -2.4, 4.5, 0.2, 2.2, '#49505a', true);
  L0.wallZ(9.5, -2.4, 4.5, 0.2, 2.2, '#9e7447', false);
  L0.wallZ(21.0, -2.4, 4.5, 0.2, 2.2, '#49505a', true);

  // Zone D: Expanded Cryo-Storage Wing (South — Non-Overlapping & Clear Stairs)
  L0.wallX(-13.7, -3.0, 4.5, -10.5, -8.5, '#49505a', true);
  L0.wallX(-3.0, 13.0, 4.5, 4.0, 6.0, '#9e7447', false);
  L0.wallX(13.0, 22.8, 4.5, 16.5, 18.5, '#49505a', true);

  L0.wallX(-17.7, -3.0, 11.85, -11.5, -9.5, '#49505a', true);
  L0.wallX(-3.0, 13.0, 11.85, 5.0, 7.0, '#9e7447', false);
  L0.wallX(13.0, 22.8, 11.85, 16.5, 18.5, '#49505a', true);

  L0.wallZ(-3.0, 4.5, 23.7, 15.5, 17.5, '#49505a', true);
  L0.wallZ(13.0, 4.5, 23.7, 15.5, 17.5, '#9e7447', false);

  // Basement Stairs up to Level 1
  for (let i = 0; i < 12; i++) {
    const yTop = (i + 1) * 0.25;
    const yBot = Math.max(0, yTop - 0.35);
    box(23.0, yBot, 5.5 + i * 0.5, 25.5, yTop, 5.5 + (i + 1) * 0.52, '#4b535e', { metal: 0.6 });
  }
  // =========================================================================
  // LEVEL 1: GROUND FLOOR SLAB, EXTERIOR SHELL & INTERIOR ROOMS
  // =========================================================================
  const L1 = makeWallHelpers(3.0, 5.98, 2.3);

  box(-13.7, 2.85, -9.7, 17.2, 3.0, 11.7, '#585e66');
  box(18.8, 2.85, -9.7, 22.9, 3.0, 11.7, '#585e66');
  box(17.2, 2.85, -9.7, 18.8, 3.0, 1.2, '#585e66');
  box(17.2, 2.85, 2.8, 18.8, 3.0, 11.7, '#585e66');
  box(22.9, 2.85, -9.7, 33.7, 3.0, 5.5, '#585e66');
  box(25.6, 2.85, 5.5, 33.7, 3.0, 11.7, '#585e66');
  box(22.9, 2.85, 11.5, 25.6, 3.0, 11.7, '#585e66');
  box(17.2, 2.88, 1.2, 18.8, 3.0, 2.8, '#b8864b', { kind: 'soft', hp: 70, floor: true });

  // Level 1: Exterior Walls, Doors & Windows
  box(-14.0, 3.0, -10.0, -6.0, 5.98, -9.7, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(-3.6, 3.0, -10.0, 14.0, 5.98, -9.7, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(16.4, 3.0, -10.0, 34.0, 5.98, -9.7, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(-6.0, 3.0, -10.0, -3.6, 3.95, -9.7, '#68717b', { kind: 'soft', hp: 120, vault: true });
  box(-6.0, 5.25, -10.0, -3.6, 5.98, -9.7, '#68717b', { kind: 'soft', hp: 120 });
  winOpening(-6.0, 3.95, -9.95, -3.6, 5.25, -9.75);
  box(14.0, 3.0, -10.0, 16.4, 3.95, -9.7, '#68717b', { kind: 'soft', hp: 120, vault: true });
  box(14.0, 5.25, -10.0, 16.4, 5.98, -9.7, '#68717b', { kind: 'soft', hp: 120 });
  winOpening(14.0, 3.95, -9.95, 16.4, 5.25, -9.75);

  box(-14.0, 3.0, 11.7, 4.0, 5.98, 12.0, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(7.0, 3.0, 11.7, 26.0, 5.98, 12.0, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(28.4, 3.0, 11.7, 34.0, 5.98, 12.0, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(4.0, 5.3, 11.7, 7.0, 5.98, 12.0, '#68717b', { kind: 'soft', hp: 120 });
  doorOpening(4.0, 3.0, 11.75, 7.0, 5.3, 11.95);
  box(26.0, 3.0, 11.7, 28.4, 3.95, 12.0, '#68717b', { kind: 'soft', hp: 120, vault: true });
  box(26.0, 5.25, 11.7, 28.4, 5.98, 12.0, '#68717b', { kind: 'soft', hp: 120 });
  winOpening(26.0, 3.95, 11.75, 28.4, 5.25, 11.95);

  box(-14.0, 3.0, -9.7, -13.7, 5.98, -2.0, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 3.0, 0.2, -13.7, 5.98, 11.7, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 5.3, -2.0, -13.7, 5.98, 0.2, '#68717b', { kind: 'soft', hp: 120 });
  doorOpening(-13.95, 3.0, -2.0, -13.75, 5.3, 0.2);

  box(33.7, 3.0, -9.7, 34.0, 5.98, 0.0, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(33.7, 3.0, 2.2, 34.0, 5.98, 11.7, '#586069', { kind: 'soft', hp: 140, castShadow: true });
  box(33.7, 5.3, 0.0, 34.0, 5.98, 2.2, '#68717b', { kind: 'soft', hp: 120 });
  doorOpening(33.75, 3.0, 0.0, 33.95, 5.3, 2.2);

  // Level 1: Interior Rooms
  L1.wallZ(-7.0, -9.7, 6.0, -1.0, 1.0, '#c29258', false);
  L1.wallZ(2.0, -9.7, 11.7, 2.0, 4.0, '#c29258', false);
  L1.wallX(-13.7, 2.0, 6.0, -3.0, -1.0, '#c29258', false);
  L1.wallZ(9.0, -9.7, 11.7, 0.5, 2.5, '#c29258', false);
  L1.wallX(9.0, 26.0, -3.0, 15.0, 17.0, '#c29258', false);
  L1.wallZ(26.0, -9.7, 11.7, 0.5, 2.5, '#c29258', false);

  // Level 1 -> Level 2 Stairs (Flush with y = 6.0 at z = -7.5)
  for (let i = 0; i < 12; i++) {
    const yTop = 3.0 + (i + 1) * 0.25;
    const yBot = Math.max(3.0, yTop - 0.35);
    box(3.5, yBot, -1.5 - (i + 1) * 0.5, 6.0, yTop, -1.5 - i * 0.5, '#48505b', { metal: 0.6 });
  }

  // =========================================================================
  // LEVEL 2: UPPER DECK, EXTERIOR SHELL & FLUSH INTERIOR ROOMS
  // =========================================================================
  const L2 = makeWallHelpers(6.0, 8.98, 2.3);

  box(-13.7, 5.85, -9.7, -9.5, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(-7.9, 5.85, -9.7, 3.4, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(-9.5, 5.85, -9.7, -7.9, 6.0, 1.0, '#4d5560', { metal: 0.45 });
  box(-9.5, 5.85, 2.6, -7.9, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(3.4, 5.85, -9.7, 6.1, 6.0, -7.5, '#4d5560', { metal: 0.45 });
  box(3.4, 5.85, -1.2, 6.1, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(6.1, 5.85, -9.7, 17.2, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(18.8, 5.85, -9.7, 33.7, 6.0, 11.7, '#4d5560', { metal: 0.45 });
  box(17.2, 5.85, -9.7, 18.8, 6.0, 1.2, '#4d5560', { metal: 0.45 });
  box(17.2, 5.85, 2.8, 18.8, 6.0, 11.7, '#4d5560', { metal: 0.45 });

  box(-9.5, 5.88, 1.0, -7.9, 6.0, 2.6, '#c29258', { kind: 'soft', hp: 70, floor: true });
  box(17.2, 5.88, 1.2, 18.8, 6.0, 2.8, '#c29258', { kind: 'soft', hp: 70, floor: true });

  // Level 2: Exterior Walls & Windows
  box(-14.0, 6.0, -10.0, 34.0, 8.98, -9.7, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 6.0, 11.7, 34.0, 8.98, 12.0, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 6.0, -9.7, -13.7, 8.98, -1.5, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 6.0, 0.9, -13.7, 8.98, 11.7, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(-14.0, 6.0, -1.5, -13.7, 6.95, 0.9, '#747e8b', { kind: 'soft', hp: 120, vault: true });
  box(-14.0, 8.25, -1.5, -13.7, 8.98, 0.9, '#747e8b', { kind: 'soft', hp: 120 });
  winOpening(-13.95, 6.95, -1.5, -13.75, 8.25, 0.9);

  box(33.7, 6.0, -9.7, 34.0, 8.98, -1.5, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(33.7, 6.0, 0.9, 34.0, 8.98, 11.7, '#646d79', { kind: 'soft', hp: 140, castShadow: true });
  box(33.7, 6.0, -1.5, 34.0, 6.95, 0.9, '#747e8b', { kind: 'soft', hp: 120, vault: true });
  box(33.7, 8.25, -1.5, 34.0, 8.98, 0.9, '#747e8b', { kind: 'soft', hp: 120 });
  winOpening(33.75, 6.95, -1.5, 33.95, 8.25, 0.9);

  // Level 2: Stairwell Guardrails
  box(3.25, 6.0, -7.5, 3.45, 7.05, -1.2, '#2d343e', { vault: true, metal: 0.7 });
  box(6.05, 6.0, -7.5, 6.25, 7.05, -1.2, '#2d343e', { vault: true, metal: 0.7 });
  box(3.25, 6.0, -7.65, 6.25, 7.05, -7.45, '#2d343e', { vault: true, metal: 0.7 });

  // West Wing & Command Center (Flush T-Junctions)
  L2.wallZ(-6.8, -9.7, 11.7, -3.5, -1.5, '#c29258', false);
  L2.wallX(-13.7, -6.8, 3.5, -11.2, -9.2, '#5a636e', true);
  L2.wallZ(2.2, -9.7, 2.5, -7.2, -5.2, '#5a636e', true);
  L2.wallX(-6.8, 2.2, 2.5, -3.2, -1.2, '#c29258', false);

  // Center Gantry & Observation Deck (Flush T-Junctions)
  L2.wallX(6.25, 14.5, -7.8, 9.5, 11.5, '#5a636e', true);
  L2.wallZ(9.2, -7.8, 11.7, -2.5, -0.5, '#c29258', false);
  L2.wallX(2.2, 9.2, 3.2, 4.8, 6.8, '#c29258', false);

  // East Wing, Server Room & Upper Control (Flush T-Junctions)
  L2.wallZ(15.8, -9.7, 11.7, 6.5, 8.5, '#c29258', false);
  L2.wallX(9.2, 15.8, 2.0, 11.5, 13.5, '#5a636e', true);
  L2.wallZ(21.5, -9.7, 11.7, -6.0, -4.0, '#c29258', false);
  L2.wallX(15.8, 21.5, -1.5, 17.6, 19.6, '#c29258', false);
  L2.wallX(15.8, 21.5, 5.5, 17.6, 19.6, '#c29258', false);
  L2.wallX(21.5, 33.7, 1.0, 26.5, 28.5, '#5a636e', true);
  // =========================================================================
  // ROOF, STRUCTURAL PILLARS & PROP HELPERS
  // =========================================================================
  box(-14.1, 8.9, -10.1, 13.0, 9.04, 12.1, '#333a44', { metal: 0.5, castShadow: true });
  box(14.6, 8.9, -10.1, 34.1, 9.04, 12.1, '#333a44', { metal: 0.5, castShadow: true });
  box(13.0, 8.9, -10.1, 14.6, 9.04, -1.0, '#333a44', { metal: 0.5 });
  box(13.0, 8.9, 0.6, 14.6, 9.04, 12.1, '#333a44', { metal: 0.5 });

  box(-13.9, 9.045, -9.9, 12.8, 9.16, 11.9, '#dce6f0', { nocol: true, noshoot: true, style: 'snow' });
  box(14.8, 9.045, -9.9, 33.9, 9.16, 11.9, '#dce6f0', { nocol: true, noshoot: true, style: 'snow' });
  box(13.0, 8.92, -1.0, 14.6, 9.08, 0.6, '#b8864b', { kind: 'soft', hp: 70, floor: true });

  box(-14.1, 9.04, -10.1, 34.1, 9.28, -9.9, '#2b313a', { nocol: true, noshoot: true, metal: 0.7 });
  box(-14.1, 9.04, 11.9, 34.1, 9.28, 12.1, '#2b313a', { nocol: true, noshoot: true, metal: 0.7 });
  box(-14.1, 9.04, -10.1, -13.9, 9.28, 12.1, '#2b313a', { nocol: true, noshoot: true, metal: 0.7 });
  box(33.9, 9.04, -10.1, 34.1, 9.28, 12.1, '#2b313a', { nocol: true, noshoot: true, metal: 0.7 });

  // Structural Steel I-Beam Columns & Overhead Ceiling Trusses
  const addPillar = (x, y0, y1, z) => {
    box(x - 0.16, y0, z - 0.16, x + 0.16, y1, z + 0.16, '#252a32', { metal: 0.75 });
  };
  for (const px of [-13.4, -3.5, 6.5, 16.5, 26.5, 33.4]) {
    addPillar(px, 3.0, 5.98, -9.4);
    addPillar(px, 3.0, 5.98, 11.4);
    addPillar(px, 6.0, 8.98, -9.4);
    addPillar(px, 6.0, 8.98, 11.4);
    box(px - 0.12, 5.65, -9.6, px + 0.12, 5.98, 11.6, '#292f38', { nocol: true, noshoot: true, metal: 0.7 });
    box(px - 0.12, 8.68, -9.6, px + 0.12, 8.98, 11.6, '#292f38', { nocol: true, noshoot: true, metal: 0.7 });
  }
  box(-12.0, 8.42, -5.2, 32.0, 8.67, -4.4, '#454e59', { nocol: true, noshoot: true, metal: 0.65 });

  const propCrate = (x0, y0, z0, x1, y1, z1, col = '#8c6239', vault = true) => {
    box(x0, y0, z0, x1, y1, z1, col, { vault, rough: 0.9, style: 'wood' });
    box(x0 - 0.015, y0 + 0.12, z0 - 0.015, x1 + 0.015, y0 + 0.2, z1 + 0.015, '#22262c', { nocol: true, noshoot: true, metal: 0.7 });
    box(x0 - 0.015, y1 - 0.2, z0 - 0.015, x1 + 0.015, y1 - 0.12, z1 + 0.015, '#22262c', { nocol: true, noshoot: true, metal: 0.7 });
  };

  const propTable = (x0, yFloor, z0, x1, z1, col = '#414a54') => {
    const h = 0.78, t = 0.08, leg = 0.09;
    box(x0, yFloor + h - t, z0, x1, yFloor + h, z1, col, { vault: true, metal: 0.5 });
    box(x0 + 0.04, yFloor, z0 + 0.04, x0 + 0.04 + leg, yFloor + h - t, z0 + 0.04 + leg, '#252a32', { nocol: true, noshoot: true, metal: 0.7 });
    box(x1 - 0.04 - leg, yFloor, z0 + 0.04, x1 - 0.04, yFloor + h - t, z0 + 0.04 + leg, '#252a32', { nocol: true, noshoot: true, metal: 0.7 });
    box(x0 + 0.04, yFloor, z1 - 0.04 - leg, x0 + 0.04 + leg, yFloor + h - t, z1 - 0.04, '#252a32', { nocol: true, noshoot: true, metal: 0.7 });
    box(x1 - 0.04 - leg, yFloor, z1 - 0.04 - leg, x1 - 0.04, yFloor + h - t, z1 - 0.04, '#252a32', { nocol: true, noshoot: true, metal: 0.7 });
  };

  const propServerRack = (x0, y0, z0, x1, y1, z1, ledHex = 0x33ff77) => {
    box(x0, y0, z0, x1, y1, z1, '#232830', { metal: 0.7, rough: 0.35 });
    const led = new THREE.Mesh(UNIT_BOX, new THREE.MeshBasicMaterial({ color: ledHex }));
    led.scale.set((x1 - x0) * 0.65, 0.05, 0.04);
    led.position.set((x0 + x1) / 2, y1 - 0.3, z1 + 0.02);
    scene.add(led);
  };

  const hatchFrame = (x0, yFloor, z0, x1, z1) => {
    const t = 0.08, y0 = yFloor + 0.005, y1 = yFloor + 0.035;
    box(x0 - t, y0, z0 - t, x1 + t, y1, z0, '#d4a017', { nocol: true, noshoot: true, metal: 0.5 });
    box(x0 - t, y0, z1, x1 + t, y1, z1 + t, '#d4a017', { nocol: true, noshoot: true, metal: 0.5 });
    box(x0 - t, y0, z0, x0, y1, z1, '#d4a017', { nocol: true, noshoot: true, metal: 0.5 });
    box(x1, y0, z0, x1 + t, y1, z1, '#d4a017', { nocol: true, noshoot: true, metal: 0.5 });
  };

  hatchFrame(17.2, 3.0, 1.2, 18.8, 2.8);
  hatchFrame(-9.5, 6.0, 1.0, -7.9, 2.6);
  hatchFrame(17.2, 6.0, 1.2, 18.8, 2.8);
  hatchFrame(13.0, 9.16, -1.0, 14.6, 0.6);

  // =========================================================================
  // COVER PROPS: LEVELS 0, 1 & 2
  // =========================================================================
  // Level 0 Props
  propCrate(-26.5, 0.05, -8.0, -23.5, 1.3, -6.0, '#48505b', true);
  box(-26.5, 0, 5.0, -23.0, 1.5, 8.5, '#354b5e', { vault: true, metal: 0.7 });
  box(-27.2, 2.2, -8.5, -27.0, 2.55, 10.5, '#d4a017', { nocol: true, noshoot: true, metal: 0.8 });

  propServerRack(-12.8, 0.05, -8.8, -11.6, 2.3, -5.5, 0xffaa00);
  propServerRack(-12.8, 0.05, -5.0, -11.6, 2.3, -3.2, 0x33ff77);
  box(-8.5, 0, -8.5, -5.5, 1.5, -6.5, '#272f38', { vault: true, metal: 0.7 });
  box(1.0, 0, -8.2, 4.0, 1.4, -6.2, '#354b5e', { vault: true, metal: 0.7 });
  box(6.5, 0, -8.2, 9.5, 1.4, -6.2, '#354b5e', { vault: true, metal: 0.7 });
  box(-1.5, 2.2, -7.4, 11.0, 2.55, -7.0, '#4fa3c7', { nocol: true, noshoot: true, metal: 0.8 });
  box(16.0, 0, -7.5, 21.0, 1.6, -5.0, '#3d594b', { vault: true, metal: 0.7 });
  propCrate(27.5, 0.05, -8.5, 31.0, 1.3, -6.2, '#48505b', true);

  propCrate(-1.5, 0.05, 0.2, 1.0, 1.15, 2.0, '#3a506b', true);
  propCrate(13.5, 0.05, -0.5, 16.0, 1.15, 1.3, '#48505b', true);

  box(1.0, 0, 6.8, 4.0, 1.55, 8.8, '#416178', { vault: true, metal: 0.6 });
  box(6.5, 0, 6.8, 9.5, 1.55, 8.8, '#416178', { vault: true, metal: 0.6 });
  box(-14.5, 0, 15.0, -10.5, 1.65, 18.5, '#416178', { vault: true, metal: 0.7 });
  box(1.5, 0, 15.5, 5.0, 1.65, 19.0, '#416178', { vault: true, metal: 0.7 });
  box(7.5, 0, 15.5, 11.0, 1.65, 19.0, '#416178', { vault: true, metal: 0.7 });
  propCrate(17.5, 0.05, 16.5, 21.5, 1.3, 19.5, '#5c7c94', true);

  // Level 1 Props
  box(-11.5, 3.0, -5.5, -9.0, 4.1, -4.2, '#465462', { vault: true, metal: 0.5 });
  box(-4.5, 3.0, -4.5, -1.5, 4.1, -3.2, '#465462', { vault: true, metal: 0.5 });
  box(13.5, 3.0, 2.0, 16.0, 4.05, 3.5, '#b8864b', { vault: true });
  box(29.0, 3.0, -3.5, 31.5, 4.05, -2.0, '#b8864b', { vault: true });
  propCrate(-12.5, 3.0, 3.2, -10.2, 4.1, 4.5, '#9e7040', true);
  propCrate(-9.2, 3.0, -0.5, -7.8, 3.85, 1.2, '#7d5630', true);
  propTable(-13.5, 3.0, -8.8, -12.1, -6.4, '#414a54');
  propCrate(10.5, 3.0, -1.8, 12.2, 4.1, -0.4, '#8c6239', true);
  propCrate(20.5, 3.0, 4.2, 22.4, 4.15, 5.8, '#465462', true);
  box(-6.8, 3.9, -9.68, 25.8, 4.12, -9.64, '#3d594b', { nocol: true, noshoot: true });
  propCrate(11.0, 3.0, -8.8, 13.8, 4.1, -7.5, '#4c5c48', true);
  propCrate(20.0, 3.0, -8.8, 22.5, 3.95, -7.4, '#aeb8c4', true);
  propCrate(27.2, 3.0, 3.8, 29.2, 4.1, 5.2, '#8c6239', true);
  propCrate(31.2, 3.0, -0.5, 32.8, 4.05, 1.2, '#3e4854', true);

  // Level 2 Props
  box(-13.68, 6.9, -9.68, 33.68, 7.12, -9.64, '#7a3529', { nocol: true, noshoot: true });
  propCrate(-12.5, 6.0, -7.5, -10.5, 7.05, -5.8, '#8c6239', true);
  propCrate(-12.2, 6.0, 6.5, -9.8, 7.1, 8.5, '#465462', true);
  box(-4.8, 6.0, -6.5, -1.2, 7.0, -4.8, '#354b5e', { vault: true, metal: 0.6 });
  propCrate(-2.5, 6.0, 5.0, -0.2, 7.05, 6.8, '#8c6239', true);
  propCrate(10.5, 6.0, -5.5, 12.8, 7.05, -3.8, '#48505b', true);
  propCrate(4.0, 6.0, 6.5, 6.5, 7.05, 8.2, '#8c6239', true);
  propCrate(11.0, 6.0, 5.5, 13.5, 7.05, 7.5, '#48505b', true);
  propCrate(22.5, 6.0, 4.0, 24.8, 7.1, 5.8, '#8c6239', true);
  propServerRack(25.0, 6.0, -8.8, 28.2, 8.2, -7.8, 0x33ff77);
  propServerRack(28.8, 6.0, -8.8, 32.0, 8.2, -7.8, 0xffaa00);
  box(26.5, 6.0, -4.5, 30.0, 7.0, -2.8, '#354b5e', { vault: true, metal: 0.6 });
  // =========================================================================
  // INTERIOR LIGHTING, BLIZZARD PARTICLES, TREES & TARGET DUMMIES
  // =========================================================================
  const addLight = (x, ceilingY, z, col = 0xffcf87, intensity = 26) => {
    const bulbY = ceilingY - 0.42;
    const l = new THREE.PointLight(col, intensity, 45, 1.2);
    l.castShadow = false;
    l.position.set(x, bulbY, z);
    scene.add(l);

    box(x - 0.45, bulbY + 0.02, z - 0.25, x + 0.45, bulbY + 0.08, z + 0.25, '#2b313a', { nocol: true, noshoot: true, metal: 0.7 });
    const fixture = new THREE.Mesh(UNIT_BOX, new THREE.MeshBasicMaterial({ color: col }));
    fixture.scale.set(0.76, 0.04, 0.36);
    fixture.position.set(x, bulbY, z);
    scene.add(fixture);
  };

  // Level 0 Multi-Wing Lights
  addLight(-24.5, 2.85, -3.0, 0xffcf87, 22);
  addLight(-24.5, 2.85, 7.0, 0x9fd0ff, 22);
  addLight(-8.5, 2.85, -6.0, 0xffcf87, 22);
  addLight(5.0, 2.85, -6.0, 0x9fd0ff, 24);
  addLight(22.0, 2.85, -5.5, 0xffcf87, 24);
  addLight(5.0, 2.85, 8.0, 0x7ce0ff, 24);
  addLight(4.0, 2.85, 18.0, 0x7ce0ff, 26);

  // Level 1 Multi-Room Lights
  addLight(-10.0, 5.85, 0.0, 0xffcf87, 26);
  addLight(5.5, 5.85, 1.0, 0xffcf87, 28);
  addLight(18.0, 5.85, 1.0, 0x9fd0ff, 26);
  addLight(29.5, 5.85, 1.0, 0xffcf87, 26);

  // Level 2 Multi-Room Lights
  addLight(-10.0, 8.9, -2.0, 0xffcf87, 26);
  addLight(-2.0, 8.9, -3.0, 0x9fd0ff, 26);
  addLight(10.0, 8.9, 1.0, 0xffcf87, 28);
  addLight(26.0, 8.9, -4.0, 0x9fd0ff, 26);
  addLight(26.0, 8.9, 6.0, 0xffcf87, 26);

  // Outdoor Blizzard Particles
  const snowCount = 260;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  const placeSnow = (i, randomY = true) => {
    let x, z;
    do {
      x = (Math.random() - 0.5) * 90;
      z = (Math.random() - 0.5) * 70;
    } while (x > -14.5 && x < 34.5 && z > -10.5 && z < 12.5);
    snowPos[i * 3] = x;
    snowPos[i * 3 + 1] = randomY ? (3.1 + Math.random() * 16) : 18.0;
    snowPos[i * 3 + 2] = z;
  };
  for (let i = 0; i < snowCount; i++) placeSnow(i, true);
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.8 })));

  // Perimeter Pine Forest
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b3d26, roughness: 1 });
  const pineSnow = new THREE.MeshStandardMaterial({ color: 0xe6eff7, roughness: 0.9 });
  const coneGeo = new THREE.ConeGeometry(1, 1, 5);
  for (let i = 0; i < 36; i++) {
    const x = (rnd() - 0.5) * 160;
    const z = (rnd() - 0.5) * 160;
    if (x > -34 && x < 45 && z > -24 && z < 26) continue;
    const h = 6 + rnd() * 5;
    const r = 2.3 + rnd();
    box(x - 0.3, 3.0, z - 0.3, x + 0.3, 3.0 + h, z + 0.3, '#3d2a1c', { noshoot: true, style: 'wood' });
    const c = new THREE.Mesh(coneGeo, pineMat);
    c.scale.set(r, h * 0.85, r);
    c.position.set(x, 3.0 + h * 0.78, z);
    scene.add(c);
    const cap = new THREE.Mesh(coneGeo, pineSnow);
    cap.scale.set(1.4, h * 0.35, 1.4);
    cap.position.set(x, 3.0 + h * 1.02, z);
    scene.add(cap);
  }

  // Practice Target Dummies
  const dummy = (x, z, y = 3.0) => {
    const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.2, 4, 8), new THREE.MeshStandardMaterial({ color: 0xaa4444 }));
    g.position.set(x, y + 0.88, z);
    scene.add(g);
    shootables.push(g);
    g.userData.target = {
      hp: 100,
      hit(d) {
        if (this.hp <= 0) return;
        this.hp -= d;
        g.material.emissive.setHex(0xff0000);
        setTimeout(() => g.material.emissive.setHex(0), 80);
        if (this.hp <= 0) {
          g.rotation.z = Math.PI / 2;
          g.position.y = y + 0.28;
          setTimeout(() => {
            this.hp = 100;
            g.rotation.z = 0;
            g.position.y = y + 0.88;
          }, 3000);
        }
      }
    };
  };

  dummy(-10.5, 2.5, 3.0);
  dummy(18.0, 2.0, 3.0);
  dummy(29.5, 2.5, 3.0);
  dummy(16.0, 1.5, 0.05);
  dummy(4.0, 2.0, 6.0);

  // =========================================================================
  // SIEGE-STYLE ATTACKER SPAWNS & DEFENDER BOMB SITES
  // =========================================================================
  const attackerSpawns = [
    { id: 'atk_south', name: 'SOUTH MAIN GATE',   pos: { x: 5.5,   y: 3.05, z: 18.0,  yaw: 0 } },
    { id: 'atk_west',  name: 'WEST RAILCARS',     pos: { x: -21.0, y: 3.05, z: 0.0,   yaw: -Math.PI / 2 } },
    { id: 'atk_east',  name: 'EAST SUBSTATION',   pos: { x: 37.0,  y: 3.05, z: 10.0,  yaw: Math.PI / 2 } },
    { id: 'atk_north', name: 'NORTH FROZEN LAKE', pos: { x: 10.0,  y: 3.05, z: -18.0, yaw: Math.PI } }
  ];

  const defenderSites = [
    {
      id: 'site_2f',
      name: '2F COMMAND & SERVER',
      spawn: { x: 10.0, y: 6.05, z: 0.0, yaw: 0 },
      bombA: { x: -3.0, y: 6.0, z: -3.5 },
      bombB: { x: 26.0, y: 6.0, z: -6.0 }
    },
    {
      id: 'site_1f_west',
      name: '1F ARCHIVES & DEPOT',
      spawn: { x: -4.0, y: 3.05, z: 1.0, yaw: 0 },
      bombA: { x: -10.5, y: 3.0, z: -2.0 },
      bombB: { x: -3.0, y: 3.0, z: 8.5 }
    },
    {
      id: 'site_1f_east',
      name: '1F KILL BOX & CONTROL',
      spawn: { x: 20.0, y: 3.05, z: 1.0, yaw: 0 },
      bombA: { x: 14.0, y: 3.0, z: 5.0 },
      bombB: { x: 29.5, y: 3.0, z: 4.5 }
    },
    {
      id: 'site_b1',
      name: 'B1 PUMPING & CRYO',
      spawn: { x: 5.0, y: 0.05, z: 1.0, yaw: 0 },
      bombA: { x: 4.0, y: 0.0, z: -5.5 },
      bombB: { x: 5.0, y: 0.0, z: 14.5 }
    }
  ];

  const makeBombProp = (colorHex) => {
    const grp = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.1, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x262c34, metalness: 0.7, roughness: 0.3 })
    );
    base.position.y = 0.55;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.45, 0.64),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    core.position.y = 0.65;
    grp.add(base, core);
    scene.add(grp);
    return grp;
  };

  const bombMeshA = makeBombProp(0xffaa00);
  const bombMeshB = makeBombProp(0xff4422);

  const setBombSite = (siteId) => {
    const site = defenderSites.find(s => s.id === siteId) || defenderSites[0];
    bombMeshA.position.set(site.bombA.x, site.bombA.y, site.bombA.z);
    bombMeshB.position.set(site.bombB.x, site.bombB.y, site.bombB.z);
    return site;
  };

  setBombSite('site_2f');

  let snowTick = 0;
  return {
    colliders,
    shootables,
    openings,
    attackerSpawns,
    defenderSites,
    setBombSite,
    spawn: attackerSpawns[0].pos,
    update(dt) {
      if ((snowTick++ & 1) !== 0) return;
      const step = dt * 2;
      const arr = snowGeo.attributes.position.array;
      for (let i = 0; i < snowCount; i++) {
        arr[i * 3] -= 2.2 * step;
        arr[i * 3 + 1] -= 4.5 * step;
        arr[i * 3 + 2] += 1.4 * step;
        const x = arr[i * 3], z = arr[i * 3 + 2];
        if (arr[i * 3 + 1] < 3.0 || (x > -14.5 && x < 34.5 && z > -10.5 && z < 12.5)) {
          placeSnow(i, false);
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
  };
}
