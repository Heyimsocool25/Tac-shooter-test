import * as THREE from 'three';
import { Input } from './core/input.js';
import { Sfx } from './core/audio.js';
import { getMapInfo } from './world/maps.js';
import { PlayerController } from './player/controller.js';
import { WeaponSystem } from './weapons/weapons.js';
import { OPERATORS, OPERATOR_NAMES } from './operators/operators.js';
import { TICK, SITES } from './shared/constants.js';
import { Destruction } from './gameplay/destruction.js';
import { Interaction } from './gameplay/interaction.js';
import { Gadgets } from './gameplay/gadgets.js';
import { Deployables } from './gameplay/deployables.js';
import { Utilities, UTIL_DEFS } from './gameplay/utilities.js';
import { Net } from './net/network.js';
import { Menu } from './ui/menu.js';
import { buildOperator } from './models/characters.js';
import { bombModel } from './models/gadgets.js';

const canvas = document.getElementById('game'), ov = document.getElementById('ov');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc2d2e3);
scene.fog = new THREE.Fog(0xc2d2e3, 30, 115);

const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
scene.add(new THREE.HemisphereLight(0xdce8ff, 0x556677, 1.65));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.1);
sun.position.set(35, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 160 });
scene.add(sun);

let currentMap = getMapInfo('gornaya');
const input = new Input(canvas), sfx = new Sfx(), world = currentMap.build(scene);
const player = new PlayerController(camera, world.colliders, world.spawn);
const weapons = new WeaponSystem(camera, scene, world, sfx);
player.onStep = v => sfx.step(v);

const destr = new Destruction(scene, world, sfx);
weapons.destr = destr;
const interaction = new Interaction(camera, world, destr, sfx);
const gadgets = new Gadgets(camera, scene, world, destr, sfx);
const deps = new Deployables(camera, scene, world, sfx, player);
const utils = new Utilities(camera, scene, world, destr, sfx, player);
weapons.deps = deps;
const feedCam = new THREE.PerspectiveCamera(70, 4 / 3, 0.05, 100);

let res = { barricades: 0, reinforce: 0, gadget: 0 };
const CHARGES = { RAVEN: 3, BLAZE: 2, TORQUE: 3, VOLT: 1, GHOST: 3, STATIC: 3, BULWARK: 2, ECHO: 2, FROSTBITE: 3 };

let opIdx = 0, localBody = null;
let currentLoadout = {};
let selectedSpawnId = 'atk_south';
let selectedSiteId = 'site_2f';
const $ = id => document.getElementById(id);
const activeSites = SITES.map(s => ({ x: s.x, y: s.y, z: s.z }));
const bombEntries = activeSites.map((s, i) => {
  const b = bombModel('AB'[i]);
  b.position.set(s.x, s.y, s.z);
  scene.add(b);
  const col = { x0: s.x - 0.48, y0: s.y, z0: s.z - 0.33, x1: s.x + 0.48, y1: s.y + 1.10, z1: s.z + 0.33, kind: 'solid' };
  world.colliders.push(col);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.10, 0.66), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(s.x, s.y + 0.55, s.z);
  scene.add(hit);
  world.shootables.push(hit);
  return { mesh: b, col, hit };
});
const bombs = bombEntries.map(e => e.mesh);

function applyBombSite(siteId) {
  selectedSiteId = siteId || selectedSiteId;
  const list = world.defenderSites || [];
  const site = list.find(s => s.id === selectedSiteId) || list[0];
  if (!site) return null;
  world.setBombSite?.(site.id);
  const pts = [site.bombA, site.bombB];
  pts.forEach((p, i) => {
    activeSites[i] = { x: p.x, y: p.y, z: p.z };
    const e = bombEntries[i];
    e.mesh.position.set(p.x, p.y, p.z);
    Object.assign(e.col, { x0: p.x - 0.48, y0: p.y, z0: p.z - 0.33, x1: p.x + 0.48, y1: p.y + 1.10, z1: p.z + 0.33 });
    e.hit.position.set(p.x, p.y + 0.55, p.z);
  });
  return site;
}
applyBombSite(selectedSiteId);

