import * as THREE from 'three';
import {gadgetModel} from '../models/gadgets.js';
// Breaching gadgets (G): RAVEN charge (soft walls/barricades), BLAZE hard breach (1 reinforced panel), TORQUE vertical (floor hatches).
const MODE={RAVEN:'charge',BLAZE:'hard',TORQUE:'vertical'};
const OK={charge:c=>!c.reinf&&!c.floor&&(c.kind==='soft'||c.kind==='barricade'),hard:c=>!!c.reinf||(c.kind==='soft'&&!c.floor),vertical:c=>!!c.floor&&!c.reinf};
const HINT={charge:'Needs a soft wall or barricade',hard:'Needs a wall to breach',vertical:'Needs a floor hatch'};
export class Gadgets{
  constructor(camera,scene,world,destr,sfx){Object.assign(this,{cam:camera,scene,w:world,destr,sfx});this.rc=new THREE.Raycaster();this.rc.far=3;this.placed=null;this.fuse=0;this.msg='';this.msgT=0}
  say(m){this.msg=m;this.msgT=1.6}
  update(dt,inp,op,res){
    this.msgT-=dt;if(this.fuse>0&&(this.fuse-=dt)<=0)this.explode();
    const mode=MODE[op];if(!mode||!inp.hit('KeyG'))return;
    if(this.placed){if(!this.fuse){this.fuse=.5;this.sfx.click()}return}
    if(res.gadget<=0)return this.say('No charges left');
    this.rc.set(this.cam.position,this.cam.getWorldDirection(new THREE.Vector3()));
    const h=this.rc.intersectObjects(this.w.shootables,false)[0],c=h?.object.userData.c;
    if(!c||!OK[mode](c))return this.say(HINT[mode]);
    res.gadget--;const m=gadgetModel('charge',{mode});
    m.position.copy(h.point).addScaledVector(h.face.normal,.05);m.lookAt(h.point.clone().add(h.face.normal));this.scene.add(m);
    this.placed={mesh:m,pt:h.point.clone(),mode,target:c};this.sfx.click();this.say('Placed — press G to detonate');
  }
  explode(){
    const {pt,mode,mesh,target}=this.placed;this.scene.remove(mesh);this.placed=null;this.fuse=0;
    if(mode==='hard'){
      // Blaze's Exothermic charge breaches ONLY the single reinforced panel/wall it was planted on
      if(target&&!target.dead&&OK.hard(target))this.destr.do({t:'dmg',id:target.id,src:mode,amt:999});
      this.sfx.noise(.9,1,400);
      return;
    }
    const hit=[];
    for(const c of this.w.colliders){const d=Math.hypot(Math.max(c.x0-pt.x,0,pt.x-c.x1),Math.max(c.y0-pt.y,0,pt.y-c.y1),Math.max(c.z0-pt.z,0,pt.z-c.z1));
      if(d<1.4&&OK[mode](c))hit.push(c)}
    for(const c of hit)this.destr.do({t:'dmg',id:c.id,src:mode,amt:999});
    this.sfx.noise(.9,1,400);
  }
}
