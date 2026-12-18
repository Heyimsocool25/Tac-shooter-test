import * as THREE from 'three';
import {woodTex} from '../models/textures.js';
import {reinforceModel} from '../models/gadgets.js';
// State-based destruction. ALL changes go through apply(event) so a server can validate + broadcast the same events later (onEvent hook).
const TBL={reinf:{hard:1},floor:{vertical:1},barricade:{bullet:.5,melee:1,charge:1,hard:1},soft:{melee:.25,charge:1,hard:1}};
export const mult=(c,s)=>(TBL[c.reinf?'reinf':c.floor?'floor':c.kind]||{})[s]||0;
const PANEL_W=2.55;

export class Destruction{
  constructor(scene,world,sfx){
    this.scene=scene;this.w=world;this.sfx=sfx;this.onEvent=null;this.byId=new Map();
    for(const m of world.shootables){const c=m.userData.c;if(c)this.byId.set(c.id,c)}
    this.orig=[...this.byId.values()].map(c=>(c.hp0=c.hp,c));
    this.reinfPanels=[];
    this.breachRemains=[];
    this.pool=Array.from({length:60},()=>{const m=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.12),new THREE.MeshStandardMaterial());m.visible=false;m.userData.v=new THREE.Vector3();m.userData.life=0;scene.add(m);return m});this.pi=0;
  }
  do(e){this.apply(e);this.onEvent?.(e)}
  apply(e){
    if(e.t==='barricade')return this.addBarricade(this.w.openings.find(o=>o.id===e.id));
    const c=this.byId.get(e.id);if(!c||c.dead)return;
    if(e.t==='reinforce')return this.reinforce(c,e.slot??0);
    if(e.t==='dmg'){const m=mult(c,e.src);if(!m)return;c.max??=c.hp;c.hp-=e.amt*m;c.hp<=0?this.destroy(c,e.src):this.stage(c)}
  }
  rm(a,x){const i=a.indexOf(x);if(i>=0)a.splice(i,1)}

  // Carves a Siege Thermite-style jagged vaultable breach hole with molten edges & intact side frame
  carveVaultHole(x0,y0,z0,x1,y1,z1){
    const w=x1-x0,h=y1-y0,d=z1-z0;
    const alongX=w>=d;
    const span=alongX?w:d,thick=alongX?d:w;
    const sideW=Math.min(0.32,span*0.14);
    const sillH=0.82,headH=0.58;
    if(h<=sillH+headH+0.5)return;

    const steelMat=new THREE.MeshStandardMaterial({color:0x4a525d,metalness:.8,roughness:.38});
    const charMat=new THREE.MeshStandardMaterial({color:0x1b1e23,metalness:.7,roughness:.55});
    const slagMat=new THREE.MeshStandardMaterial({color:0xff6a14,emissive:0xff3300,emissiveIntensity:.95,metalness:.5,roughness:.4});
    const trimMat=new THREE.MeshStandardMaterial({color:0xd9a62b,metalness:.35,roughness:.5});

    const grp=new THREE.Group();
    const cx=(x0+x1)/2,cy=(y0+y1)/2,cz=(z0+z1)/2;
    grp.position.set(cx,cy,cz);

    const addBlock=(pw,ph,pd,px,py,pz,mat,rz=0)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(alongX?pw:pd,ph,alongX?pd:pw),mat);
      m.position.set(alongX?px:pz,py,alongX?pz:px);
      if(rz)m.rotation[alongX?'z':'x']=rz;
      m.castShadow=true;m.receiveShadow=true;
      grp.add(m);
      return m;
    };

    const addCol=(px0,py0,px1,py1,vault=false)=>{
      const col=alongX
        ?{x0:cx+px0,y0:cy+py0,z0,x1:cx+px1,y1:cy+py1,z1,kind:'solid',vault}
        :{x0,y0:cy+py0,z0:cz+px0,x1,y1:cy+py1,z1:cz+px1,kind:'solid',vault};
      this.w.colliders.push(col);
      const hit=new THREE.Mesh(new THREE.BoxGeometry(col.x1-col.x0+.04,col.y1-col.y0,col.z1-col.z0+.04),new THREE.MeshBasicMaterial({visible:false}));
      hit.position.set((col.x0+col.x1)/2,(col.y0+col.y1)/2,(col.z0+col.z1)/2);
      this.scene.add(hit);
      this.w.shootables.push(hit);
      this.breachRemains.push({grp,hit,col});
    };

    // 1. Left & Right intact reinforced side pillars with yellow trim borders
    for(const s of[-1,1]){
      const sx=s*(span/2-sideW/2);
      addBlock(sideW,h,thick+.03,sx,0,0,steelMat);
      addBlock(0.06,h,thick+.055,s*(span/2-0.03),0,0,trimMat);
      addBlock(0.045,h-sillH-headH,thick+.05,s*(span/2-sideW),0,0,slagMat);
      addCol(sx-sideW/2,-h/2,sx+sideW/2,h/2,false);
    }

    // 2. Stepped Jagged Bottom Sill (Vaultable!) + Top Header
    const innerSpan=span-sideW*2;
    const segs=7,sw=innerSpan/segs;
    const botOffsets=[0.14,0.06,-0.02,-0.05,-0.01,0.07,0.15];
    const topOffsets=[0.16,0.08,0.01,-0.04,0.02,0.09,0.15];

    for(let i=0;i<segs;i++){
      const bx=-innerSpan/2+sw*(i+0.5);
      const bh=Math.max(0.45,sillH+botOffsets[i]);
      const by=-h/2+bh/2;
      addBlock(sw+.01,bh,thick+.03,bx,by,0,steelMat);
      addBlock(sw+.015,0.045,thick+.055,bx,-h/2+bh-0.015,0,slagMat,(i%2===0?0.08:-0.08));
      addBlock(sw*.7,0.06,thick+.06,bx,-h/2+bh-0.045,0,charMat);

      const th=Math.max(0.35,headH+topOffsets[i]);
      const ty=h/2-th/2;
      addBlock(sw+.01,th,thick+.03,bx,ty,0,steelMat);
      addBlock(sw+.015,0.045,thick+.055,bx,h/2-th+0.015,0,slagMat,(i%2===0?-0.08:0.08));
      addBlock(sw*.7,0.06,thick+.06,bx,h/2-th+0.045,0,charMat);
    }

    // Padded vaultable collider across the bottom sill + solid header collider
    const vCol=alongX
      ?{x0:cx-innerSpan/2,y0:cy-h/2,z0:z0-.12,x1:cx+innerSpan/2,y1:cy-h/2+sillH,z1:z1+.12,kind:'solid',vault:true}
      :{x0:x0-.12,y0:cy-h/2,z0:cz-innerSpan/2,x1:x1+.12,y1:cy-h/2+sillH,z1:cz+innerSpan/2,kind:'solid',vault:true};
    this.w.colliders.push(vCol);
    this.breachRemains.push({grp,col:vCol});
    addCol(-innerSpan/2,h/2-headH,innerSpan/2,h/2,false);

    this.scene.add(grp);
  }

  punchSlotThroughSoftWall(parent,slot){
    if(!parent||parent.dead)return;
    const dx=parent.x1-parent.x0,dz=parent.z1-parent.z0;
    const alongX=dx>=dz;
    const start=alongX?parent.x0:parent.z0,end=alongX?parent.x1:parent.z1,span=end-start;
    const count=span<=PANEL_W*1.35?1:Math.max(1,Math.round(span/PANEL_W));
    if(count<=1){
      parent.dead=true;
      this.rm(this.w.colliders,parent);
      if(parent.mesh){this.scene.remove(parent.mesh);this.rm(this.w.shootables,parent.mesh)}
      return;
    }
    const pw=span/count;
    const mat=parent.mesh.material;
    parent.dead=true;
    this.rm(this.w.colliders,parent);
    this.scene.remove(parent.mesh);
    this.rm(this.w.shootables,parent.mesh);

    for(let s=0;s<count;s++){
      if(s===slot)continue;
      const s0=start+s*pw,s1=s0+pw;
      const x0=alongX?s0:parent.x0,x1=alongX?s1:parent.x1;
      const z0=alongX?parent.z0:s0,z1=alongX?parent.z1:s1;
      const w=x1-x0,h=parent.y1-parent.y0,d=z1-z0;
      const seg={
        id:`${parent.id}:s${s}`,x0,y0:parent.y0,z0,x1,y1:parent.y1,z1,
        kind:'soft',hp:parent.hp,hp0:parent.hp0,floor:false
      };
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      m.position.set((x0+x1)/2,(parent.y0+parent.y1)/2,(z0+z1)/2);
      m.castShadow=true;m.receiveShadow=true;m.userData.c=seg;
      seg.mesh=m;
      this.scene.add(m);
      this.w.shootables.push(m);
      this.w.colliders.push(seg);
      this.byId.set(seg.id,seg);
      this.breachRemains.push({grp:m,hit:m,col:seg,isSeg:true});
      const existingReinf=this.byId.get(`${parent.id}:r${s}`);
      if(existingReinf){existingReinf.parent=seg;seg.slots=new Set([s]);seg.reinf=true}
    }
  }

  reinforce(c,slot=0){
    if(c.reinf||c.kind!=='soft'||c.floor)return;
    c.slots??=new Set();
    if(c.slots.has(slot))return;
    c.slots.add(slot);

    const dx=c.x1-c.x0,dy=c.y1-c.y0,dz=c.z1-c.z0;
    const alongX=dx>=dz;
    const start=alongX?c.x0:c.z0,end=alongX?c.x1:c.z1,span=end-start;
    const count=span<=PANEL_W*1.35?1:Math.max(1,Math.round(span/PANEL_W));
    const pw=span/count;
    const pStart=start+slot*pw,pEnd=pStart+pw;

    const x0=alongX?pStart:c.x0,x1=alongX?pEnd:c.x1;
    const z0=alongX?c.z0:pStart,z1=alongX?c.z1:pEnd;
    const cx=(x0+x1)/2,cy=(c.y0+c.y1)/2,cz=(z0+z1)/2;
    const w=x1-x0,h=dy,d=z1-z0;

    const rc={
      id:`${c.id}:r${slot}`,parent:c,slot,
      x0:x0-.03,y0:c.y0,z0:z0-.03,x1:x1+.03,y1:c.y1,z1:z1+.03,
      kind:'soft',reinf:true,hp:300,max:300
    };

    const vis=reinforceModel(w,h,d);
    vis.position.set(cx,cy,cz);
    this.scene.add(vis);

    const hit=new THREE.Mesh(new THREE.BoxGeometry(w+.05,h+.04,d+.05),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(cx,cy,cz);
    hit.userData.c=rc;
    this.scene.add(hit);

    rc.vis=vis;rc.mesh=hit;
    this.w.shootables.push(hit);
    this.w.colliders.push(rc);
    this.byId.set(rc.id,rc);
    this.reinfPanels.push(rc);

    if(count===1)c.reinf=true;
    this.sfx.noise(.25,.4,3000,'bandpass');
  }
  addBarricade(op){
    if(!op||op.bar)return;const b=op.box,gap=op.type==='door'?.22:0,dx=b[3]-b[0],dy=(b[4]-b[1])-gap,dz=b[5]-b[2];
    const cx=(b[0]+b[3])/2,cy=(b[1]+gap+b[4])/2,cz=(b[2]+b[5])/2;
    const c={id:'b:'+op.id,x0:b[0],y0:b[1]+gap,z0:b[2],x1:b[3],y1:b[4],z1:b[5],kind:'barricade',hp:90,max:90,opening:op,planks:[],straps:[]};
    const mat=new THREE.MeshStandardMaterial({color:0xc9a36e,map:woodTex(),roughness:.88});
    const slats=6,sh=dy/slats;
    for(let i=0;i<slats;i++){
      const zOff=(i%2===0)?.008:-.008;
      const alongX=dx>dz;
      const p=new THREE.Mesh(new THREE.BoxGeometry(dx+.08,sh+.018,dz+.08),mat);
      p.position.set(cx+(alongX?0:zOff),b[1]+gap+sh*(i+.5),cz+(alongX?zOff:0));
      p.castShadow=true;p.receiveShadow=true;p.userData.c=c;
      this.scene.add(p);this.w.shootables.push(p);c.planks.push(p);
    }
    const strapMat=new THREE.MeshStandardMaterial({color:0xe0b422,roughness:.55});
    const alongX=dx>dz,span=alongX?dx:dz,diag=Math.hypot(span,dy)*.92,ang=Math.atan2(dy,span);
    for(const dir of[-1,1]){
      const s=new THREE.Mesh(new THREE.BoxGeometry(alongX?diag:.02,0.065,alongX?.02:diag),strapMat);
      s.position.set(cx,cy,cz);
      if(alongX){s.scale.z=(dz+.11)/.02;s.rotation.z=dir*ang}
      else{s.scale.x=(dx+.11)/.02;s.rotation.x=dir*ang}
      s.userData.c=c;this.scene.add(s);this.w.shootables.push(s);c.straps.push(s);
    }
    c.mesh=c.planks[0];this.w.colliders.push(c);this.byId.set(c.id,c);op.bar=c;this.sfx.noise(.1,.5,900);
  }
  stage(c){
    if(c.kind==='barricade'){
      const keep=Math.ceil((Math.max(0,c.hp)/c.max)*c.planks.length);
      c.planks.forEach((p,i)=>{if(i>=keep&&p.visible){p.visible=false;this.rm(this.w.shootables,p);this.debris(c,4);this.sfx.noise(.2,.5,1200)}});
      if(c.hp<c.max*.75)for(const s of c.straps||[])if(s.visible){s.visible=false;this.rm(this.w.shootables,s)}
    }
    else if(!c.reinf){if(!c.own){c.mesh.material=c.mesh.material.clone();c.base=c.mesh.material.color.clone();c.own=1}
      c.mesh.material.color.copy(c.base).multiplyScalar(.4+.6*Math.max(0,c.hp)/c.max);this.debris(c,2)}
  }
  destroy(c,src){
    c.dead=true;this.rm(this.w.colliders,c);
    for(const m of [c.mesh,c.panel,c.vis,...(c.planks||[]),...(c.straps||[])].filter(Boolean)){this.scene.remove(m);this.rm(this.w.shootables,m)}
    if(c.reinf&&c.parent){
      this.punchSlotThroughSoftWall(c.parent,c.slot);
      this.carveVaultHole(c.x0+.03,c.y0,c.z0+.03,c.x1-.03,c.y1,c.z1-.03);
    }
    if(c.parent?.slots)c.parent.slots.delete(c.slot);
    if(c.opening)c.opening.bar=null;this.byId.delete(c.id);this.debris(c,12);this.sfx.noise(.6,.8,c.kind==='barricade'?1500:500);
  }
  debris(c,n=8){
    const col=c.mesh?.material?.color||new THREE.Color(0x66707a);
    for(let i=0;i<n;i++){const m=this.pool[this.pi++%60];m.material.color.copy(col);m.visible=true;m.userData.life=2.5;
      m.position.set(c.x0+Math.random()*(c.x1-c.x0),c.y0+Math.random()*(c.y1-c.y0),c.z0+Math.random()*(c.z1-c.z0));
      m.userData.v.set((Math.random()-.5)*4,Math.random()*3,(Math.random()-.5)*4)}
  }
  reset(){
    for(const o of this.w.openings)if(o.bar){const b=o.bar;for(const m of [...b.planks,...(b.straps||[])]){this.scene.remove(m);this.rm(this.w.shootables,m)}this.rm(this.w.colliders,b);this.byId.delete(b.id);b.dead=true;o.bar=null}
    for(const rc of this.reinfPanels){this.scene.remove(rc.vis);this.scene.remove(rc.mesh);this.rm(this.w.shootables,rc.mesh);this.rm(this.w.colliders,rc);this.byId.delete(rc.id)}
    this.reinfPanels=[];
    for(const r of this.breachRemains){this.scene.remove(r.grp);if(r.hit&&r.hit!==r.grp)this.scene.remove(r.hit);this.rm(this.w.shootables,r.hit);this.rm(this.w.colliders,r.col);if(r.col?.id)this.byId.delete(r.col.id)}
    this.breachRemains=[];
    for(const c of this.orig){if(c.dead){c.dead=false;this.scene.add(c.mesh);this.w.shootables.push(c.mesh);this.w.colliders.push(c);this.byId.set(c.id,c)}
      if(c.panel){this.scene.remove(c.panel);this.rm(this.w.shootables,c.panel);c.panel=null}c.reinf=false;c.slots=null;c.hp=c.hp0;delete c.max;if(c.own)c.mesh.material.color.copy(c.base)}
  }
  update(dt){
    for(const m of this.pool){if(!m.visible)continue;const v=m.userData.v;v.y-=15*dt;m.position.addScaledVector(v,dt);
      if(m.position.y<.06){m.position.y=.06;v.set(0,0,0)}if((m.userData.life-=dt)<=0)m.visible=false}
  }
}
