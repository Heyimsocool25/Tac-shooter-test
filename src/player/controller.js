import * as THREE from 'three';
import {PLAYER as P} from '../shared/constants.js';
// Kinematic AABB controller: movement, crouch, lean (with wall clipping guard), jump, vault, rappel.
export class PlayerController{
  constructor(camera,colliders,spawn){
    this.cam=camera;this.cols=colliders;this.pos=new THREE.Vector3(spawn.x,spawn.y,spawn.z);this.vel=new THREE.Vector3();
    this.yaw=spawn.yaw;this.pitch=0;this.h=P.height;this.eye=P.eye;this.lean=0;this.onGround=false;this.crouch=false;
    this.sprint=false;this.ads=false;this.vault=null;this.rap=null;this.canRappel=false;this.slowT=0;this.flip=0;this.flipWant=false;this.rope=null;this.side='ATK';this.bob=0;this.stepDist=0;this.onStep=null;
  }
  hits(x,y,z,h){const r=P.radius;for(const c of this.cols)if(x+r>c.x0&&x-r<c.x1&&z+r>c.z0&&z-r<c.z1&&y+h>c.y0&&y<c.y1)return c;return null}
  pointBlocked(x,y,z,r){return this.cols.some(c=>x>c.x0-r&&x<c.x1+r&&z>c.z0-r&&z<c.z1+r&&y>c.y0&&y<c.y1)}
  update(dt,inp){
    this.yaw-=inp.dx*.0022*(this.sens||1)*(this.flip>.5?-1:1);this.pitch=Math.max(-1.5,Math.min(1.5,this.pitch-inp.dy*.0022*(this.sens||1)));
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    const want=inp.down('ControlLeft');
    if(want!==this.crouch&&(want||!this.hits(this.pos.x,this.pos.y,this.pos.z,P.height)))this.crouch=want;
    this.h=this.crouch?P.crouchHeight:P.height;
    const fwd=(inp.down('KeyW')?1:0)-(inp.down('KeyS')?1:0),str=(inp.down('KeyD')?1:0)-(inp.down('KeyA')?1:0),mv=fwd||str;
    this.sprint=inp.down('ShiftLeft')&&fwd>0&&!this.crouch&&!this.ads;
    const sp=(this.crouch?P.crouch:this.sprint?P.sprint:P.walk*(this.ads?.7:1))*(this.slowT>0?.4:1);this.slowT-=dt;
    let wx=-s*fwd+c*str,wz=-c*fwd-s*str;const l=Math.hypot(wx,wz)||1;wx=mv?wx/l*sp:0;wz=mv?wz/l*sp:0;
    const a=(this.onGround?P.accel:6)*dt,dx=wx-this.vel.x,dz=wz-this.vel.z,dl=Math.hypot(dx,dz);
    if(dl>a){this.vel.x+=dx/dl*a;this.vel.z+=dz/dl*a}else{this.vel.x=wx;this.vel.z=wz}
    if(this.rap)this.stepRappel(dt,inp);
    else if(this.vault)this.stepVault(dt);
    else{
      if(inp.hit('Space')&&this.onGround&&!this.tryVault()&&!this.tryRappel()&&!this.crouch)this.vel.y=P.jump;
      this.vel.y-=P.gravity*dt;
      this.moveAxis('x',this.vel.x*dt);this.moveAxis('z',this.vel.z*dt);this.moveY(this.vel.y*dt);
    }
    let tl;if(this.leanToggle){if(inp.hit('KeyQ'))this.lt=this.lt===-1?0:-1;if(inp.hit('KeyE'))this.lt=this.lt===1?0:1;if(this.sprint)this.lt=0;tl=this.lt||0}else{this.lt=0;tl=(inp.down('KeyE')?1:0)-(inp.down('KeyQ')?1:0)}
    if(this.flip>.5)tl=-tl;
    let tgt=0;
    if(tl)for(let k=1;k>0;k-=.1){const o=tl*k*.45;if(!this.pointBlocked(this.pos.x+c*o,this.pos.y+this.eye,this.pos.z-s*o,.15)){tgt=tl*k;break}}
    this.lean+=(tgt-this.lean)*Math.min(1,dt*10);
    const spd=Math.hypot(this.vel.x,this.vel.z);
    if(this.onGround&&!this.vault&&spd>.5){this.bob+=dt*spd*1.9;this.stepDist+=spd*dt;
      if(this.stepDist>(this.sprint?2.2:1.6)){this.stepDist=0;this.onStep?.(this.crouch?.04:this.sprint?.2:.12)}}
  }
  moveAxis(ax,d){
    const p=this.pos,n={x:p.x,y:p.y,z:p.z};n[ax]+=d;const c=this.hits(n.x,n.y,n.z,this.h);
    if(!c){p[ax]=n[ax];return}
    if(this.onGround&&c.y1>p.y&&c.y1-p.y<=P.step&&!this.hits(n.x,c.y1,n.z,this.h)){p.x=n.x;p.z=n.z;p.y=c.y1;return}
    this.vel[ax]=0;
  }
  moveY(d){
    const p=this.pos;this.onGround=false;p.y+=d;let c;
    for(let i=0;i<4&&(c=this.hits(p.x,p.y,p.z,this.h));i++){
      if(this.vel.y<=0){p.y=c.y1;this.onGround=true}else p.y=c.y0-this.h-.001;this.vel.y=0}
  }
  tryVault(){
    const fx=-Math.sin(this.yaw),fz=-Math.cos(this.yaw),py=this.pos.y;
    const probe=d=>{
      const x=this.pos.x+fx*d,z=this.pos.z+fz*d;
      return this.cols.find(b=>b.vault&&x>b.x0-.15&&x<b.x1+.15&&z>b.z0-.15&&z<b.z1+.15&&b.y1-py<=1.35&&py+.65<b.y1);
    };
    let d=.25,b=null;
    for(;d<=1.25;d+=.05)if((b=probe(d)))break;
    if(!b)return false;
    let e=d;
    while(e<4&&probe(e))e+=.05;
    for(const pad of[.55,.75,.95]){
      const dist=e+pad,ex=this.pos.x+fx*dist,ez=this.pos.z+fz*dist;
      if(this.hits(ex,py+.05,ez,P.crouchHeight))continue;
      let blockedByBar=false;
      for(let k=.2;k<dist;k+=.12){
        const x=this.pos.x+fx*k,z=this.pos.z+fz*k;
        if(this.cols.some(q=>q.kind==='barricade'&&x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1&&b.y1+.3>q.y0&&b.y1+.3<q.y1)){blockedByBar=true;break}
      }
      if(blockedByBar)return false;
      this.vault={t:0,dur:.55,from:this.pos.clone(),to:new THREE.Vector3(ex,py,ez),top:b.y1};
      this.vel.set(0,0,0);
      return true;
    }
    return false;
  }
  stepVault(dt){
    const v=this.vault;v.t+=dt/v.dur;const k=Math.min(v.t,1),u=1-Math.abs(2*k-1);
    this.pos.lerpVectors(v.from,v.to,k);this.pos.y=v.from.y+Math.min(1,u*2.5)*(v.top-v.from.y+.1);
    this.h=P.crouchHeight;this.onGround=false;
    if(k>=1){this.pos.copy(v.to);this.vault=null;this.vel.set(0,0,0)}
  }
  tryRappel(){
    if(!this.canRappel)return false;const fx=-Math.sin(this.yaw),fz=-Math.cos(this.yaw);
    for(let d=.35;d<=1.1;d+=.15){const x=this.pos.x+fx*d,z=this.pos.z+fz*d,y=this.pos.y+1;
      const c=this.cols.find(q=>q.kind==='soft'&&!q.floor&&x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1&&y>q.y0&&y<q.y1);if(!c)continue;
      const cx=(c.x0+c.x1)/2,cz=(c.z0+c.z1)/2;if(cx<-20.5||cx>34.5||cz<-22.5||cz>12.5)return false;
      const nx=(c.x1-c.x0)<(c.z1-c.z0),n=nx?{x:Math.sign(this.pos.x-cx),z:0}:{x:0,z:Math.sign(this.pos.z-cz)};
      const plane=nx?(n.x>0?c.x1:c.x0):(n.z>0?c.z1:c.z0);
      if(this.pointBlocked(plane+(nx?n.x:0)*1.2,this.pos.y+.5,plane+(nx?0:n.z)*1.2,.2))continue;
      this.pos[nx?'x':'z']=plane+(nx?n.x:n.z)*.5;this.vel.set(0,0,0);this.onGround=false;
      this.rap={n,top:9,a:new THREE.Vector3(this.pos.x-n.x*.35,9.05,this.pos.z-n.z*.35)};
      if(!this.rope){this.rope=new THREE.Mesh(new THREE.BoxGeometry(.03,1,.03),new THREE.MeshStandardMaterial({color:0xd8c8a0}));this.cam.parent?.add(this.rope)}
      this.rope.visible=true;return true}
    return false;
  }
  detach(){this.rap=null;this.flipWant=false;if(this.rope)this.rope.visible=false}
  tryRappelVault(){
    const n=this.rap.n,ix=-n.x,iz=-n.z,py=this.pos.y;
    let b=null;
    for(let d=.3;d<=1.2;d+=.1){
      const x=this.pos.x+ix*d,z=this.pos.z+iz*d;
      b=this.cols.find(q=>q.vault&&x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1&&Math.abs(q.y1-(py+1.0))<=1.35);
      if(b)break;
    }
    if(!b)return false;
    const floorY=Math.round((b.y1-.95)*10)/10;
    const ex=this.pos.x+ix*1.45,ez=this.pos.z+iz*1.45;
    if(this.hits(ex,floorY,ez,P.crouchHeight))return false;
    for(let k=.2;k<=1.2;k+=.15){
      const x=this.pos.x+ix*k,z=this.pos.z+iz*k;
      if(this.cols.some(q=>q.kind==='barricade'&&x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1&&b.y1+.3>q.y0&&b.y1+.3<q.y1))return false;
    }
    this.vault={t:0,dur:.55,from:this.pos.clone(),to:new THREE.Vector3(ex,floorY,ez),top:b.y1};
    this.vel.set(0,0,0);
    return true;
  }
  stepRappel(dt,inp){
    const r=this.rap,n=r.n,up=(inp.down('KeyW')?1:0)-(inp.down('KeyS')?1:0),sd=(inp.down('KeyD')?1:0)-(inp.down('KeyA')?1:0);
    this.flipWant=inp.down('ControlLeft');
    this.crouch=false;this.sprint=false;this.h=P.height;this.vel.set(0,0,0);this.onGround=false;
    const nx=this.pos.x+n.z*sd*2.5*dt,nz=this.pos.z-n.x*sd*2.5*dt;
    if(sd&&!this.hits(nx,this.pos.y,nz,this.h)){this.pos.x=nx;this.pos.z=nz}
    const ny=Math.max(3.0,Math.min(r.top-1.3,this.pos.y+up*2.5*dt));if(!this.hits(this.pos.x,ny,this.pos.z,this.h))this.pos.y=ny;
    if(up<0&&this.pos.y<=3.02)return this.detach();
    if(inp.hit('Space')){const ok=this.tryRappelVault()||this.tryVault();this.detach();if(ok)return}
    const h=new THREE.Vector3(this.pos.x,this.pos.y+1.5,this.pos.z),dv=h.clone().sub(r.a),len=dv.length();
    this.rope.position.copy(r.a).addScaledVector(dv,.5);this.rope.scale.set(1,len,1);this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dv.normalize());
  }
  applyCamera(dt){
    this.flip+=((this.rap&&this.flipWant?1:0)-this.flip)*Math.min(1,dt*6);
    this.eye+=((this.vault||this.crouch?P.crouchEye:P.eye)-this.eye)*Math.min(1,dt*12);
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw),o=this.lean*.45,sp=Math.hypot(this.vel.x,this.vel.z);
    const bob=this.onGround&&sp>.5?Math.sin(this.bob*2)*.022*(this.sprint?1.5:1)*(this.ads?.3:1):0;
    this.cam.position.set(this.pos.x+c*o,this.pos.y+this.eye+bob,this.pos.z-s*o);
    this.cam.rotation.set(this.pitch,this.yaw,-this.lean*.2+this.flip*Math.PI,'YXZ');
  }
}
