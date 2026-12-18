import * as THREE from 'three';
import {buildOperator} from '../models/characters.js';

function makeTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.roundRect?.(28, 12, 200, 40, 10);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = color;
  g.font = 'bold 24px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.1, 0.28, 1);
  sp.position.y = 1.15;
  return sp;
}

// Client networking: WebSocket to the authoritative server, remote player rendering, state sending.
export class Net{
  constructor(scene,world){Object.assign(this,{scene,w:world,on:{},ws:null,id:0,me:null,room:null,remotes:new Map(),inMatch:false,hp:100,phase:'',secs:0,score:{ATK:0,DEF:0},n:0,name:'Player',tphase:0,tsend:0})}
  get open(){return this.ws?.readyState===1}
  connect(url){return new Promise((res,rej)=>{let ws,opened=false;try{ws=new WebSocket(url)}catch{return rej(new Error('That server address is not valid'))}this.ws=ws;
    const to=setTimeout(()=>{if(!opened){try{ws.close()}catch{}rej(new Error('No answer from the game server at '+url))}},12000);
    ws.onopen=()=>{opened=true;clearTimeout(to);this.send({t:'hello',name:this.name,token:sessionStorage.getItem('tok')});res()};
    ws.onerror=()=>{if(!opened){clearTimeout(to);rej(new Error('Cannot reach the game server at '+url))}};
    ws.onmessage=e=>this.msg(JSON.parse(e.data));
    ws.onclose=()=>{clearTimeout(to);if(opened)this.on.close?.()}})}
  send(o){if(this.open)this.ws.send(JSON.stringify(o))}
  hit(target,w,pen){this.send({t:'hit',target,w,pen:pen||0})}
  ev(k,e){if(this.inMatch)this.send({t:'ev',k,e})}
  msg(m){const h=this.on;
    switch(m.t){
      case'welcome':this.id=m.id;sessionStorage.setItem('tok',m.token);h.welcome?.(m);break;
      case'rooms':h.rooms?.(m.rooms);break;
      case'room':this.room=m.room;this.me=m.room.players.find(p=>p.id===this.id);h.room?.(m.room);break;
      case'err':h.err?.(m.msg);break;
      case'kicked':this.room=null;this.me=null;h.kicked?.();break;
      case'phase':if(!this.inMatch){this.inMatch=true;h.start?.(m)}Object.assign(this,{phase:m.phase,secs:m.secs,score:m.score,n:m.n,tphase:performance.now()});if(m.phase==='prep'){this.hp=100;h.round?.(m)}if(m.phase==='between')h.between?.(m);break;
      case'hp':if(m.id===this.id)this.hp=m.hp;break;
      case'dead':h.dead?.(m);break;
      case'round':this.score=m.score;h.roundEnd?.(m);break;
      case'over':this.inMatch=false;this.clear();h.over?.(m);break;
      case'ev':h.ev?.(m);break;
      case'cd':h.cd?.(m.n);break;
      case'obj':this.obj={...m,t:performance.now()};break;
      case'reset':this.obj=null;h.reset?.();break;
      case'snap':this.snap(m.p);break}}
  rm(r){this.scene.remove(r.m);const i=this.w.shootables.indexOf(r.m);if(i>=0)this.w.shootables.splice(i,1)}
  clear(){for(const r of this.remotes.values())this.rm(r);this.remotes.clear()}
  snap(ps){
    const seen=new Set();
    for(const p of ps){if(p.id===this.id)continue;seen.add(p.id);let r=this.remotes.get(p.id);
      if(!r){const m=new THREE.Mesh(new THREE.CapsuleGeometry(.3,1.2,4,8),new THREE.MeshBasicMaterial({visible:false}));m.castShadow=true;m.userData.remote=p.id;m.position.set(p.x,p.y+.9,p.z);this.scene.add(m);r={m};this.remotes.set(p.id,r)}
      const opName=(p.op||(p.team==='DEF'?'BASTION':'RAVEN')).toUpperCase();
      if(r.op!==opName){if(r.body)r.m.remove(r.body);r.body=buildOperator(opName);r.body.position.y=-.9;r.m.add(r.body);r.op=opName}
      const isAlly=this.me&&p.team===this.me.team;
      if(r.ally!==isAlly||!r.tag){
        if(r.tag)r.m.remove(r.tag);
        r.tag=makeTag(isAlly?`ALLY · ${opName}`:`ENEMY · ${opName}`,isAlly?'#4ade80':'#f87171');
        r.m.add(r.tag);
        r.ally=isAlly;
      }
      Object.assign(r,{tx:p.x,ty:p.y,tz:p.z,yaw:p.yaw,cr:p.cr,ln:p.ln,rp:p.rp,vt:p.vt,bs:p.bs||0,team:p.team,pitch:p.pitch});const i=this.w.shootables.indexOf(r.m);
      if(p.alive&&i<0)this.w.shootables.push(r.m);if(!p.alive&&i>=0)this.w.shootables.splice(i,1);r.m.visible=p.alive}
    for(const [id,r] of this.remotes)if(!seen.has(id)){this.rm(r);this.remotes.delete(id)}
  }
  update(dt,pl,wp){
    const k=Math.min(1,dt*12);
    for(const r of this.remotes.values()){const m=r.m,ty=r.ty+(r.cr?.55:.9),dx=r.tx-m.position.x,dz=r.tz-m.position.z,spd=dt>0?Math.hypot(dx,dz)/dt:0;m.position.x+=dx*k;m.position.y+=(ty-m.position.y)*k;m.position.z+=dz*k;m.rotation.y=r.yaw;m.rotation.z=-r.ln*.2;m.rotation.x=r.rp?-.5:r.vt?.4:0;m.scale.y=r.cr?.75:1;r.body?.userData.animate?.(dt,spd,r.bs||0)}
    if(this.inMatch&&(this.tsend+=dt)>.066){this.tsend=0;this.send({t:'st',x:pl.pos.x,y:pl.pos.y,z:pl.pos.z,yaw:pl.yaw,pitch:pl.pitch,cr:pl.crouch,sp:pl.sprint,ln:pl.lean,rp:!!pl.rap,vt:!!pl.vault,bs:pl.busy||0,w:wp.cur})}
  }
  specTarget(){const t=this.me?.team;let b=null;for(const r of this.remotes.values())if(r.m.visible){if(r.team===t)return r;b??=r}return b}
  hud(){const o=this.obj?.planted?` · BOMB ${'AB'[this.obj.site]} ${Math.max(0,this.obj.left-Math.floor((performance.now()-this.obj.t)/1000))}s`:this.obj?.prog>0?` · OBJECTIVE ${Math.round(this.obj.prog*100)}%`:'';const s=Math.max(0,this.secs-Math.floor((performance.now()-this.tphase)/1000)),t=this.me?.team;
    return`${t||''} · ${this.phase.toUpperCase()} ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')} · ATK ${this.score.ATK} – ${this.score.DEF} DEF${o} · HP ${this.hp}${this.hp<=0?' · ELIMINATED':''}`}
}