function getSpawnPose(side, slotIdx = 0) {
  const spread = ((slotIdx % 5) - 2) * 1.1;
  if (side === 'ATK') {
    const list = world.attackerSpawns || [];
    const sp = list.find(s => s.id === selectedSpawnId) || list[0];
    if (sp) {
      return {
        x: sp.pos.x + Math.cos(sp.pos.yaw) * spread,
        y: sp.pos.y,
        z: sp.pos.z - Math.sin(sp.pos.yaw) * spread,
        yaw: sp.pos.yaw
      };
    }
    return { x: 5.5 + spread, y: 3.05, z: 18.0, yaw: 0 };
  }
  const site = applyBombSite(selectedSiteId);
  if (site) {
    return { x: site.spawn.x + spread, y: site.spawn.y, z: site.spawn.z, yaw: site.spawn.yaw };
  }
  return { x: 10.0 + spread, y: 6.05, z: 0.0, yaw: 0 };
}

function pickOperator(i, customLoadout = null) {
  opIdx = (i + OPERATOR_NAMES.length) % OPERATOR_NAMES.length;
  const o = OPERATORS[OPERATOR_NAMES[opIdx]];
  if (customLoadout) {
    currentLoadout[o.name] = customLoadout;
    if (customLoadout.spawnId) selectedSpawnId = customLoadout.spawnId;
    if (customLoadout.siteId) applyBombSite(customLoadout.siteId);
  }
  const ld = currentLoadout[o.name] || {};
  if (deps.drone) deps.endDrone();
  utils.reset();
  player.detach();
  player.canRappel = o.side === 'ATK';
  player.side = o.side;
  weapons.equip(o.primary, o.secondary, o.color, ld);
  const defUtil = o.side === 'ATK' ? 'frag' : 'impact';
  utils.setUtility(ld.util || defUtil);
  if (localBody) scene.remove(localBody);
  localBody = buildOperator(o.name);
  localBody.visible = false;
  scene.add(localBody);
  res = {
    barricades: o.side === 'DEF' ? Infinity : 0,
    reinforce: o.side === 'DEF' ? Infinity : 0,
    fast: o.name === 'BASTION',
    gadget: CHARGES[o.name] || 0
  };
  $('op').textContent = `${o.name} · ${o.role} (${o.side})`;
}
pickOperator(0);
document.getElementById('st').textContent = `Click to deploy into ${currentMap.name}`;
const menuEl = document.getElementById('menu'), net = new Net(scene, world);
weapons.net = net;
destr.onEvent = e => net.ev('d', e);
deps.onEvent = e => net.ev('p', e);
utils.onEvent = e => net.ev('u', e);

let saved = {};
try { saved = JSON.parse(localStorage.getItem('tacset') || '{}'); } catch {}
const settings = Object.assign({ sens: 1, vol: 1, gfx: 'high', fov: 75, leanToggle: false, binds: {} }, saved);

function applySettings() {
  input.setBinds(settings.binds);
  player.leanToggle = settings.leanToggle;
  weapons.fov = settings.fov;
  player.sens = settings.sens;
  sfx.vol = settings.vol;
  sun.castShadow = settings.gfx !== 'low';
  renderer.setPixelRatio(settings.gfx === 'low' ? 0.6 : settings.gfx === 'medium' ? 1 : Math.min(devicePixelRatio, 2));
  resize();
  try { localStorage.setItem('tacset', JSON.stringify(settings)); } catch {}
}

const menu = new Menu(net, OPERATOR_NAMES.map(n => OPERATORS[n]), {
  offline: ld => {
    menuEl.style.display = 'none';
    const op = OPERATORS[OPERATOR_NAMES[opIdx]];
    const pose = getSpawnPose(op.side, 2);
    player.detach();
    player.pos.set(pose.x, pose.y, pose.z);
    player.vel.set(0, 0, 0);
    player.yaw = pose.yaw;
    player.pitch = 0;
  },
  choose: (n, ld) => pickOperator(OPERATOR_NAMES.indexOf(n), ld),
  current: () => OPERATOR_NAMES[opIdx],
  resume: () => { menuEl.style.display = 'none'; },
  setMap: id => {
    currentMap = getMapInfo(id);
    document.getElementById('st').textContent = `Click to deploy into ${currentMap.name}`;
  },
  settings,
  apply: s => { Object.assign(settings, s); applySettings(); }
});

