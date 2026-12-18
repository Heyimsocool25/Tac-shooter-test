// Authoritative game server: static files + WebSocket rooms/lobby/match. Run:  node server/server.js   (no npm install needed)
import http from 'http';import fs from 'fs';import path from 'path';import crypto from 'crypto';import {fileURLToPath} from 'url';
import {upgrade} from './ws.js';import {T} from '../src/shared/weapon_table.js';import {OPERATORS} from '../src/operators/operators.js';import {spawnBot,botTick} from './bots.js';import {SITES} from '../src/shared/constants.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const PREP=+process.env.PREP||15,ACT=+process.env.ACTION||120,BETWEEN=+process.env.BETWEEN||12,PICK=+process.env.PICK||15,WIN=3,DROP=30000,PLANT=+process.env.PLANT||6,BOMB=+process.env.BOMB||25;
const W=Object.fromEntries(T.map(r=>[r[0],{dmg:r[3],rpm:r[4],pel:r[10]}]));
const BRE={RAVEN:'charge',BLAZE:'hard',TORQUE:'vertical'},KIND={STATIC:'sensor',FROSTBITE:'trap',BULWARK:'shield',ECHO:'camera'};
const LIM={GHOST:3,STATIC:3,BULWARK:2,ECHO:2,FROSTBITE:3};
const rooms=new Map(),byToken=new Map();let nid=0;
const code=()=>{let c;do c=Math.random().toString(36).slice(2,6).toUpperCase();while(rooms.has(c));return c};
const list=r=>[...r.players.values()];
const view=r=>({code:r.code,priv:r.priv,pw:!!r.pw,host:r.host,map:'compound',status:r.status,diff:r.diff,bots:r.bots,round:r.n,score:r.score,players:list(r).map(p=>({id:p.id,name:p.name,team:p.team,op:p.op,ready:p.ready,alive:p.alive,conn:p.conn,bot:!!p.bot}))});
const bc=(r,m,ex)=>{for(const p of r.players.values())if(p.id!==ex&&p.conn&&p.ws)p.ws.send(m)};
const sync=r=>bc(r,{t:'room',room:view(r)});
const cnt=(r,t)=>list(r).filter(p=>p.team===t).length;
const freeOp=(r,t,ex)=>Object.keys(OPERATORS).find(o=>OPERATORS[o].side===t&&!list(r).some(p=>p!==ex&&p.team===t&&p.op===o));
const err=(c,msg)=>c.ws.send({t:'err',msg});
const phaseMsg=r=>({t:'phase',phase:r.phase,secs:Math.max(0,Math.ceil((r.end-Date.now())/1000)),n:r.n,score:r.score});

