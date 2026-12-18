import * as THREE from 'three';
import { T } from '../shared/weapon_table.js';
import { gunModel, LEN, muzzleZ } from '../models/guns.js';

export const WEAPONS = Object.fromEntries(
  T.map(([id, name, cat, dmg, rpm, mag, res, spread, recoil, reload, pellets, auto, supp]) => [
    id,
    { id, name, cat, dmg, rpm, mag, res, spread, recoil, reload, pellets, auto: !!auto, supp: !!supp }
  ])
);

const UP = new THREE.Vector3(0, 1, 0);
function limbSeg(parent, a, b, rTop, rBot, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 16), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  parent.add(m);
  return m;
}

export class WeaponSystem {
  constructor(camera, scene, world, sfx) {
    this.cam = camera;
    this.world = world;
    this.sfx = sfx;
    this.rc = new THREE.Raycaster();
    this.rc.far = 120;
    this.root = new THREE.Group();
    camera.add(this.root);
    scene.add(camera);

    // First-person rappel hand
    this.rhand = new THREE.Group();
    const rGlove = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.032, 0.05, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.85 })
    );
    rGlove.rotation.z = Math.PI / 2;
    this.rhand.add(rGlove);
    this.rhand.position.set(-0.22, -0.05, -0.4);
    this.rhand.visible = false;
    camera.add(this.rhand);

    // First-person melee fist + forearm for C-key Siege punch
    this.fist = new THREE.Group();
    const fPalm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.045, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.8 })
    );
    fPalm.rotation.x = Math.PI / 2;
    const fKnuck = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.014, 0.042, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x323842, roughness: 0.45, metalness: 0.35 })
    );
    fKnuck.rotation.z = Math.PI / 2;
    fKnuck.position.set(0, 0.018, -0.02);
    const fArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.044, 0.32, 14),
      new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.85 })
    );
    fArm.rotation.x = Math.PI / 2;
    fArm.position.set(-0.03, -0.02, 0.17);
    this.fist.add(fPalm, fKnuck, fArm);
    this.fist.visible = false;
    camera.add(this.fist);

    // First-person Siege barricade unroll + nailgun rig
    this.barRig = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xc9a36e, roughness: 0.85 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xe0b422, roughness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.7, roughness: 0.35 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.82 });
    this.barSlats = [];
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.016), woodMat);
      slat.position.set(0, 0.06 - i * 0.046, 0);
      this.barRig.add(slat);
      this.barSlats.push(slat);
    }
    const xStrap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.020), strapMat);
    xStrap.rotation.z = 0.35;
    this.barRig.add(xStrap);
    this.barLHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), gloveMat);
    this.barLHand.rotation.z = Math.PI / 2;
    this.barLHand.position.set(-0.15, 0.05, 0.02);
    this.barRHand = new THREE.Group();
    const rG = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), gloveMat);
    rG.rotation.z = Math.PI / 2;
    const nailer = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.11), darkMat);
    nailer.position.set(0, 0.02, -0.05);
    const nailTip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.04), strapMat);
    nailTip.position.set(0, 0.02, -0.11);
    this.barRHand.add(rG, nailer, nailTip);
    this.barRHand.position.set(0.15, 0.05, 0.02);
    this.barRig.add(this.barLHand, this.barRHand);
    this.barRig.visible = false;
    camera.add(this.barRig);

    // First-person Siege steel reinforcement lift & lever crank rig
    this.reinfRig = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4e5661, metalness: 0.8, roughness: 0.35 });
    const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.018), steelMat);
    const rBeamL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.032), darkMat);
    rBeamL.position.x = -0.12;
    const rBeamR = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.032), darkMat);
    rBeamR.position.x = 0.12;
    const rTrim = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.024, 0.028), strapMat);
    rTrim.position.y = 0.13;
    this.reinfLever = new THREE.Group();
    const levBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.022), strapMat);
    levBar.position.x = -0.07;
    const levHub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12), darkMat);
    levHub.rotation.x = Math.PI / 2;
    this.reinfLever.add(levBar, levHub);
    this.reinfLever.position.set(0, 0, 0.022);
    const rlHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), gloveMat);
    rlHand.rotation.z = Math.PI / 2;
    rlHand.position.set(-0.16, -0.02, 0.03);
    this.reinfRHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), gloveMat);
    this.reinfRHand.rotation.z = Math.PI / 2;
    this.reinfRHand.position.set(-0.12, 0, 0.04);
    this.reinfRig.add(rPlate, rBeamL, rBeamR, rTrim, this.reinfLever, rlHand, this.reinfRHand);
    this.reinfRig.visible = false;
    camera.add(this.reinfRig);

    this.marks = Array.from({ length: 40 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.mi = 0;
    this.cool = 0;
    this.k = 0;
    this.adsK = 0;
    this.cur = 0;
    this.flash = 0;
    this.reloading = false;
    this.rt = 0;
    this.held = false;
    this.meleeT = 0;
    this.meleeCd = 0;
    this.lastBusyPhase = -1;
    this.optic = { type: 'holo', zoom: 1.35, eyeY: 0.082 };
  }
  get w() { return this.slots[this.cur]; }

  equip(p, s, color, loadout = {}) {
    this.slots = [p, s].map((id, idx) => {
      const base = WEAPONS[id];
      const att = (idx === 0 ? loadout.primary : loadout.secondary) || {};
      const supp = att.supp !== undefined ? !!att.supp : base.supp;
      const sight = att.sight || 'default';
      // Suppressor slightly reduces damage (Siege style) while keeping shots stealthy
      const d = { ...base, supp, sight, dmg: supp && !base.supp ? Math.round(base.dmg * 0.9) : base.dmg };
      return { d, ammo: d.mag, res: d.res };
    });
    this.color = color;
    this.cur = 0;
    this.reloading = false;
    this.build();
  }

  build() {
    this.root.clear();
    const d = this.w.d, L = LEN[d.cat], pst = d.cat === 'PST';
    const gun = gunModel(d.cat, { id: d.id, supp: d.supp, sight: d.sight || 'default', accent: this.color });
    this.optic = gun.userData.optic || { type: 'iron', zoom: 1.2, eyeY: 0.075 };
    this.root.add(gun);

    const sleeve = new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.92 });
    const cuff = new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.65, metalness: 0.25 });
    const accentTrim = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.45 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.78, metalness: 0.12 });
    const knuckle = new THREE.MeshStandardMaterial({ color: 0x323842, roughness: 0.4, metalness: 0.45 });

    const buildGlove = (gripPos, isLeft, withForearm, forearmStart, wristPos) => {
      if (withForearm) {
        limbSeg(this.root, forearmStart, wristPos, 0.044, 0.028, sleeve);
        const armDir = new THREE.Vector3().subVectors(wristPos, forearmStart).normalize();
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.0295, 0.031, 0.026, 16), cuff);
        strap.position.copy(wristPos).addScaledVector(armDir, -0.010);
        strap.quaternion.setFromUnitVectors(UP, armDir);
        this.root.add(strap);

        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.005, 16), accentTrim);
        stripe.position.copy(wristPos).addScaledVector(armDir, -0.020);
        stripe.quaternion.setFromUnitVectors(UP, armDir);
        this.root.add(stripe);

        limbSeg(this.root, wristPos, gripPos, 0.027, 0.025, glove);
      }

      const grp = new THREE.Group();
      grp.position.copy(gripPos);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.044, 0.054), glove);
      grp.add(palm);

      const kn = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.022), knuckle);
      kn.position.set(isLeft ? -0.004 : 0.004, 0.021, -0.008);
      grp.add(kn);

      const wrapDir = isLeft ? 1 : -1;
      for (let f = 0; f < 4; f++) {
        const fz = -0.018 + f * 0.012;
        const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.009), glove);
        seg1.position.set(wrapDir * 0.021, 0.008, fz);
        seg1.rotation.z = -wrapDir * 0.35;
        grp.add(seg1);

        const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.025, 0.009), glove);
        seg2.position.set(wrapDir * 0.028, -0.008, fz);
        grp.add(seg2);
      }

      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.011, 0.032), glove);
      thumb.position.set(-wrapDir * 0.023, 0.010, -0.015);
      thumb.rotation.x = 0.25;
      grp.add(thumb);

      this.root.add(grp);
    };

    if (pst) {
      buildGlove(
        new THREE.Vector3(0, -0.065, -0.038),
        false,
        true,
        new THREE.Vector3(0.16, -0.26, 0.28),
        new THREE.Vector3(0.025, -0.095, -0.012)
      );
      buildGlove(new THREE.Vector3(-0.022, -0.068, -0.052), true, false);
    } else {
      const foreZ = -L * 0.55;
      buildGlove(
        new THREE.Vector3(0, -0.072, -0.072),
        false,
        true,
        new THREE.Vector3(0.18, -0.26, 0.28),
        new THREE.Vector3(0.028, -0.098, -0.042)
      );
      buildGlove(new THREE.Vector3(-0.012, -0.030, foreZ), true, false);
    }

    this.fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    this.fl.scale.set(1, 1, 1.8);
    this.fl.position.set(0, 0.012, muzzleZ(d.cat, d.supp) - 0.03);
    this.fl.visible = false;
    this.root.add(this.fl);
  }

  switchTo(i) {
    if (i === this.cur || this.reloading) return;
    this.cur = i;
    this.build();
    this.sfx.click();
  }

  reload() {
    const w = this.w;
    if (this.reloading || w.ammo >= w.d.mag || w.res <= 0) return;
    this.reloading = true;
    this.rt = w.d.reload;
    this.sfx.reload();
  }

  melee(pl) {
    if (this.meleeCd > 0 || this.reloading || pl.vault || pl.busy > 0) return;
    this.meleeT = 0.28;
    this.meleeCd = 0.45;
    this.sfx.noise(0.09, 0.35, 550);
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    this.rc.far = 2.2;
    this.rc.set(this.cam.position, dir);
    const h = this.rc.intersectObjects(this.world.shootables, false)[0];
    this.rc.far = 120;
    if (!h) return;
    const u = h.object.userData, c = u.c;
    if (u.target) { u.target.hit(120); this.sfx.noise(0.14, 0.6, 900); return; }
    if (u.remote !== undefined) { this.net?.hit(u.remote, this.w.d.id, 0); this.sfx.noise(0.14, 0.6, 900); return; }
    if (u.dep) { this.deps?.hit(u.dep, 60); this.sfx.noise(0.16, 0.6, 1100); return; }
    if (c) {
      this.destr?.do({ t: 'dmg', id: c.id, src: 'melee', amt: 34 });
      this.sfx.noise(0.18, 0.7, c.kind === 'barricade' ? 850 : 450);
    }
  }

  update(dt, inp, pl) {
    pl.ads = inp.btn(2) && !this.reloading && !pl.sprint && !pl.vault && this.meleeT <= 0 && pl.busy <= 0;
    if (inp.hit('Digit1')) this.switchTo(0);
    if (inp.hit('Digit2')) this.switchTo(1);
    if (inp.hit('KeyR')) this.reload();
    if (inp.hit('KeyC')) this.melee(pl);
    this.cool -= dt;
    this.meleeCd -= dt;
    if (this.meleeT > 0) this.meleeT = Math.max(0, this.meleeT - dt);
    const w = this.w;
    if (this.reloading) {
      this.rt -= dt;
      if (this.rt <= 0) {
        const n = Math.min(w.d.mag - w.ammo, w.res);
        w.ammo += n;
        w.res -= n;
        this.reloading = false;
      }
    }
    const fire = inp.btn(0) && !pl.sprint && !pl.vault && this.meleeT <= 0 && pl.busy <= 0;
    if (fire && this.cool <= 0 && !this.reloading && (w.d.auto || !this.held)) this.fire(pl);
    this.held = inp.btn(0);
  }

  fire(pl) {
    const w = this.w, d = w.d;
    if (w.ammo <= 0) { this.reload(); this.cool = 0.2; return; }
    w.ammo--;
    this.cool = 60 / d.rpm;
    const sp = d.spread * (pl.ads ? 0.30 : 1) * (pl.vel.length() > 0.5 ? 1.8 : 1) * (pl.crouch ? 0.8 : 1) * (pl.onGround ? 1 : 3);
    const dir = new THREE.Vector3();
    for (let i = 0; i < d.pellets; i++) {
      this.cam.getWorldDirection(dir);
      dir.x += (Math.random() - 0.5) * 2 * sp;
      dir.y += (Math.random() - 0.5) * 2 * sp;
      dir.z += (Math.random() - 0.5) * 2 * sp;
      dir.normalize();
      this.rc.set(this.cam.position, dir);
      let pen = 0;
      for (const h of this.rc.intersectObjects(this.world.shootables, false)) {
        const u = h.object.userData, c = u.c, f = Math.pow(0.5, pen);
        if (u.target) { u.target.hit(d.dmg * f); break; }
        if (u.remote !== undefined) { this.net?.hit(u.remote, d.id, pen); break; }
        if (u.dep) { this.deps?.hit(u.dep, d.dmg * f); break; }
        this.mark(h.point);
        if (c) {
          if (c.kind === 'barricade') this.destr?.do({ t: 'dmg', id: c.id, src: 'bullet', amt: d.dmg });
          if (c.kind === 'soft' && !c.reinf && !c.floor && pen < 2) { pen++; continue; }
        }
        break;
      }
    }
    pl.pitch += d.recoil * (pl.ads ? 0.7 : 1);
    pl.yaw += (Math.random() - 0.5) * d.recoil * 0.6;
    this.k = 1;
    this.flash = 0.05;
    this.sfx.shot(d);
  }
  mark(p) {
    const m = this.marks[this.mi++ % 40];
    m.position.copy(p);
    m.visible = true;
  }

  animate(dt, pl) {
    this.adsK += ((pl.ads ? 1 : 0) - this.adsK) * Math.min(1, dt * 13);
    const k = this.adsK;

    const baseFov = this.fov || 75;
    const zoom = this.optic?.zoom || 1.3;
    const adsFov = baseFov / zoom;
    this.cam.fov += ((baseFov * (1 - k) + adsFov * k) - this.cam.fov) * Math.min(1, dt * 15);
    this.cam.updateProjectionMatrix();

    const cross = document.getElementById('cross');
    const dot = document.getElementById('cross-dot');
    if (cross) cross.style.opacity = String(Math.max(0, 0.92 * (1 - k * 1.4)));
    if (dot) dot.style.opacity = String(Math.max(0, 1 - k * 1.4));

    this.k *= Math.max(0, 1 - dt * 14);
    this.flash -= dt;
    this.fl.visible = this.flash > 0;

    const p = pl.busy || 0, bk = pl.busyKind;
    const inCam = this.root.visible;
    this.barRig.visible = inCam && p > 0 && bk === 'barricade';
    this.reinfRig.visible = inCam && p > 0 && bk === 'reinforce';

    if (this.barRig.visible) {
      const lift = Math.min(1, p / 0.35);
      const unroll = Math.max(0, Math.min(1, (p - 0.30) / 0.40));
      const nail = p > 0.70 ? Math.sin(((p - 0.70) / 0.30) * Math.PI * 2) : 0;
      this.barRig.position.set(0, -0.24 + lift * 0.20, -0.36 - unroll * 0.06);
      this.barRig.rotation.set((1 - lift) * 0.6, 0, 0);
      this.barSlats.forEach((s, i) => {
        const f = Math.max(0, Math.min(1, unroll * 1.4 - i * 0.15));
        s.position.y = 0.08 - i * 0.046 * f;
        s.rotation.x = (1 - f) * 1.1;
      });
      this.barLHand.position.set(-0.15, 0.08 - unroll * 0.14, 0.02);
      this.barRHand.position.set(p > 0.85 ? -0.12 : 0.14, p > 0.85 ? 0.06 : -0.04, 0.02 - Math.abs(nail) * 0.06);
      const phase = p > 0.85 ? 2 : p > 0.70 ? 1 : 0;
      if (phase !== this.lastBusyPhase) { this.lastBusyPhase = phase; if (phase > 0) this.sfx.noise(0.07, 0.5, 1400); }
    } else if (this.reinfRig.visible) {
      const lift = Math.min(1, p / 0.35);
      const slam = Math.max(0, Math.min(1, (p - 0.35) / 0.25));
      const crank = Math.max(0, Math.min(1, (p - 0.65) / 0.35));
      this.reinfRig.position.set(0, -0.28 + lift * 0.24 + Math.sin(slam * Math.PI) * 0.03, -0.38 - slam * 0.08);
      this.reinfRig.rotation.set((1 - lift) * 0.75, 0, 0);
      this.reinfLever.rotation.z = -crank * 1.35;
      this.reinfRHand.position.set(-Math.cos(crank * 1.35) * 0.13, -Math.sin(crank * 1.35) * 0.13, 0.04);
      const phase = p > 0.65 ? 2 : p > 0.35 ? 1 : 0;
      if (phase !== this.lastBusyPhase) {
        this.lastBusyPhase = phase;
        if (phase === 1) this.sfx.noise(0.14, 0.6, 420);
        if (phase === 2) this.sfx.noise(0.12, 0.5, 1800);
      }
    } else {
      this.lastBusyPhase = -1;
    }

    const mSwing = this.meleeT > 0 ? Math.sin((1 - this.meleeT / 0.28) * Math.PI) : 0;
    this.fist.visible = mSwing > 0.05 && inCam && p <= 0;
    if (this.fist.visible) {
      this.fist.position.set(-0.18 + mSwing * 0.16, -0.14 + mSwing * 0.08, -0.22 - mSwing * 0.28);
      this.fist.rotation.set(mSwing * 0.25, -mSwing * 0.5, mSwing * 0.3);
    }

    const sp = Math.hypot(pl.vel.x, pl.vel.z), sw = sp > 0.5 && pl.onGround ? Math.sin(pl.bob * 2) * 0.01 * (1 - k) : 0;
    const busyDrop = p > 0 ? Math.min(1, p * 5) : 0;
    const rl = this.reloading ? Math.sin((1 - this.rt / this.w.d.reload) * Math.PI) : 0;
    const spr = (pl.sprint || pl.rap) ? 1 : 0;
    this.rhand.visible = !!pl.rap && !this.fist.visible && p <= 0;
    this.rhand.position.y = -0.05 + (pl.rap ? Math.sin(performance.now() / 250) * 0.015 : 0);

    const hipY = -0.165;
    const adsY = -(this.optic?.eyeY || 0.082);
    const adsZ = (this.optic?.type === 'acog' || this.optic?.type === 'scope20') ? -0.18 : this.optic?.type === 'rmr' ? -0.24 : -0.23;

    this.root.position.set(
      0.21 * (1 - k) + sw + mSwing * 0.18,
      hipY * (1 - k) + adsY * k + sw * 0.8 - rl * 0.25 - spr * 0.05 - mSwing * 0.08 - busyDrop * 0.32,
      -0.35 * (1 - k) + adsZ * k + this.k * 0.04 + mSwing * 0.12 + busyDrop * 0.14
    );

    this.root.rotation.set(
      0.03 * (1 - k) + this.k * 0.05 - rl * 0.8 + spr * 0.3 + busyDrop * 0.95,
      0.14 * (1 - k) - spr * 0.4 - mSwing * 0.4,
      -0.04 * (1 - k)
    );
  }
}
