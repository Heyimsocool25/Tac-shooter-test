import * as THREE from 'three';
import { gadgetModel } from '../models/gadgets.js';

export const UTIL_DEFS = {
  frag:   { id: 'frag',   name: 'FRAG GRENADE',   side: 'ATK', count: 2, speed: 15.5, fuse: 3.1, desc: '3.1s fuse. Bounces off surfaces, breaches soft walls, and deals heavy shrapnel damage.' },
  flash:  { id: 'flash',  name: 'STUN GRENADE',   side: 'ATK', count: 3, speed: 17.0, fuse: 1.6, desc: '1.6s fuse. Blinds enemies and operators looking toward the detonation.' },
  smoke:  { id: 'smoke',  name: 'SMOKE GRENADE',  side: 'ATK', count: 2, speed: 15.0, fuse: 1.8, desc: 'Deploys a dense 14s tactical smoke screen to block sightlines.' },
  impact: { id: 'impact', name: 'IMPACT GRENADE', side: 'DEF', count: 2, speed: 18.5, fuse: 0,   desc: 'Detonates on contact to carve instant Siege rotation holes in soft walls.' },
  c4:     { id: 'c4',     name: 'NITRO CELL (C4)',side: 'DEF', count: 1, speed: 10.5, fuse: -1,  desc: 'Sticks to walls/ceilings with a blinking LED. Press [4] / [MMB] again to detonate.' }
};

export class Utilities {
  constructor(camera, scene, world, destr, sfx, player) {
    Object.assign(this, { cam: camera, scene, w: world, destr, sfx, pl: player });
    this.kind = 'frag';
    this.count = 2;
    this.items = [];
    this.smokes = [];
    this.fx = [];
    this.plantedC4 = null;
    this.flashAlpha = 0;
    this.msg = '';
    this.msgT = 0;
    this.onEvent = null;
    this.rc = new THREE.Raycaster();

    // Fullscreen flashbang glare overlay
    this.glareEl = document.createElement('div');
    Object.assign(this.glareEl.style, {
      position: 'fixed', inset: '0', background: '#ffffff',
      pointerEvents: 'none', opacity: '0', zIndex: '12'
    });
    document.body.appendChild(this.glareEl);
  }

  say(m) { this.msg = m; this.msgT = 2.0; }

  setUtility(kind) {
    const def = UTIL_DEFS[kind] || UTIL_DEFS.frag;
    this.kind = def.id;
    this.count = def.count;
  }

  reset() {
    for (const it of this.items) this.scene.remove(it.mesh);
    for (const sm of this.smokes) this.scene.remove(sm.grp);
    for (const f of this.fx) this.scene.remove(f.m);
    this.items = [];
    this.smokes = [];
    this.fx = [];
    this.plantedC4 = null;
    this.flashAlpha = 0;
    this.glareEl.style.opacity = '0';
  }

