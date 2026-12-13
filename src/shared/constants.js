// Shared by client and (later) server simulation.
export const TICK=1/60;
export const PLAYER={radius:.3,height:1.8,crouchHeight:1.15,eye:1.65,crouchEye:1.05,walk:4.2,sprint:6.4,crouch:2.2,accel:40,gravity:22,jump:7.2,step:.4};
// Bomb objective sites (A: kitchen, B: upstairs bedroom). Shared so server validates proximity.
export const SITES=[{x:-7.5,y:0,z:-4.5},{x:-4,y:3,z:-3}];