document.getElementById('tomenu').addEventListener('click', e => {
  e.stopPropagation();
  menu.view = net.room ? 'lobby' : 'main';
  menu.render();
  menuEl.style.display = 'flex';
});
applySettings();
window.__g = { net, player, weapons, destr, deps, utils, world, input, settings, applyBombSite };

function spawn(isPrep = false) {
  if (!net.room || !net.me) return;
  if (net.room.map) currentMap = getMapInfo(net.room.map);
  const ids = net.room.players.filter(p => p.team === net.me.team).map(p => p.id).sort((a, b) => a - b);
  pickOperator(OPERATOR_NAMES.indexOf(net.me.op));
  const pose = getSpawnPose(net.me.team, Math.max(0, ids.indexOf(net.id)));
  player.detach();
  player.pos.set(pose.x, pose.y, pose.z);
  player.vel.set(0, 0, 0);
  player.yaw = pose.yaw;
  player.pitch = 0;
  player.dead = false;
  if (isPrep && net.me.team === 'ATK') deps.launch(false, true);
}

net.on.welcome = m => { deps.n = m.id * 1000; };
net.on.start = () => { menuEl.style.display = 'none'; document.exitPointerLock(); };
net.on.round = () => { menu.pick(false); spawn(net.phase === 'prep'); };
net.on.between = () => menu.pick(true);
net.on.reset = () => { destr.reset(); deps.reset(); utils.reset(); };
const localRound = { active: false, phase: 'range', secs: 0, round: 1, score: { ATK: 0, DEF: 0 }, banner: '', bannerT: 0 };

function startLocalRound(swapSides = false) {
  destr.reset();
  deps.reset();
  utils.reset();
  localObj.planted = false;
  localObj.prog = 0;
  if (swapSides) {
    const curSide = OPERATORS[OPERATOR_NAMES[opIdx]].side;
    const nextSide = curSide === 'ATK' ? 'DEF' : 'ATK';
    const nextIdx = OPERATOR_NAMES.findIndex(n => OPERATORS[n].side === nextSide);
    if (nextIdx >= 0) pickOperator(nextIdx);
    [localRound.score.ATK, localRound.score.DEF] = [localRound.score.DEF, localRound.score.ATK];
  } else {
    pickOperator(opIdx);
  }
  const op = OPERATORS[OPERATOR_NAMES[opIdx]];
  const pose = getSpawnPose(op.side, 2);
  player.pos.set(pose.x, pose.y, pose.z);
  player.vel.set(0, 0, 0);
  player.yaw = pose.yaw;
  player.pitch = 0;
  localRound.active = true;
  localRound.phase = 'prep';
  localRound.secs = 35;
  localRound.banner = `ROUND ${localRound.round} · PREP PHASE (35s)`;
  localRound.bannerT = 3.5;
  if (op.side === 'ATK') deps.launch(false, true);
  else deps.say('PREP PHASE — Reinforce walls [F], Barricade doors [F], Place gadgets [G]!');
}

function stepLocalRound(dt) {
  if (localRound.bannerT > 0) localRound.bannerT -= dt;
  if (!localRound.active) return;
  localRound.secs -= dt;
  if (localRound.phase === 'prep') {
    if (localRound.secs <= 0) {
      localRound.phase = 'action';
      localRound.secs = 180;
      if (deps.drone?.isPrep) deps.endDrone();
      localRound.banner = 'ACTION PHASE — BREACH & SECURE OBJECTIVE!';
      localRound.bannerT = 3.5;
      sfx.noise(0.25, 0.6, 1200);
    }
  } else if (localRound.phase === 'action') {
    if (localRound.secs <= 0 && !localObj.planted) {
      localRound.score.DEF++;
      endLocalRound('TIME EXPIRED — DEFENDERS WIN ROUND');
    }
  } else if (localRound.phase === 'between') {
    if (localRound.secs <= 0) {
      localRound.round++;
      startLocalRound(localRound.round % 2 === 1);
    }
  }
}