function join(c,r,pw){
  if(r.pw&&r.pw!==pw)return err(c,'Wrong password');if(r.status!=='waiting')return err(c,'Match in progress');if(r.players.size>=10)return err(c,'Room full');
  leave(c);c.room=r;c.team=cnt(r,'ATK')<=cnt(r,'DEF')?'ATK':'DEF';if(cnt(r,c.team)>=5)c.team=c.team==='ATK'?'DEF':'ATK';
  c.op=freeOp(r,c.team,c);c.ready=false;r.players.set(c.id,c);sync(r);
}
function leave(c){
  const r=c.room;if(!r)return;r.players.delete(c.id);c.room=null;byToken.delete(c.token);
  if(!list(r).some(p=>!p.bot)){rooms.delete(r.code);return}
  if(r.host===c.id)r.host=list(r).find(p=>p.conn&&!p.bot)?.id;
  sync(r);checkElim(r);
}
function newRound(r){r.phase='prep';r.end=Date.now()+PREP*1000;r.log=[];r.bomb=null;r.prog=0;bc(r,{t:'reset'});for(const p of r.players.values()){p.hp=100;p.alive=p.conn;p.used=0;p.hold=false;if(p.bot)spawnBot(p)}bc(r,phaseMsg(r))}
function endRound(r,w,why){
  if(r.phase==='between')return;r.phase='between';r.score[w]++;r.end=Date.now()+BETWEEN*1000;bc(r,{t:'round',winner:w,why,score:r.score});bc(r,phaseMsg(r));
  if(r.score[w]>=WIN){bc(r,{t:'over',winner:w,score:r.score});r.status='waiting';r.phase='';for(const p of list(r))if(p.bot)r.players.delete(p.id);for(const p of r.players.values())p.ready=false;sync(r)}
}
function checkElim(r){
  if(r.phase!=='action')return;
  for(const t of['ATK','DEF']){if(t==='ATK'&&r.bomb)continue;const m=list(r).filter(p=>p.team===t);if(m.length&&!m.some(p=>p.alive))return endRound(r,t==='ATK'?'DEF':'ATK','elimination')}
}
// ---- Bomb objective (server-authoritative): attackers hold F at a site to plant, defenders hold F to defuse ----
function objTick(r,dt){
  if(r.phase!=='action')return;const near=(p,s)=>p.alive&&p.hold&&p.st&&Math.hypot(p.st.x-s.x,p.st.z-s.z)<2&&Math.abs(p.st.y-s.y)<1.5,ps=list(r),prev=r.prog;
  if(!r.bomb){const i=SITES.findIndex(s=>ps.some(p=>p.team==='ATK'&&near(p,s)));
    if(i<0)r.prog=0;else{r.prog=(r.psite===i?r.prog:0)+dt/PLANT;r.psite=i;if(r.prog>=1){r.bomb={site:i,end:Date.now()+BOMB*1000};r.prog=0;return bc(r,{t:'obj',planted:true,site:i,left:BOMB,prog:0})}}}
  else{const s=SITES[r.bomb.site];if(ps.some(p=>p.team==='DEF'&&near(p,s))){r.prog+=dt/5;if(r.prog>=1)return endRound(r,'DEF','defused')}else r.prog=0;
    if(Date.now()>r.bomb.end)return endRound(r,'ATK','bomb')}
  if(r.prog!==prev)bc(r,{t:'obj',planted:!!r.bomb,site:r.bomb?r.bomb.site:r.psite,left:r.bomb?Math.ceil((r.bomb.end-Date.now())/1000):0,prog:r.prog});
}
function dmgP(r,by,v,d){if(!v.alive)return;v.hp-=d;bc(r,{t:'hp',id:v.id,hp:Math.max(0,v.hp),by:by.id});if(v.hp<=0){v.alive=false;v.hold=false;bc(r,{t:'dead',id:v.id,by:by.id});checkElim(r)}}
const api={list,dmg:dmgP};let bn=0;
function fillBots(r){if(!r.bots||!list(r).some(p=>!p.bot))return;for(const t of['ATK','DEF']){let i=0;while(cnt(r,t)<5){const b={id:900000+(++bn),bot:true,ws:null,conn:true,name:'BOT',team:t,room:r,hp:100,alive:true,ready:true,used:0,idx:i++,evN:0};b.op=freeOp(r,t,b);b.name='BOT '+b.op;r.players.set(b.id,b);spawnBot(b)}}}
setInterval(()=>{
  const now=Date.now();
  for(const r of rooms.values()){
    for(const p of list(r))if(!p.conn&&now-p.dropAt>DROP)leave(p);
    if(r.status==='in-match'&&r.phase==='action'){for(const p of list(r))if(p.bot)botTick(r,.1,p,api);objTick(r,.1)}
    if(r.status!=='in-match'||!rooms.has(r.code)||now<r.end)continue;
    if(r.phase==='prep'){r.phase='action';r.end=now+ACT*1000;bc(r,phaseMsg(r))}
    else if(r.phase==='action')endRound(r,'DEF','time');
    else if(r.phase==='between'&&r.status==='in-match'){r.n++;newRound(r)}
  }
},100);
setInterval(()=>{ // 15 Hz snapshots
  for(const r of rooms.values())if(r.status==='in-match')bc(r,{t:'snap',p:list(r).filter(p=>p.st).map(p=>({id:p.id,team:p.team,op:p.op,alive:p.alive,...p.st}))});
},66);
setInterval(()=>{for(const r of rooms.values())for(const p of r.players.values())p.evN=0},1000);

