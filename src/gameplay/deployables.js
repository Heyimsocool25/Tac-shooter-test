import * as THREE from 'three';
import { gadgetModel } from '../models/gadgets.js';
import { SITES } from '../shared/constants.js';

// STATIC sensor, FROSTBITE trap, BULWARK shield, ECHO camera, Map Security Cams & Scout Drones
const KIND = { STATIC: 'sensor', FROSTBITE: 'trap', BULWARK: 'shield', ECHO: 'camera' };
const HP = { sensor: 30, trap: 30, camera: 25, shield: 200, scout_drone: 15 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const MAP_CAMERAS = [
  { id: 901, label: 'CAM 1 · EXT SOUTH GATE',   x: 5.5,   y: 5.65, z: 12.25, nx: 0,    ny: -0.35, nz: 0.94 },
  { id: 902, label: 'CAM 2 · EXT EAST YARD',    x: 34.25, y: 5.65, z: 1.0,   nx: 0.94, ny: -0.35, nz: 0 },
  { id: 903, label: 'CAM 3 · 2F COMMAND HALL',  x: 10.0,  y: 8.75, z: -7.4,  nx: 0,    ny: -0.32, nz: 0.95 },
  { id: 904, label: 'CAM 4 · 1F MAIN LOBBY',    x: 5.5,   y: 5.75, z: 11.4,  nx: 0,    ny: -0.32, nz: -0.95 },
  { id: 905, label: 'CAM 5 · 1F EAST KILL BOX', x: 25.6,  y: 5.75, z: -2.6,  nx: -0.7, ny: -0.32, nz: 0.64 },
  { id: 906, label: 'CAM 6 · B1 PUMPING & CRYO',x: 4.5,   y: 2.75, z: -2.1,  nx: 0,    ny: -0.28, nz: 0.96 }
];

export class Deployables {
  constructor(camera, scene, world, sfx, player) {
    Object.assign(this, { cam: camera, scene, w: world, sfx, pl: player });
    this.items = [];
    this.n = 0;
    this.fx = [];
    this.drone = null;
    this.activeDroneItem = null;
    this.view = -1;
    this.msg = '';
    this.msgT = 0;
    this.onEvent = null;
    this.rc = new THREE.Raycaster();
    this.targets = world.shootables.filter(m => m.userData.target);
    this.spottedSites = new Set();
    this.scoutDronesLeft = 2;
    this.spawnMapCameras();
  }

  say(m) { this.msg = m; this.msgT = 2.4; }
  do(e) { this.apply(e); this.onEvent?.(e); }
  hit(i, amt) { this.do({ t: 'dmg', id: i.id, amt }); }

  spawnMapCameras() {
    for (const c of MAP_CAMERAS) {
      if (this.items.some(x => x.id === c.id)) continue;
      this.make({
        t: 'place',
        id: c.id,
        kind: 'camera',
        side: 'DEF',
        isMapCam: true,
        label: c.label,
        x: c.x,
        y: c.y,
        z: c.z,
        nx: c.nx,
        ny: c.ny,
        nz: c.nz
      });
    }
  }
  apply(e) {
    if (e.t === 'place') {
      if (!this.items.some(x => x.id === e.id)) this.make(e);
    } else if (e.t === 'move_drone') {
      const i = this.items.find(x => x.id === e.id);
      if (i) {
        i.pos.set(e.x, e.y, e.z);
        i.mesh.position.set(e.x, e.y, e.z);
        i.mesh.rotation.y = e.yaw;
      }
    } else if (e.t === 'dmg') {
      const i = this.items.find(x => x.id === e.id);
      if (i && (i.hp -= e.amt) <= 0) this.kill(i);
    } else if (e.t === 'jam') {
      const p = V(e.x, e.y, e.z);
      for (const i of this.items) if (i.kind === 'camera' && i.pos.distanceTo(p) < 12) i.jam = 8;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(1, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.6, wireframe: true })
      );
      m.position.copy(p);
      this.scene.add(m);
      this.fx.push({ m, t: 0 });
    }
  }

  make(e) {
    const p = V(e.x, e.y, e.z), n = V(e.nx || 0, e.ny ?? 1, e.nz || 0).normalize();
    let m, col = null, lens = null, vis = null;
    let camDir = n.clone();
    let camEye = p.clone();

    if (e.kind === 'scout_drone') {
      vis = gadgetModel('scout_drone');
      m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
      vis.position.y = -0.11;
      m.add(vis);
      lens = vis.userData.lens || null;
      m.position.set(p.x, p.y + 0.11, p.z);
      m.rotation.y = e.yaw || 0;
    } else if (e.kind === 'shield') {
      const sx = Math.abs(Math.sin(e.yaw)) > Math.abs(Math.cos(e.yaw)) ? 0.12 : 1.3;
      const sz = sx === 0.12 ? 1.3 : 0.12;
      m = new THREE.Mesh(new THREE.BoxGeometry(sx, 1, sz), new THREE.MeshBasicMaterial({ visible: false }));
      m.add(gadgetModel('shield', { sx, sz }));
      m.position.set(p.x, p.y + 0.5, p.z);
      col = { id: 'd' + e.id, x0: p.x - sx / 2, x1: p.x + sx / 2, y0: p.y, y1: p.y + 1, z0: p.z - sz / 2, z1: p.z + sz / 2, kind: 'shield' };
      this.w.colliders.push(col);
    } else {
      const g = { sensor: [0.22, 0.14, 0.22], trap: [0.5, 0.06, 0.5], camera: [0.26, 0.22, 0.26] }[e.kind];
      vis = gadgetModel(e.kind);
      m = new THREE.Mesh(new THREE.BoxGeometry(...g), new THREE.MeshBasicMaterial({ visible: false }));
      m.add(vis);
      lens = vis.userData.lens || null;
      m.position.copy(p).addScaledVector(n, e.kind === 'trap' ? 0.03 : 0.09);

      if (e.kind === 'camera') {
        // If mounted on a ceiling/floor (|ny| > 0.7), aim outward along player's look direction & tilted down into the room
        if (Math.abs(n.y) > 0.7) {
          const yaw = e.yaw ?? 0;
          const horiz = V(-Math.sin(yaw), 0, -Math.cos(yaw));
          camDir = horiz.multiplyScalar(0.88).add(V(0, n.y < 0 ? -0.46 : 0.46, 0)).normalize();
        } else {
          camDir = n.clone();
        }
        m.lookAt(m.position.clone().add(camDir));
        // Offset feed eye 0.22m in front of camera hitbox so feedCam never clips inside its own mesh or wall
        camEye = m.position.clone().addScaledVector(camDir, 0.22);
      } else {
        m.quaternion.setFromUnitVectors(V(0, 1, 0), n);
      }
    }

    const baseYaw = Math.atan2(-camDir.x, -camDir.z);
    const basePitch = Math.asin(Math.max(-0.95, Math.min(0.95, camDir.y)));

    const it = {
      id: e.id,
      kind: e.kind,
      side: e.side,
      isMapCam: !!e.isMapCam,
      label: e.label || (e.isMapCam ? `SECURITY CAM #${e.id}` : `ECHO YOKAI CAM`),
      ownerLocal: !!e.ownerLocal,
      pos: m.position.clone(),
      eyePos: camEye,
      dir: camDir,
      baseYaw,
      basePitch,
      panYaw: 0,
      panPitch: 0,
      hp: HP[e.kind],
      mesh: m,
      vis,
      col,
      lens,
      jam: 0,
      cd: 0
    };
    m.userData.dep = it;
    m.castShadow = true;
    this.scene.add(m);
    this.w.shootables.push(m);
    this.items.push(it);
    return it;
  }
  kill(i) {
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9 })
    );
    spark.position.copy(i.pos);
    this.scene.add(spark);
    this.fx.push({ m: spark, t: 0.45 });

    if (this.activeDroneItem?.id === i.id) {
      this.drone = null;
      this.activeDroneItem = null;
      this.say('DRONE DESTROYED!');
    } else if (i.kind === 'scout_drone' && i.ownerLocal) {
      this.say('PARKED DRONE DESTROYED!');
    } else if (i.kind === 'camera' && this.view >= 0) {
      this.view = -1;
      this.say(`${i.label} DESTROYED!`);
    }

    this.scene.remove(i.mesh);
    for (const [a, x] of [[this.w.shootables, i.mesh], [this.w.colliders, i.col], [this.items, i]]) {
      const k = a.indexOf(x);
      if (k >= 0) a.splice(k, 1);
    }
    this.sfx.noise(0.3, 0.6, 1500);
  }

  place(kind, res) {
    if (res.gadget <= 0) return this.say('No gadgets left');
    this.rc.far = 3.5;
    this.rc.set(this.cam.position, this.cam.getWorldDirection(V(0, 0, 0)));
    const h = this.rc.intersectObjects(this.w.shootables, false)[0];
    if (!h || h.distance < 0.7) return this.say('Look at a nearby wall or ceiling');
    const n = h.face.normal;
    if ((kind === 'trap' || kind === 'shield') && n.y < 0.7) return this.say('Needs a floor');
    res.gadget--;
    const id = ++this.n;
    this.do({
      t: 'place',
      id,
      kind,
      side: this.pl.side,
      label: kind === 'camera' ? `ECHO YOKAI #${id}` : undefined,
      x: h.point.x,
      y: h.point.y,
      z: h.point.z,
      nx: n.x,
      ny: n.y,
      nz: n.z,
      yaw: this.pl.yaw
    });
    if (kind === 'camera') {
      const cams = this.items.filter(x => x.kind === 'camera');
      this.view = Math.max(0, cams.findIndex(x => x.id === id));
      this.say('Echo Camera deployed — [V] Cycle · [WASD] Pan/Tilt · [X] Exit');
    }
    this.sfx.click();
  }

  reset() {
    for (const i of [...this.items]) this.kill(i);
    this.drone = null;
    this.activeDroneItem = null;
    this.view = -1;
    this.spottedSites.clear();
    this.scoutDronesLeft = 2;
    this.spawnMapCameras();
  }
  update(dt, inp, op, res, isPrep = false, remotes = null) {
    this.msgT -= dt;
    this.pl.side = op.side;
    for (const f of this.fx) {
      f.t += dt;
      f.m.scale.setScalar(1 + f.t * 14);
      f.m.material.opacity = Math.max(0, 0.6 - f.t);
      if (f.t > 0.8) { this.scene.remove(f.m); f.dead = 1; }
    }
    this.fx = this.fx.filter(f => !f.dead);

    const pp = this.pl.pos, pl = this.pl;

    if ((inp.hit('Digit5') || inp.hit('KeyX')) && op.side === 'ATK') {
      if (isPrep) {
        this.say('Droning Phase active — [Space] to jump');
      } else if (this.drone) {
        this.endDrone();
      } else {
        const parked = this.items.find(x => x.kind === 'scout_drone' && x.ownerLocal);
        if (parked) {
          this.enterParkedDrone(parked);
        } else if (this.scoutDronesLeft > 0) {
          this.scoutDronesLeft--;
          this.launch(false, false);
        } else {
          this.say('No scout drones left');
        }
      }
    }

    if (inp.hit('KeyG')) {
      if (op.name === 'VOLT' && !isPrep) this.drone ? this.endDrone() : this.launch(true);
      else if (op.name === 'GHOST' && !isPrep) {
        if (res.gadget > 0) {
          res.gadget--;
          this.do({ t: 'jam', x: pp.x, y: pp.y + 1, z: pp.z });
          this.say('Camera disruptor pulse');
        } else this.say('No charges left');
      } else if (KIND[op.name]) this.place(KIND[op.name], res);
    }

    // Defender Security & Echo Camera Cycling ([V] next, [X] exit)
    const cams = this.items.filter(i => i.kind === 'camera');
    if (op.side !== 'DEF') {
      this.view = -1;
    } else if (inp.hit('KeyX') && this.view >= 0) {
      this.view = -1;
      this.say('Closed Security Camera Feed');
    } else if (inp.hit('KeyV')) {
      if (!cams.length) {
        this.say('All Security Cameras destroyed');
      } else {
        this.view = (this.view + 1 >= cams.length) ? -1 : this.view + 1;
        if (this.view >= 0) {
          this.say(`${cams[this.view].label} (${this.view + 1}/${cams.length}) · [V] Next · [WASD] Pan · [X] Exit`);
        } else {
          this.say('Closed Security Camera Feed');
        }
      }
    }

    // Pan & tilt active Defender camera with WASD / Arrow keys
    if (op.side === 'DEF' && this.view >= 0 && cams[this.view]) {
      const ac = cams[this.view];
      const yawIn = (inp.down('KeyA') || inp.down('ArrowLeft') ? 1 : 0) - (inp.down('KeyD') || inp.down('ArrowRight') ? 1 : 0);
      const pitchIn = (inp.down('KeyW') || inp.down('ArrowUp') ? 1 : 0) - (inp.down('KeyS') || inp.down('ArrowDown') ? 1 : 0);
      if (yawIn || pitchIn) {
        ac.panYaw = Math.max(-1.15, Math.min(1.15, ac.panYaw + yawIn * 1.4 * dt));
        ac.panPitch = Math.max(-0.55, Math.min(0.45, ac.panPitch + pitchIn * 1.1 * dt));
        const y = ac.baseYaw + ac.panYaw;
        const p = Math.max(-1.35, Math.min(1.2, ac.basePitch + ac.panPitch));
        ac.dir.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize();
        ac.eyePos.copy(ac.pos).addScaledVector(ac.dir, 0.22);
        ac.mesh.lookAt(ac.pos.clone().add(ac.dir));
      }
    }

    const eye = V(pp.x, pp.y + 1, pp.z), spd = Math.hypot(pl.vel.x, pl.vel.z);
    for (const i of this.items) {
      i.cd -= dt;
      i.jam -= dt;
      if (i.lens && i.kind === 'camera') {
        const activeView = op.side === 'DEF' && this.view >= 0 && cams[this.view]?.id === i.id;
        i.lens.material.emissive.setHex(i.jam > 0 ? 0xff0000 : activeView ? 0x33bbff : 0x00cc44);
      }
      if (i.side === op.side || i.cd > 0) continue;
      const d = i.pos.distanceTo(eye);
      if (i.kind === 'sensor' && d < 6 && spd > 1) this.alert(i, 'Motion sensor triggered');
      else if (i.kind === 'trap' && pl.onGround && Math.hypot(i.pos.x - pp.x, i.pos.z - pp.z) < 0.6) {
        pl.slowT = 3;
        this.alert(i, 'Trap triggered', 6);
      } else if (i.kind === 'camera' && i.jam <= 0 && d < 12 && i.dir.dot(V(pp.x - i.pos.x, pp.y + 1 - i.pos.y, pp.z - i.pos.z).normalize()) > 0.55) {
        this.alert(i, `${i.label} spotted an enemy`, 4);
      }
    }

    if (this.drone) this.stepDrone(dt, inp, isPrep, remotes);
    for (const m of this.targets) {
      if ((m.userData.markT -= dt) <= 0 && m.userData.mk) m.userData.mk.visible = false;
    }
  }
  alert(i, t, cd = 3) {
    i.cd = cd;
    this.say('[Team alert] ' + t);
    this.sfx.noise(0.2, 0.4, 3000, 'bandpass');
  }

  enterParkedDrone(item) {
    this.activeDroneItem = item;
    item.mesh.visible = false;
    this.drone = {
      pos: V(item.pos.x, item.pos.y - 0.11, item.pos.z),
      vy: 0,
      onGround: true,
      jumpCd: 0,
      yaw: item.mesh.rotation.y,
      pitch: 0,
      batt: 25,
      isPrep: false,
      flying: false,
      syncT: 0
    };
    this.say('Reconnected to parked Scout Drone — [5] Park & Exit');
    this.sfx.click();
  }

  launch(isVoltFlying = false, isPrep = false) {
    const p = this.pl.pos;
    const startPos = isPrep ? V(0, 3.05, -13.8) : V(p.x, p.y + (isVoltFlying ? 1.1 : 0.05), p.z);
    const startYaw = isPrep ? 0 : this.pl.yaw;

    if (!isVoltFlying) {
      const old = this.items.find(x => x.kind === 'scout_drone' && x.ownerLocal);
      if (old) this.kill(old);

      const id = ++this.n;
      const item = this.make({
        t: 'place',
        id,
        kind: 'scout_drone',
        side: 'ATK',
        ownerLocal: true,
        x: startPos.x,
        y: startPos.y,
        z: startPos.z,
        yaw: startYaw
      });
      this.onEvent?.({
        t: 'place',
        id,
        kind: 'scout_drone',
        side: 'ATK',
        x: startPos.x,
        y: startPos.y,
        z: startPos.z,
        yaw: startYaw
      });
      this.activeDroneItem = item;
      item.mesh.visible = false;
    }

    this.drone = {
      pos: startPos,
      vy: 0,
      onGround: !isVoltFlying,
      jumpCd: 0,
      yaw: startYaw,
      pitch: 0,
      batt: isPrep ? 40 : (isVoltFlying ? 35 : 25),
      isPrep,
      flying: isVoltFlying,
      syncT: 0
    };
    this.say(isPrep
      ? 'PREP DRONING — [WASD] Drive · [Space] Jump · Locate Sites A & B!'
      : (isVoltFlying ? 'Volt Recon Drone — [Space] Up · [Ctrl] Down · [G] Exit' : 'Scout Drone deployed — [Space] Jump · [5] Park & Exit'));
    this.sfx.click();
  }

  endDrone() {
    if (this.activeDroneItem && this.drone) {
      const it = this.activeDroneItem;
      const d = this.drone;
      it.pos.set(d.pos.x, d.pos.y + 0.11, d.pos.z);
      it.mesh.position.copy(it.pos);
      it.mesh.rotation.y = d.yaw;
      it.mesh.visible = true;
      this.onEvent?.({ t: 'move_drone', id: it.id, x: it.pos.x, y: it.pos.y, z: it.pos.z, yaw: d.yaw });
    }
    this.drone = null;
    this.activeDroneItem = null;
  }

  droneHits(x, y, z) {
    const r = 0.14, h = 0.16;
    for (const c of this.w.colliders) {
      if (x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1 && y + h > c.y0 && y < c.y1) return c;
    }
    return null;
  }
  stepDrone(dt, inp, isPrep, remotes) {
    const d = this.drone;
    d.yaw -= inp.dx * 0.0022;
    d.pitch = Math.max(-1.4, Math.min(1.4, d.pitch - inp.dy * 0.0022));
    const s = Math.sin(d.yaw), c = Math.cos(d.yaw);
    const f = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0);
    const r = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0);

    if (d.flying) {
      const u = (inp.down('Space') ? 1 : 0) - (inp.down('ControlLeft') ? 1 : 0);
      const mv = { x: (-s * f + c * r) * 5.2 * dt, y: u * 3.4 * dt, z: (-c * f - s * r) * 5.2 * dt };
      for (const k of ['x', 'y', 'z']) {
        const q = d.pos.clone();
        q[k] += mv[k];
        if (q.y > 0.15 && !this.pl.pointBlocked(q.x, q.y, q.z, 0.18)) d.pos.copy(q);
      }
    } else {
      d.jumpCd = Math.max(0, d.jumpCd - dt);
      const spd = 5.4;
      let vx = -s * f + c * r, vz = -c * f - s * r;
      const len = Math.hypot(vx, vz) || 1;
      vx = (f || r) ? vx / len * spd : 0;
      vz = (f || r) ? vz / len * spd : 0;

      if (inp.hit('Space') && d.onGround && d.jumpCd <= 0) {
        d.vy = 6.2;
        d.onGround = false;
        d.jumpCd = 0.85;
        this.sfx.noise(0.08, 0.3, 900);
      }

      for (const [ax, delta] of [['x', vx * dt], ['z', vz * dt]]) {
        if (!delta) continue;
        const nx = ax === 'x' ? d.pos.x + delta : d.pos.x;
        const nz = ax === 'z' ? d.pos.z + delta : d.pos.z;
        const hit = this.droneHits(nx, d.pos.y, nz);
        if (!hit) {
          d.pos[ax] = ax === 'x' ? nx : nz;
        } else if (d.onGround && hit.y1 > d.pos.y && hit.y1 - d.pos.y <= 0.32 && !this.droneHits(nx, hit.y1, nz)) {
          d.pos.x = nx;
          d.pos.z = nz;
          d.pos.y = hit.y1;
        }
      }

      d.vy -= 19 * dt;
      d.pos.y += d.vy * dt;
      d.onGround = false;
      for (let i = 0; i < 4; i++) {
        const cHit = this.droneHits(d.pos.x, d.pos.y, d.pos.z);
        if (!cHit) break;
        if (d.vy <= 0) { d.pos.y = cHit.y1; d.onGround = true; d.vy = 0; }
        else { d.pos.y = cHit.y0 - 0.17; d.vy = 0; }
      }
      if (d.pos.y < 0.05) { d.pos.y = 0.05; d.onGround = true; d.vy = 0; }

      if (this.activeDroneItem) {
        const it = this.activeDroneItem;
        it.pos.set(d.pos.x, d.pos.y + 0.11, d.pos.z);
        it.mesh.position.copy(it.pos);
        it.mesh.rotation.y = d.yaw;
        if (it.vis?.userData.wheels && (f || r)) {
          for (const w of it.vis.userData.wheels) w.rotation.x -= spd * dt * 8;
        }
        if ((d.syncT += dt) >= 0.08) {
          d.syncT = 0;
          this.onEvent?.({ t: 'move_drone', id: it.id, x: it.pos.x, y: it.pos.y, z: it.pos.z, yaw: d.yaw });
        }
      }
    }

    if (!isPrep && (d.batt -= dt) <= 0) return this.endDrone();

    const eyePos = V(d.pos.x, d.pos.y + (d.flying ? 0 : 0.14), d.pos.z);
    const dir = V(-s * Math.cos(d.pitch), Math.sin(d.pitch), -c * Math.cos(d.pitch));

    SITES.forEach((st, idx) => {
      if (this.spottedSites.has(idx)) return;
      const sv = V(st.x, st.y + 0.6, st.z).sub(eyePos), dist = sv.length();
      if (dist < 11 && sv.normalize().dot(dir) > 0.55) {
        this.spottedSites.add(idx);
        this.say(`BOMB SITE ${'AB'[idx]} LOCATED!`);
        this.sfx.noise(0.22, 0.5, 2400, 'bandpass');
      }
    });

    const scanList = [...this.targets];
    if (remotes) for (const rem of remotes.values()) if (rem.m.visible && rem.team === 'DEF') scanList.push(rem.m);
    for (const m of scanList) {
      const v = m.position.clone().sub(eyePos), dist = v.length();
      if (dist > 18 || v.normalize().dot(dir) < 0.55) continue;
      this.rc.far = dist;
      this.rc.set(eyePos, v);
      if (this.rc.intersectObjects(this.w.shootables, false)[0]?.object === m) {
        const t = m.userData;
        if (!t.mk) {
          t.mk = new THREE.Mesh(
            new THREE.BoxGeometry(0.8, 2, 0.8),
            new THREE.MeshBasicMaterial({ color: 0xffcc00, wireframe: true, depthTest: false })
          );
          t.mk.renderOrder = 9;
          m.add(t.mk);
        }
        t.mk.visible = true;
        t.markT = 8;
      }
    }
  }

  droneCamera(cam) {
    const d = this.drone;
    cam.position.set(d.pos.x, d.pos.y + (d.flying ? 0 : 0.14), d.pos.z);
    cam.rotation.set(d.pitch, d.yaw, 0, 'YXZ');
  }

  feed(side) {
    if (side !== 'DEF' || this.view < 0) return null;
    const cams = this.items.filter(x => x.kind === 'camera');
    const i = cams[this.view];
    if (!i) { this.view = -1; return null; }
    return { pos: i.eyePos || i.pos, dir: i.dir, jam: i.jam > 0, label: i.label };
  }
}
