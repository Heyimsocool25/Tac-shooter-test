// Operator data. Gadgets are data-only in Stage 1 (status:'planned'); each gets its own module later.
const T=[ // name, side, role, primary, secondary, gadget, ability, color
['RAVEN','ATK','Entry Fragger','r4','p9c','Breach Charge','Opens soft surfaces; extra breaching gear to create new entry routes.',0xb03a2e],
['VOLT','ATK','Intel Specialist','vkt','hp','Recon Drone','Remote drone that scouts rooms and temporarily marks enemies. Limited battery.',0x2e86c1],
['BLAZE','ATK','Hard Breacher','tar','p9c','Reinforced Wall Breacher','Breaches reinforced surfaces to open new routes. Limited charges.',0xd68910],
['GHOST','ATK','Surveillance Disruption','ssmg','lp','Camera Disruptor','Temporarily disables nearby defender cameras. Limited charges and duration.',0x7d8c8d],
['TORQUE','ATK','Vertical Support','tar','hp','Impact Breaching Tool','Opens destructible floors and ceilings for vertical entries.',0x27ae60],
['BASTION','DEF','Defensive Anchor','dar','sp','Reinforcement Kit','Unlimited barricades and reinforcements, placed twice as fast as anyone else.',0x1f618d],
['STATIC','DEF','Trap & Intel Specialist','csmg','mp','Motion Sensor','Deployable sensors alert defenders to nearby movement. Destructible.',0x8e44ad],
['BULWARK','DEF','Defensive Support','tsg','hp','Deployable Shield','Deploys destructible shields that block movement.',0x935116],
['ECHO','DEF','Surveillance Specialist','dsmg','sp','Surveillance Camera','Extra cameras; shares feeds with team. Can be destroyed.',0x17a589],
['FROSTBITE','DEF','Area Denial','far','p9c','Floor Trap','Traps that hinder attackers and alert you. Detectable and destructible.',0x85c1e9]];
export const OPERATORS=Object.fromEntries(T.map(([name,side,role,primary,secondary,gadget,ability,color])=>[name,{name,side,role,primary,secondary,gadget,ability,color,status:'planned'}]));
export const OPERATOR_NAMES=Object.keys(OPERATORS);