  update(dt, inp, isPrep = false) {
    if (this.msgT > 0) this.msgT -= dt;

    // Fade flashbang screen glare
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.42);
      this.glareEl.style.opacity = String(Math.min(1, this.flashAlpha));
    }

    // Trigger throw or C4 detonation with [4] or rebindable [utility] (Middle Mouse)
    if (!isPrep && (inp.hit('Digit4') || inp.hit('utility'))) {
      if (this.plantedC4) {
        this.detonateC4();
      } else if (this.count > 0) {
        this.count--;
        this.throwUtil(this.kind);
      } else {
        this.say('No secondary utility left');
      }
    }

    this.stepProjectiles(dt);
    this.stepSmokes(dt);
    this.stepFx(dt);
  }

  throwUtil(kind, remoteData = null) {
    const def = UTIL_DEFS[kind] || UTIL_DEFS.frag;
    const mesh = gadgetModel(kind);
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();

    if (remoteData) {
      pos.set(remoteData.x, remoteData.y, remoteData.z);
      vel.set(remoteData.vx, remoteData.vy, remoteData.vz);
    } else {
      const dir = new THREE.Vector3();
      this.cam.getWorldDirection(dir);
      pos.copy(this.cam.position).addScaledVector(dir, 0.45);
      vel.copy(dir).multiplyScalar(def.speed);
      vel.y += kind === 'c4' ? 2.6 : 2.1;
      this.sfx.noise(0.08, 0.35, 700);
      this.onEvent?.({ t: 'throw', kind, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z });
      if (kind === 'c4') this.say('NITRO CELL THROWN — Press [4] / [MMB] to detonate!');
    }

    mesh.position.copy(pos);
    this.scene.add(mesh);
    const item = { kind, mesh, pos, vel, fuse: def.fuse, stuck: false, local: !remoteData, beepT: 0 };
    this.items.push(item);
    if (kind === 'c4' && !remoteData) this.plantedC4 = item;
  }

  detonateC4() {
    if (!this.plantedC4) return;
    const c4 = this.plantedC4;
    this.plantedC4 = null;
    this.onEvent?.({ t: 'det_c4' });
    this.explode(c4);
    const idx = this.items.indexOf(c4);
    if (idx >= 0) this.items.splice(idx, 1);
  }
  stepProjectiles(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];

      if (it.kind === 'c4') {
        it.beepT += dt;
        const led = it.mesh.userData.led;
        if (led) led.material.emissiveIntensity = Math.sin(it.beepT * 18) > 0 ? 3.0 : 0.2;
      }

      if (!it.stuck) {
        it.vel.y -= 17.5 * dt;
        const step = it.vel.clone().multiplyScalar(dt);
        const dist = step.length();

        if (dist > 0.0001) {
          this.rc.far = dist + 0.08;
          this.rc.set(it.pos, step.clone().normalize());
          const hit = this.rc.intersectObjects(this.w.shootables, false)[0];

          if (hit) {
            const n = hit.face.normal.clone();
            it.pos.copy(hit.point).addScaledVector(n, 0.06);

            if (it.kind === 'impact') {
              this.explode(it);
              this.items.splice(i, 1);
              continue;
            } else if (it.kind === 'c4') {
              it.stuck = true;
              it.vel.set(0, 0, 0);
              it.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
              this.sfx.click();
            } else {
              // Bounce off floor/walls with friction damping
              const vn = it.vel.dot(n);
              if (vn < 0) {
                it.vel.addScaledVector(n, -1.52 * vn);
                it.vel.multiplyScalar(0.68);
                if (it.vel.length() < 0.65) {
                  it.vel.set(0, 0, 0);
                  it.stuck = true;
                } else {
                  this.sfx.noise(0.04, 0.25, 1600);
                }
              }
            }
          } else {
            it.pos.add(step);
          }
        }
        it.mesh.position.copy(it.pos);
        if (!it.stuck && it.kind !== 'c4') {
          it.mesh.rotation.x += dt * 9;
          it.mesh.rotation.z += dt * 6;
        }
      }

      if (it.fuse > 0) {
        it.fuse -= dt;
        if (it.fuse <= 0) {
          this.explode(it);
          this.items.splice(i, 1);
        }
      }
    }
  }

  explode(it) {
    this.scene.remove(it.mesh);
    const p = it.pos;

    if (it.kind === 'smoke') {
      this.spawnSmoke(p);
      this.sfx.noise(0.45, 0.5, 950);
      return;
    }

    if (it.kind === 'flash') {
      this.addBlastSphere(p, 0xffffff, 0.95, 0.35);
      this.sfx.noise(0.25, 0.95, 3400, 'bandpass');
      this.applyFlash(p);
      return;
    }

    // Explosive detonation: Frag (radius 3.2m), Impact (radius 2.1m), C4 (radius 4.2m)
    const radius = it.kind === 'c4' ? 4.2 : it.kind === 'impact' ? 2.1 : 3.2;
    const maxDmg = it.kind === 'c4' ? 140 : it.kind === 'impact' ? 65 : 125;

    this.addBlastSphere(p, 0xff8822, 0.9, 0.45);
    this.sfx.noise(0.75, 1.0, it.kind === 'impact' ? 520 : 320);

    // Breach soft walls, barricades & unreinforced hatches within radius
    for (const c of this.w.colliders) {
      if (c.reinf || c.kind === 'solid') continue;
      const d = Math.hypot(
        Math.max(c.x0 - p.x, 0, p.x - c.x1),
        Math.max(c.y0 - p.y, 0, p.y - c.y1),
        Math.max(c.z0 - p.z, 0, p.z - c.z1)
      );
      if (d < radius * 0.72 && (c.kind === 'soft' || c.kind === 'barricade')) {
        this.destr?.do({ t: 'dmg', id: c.id, src: it.kind, amt: 999 });
      }
    }

    // Shrapnel self/proximity damage check
    const eye = new THREE.Vector3(this.pl.pos.x, this.pl.pos.y + 1.0, this.pl.pos.z);
    const dist = eye.distanceTo(p);
    if (dist < radius && !this.pl.dead) {
      const dmg = Math.round(maxDmg * (1 - dist / radius));
      if (dmg > 4) {
        this.pl.hp = Math.max(0, (this.pl.hp ?? 100) - dmg);
        if (this.pl.hp <= 0) this.pl.dead = true;
      }
    }
  }

  applyFlash(p) {
    const eye = new THREE.Vector3(this.pl.pos.x, this.pl.pos.y + 1.5, this.pl.pos.z);
    const toFlash = p.clone().sub(eye);
    const dist = toFlash.length();
    if (dist > 14) return;
    const look = new THREE.Vector3();
    this.cam.getWorldDirection(look);
    const facing = Math.max(0.25, look.dot(toFlash.normalize()));
    this.flashAlpha = Math.max(this.flashAlpha, Math.min(1.35, (1 - dist / 14) * facing * 1.6));
  }
  spawnSmoke(p) {
    const grp = new THREE.Group();
    grp.position.copy(p);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xd8dfe8, roughness: 0.95, metalness: 0.0,
      transparent: true, opacity: 0.78, depthWrite: false
    });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.75 + (i % 3) * 0.45;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1.15 + (i % 2) * 0.35, 14, 12), puffMat);
      puff.position.set(Math.cos(a) * r, 0.75 + (i % 3) * 0.35, Math.sin(a) * r);
      grp.add(puff);
    }
    grp.scale.setScalar(0.15);
    this.scene.add(grp);
    this.smokes.push({ grp, mat: puffMat, t: 0, life: 14.0 });
  }

  stepSmokes(dt) {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.t += dt;
      const grow = Math.min(1, sm.t / 1.4);
      sm.grp.scale.setScalar(0.15 + grow * 0.95);
      sm.grp.rotation.y += dt * 0.14;
      if (sm.t > sm.life - 2.5) {
        sm.mat.opacity = Math.max(0, 0.78 * ((sm.life - sm.t) / 2.5));
      }
      if (sm.t >= sm.life) {
        this.scene.remove(sm.grp);
        this.smokes.splice(i, 1);
      }
    }
  }

  addBlastSphere(p, col, startOpacity, dur) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 12),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: startOpacity })
    );
    m.position.copy(p);
    this.scene.add(m);
    this.fx.push({ m, t: 0, dur, startOpacity });
  }

  stepFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = f.t / f.dur;
      f.m.scale.setScalar(1 + k * 6.5);
      f.m.material.opacity = Math.max(0, f.startOpacity * (1 - k));
      if (f.t >= f.dur) {
        this.scene.remove(f.m);
        this.fx.splice(i, 1);
      }
    }
  }
}