function endLocalRound(reason) {
  localRound.phase = 'between';
  localRound.secs = 5;
  localRound.banner = `${reason} (${localRound.score.ATK} – ${localRound.score.DEF})`;
  localRound.bannerT = 5;
  if (deps.drone) deps.endDrone();
  sfx.click();
}

function enforcePrepBoundary(side, isPrep) {
  if (!isPrep || side !== 'DEF') return;
  const p = player.pos;
  const inBasement = p.y < 2.8 && p.x > -27.6 && p.x < 33.6 && p.z > -9.6 && p.z < 23.6;
  const inHouse = p.x > -13.6 && p.x < 33.6 && p.z > -9.6 && p.z < 11.6;
  if (!inBasement && !inHouse) {
    p.x = Math.max(-13.4, Math.min(33.4, p.x));
    p.z = Math.max(-9.4, Math.min(11.4, p.z));
    deps.say(`Stay inside ${currentMap.name} during Prep Phase!`);
  }
}

const localObj = { planted: false, site: 0, prog: 0, left: 0, msg: '', msgT: 0 };

function stepLocalObj(dt, holdF, side, isPrep) {
  if (localObj.msgT > 0) localObj.msgT -= dt;
  if (isPrep) { localObj.prog = 0; return; }
  if (localObj.planted) {
    localObj.left -= dt;
    if (localObj.left <= 0) {
      localObj.planted = false;
      localObj.prog = 0;
      if (localRound.active) {
        localRound.score.ATK++;
        endLocalRound('BOMB DETONATED — ATTACKERS WIN ROUND');
      } else {
        localObj.msg = 'BOMB DETONATED — Objective Reset';
        localObj.msgT = 3;
      }
      sfx.noise(0.8, 1, 350);
      return;
    }
  }
  const s = activeSites.findIndex(st => Math.hypot(player.pos.x - st.x, player.pos.z - st.z) < 2.2 && Math.abs(player.pos.y - st.y) < 1.5);
  if (s < 0 || !holdF) { localObj.prog = 0; return; }
  if (!localObj.planted && side === 'ATK') {
    localObj.site = s;
    localObj.prog += dt / 4;
    if (localObj.prog >= 1) {
      localObj.planted = true;
      localObj.prog = 0;
      localObj.left = 25;
      localObj.msg = `DEFUSER PLANTED AT SITE ${'AB'[s]} — Hold F to Defuse!`;
      localObj.msgT = 4;
      sfx.noise(0.25, 0.5, 1800);
    }
  } else if (localObj.planted && localObj.site === s) {
    localObj.prog += dt / 4;
    if (localObj.prog >= 1) {
      localObj.planted = false;
      localObj.prog = 0;
      if (localRound.active) {
        localRound.score.DEF++;
        endLocalRound('DEFUSER DISABLED — DEFENDERS WIN ROUND');
      } else {
        localObj.msg = `BOMB ${'AB'[s]} DEFUSED!`;
        localObj.msgT = 3;
      }
      sfx.click();
    }
  }
}

