// Shared by client and server simulation.
export const TICK=1/60;
export const PLAYER={radius:.3,height:1.8,crouchHeight:1.15,eye:1.65,crouchEye:1.05,walk:4.2,sprint:6.4,crouch:2.2,accel:40,gravity:22,jump:7.2,step:.4};
// Outpost Borealis Bomb Sites (A: West Supply Depot 1.2, B: East Fortified Objective). Shared so server validates proximity.
export const SITES=[{x:-10.5,y:3.0,z:2.0},{x:29.5,y:3.0,z:2.0}];
