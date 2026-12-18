import * as THREE from 'three';
// Contextual F interactions (distance + validity checked). Timed actions with Siege animation phases.
const PANEL_W = 2.55;

export function wallSlot(c, pt) {
  const alongX = (c.x1 - c.x0) >= (c.z1 - c.z0);
  const start = alongX ? c.x0 : c.z0;
  const end = alongX ? c.x1 : c.z1;
  const span = end - start;
  if (span <= PANEL_W * 1.35) return 0;
  const count = Math.max(1, Math.round(span / PANEL_W));
  const hitPos = alongX ? pt.x : pt.z;
  return Math.max(0, Math.min(count - 1, Math.floor(((hitPos - start) / span) * count)));
}

export class Interaction {
  constructor(camera, world, destr, sfx) {
    this.cam = camera; this.w = world; this.destr = destr; this.sfx = sfx;
    this.rc = new THREE.Raycaster(); this.rc.far = 2.6;
    this.pending = null; this.target = null;
  }
  find(side, res) {
    const p = this.cam.position, d = this.cam.getWorldDirection(new THREE.Vector3());
    let best = null;
    for (const o of this.w.openings) {
      if (o.bar) continue;
      const b = o.box, v = new THREE.Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2).sub(p), dist = v.length();
      if (dist < 2.4 && v.normalize().dot(d) > 0.85 && (!best || dist < best.dist)) best = { o, dist };
    }
    if (best && side === 'DEF' && res.barricades > 0) return { label: `[F] Barricade ${best.o.type}`, kind: 'barricade', id: best.o.id };

    this.rc.set(p, d);
    const hit = this.rc.intersectObjects(this.w.shootables, false)[0];
    const c = hit?.object.userData.c;
    if (c && side === 'DEF' && c.kind === 'soft' && !c.floor && !c.reinf && res.reinforce > 0) {
      const slot = wallSlot(c, hit.point);
      if (!c.slots?.has(slot)) {
        return { label: '[F] Reinforce wall', kind: 'reinforce', id: c.id, slot };
      }
    }
    return null;
  }
  update(dt, inp, pl, side, res) {
    pl.busy = 0;
    pl.busyKind = null;
    if (this.pending) {
      const a = this.pending;
      a.t -= dt;
      pl.busy = Math.max(0, Math.min(1, 1 - a.t / a.dur));
      pl.busyKind = a.kind;
      this.target = null;
      if (a.t <= 0) {
        this.pending = null;
        pl.busy = 0;
        pl.busyKind = null;
        const cur = this.find(side, res);
        if (cur && cur.id === a.id && cur.slot === a.slot) {
          if (a.kind === 'barricade') res.barricades--;
          else res.reinforce--;
          this.destr.do({ t: a.kind, id: a.id, slot: a.slot });
        }
      }
      return;
    }
    this.target = this.find(side, res);
    if (this.target && inp.hit('KeyF')) {
      const baseDur = this.target.kind === 'barricade' ? 1.05 : 1.35;
      const dur = res.fast ? baseDur * 0.65 : baseDur;
      this.pending = { ...this.target, t: dur, dur };
      this.sfx.noise(0.12, 0.45, this.target.kind === 'barricade' ? 750 : 500);
    }
  }
}
