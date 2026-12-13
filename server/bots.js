// Server-side AI bots: real server entities that walk a waypoint graph through the doorways/stairs, hold or plant/defuse objectives, and shoot.
import {OPERATORS} from '../src/operators/operators.js';import {T} from '../src/shared/weapon_table.js';
const N={AS0:[-6,0,-14],AS1:[-3,0,-14],AS2:[0,0,-14],AS3:[3,0,-14],AS4:[6,0,-14],Y:[-4.5,0,-10],FO:[-4.5,0,-8.5],FI:[-4.5,0,-6],K:[-3,0,-4.5],SA:[-7.5,0,-4.5],D1:[0,0,-3.5],E1:[4,0,-3.5],E2:[4.5,0,0],E3:[1.5,0,2],D2:[0,0,3.5],W1:[-3,0,3.5],KD:[-4.5,0,-1.5],D3:[-4.5,0,0],DS0:[-6,0,4],DS1:[-3,0,5],DS2:[-8,0,-3],DS3:[3,0,-3],DS4:[3,0,5.5],R1:[10.5,0,-10],R2:[10.5,0,9],BO:[7.5,0,9],BI:[7.5,0,7.4],S0:[7.5,0,6.8],S1:[7.5,3,2],U1:[7.5,3,.5],UD:[0,3,0],UW:[-2,3,.6],UW2:[-4.5,3,.8],UW3:[-4.5,3,-.8],SB:[-4,3,-3]};
const ADJ={};for(const e of 'AS0-Y AS1-Y AS2-Y AS3-Y AS4-Y Y-FO FO-FI FI-K K-SA K-D1 D1-E1 E1-E2 E2-E3 E3-D2 D2-W1 K-KD KD-D3 D3-W1 W1-DS0 W1-DS1 KD-DS2 E1-DS3 D2-DS4 Y-R1 R1-R2 R2-BO BO-BI BI-S0 S0-S1 S0-DS4 S1-U1 U1-UD UD-UW UW-UW2 UW2-UW3 UW3-SB'.split(' ')){const[a,b]=e.split('-');(ADJ[a]??=[]).push(b);(ADJ[b]??=[]).push(a)}
const W=Object.fromEntries(T.map(r=>[r[0],{dmg:r[3],pel:r[10]}]));
const DIFF={easy:[1.2,.2],normal:[.7,.35],hard:[.4,.55]},SP={ATK:['AS0','AS1','AS2','AS3','AS4'],DEF:['DS0','DS1','DS2','DS3','DS4']},SITE=['SA','SB'];
function path(a,b){const prev={[a]:null},q=[a];while(q.length){const n=q.shift();if(n===b)break;for(const m of ADJ[n]||[])if(!(m in prev)){prev[m]=n;q.push(m)}}if(!(b in prev))return[];const p=[];for(let n=b;n!==a;n=prev[n])p.unshift(n);return p}
const nearest=s=>{let b=null,d=1e9;for(const k in N){const n=N[k];if(Math.abs(n[1]-s.y)>1.5)continue;const e=Math.hypot(n[0]-s.x,n[2]-s.z);if(e<d){d=e;b=k}}return b};
export function spawnBot(p){const n=N[SP[p.team][p.idx%5]];p.node=SP[p.team][p.idx%5];p.st={x:n[0],y:n[1],z:n[2],yaw:p.team==='ATK'?Math.PI:0,pitch:0,cr:false,sp:false,ln:0,rp:false,vt:false,w:0};p.path=[];p.goal=null;p.react=0;p.cool=0;p.hold=false}
export function botTick(r,dt,p,api){
  if(!p.alive)return;const [react,acc]=DIFF[r.diff]||DIFF.normal,w=W[OPERATORS[p.op].primary],a=nearest(p.st);
  // perceive: nearest enemy within 16 m whose waypoint is the same as / adjacent to mine (approximates line of sight; no wall data on server)
  let tg=null,bd=16;for(const e of api.list(r))if(e.team!==p.team&&e.alive&&e.st){const d=Math.hypot(e.st.x-p.st.x,e.st.z-p.st.z),b=nearest(e.st);if(d<bd&&Math.abs(e.st.y-p.st.y)<2&&(a===b||ADJ[a]?.includes(b))){bd=d;tg=e}}
  if(tg){const dx=tg.st.x-p.st.x,dz=tg.st.z-p.st.z;p.st.yaw=Math.atan2(-dx,-dz);p.react+=dt;p.cool-=dt;p.hold=false;
    if(p.react>=react&&p.cool<=0){p.cool=.3;if(Math.random()<acc*(1-bd/25))api.dmg(r,p,tg,w.dmg*(w.pel>1?3:1))}return}
  p.react=0;
  const goal=r.bomb?(p.team==='DEF'?SITE[r.bomb.site]:SITE[r.bomb.site]):SITE[p.idx%2];
  if(p.node===goal&&!p.path.length){p.hold=(p.team==='ATK'&&!r.bomb)||(p.team==='DEF'&&!!r.bomb);return}
  p.hold=false;if(p.goal!==goal||!p.path.length){p.goal=goal;p.path=path(p.node,goal)}
  const t=N[p.path[0]];if(!t)return;const dx=t[0]-p.st.x,dy=t[1]-p.st.y,dz=t[2]-p.st.z,d=Math.hypot(dx,dy,dz),s=3.5*dt;
  if(d<=s){p.st.x=t[0];p.st.y=t[1];p.st.z=t[2];p.node=p.path.shift()}else{p.st.x+=dx/d*s;p.st.y+=dy/d*s;p.st.z+=dz/d*s}
  p.st.yaw=Math.atan2(-dx,-dz);
}
