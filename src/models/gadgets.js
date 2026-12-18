import * as THREE from 'three';
// Procedural tactical gadget models + 3D Siege-style Bomb, Reinforcement & Throwable Utility models.
const M = (c, e = 0, m = 0.4, r = 0.6, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: c, emissive: e, metalness: m, roughness: r, ...extra });

export function gadgetModel(kind, o = {}) {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const e = new THREE.Mesh(geo, m);
    e.position.set(x, y, z);
    e.rotation.set(rx, ry, rz);
    e.castShadow = true;
    g.add(e);
    return e;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r, h, s = 18) => new THREE.CylinderGeometry(r, r, h, s);

  const darkSteel = M(0x16191e, 0, 0.85, 0.3);
  const gunmetal  = M(0x2b3038, 0, 0.75, 0.38);
  const polymer   = M(0x1c1f24, 0, 0.15, 0.68);
  const yellow    = M(0xd9a62b, 0, 0.35, 0.5);
  const copper    = M(0xb85d28, 0, 0.85, 0.28);
  const olive     = M(0x4b583e, 0, 0.45, 0.52);

  if (kind === 'sensor') {
    add(C(0.105, 0.028), darkSteel, 0, 0, 0);
    add(C(0.088, 0.016), gunmetal, 0, 0.02, 0);
    add(new THREE.SphereGeometry(0.064, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0x8e44ad, 0x3a1a52, 0.2, 0.25), 0, 0.026, 0);
    const ring = add(new THREE.TorusGeometry(0.072, 0.006, 8, 20), yellow, 0, 0.028, 0, Math.PI / 2);
    ring.castShadow = false;
    g.userData.lens = add(C(0.016, 0.014, 12), M(0x111, 0x00aa00), 0.072, 0.026, 0);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      add(B(0.016, 0.032, 0.022), darkSteel, Math.cos(a) * 0.095, -0.012, Math.sin(a) * 0.095, 0, -a, 0.35);
    }
  } else if (kind === 'trap') {
    add(B(0.52, 0.018, 0.52), polymer, 0, 0, 0);
    add(B(0.46, 0.012, 0.46), darkSteel, 0, 0.012, 0);
    add(C(0.11, 0.014, 20), gunmetal, 0, 0.020, 0);
    add(C(0.04, 0.016, 14), yellow, 0, 0.022, 0);
    for (const s of [-1, 1]) {
      add(B(0.44, 0.022, 0.024), gunmetal, 0, 0.028, s * 0.21);
      add(C(0.016, 0.05, 12), darkSteel, s * 0.23, 0.025, 0, Math.PI / 2);
      for (let t = -3; t <= 3; t++) {
        add(new THREE.ConeGeometry(0.014, 0.042, 4), M(0x9aa4b0, 0, 0.9, 0.22), t * 0.058, 0.052, s * 0.21, -s * 0.25);
      }
    }
    for (const sx of [-0.23, 0.23]) {
      add(C(0.014, 0.34, 12), copper, sx, 0.022, 0, Math.PI / 2);
    }
  } else if (kind === 'camera') {
    add(B(0.13, 0.10, 0.025), darkSteel, 0, 0, -0.10);
    add(C(0.018, 0.07, 12), gunmetal, 0, 0, -0.06, Math.PI / 2);
    add(B(0.17, 0.13, 0.18), darkSteel, 0, 0, 0.02);
    add(B(0.15, 0.022, 0.19), gunmetal, 0, 0.068, 0.025, 0.12);
    add(B(0.15, 0.022, 0.19), gunmetal, 0, -0.068, 0.025, -0.12);
    add(C(0.046, 0.05, 20), gunmetal, 0, 0, 0.125, Math.PI / 2);
    add(C(0.036, 0.02, 20), M(0x05080c, 0, 0.95, 0.1), 0, 0, 0.145, Math.PI / 2);
    g.userData.lens = add(C(0.024, 0.015, 18), M(0x111, 0x00aa00), 0, 0, 0.155, Math.PI / 2);
    for (const s of [-1, 1]) {
      add(B(0.008, 0.07, 0.12), yellow, s * 0.088, 0, 0.02);
    }
  } else if (kind === 'shield') {
    const { sx = 1.3, sz = 0.12 } = o;
    const len = Math.max(sx, sz), thin = Math.min(sx, sz), alongX = sx > sz;
    const place = (w, h, d, x, y, z, m) => add(alongX ? B(w, h, d) : B(d, h, w), m, alongX ? x : z, y, alongX ? z : x);
    place(len, 0.96, thin, 0, -0.02, 0, gunmetal);
    for (const rx of [-0.45, -0.18, 0.18, 0.45]) {
      place(0.05, 0.92, thin + 0.025, rx * (len / 1.3), -0.02, 0, darkSteel);
    }
    place(len + 0.02, 0.055, thin + 0.035, 0, 0.48, 0, yellow);
    place(len * 0.68, 0.17, thin + 0.025, 0, 0.24, 0, darkSteel);
    const visorGlass = M(0x7cc4f0, 0x163850, 0.15, 0.1, { transparent: true, opacity: 0.48 });
    place(len * 0.64, 0.13, thin + 0.03, 0, 0.24, 0, visorGlass);
    for (const s of [-1, 1]) {
      place(0.11, 0.16, thin + 0.18, s * (len / 2 - 0.12), -0.42, 0, darkSteel);
    }
  } else if (kind === 'charge') {
    const mode = o.mode || 'charge';
    if (mode === 'hard') {
      add(B(0.28, 0.20, 0.04), darkSteel, 0, 0, 0);
      for (const s of [-1, 1]) {
        add(C(0.026, 0.24, 14), copper, s * 0.075, 0, 0.032);
        add(B(0.022, 0.22, 0.05), gunmetal, s * 0.125, 0, 0.02);
      }
      add(B(0.08, 0.08, 0.05), polymer, 0, 0, 0.035);
      add(C(0.014, 0.015, 12), M(0xff3300, 0xff4400), 0, 0.02, 0.062, Math.PI / 2);
    } else if (mode === 'vertical') {
      add(C(0.14, 0.035, 20), darkSteel, 0, 0, 0, Math.PI / 2);
      add(C(0.11, 0.025, 20), yellow, 0, 0, 0.025, Math.PI / 2);
      add(C(0.05, 0.03, 16), copper, 0, 0, 0.04, Math.PI / 2);
      add(C(0.015, 0.012, 12), M(0xff2222, 0xff2222), 0, 0, 0.058, Math.PI / 2);
    } else {
      add(B(0.24, 0.18, 0.035), polymer, 0, 0, 0);
      add(B(0.20, 0.14, 0.025), M(0x9e3626, 0, 0.2, 0.6), 0, 0, 0.025);
      for (const d of [-1, 1]) {
        add(B(0.22, 0.014, 0.016), yellow, 0, 0, 0.042, 0, 0, d * 0.6);
      }
      add(B(0.06, 0.05, 0.03), darkSteel, 0, 0, 0.045);
      add(C(0.012, 0.012, 12), M(0xff2222, 0xff2222), 0.015, 0.01, 0.062, Math.PI / 2);
    }
  } else if (kind === 'scout_drone') {
    add(C(0.068, 0.18, 16), darkSteel, 0, 0.11, 0, 0, 0, Math.PI / 2);
    add(C(0.070, 0.022, 16), yellow, 0, 0.11, 0, 0, 0, Math.PI / 2);
    const wheels = [];
    for (const side of [-0.115, 0.115]) {
      const w = new THREE.Group();
      w.position.set(side, 0.11, 0);
      const tire = new THREE.Mesh(C(0.11, 0.045, 18), polymer);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      const hub = new THREE.Mesh(C(0.055, 0.05, 12), gunmetal);
      hub.rotation.z = Math.PI / 2;
      w.add(tire, hub);
      g.add(w);
      wheels.push(w);
    }
    g.userData.wheels = wheels;
    add(B(0.11, 0.048, 0.04), darkSteel, 0, 0.125, -0.065);
    g.userData.lens = add(
      new THREE.SphereGeometry(0.022, 10, 8),
      M(0xff2a2a, 0xff2200, 0.3, 0.2, { emissiveIntensity: 2.2 }),
      0, 0.125, -0.085
    );
    add(C(0.005, 0.16, 6), gunmetal, 0.05, 0.19, 0.05, -0.25, 0, 0);
  } else if (kind === 'frag') {
    add(new THREE.SphereGeometry(0.046, 16, 14), olive, 0, 0, 0);
    add(new THREE.TorusGeometry(0.046, 0.004, 6, 18), yellow, 0, 0.008, 0, Math.PI / 2);
    add(C(0.016, 0.024, 12), gunmetal, 0, 0.048, 0);
    add(B(0.012, 0.052, 0.008), darkSteel, 0.024, 0.026, 0, 0, 0, -0.35);
    add(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), M(0xc8d0da, 0, 0.9, 0.2), -0.018, 0.052, 0);
  } else if (kind === 'flash') {
    add(C(0.032, 0.115, 16), gunmetal, 0, 0, 0);
    add(C(0.034, 0.016, 16), darkSteel, 0, 0.052, 0);
    add(C(0.034, 0.016, 16), darkSteel, 0, -0.052, 0);
    add(C(0.0335, 0.014, 16), M(0x3a8ee6, 0, 0.4, 0.4), 0, 0.02, 0);
    add(C(0.014, 0.022, 12), gunmetal, 0, 0.068, 0);
    add(B(0.010, 0.068, 0.007), darkSteel, 0.026, 0.030, 0, 0, 0, -0.18);
  } else if (kind === 'smoke') {
    add(C(0.035, 0.125, 16), M(0x6d7682, 0, 0.55, 0.42), 0, 0, 0);
    add(C(0.036, 0.018, 16), yellow, 0, 0.025, 0);
    add(C(0.037, 0.016, 16), darkSteel, 0, 0.058, 0);
    add(C(0.037, 0.016, 16), darkSteel, 0, -0.058, 0);
    add(C(0.015, 0.022, 12), gunmetal, 0, 0.074, 0);
  } else if (kind === 'impact') {
    add(new THREE.SphereGeometry(0.048, 18, 14), darkSteel, 0, 0, 0);
    add(new THREE.TorusGeometry(0.048, 0.005, 8, 20), M(0xd94826, 0, 0.4, 0.45), 0, 0, 0, Math.PI / 2);
    add(C(0.022, 0.018, 14), gunmetal, 0, 0.046, 0);
    add(C(0.012, 0.008, 12), M(0xff3322, 0xff2200), 0, 0.055, 0);
  } else if (kind === 'c4') {
    // Siege Nitro Cell: brick explosive + Nokia-style detonator phone + blinking red LED
    add(B(0.15, 0.042, 0.095), polymer, 0, 0.021, 0);
    add(B(0.154, 0.010, 0.024), yellow, 0, 0.022, -0.022);
    add(B(0.154, 0.010, 0.024), yellow, 0, 0.022, 0.022);
    add(B(0.052, 0.018, 0.088), darkSteel, 0.01, 0.048, 0, 0, 0.18);
    add(B(0.036, 0.004, 0.034), M(0x164466, 0x105588), 0.01, 0.058, -0.018, 0, 0.18);
    g.userData.led = add(C(0.008, 0.010, 10), M(0xff2222, 0xff2222, 0.2, 0.2, { emissiveIntensity: 2.5 }), -0.048, 0.046, 0.025);
  }

  return g;
}
export function bombModel(label = 'A') {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const e = new THREE.Mesh(geo, m);
    e.position.set(x, y, z);
    e.rotation.set(rx, ry, rz);
    e.castShadow = true;
    g.add(e);
    return e;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r, h, s = 18) => new THREE.CylinderGeometry(r, r, h, s);

  const frameMat = M(0x23272e, 0, 0.75, 0.4);
  const darkMat  = M(0x13161b, 0, 0.85, 0.3);
  const tankMat  = M(0xc89624, 0, 0.45, 0.42);
  const slateMat = M(0x4b5563, 0, 0.65, 0.38);
  const copper   = M(0xb85d28, 0, 0.85, 0.28);

  add(B(0.92, 0.08, 0.62), darkMat, 0, 0.08, 0);
  for (const wx of [-0.36, 0.36]) {
    for (const wz of [-0.24, 0.24]) {
      add(C(0.055, 0.05, 14), darkMat, wx, 0.055, wz, 0, 0, Math.PI / 2);
    }
  }

  for (const px of [-0.42, 0.42]) {
    for (const pz of [-0.27, 0.27]) {
      add(B(0.04, 0.92, 0.04), frameMat, px, 0.56, pz);
    }
    add(B(0.04, 0.04, 0.58), frameMat, px, 1.02, 0);
  }
  for (const pz of [-0.27, 0.27]) {
    add(B(0.88, 0.04, 0.04), frameMat, 0, 1.02, pz);
  }
  for (const tx of [-0.20, 0.20]) {
    add(C(0.145, 0.74, 20), tankMat, tx, 0.52, 0);
    add(new THREE.SphereGeometry(0.145, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), tankMat, tx, 0.89, 0);
    add(C(0.045, 0.08, 14), copper, tx, 1.04, 0);
    add(C(0.152, 0.035, 20), darkMat, tx, 0.34, 0);
    add(C(0.152, 0.035, 20), darkMat, tx, 0.72, 0);
  }

  add(C(0.022, 0.44, 12), copper, 0, 1.07, 0, 0, 0, Math.PI / 2);
  add(B(0.32, 0.42, 0.34), slateMat, 0, 0.54, 0);
  add(B(0.24, 0.14, 0.02), M(0x0a2536, 0x10557a, 0.2, 0.2), 0, 0.64, 0.175);
  add(B(0.22, 0.16, 0.02), darkMat, 0, 0.46, 0.175);
  const led = add(C(0.022, 0.02, 14), M(0xff2222, 0xff2222), 0.10, 0.72, 0.178, Math.PI / 2);
  g.userData.led = led;

  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(15,18,24,0.82)';
  ctx.fillRect(24, 10, 208, 44);
  ctx.strokeStyle = '#ffaa00';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 10, 208, 44);
  ctx.fillStyle = '#ffbb33';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`BOMB ${label}`, 128, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  badge.scale.set(1.15, 0.30, 1);
  badge.position.y = 1.45;
  g.add(badge);

  return g;
}
const REINF_MATS = {
  plate: M(0x525a65, 0, 0.78, 0.36),
  beam:  M(0x1f242b, 0, 0.85, 0.30),
  rib:   M(0x3a414b, 0, 0.82, 0.34),
  trim:  M(0xd9a62b, 0, 0.35, 0.50)
};
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 12);