function sitePrompt(isPrep) {
  if (isPrep) return '';
  const s = activeSites.findIndex(st => Math.hypot(player.pos.x - st.x, player.pos.z - st.z) < 2.2 && Math.abs(player.pos.y - st.y) < 1.5);
  if (net.inMatch) {
    if (!net.me || net.phase !== 'action' || s < 0) return '';
    const pl = net.obj?.planted;
    return net.me.team === 'ATK'
      ? (pl ? '' : `[Hold F] Plant objective — site ${'AB'[s]}`)
      : (pl && net.obj.site === s ? '[Hold F] Defuse bomb' : '');
  }
  if (s < 0) return '';
  const side = OPERATORS[OPERATOR_NAMES[opIdx]].side;
  if (!localObj.planted) {
    return side === 'ATK' ? `[Hold F] Plant defuser — Site ${'AB'[s]}${localObj.prog > 0 ? ` (${Math.round(localObj.prog * 100)}%)` : ''}` : '';
  }
  return localObj.site === s ? `[Hold F] Defuse Bomb ${'AB'[s]}${localObj.prog > 0 ? ` (${Math.round(localObj.prog * 100)}%)` : ''}` : '';
}
let prevNetPhase = '';
net.on.ev = m => {
  if (m.k === 'd') destr.apply(m.e);
  else if (m.k === 'p') deps.apply(m.e);
  else if (m.k === 'u') {
    if (m.e.t === 'throw') utils.throwUtil(m.e.kind, m.e);
    else if (m.e.t === 'det_c4') {
      const remC4 = utils.items.find(x => x.kind === 'c4' && !x.local);
      if (remC4) {
        utils.explode(remC4);
        utils.items.splice(utils.items.indexOf(remC4), 1);
      }
    }
  }
};
net.on.dead = m => {
  if (m.id === net.id) player.dead = true;
  const nm = id => net.room?.players.find(p => p.id === id)?.name || '?';
  const f = $('feed');
  f.innerHTML += `<div>${nm(m.by)} ▸ ${nm(m.id)}</div>`;
  setTimeout(() => f.firstChild?.remove(), 4500);
};
net.on.over = m => {
  menuEl.style.display = 'flex';
  menu.over(m);
  document.exitPointerLock();
};

ov.addEventListener('click', () => { sfx.init(); canvas.requestPointerLock(); });
document.addEventListener('pointerlockchange', () => {
  ov.style.display = document.pointerLockElement === canvas ? 'none' : 'flex';
});

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Floating 3D Objective Markers (Bomb A & Bomb B)
const markerWrap = document.createElement('div');
markerWrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden';
document.body.appendChild(markerWrap);

const sitePins = ['A', 'B'].map((lbl, i) => {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;transform:translate(-50%,-100%);padding:3px 7px;background:rgba(14,19,26,0.82);border:2px solid ${i === 0 ? '#f0b443' : '#ff6b35'};color:#fff;font:900 12px/1.1 sans-serif;letter-spacing:1px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.5)`;
  markerWrap.appendChild(el);
  return el;
});

const tmpVec = new THREE.Vector3();
function updateSiteMarkers() {
  const hide = menuEl.style.display !== 'none' || document.getElementById('pick')?.style.display !== 'none' || document.getElementById('loadout')?.style.display !== 'none';
  markerWrap.style.display = hide ? 'none' : 'block';
  if (hide) return;

  activeSites.forEach((s, i) => {
    const pin = sitePins[i];
    tmpVec.set(s.x, s.y + 1.55, s.z);
    const dist = Math.round(camera.position.distanceTo(tmpVec));
    tmpVec.project(camera);
    if (tmpVec.z > 1) {
      pin.style.display = 'none';
      return;
    }
    const sx = (tmpVec.x * 0.5 + 0.5) * innerWidth;
    const sy = (-tmpVec.y * 0.5 + 0.5) * innerHeight;
    pin.style.display = 'block';
    pin.style.left = `${Math.max(28, Math.min(innerWidth - 28, sx))}px`;
    pin.style.top = `${Math.max(54, Math.min(innerHeight - 28, sy))}px`;
    pin.innerHTML = `<div style="color:${i === 0 ? '#f0b443' : '#ff6b35'}">💣 ${'AB'[i]}</div><div style="font-size:10px;color:#b9c6d6">${dist}m</div>`;
  });
}

