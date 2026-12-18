import {ACTIONS} from './bindings.js';
export class Input{
  constructor(el){
    this.keys=new Set();this.map={};this.pressed=new Set();this.mouse=0;this.dx=0;this.dy=0;this.locked=false;
    addEventListener('keydown',e=>{if(!e.repeat)this.pressed.add(e.code);this.keys.add(e.code);if(e.code==='Tab')e.preventDefault()});
    addEventListener('keyup',e=>this.keys.delete(e.code));
    addEventListener('mousedown',e=>{if(this.locked){const k='Mouse'+e.button;this.keys.add(k);this.pressed.add(k)}});
    addEventListener('mouseup',e=>this.keys.delete('Mouse'+e.button));
    addEventListener('mousemove',e=>{if(this.locked){this.dx+=e.movementX;this.dy+=e.movementY}});
    addEventListener('contextmenu',e=>e.preventDefault());
    addEventListener('blur',()=>{this.keys.clear();this.mouse=0});
    document.addEventListener('pointerlockchange',()=>{this.locked=document.pointerLockElement===el;if(!this.locked){this.keys.clear();this.mouse=0}});
  }
  // Callers keep using default codes ('KeyW'); they are translated to whatever the player bound that action to.
  setBinds(b){this.map={};for(const [a,d] of ACTIONS)this.map[d]=b?.[a]||d}
  down(c){return this.keys.has(this.map[c]||c)}
  hit(c){return this.pressed.has(this.map[c]||c)}
  btn(b){return this.down('Mouse'+b)}
  endTick(){this.pressed.clear();this.dx=this.dy=0}
}