export function reinforceModel(w, h, d) {
  const g = new THREE.Group();
  const alongX = w >= d;
  const span = alongX ? w : d;
  const thick = alongX ? d : w;

  const part = (geo, mat, pw, ph, pd, px, py, pz, rz = 0, shadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    if (alongX) {
      m.scale.set(pw, ph, pd);
      m.position.set(px, py, pz);
      m.rotation.z = rz;
    } else {
      m.scale.set(pd, ph, pw);
      m.position.set(pz, py, px);
      m.rotation.x = rz;
    }
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    g.add(m);
    return m;
  };

  part(UNIT_BOX, REINF_MATS.plate, span, h, thick + 0.03, 0, 0, 0, 0, true);
  for (const bx of [-span * 0.30, span * 0.30]) {
    part(UNIT_BOX, REINF_MATS.beam, 0.11, h + 0.02, thick + 0.08, bx, 0, 0);
  }
  part(UNIT_BOX, REINF_MATS.rib, 0.08, h - 0.06, thick + 0.055, 0, 0, 0);
  const diagLen = Math.hypot(span * 0.88, h * 0.88);
  const diagAng = Math.atan2(h, span);
  part(UNIT_BOX, REINF_MATS.beam, diagLen, 0.075, thick + 0.07, 0, 0, 0, diagAng);
  part(UNIT_BOX, REINF_MATS.beam, diagLen, 0.075, thick + 0.07, 0, 0, 0, -diagAng);

  const hub = new THREE.Mesh(UNIT_CYL, REINF_MATS.beam);
  hub.scale.set(0.14, thick + 0.10, 0.14);
  hub.rotation.set(alongX ? Math.PI / 2 : 0, 0, alongX ? 0 : Math.PI / 2);
  g.add(hub);

  const hubCap = new THREE.Mesh(UNIT_CYL, REINF_MATS.trim);
  hubCap.scale.set(0.075, thick + 0.115, 0.075);
  hubCap.rotation.set(alongX ? Math.PI / 2 : 0, 0, alongX ? 0 : Math.PI / 2);
  g.add(hubCap);

  part(UNIT_BOX, REINF_MATS.trim, 0.065, h, thick + 0.06, -span / 2 + 0.032, 0, 0);
  part(UNIT_BOX, REINF_MATS.trim, 0.065, h, thick + 0.06, span / 2 - 0.032, 0, 0);

  return g;
}