let last = performance.now(), acc = 0;
const aimRc = new THREE.Raycaster();
aimRc.far = 2.2;

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;

  if (net.inMatch && prevNetPhase === 'prep' && net.phase === 'action' && deps.drone?.isPrep) {
    deps.endDrone();
    deps.say('ACTION PHASE — BREACH & SECURE!');
  }
  prevNetPhase = net.phase;

  const isPrep = net.inMatch ? (net.phase === 'prep') : (localRound.active && localRound.phase === 'prep');

  if (input.locked) {
    acc += dt;
    while (acc >= TICK) {
      const op = OPERATORS[OPERATOR_NAMES[opIdx]];
      if (!net.inMatch && input.hit('KeyP')) startLocalRound(false);
      if (!deps.drone && !player.dead) {
        player.update(TICK, input);
        enforcePrepBoundary(op.side, isPrep);
        weapons.update(TICK, input, player);
        interaction.update(TICK, input, player, op.side, res);
        if (!isPrep) gadgets.update(TICK, input, op.name, res);
        utils.update(TICK, input, isPrep);
      } else {
        utils.stepProjectiles(TICK);
        utils.stepSmokes(TICK);
        utils.stepFx(TICK);
      }
      deps.update(TICK, input, op, res, isPrep, net.remotes);
      const h = input.down('KeyF');
      if (net.inMatch) {
        if (h !== net.h) { net.h = h; net.send({ t: 'hold', v: h }); }
      } else {
        stepLocalRound(TICK);
        stepLocalObj(TICK, h, op.side, isPrep);
      }
      input.endTick();
      acc -= TICK;
    }
  }
  const spec = player.dead && net.inMatch ? net.specTarget() : null;
  if (deps.drone) deps.droneCamera(camera);
  else if (spec) {
    camera.position.set(spec.m.position.x, spec.m.position.y + 0.6, spec.m.position.z);
    camera.rotation.set(spec.pitch || 0, spec.yaw, 0, 'YXZ');
  } else {
    player.applyCamera(dt);
  }

  if (localBody) {
    localBody.visible = !!deps.drone && !player.dead;
    localBody.position.copy(player.pos);
    localBody.rotation.set(player.rap ? -0.5 : player.vault ? 0.4 : 0, player.yaw, -player.lean * 0.2, 'YXZ');
    localBody.scale.y = player.crouch ? 0.75 : 1;
    localBody.userData.animate?.(dt, Math.hypot(player.vel.x, player.vel.z), player.busy);
  }

  for (const b of bombs) {
    if (b.userData.led) b.userData.led.material.emissiveIntensity = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.006));
  }

  weapons.root.visible = !deps.drone;
  weapons.animate(dt, player);
  destr.update(dt);
  world.update?.(dt);
  net.update(dt, player, weapons);
  const opNow = OPERATORS[OPERATOR_NAMES[opIdx]];
  const maxHp = opNow.armor === 3 ? 125 : opNow.armor === 1 ? 100 : 110;
  const curHp = player.dead ? 0 : Math.max(0, Math.round(player.hp ?? maxHp));
  $('hp-val').textContent = curHp;
  $('hp-max').textContent = `/ ${maxHp}`;
  $('hp-fill').style.width = `${Math.min(100, (curHp / maxHp) * 100)}%`;

  const renderTopHud = (clk, sub, scoreAtk, scoreDef, atkList, defList) => {
    const slot = (p, side) => `<div class="s-rslot ${side} ${p.me ? 'me' : ''} ${p.dead ? 'dead' : ''}" title="${p.op}">${p.op.slice(0, 3)}</div>`;
    return `
      <div class="s-roster">${atkList.map(p => slot(p, 'atk')).join('')}</div>
      <div class="s-score atk">${scoreAtk}</div>
      <div class="s-clockbox"><div class="s-clk">${clk}</div><div class="s-rnd">${sub}</div></div>
      <div class="s-score def">${scoreDef}</div>
      <div class="s-roster">${defList.map(p => slot(p, 'def')).join('')}</div>`;
  };

  if (net.inMatch && net.room) {
    const sc = net.score || { ATK: 0, DEF: 0 };
    const s = Math.max(0, Math.ceil(net.left || 0));
    const clk = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const sub = net.obj?.planted ? `BOMB ${'AB'[net.obj.site]}` : `${(net.phase || 'ACTION').toUpperCase()} · R${net.round || 1}`;
    const atkL = net.room.players.filter(p => p.team === 'ATK').map(p => ({ op: p.op, me: p.id === net.id, dead: p.dead }));
    const defL = net.room.players.filter(p => p.team === 'DEF').map(p => ({ op: p.op, me: p.id === net.id, dead: p.dead }));
    $('mp').innerHTML = renderTopHud(clk, sub, sc.ATK, sc.DEF, atkL, defL);
  } else if (localRound.active) {
    const s = Math.max(0, Math.ceil(localRound.secs));
    const clk = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const sub = localObj.planted ? `BOMB ${'AB'[localObj.site]} · ${Math.ceil(localObj.left)}S` : `${localRound.phase.toUpperCase()} · R${localRound.round}`;
    const meSlot = [{ op: opNow.name, me: true, dead: player.dead }];
    $('mp').innerHTML = renderTopHud(clk, sub, localRound.score.ATK, localRound.score.DEF, opNow.side === 'ATK' ? meSlot : [], opNow.side === 'DEF' ? meSlot : []);
  } else {
    const meSlot = [{ op: opNow.name, me: true, dead: false }];
    $('mp').innerHTML = renderTopHud('RANGE', currentMap.name.toUpperCase(), 0, 0, opNow.side === 'ATK' ? meSlot : [], opNow.side === 'DEF' ? meSlot : []);
  }

  aimRc.set(camera.position, camera.getWorldDirection(new THREE.Vector3()));
  const aimHit = aimRc.intersectObjects(world.shootables, false)[0];
  const barHint = !deps.drone && aimHit?.object.userData.c?.kind === 'barricade' ? '[C] Punch barricade' : '';
  const bannerText = localRound.bannerT > 0 ? localRound.banner : '';
  $('prompt').textContent =
    bannerText ||
    sitePrompt(isPrep) ||
    (localObj.msgT > 0 ? localObj.msg : '') ||
    (interaction.pending ? 'Working…' : interaction.target?.label || barHint || (utils.msgT > 0 ? utils.msg : gadgets.msgT > 0 ? gadgets.msg : deps.msgT > 0 ? deps.msg : ''));

  const uDef = UTIL_DEFS[utils.kind] || UTIL_DEFS.frag;
  const uLabel = utils.plantedC4 ? 'DETONATE C4' : `${uDef.id.toUpperCase()} ${utils.count}`;
  const gTiles = [
    `<div class="g-tile"><span>⚡ GADGET ${res.gadget}</span><span class="kcap">G</span></div>`,
    `<div class="g-tile"><span>💣 ${uLabel}</span><span class="kcap">4</span></div>`
  ];
  if (opNow.side === 'DEF') {
    gTiles.push(`<div class="g-tile"><span>🪵 BARRICADE ∞</span><span class="kcap">F</span></div>`);
    gTiles.push(`<div class="g-tile"><span>🛡 REINFORCE ∞</span><span class="kcap">F</span></div>`);
  } else {
    const dVal = deps.drone ? `${deps.drone.batt.toFixed(0)}S` : deps.scoutDronesLeft;
    gTiles.push(`<div class="g-tile"><span>📷 DRONE ${dVal}</span><span class="kcap">5</span></div>`);
  }
  $('res').innerHTML = gTiles.join('');

  const w = weapons.w;
  $('wep').textContent = w.d.name + (weapons.reloading ? ' (RELOADING)' : '');
  $('ammo').innerHTML = `${w.ammo}<small>${w.res}</small>`;

  renderer.render(scene, camera);
  updateSiteMarkers();

  const f = deps.feed(opNow.side);
  if (f) {
    const w = innerWidth * 0.28, h = w * 0.75, y = innerHeight - h - 20;
    renderer.setScissorTest(true);
    renderer.setViewport(20, y, w, h);
    renderer.setScissor(20, y, w, h);
    if (f.jam) {
      renderer.setClearColor(0x333333);
      renderer.clear();
    } else {
      feedCam.position.copy(f.pos);
      feedCam.lookAt(f.pos.clone().add(f.dir));
      renderer.render(scene, feedCam);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  }
}

requestAnimationFrame(frame);
