import * as THREE from 'three';
// Procedural weapon models + customizable hollow see-through 3D Siege optics & 3D Loadout previews.
const M = (c, m, r, extra = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...extra });

const gunmetal  = M(0x464d57, 0.78, 0.34);
const charcoal  = M(0x2d323a, 0.80, 0.36);
const darkMetal = M(0x16191f, 0.88, 0.28);
const polymer   = M(0x22262d, 0.18, 0.62);
const fdeTan    = M(0xa68a66, 0.25, 0.55);
const scarTan   = M(0xb29772, 0.32, 0.50);
const oliveDrab = M(0x647258, 0.28, 0.54);
const acogGreen = M(0x3e7848, 0.45, 0.36, { emissive: 0x0c2812 });
const silver    = M(0xc2cad4, 0.92, 0.20);
const woodGrip  = M(0x75492e, 0.14, 0.64);
const chrome    = M(0xd6dce4, 0.94, 0.16);

export const LEN = { AR: 0.54, SMG: 0.42, SG: 0.62, PST: 0.24 };
export const muzzleZ = (cat, supp) => -(cat === 'PST' ? LEN.PST : LEN[cat] * 1.15) - (supp ? 0.15 : 0);

function extrudeProfile(pts, width, mat, bevel = 0.004) {
  const shape = new THREE.Shape();
  shape.moveTo(-pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(-pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.006, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2 + bevel, 0, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export function gunModel(cat, { id = '', supp = false, sight = 'default', accent = 0xd35400 } = {}) {
  const g = new THREE.Group();
  const L = LEN[cat];
  g.userData.optic = { type: 'iron', zoom: 1.15, eyeY: 0.068 };

  const box = (w, h, l, x, y, z, mat = charcoal, rx = 0, ry = 0, rz = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    b.position.set(x, y, z);
    b.rotation.set(rx, ry, rz);
    b.castShadow = true;
    g.add(b);
    return b;
  };

  const cyl = (r, l, x, y, z, mat = charcoal, segs = 18, rBot = r) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, rBot, l, segs), mat);
    c.rotation.x = Math.PI / 2;
    c.position.set(x, y, z);
    c.castShadow = true;
    g.add(c);
    return c;
  };

  const cap = (r, l, x, y, z, mat = polymer, rx = 0, ry = 0, rz = 0) => {
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 14), mat);
    c.position.set(x, y, z);
    c.rotation.set(rx, ry, rz);
    c.castShadow = true;
    g.add(c);
    return c;
  };

  const prof = (pts, width, mat, bevel = 0.004) => {
    const m = extrudeProfile(pts, width, mat, bevel);
    g.add(m);
    return m;
  };

  const lensGlass = new THREE.MeshStandardMaterial({
    color: 0x99ddff, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide
  });
  const redDotScope = (y, z) => {
    const cy = y + 0.028;
    box(0.028, 0.012, 0.046, 0, y + 0.005, z, darkMetal);
    const tubeMat = gunmetal.clone();
    tubeMat.side = THREE.DoubleSide;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.056, 22, 1, true), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, cy, z);
    g.add(tube);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 12), darkMetal);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(-0.019, cy - 0.004, z + 0.008);
    g.add(knob);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.016, 20), lensGlass);
    glass.position.set(0, cy, z - 0.014);
    g.add(glass);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0017, 12), new THREE.MeshBasicMaterial({ color: 0xff3322, side: THREE.DoubleSide }));
    dot.position.set(0, cy, z - 0.012);
    g.add(dot);
    g.userData.optic = { type: 'reddot', zoom: 1.20, eyeY: cy };
  };

  const holoScope = (y, z, bodyMat = darkMetal) => {
    const cy = y + 0.032;
    box(0.034, 0.011, 0.062, 0, y + 0.005, z, darkMetal);
    box(0.036, 0.014, 0.030, 0, y + 0.015, z - 0.016, bodyMat);
    const w = 0.038, h = 0.034, l = 0.054, t = 0.0038;
    box(t, h, l, -w / 2, cy, z, bodyMat);
    box(t, h, l, w / 2, cy, z, bodyMat);
    box(w + t, t, l, 0, cy + h / 2, z, bodyMat);
    box(w - t, h - t, 0.001, 0, cy, z - 0.010, lensGlass);
    const retMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0075, 0.0092, 24), retMat);
    ring.position.set(0, cy, z - 0.008);
    g.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0014, 12), retMat);
    dot.position.set(0, cy, z - 0.008);
    g.add(dot);
    g.userData.optic = { type: 'holo', zoom: 1.30, eyeY: cy };
  };

  const reflexScope = (y, z) => {
    const cy = y + 0.025;
    box(0.032, 0.009, 0.052, 0, y + 0.004, z, darkMetal);
    const hoodMat = gunmetal.clone();
    hoodMat.side = THREE.DoubleSide;
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0185, 0.0185, 0.044, 20, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
      hoodMat
    );
    hood.rotation.x = Math.PI / 2;
    hood.position.set(0, cy - 0.002, z);
    g.add(hood);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.017, 18, 0, Math.PI), lensGlass);
    glass.position.set(0, cy - 0.002, z - 0.012);
    g.add(glass);
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.0024, 0.0042, 3), new THREE.MeshBasicMaterial({ color: 0x3dff7a, side: THREE.DoubleSide }));
    tri.position.set(0, cy + 0.002, z - 0.010);
    g.add(tri);
    g.userData.optic = { type: 'reflex', zoom: 1.25, eyeY: cy + 0.002 };
  };

  const scope15 = (y, z) => {
    const cy = y + 0.032;
    box(0.030, 0.012, 0.064, 0, y + 0.005, z, darkMetal);
    const tubeMat = charcoal.clone();
    tubeMat.side = THREE.DoubleSide;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.068, 24, 1, true), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, cy, z);
    g.add(tube);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 22), lensGlass);
    glass.position.set(0, cy, z - 0.020);
    g.add(glass);
    const retMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.008, 0.0095, 24), retMat);
    ring.position.set(0, cy, z - 0.018);
    g.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0014, 12), retMat);
    dot.position.set(0, cy, z - 0.018);
    g.add(dot);
    g.userData.optic = { type: 'scope15', zoom: 1.55, eyeY: cy };
  };

  const scope20 = (y, z) => {
    const cy = y + 0.034;
    box(0.030, 0.013, 0.072, 0, y + 0.005, z, darkMetal);
    const tubeMat = gunmetal.clone();
    tubeMat.side = THREE.DoubleSide;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.088, 24, 1, true), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, cy, z - 0.006);
    g.add(tube);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 12), darkMetal);
    dial.rotation.z = Math.PI / 4;
    dial.position.set(-0.017, cy + 0.016, z + 0.010);
    g.add(dial);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.020, 22), lensGlass);
    glass.position.set(0, cy, z - 0.038);
    g.add(glass);
    const retMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide });
    box(0.0014, 0.020, 0.0005, 0, cy, z - 0.036, retMat);
    box(0.020, 0.0014, 0.0005, 0, cy, z - 0.036, retMat);
    g.userData.optic = { type: 'scope20', zoom: 1.85, eyeY: cy };
  };

  const acogScope = (y, z, bodyMat = acogGreen) => {
    const cy = y + 0.034;
    box(0.028, 0.014, 0.072, 0, y + 0.006, z, darkMetal);
    const tubeMat = bodyMat.clone();
    tubeMat.side = THREE.DoubleSide;
    const ocular = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.074, 24, 1, true), tubeMat);
    ocular.rotation.x = Math.PI / 2;
    ocular.position.set(0, cy, z + 0.016);
    g.add(ocular);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.018, 0.052, 24, 1, true), tubeMat);
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, cy, z - 0.044);
    g.add(bell);
    cyl(0.0038, 0.050, 0, cy + 0.021, z - 0.016, new THREE.MeshBasicMaterial({ color: 0x4dff7c }), 12);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.022, 22), lensGlass);
    glass.position.set(0, cy, z - 0.066);
    g.add(glass);
    const retMat = new THREE.MeshBasicMaterial({ color: 0x4dff7c, side: THREE.DoubleSide });
    box(0.0014, 0.024, 0.0005, 0, cy - 0.003, z - 0.064, retMat);
    box(0.024, 0.0014, 0.0005, 0, cy, z - 0.064, retMat);
    box(0.010, 0.0012, 0.0005, 0, cy - 0.006, z - 0.064, retMat);
    g.userData.optic = { type: 'acog', zoom: 2.25, eyeY: cy };
  };

  const pistolMicroDot = (y, z) => {
    const cy = y + 0.015;
    box(0.026, 0.005, 0.036, 0, y + 0.002, z, darkMetal);
    const w = 0.026, h = 0.017, l = 0.032, t = 0.0026;
    box(t, h, l, -w / 2, cy, z, darkMetal);
    box(t, h, l, w / 2, cy, z, darkMetal);
    box(w + t, t, l, 0, cy + h / 2, z, darkMetal);
    box(w - t, h - t, 0.001, 0, cy, z - 0.008, lensGlass);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0013, 10), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
    dot.position.set(0, cy, z - 0.007);
    g.add(dot);
    g.userData.optic = { type: 'rmr', zoom: 1.15, eyeY: cy };
  };

  const mountSight = (y, z, fallback = 'holo', acogMat = acogGreen) => {
    const chosen = sight === 'default' ? fallback : sight;
    if (chosen === 'iron') {
      box(0.014, 0.016, 0.016, 0, y + 0.008, -L * 0.08, darkMetal);
      box(0.006, 0.018, 0.012, 0, y + 0.009, -L * 0.90, darkMetal);
      g.userData.optic = { type: 'iron', zoom: 1.15, eyeY: y + 0.015 };
    } else if (chosen === 'reddot') redDotScope(y, z);
    else if (chosen === 'holo') holoScope(y, z, darkMetal);
    else if (chosen === 'reflex') reflexScope(y, z);
    else if (chosen === 'scope15') scope15(y, z);
    else if (chosen === 'scope20') scope20(y, z);
    else if (chosen === 'acog') acogScope(y, z, acogMat);
  };
  const picatinny = (y, zStart, zEnd, width = 0.030) => {
    const len = Math.abs(zEnd - zStart);
    box(width, 0.006, len, 0, y, (zStart + zEnd) / 2, darkMetal);
    const teeth = Math.floor(len / 0.016);
    for (let i = 0; i < teeth; i++) {
      box(width + 0.004, 0.0035, 0.007, 0, y + 0.004, zStart - i * 0.016 - 0.008, silver);
    }
  };

  const receiverDetails = (y, z, width = 0.056) => {
    box(0.004, 0.015, 0.052, -width / 2 - 0.001, y + 0.008, z, chrome);
    box(0.007, 0.006, 0.020, -width / 2 - 0.003, y + 0.008, z + 0.012, darkMetal);
    cyl(0.006, 0.006, -width / 2 - 0.002, y - 0.014, z + 0.055, silver, 12);
  };

  const muzzleBrake = (y, z, mat = darkMetal) => {
    cyl(0.014, 0.042, 0, y, z, mat, 16);
    cyl(0.016, 0.010, 0, y, z - 0.013, silver, 16);
    cyl(0.007, 0.004, 0, y, z - 0.022, darkMetal, 12);
  };

  const suppressor = (y, z, r = 0.022, len = 0.15) => {
    cyl(r, len, 0, y, z - len / 2, darkMetal, 20);
    cyl(r + 0.002, 0.022, 0, y, z - 0.012, gunmetal, 20);
    cyl(r * 0.45, 0.004, 0, y, z - len - 0.001, darkMetal, 14);
  };

  const curvedMag = (zTop, yTop, height, depth, curve, width, mat) => {
    const segs = 6;
    const front = [], back = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = yTop - t * height;
      const zOff = -t * t * curve;
      front.push([zTop - depth / 2 + zOff, y]);
      back.unshift([zTop + depth / 2 + zOff, y]);
    }
    prof([...front, ...back], width, mat, 0.003);
    for (let r = 1; r < 5; r++) {
      const t = r / 5;
      box(width + 0.004, 0.005, depth * 0.74, 0, yTop - t * height, zTop - t * t * curve, darkMetal, t * curve * 2.5);
    }
  };

  const ergoGrip = (zTop, yTop, mat) => {
    prof([
      [zTop + 0.020, yTop],
      [zTop - 0.026, yTop],
      [zTop - 0.006, yTop - 0.102],
      [zTop + 0.036, yTop - 0.098],
      [zTop + 0.025, yTop - 0.045]
    ], 0.036, mat, 0.004);
    const tg = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0036, 8, 16, Math.PI), darkMetal);
    tg.rotation.y = Math.PI / 2;
    tg.rotation.z = Math.PI;
    tg.position.set(0, yTop - 0.006, zTop - 0.036);
    g.add(tg);
    cap(0.0025, 0.012, 0, yTop - 0.008, zTop - 0.030, chrome, 0.35);
  };

  const craneStock = (mat) => {
    cyl(0.017, 0.14, 0, 0.012, 0.070, gunmetal, 16);
    prof([
      [0.015, 0.026],
      [0.175, 0.028],
      [0.180, -0.070],
      [0.138, -0.070],
      [0.090, -0.026],
      [0.015, -0.012]
    ], 0.044, mat, 0.004);
    box(0.048, 0.100, 0.018, 0, -0.021, 0.182, darkMetal);
  };

  const foldingStock = (mat, length = 0.17) => {
    prof([
      [0.01, 0.028],
      [length, 0.032],
      [length + 0.005, -0.064],
      [length - 0.030, -0.064],
      [length - 0.034, -0.034],
      [0.045, -0.018],
      [0.01, -0.016]
    ], 0.028, mat, 0.003);
    box(0.020, 0.016, length * 0.72, 0, 0.015, length * 0.45, gunmetal);
    box(0.036, 0.096, 0.016, 0, -0.016, length + 0.004, darkMetal);
  };

  // 1. PISTOLS (p9c, hp, lp, sp, mp)
  if (cat === 'PST') {
    const isP9C = id === 'p9c';
    const isHP  = id === 'hp';
    const isSP  = id === 'sp';
    const isMP  = id === 'mp';

    const slideMat = isP9C ? silver : gunmetal;
    const gripMat  = (isP9C || isSP) ? woodGrip : polymer;
    const slideW   = isHP ? 0.038 : 0.032;
    const slideH   = isHP ? 0.040 : 0.034;
    const slideLen = isHP ? L * 1.06 : L * 0.96;

    prof([
      [-0.005, 0.014],
      [-slideLen + 0.010, 0.014],
      [-slideLen, 0.022],
      [-slideLen + 0.004, 0.014 + slideH],
      [-0.010, 0.014 + slideH]
    ], slideW, slideMat, 0.0035);

    cyl(isHP ? 0.009 : 0.0075, 0.030, 0, 0.033, -slideLen - 0.004, chrome, 16);
    cyl(0.0045, 0.004, 0, 0.033, -slideLen - 0.018, darkMetal, 12);

    for (let i = 0; i < 5; i++) {
      box(slideW + 0.002, slideH * 0.56, 0.003, 0, 0.033, -0.02 - i * 0.0068, darkMetal);
    }

    prof([
      [0.018, 0.014],
      [-slideLen * 0.88, 0.014],
      [-slideLen * 0.85, -0.008],
      [-0.068, -0.008],
      [-0.056, -0.106],
      [-0.012, -0.102],
      [-0.024, -0.016],
      [0.014, 0.002]
    ], slideW * 0.92, isHP ? gunmetal : darkMetal, 0.003);

    prof([
      [-0.058, -0.016],
      [-0.052, -0.098],
      [-0.018, -0.094],
      [-0.028, -0.016]
    ], slideW + 0.004, gripMat, 0.0025);

    if (isMP) {
      box(0.024, 0.145, 0.034, 0, -0.095, -0.038, darkMetal, 0.22);
    } else {
      box(slideW + 0.003, 0.011, 0.044, 0, -0.106, -0.038, darkMetal, 0.22);
    }

    const tg = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0035, 8, 16, Math.PI), darkMetal);
    tg.rotation.y = Math.PI / 2;
    tg.rotation.z = Math.PI;
    tg.position.set(0, -0.014, -0.072);
    g.add(tg);
    cap(0.0025, 0.011, 0, -0.016, -0.066, chrome, -0.35);

    box(0.005, 0.008, 0.009, 0, 0.014 + slideH + 0.003, -slideLen + 0.02, darkMetal);
    if (sight === 'iron') {
      box(0.013, 0.008, 0.008, 0, 0.014 + slideH + 0.003, -0.018, darkMetal);
      g.userData.optic = { type: 'iron', zoom: 1.12, eyeY: 0.014 + slideH + 0.009 };
    } else {
      pistolMicroDot(0.014 + slideH, -0.032);
    }

    if (supp) suppressor(0.033, -L, 0.017, 0.14);
    return g;
  }

  // 2. TACTICAL SHOTGUN (tsg — Bulwark)
  if (cat === 'SG') {
    prof([
      [-0.01, -0.024],
      [-L * 0.46, -0.024],
      [-L * 0.46, 0.040],
      [-0.03, 0.040],
      [0.0, 0.020]
    ], 0.056, gunmetal, 0.0045);
    receiverDetails(0.008, -L * 0.24, 0.056);

    cyl(0.0135, L * 0.72, 0, 0.026, -L * 0.78, darkMetal, 18);
    cyl(0.0145, L * 0.68, 0, -0.016, -L * 0.76, gunmetal, 16);
    cyl(0.028, 0.17, 0, -0.018, -L * 0.72, polymer, 18);
    for (let i = 0; i < 8; i++) {
      cyl(0.030, 0.007, 0, -0.018, -L * 0.72 - 0.062 + i * 0.018, darkMetal, 18);
    }
    ergoGrip(-L * 0.08, -0.022, polymer);
    prof([
      [-0.01, 0.016],
      [0.19, -0.008],
      [0.195, -0.088],
      [0.125, -0.072],
      [0.02, -0.026]
    ], 0.046, charcoal, 0.004);
    box(0.050, 0.086, 0.018, 0, -0.048, 0.195, darkMetal);
    picatinny(0.041, -L * 0.05, -L * 0.44, 0.028);
    mountSight(0.045, -L * 0.22, 'holo');
    if (supp) suppressor(0.026, -L * 1.15, 0.025, 0.17);
    return g;
  }
  // 3. SMGs (vkt, ssmg, csmg, dsmg)
  if (cat === 'SMG') {
    if (id === 'vkt') {
      prof([
        [-0.01, -0.012],
        [-L * 0.88, -0.012],
        [-L * 0.88, 0.044],
        [-0.01, 0.044]
      ], 0.054, gunmetal, 0.004);
      prof([
        [-L * 0.42, -0.010],
        [-L * 0.74, -0.010],
        [-L * 0.64, -0.098],
        [-L * 0.38, -0.088]
      ], 0.056, charcoal, 0.0035);
      receiverDetails(0.016, -L * 0.30, 0.054);
      picatinny(0.046, -L * 0.04, -L * 0.86, 0.028);
      cyl(0.012, 0.08, 0, 0.018, -L * 0.94, darkMetal, 16);
      ergoGrip(-L * 0.10, -0.012, polymer);
      box(0.030, 0.155, 0.038, 0, -0.098, -L * 0.54, darkMetal, -0.22);
      foldingStock(polymer, 0.17);
      mountSight(0.050, -L * 0.32, 'holo');
    } else if (id === 'ssmg') {
      prof([
        [-0.01, -0.018],
        [-L * 0.80, -0.018],
        [-L * 0.80, 0.042],
        [-0.01, 0.042]
      ], 0.054, gunmetal, 0.004);
      receiverDetails(0.012, -L * 0.28, 0.054);
      picatinny(0.044, -L * 0.06, -L * 0.76, 0.028);
      ergoGrip(-L * 0.10, -0.017, polymer);
      curvedMag(-L * 0.46, -0.016, 0.145, 0.040, 0.025, 0.030, darkMetal);
      foldingStock(polymer, 0.17);
      mountSight(0.047, -L * 0.34, 'reflex');
      suppressor(0.015, -L * 0.80, 0.022, 0.17);
    } else if (id === 'csmg') {
      prof([
        [-0.01, -0.016],
        [-L * 0.78, -0.016],
        [-L * 0.76, 0.040],
        [-0.01, 0.040]
      ], 0.052, gunmetal, 0.004);
      receiverDetails(0.012, -L * 0.28, 0.052);
      cyl(0.021, L * 0.32, 0, 0.010, -L * 0.76, polymer, 18);
      cyl(0.011, 0.07, 0, 0.015, -L * 0.96, darkMetal, 16);
      ergoGrip(-L * 0.10, -0.016, polymer);
      curvedMag(-L * 0.46, -0.014, 0.140, 0.038, 0.045, 0.029, darkMetal);
      cap(0.013, 0.036, 0, -0.042, -L * 0.76, polymer);
      cyl(0.006, 0.16, -0.024, 0.006, 0.085, silver, 12);
      cyl(0.006, 0.16, 0.024, 0.006, 0.085, silver, 12);
      box(0.042, 0.084, 0.020, 0, -0.004, 0.17, polymer);
      mountSight(0.043, -L * 0.32, 'reflex');
    } else {
      prof([
        [-0.01, -0.017],
        [-L * 0.70, -0.017],
        [-L * 0.70, 0.041],
        [-0.01, 0.041]
      ], 0.054, gunmetal, 0.004);
      receiverDetails(0.012, -L * 0.26, 0.054);
      cyl(0.028, L * 0.62, 0, 0.012, -L * 0.84, darkMetal, 20);
      for (let i = 0; i < 7; i++) {
        cyl(0.030, 0.008, 0, 0.012, -L * 0.62 - i * 0.032, polymer, 20);
      }
      ergoGrip(-L * 0.10, -0.016, polymer);
      curvedMag(-L * 0.44, -0.014, 0.145, 0.040, 0.032, 0.030, darkMetal);
      cap(0.014, 0.050, 0, -0.050, -L * 0.72, polymer);
      foldingStock(polymer, 0.17);
      mountSight(0.044, -L * 0.30, 'holo');
    }
    if (supp && id !== 'ssmg' && id !== 'dsmg') suppressor(0.015, -L * 1.15, 0.022, 0.15);
    return g;
  }
  // 4. ASSAULT RIFLES (r4, tar, dar, far)
  if (id === 'r4') {
    prof([
      [-0.01, 0.004],
      [-L * 0.56, 0.004],
      [-L * 0.56, 0.042],
      [-0.01, 0.042]
    ], 0.054, gunmetal, 0.004);
    prof([
      [-0.01, -0.028],
      [-L * 0.56, -0.028],
      [-L * 0.56, 0.006],
      [-0.01, 0.006]
    ], 0.050, charcoal, 0.003);
    receiverDetails(0.010, -L * 0.26, 0.054);
    cyl(0.027, L * 0.48, 0, 0.014, -L * 0.76, charcoal, 18);
    box(0.060, 0.012, L * 0.42, 0, 0.014, -L * 0.76, gunmetal);
    picatinny(0.044, -L * 0.04, -L * 0.96, 0.028);
    cyl(0.011, L * 0.36, 0, 0.015, -L * 1.0, silver, 16);
    muzzleBrake(0.015, -L * 1.13);
    ergoGrip(-L * 0.09, -0.026, polymer);
    curvedMag(-L * 0.40, -0.026, 0.145, 0.048, 0.036, 0.033, charcoal);
    cap(0.014, 0.054, 0, -0.052, -L * 0.74, polymer);
    craneStock(gunmetal);
    mountSight(0.047, -L * 0.26, 'holo');
  } else if (id === 'tar') {
    prof([
      [-0.01, 0.004],
      [-L * 0.56, 0.004],
      [-L * 0.56, 0.042],
      [-0.01, 0.042]
    ], 0.054, gunmetal, 0.004);
    prof([
      [-0.01, -0.028],
      [-L * 0.56, -0.028],
      [-L * 0.56, 0.006],
      [-0.01, 0.006]
    ], 0.050, fdeTan, 0.003);
    receiverDetails(0.010, -L * 0.26, 0.054);
    cyl(0.027, L * 0.48, 0, 0.014, -L * 0.76, charcoal, 18);
    box(0.060, 0.020, L * 0.38, 0, 0.014, -L * 0.74, fdeTan);
    picatinny(0.044, -L * 0.04, -L * 0.96, 0.028);
    cyl(0.011, L * 0.36, 0, 0.015, -L * 1.0, silver, 16);
    muzzleBrake(0.015, -L * 1.13);
    ergoGrip(-L * 0.09, -0.026, fdeTan);
    curvedMag(-L * 0.40, -0.026, 0.145, 0.048, 0.036, 0.033, darkMetal);
    cap(0.014, 0.054, 0, -0.052, -L * 0.74, polymer);
    craneStock(fdeTan);
    mountSight(0.047, -L * 0.26, 'acog', acogGreen);
  } else if (id === 'dar') {
    prof([
      [-0.01, -0.028],
      [-L * 0.96, -0.028],
      [-L * 0.96, 0.046],
      [-0.01, 0.046]
    ], 0.056, scarTan, 0.004);
    receiverDetails(0.012, -L * 0.26, 0.056);
    box(0.048, 0.028, L * 0.44, 0, -0.018, -L * 0.25, charcoal);
    picatinny(0.048, -L * 0.04, -L * 0.94, 0.028);
    cyl(0.011, L * 0.34, 0, 0.017, -L * 1.0, silver, 16);
    muzzleBrake(0.017, -L * 1.13);
    box(0.022, 0.018, 0.062, -0.034, 0.015, -L * 0.84, darkMetal);
    ergoGrip(-L * 0.09, -0.026, polymer);
    curvedMag(-L * 0.40, -0.026, 0.145, 0.048, 0.030, 0.033, scarTan);
    cap(0.014, 0.050, 0, -0.050, -L * 0.72, polymer);
    prof([
      [0.01, 0.036],
      [0.18, 0.034],
      [0.185, -0.068],
      [0.125, -0.064],
      [0.075, -0.028],
      [0.01, -0.024]
    ], 0.048, scarTan, 0.0035);
    box(0.044, 0.022, 0.11, 0, 0.036, 0.08, darkMetal);
    box(0.050, 0.098, 0.018, 0, -0.017, 0.185, darkMetal);
    mountSight(0.051, -L * 0.26, 'scope20', fdeTan);
  } else {
    prof([
      [-0.01, -0.026],
      [-L * 0.94, -0.026],
      [-L * 0.92, 0.042],
      [-0.01, 0.042]
    ], 0.054, oliveDrab, 0.004);
    receiverDetails(0.010, -L * 0.26, 0.054);
    picatinny(0.044, -L * 0.04, -L * 0.92, 0.028);
    cyl(0.011, L * 0.34, 0, 0.017, -L * 1.0, silver, 16);
    muzzleBrake(0.017, -L * 1.13);
    ergoGrip(-L * 0.09, -0.024, polymer);
    curvedMag(-L * 0.40, -0.024, 0.145, 0.048, 0.032, 0.033, charcoal);
    box(0.030, 0.026, 0.088, 0, -0.028, -L * 0.72, polymer, 0.35);
    foldingStock(oliveDrab, 0.17);
    mountSight(0.047, -L * 0.26, 'reflex');
  }

  if (supp) suppressor(0.015, -L * 1.15, 0.022, 0.15);
  return g;
}

const gunImgCache = new Map();
export function gunPreview(cat, { id = '', supp = false, sight = 'default', accent = 0xd35400 } = {}) {
  const key = `${cat}:${id}:${supp}:${sight}`;
  if (gunImgCache.has(key)) return gunImgCache.get(key);
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(480, 210);
    r.setClearColor(0, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.25;

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(28, 480 / 210, 0.05, 10);
    cam.position.set(0.95, 0.14, -0.18);
    cam.lookAt(0, -0.01, -0.18);

    sc.add(new THREE.HemisphereLight(0xeef5ff, 0x334155, 1.8));
    const kl = new THREE.DirectionalLight(0xffffff, 2.4);
    kl.position.set(2, 3, 1.5);
    sc.add(kl);
    const rl = new THREE.DirectionalLight(0x66b2ff, 1.4);
    rl.position.set(-2, 1, -2);
    sc.add(rl);

    const m = gunModel(cat, { id, supp, sight, accent });
    m.rotation.y = 0.08;
    sc.add(m);
    r.render(sc, cam);
    const url = r.domElement.toDataURL();
    gunImgCache.set(key, url);
    r.dispose();
    r.forceContextLoss?.();
    return url;
  } catch {
    return '';
  }
}
