// Siege-styled Main Menu, Lobby, 3-Step Deployment (Locations -> Operators -> Loadout)
import { ACTIONS, keyName } from '../core/bindings.js';
import { portraits } from '../models/characters.js';
import { gunPreview } from '../models/guns.js';
import { T } from '../shared/weapon_table.js';
import { MAPS, getMapInfo } from '../world/maps.js';
import { UTIL_DEFS } from '../gameplay/utilities.js';

const WMAP = Object.fromEntries(
  T.map(([id, name, cat, dmg, rpm, mag, res, spread, recoil, reload, pellets, auto, supp]) => [
    id,
    { id, name, cat, dmg, rpm, mag, res, spread, recoil, reload, pellets, auto: !!auto, supp: !!supp }
  ])
);
const CAT_LABEL = { AR: 'ASSAULT RIFLE', SMG: 'SUBMACHINE GUN', SG: 'SHOTGUN', PST: 'HANDGUN' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SIGHT_OPTS = [
  { id: 'iron',    name: 'NONE (IRON)', zoom: '1.15x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><path d="M18 18 L46 46 M46 18 L18 46" stroke="#8c9bae" stroke-width="3"/></svg>' },
  { id: 'reddot',  name: 'RED DOT',     zoom: '1.20x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="18" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><circle cx="32" cy="32" r="3" fill="#ff3b2f"/></svg>' },
  { id: 'holo',    name: 'HOLOGRAPHIC', zoom: '1.30x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><rect x="14" y="14" width="36" height="34" rx="5" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><circle cx="32" cy="31" r="10" fill="none" stroke="#ff3b2f" stroke-width="1.6"/><circle cx="32" cy="31" r="2" fill="#ff3b2f"/></svg>' },
  { id: 'reflex',  name: 'REFLEX',      zoom: '1.25x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><path d="M16 44 L16 26 Q32 12 48 26 L48 44 Z" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><polygon points="32,26 27,35 37,35" fill="none" stroke="#3dff7a" stroke-width="1.8"/></svg>' },
  { id: 'scope15', name: 'SCOPE 1.5x',  zoom: '1.55x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><circle cx="32" cy="32" r="11" fill="none" stroke="#ff3b2f" stroke-width="1.6"/><circle cx="32" cy="32" r="2" fill="#ff3b2f"/></svg>' },
  { id: 'scope20', name: 'SCOPE 2.0x',  zoom: '1.85x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><circle cx="34" cy="34" r="19" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><rect x="13" y="14" width="12" height="8" transform="rotate(-35 19 18)" fill="none" stroke="#9aa8ba" stroke-width="2"/><path d="M22 34 H46 M34 22 V46" stroke="#ff3b2f" stroke-width="1.6"/></svg>' },
  { id: 'acog',    name: 'ACOG 2.5x',   zoom: '2.25x', svg: '<svg class="sight-svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="21" fill="none" stroke="#9aa8ba" stroke-width="2.5"/><path d="M20 32 H44 M32 22 V44 M27 38 H37" stroke="#4dff7c" stroke-width="1.6"/></svg>' }
];

const ATK_SPAWN_OPTS = [
  { id: 'atk_south', name: 'South Main Gate',   desc: 'Front courtyard breach & foyer approach', mx: 52, my: 78 },
  { id: 'atk_west',  name: 'West Railcars',     desc: 'Freight cars & frozen maintenance tunnel', mx: 16, my: 44 },
  { id: 'atk_east',  name: 'East Substation',   desc: 'Transformer yard & east access ramp',    mx: 86, my: 56 },
  { id: 'atk_north', name: 'North Frozen Lake', desc: 'Rear ice field & north windows',         mx: 56, my: 18 }
];

const DEF_SITE_OPTS = [
  { id: 'site_2f',      name: '2F Command & Server',   desc: 'Upper deck Command Center & Server Room',       mx: 52, my: 40 },
  { id: 'site_1f_west', name: '1F Archives & Depot',   desc: 'Ground floor west archives & supply depot',     mx: 36, my: 46 },
  { id: 'site_1f_east', name: '1F Kill Box & Control', desc: 'Ground floor east plywood kill box & control',  mx: 68, my: 48 },
  { id: 'site_b1',      name: 'B1 Pumping & Cryo',     desc: 'Underground pumping station & cryo-storage',    mx: 48, my: 62 }
];
export class Menu {
  constructor(net, ops, cb) {
    Object.assign(this, {
      net, ops, cb,
      el: document.getElementById('menu'),
      pk: document.getElementById('pick'),
      ld: document.getElementById('loadout'),
      view: 'main', msg: '', list: [], name: '', url: '',
      roleFilter: 'ALL', previewOp: null, mapId: 'gornaya',
      ldOp: null, ldSlot: 0, ldSub: 'overview', loadouts: {},
      pickingLoc: false, atkSpawn: 'atk_south', defSite: 'site_2f'
    });

    const h = net.on;
    h.room = () => {
      this.view = this.view === 'settings' ? 'settings' : 'lobby';
      this.perr = '';
      if (net.room?.map) this.mapId = net.room.map;
      this.render();
      this.renderPick();
      const r = net.room;
      if (this.solo && !this.soloStarted && r?.status === 'waiting' && r.host === net.id) {
        this.soloStarted = true;
        net.send({ t: 'cfg', map: this.mapId, diff: 'normal', bots: true });
        net.send({ t: 'start' });
      }
    };
    h.rooms = l => { this.list = l; this.view = 'browse'; this.render(); };
    h.err = m => { this.msg = m; this.perr = m; this.render(); this.renderPick(); };
    h.kicked = () => { this.view = 'main'; this.msg = 'You were removed from the squad'; this.render(); };
    h.cd = n => {
      this.msg = `Deployment in ${n}s…`;
      this.cdn = n;
      this.render();
      if (!this.pickingLoc && !this.picking && !this.ldOp) this.pick(true);
      const e = this.pk.querySelector('#cdn');
      if (e) e.textContent = n;
    };
    h.close = () => {
      if (!net.inMatch) {
        this.view = 'main';
        this.msg = 'Connection to tactical server lost';
        this.render();
      }
    };
    for (const root of [this.el, this.pk, this.ld]) {
      root.addEventListener('click', e => {
        const btn = e.target.closest('[data-a]');
        if (btn) this.act(btn.dataset.a, btn.dataset);
      });
    }

    this.picking = false;
    this.tab = null;
    this.capture = null;

    addEventListener('keydown', e => {
      if (!this.capture) return;
      e.preventDefault(); e.stopPropagation();
      this.finish(e.code === 'Escape' ? null : e.code);
    }, true);
    addEventListener('mousedown', e => {
      if (!this.capture) return;
      e.preventDefault(); e.stopPropagation();
      this.finish('Mouse' + e.button);
    }, true);

    this.el.addEventListener('change', e => {
      if (e.target.id === 'op') net.send({ t: 'op', op: e.target.value });
      if (e.target.id === 'mapsel') {
        this.mapId = e.target.value;
        this.cb.setMap?.(this.mapId);
        if (net.room) {
          net.send({ t: 'cfg', map: this.mapId, diff: this.val('#diff') || 'normal', bots: !!this.el.querySelector('#bots')?.checked });
        }
        this.render();
      }
      if (e.target.id === 'diff' || e.target.id === 'bots') {
        net.send({ t: 'cfg', map: this.mapId, diff: this.val('#diff'), bots: this.el.querySelector('#bots').checked });
      }
    });

    this.el.addEventListener('input', e => {
      if (e.target.id?.startsWith('s_')) {
        const f = this.el.querySelector('#fovv');
        if (f) f.textContent = this.val('#s_fov');
        cb.apply({
          sens: +this.val('#s_sens'),
          vol: +this.val('#s_vol'),
          gfx: this.val('#s_gfx'),
          fov: +this.val('#s_fov'),
          leanToggle: this.val('#s_lean') === 'Toggle'
        });
      }
    });

    this.render();
  }

  getLoadout(opName) {
    const o = this.ops.find(x => x.name === opName) || this.ops[0];
    if (!this.loadouts[o.name]) {
      const pBase = WMAP[o.primary];
      const sBase = WMAP[o.secondary];
      const defPrimarySight = o.primary === 'tar' ? 'acog' : o.primary === 'dar' ? 'scope20' : (o.primary === 'ssmg' || o.primary === 'csmg' || o.primary === 'far') ? 'reflex' : 'holo';
      const defUtil = o.side === 'ATK'
        ? (o.name === 'GHOST' || o.name === 'VOLT' ? 'smoke' : o.name === 'RAVEN' ? 'flash' : 'frag')
        : (o.name === 'BULWARK' || o.name === 'ECHO' ? 'c4' : 'impact');
      this.loadouts[o.name] = {
        primary: { sight: defPrimarySight, supp: !!pBase?.supp },
        secondary: { sight: 'reddot', supp: !!sBase?.supp },
        util: defUtil
      };
    }
    return this.loadouts[o.name];
  }

  def() {
    return location.protocol.startsWith('http')
      ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host
      : '';
  }

  val(s) {
    return this.el.querySelector(s)?.value ?? '';
  }
  async act(a, d) {
    const n = this.net;
    if (a === 'off') {
      this.offlinePick = true;
      this.pickingLoc = true;
      this.picking = false;
      this.ldOp = null;
      this.cur = this.cb.current();
      const curOp = this.ops.find(x => x.name === this.cur) || this.ops[0];
      this.tab = curOp.side;
      this.roleFilter = 'ALL';
      this.previewOp = this.cur;
      this.renderLoadout();
      return this.renderPick();
    }
    if (['quick', 'create', 'join', 'browse', 'solo'].includes(a)) {
      const nameEl = this.el.querySelector('#name');
      const urlEl = this.el.querySelector('#url');
      if (nameEl) this.name = nameEl.value;
      if (urlEl) this.url = urlEl.value || this.def();
      else if (!this.url) this.url = this.def();
      n.name = (this.name || 'Operator').slice(0, 16);

      if (!this.url) {
        this.msg = 'Enter the server address first (or launch Training Grounds offline).';
        return this.render();
      }
      if (!n.open) {
        try {
          await n.connect(this.url);
        } catch (e) {
          this.msg = e.message + (location.protocol === 'file:'
            ? '. Local file mode: enter a server URL (e.g. ws://localhost:3000) or use Training Grounds.'
            : '. Server unreachable — if using free hosting, wait 30s for wake-up.');
          return this.render();
        }
      }
    }
    this.msg = '';
    if (a === 'quick') n.send({ t: 'quick' });
    else if (a === 'create') n.send({ t: 'create', priv: !!this.el.querySelector('#priv')?.checked, pw: this.val('#pw') });
    else if (a === 'join') n.send({ t: 'join', code: this.val('#code').toUpperCase(), pw: this.val('#pw') });
    else if (a === 'browse') n.send({ t: 'list' });
    else if (a === 'jn') n.send({ t: 'join', code: d.c, pw: d.l ? (prompt('Squad password') || '') : '' });
    else if (a === 'team') n.send({ t: 'team', team: d.v });
    else if (a === 'ready') n.send({ t: 'ready', v: !n.me?.ready });
    else if (a === 'start') n.send({ t: 'start' });
    else if (a === 'kick') n.send({ t: 'kick', id: +d.v });
    else if (a === 'leave') { n.send({ t: 'leave' }); n.room = null; n.inMatch = false; n.clear(); this.view = 'main'; this.solo = false; }
    else if (a === 'tab') { this.tab = d.v; this.roleFilter = 'ALL'; this.previewOp = null; return this.renderPick(); }
    else if (a === 'filter') { this.roleFilter = d.v; return this.renderPick(); }
    else if (a === 'preview') { this.previewOp = d.v; return this.renderPick(); }
    else if (a === 'set_spawn') {
      this.atkSpawn = d.v;
      if (!this.offlinePick) n.send({ t: 'spawn', spawn: d.v });
      return this.renderPick();
    }
    else if (a === 'set_site') {
      this.defSite = d.v;
      if (!this.offlinePick) n.send({ t: 'site', site: d.v });
      return this.renderPick();
    }
    else if (a === 'goto_loc') {
      this.pickingLoc = true;
      this.picking = false;
      this.ldOp = null;
      this.renderLoadout();
      return this.renderPick();
    }
    else if (a === 'confirm_loc') {
      this.pickingLoc = false;
      this.picking = true;
      return this.renderPick();
    }
    else if (a === 'pickop') {
      this.ldOp = d.v;
      this.ldSlot = 0;
      this.ldSub = 'overview';
      this.picking = false;
      this.pickingLoc = false;
      if (!this.offlinePick) {
        this.perr = '';
        n.send({ t: 'op', op: d.v });
      }
      this.renderPick();
      return this.renderLoadout();
    }
    else if (a === 'ld_back') {
      if (this.ldSub !== 'overview') {
        this.ldSub = 'overview';
        return this.renderLoadout();
      }
      this.ldOp = null;
      this.picking = true;
      this.renderLoadout();
      return this.renderPick();
    }
    else if (a === 'ld_slot') { this.ldSlot = +d.v; return this.renderLoadout(); }
    else if (a === 'ld_att') { this.ldSlot = +d.slot; this.ldSub = d.sub; return this.renderLoadout(); }
    else if (a === 'set_sight') {
      const ld = this.getLoadout(this.ldOp);
      ld[this.ldSlot === 0 ? 'primary' : 'secondary'].sight = d.v;
      return this.renderLoadout();
    }
    else if (a === 'set_supp') {
      const ld = this.getLoadout(this.ldOp);
      ld[this.ldSlot === 0 ? 'primary' : 'secondary'].supp = d.v === '1';
      return this.renderLoadout();
    }
    else if (a === 'set_util') {
      const ld = this.getLoadout(this.ldOp);
      ld.util = d.v;
      return this.renderLoadout();
    }
    else if (a === 'deploy_ld') {
      const opName = this.ldOp;
      const o = this.ops.find(x => x.name === opName) || this.ops[0];
      const ld = {
        ...this.getLoadout(opName),
        spawnId: o.side === 'ATK' ? this.atkSpawn : null,
        siteId: o.side === 'DEF' ? this.defSite : null
      };
      this.ldOp = null;
      this.pickingLoc = false;
      this.renderLoadout();
      this.cb.choose(opName, ld);
      if (this.offlinePick) {
        this.offlinePick = false;
        return this.cb.offline(ld);
      }
      return;
    }
    else if (a === 'solo') { this.solo = true; this.soloStarted = false; n.send({ t: 'create', priv: true }); }
    else if (a === 'cancelpick') { this.offlinePick = false; this.pickingLoc = false; this.picking = false; this.ldOp = null; this.renderLoadout(); return this.renderPick(); }
    else if (a === 'bind') { if (performance.now() - (this.cap_t || 0) < 300) return; this.capture = d.v; }
    else if (a === 'resetbinds') { const b = this.cb.settings.binds; for (const k in b) delete b[k]; this.cb.apply({}); }
    else if (a === 'settings') this.view = 'settings';
    else if (a === 'full') document.documentElement.requestFullscreen?.();
    else if (a === 'resume') return this.cb.resume();
    else if (a === 'menu') this.view = n.room ? 'lobby' : 'main';
    this.render();
  }

  finish(code) {
    const a = this.capture;
    this.capture = null;
    this.cap_t = performance.now();
    if (code) {
      const b = this.cb.settings.binds;
      const def = Object.fromEntries(ACTIONS.map(x => [x[0], x[1]]));
      const cur = b[a] || def[a];
      for (const [x] of ACTIONS) if (x !== a && (b[x] || def[x]) === code) b[x] = cur;
      b[a] = code;
      this.cb.apply({});
    }
    this.render();
  }

  pick(on) {
    this.pickingLoc = on;
    this.picking = false;
    if (!on) { this.ldOp = null; this.renderLoadout(); }
    this.tab = null;
    this.roleFilter = 'ALL';
    this.previewOp = null;
    this.renderPick();
  }
  renderStepper(step, tab) {
    const accent = tab === 'ATK' ? '#3d8bff' : '#ff7b29';
    const item = (idx, label, act) => {
      const on = step === idx;
      const done = step > idx;
      return `<button data-a="${act}" style="background:none;border:none;color:${on ? '#fff' : done ? '#c4d2e3' : '#6e7e91'};font-weight:${on ? '900' : '700'};font-size:13px;letter-spacing:2px;cursor:pointer;padding:6px 4px;border-bottom:${on ? `3px solid ${accent}` : '3px solid transparent'}">${label}</button>`;
    };
    return `
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:14px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:6px">
        ${item(1, 'LOCATIONS', 'goto_loc')}
        <span style="color:#4d5c6e">○────○</span>
        ${item(2, 'OPERATORS', 'confirm_loc')}
        <span style="color:#4d5c6e">○────○</span>
        <span style="color:${step === 3 ? '#fff' : '#6e7e91'};font-weight:${step === 3 ? '900' : '700'};font-size:13px;letter-spacing:2px;padding:6px 4px;border-bottom:${step === 3 ? `3px solid ${accent}` : '3px solid transparent'}">LOADOUT</span>
      </div>`;
  }

  renderPick() {
    const n = this.net, off = this.offlinePick, r = off ? { players: [] } : n.room;
    const me = off ? { team: this.tab || 'ATK', op: this.cur } : n.me;
    if ((!this.picking && !this.pickingLoc) || !r || !me) { this.pk.style.display = 'none'; return; }

    const tab = off ? (this.tab || 'ATK') : (this.tab || me.team);
    this.pk.style.display = 'flex';
    const activeMap = getMapInfo(r.map || this.mapId);
    const isAtk = tab === 'ATK';
    const accent = isAtk ? '#3d8bff' : '#ff7b29';

    if (this.pickingLoc) {
      const locs = isAtk ? ATK_SPAWN_OPTS : DEF_SITE_OPTS;
      const selId = isAtk ? this.atkSpawn : this.defSite;
      const selLoc = locs.find(x => x.id === selId) || locs[0];
      const actName = isAtk ? 'set_spawn' : 'set_site';

      this.pk.innerHTML = `
        <div class="op-stage" style="background:radial-gradient(circle at 68% 50%, #23303f 0%, #11171f 75%)">
          <div class="op-left" style="max-width:440px;justify-content:space-between">
            <div>
              <div class="op-crumb">${esc(activeMap.name.toUpperCase())} · BOMB ${off ? '' : `· <b id="cdn" style="color:#f0b443">${this.cdn ?? ''}</b>S`}</div>
              ${this.renderStepper(1, tab)}

              <div class="op-header-row" style="margin-bottom:10px">
                <div style="font-size:12px;font-weight:900;letter-spacing:2px;color:#cbd6e2">${isAtk ? 'SPAWN LOCATION' : 'OBJECTIVE LOCATION'}</div>
                ${off ? `
                  <div class="side-switch">
                    <button data-a="tab" data-v="ATK" class="${isAtk ? 'on' : ''}">ATK ⚔</button>
                    <button data-a="tab" data-v="DEF" class="${!isAtk ? 'on' : ''}">🛡 DEF</button>
                  </div>` : ''}
              </div>

              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
                ${locs.map(loc => {
                  const on = loc.id === selId;
                  return `
                    <div data-a="${actName}" data-v="${loc.id}" style="display:flex;align-items:center;justify-content:space-between;padding:13px 16px;background:${on ? 'rgba(255,255,255,0.12)' : 'rgba(13,18,25,0.75)'};border:2px solid ${on ? accent : 'rgba(255,255,255,0.14)'};cursor:pointer;transition:0.12s">
                      <div style="display:flex;align-items:center;gap:12px">
                        <span style="width:16px;height:16px;border-radius:50%;border:2px solid ${on ? accent : '#7c8da1'};display:inline-flex;align-items:center;justify-content:center">
                          ${on ? `<span style="width:8px;height:8px;border-radius:50%;background:${accent}"></span>` : ''}
                        </span>
                        <div>
                          <div style="font-size:14px;font-weight:800;letter-spacing:1px;color:#fff">${esc(loc.name)}</div>
                          <div style="font-size:11px;color:#93a4b8">${esc(loc.desc)}</div>
                        </div>
                      </div>
                      <span style="font-size:14px;font-weight:900;color:${on ? accent : '#6c7c8f'}">${on ? '1' : '0'}</span>
                    </div>`;
                }).join('')}
              </div>
            </div>

            <div style="display:flex;gap:10px;margin-top:18px">
              ${off ? '<button class="s-btn" style="width:auto;margin:0;padding:12px 16px" data-a="cancelpick">← MENU</button>' : ''}
              <button class="op-deploy-btn" style="margin:0;flex:1;background:${accent}" data-a="confirm_loc">CONFIRM ${isAtk ? 'SPAWN' : 'SITE'} → OPERATORS</button>
            </div>
          </div>

          <div class="op-right" style="align-items:center;justify-content:center;padding:24px">
            <div style="position:relative;width:100%;max-width:620px;aspect-ratio:4/3;background:#18222d;border:2px solid rgba(255,255,255,0.18);box-shadow:0 20px 50px rgba(0,0,0,0.65);overflow:hidden">
              <svg viewBox="0 0 100 100" style="width:100%;height:100%;display:block">
                <rect x="0" y="0" width="100" height="100" fill="#1e2936"/>
                <ellipse cx="64" cy="14" rx="22" ry="9" fill="#2c4966" stroke="#476e94" stroke-width="0.5"/>
                <ellipse cx="48" cy="88" rx="20" ry="8" fill="#2c4966" stroke="#476e94" stroke-width="0.5"/>
                <rect x="12" y="34" width="5" height="22" fill="#3a4756" stroke="#64778c" stroke-width="0.4"/>
                <rect x="83" y="38" width="6" height="22" fill="#3a4756" stroke="#64778c" stroke-width="0.4"/>
                <rect x="24" y="48" width="46" height="20" fill="rgba(65,97,120,0.28)" stroke="#4fa3c7" stroke-width="0.5" stroke-dasharray="1.5,1"/>
                <rect x="30" y="34" width="48" height="22" fill="#323d4b" stroke="#9fb1c4" stroke-width="0.8"/>
                <line x1="42" y1="34" x2="42" y2="56" stroke="#c29258" stroke-width="0.6"/>
                <line x1="54" y1="34" x2="54" y2="56" stroke="#c29258" stroke-width="0.6"/>
                <line x1="66" y1="34" x2="66" y2="56" stroke="#c29258" stroke-width="0.6"/>
                <line x1="30" y1="45" x2="78" y2="45" stroke="#c29258" stroke-width="0.6"/>
                <text x="54" y="31" fill="#9fb1c4" font-size="3.2" font-weight="bold" text-anchor="middle" letter-spacing="0.4">OUTPOST BOREALIS · TACTICAL OVERVIEW</text>
              </svg>

              ${locs.map(loc => {
                const on = loc.id === selId;
                return `
                  <button data-a="${actName}" data-v="${loc.id}" title="${esc(loc.name)}" style="position:absolute;left:${loc.mx}%;top:${loc.my}%;transform:translate(-50%,-50%);width:${on ? '42px' : '34px'};height:${on ? '42px' : '34px'};border-radius:50%;background:${on ? accent : 'rgba(15,21,29,0.72)'};border:3px solid ${on ? '#fff' : 'rgba(255,255,255,0.65)'};box-shadow:0 0 ${on ? '18px' : '6px'} ${on ? accent : 'rgba(0,0,0,0.8)'};cursor:pointer;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:11px;transition:0.15s">
                    ${on ? '✔' : ''}
                  </button>`;
              }).join('')}

              <div style="position:absolute;left:12px;bottom:10px;background:rgba(12,17,24,0.85);padding:6px 12px;border-left:3px solid ${accent};font-size:12px;font-weight:800;color:#fff;letter-spacing:1px">
                SELECTED: <span style="color:${accent}">${esc(selLoc.name.toUpperCase())}</span>
              </div>
            </div>
          </div>
        </div>`;
      return;
    }
    const P = portraits();
    const sideOps = this.ops.filter(o => o.side === tab);
    const roles = ['ALL', ...new Set(sideOps.map(o => o.role.toUpperCase()))];
    const filtered = this.roleFilter === 'ALL' ? sideOps : sideOps.filter(o => o.role.toUpperCase() === this.roleFilter);

    const activeName = this.previewOp && sideOps.some(o => o.name === this.previewOp)
      ? this.previewOp
      : (sideOps.some(o => o.name === me.op) ? me.op : sideOps[0]?.name);
    const hero = sideOps.find(o => o.name === activeName) || sideOps[0];

    const byHero = r.players.find(p => p.team === hero.side && p.op === hero.name);
    const isHeroMine = off ? hero.name === me.op : byHero?.id === n.id;
    const canPickHero = off || tab === me.team;
    const speed = hero.speed || 2;
    const armor = hero.armor || (4 - speed);

    this.pk.innerHTML = `
      <div class="op-stage">
        <div class="op-left">
          <div class="op-crumb">${esc(activeMap.name.toUpperCase())} · ${isAtk ? esc((ATK_SPAWN_OPTS.find(x => x.id === this.atkSpawn)?.name || '').toUpperCase()) : esc((DEF_SITE_OPTS.find(x => x.id === this.defSite)?.name || '').toUpperCase())} ${off ? '' : `· <b id="cdn" style="color:#f0b443">${this.cdn ?? ''}</b>S`}</div>
          ${this.renderStepper(2, tab)}
          <div class="op-header-row">
            <h1 class="op-bigtitle">${isAtk ? 'ATTACKERS' : 'DEFENDERS'}</h1>
            <button class="s-btn" style="width:auto;margin:0;padding:8px 14px" data-a="goto_loc">← CHANGE ${isAtk ? 'SPAWN' : 'SITE'}</button>
          </div>

          <div class="filter-strip">
            <span class="filter-lbl">FILTER BY</span>
            ${roles.map(rl => `<button data-a="filter" data-v="${esc(rl)}" class="${this.roleFilter === rl ? 'on' : ''}">${esc(rl)}</button>`).join('')}
          </div>

          ${this.perr ? `<div class="err-banner">${esc(this.perr)}</div>` : ''}

          <div class="op-grid">
            ${filtered.map(o => {
              const by = r.players.find(p => p.team === o.side && p.op === o.name);
              const isSel = o.name === hero.name;
              const isLocked = !off && by && by.id !== n.id;
              return `
                <div class="op-tile ${isSel ? 'sel' : ''} ${isLocked ? 'locked' : ''}" data-a="preview" data-v="${o.name}">
                  ${P[o.name]
                    ? `<img class="op-tile-img" src="${P[o.name]}">`
                    : `<div class="op-tile-av" style="background:#${o.color.toString(16).padStart(6, '0')}">${o.name[0]}</div>`
                  }
                  <div class="op-tile-badge"><span>${o.name.slice(0, 2)}</span></div>
                  <div class="op-tile-name">${esc(o.name)}</div>
                </div>`;
            }).join('')}
          </div>
        </div>

        <div class="op-right">
          <div class="op-hero-wrap">
            ${P[hero.name]
              ? `<img class="op-hero-img" src="${P[hero.name]}">`
              : `<div class="op-hero-av" style="background:#${hero.color.toString(16).padStart(6, '0')}">${hero.name[0]}</div>`
            }
          </div>

          <div>
            <h2 class="op-detail-title">${esc(hero.name)}</h2>
            <div class="op-gadget-sub">⚡ ${esc(hero.gadget)}</div>
            <p class="op-desc">${esc(hero.ability)}</p>

            <div class="op-stats-row">
              <div class="stat-col">DIFFICULTY
                <div class="pips"><span class="pip on"></span><span class="pip on"></span><span class="pip"></span></div>
              </div>
              <div class="stat-col">SPEED
                <div class="pips">${[1, 2, 3].map(i => `<span class="pip ${i <= speed ? 'on' : ''}"></span>`).join('')}</div>
              </div>
              <div class="stat-col">HEALTH
                <div class="pips">${[1, 2, 3].map(i => `<span class="pip ${i <= armor ? 'on' : ''}"></span>`).join('')}</div>
              </div>
            </div>

            <div class="op-spec-row">
              <span>SPECIALTIES:</span> ${esc(hero.role)} &nbsp;|&nbsp; <span>PRIMARY:</span> ${WMAP[hero.primary]?.name}
            </div>

            ${canPickHero
              ? (byHero && !isHeroMine
                  ? `<button class="op-deploy-btn" disabled>LOCKED BY ${esc(byHero.name)}</button>`
                  : `<button class="op-deploy-btn" data-a="pickop" data-v="${hero.name}">SELECT ${hero.name} → LOADOUT</button>`)
              : `<button class="op-deploy-btn" disabled>OPPOSING ROSTER</button>`
            }
          </div>
        </div>
      </div>`;
  }
  renderLoadout() {
    if (!this.ldOp) { this.ld.style.display = 'none'; return; }
    const o = this.ops.find(x => x.name === this.ldOp) || this.ops[0];
    const ld = this.getLoadout(o.name);
    this.ld.style.display = 'flex';

    const slots = [
      { idx: 0, key: 'primary', label: 'PRIMARY WEAPON', base: WMAP[o.primary], att: ld.primary },
      { idx: 1, key: 'secondary', label: 'SECONDARY WEAPON', base: WMAP[o.secondary], att: ld.secondary }
    ];
    const active = slots[this.ldSlot] || slots[0];
    const w = active.base;
    const att = active.att;
    const sightObj = SIGHT_OPTS.find(s => s.id === att.sight) || SIGHT_OPTS[0];
    const dispDmg = att.supp && !w.supp ? Math.round(w.dmg * 0.9) : w.dmg;

    const pImg = gunPreview(slots[0].base.cat, { id: slots[0].base.id, supp: slots[0].att.supp, sight: slots[0].att.sight, accent: o.color });
    const sImg = gunPreview(slots[1].base.cat, { id: slots[1].base.id, supp: slots[1].att.supp, sight: slots[1].att.sight, accent: o.color });
    const heroGunImg = this.ldSlot === 0 ? pImg : sImg;

    const sideUtils = Object.values(UTIL_DEFS).filter(u => u.side === o.side);
    const chosenUtil = UTIL_DEFS[ld.util] || sideUtils[0];
    const isAtk = o.side === 'ATK';
    const chosenLoc = isAtk
      ? (ATK_SPAWN_OPTS.find(x => x.id === this.atkSpawn) || ATK_SPAWN_OPTS[0])
      : (DEF_SITE_OPTS.find(x => x.id === this.defSite) || DEF_SITE_OPTS[0]);

    let leftContent = '';
    if (this.ldSub === 'overview') {
      leftContent = `
        <div class="op-crumb">${isAtk ? 'ATTACKERS' : 'DEFENDERS'} · ${esc(chosenLoc.name.toUpperCase())} · ${esc(o.name)}</div>
        ${this.renderStepper(3, o.side)}
        <div class="op-header-row">
          <h1 class="op-bigtitle">LOADOUT</h1>
          <button class="s-btn" style="width:auto;margin:0;padding:8px 16px" data-a="ld_back">← OPERATORS</button>
        </div>

        ${slots.map((sl, i) => {
          const sInfo = SIGHT_OPTS.find(x => x.id === sl.att.sight) || SIGHT_OPTS[0];
          const img = i === 0 ? pImg : sImg;
          return `
            <div class="ld-sec">${sl.label}</div>
            <div class="ld-wep-card ${this.ldSlot === i ? 'sel' : ''}" data-a="ld_slot" data-v="${i}">
              <div class="ld-wep-main">
                <img class="ld-wep-preview" src="${img}">
                <div class="ld-wep-foot">
                  <span>${esc(sl.base.name)}</span>
                  <span style="color:#f0b443;font-size:11px">${esc(sInfo.name)} · ${sl.att.supp ? 'SUPPRESSOR' : 'FLASH HIDER'}</span>
                </div>
              </div>
              <div class="ld-att-col">
                <div class="ld-att-slot" title="Configure Sights" data-a="ld_att" data-slot="${i}" data-sub="sights">⊕</div>
                <div class="ld-att-slot" title="Configure Barrel" data-a="ld_att" data-slot="${i}" data-sub="barrel">══</div>
              </div>
            </div>`;
        }).join('')}

        <div class="ld-sec">SECONDARY UTILITY · KEY [4] (${chosenUtil.count}× ${chosenUtil.name})</div>
        <div class="sights-grid" style="grid-template-columns:repeat(${sideUtils.length},1fr);margin:6px 0 12px">
          ${sideUtils.map(u => `
            <div class="sight-tile ${ld.util === u.id ? 'sel' : ''}" style="min-height:74px" data-a="set_util" data-v="${u.id}">
              <div class="sight-lbl">${u.count}× ${u.name}</div>
              <div style="font-size:10px;color:#9eb0c4;margin:4px 0">${u.desc}</div>
              <span class="sight-radio"></span>
            </div>`).join('')}
        </div>`;
    } else if (this.ldSub === 'sights') {
      const availSights = w.cat === 'PST'
        ? SIGHT_OPTS.filter(s => s.id === 'iron' || s.id === 'reddot')
        : SIGHT_OPTS;
      leftContent = `
        <div class="op-crumb">${esc(o.name)} / ${esc(w.name)} / ATTACHMENTS</div>
        <div class="op-header-row">
          <h1 class="op-bigtitle">SIGHTS</h1>
          <button class="s-btn" style="width:auto;margin:0;padding:8px 16px" data-a="ld_back">← LOADOUT</button>
        </div>
        <div class="sights-grid">
          ${availSights.map(s => `
            <div class="sight-tile ${att.sight === s.id ? 'sel' : ''}" data-a="set_sight" data-v="${s.id}">
              <div class="sight-lbl">${s.name}</div>
              ${s.svg}
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="sight-radio"></span>
                <span style="font-size:10px;font-weight:800;color:#8c9bae">${s.zoom}</span>
              </div>
            </div>`).join('')}
        </div>
        <div class="s-row">
          <button class="s-btn" style="margin:0" data-a="ld_att" data-slot="${this.ldSlot}" data-sub="barrel">BARREL ATTACHMENTS →</button>
        </div>`;
    } else {
      leftContent = `
        <div class="op-crumb">${esc(o.name)} / ${esc(w.name)} / ATTACHMENTS</div>
        <div class="op-header-row">
          <h1 class="op-bigtitle">BARREL</h1>
          <button class="s-btn" style="width:auto;margin:0;padding:8px 16px" data-a="ld_back">← LOADOUT</button>
        </div>
        <div class="sights-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="sight-tile ${!att.supp ? 'sel' : ''}" data-a="set_supp" data-v="0">
            <div class="sight-lbl">FLASH HIDER / COMPENSATOR</div>
            <div style="font-size:12px;color:#b9c6d6;margin:10px 0">Standard muzzle brake. Full bullet velocity and 100% base damage (${w.dmg} DMG).</div>
            <span class="sight-radio"></span>
          </div>
          <div class="sight-tile ${att.supp ? 'sel' : ''}" data-a="set_supp" data-v="1">
            <div class="sight-lbl">SUPPRESSOR</div>
            <div style="font-size:12px;color:#b9c6d6;margin:10px 0">Suppresses gunshot report and eliminates muzzle flash (${Math.round(w.dmg * 0.9)} DMG).</div>
            <span class="sight-radio"></span>
          </div>
        </div>
        <div class="s-row">
          <button class="s-btn" style="margin:0" data-a="ld_att" data-slot="${this.ldSlot}" data-sub="sights">← SIGHTS</button>
        </div>`;
    }

    this.ld.innerHTML = `
      <div class="op-stage">
        <div class="op-left" style="overflow-y:auto;padding-right:6px">
          ${leftContent}
        </div>

        <div class="op-right">
          <div>
            <h2 class="op-detail-title">${esc(w.name)}</h2>
            <div class="op-gadget-sub">${CAT_LABEL[w.cat] || w.cat} · ${esc(sightObj.name)} (${sightObj.zoom})</div>
            <p class="op-desc">${isAtk ? 'Insertion' : 'Objective'}: <b style="color:#f0b443">${esc(chosenLoc.name.toUpperCase())}</b> · <b>${esc(sightObj.name)}</b> & <b>${chosenUtil.count}× ${chosenUtil.name}</b>.</p>
          </div>

          <div class="op-hero-wrap">
            <img class="ld-hero-gun" src="${heroGunImg}">
          </div>

          <div>
            <div class="wep-stat-grid">
              <div class="wep-stat-box"><small>DAMAGE</small><b>${dispDmg}${w.pellets > 1 ? ` ×${w.pellets}` : ''}</b></div>
              <div class="wep-stat-box"><small>FIRE RATE</small><b>${w.rpm} RPM</b></div>
              <div class="wep-stat-box"><small>OPTIC ZOOM</small><b>${sightObj.zoom}</b></div>
              <div class="wep-stat-box"><small>MAGAZINE</small><b>${w.mag}+1</b></div>
              <div class="wep-stat-box"><small>MAX CAPACITY</small><b>${w.res}</b></div>
              <div class="wep-stat-box"><small>RELOAD SPEED</small><b>${w.reload.toFixed(2)}s</b></div>
            </div>

            <button class="op-deploy-btn" data-a="deploy_ld">
              ${this.offlinePick ? `✔ READY · DEPLOY AT ${chosenLoc.name.toUpperCase()}` : `✔ READY (${chosenLoc.name.toUpperCase()})`}
            </button>
          </div>
        </div>
      </div>`;
  }
  over(m) {
    this.solo = false;
    this.soloStarted = false;
    this.msg = `MATCH COMPLETE — ${m.winner === 'ATK' ? 'ATTACKERS' : 'DEFENDERS'} VICTORY (${m.score.ATK} – ${m.score.DEF})`;
    this.view = 'lobby';
    this.render();
  }

  render() {
    const n = this.net;
    const navHome = n.room ? 'lobby' : 'main';
    const curMap = getMapInfo(this.mapId);
    let body = '';

    if (this.view === 'main') {
      body = `
        <div class="siege-grid">
          <div class="s-panel">
            <h3>Operation Map & Modes</h3>
            <div style="margin-bottom:10px;padding:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.14)">
              <div style="font-size:10px;font-weight:800;letter-spacing:1.5px;color:#f0b443;margin-bottom:4px">SELECTED MAP (${MAPS.length} AVAILABLE)</div>
              <select id="mapsel">
                ${MAPS.map(m => `<option value="${m.id}" ${m.id === curMap.id ? 'selected' : ''} ${!m.ready ? 'disabled' : ''}>${m.name.toUpperCase()} — ${m.region}</option>`).join('')}
              </select>
              <div style="font-size:11px;color:#8c9bae;margin-top:4px">${esc(curMap.desc)}</div>
            </div>

            <button class="s-btn" data-a="off"><span>Training Grounds</span><small>Locations → Operators → Loadout</small></button>
            <button class="s-btn atk" data-a="solo"><span>Tactical AI Match</span><small>5v5 Bots (Server)</small></button>
            <button class="s-btn def" data-a="quick"><span>Quick Match</span><small>5v5 Bomb · First to 3</small></button>
            <button class="s-btn" data-a="browse"><span>Custom Server Browser</span><small>View Open Lobbies</small></button>
          </div>
          <div class="s-panel">
            <h3>Operator Profile & Custom Squad</h3>
            <input id="name" placeholder="Callsign / Username" value="${esc(this.name)}">
            <input id="url" value="${esc(this.url || this.def())}" placeholder="Server URL (e.g. ws://localhost:3000)">
            <div class="s-row">
              <input id="code" placeholder="4-Letter Code" maxlength="4" style="text-transform:uppercase">
              <button class="s-btn" style="margin:6px 0;justify-content:center" data-a="join">Join Code</button>
            </div>
            <input id="pw" placeholder="Squad Password (Optional)">
            <label class="s-check"><input type="checkbox" id="priv"> Private Custom Squad</label>
            <button class="s-btn" data-a="create"><span>Create Custom Lobby</span><small>Host Match</small></button>
          </div>
        </div>`;
    } else if (this.view === 'settings') {
      const s = this.cb.settings;
      body = `
        <div class="siege-grid">
          <div class="s-panel">
            <h3>Gameplay & Video</h3>
            <label class="s-check">Mouse Sensitivity: <b>${s.sens}</b>
              <input type="range" id="s_sens" min="0.3" max="3" step="0.1" value="${s.sens}">
            </label>
            <label class="s-check">Master Audio: <b>${Math.round(s.vol * 100)}%</b>
              <input type="range" id="s_vol" min="0" max="1" step="0.05" value="${s.vol}">
            </label>
            <label class="s-check">Field of View: <b id="fovv">${s.fov}</b>°
              <input type="range" id="s_fov" min="60" max="110" step="1" value="${s.fov}">
            </label>
            <label class="s-check">Graphics Quality
              <select id="s_gfx">${['low', 'medium', 'high'].map(g => `<option value="${g}" ${g === s.gfx ? 'selected' : ''}>${g.toUpperCase()}</option>`).join('')}</select>
            </label>
            <label class="s-check">Lean Behavior
              <select id="s_lean">${['Hold', 'Toggle'].map(m => `<option ${(s.leanToggle ? 'Toggle' : 'Hold') === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
            </label>
            <div class="s-row" style="margin-top:10px">
              <button class="s-btn" data-a="resetbinds">Reset Keybinds</button>
              <button class="s-btn" data-a="full">Fullscreen</button>
            </div>
          </div>
          <div class="s-panel">
            <h3>Key Bindings (Click to Rebind · Esc Cancels)</h3>
            <div class="kb">
              ${ACTIONS.map(([a, d, l]) => `<span>${l}</span><button data-a="bind" data-v="${a}">${this.capture === a ? 'PRESS KEY…' : keyName(s.binds[a] || d)}</button>`).join('')}
            </div>
          </div>
        </div>`;
    } else if (this.view === 'browse') {
      body = `
        <div class="s-panel">
          <h3>Active Tactical Lobbies</h3>
          ${this.list.map(r => `
            <div class="p-slot">
              <span><b>${r.code}</b>${r.lock ? ' 🔒' : ''} · Host: ${esc(r.host || 'Unknown')} · <b>${r.count}/10</b> · ${r.status.toUpperCase()}</span>
              ${r.status === 'waiting' && r.count < 10 ? `<button class="s-btn" style="width:auto;margin:0;padding:6px 14px" data-a="jn" data-c="${r.code}" ${r.lock ? 'data-l="1"' : ''}>Join Squad</button>` : ''}
            </div>`).join('') || '<p style="color:#8b99ab">No public lobbies found. Create a custom lobby or start Quick Match.</p>'}
          <div class="s-row" style="margin-top:12px">
            <button class="s-btn" data-a="browse">Refresh List</button>
            <button class="s-btn" data-a="menu">← Back</button>
          </div>
        </div>`;
    } else {
      const r = n.room, me = n.me;
      if (!r || !me) return;
      const host = r.host === n.id;
      const op = this.ops.find(o => o.name === me.op);
      const lobbyMap = getMapInfo(r.map || this.mapId);
      body = `
        <div class="lobby-meta">
          <span>SQUAD CODE: <b style="color:#f0b443">${r.code}</b> ${r.priv ? '🔒 PRIVATE' : '🌐 PUBLIC'}</span>
          <span>MAP: <b>${esc(lobbyMap.name.toUpperCase())}</b> · MODE: <b>BOMB (FIRST TO 3)</b></span>
          <span>STATUS: <b>${r.status.toUpperCase()}</b></span>
        </div>
        <div class="teams-wrap">
          ${['ATK', 'DEF'].map(t => `
            <div class="team-col ${t}">
              <div class="team-hdr">
                <span>${t === 'ATK' ? 'ATTACKERS (BLUE)' : 'DEFENDERS (ORANGE)'}</span>
                <span>${r.players.filter(p => p.team === t).length} / 5</span>
              </div>
              ${r.players.filter(p => p.team === t).map(p => `
                <div class="p-slot">
                  <span>● <b>${esc(p.name)}</b>${p.id === r.host ? ' ★' : ''}${p.conn ? '' : ' (DC)'} · ${p.op}</span>
                  <span>${p.ready ? '<b style="color:#5ce68a">✔ READY</b>' : ''}${host && p.id !== n.id ? `<a data-a="kick" data-v="${p.id}">Kick</a>` : ''}</span>
                </div>`).join('')}
              <button class="s-btn ${t.toLowerCase()}" style="margin-top:10px" data-a="team" data-v="${t}">Switch to ${t === 'ATK' ? 'Attackers' : 'Defenders'}</button>
            </div>`).join('')}
        </div>
        <div class="s-panel">
          <h3>Operator Loadout & Match Controls</h3>
          <div class="s-row">
            <select id="op" style="flex:1">
              ${this.ops.filter(o => o.side === me.team).map(o => {
                const tk = r.players.some(p => p.team === me.team && p.op === o.name && p.id !== n.id);
                return `<option ${tk ? 'disabled' : ''} ${o.name === me.op ? 'selected' : ''}>${o.name}${tk ? ' (Locked)' : ''}</option>`;
              }).join('')}
            </select>
            ${host && !n.inMatch ? `
              <select id="mapsel" style="width:190px">
                ${MAPS.map(m => `<option value="${m.id}" ${m.id === lobbyMap.id ? 'selected' : ''} ${!m.ready ? 'disabled' : ''}>Map: ${m.name}</option>`).join('')}
              </select>
              <label class="s-check" style="white-space:nowrap"><input type="checkbox" id="bots" ${r.bots ? 'checked' : ''}> AI Bots</label>
              <select id="diff" style="width:120px">${['easy', 'normal', 'hard'].map(d => `<option ${d === r.diff ? 'selected' : ''}>${d}</option>`).join('')}</select>
            ` : ''}
          </div>
          <p style="font-size:12px;color:#b9c6d6;margin:8px 0 12px"><b style="color:#f0b443">${op.role}</b> — ${op.gadget}: ${op.ability}</p>
          <div class="s-row">
            ${n.inMatch
              ? '<button class="s-btn" data-a="resume">Resume Operation</button>'
              : `<button class="s-btn" data-a="ready">${me.ready ? 'Unready' : 'Ready Up'}</button>${host ? '<button class="s-btn atk" data-a="start">Launch Match</button>' : ''}`
            }
            <button class="s-btn def" data-a="leave">${n.inMatch ? 'Leave Match' : 'Leave Lobby'}</button>
          </div>
        </div>`;
    }

    this.el.innerHTML = `
      <div class="siege-shell">
        <div class="siege-topbar">
          <div class="siege-brand">
            <span class="siege-badge">TACTICAL OPS</span>
            <h1>OPERATION BOREALIS</h1>
          </div>
          <div class="siege-nav">
            <button class="${this.view === navHome ? 'active' : ''}" data-a="menu">${n.room ? 'Lobby' : 'Play'}</button>
            <button data-a="off">Operators</button>
            <button class="${this.view === 'settings' ? 'active' : ''}" data-a="settings">Options</button>
          </div>
        </div>
        <div class="siege-body">
          ${this.msg ? `<div class="err-banner">${esc(this.msg)}</div>` : ''}
          ${body}
        </div>
      </div>`;
  }
}