function handle(c,m){
  const r=c.room,n=Number.isFinite;
  switch(m.t){
    case'list':return c.ws.send({t:'rooms',rooms:[...rooms.values()].filter(x=>!x.priv).map(x=>({code:x.code,count:x.players.size,status:x.status,lock:!!x.pw,host:x.players.get(x.host)?.name}))});
    case'create':{const x={code:code(),priv:!!m.priv,pw:String(m.pw||'').slice(0,20),host:c.id,status:'waiting',players:new Map(),log:[],bots:true,diff:'normal',n:0,score:{ATK:0,DEF:0}};rooms.set(x.code,x);return join(c,x,x.pw)}
    case'join':{const x=rooms.get(String(m.code||'').toUpperCase());return x?join(c,x,String(m.pw||'')):err(c,'Room not found')}
    case'quick':{const x=[...rooms.values()].filter(x=>!x.priv&&!x.pw&&x.status==='waiting'&&x.players.size<10).sort((a,b)=>b.players.size-a.players.size)[0];
      if(x)return join(c,x,'');const y={code:code(),priv:false,pw:'',host:c.id,status:'waiting',players:new Map(),log:[],bots:true,diff:'normal',n:0,score:{ATK:0,DEF:0}};rooms.set(y.code,y);return join(c,y,'')}
    case'leave':return leave(c);
  }
  if(!r)return;
  switch(m.t){
    case'hold':c.hold=!!m.v;break;
    case'cfg':if(r.host===c.id&&r.status==='waiting'){if(['easy','normal','hard'].includes(m.diff))r.diff=m.diff;r.bots=!!m.bots;sync(r)}break;
    case'team':if(r.status==='waiting'&&(m.team==='ATK'||m.team==='DEF')&&m.team!==c.team){if(cnt(r,m.team)>=5)return err(c,'Team full');c.team=m.team;c.op=freeOp(r,m.team,c);c.ready=false;sync(r)}break;
    case'op':{const o=OPERATORS[m.op];if(!(r.status==='waiting'||r.status==='starting'||r.phase==='between')||!o||o.side!==c.team)break;if(list(r).some(p=>p!==c&&p.team===c.team&&p.op===m.op))return err(c,'Operator already taken');c.op=m.op;sync(r);break}
    case'ready':c.ready=!!m.v;sync(r);break;
    case'kick':{const v=r.players.get(+m.id);if(r.host!==c.id||!v||v===c)break;v.ws.send({t:'kicked'});leave(v);break}
    case'start':{if(r.host!==c.id||r.status!=='waiting')break;if(list(r).some(p=>p.id!==r.host&&!p.ready))return err(c,'Not everyone is ready');
      r.status='starting';sync(r);let k=process.env.FAST?0:PICK;const iv=setInterval(()=>{if(!rooms.has(r.code))return clearInterval(iv);if(k>0)return bc(r,{t:'cd',n:k--});clearInterval(iv);r.status='in-match';r.n=1;r.score={ATK:0,DEF:0};r.log=[];fillBots(r);sync(r);newRound(r)},process.env.FAST?100:1000);break}
    case'st':{if(r.status!=='in-match'||!c.alive)break;const s=m;if(![s.x,s.y,s.z,s.yaw,s.pitch].every(n))break;
      c.st={x:s.x,y:s.y,z:s.z,yaw:s.yaw,pitch:s.pitch,cr:!!s.cr,sp:!!s.sp,ln:+s.ln||0,rp:!!s.rp,vt:!!s.vt,w:s.w|0};break}
    case'hit':{ // server-validated damage
      if(r.phase!=='action'||!c.alive)break;const v=r.players.get(m.target),w=W[m.w],o=OPERATORS[c.op];
      if(!v||!v.alive||v.team===c.team||!w||(m.w!==o.primary&&m.w!==o.secondary))break;
      const now=Date.now();if(now-(c.lastShot||0)>60000/w.rpm*.6){c.lastShot=now;c.acc=0}if(++c.acc>w.pel)break;
      if(!c.st||!v.st||Math.hypot(c.st.x-v.st.x,c.st.y-v.st.y,c.st.z-v.st.z)>120)break;
      dmgP(r,c,v,w.dmg*Math.pow(.5,Math.max(0,Math.min(2,m.pen|0))));break} // pen = walls the bullet passed through (client-reported; server has no wall data)
    case'ev':{ // validated environment/gadget events, logged for late joiners & reconnects
      if(r.status!=='in-match'||r.phase==='between'||!c.alive||++c.evN>60)break;const e=m.e;if(!e||typeof e.t!=='string')break;
      if(m.k==='d'){
        if(e.t==='dmg'){const a=+e.amt;if(typeof e.id!=='string'||!(a>0&&a<=999))break;if(e.src==='bullet'){if(a>50)break}else if(BRE[c.op]!==e.src)break}
        else if(e.t==='barricade'||e.t==='reinforce'){if(c.team!=='DEF'||typeof e.id!=='string')break}else break;
      }else if(m.k==='p'){
        if(e.t==='place'){if(KIND[c.op]!==e.kind||Math.floor(e.id/1000)!==c.id||++c.used>LIM[c.op]||e.side!==c.team)break}
        else if(e.t==='jam'){if(c.op!=='GHOST'||++c.used>LIM.GHOST)break}
        else if(e.t==='dmg'){if(!(+e.amt>0&&+e.amt<=50))break}else break;
      }else break;
      r.log.push({k:m.k,e});if(r.log.length>3000)r.log.shift();bc(r,{t:'ev',k:m.k,e},c.id);break}
  }
}
function connect(ws){
  let c={id:++nid,ws,name:'Player',token:crypto.randomBytes(8).toString('hex'),conn:true,room:null,hp:100,alive:false,n:0,t0:0};
  ws.send({t:'welcome',id:c.id,token:c.token});
  return{
    msg(m){if(!m||typeof m.t!=='string')return;const now=Date.now();if(now-c.t0>1000){c.t0=now;c.n=0}if(++c.n>200)return;
      if(m.t==='hello'){c.name=String(m.name||'Player').replace(/[<>&"]/g,'').slice(0,16)||'Player';
        const o=byToken.get(m.token);if(o&&!o.conn&&o.room){ // reconnect
          o.ws=ws;o.conn=true;o.dropAt=0;c=o;ws.send({t:'welcome',id:o.id,token:o.token});const r=o.room;ws.send({t:'room',room:view(r)});
          if(r.status==='in-match'){ws.send(phaseMsg(r));for(const x of r.log)ws.send({t:'ev',...x})}}
        return}
      handle(c,m)},
    close(){if(c.room){c.conn=false;c.alive=false;c.dropAt=Date.now();c.st=null;byToken.set(c.token,c);sync(c.room);checkElim(c.room)}}};
}
const MIME={'.html':'text/html','.js':'text/javascript'};
const srv=http.createServer((q,res)=>{
  if(q.url==='/healthz')return res.writeHead(200).end('ok');
  let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p=fs.existsSync(path.join(root,'tac-shooter-play.html'))?'/tac-shooter-play.html':'/index.html';
  const f=path.join(root,p);if(!f.startsWith(root)||!/^\/(tac-shooter-play\.html|index\.html|src\/.*\.js)$/.test(p))return res.writeHead(404).end('Not found');
  fs.readFile(f,(e,d)=>e?res.writeHead(404).end('Not found'):res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'text/plain'}).end(d));
});
srv.on('upgrade',(req,socket)=>{let h;const conn=upgrade(req,socket,m=>h?.msg(m),()=>h?.close());h=connect(conn)});
const PORT=process.env.PORT||3000;srv.listen(PORT,()=>console.log(`Server ready: http://localhost:${PORT}  (friends: http://<your-ip>:${PORT})`));
