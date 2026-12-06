const UPGRADES = [
  { k: "speed", n: "Световой шаг", d: "+7% скорости полёта", max: 5, base: 35, ic: "➤" },
  { k: "magnet", n: "Магнит искр", d: "+14 к радиусу сбора", max: 5, base: 30, ic: "◎" },
  { k: "cap", n: "Световой мешок", d: "+45 к запасу энергии", max: 5, base: 40, ic: "⬢" },
  { k: "pulse", n: "Отдача", d: "+18% силы импульса", max: 4, base: 45, ic: "✦" },
  { k: "flow", n: "Поток", d: "+20% скорости вливания", max: 5, base: 50, ic: "≋" },
  { k: "core", n: "Тёплое ядро", d: "+25 жара, быстрее regen", max: 4, base: 45, ic: "❤" },
  { k: "halo", n: "Ореол", d: "+90 к радиусу света", max: 4, base: 35, ic: "☀" },
  { k: "luck", n: "Резонанс удачи", d: "+12% шанс двойной искры", max: 4, base: 55, ic: "✧" }
];
const EMOTES = ["❤️", "✨", "😂", "👋"];
const RANK_T = [60, 200, 500, 1200, 2500];
const PALETTE = ["#ffb703", "#9dff3f", "#3fd8ff", "#ff4fd8", "#ff5470", "#b18cff", "#5dff9d", "#6ea8ff"];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (x1, y1, x2, y2) => Math.hypot(num(x2, 0) - num(x1, 0), num(y2, 0) - num(y1, 0));
const rankOf = d => RANK_T.filter(t => num(d, 0) >= t).length;
const rgbCache = new Map();
function hexRgb(h) { let v = rgbCache.get(h); if (!v) { v = [parseInt(h.slice(1, 3), 16) || 0, parseInt(h.slice(3, 5), 16) || 0, parseInt(h.slice(5, 7), 16) || 0]; rgbCache.set(h, v); } return v; }
const rgba = (h, a) => { const c = hexRgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + clamp(num(a, 1), 0, 1) + ")"; };
const glowCache = new Map();
function glowSprite(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, rgba(color, .85)); rg.addColorStop(.25, rgba(color, .38)); rg.addColorStop(.6, rgba(color, .12)); rg.addColorStop(1, rgba(color, 0));
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  glowCache.set(color, c); return c;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const fin = v => typeof v === "number" && isFinite(v);

class Game {
  constructor() {
    this.cv = document.getElementById("field"); this.cx = this.cv.getContext("2d");
    this.rd = document.getElementById("radar"); this.rdx = this.rd.getContext("2d");
    this.lightCv = document.createElement("canvas"); this.lgx = this.lightCv.getContext("2d");
    this.net = null; this.profile = null; this.room = "main"; this.mode = "solo";
    this.attractMode = true;
    this.players = new Map(); this.rosterMeta = new Map(); this.rosterArr = []; this.firstRoster = true;
    this.st = this.freshState();
    this.self = null; this.ready = false; this.bootstrapped = false;
    this.upg = {}; this.spent = 0; this.loadUpgrades();
    this.cam = { x: 512, y: 512, zoom: .85, tz: .85, shake: 0 };
    this.particles = []; this.pulses = []; this.beams = []; this.pings = []; this.floaters = []; this.warps = [];
    this.keys = new Set(); this.feedHeld = false; this.feedAcc = 0;
    this.pulseAt = 0; this.giftAt = 0; this.emoteAt = 0; this.pingAt = 0; this.travelAt = 0; this.hurtAt = 0;
    this.moveAcc = 0; this.hudAcc = 0; this.rdAcc = 0; this.trailAcc = 0; this.snapAcc = 0; this.flushAcc = 0; this.saveAcc = 0; this.pruneAcc = 0;
    this.dirtyBeacons = new Set(); this.known = new Map(); this.beaconRows = new Map();
    this.buffs = []; this.radarRange = 2400; this.hitFlash = 0; this.biomeTint = [157, 255, 63];
    this.quality = Store.get("nm-particles", "high") === "low" ? "low" : "high";
    this.glowOn = Store.get("nm-glow", "1") !== "0";
    this.shakeOn = Store.get("nm-shake", "1") !== "0";
    this.errSeen = new Set(); this.errAt = 0;
    this.joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
    this.coarse = window.matchMedia ? matchMedia("(pointer:coarse)").matches : false;
    if (this.coarse) document.body.classList.add("touch");
    this.stars = []; for (let i = 0; i < 130; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: rand(.5, 1.6), ph: rand(0, 7) });
    this.bindDom(); this.bindInput(); this.resize();
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("blur", () => this.releaseKeys());
    window.addEventListener("pagehide", () => this.persist());
    window.addEventListener("beforeunload", () => this.persist());
    document.addEventListener("visibilitychange", () => { if (document.hidden) { this.releaseKeys(); this.persist(); AudioEngine.suspend(); } else AudioEngine.resume(); });
    this.last = performance.now();
    this.hbTimer = setInterval(() => { try { if (this.net && !this.attractMode) this.net.send({ t: "hb" }); } catch (e) {} }, 20000);
    requestAnimationFrame(t => this.frame(t));
  }

  freshState() { return { picked: new Map(), relics: new Map(), beacons: new Map([["0:0", { e: 100, lit: true, contrib: {} }]]), stuns: new Map(), night: 1, litCount: 0 }; }
  releaseKeys() { this.keys.clear(); this.feedHeld = false; this.joy.active = false; this.joy.dx = this.joy.dy = 0; if (this.el) { this.el.joyBase.hidden = true; this.el.tFeed.classList.remove("on"); } }
  loadUpgrades() {
    const raw = Store.json("nm-upg", {});
    UPGRADES.forEach(u => { this.upg[u.k] = clamp(int(raw[u.k], 0), 0, u.max); });
    this.spent = Math.max(0, int(Store.get("nm-spent", "0"), 0));
  }
  saveUpgrades() { Store.setJson("nm-upg", this.upg); Store.set("nm-spent", String(this.spent)); }

  onError(where, e) {
    const key = where + ":" + (e && e.message || e);
    if (!this.errSeen.has(key)) { this.errSeen.add(key); console.error("[meadow]", where, e); }
    const now = Date.now();
    if (now - this.errAt > 15000) { this.errAt = now; this.toast("Луг споткнулся, но держится — играем дальше", "warn"); }
  }

  bindDom() {
    const $ = id => document.getElementById(id);
    this.el = {
      nightNum: $("nightNum"), litCount: $("litCount"), biomeName: $("biomeName"), coordText: $("coordText"),
      pCount: $("pCount"), netDot: $("netDot"), netLabel: $("netLabel"), rosterList: $("rosterList"), roster: $("roster"),
      rightDock: $("rightDock"), beaconList: $("beaconList"), upgList: $("upgList"), upgSpent: $("upgSpent"),
      toasts: $("toasts"), chatLog: $("chatLog"), chatForm: $("chatForm"), chatInput: $("chatInput"),
      heatFill: $("heatFill"), heatNum: $("heatNum"), energyNum: $("energyNum"), energyCap: $("energyCap"), delNum: $("delNum"),
      ctxHint: $("ctxHint"), buffRow: $("buffRow"), pulseBtn: $("pulseBtn"), pulseRing: $("pulseRing"), pulseCd: $("pulseCd"),
      veil: $("veil"), deathOverlay: $("deathOverlay"), deathCount: $("deathCount"), respawnBtn: $("respawnBtn"),
      nightBanner: $("nightBanner"), nightTitle: $("nightTitle"), nightText: $("nightText"),
      joyBase: $("joyBase"), joyKnob: $("joyKnob"), tPulse: $("tPulse"), tFeed: $("tFeed"), tGift: $("tGift"),
      radarScale: $("radarScale"), upgToggle: $("upgToggle"), rosterToggle: $("rosterToggle"), helpOverlay: $("helpOverlay")
    };
    this.rosterRows = new Map();
    this.renderUpgrades();
    this.renderBeacons();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality === "low" ? 1.5 : 2);
    this.cw = Math.max(320, window.innerWidth); this.ch = Math.max(240, window.innerHeight);
    this.cv.width = Math.round(this.cw * this.dpr); this.cv.height = Math.round(this.ch * this.dpr);
    this.lw = Math.max(2, Math.round(this.cw / 2)); this.lh = Math.max(2, Math.round(this.ch / 2));
    this.lightCv.width = this.lw; this.lightCv.height = this.lh;
    const r = this.rd.getBoundingClientRect();
    this.rw = Math.max(80, r.width || 240); this.rh = Math.max(60, r.height || 172);
    this.rd.width = Math.round(this.rw * this.dpr); this.rd.height = Math.round(this.rh * this.dpr);
    const v = document.createElement("canvas"); v.width = v.height = 512;
    const vg = v.getContext("2d");
    const rg = vg.createRadialGradient(256, 256, 130, 256, 256, 360);
    rg.addColorStop(0, "rgba(5,4,26,0)"); rg.addColorStop(1, "rgba(5,4,26,.6)");
    vg.fillStyle = rg; vg.fillRect(0, 0, 512, 512);
    this.vignette = v;
  }

  bindInput() {
    const $ = id => document.getElementById(id);
    window.addEventListener("keydown", e => {
      const tag = (e.target && e.target.tagName || "").toLowerCase();
      const k = String(e.key || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") { if (k === "escape") this.closeChat(); return; }
      if (document.body.classList.contains("in-lobby")) return;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "enter") { e.preventDefault(); this.openChat(); return; }
      if (k === "escape") {
        if (!this.el.chatForm.hidden) this.closeChat();
        else if (!this.el.helpOverlay.hidden) this.el.helpOverlay.hidden = true;
        else if (!$("settings").hidden) $("settings").hidden = true;
        return;
      }
      if (k === "m") { $("soundBtn").click(); return; }
      if (k === "h" || k === "р") { this.el.helpOverlay.hidden = !this.el.helpOverlay.hidden; return; }
      if (k === "u" || k === "г") { this.el.upgToggle.click(); return; }
      if (k === "t" || k === "е") { this.el.rosterToggle.click(); return; }
      if (k === "f" || k === "а") { this.travelNearest(); return; }
      this.keys.add(k);
      if (k === " ") this.tryPulse();
      if (k === "q" || k === "й") this.tryGift();
      if (k === "e" || k === "у") this.feedHeld = true;
      if (["1", "2", "3", "4"].includes(k)) this.tryEmote(parseInt(k) - 1);
    });
    window.addEventListener("keyup", e => { const k = String(e.key || "").toLowerCase(); this.keys.delete(k); if (k === "e" || k === "у") this.feedHeld = false; });
    this.cv.addEventListener("wheel", e => { e.preventDefault(); this.cam.tz = clamp(this.cam.tz * Math.exp(-num(e.deltaY, 0) * .0012), .5, 1.6); }, { passive: false });
    this.cv.addEventListener("contextmenu", e => e.preventDefault());
    this.cv.addEventListener("pointerdown", e => {
      if (!this.coarse || this.attractMode) return;
      if (e.clientX < this.cw * .55 && !this.joy.active) {
        this.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
        this.el.joyBase.hidden = false;
        this.el.joyBase.style.left = e.clientX + "px"; this.el.joyBase.style.top = e.clientY + "px";
        try { this.cv.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    this.cv.addEventListener("pointermove", e => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy), m = 52;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      this.joy.dx = dx / m; this.joy.dy = dy / m;
      this.el.joyKnob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
    });
    const joyEnd = e => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        this.joy.active = false; this.joy.dx = this.joy.dy = 0;
        this.el.joyBase.hidden = true; this.el.joyKnob.style.transform = "translate(-50%,-50%)";
      }
    };
    this.cv.addEventListener("pointerup", joyEnd); this.cv.addEventListener("pointercancel", joyEnd);
    this.el.pulseBtn.addEventListener("click", () => this.tryPulse());
    this.el.tPulse.addEventListener("pointerdown", e => { e.preventDefault(); this.tryPulse(); });
    this.el.tFeed.addEventListener("pointerdown", e => { e.preventDefault(); this.feedHeld = true; this.el.tFeed.classList.add("on"); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => this.el.tFeed.addEventListener(ev, () => { this.feedHeld = false; this.el.tFeed.classList.remove("on"); }));
    this.el.tGift.addEventListener("pointerdown", e => { e.preventDefault(); this.tryGift(); });
    document.querySelectorAll(".t-emotes button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); this.tryEmote(parseInt(b.dataset.k)); }));
    this.rd.addEventListener("pointerdown", e => {
      if (this.attractMode || !this.ready || !this.self) return;
      const r = this.rd.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = this.self.x + ((e.clientX - r.left) / r.width - .5) * this.radarRange * 2;
      const y = this.self.y + ((e.clientY - r.top) / r.height - .5) * this.radarRange * 2 * (this.rh / this.rw);
      const now = Date.now();
      if (now - this.pingAt < 1500) return;
      this.pingAt = now;
      this.net.send({ t: "ping", x: Math.round(x), y: Math.round(y) });
    });
    $("radarZoomIn").addEventListener("click", () => this.setRadar(this.radarRange / 1.6));
    $("radarZoomOut").addEventListener("click", () => this.setRadar(this.radarRange * 1.6));
    $("radarHome").addEventListener("click", () => this.goHome());
    $("chatOpen").addEventListener("click", () => this.openChat());
    this.el.chatForm.addEventListener("submit", e => {
      e.preventDefault();
      const text = this.el.chatInput.value.trim().slice(0, 120);
      if (text && this.net) this.net.send({ t: "chat", text });
      this.closeChat();
    });
    this.el.respawnBtn.addEventListener("click", () => this.respawn());
    $("helpClose").addEventListener("click", () => { this.el.helpOverlay.hidden = true; });
    this.el.helpOverlay.addEventListener("click", e => { if (e.target === this.el.helpOverlay) this.el.helpOverlay.hidden = true; });
    $("upgReset").addEventListener("click", () => this.resetUpgrades());
  }

  setRadar(v) { this.radarRange = clamp(num(v, 2400), 900, 6000); this.el.radarScale.textContent = (this.radarRange / 1000).toFixed(1) + "к"; AudioEngine.click(); }
  openChat() { this.el.chatForm.hidden = false; this.el.chatInput.focus(); this.keys.clear(); this.feedHeld = false; }
  closeChat() { this.el.chatForm.hidden = true; this.el.chatInput.value = ""; this.el.chatInput.blur(); }

  stats() {
    const u = this.upg;
    const vortex = this.buffActive(0), surge = this.buffActive(2);
    return {
      speed: 280 * (1 + .07 * u.speed),
      pickR: (34 + 14 * u.magnet) * (vortex ? 3 : 1),
      capE: 120 + 45 * u.cap,
      pulseR: 260 * (1 + .18 * u.pulse),
      pulseF: 420 * (1 + .18 * u.pulse),
      collectR: 150 * (1 + .18 * u.pulse),
      feedA: 9 * (1 + .2 * u.flow) * (surge ? 2 : 1),
      maxHeat: 100 + 25 * u.core,
      regen: 2.5 + .8 * u.core,
      lightR: 300 + 90 * u.halo,
      luck: .12 * u.luck,
      surge
    };
  }
  buffActive(kind) { const now = Date.now(); return this.buffs.some(b => b.kind === kind && b.until > now); }
  upgCost(u, lvl) { return Math.round(u.base * Math.pow(1.75, lvl)); }

  renderUpgrades() {
    this.el.upgList.innerHTML = "";
    this.upgRows = new Map();
    UPGRADES.forEach(u => {
      const li = document.createElement("li");
      const ic = document.createElement("div"); ic.className = "ic"; ic.textContent = u.ic;
      const mid = document.createElement("div");
      const nm = document.createElement("div"); nm.className = "nm"; nm.textContent = u.n;
      const ds = document.createElement("div"); ds.className = "ds"; ds.textContent = u.d;
      const pips = document.createElement("div"); pips.className = "pips";
      for (let i = 0; i < u.max; i++) pips.append(document.createElement("i"));
      mid.append(nm, ds, pips);
      const btn = document.createElement("button"); btn.type = "button";
      btn.addEventListener("click", () => this.buyUpgrade(u.k));
      li.append(ic, mid, btn);
      this.el.upgList.append(li);
      this.upgRows.set(u.k, { li, btn, pips });
    });
    this.syncUpgradeButtons();
  }
  syncUpgradeButtons() {
    const e = this.self ? this.self.e : 0;
    UPGRADES.forEach(u => {
      const row = this.upgRows && this.upgRows.get(u.k); if (!row) return;
      const lvl = this.upg[u.k], maxed = lvl >= u.max, cost = this.upgCost(u, lvl);
      const label = maxed ? "МАКС" : cost + "⚡";
      if (row.btn.textContent !== label) row.btn.textContent = label;
      const dis = maxed || e < cost || !this.ready;
      if (row.btn.disabled !== dis) row.btn.disabled = dis;
      row.li.classList.toggle("can", !maxed && e >= cost);
      row.li.classList.toggle("max", maxed);
      Array.from(row.pips.children).forEach((p, i) => { const on = i < lvl; if (p.className !== (on ? "on" : "")) p.className = on ? "on" : ""; });
    });
    if (this.el.upgSpent.textContent !== String(this.spent)) this.el.upgSpent.textContent = this.spent;
  }
  buyUpgrade(k) {
    if (!this.self || !this.ready) { AudioEngine.deny(); return; }
    const u = UPGRADES.find(x => x.k === k); if (!u) return;
    const lvl = this.upg[k];
    if (lvl >= u.max) { AudioEngine.deny(); return; }
    const cost = this.upgCost(u, lvl);
    if (this.self.e < cost) { AudioEngine.deny(); this.toast("Не хватает " + Math.ceil(cost - this.self.e) + "⚡", "warn"); return; }
    this.self.e -= cost; this.spent += cost; this.upg[k] = lvl + 1;
    this.saveUpgrades();
    if (k === "core") this.self.h = Math.min(this.stats().maxHeat, this.self.h + 25);
    this.floater(this.self.x, this.self.y - 34, u.n + " " + (lvl + 1), "#c6ff6b");
    this.burst(this.self.x, this.self.y, "#9dff3f", 22, 170);
    this.toast(u.n + " → уровень " + (lvl + 1), "good");
    AudioEngine.upgrade();
    this.syncUpgradeButtons();
    this.persist();
  }
  resetUpgrades() {
    if (!this.spent) { AudioEngine.deny(); this.toast("Пока нечего сбрасывать", "warn"); return; }
    const back = Math.round(this.spent * .7);
    UPGRADES.forEach(u => this.upg[u.k] = 0);
    this.spent = 0; this.saveUpgrades();
    if (this.self) {
      this.self.e = Math.min(this.stats().capE, this.self.e + back);
      this.self.h = Math.min(this.stats().maxHeat, this.self.h);
      this.floater(this.self.x, this.self.y - 34, "+" + back + "⚡ возврат", "#ffd166");
    }
    this.toast("Апгрейды сброшены, возвращено " + back + "⚡", "info");
    AudioEngine.gift();
    this.syncUpgradeButtons();
    this.persist();
  }

  attract() {
    this.persist();
    this.attractMode = true; this.net = null; this.ready = false;
    this.players.clear(); this.self = null;
    this.particles.length = 0; this.pulses.length = 0; this.beams.length = 0; this.pings.length = 0; this.floaters.length = 0; this.warps.length = 0;
    this.cam.x = 512; this.cam.y = 512; this.cam.tz = .85;
    this.el.deathOverlay.hidden = true; this.el.nightBanner.hidden = true; this.el.veil.hidden = true;
    document.body.classList.add("in-lobby");
  }

  begin(net, profile, meta) {
    this.net = net; this.profile = profile;
    this.room = (meta && meta.room) || "main";
    this.mode = (meta && meta.mode) || "solo";
    this.attractMode = false;
    this.players.clear(); this.rosterMeta.clear(); this.rosterArr = []; this.firstRoster = true;
    this.st = this.freshState();
    this.known.clear(); this.dirtyBeacons.clear(); this.buffs = [];
    this.beaconRows.forEach(r => r.li.remove()); this.beaconRows.clear();
    this.particles.length = 0; this.pulses.length = 0; this.beams.length = 0; this.pings.length = 0; this.floaters.length = 0; this.warps.length = 0;
    this.ready = false; this.bootstrapped = false;
    this.loadUpgrades();
    const S = this.stats();
    this.self = {
      id: net.selfId, name: profile.name, color: profile.color,
      x: 512 + rand(-160, 160), y: 620 + rand(-120, 120), vx: 0, vy: 0,
      e: 0, h: S.maxHeat, delivered: 0, collected: 0, deaths: 0, travels: 0, playMs: 0,
      s: false, dead: false, deadUntil: 0, trail: [], bubble: null, emote: null, feedUntil: 0, phase: rand(0, 7)
    };
    const save = Save.read(this.room);
    let restored = false;
    if (save) {
      const s = save.self || {};
      this.self.x = clamp(num(s.x, this.self.x), -1e6, 1e6);
      this.self.y = clamp(num(s.y, this.self.y), -1e6, 1e6);
      this.self.e = clamp(num(s.e, 0), 0, S.capE);
      this.self.h = clamp(num(s.h, S.maxHeat), 1, S.maxHeat);
      this.self.delivered = Math.max(0, int(s.delivered, 0));
      this.self.collected = Math.max(0, int(s.collected, 0));
      this.self.deaths = Math.max(0, int(s.deaths, 0));
      this.self.travels = Math.max(0, int(s.travels, 0));
      this.self.playMs = Math.max(0, num(s.playMs, 0));
      (Array.isArray(save.buffs) ? save.buffs : []).forEach(b => { if (b && RELICS[b.kind] && num(b.until, 0) > Date.now()) this.buffs.push({ kind: int(b.kind, 0), until: num(b.until, 0) }); });
      if (this.mode === "solo" && save.world) {
        const w = save.world;
        this.st.night = clamp(int(w.night, 1), 1, 99);
        this.st.litCount = Math.max(0, int(w.lit, 0));
        (Array.isArray(w.beacons) ? w.beacons : []).forEach(r => {
          if (!Array.isArray(r) || !ID_RE.test(String(r[0]))) return;
          const s2 = this.beaconState(String(r[0]));
          s2.e = Math.max(0, num(r[1], 0)); s2.lit = !!r[2];
        });
        const now = Date.now();
        (Array.isArray(w.picked) ? w.picked : []).forEach(r => { if (Array.isArray(r) && num(r[1], 0) > now) this.st.picked.set(String(r[0]), num(r[1], 0)); });
        (Array.isArray(w.relics) ? w.relics : []).forEach(r => { if (Array.isArray(r) && num(r[1], 0) > now) this.st.relics.set(String(r[0]), num(r[1], 0)); });
      }
      restored = true;
    }
    this.cam.x = this.self.x; this.cam.y = this.self.y; this.cam.tz = 1; this.cam.zoom = 1;
    this.el.chatLog.innerHTML = ""; this.el.deathOverlay.hidden = true; this.el.nightBanner.hidden = true;
    this.el.veil.hidden = this.mode !== "supabase";
    this.rosterRows.clear(); this.el.rosterList.innerHTML = "";
    document.body.classList.remove("in-lobby");
    this.sysMsg("Добро пожаловать на луг, " + profile.name + " ✦");
    if (restored) this.toast("Прогресс восстановлен: ★" + this.self.delivered + " · ⚡" + Math.floor(this.self.e) + " · Ночь " + this.st.night, "good");
    else this.sysMsg("Домашний маяк уже горит — жми F, чтобы вернуться к нему.");
    net.on("roster", a => { if (net === this.net) this.onRoster(a); });
    net.on("msg", (f, m) => { if (net === this.net) this.onMsg(f, m); });
    net.on("status", s => { if (net === this.net) this.onStatus(s); });
    net.on("seed", s => { if (net === this.net) World.setSeed(s); });
    net.on("fatal", () => { if (net === this.net && window.MeadowMain) window.MeadowMain.fallbackSolo(); });
    this.renderUpgrades();
    this.markReady();
    this.persist();
  }

  markReady() { this.ready = true; this.el.veil.hidden = true; this.syncUpgradeButtons(); this.renderBeacons(); }

  persist() {
    if (!this.self || this.attractMode) return;
    const s = this.self, now = Date.now();
    const beacons = [], picked = [], relics = [];
    for (const [id, b] of this.st.beacons) { if (beacons.length >= 200) break; if (b.e > 0 || b.lit) beacons.push([id, Math.round(b.e), b.lit ? 1 : 0]); }
    for (const [id, u] of this.st.picked) { if (picked.length >= 300) break; if (u > now) picked.push([id, u]); }
    for (const [id, u] of this.st.relics) { if (relics.length >= 120) break; if (u > now) relics.push([id, u]); }
    Save.write(this.room, {
      v: SAVE_VER, room: this.room, at: now, mode: this.mode,
      profile: { name: s.name, color: s.color },
      self: { x: Math.round(s.x), y: Math.round(s.y), e: Math.round(s.e), h: Math.round(s.h), delivered: s.delivered, collected: s.collected, deaths: s.deaths, travels: s.travels, playMs: Math.round(s.playMs) },
      upg: this.upg, spent: this.spent,
      buffs: this.buffs.filter(b => b.until > now),
      world: { night: this.st.night, lit: this.st.litCount, beacons, picked, relics }
    });
    this.saveUpgrades();
  }
  wipeProgress() {
    Save.clear(this.room);
    UPGRADES.forEach(u => this.upg[u.k] = 0);
    this.spent = 0; this.saveUpgrades();
    this.st = this.freshState();
    this.buffs = [];
    this.beaconRows.forEach(r => r.li.remove()); this.beaconRows.clear();
    if (this.self) {
      const S = this.stats();
      this.self.x = 512 + rand(-140, 140); this.self.y = 620; this.self.vx = this.self.vy = 0;
      this.self.e = 0; this.self.h = S.maxHeat; this.self.delivered = 0; this.self.collected = 0;
      this.self.deaths = 0; this.self.travels = 0; this.self.playMs = 0; this.self.dead = false;
      this.cam.x = this.self.x; this.cam.y = this.self.y;
      this.el.deathOverlay.hidden = true;
    }
    this.syncUpgradeButtons(); this.renderBeacons();
    this.toast("Прогресс сброшен — новый светляк", "info");
    this.sysMsg("Прогресс сброшен. Домашний маяк всё ещё горит.");
    this.persist();
  }

  onStatus(st) {
    const labels = { online: window.MeadowMain ? window.MeadowMain.modeLabel : "Онлайн", connecting: "Подключаемся…", reconnect: "Переподключение…", solo: "Соло-луг", error: "Обрыв связи" };
    this.el.netLabel.textContent = labels[st] || st;
    this.el.netDot.className = st === "online" ? "online" : st === "solo" ? "solo" : st === "connecting" ? "connecting" : st === "reconnect" ? "reconnect" : "error";
    if (st === "reconnect") this.toast("Связь дрогнула — переподключаемся…", "warn");
    if (st === "online" && this.net && this.net.selfId && this.self) this.self.id = this.net.selfId;
  }

  onRoster(arr) {
    if (!Array.isArray(arr)) return;
    const prev = new Set(this.rosterMeta.keys());
    const meta = new Map();
    arr.forEach(p => { if (p && p.id) meta.set(String(p.id), { id: String(p.id), name: String(p.name || "Светляк").slice(0, 16), color: /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : "#b18cff" }); });
    if (!this.firstRoster) {
      meta.forEach((p, id) => { if (!prev.has(id) && id !== this.net.selfId) { this.sysMsg("✦ " + p.name + " залетел на луг"); AudioEngine.join(); } });
      prev.forEach(id => { if (!meta.has(id)) { const m = this.rosterMeta.get(id); this.sysMsg((m ? m.name : "Светляк") + " улетел с луга"); AudioEngine.leave(); this.players.delete(id); } });
    }
    this.firstRoster = false;
    this.rosterMeta = meta; this.rosterArr = Array.from(meta.values());
    for (const [id, p] of this.players) { const m = meta.get(id); if (m) { p.name = m.name; p.color = m.color; } }
    if (this.net.amHost()) {
      if (!this.bootstrapped) { this.bootstrapped = true; this.net.send(this.snapshot()); }
      meta.forEach((p, id) => { if (!prev.has(id) && id !== this.net.selfId) this.sendWelcome(id); });
    }
    this.rebuildRoster();
  }

  rebuildRoster() {
    this.el.rosterList.innerHTML = ""; this.rosterRows.clear();
    const hostId = this.net ? this.net.hostId : null;
    this.rosterArr.forEach(p => {
      const li = document.createElement("li");
      if (this.net && p.id === this.net.selfId) li.className = "me";
      const dot = document.createElement("i"); dot.style.setProperty("--c", p.color);
      const n = document.createElement("span"); n.className = "n"; n.textContent = p.name;
      li.append(dot, n);
      if (p.id === hostId) { const c = document.createElement("b"); c.className = "crown"; c.textContent = "♛"; li.append(c); }
      const e = document.createElement("span"); e.className = "e";
      const d = document.createElement("span"); d.className = "d";
      li.append(e, d);
      this.el.rosterList.append(li);
      this.rosterRows.set(p.id, { e, d });
    });
    this.el.pCount.textContent = this.rosterArr.length;
  }

  fromHost(f) { return f === "server" || (this.net && f === this.net.hostId); }

  onMsg(from, m) {
    if (!m || typeof m !== "object" || !this.self) return;
    const me = this.net.selfId, isMe = from === me;
    switch (m.t) {
      case "hello": if (this.net.amHost() && !isMe) this.sendWelcome(from); break;
      case "welcome": if (m.to === me) this.applySync(m.state); break;
      case "sync": if (this.fromHost(from) && !isMe) this.applySync(m); break;
      case "move": if (!isMe) this.applyMove(from, m); break;
      case "moves": if (Array.isArray(m.p)) m.p.forEach(r => { if (Array.isArray(r) && r[0] !== me) this.applyMove(r[0], { x: r[1], y: r[2], vx: r[3], vy: r[4], e: r[5], h: r[6], d: r[7], s: r[8] }); }); break;
      case "pick": {
        if (!this.net.amHost()) break;
        const id = String(m.id || "");
        const cur = this.st.picked.get(id);
        if (cur && cur > Date.now()) break;
        const s = World.sparkById(id); if (!s) break;
        const c = World.at(s.x, s.y);
        const msg = { t: "taken", id, by: from, v: 5 + BIOME_BONUS[c.biome] + (this.st.night - 1), until: Date.now() + 22000, x: s.x, y: s.y };
        this.applyTaken(msg); this.net.send(msg);
        break;
      }
      case "taken": if (this.fromHost(from)) this.applyTaken(m); break;
      case "relic": {
        if (!this.net.amHost()) break;
        const id = String(m.id || "");
        const cur = this.st.relics.get(id);
        if (cur && cur > Date.now()) break;
        const r = World.relicById(id); if (!r) break;
        const msg = { t: "relicTaken", id, by: from, kind: r.kind, until: Date.now() + 75000, x: r.x, y: r.y };
        this.applyRelic(msg); this.net.send(msg);
        break;
      }
      case "relicTaken": if (this.fromHost(from)) this.applyRelic(m); break;
      case "feed": {
        const id = String(m.b || "");
        const b = World.beaconById(id); if (!b) break;
        const state = this.beaconState(id);
        if (state.lit) break;
        const a = clamp(int(m.a, 0), 1, 80);
        const p = isMe ? this.self : this.players.get(from);
        if (p) p.feedUntil = performance.now() + 400;
        if (this.net.amHost()) {
          state.e = Math.min(this.beaconCap(b), state.e + a);
          state.contrib[from] = (state.contrib[from] || 0) + a;
          this.dirtyBeacons.add(id);
          if (state.e >= this.beaconCap(b)) this.lightBeacon(id, b);
        } else state.e = Math.min(this.beaconCap(b), state.e + a);
        break;
      }
      case "bstate": {
        if (!this.fromHost(from)) break;
        const id = String(m.b || ""); if (!ID_RE.test(id)) break;
        const s = this.beaconState(id);
        const e = num(m.e, 0);
        if (e > s.e) s.e = e;
        break;
      }
      case "lit": if (this.fromHost(from)) this.applyLit(m); break;
      case "night": if (this.fromHost(from)) this.applyNight(m); break;
      case "stun": {
        const id = String(m.id || ""); if (id.length > 40) break;
        const until = Math.min(num(m.until, 0), Date.now() + 8000);
        if (until > (this.st.stuns.get(id) || 0)) this.st.stuns.set(id, until);
        break;
      }
      case "chat": {
        const text = String(m.text || "").slice(0, 120); if (!text) break;
        const p = isMe ? this.self : this.players.get(from);
        const meta = this.rosterMeta.get(from) || {};
        const name = isMe ? this.self.name : (p ? p.name : meta.name || "Светляк");
        const color = isMe ? this.self.color : (p ? p.color : meta.color || "#a99ecf");
        if (p) p.bubble = { text, until: performance.now() + 4200 };
        this.chatMsg(name, color, text);
        if (isMe || (p && dist(p.x, p.y, this.self.x, this.self.y) < 800)) AudioEngine.chat();
        break;
      }
      case "emote": {
        const p = isMe ? this.self : this.players.get(from);
        if (p) p.emote = { k: clamp(int(m.k, 0), 0, 3), until: performance.now() + 1600 };
        AudioEngine.emote();
        break;
      }
      case "pulse": {
        const x = num(m.x, NaN), y = num(m.y, NaN); if (!fin(x) || !fin(y)) break;
        const r = clamp(num(m.r, 260), 100, 600), force = clamp(num(m.f, 420), 100, 1200);
        this.pulses.push({ x, y, t0: performance.now(), color: isMe ? this.self.color : ((this.players.get(from) || {}).color || "#ff4fd8"), r });
        const S = this.stats();
        if (isMe) {
          this.shake(4);
          this.eachChunkNear(x, y, S.collectR + 400, c => {
            c.sparks.forEach(s => { if (!s.pending && !this.sparkTaken(s.id) && dist(s.x, s.y, x, y) < S.collectR) { s.pending = true; this.net.send({ t: "pick", id: s.id }); } });
            c.shadows.forEach(sh => { const pos = World.shadowPos(sh, Date.now() / 1000); if (dist(pos.x, pos.y, x, y) < r) this.net.send({ t: "stun", id: sh.id, until: Date.now() + 4000 }); });
          });
          AudioEngine.pulse();
        } else {
          const d = dist(this.self.x, this.self.y, x, y);
          if (d < r && d > 1 && !this.self.dead) {
            const k = (1 - d / r) * force;
            this.self.vx += (this.self.x - x) / d * k; this.self.vy += (this.self.y - y) / d * k;
            this.shake(6 * (1 - d / r));
            this.burst(this.self.x, this.self.y, "#ff4fd8", 8, 120);
            AudioEngine.push();
          }
          if (d < 900) AudioEngine.pulse();
        }
        break;
      }
      case "gift": {
        const a = clamp(int(m.a, 0), 1, 60);
        const src = isMe ? this.self : this.players.get(from);
        const dst = m.to === me ? this.self : this.players.get(m.to);
        if (src && dst) {
          this.beams.push({ x1: src.x, y1: src.y, x2: dst.x, y2: dst.y, t0: performance.now(), color: src.color });
          this.burst(dst.x, dst.y, "#ffd166", 12, 100);
        }
        if (m.to === me) {
          this.self.e = Math.min(this.stats().capE, this.self.e + a);
          this.floater(this.self.x, this.self.y - 30, "+" + a + "⚡", "#ffd166");
          this.toast((src ? src.name : "Кто-то") + " поделился энергией!", "good");
          AudioEngine.gift();
          this.syncUpgradeButtons();
        }
        break;
      }
      case "ping": {
        const x = num(m.x, NaN), y = num(m.y, NaN); if (!fin(x) || !fin(y)) break;
        const meta = this.rosterMeta.get(from) || {};
        this.pings.push({ x, y, t0: performance.now(), color: isMe ? this.self.color : (meta.color || "#3fd8ff"), name: isMe ? this.self.name : (meta.name || "Светляк") });
        if (dist(x, y, this.self.x, this.self.y) < 1400) AudioEngine.ping();
        break;
      }
      case "warp": {
        const x = num(m.x, NaN), y = num(m.y, NaN); if (!fin(x) || !fin(y)) break;
        const p = isMe ? this.self : this.players.get(from);
        if (p) this.warps.push({ x, y, t0: performance.now(), color: p.color });
        break;
      }
    }
  }

  beaconCap(b) { const base = b && fin(b.cap) ? b.cap : 160; return Math.round(base * (1 + .25 * (this.st.night - 1))); }
  beaconState(id) {
    let s = this.st.beacons.get(id);
    if (!s) { s = { e: 0, lit: false, contrib: {} }; this.st.beacons.set(id, s); }
    if (!s.contrib) s.contrib = {};
    return s;
  }
  sparkTaken(id) { const u = this.st.picked.get(id); return !!u && u > Date.now(); }

  applyTaken(m) {
    const id = String(m.id || ""); if (!SPARK_RE.test(id)) return;
    const until = num(m.until, 0);
    if (this.st.picked.get(id) === until) return;
    this.st.picked.set(id, until);
    const x = num(m.x, NaN), y = num(m.y, NaN);
    if (fin(x) && fin(y)) this.burst(x, y, "#9dff3f", 10, 130);
    if (m.by === this.net.selfId) {
      const S = this.stats();
      let v = clamp(int(m.v, 5), 1, 60) * (S.surge ? 2 : 1);
      let lucky = false;
      if (Math.random() < S.luck) { v *= 2; lucky = true; }
      this.self.e = Math.min(S.capE, this.self.e + v);
      this.self.collected++;
      if (fin(x) && fin(y)) this.floater(x, y - 14, "+" + v + (lucky ? " УДАЧА!" : ""), lucky ? "#ffd166" : "#c6ff6b");
      AudioEngine.collect();
      this.syncUpgradeButtons();
    }
  }
  applyRelic(m) {
    const id = String(m.id || ""); if (!RELIC_RE.test(id)) return;
    const until = num(m.until, 0);
    if (this.st.relics.get(id) === until) return;
    this.st.relics.set(id, until);
    const kind = clamp(int(m.kind, 0), 0, 2), R = RELICS[kind];
    const x = num(m.x, NaN), y = num(m.y, NaN);
    if (fin(x) && fin(y)) this.burst(x, y, R.color, 26, 200);
    if (m.by === this.net.selfId) {
      this.buffs = this.buffs.filter(b => b.kind !== kind);
      this.buffs.push({ kind, until: Date.now() + R.dur });
      if (kind === 1) this.self.h = Math.min(this.stats().maxHeat, this.self.h + 40);
      this.toast("Реликвия «" + R.name + "» — " + R.desc, "good");
      if (fin(x) && fin(y)) this.floater(x, y - 20, R.name + "!", R.color);
      AudioEngine.relic();
      this.persist();
    }
  }
  lightBeacon(id, b) {
    const s = this.beaconState(id);
    const msg = { t: "lit", b: id, contrib: { ...s.contrib }, bonus: 20, x: b.x, y: b.y };
    this.applyLit(msg); this.net.send(msg);
    this.st.litCount++;
    if (this.st.litCount % 5 === 0) { const nm = { t: "night", level: this.st.night + 1, lit: this.st.litCount }; this.applyNight(nm); this.net.send(nm); }
  }
  applyLit(m) {
    const id = String(m.b || ""); if (!ID_RE.test(id)) return;
    const s = this.beaconState(id);
    if (s.lit) return;
    const b = World.beaconById(id);
    const x = num(m.x, b ? b.x : NaN), y = num(m.y, b ? b.y : NaN);
    s.lit = true; s.e = this.beaconCap(b);
    if (fin(x) && fin(y)) this.known.set(id, { x, y });
    const contrib = m.contrib && typeof m.contrib === "object" ? m.contrib : {};
    const mine = clamp(int(contrib[this.net.selfId], 0), 0, 100000);
    if (mine) this.self.delivered += mine;
    for (const k in contrib) { const p = this.players.get(k); if (p) p.delivered += clamp(int(contrib[k], 0), 0, 100000); }
    const bonus = clamp(int(m.bonus, 20), 0, 200);
    this.self.e = Math.min(this.stats().capE, this.self.e + bonus);
    this.floater(this.self.x, this.self.y - 30, "+" + bonus + "⚡ бонус", "#3fd8ff");
    if (fin(x) && fin(y)) {
      this.burst(x, y - 60, "#3fd8ff", 44, 280);
      this.burst(x, y - 60, "#c6ff6b", 22, 190);
      if (dist(x, y, this.self.x, this.self.y) < 1100) this.shake(10);
    }
    this.toast("Маяк зажжён! Все получают +" + bonus + "⚡", "good");
    this.sysMsg("◆ Маяк " + id + " засиял" + (mine ? " — твой вклад " + mine + "⚡" : ""));
    AudioEngine.lit();
    this.renderBeacons(); this.syncUpgradeButtons();
    this.persist();
  }
  applyNight(m) {
    const level = clamp(int(m.level, 1), 1, 99);
    if (level <= this.st.night) return;
    this.st.night = level; this.st.litCount = Math.max(this.st.litCount, int(m.lit, 0));
    this.el.nightTitle.textContent = "НОЧЬ " + level;
    this.el.nightText.textContent = "Искры +" + (level - 1) + "⚡ · маяки +" + Math.round(25 * (level - 1)) + "% ёмкости · тени злее";
    this.el.nightBanner.hidden = false;
    clearTimeout(this._nightT);
    this._nightT = setTimeout(() => { this.el.nightBanner.hidden = true; }, 4200);
    this.shake(12);
    for (let i = 0; i < 40; i++) this.particles.push({ x: this.self.x + rand(-300, 300), y: this.self.y + rand(-260, 160), vx: rand(-70, 70), vy: rand(-320, -140), life: rand(.9, 1.6), age: 0, r: rand(2, 4), color: PALETTE[i % PALETTE.length], grav: 200, drag: .5 });
    this.toast("Наступила Ночь " + level, "info");
    AudioEngine.night();
    this.persist();
  }
  applySync(m) {
    if (!m || typeof m !== "object") return;
    if (m.seed != null) World.setSeed(m.seed);
    const now = Date.now();
    (Array.isArray(m.picked) ? m.picked : []).forEach(r => { if (Array.isArray(r) && SPARK_RE.test(String(r[0])) && num(r[1], 0) > now) this.st.picked.set(String(r[0]), num(r[1], 0)); });
    (Array.isArray(m.relics) ? m.relics : []).forEach(r => { if (Array.isArray(r) && RELIC_RE.test(String(r[0])) && num(r[1], 0) > now) this.st.relics.set(String(r[0]), num(r[1], 0)); });
    (Array.isArray(m.beacons) ? m.beacons : []).forEach(r => {
      if (!Array.isArray(r) || !ID_RE.test(String(r[0]))) return;
      const s = this.beaconState(String(r[0]));
      if (r[2]) s.lit = true;
      const e = num(r[1], 0); if (e > s.e) s.e = e;
      const x = num(r[3], NaN), y = num(r[4], NaN);
      if (fin(x) && fin(y)) this.known.set(String(r[0]), { x, y });
    });
    const night = clamp(int(m.night, 1), 1, 99);
    if (night > this.st.night) this.st.night = night;
    this.st.litCount = Math.max(this.st.litCount, int(m.lit, 0));
    this.markReady();
  }
  snapshot() {
    const now = Date.now();
    const picked = [], relics = [], beacons = [];
    for (const [id, u] of this.st.picked) { if (picked.length >= 400) break; if (u > now) picked.push([id, u]); }
    for (const [id, u] of this.st.relics) { if (relics.length >= 150) break; if (u > now) relics.push([id, u]); }
    for (const [id, s] of this.st.beacons) {
      if (beacons.length >= 250) break;
      if (s.e > 0 || s.lit) { const b = World.beaconById(id); beacons.push([id, Math.round(s.e), s.lit ? 1 : 0, b ? Math.round(b.x) : 0, b ? Math.round(b.y) : 0]); }
    }
    return { t: "sync", seed: World.seed, night: this.st.night, lit: this.st.litCount, picked, relics, beacons };
  }
  sendWelcome(to) { this.net.send({ t: "welcome", to, state: this.snapshot() }); }

  applyMove(id, m) {
    if (!m || typeof id !== "string") return;
    const x = num(m.x, NaN), y = num(m.y, NaN);
    if (!fin(x) || !fin(y)) return;
    let p = this.players.get(id);
    if (!p) {
      if (this.players.size > 200) return;
      const meta = this.rosterMeta.get(id) || { name: "Светляк", color: "#b18cff" };
      p = { id, name: meta.name, color: meta.color, x, y, tx: x, ty: y, vx: 0, vy: 0, e: 0, h: 100, delivered: 0, s: false, trail: [], bubble: null, emote: null, feedUntil: 0, phase: rand(0, 7) };
      this.players.set(id, p);
    }
    p.tx = clamp(x, -1e6, 1e6); p.ty = clamp(y, -1e6, 1e6);
    p.vx = clamp(num(m.vx, 0), -3000, 3000); p.vy = clamp(num(m.vy, 0), -3000, 3000);
    p.e = clamp(int(m.e, 0), 0, 100000); p.h = clamp(int(m.h, 100), 0, 1000); p.s = !!m.s;
    if (m.d != null) p.delivered = clamp(int(m.d, 0), 0, 1e7);
  }

  eachChunkNear(x, y, r, fn) {
    if (!fin(x) || !fin(y)) return;
    r = clamp(num(r, 500), 0, 4000);
    const c1 = Math.floor((x - r) / CHUNK), c2 = Math.floor((x + r) / CHUNK);
    const r1 = Math.floor((y - r) / CHUNK), r2 = Math.floor((y + r) / CHUNK);
    if (c2 - c1 > 14 || r2 - r1 > 14) return;
    for (let cx = c1; cx <= c2; cx++) for (let cy = r1; cy <= r2; cy++) { const c = World.chunk(cx, cy); if (c) fn(c); }
  }

  hostTick(dt) {
    if (!this.net || !this.net.amHost()) return;
    this.flushAcc += dt;
    if (this.flushAcc > .2) {
      this.flushAcc = 0;
      for (const id of this.dirtyBeacons) { const s = this.beaconState(id); if (!s.lit) this.net.send({ t: "bstate", b: id, e: Math.round(s.e) }); }
      this.dirtyBeacons.clear();
    }
    this.snapAcc += dt;
    if (this.snapAcc > 4) { this.snapAcc = 0; this.net.send(this.snapshot()); }
  }

  tryPulse() {
    if (!this.ready || !this.self || this.self.dead) return;
    const now = Date.now();
    if (now - this.pulseAt < 5000) { AudioEngine.deny(); return; }
    this.pulseAt = now;
    const S = this.stats();
    this.net.send({ t: "pulse", x: Math.round(this.self.x), y: Math.round(this.self.y), r: Math.round(S.pulseR), f: Math.round(S.pulseF) });
  }
  tryGift() {
    if (!this.ready || !this.self || this.self.dead) return;
    const now = Date.now();
    if (now - this.giftAt < 1200 || this.self.e < 5) { AudioEngine.deny(); return; }
    const p = this.nearestPlayer(140);
    if (!p) { this.toast("Никого рядом — подлети к светляку", "warn"); AudioEngine.deny(); return; }
    this.giftAt = now;
    const a = Math.min(25, Math.floor(this.self.e));
    this.self.e -= a;
    this.floater(this.self.x, this.self.y - 30, "−" + a + "⚡", "#ffd166");
    this.net.send({ t: "gift", to: p.id, a });
    this.syncUpgradeButtons();
  }
  tryEmote(k) {
    if (!this.ready) return;
    const now = Date.now();
    if (now - this.emoteAt < 600) return;
    this.emoteAt = now;
    this.net.send({ t: "emote", k: clamp(int(k, 0), 0, 3) });
  }
  travelNearest() {
    if (!this.self) return;
    let best = null, bd = 1e9;
    for (const [id, s] of this.st.beacons) {
      if (!s.lit) continue;
      const b = World.beaconById(id); if (!b) continue;
      const d = dist(b.x, b.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = id; }
    }
    if (!best) { AudioEngine.deny(); this.toast("Нет зажжённых маяков — зажги первый", "warn"); return; }
    this.travelTo(best);
  }
  goHome() {
    if (!this.self) { AudioEngine.deny(); return; }
    if (this.self.dead) { this.respawn(); return; }
    this.travelAt = 0;
    this.travelTo("0:0");
  }
  travelTo(id) {
    if (!this.ready || !this.self || this.self.dead) return;
    const s = this.st.beacons.get(id), b = World.beaconById(id);
    if (!b || !s || !s.lit) { AudioEngine.deny(); this.toast("Маяк ещё не горит", "warn"); return; }
    const now = Date.now();
    if (now - this.travelAt < 3000) { AudioEngine.deny(); return; }
    if (this.self.e < 25) { this.toast("Перелёт стоит 25⚡", "warn"); AudioEngine.deny(); return; }
    this.travelAt = now;
    this.self.e -= 25;
    this.self.travels++;
    this.burst(this.self.x, this.self.y, this.self.color, 26, 220);
    this.self.x = b.x + rand(-70, 70); this.self.y = b.y + 90 + rand(-30, 30);
    this.self.vx = this.self.vy = 0;
    this.cam.x = this.self.x; this.cam.y = this.self.y;
    this.warps.push({ x: this.self.x, y: this.self.y, t0: performance.now(), color: this.self.color });
    this.burst(this.self.x, this.self.y, "#3fd8ff", 30, 240);
    this.net.send({ t: "warp", x: Math.round(this.self.x), y: Math.round(this.self.y) });
    AudioEngine.travel();
    this.syncUpgradeButtons();
    this.persist();
  }
  renderBeacons() {
    if (!this.self) return;
    const ids = [];
    for (const [id, s] of this.st.beacons) if (s.lit && ID_RE.test(id)) ids.push(id);
    ids.sort();
    const keep = new Set(ids.slice(0, 20));
    for (const [id, row] of this.beaconRows) if (!keep.has(id)) { row.li.remove(); this.beaconRows.delete(id); }
    keep.forEach(id => {
      const b = World.beaconById(id); if (!b) return;
      let row = this.beaconRows.get(id);
      if (!row) {
        const li = document.createElement("li");
        const n = document.createElement("span"); n.className = "bn"; n.textContent = "◆ " + id;
        const d = document.createElement("span"); d.className = "bd";
        const btn = document.createElement("button"); btn.type = "button"; btn.textContent = "→"; btn.title = "Перелёт за 25⚡";
        btn.addEventListener("click", () => this.travelTo(id));
        li.append(n, d, btn);
        this.el.beaconList.append(li);
        row = { li, d, btn };
        this.beaconRows.set(id, row);
      }
      const dd = Math.round(dist(b.x, b.y, this.self.x, this.self.y)) + "м";
      if (row.d.textContent !== dd) row.d.textContent = dd;
      const dis = this.self.e < 25 || this.self.dead;
      if (row.btn.disabled !== dis) row.btn.disabled = dis;
    });
    let empty = this.el.beaconList.querySelector(".empty");
    if (!this.beaconRows.size) {
      if (!empty) { empty = document.createElement("li"); empty.className = "empty"; empty.textContent = "Пока нет зажжённых маяков"; this.el.beaconList.append(empty); }
    } else if (empty) empty.remove();
  }
  nearestBeacon() {
    if (!this.self) return null;
    let best = null, bd = 165;
    this.eachChunkNear(this.self.x, this.self.y, 400, c => {
      if (!c.beacon) return;
      if (this.beaconState(c.beacon.id).lit) return;
      const d = dist(c.beacon.x, c.beacon.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = c.beacon; }
    });
    return best;
  }
  nearestLit() {
    if (!this.self) return null;
    let best = null, bd = 1e9;
    for (const [id, s] of this.st.beacons) {
      if (!s.lit) continue;
      const b = World.beaconById(id); if (!b) continue;
      const d = dist(b.x, b.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  nearestPlayer(r) {
    let best = null, bd = r;
    for (const p of this.players.values()) { const d = dist(p.x, p.y, this.self.x, this.self.y); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  shake(v) { if (this.shakeOn) this.cam.shake = Math.max(this.cam.shake, num(v, 0)); }

  die() {
    if (!this.self || this.self.dead) return;
    this.self.dead = true;
    this.self.deadUntil = Date.now() + 4000;
    this.self.h = 0;
    this.self.deaths++;
    this.el.deathOverlay.hidden = false;
    this.el.respawnBtn.disabled = true;
    this.burst(this.self.x, this.self.y, "#ff5470", 34, 200);
    this.shake(14);
    this.feedHeld = false;
    AudioEngine.death();
    this.sysMsg("Ты потух. Тени забрали жар…");
    this.persist();
  }
  respawn() {
    if (!this.self || !this.self.dead) return;
    const b = this.nearestLit() || World.beaconById("0:0") || { x: 512, y: 512 };
    this.self.dead = false;
    this.self.h = this.stats().maxHeat;
    this.self.e = Math.floor(this.self.e / 2);
    this.self.x = b.x + rand(-80, 80); this.self.y = b.y + 100;
    this.self.vx = this.self.vy = 0;
    this.cam.x = this.self.x; this.cam.y = this.self.y;
    this.el.deathOverlay.hidden = true;
    this.warps.push({ x: this.self.x, y: this.self.y, t0: performance.now(), color: this.self.color });
    this.burst(this.self.x, this.self.y, "#ffd166", 30, 230);
    AudioEngine.respawn();
    this.toast("Светляк снова горит", "good");
    this.syncUpgradeButtons();
    this.persist();
  }

  update(now, dt) {
    const t = now / 1000;
    if (this.attractMode) {
      this.cam.x = 512 + Math.cos(t * .07) * 500;
      this.cam.y = 512 + Math.sin(t * .05) * 340;
      this.cam.zoom = lerp(this.cam.zoom, this.cam.tz, 1 - Math.exp(-dt * 3));
      this.updateParticles(dt);
      return;
    }
    if (!this.self) return;
    const s = this.self, S = this.stats();
    if (!fin(s.x) || !fin(s.y)) { s.x = 512; s.y = 620; s.vx = s.vy = 0; }
    s.playMs += dt * 1000;
    const wc = World.at(s.x, s.y);
    const tint = hexRgb(wc.B.tint);
    for (let i = 0; i < 3; i++) this.biomeTint[i] = lerp(this.biomeTint[i], tint[i], 1 - Math.exp(-dt * 1.5));
    if (this._biome !== wc.biome) { this._biome = wc.biome; AudioEngine.setBiome(wc.biome); }
    this.eachChunkNear(s.x, s.y, CHUNK * 1.2, c => { if (c.beacon) this.rememberBeacon(c.beacon); });

    if (s.dead) {
      const left = s.deadUntil - Date.now();
      this.el.deathCount.textContent = left > 0 ? "Возрождение через " + Math.ceil(left / 1000) + "…" : "Готово";
      this.el.respawnBtn.disabled = Date.now() < s.deadUntil - 2500;
      if (left <= 0) this.respawn();
    } else {
      let dx = 0, dy = 0;
      if (this.keys.has("w") || this.keys.has("arrowup") || this.keys.has("ц")) dy -= 1;
      if (this.keys.has("s") || this.keys.has("arrowdown") || this.keys.has("ы")) dy += 1;
      if (this.keys.has("a") || this.keys.has("arrowleft") || this.keys.has("ф")) dx -= 1;
      if (this.keys.has("d") || this.keys.has("arrowright") || this.keys.has("в")) dx += 1;
      if (this.joy.active) { dx = this.joy.dx; dy = this.joy.dy; }
      const dl = Math.hypot(dx, dy);
      if (dl > 1) { dx /= dl; dy /= dl; }
      const moving = dl > .1;
      const sprint = this.keys.has("shift") && moving && s.e > 0;
      s.s = sprint;
      const speed = S.speed * (sprint ? 1.6 : 1);
      const k = 1 - Math.exp(-dt * 8);
      s.vx = lerp(s.vx, dx * speed, k); s.vy = lerp(s.vy, dy * speed, k);
      s.x = clamp(s.x + s.vx * dt, -1e6, 1e6); s.y = clamp(s.y + s.vy * dt, -1e6, 1e6);
      if (sprint) s.e = Math.max(0, s.e - 3 * dt);
      this.eachChunkNear(s.x, s.y, S.pickR + 60, c => {
        c.sparks.forEach(sp => { if (!sp.pending && !this.sparkTaken(sp.id) && dist(sp.x, sp.y, s.x, s.y) < S.pickR) { sp.pending = true; this.net.send({ t: "pick", id: sp.id }); } });
        if (c.relic && !(this.st.relics.get(c.relic.id) > Date.now()) && dist(c.relic.x, c.relic.y, s.x, s.y) < S.pickR + 14) this.net.send({ t: "relic", id: c.relic.id });
      });
      const b = this.nearestBeacon();
      if (this.feedHeld && b && s.e >= 1) {
        this.feedAcc += dt;
        s.feedUntil = performance.now() + 400;
        if (this.feedAcc >= .25) {
          this.feedAcc = 0;
          let crowd = 1;
          for (const p of this.players.values()) if (dist(p.x, p.y, b.x, b.y) < 220) crowd++;
          const a = Math.min(Math.floor(s.e), Math.max(1, Math.round(S.feedA * (crowd >= 2 ? 1.5 : 1))));
          if (a > 0) { s.e -= a; this.net.send({ t: "feed", b: b.id, a }); AudioEngine.feedTick(); this.syncUpgradeButtons(); }
        }
      } else this.feedAcc = .2;
      const lit = this.nearestLit();
      const nearLit = lit && dist(lit.x, lit.y, s.x, s.y) < 240;
      s.h = Math.min(S.maxHeat, s.h + (S.regen + (nearLit ? 12 : 0)) * dt);
      if (!this.buffActive(1)) {
        const wt = Date.now() / 1000, nightMul = 1 + .18 * (this.st.night - 1);
        this.eachChunkNear(s.x, s.y, 500, c => {
          c.shadows.forEach(sh => {
            if ((this.st.stuns.get(sh.id) || 0) > Date.now()) return;
            const pos = World.shadowPos(sh, wt);
            if (lit && dist(pos.x, pos.y, lit.x, lit.y) < 260) return;
            if (dist(pos.x, pos.y, s.x, s.y) < 52) {
              s.h -= 20 * nightMul * dt;
              this.hitFlash = Math.min(1, this.hitFlash + dt * 2.2);
              if (performance.now() - this.hurtAt > 420) { this.hurtAt = performance.now(); AudioEngine.hurt(); this.shake(3); this.burst(s.x, s.y, "#ff5470", 4, 90); }
            }
          });
        });
      }
      if (s.h <= 0) this.die();
      this.moveAcc += dt;
      const rate = this.rosterArr.length > 16 ? .25 : this.rosterArr.length > 8 ? .166 : .1;
      if (this.moveAcc >= rate && !document.hidden) {
        this.moveAcc = 0;
        this.net.send({ t: "move", x: Math.round(s.x), y: Math.round(s.y), vx: Math.round(s.vx), vy: Math.round(s.vy), e: Math.floor(s.e), h: Math.round(s.h), d: s.delivered, s: sprint ? 1 : 0 });
      }
    }
    this.buffs = this.buffs.filter(b => b.until > Date.now());
    this.hostTick(dt);
    for (const p of this.players.values()) { const k = 1 - Math.exp(-dt * 12); p.x = lerp(p.x, p.tx, k); p.y = lerp(p.y, p.ty, k); }
    this.trailAcc += dt;
    if (this.trailAcc > .03) {
      this.trailAcc = 0;
      const maxT = this.rosterArr.length > 20 ? 12 : 24;
      const push = p => { p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > maxT) p.trail.shift(); };
      push(s); for (const p of this.players.values()) push(p);
    }
    const ck = 1 - Math.exp(-dt * 5);
    this.cam.x = lerp(this.cam.x, s.x + s.vx * .3, ck);
    this.cam.y = lerp(this.cam.y, s.y + s.vy * .3, ck);
    this.cam.tz = clamp(num(this.cam.tz, 1), .5, 1.6);
    this.cam.zoom = clamp(lerp(this.cam.zoom, this.cam.tz - (s.s ? .04 : 0), 1 - Math.exp(-dt * 4)), .45, 1.7);
    if (!fin(this.cam.x)) this.cam.x = s.x;
    if (!fin(this.cam.y)) this.cam.y = s.y;
    this.cam.shake *= Math.exp(-dt * 6);
    this.hitFlash *= Math.exp(-dt * 2.4);
    this.updateParticles(dt);
    this.pulses = this.pulses.filter(p => now - p.t0 < 700);
    this.beams = this.beams.filter(b => now - b.t0 < 500);
    this.pings = this.pings.filter(p => now - p.t0 < 2500);
    this.floaters = this.floaters.filter(f => now - f.t0 < 1000);
    this.warps = this.warps.filter(w => now - w.t0 < 600);
    this.pruneAcc += dt;
    if (this.pruneAcc > 5) {
      this.pruneAcc = 0;
      const t2 = Date.now();
      for (const [id, u] of this.st.picked) if (u < t2 - 5000) this.st.picked.delete(id);
      for (const [id, u] of this.st.relics) if (u < t2 - 5000) this.st.relics.delete(id);
      for (const [id, u] of this.st.stuns) if (u < t2) this.st.stuns.delete(id);
      if (this.known.size > 400) { const it = this.known.keys(); while (this.known.size > 400) this.known.delete(it.next().value); }
    }
    this.saveAcc += dt;
    if (this.saveAcc > 3) { this.saveAcc = 0; this.persist(); }
    this.hudAcc += dt;
    if (this.hudAcc > .2) { this.hudAcc = 0; this.syncHud(); }
    this.rdAcc += dt;
    if (this.rdAcc > .12) { this.rdAcc = 0; this.drawRadar(); }
  }

  rememberBeacon(b) {
    if (this.known.has(b.id)) return;
    if (this.known.size > 400) this.known.delete(this.known.keys().next().value);
    this.known.set(b.id, { x: b.x, y: b.y });
  }

  updateParticles(dt) {
    const cap = this.quality === "low" ? 260 : 750;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles[i] = this.particles[this.particles.length - 1]; this.particles.pop(); continue; }
      p.vx *= Math.exp(-dt * p.drag); p.vy *= Math.exp(-dt * p.drag);
      p.vy += (p.grav || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }
  burst(x, y, color, n, speed) {
    if (!fin(x) || !fin(y)) return;
    const cap = this.quality === "low" ? 260 : 750;
    for (let i = 0; i < n && this.particles.length < cap; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(speed * .3, speed);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.4, .9), age: 0, r: rand(1.5, 3.5), color, grav: 60, drag: 2.2 });
    }
  }
  floater(x, y, text, color) { if (fin(x) && fin(y)) this.floaters.push({ x, y, text, color, t0: performance.now() }); }

  syncHud() {
    const s = this.self; if (!s || !this.net) return;
    const S = this.stats();
    this.el.energyNum.textContent = Math.floor(s.e);
    this.el.energyCap.textContent = S.capE;
    this.el.delNum.textContent = s.delivered;
    this.el.heatNum.textContent = Math.max(0, Math.round(s.h));
    this.el.heatFill.style.width = clamp(s.h / S.maxHeat * 100, 0, 100) + "%";
    this.el.nightNum.textContent = this.st.night;
    this.el.litCount.textContent = this.st.litCount;
    const c = World.at(s.x, s.y);
    this.el.biomeName.textContent = c.B.name;
    this.el.coordText.textContent = Math.round(s.x) + " : " + Math.round(s.y);
    for (const [id, row] of this.rosterRows) {
      const p = id === this.net.selfId ? s : this.players.get(id);
      const et = "⚡" + (p ? Math.floor(p.e) : 0), dt2 = "★" + (p ? p.delivered : 0);
      if (row.e.textContent !== et) row.e.textContent = et;
      if (row.d.textContent !== dt2) row.d.textContent = dt2;
    }
    const cd = Math.max(0, 5000 - (Date.now() - this.pulseAt));
    this.el.pulseRing.style.strokeDashoffset = (163.4 * (1 - cd / 5000)).toFixed(1);
    this.el.pulseBtn.classList.toggle("cooling", cd > 0);
    this.el.tPulse.classList.toggle("cooling", cd > 0);
    this.el.pulseCd.textContent = cd > 0 ? Math.ceil(cd / 1000) : "";
    const b = this.nearestBeacon(), np = this.nearestPlayer(140);
    let hint = "Собирай искры ✦", hot = false;
    if (b) {
      let crowd = 1;
      for (const p of this.players.values()) if (dist(p.x, p.y, b.x, b.y) < 220) crowd++;
      hint = (this.coarse ? "Держи ⚡" : "Держи E") + " — влить в маяк" + (crowd >= 2 ? " · РЕЗОНАНС ×1.5" : "");
      hot = true;
    } else if (np && s.e >= 5) { hint = (this.coarse ? "ДАР" : "Q") + " — поделиться 25⚡"; hot = true; }
    if (this.el.ctxHint.textContent !== hint) this.el.ctxHint.textContent = hint;
    this.el.ctxHint.classList.toggle("hot", hot);
    this.el.buffRow.innerHTML = "";
    this.buffs.forEach(bf => {
      const R = RELICS[bf.kind];
      const d = document.createElement("span");
      d.className = "buff"; d.style.setProperty("--c", R.color);
      d.textContent = R.glyph + " " + R.name + " " + Math.max(0, Math.ceil((bf.until - Date.now()) / 1000)) + "с";
      this.el.buffRow.append(d);
    });
    this.syncUpgradeButtons();
    this.renderBeacons();
    const now = performance.now();
    for (const p of this.players.values()) {
      if (p.feedUntil > now) {
        let target = null;
        this.eachChunkNear(p.x, p.y, 300, ch => { if (ch.beacon && !this.beaconState(ch.beacon.id).lit && dist(ch.beacon.x, ch.beacon.y, p.x, p.y) < 180) target = ch.beacon; });
        if (target) this.stream(p.x, p.y, target.x, target.y - 40, p.color);
      }
    }
    if (s.feedUntil > now) { const b2 = this.nearestBeacon(); if (b2) this.stream(s.x, s.y, b2.x, b2.y - 40, s.color); }
  }
  stream(x1, y1, x2, y2, color) {
    const cap = this.quality === "low" ? 260 : 750;
    const d = dist(x1, y1, x2, y2) || 1;
    for (let i = 0; i < 2 && this.particles.length < cap; i++) {
      const t = Math.random();
      this.particles.push({ x: lerp(x1, x2, t) + rand(-8, 8), y: lerp(y1, y2, t) + rand(-8, 8), vx: (x2 - x1) / d * 170, vy: (y2 - y1) / d * 170, life: .4, age: 0, r: 2, color: Math.random() < .5 ? color : "#3fd8ff", grav: 0, drag: .2 });
    }
  }
  chatMsg(name, color, text) {
    const p = document.createElement("p");
    const b = document.createElement("b"); b.textContent = name; b.style.color = color;
    p.append(b, document.createTextNode(text));
    this.el.chatLog.append(p);
    while (this.el.chatLog.children.length > 40) this.el.chatLog.firstChild.remove();
    this.el.chatLog.scrollTop = this.el.chatLog.scrollHeight;
  }
  sysMsg(text) {
    const p = document.createElement("p"); p.className = "sys"; p.textContent = text;
    this.el.chatLog.append(p);
    while (this.el.chatLog.children.length > 40) this.el.chatLog.firstChild.remove();
    this.el.chatLog.scrollTop = this.el.chatLog.scrollHeight;
  }
  toast(text, type) {
    const d = document.createElement("div");
    d.className = "toast " + (type || "info"); d.textContent = text;
    this.el.toasts.append(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 320); }, 3400);
  }

  frame(now) {
    const dt = clamp(num(now, this.last) - this.last, 0, 50) / 1000;
    this.last = num(now, this.last);
    try { this.update(this.last, dt); } catch (e) { this.onError("update", e); }
    try { this.render(this.last); } catch (e) { this.onError("render", e); }
    requestAnimationFrame(t => this.frame(t));
  }

  render(now) {
    const g = this.cx, t = now / 1000, wt = Date.now() / 1000;
    const camX = num(this.cam.x, 512), camY = num(this.cam.y, 512), zoom = clamp(num(this.cam.zoom, 1), .45, 1.7);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const B = (this.attractMode ? BIOMES[0] : World.at(camX, camY).B) || BIOMES[0];
    const sky = g.createLinearGradient(0, 0, 0, this.ch);
    sky.addColorStop(0, B.sky[0]); sky.addColorStop(.45, B.sky[1]); sky.addColorStop(.75, B.sky[2]); sky.addColorStop(1, B.sky[3]);
    g.fillStyle = sky; g.fillRect(0, 0, this.cw, this.ch);
    for (const st of this.stars) {
      const sx = ((st.x * this.cw - camX * .05) % this.cw + this.cw) % this.cw;
      const sy = ((st.y * this.ch - camY * .05) % this.ch + this.ch) % this.ch;
      g.globalAlpha = .2 + .35 * (.5 + .5 * Math.sin(t * 1.4 + st.ph));
      g.fillStyle = "#f7edd8"; g.fillRect(sx, sy, st.r, st.r);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "screen";
    [["#9dff3f", .05, .9], ["#3fd8ff", .055, 1.4], ["#ff4fd8", .04, 2.1]].forEach((bd, i) => {
      const col = i === 0 ? B.tint : bd[0];
      g.beginPath();
      const baseY = this.ch * (.16 + i * .15);
      g.moveTo(0, baseY);
      for (let x = 0; x <= this.cw; x += 44) g.lineTo(x, baseY + Math.sin(x * .004 + t * .25 + bd[2]) * 46 + Math.sin(x * .0013 - t * .12 + bd[2]) * 70);
      g.lineTo(this.cw, baseY + 160); g.lineTo(0, baseY + 160); g.closePath();
      const bg = g.createLinearGradient(0, baseY - 60, 0, baseY + 160);
      bg.addColorStop(0, rgba(col, 0)); bg.addColorStop(.5, rgba(col, bd[1])); bg.addColorStop(1, rgba(col, 0));
      g.fillStyle = bg; g.fill();
    });
    g.globalCompositeOperation = "source-over";
    const shx = (Math.random() - .5) * this.cam.shake, shy = (Math.random() - .5) * this.cam.shake;
    const applyWorld = () => { g.translate(this.cw / 2, this.ch / 2); g.scale(zoom, zoom); g.translate(-camX + shx, -camY + shy); };
    g.save(); applyWorld();
    const vw = this.cw / zoom, vh = this.ch / zoom;
    const vx1 = camX - vw / 2 - 90, vy1 = camY - vh / 2 - 140, vx2 = camX + vw / 2 + 90, vy2 = camY + vh / 2 + 190;
    const inView = (x, y, m) => fin(x) && fin(y) && x > vx1 - (m || 0) && x < vx2 + (m || 0) && y > vy1 - (m || 0) && y < vy2 + (m || 0);
    const c1 = Math.floor(vx1 / CHUNK), c2 = Math.floor(vx2 / CHUNK), r1 = Math.floor(vy1 / CHUNK), r2 = Math.floor(vy2 / CHUNK);
    const chunks = [];
    if (c2 - c1 <= 12 && r2 - r1 <= 12) for (let cx = c1; cx <= c2; cx++) for (let cy = r1; cy <= r2; cy++) chunks.push(World.chunk(cx, cy));
    const lights = [], sparkLights = [];
    g.lineWidth = 2;
    for (const c of chunks) {
      for (const d of c.decor) {
        if (!inView(d.x, d.y)) continue;
        const sway = Math.sin(t * 1.2 + d.ph) * 4;
        if (d.t === "mush") {
          if (this.glowOn) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .3 + .15 * Math.sin(t * 2 + d.ph); g.drawImage(glowSprite(d.c), d.x - 22 * d.s, d.y - 28 * d.s, 44 * d.s, 44 * d.s); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
          g.fillStyle = "#2a2158"; g.fillRect(d.x - 2 * d.s, d.y - 8 * d.s, 4 * d.s, 9 * d.s);
          g.fillStyle = rgba(d.c, .75); g.beginPath(); g.ellipse(d.x, d.y - 9 * d.s, 7 * d.s, 4.5 * d.s, 0, Math.PI, 0); g.fill();
        } else if (d.t === "crystal") {
          g.fillStyle = rgba(d.c, .5);
          g.beginPath(); g.moveTo(d.x, d.y - d.h); g.lineTo(d.x + 5 * d.s, d.y - d.h * .4); g.lineTo(d.x + 3 * d.s, d.y); g.lineTo(d.x - 3 * d.s, d.y); g.lineTo(d.x - 5 * d.s, d.y - d.h * .4); g.closePath(); g.fill();
        } else {
          g.strokeStyle = d.c;
          g.beginPath(); g.moveTo(d.x, d.y); g.quadraticCurveTo(d.x + sway * .5, d.y - d.h * .6, d.x + sway, d.y - d.h);
          g.moveTo(d.x + 4, d.y); g.quadraticCurveTo(g.currentX || d.x + 4 + sway * .4, d.y - d.h * .5, d.x + 4 + sway * .8, d.y - d.h * .75);
          g.stroke();
        }
      }
    }
    for (const c of chunks) {
      if (c.relic && !(this.st.relics.get(c.relic.id) > Date.now()) && inView(c.relic.x, c.relic.y, 60)) {
        const R = RELICS[c.relic.kind], bob = Math.sin(t * 1.6 + c.relic.x * .01) * 6;
        lights.push({ x: c.relic.x, y: c.relic.y + bob, r: 130, a: .85 });
        if (this.glowOn) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .55; g.drawImage(glowSprite(R.color), c.relic.x - 40, c.relic.y + bob - 40, 80, 80); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
        g.save(); g.translate(c.relic.x, c.relic.y + bob); g.rotate(t * .7);
        g.strokeStyle = R.color; g.lineWidth = 2; g.strokeRect(-11, -11, 22, 22); g.restore();
        g.font = "16px sans-serif"; g.textAlign = "center"; g.fillStyle = R.color;
        g.fillText(R.glyph, c.relic.x, c.relic.y + bob + 6);
      }
      if (c.beacon && inView(c.beacon.x, c.beacon.y, 620)) {
        const b = c.beacon, s = this.beaconState(b.id), cap = this.beaconCap(b);
        lights.push({ x: b.x, y: b.y - 40, r: s.lit ? 520 : 120, a: s.lit ? 1 : .6 });
        if (s.lit && this.glowOn) {
          g.globalCompositeOperation = "lighter";
          const beam = g.createLinearGradient(0, b.y - 700, 0, b.y - 80);
          beam.addColorStop(0, rgba("#3fd8ff", 0)); beam.addColorStop(1, rgba("#3fd8ff", .28));
          g.fillStyle = beam; g.fillRect(b.x - 15, b.y - 700, 30, 620);
          g.globalAlpha = .5 + .12 * Math.sin(t * 3);
          g.drawImage(glowSprite("#3fd8ff"), b.x - 170, b.y - 210, 340, 340);
          g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
        }
        g.fillStyle = "#1a1546"; g.beginPath(); g.ellipse(b.x, b.y, 40, 15, 0, 0, 7); g.fill();
        g.strokeStyle = rgba("#3fd8ff", .3); g.lineWidth = 2; g.stroke();
        g.lineWidth = 5; g.strokeStyle = rgba("#3fd8ff", .15);
        g.beginPath(); g.arc(b.x, b.y, 48, 0, Math.PI * 2); g.stroke();
        if (!s.lit) { g.strokeStyle = "#3fd8ff"; g.beginPath(); g.arc(b.x, b.y, 48, -Math.PI / 2, -Math.PI / 2 + clamp(s.e / cap, 0, 1) * Math.PI * 2); g.stroke(); }
        else { g.strokeStyle = rgba("#c6ff6b", .8); g.beginPath(); g.arc(b.x, b.y, 48, 0, Math.PI * 2); g.stroke(); }
        const cg = g.createLinearGradient(0, b.y - 92, 0, b.y - 8);
        cg.addColorStop(0, rgba("#3fd8ff", s.lit ? .85 : .22)); cg.addColorStop(1, rgba("#221a5e", .9));
        g.fillStyle = cg;
        g.beginPath(); g.moveTo(b.x, b.y - 92); g.lineTo(b.x + 14, b.y - 58); g.lineTo(b.x + 10, b.y - 10); g.lineTo(b.x - 10, b.y - 10); g.lineTo(b.x - 14, b.y - 58); g.closePath(); g.fill();
        g.strokeStyle = rgba("#3fd8ff", s.lit ? 1 : .6); g.lineWidth = 1.5; g.stroke();
        g.fillStyle = rgba(s.lit ? "#f7edd8" : "#3fd8ff", s.lit ? .9 : .3 + .2 * Math.sin(t * 2.5));
        g.beginPath(); g.arc(b.x, b.y - 52, s.lit ? 6 : 4, 0, 7); g.fill();
        if (s.lit) for (let k = 0; k < 5; k++) { const a = t * 1.4 + k * Math.PI * 2 / 5; g.fillStyle = rgba("#c6ff6b", .8); g.beginPath(); g.arc(b.x + Math.cos(a) * 58, b.y - 50 + Math.sin(a) * 22, 2.2, 0, 7); g.fill(); }
      }
      for (const sp of c.sparks) {
        if (this.sparkTaken(sp.id) || !inView(sp.x, sp.y)) continue;
        const bob = Math.sin(t * 2 + sp.ph) * 4, y = sp.y + bob;
        if (sparkLights.length < 70) sparkLights.push({ x: sp.x, y, r: 62, a: .55 });
        if (this.glowOn) { g.globalCompositeOperation = "lighter"; g.globalAlpha = sp.pending ? .2 : .5; g.drawImage(glowSprite(c.B.spark), sp.x - 24, y - 24, 48, 48); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
        g.save(); g.translate(sp.x, y); g.rotate(t * .8 + sp.ph); g.globalAlpha = sp.pending ? .35 : 1;
        g.fillStyle = c.B.spark;
        g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 2.6 : 7; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill();
        g.fillStyle = "#f7ffd8"; g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fill();
        g.restore(); g.globalAlpha = 1;
      }
      for (const sh of c.shadows) {
        const pos = World.shadowPos(sh, wt);
        if (!inView(pos.x, pos.y, 80)) continue;
        const stunned = (this.st.stuns.get(sh.id) || 0) > Date.now();
        g.globalAlpha = stunned ? .3 : .85;
        g.fillStyle = "#12061c";
        g.beginPath(); g.ellipse(pos.x, pos.y, 26, 20 + Math.sin(t * 3 + sh.ph) * 3, 0, 0, 7); g.fill();
        g.strokeStyle = rgba("#ff5470", stunned ? .3 : .7); g.lineWidth = 1.5; g.stroke();
        g.fillStyle = stunned ? "#a99ecf" : "#ff5470";
        g.beginPath(); g.arc(pos.x - 7, pos.y - 3, 2.6, 0, 7); g.arc(pos.x + 7, pos.y - 3, 2.6, 0, 7); g.fill();
        if (stunned) { g.font = "12px sans-serif"; g.textAlign = "center"; g.fillStyle = "#ffd166"; g.fillText("✦", pos.x, pos.y - 26); }
        g.globalAlpha = 1;
      }
    }
    for (const w of this.warps) {
      const age = (now - w.t0) / 600;
      g.globalAlpha = clamp(1 - age, 0, 1); g.strokeStyle = w.color; g.lineWidth = 3;
      g.beginPath(); g.arc(w.x, w.y, Math.max(1, age * 160), 0, 7); g.stroke();
      g.beginPath(); g.arc(w.x, w.y, Math.max(1, age * 90), 0, 7); g.stroke();
      g.globalAlpha = 1;
    }
    for (const b of this.beams) {
      const age = (now - b.t0) / 500;
      if (!inView(b.x1, b.y1, 400) && !inView(b.x2, b.y2, 400)) continue;
      g.globalAlpha = clamp(1 - age, 0, 1);
      const lg = g.createLinearGradient(b.x1, b.y1, b.x2, b.y2);
      lg.addColorStop(0, b.color); lg.addColorStop(1, "#ffd166");
      g.strokeStyle = lg; g.lineWidth = 3;
      g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();
      g.globalAlpha = 1;
    }
    const drawBody = (p, isSelf) => {
      if (!inView(p.x, p.y, 120)) return;
      const gs = 1 + Math.min(num(p.delivered, 0), 1200) / 1200 * .8;
      const dim = num(p.h, 100) <= 0 ? .3 : 1;
      if (p.trail.length > 1) {
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < p.trail.length; i++) {
          const tr = p.trail[i], f = i / p.trail.length;
          if (!fin(tr.x) || !fin(tr.y)) continue;
          g.globalAlpha = f * (p.s ? .45 : .28) * dim;
          g.fillStyle = p.color; g.beginPath(); g.arc(tr.x, tr.y, 2 + f * 5, 0, 7); g.fill();
        }
        g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      }
      if (this.glowOn) {
        g.globalCompositeOperation = "lighter"; g.globalAlpha = .55 * dim;
        const hr = 34 * gs;
        g.drawImage(glowSprite(p.color), p.x - hr, p.y - hr, hr * 2, hr * 2);
        g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      }
      const flap = Math.sin(t * 22 + p.phase) * .35;
      g.fillStyle = "rgba(247,237,216," + (.3 * dim) + ")";
      g.save(); g.translate(p.x, p.y);
      g.save(); g.rotate(-.5 - flap); g.beginPath(); g.ellipse(-8, -5, 10, 4.5, 0, 0, 7); g.fill(); g.restore();
      g.save(); g.rotate(.5 + flap); g.beginPath(); g.ellipse(8, -5, 10, 4.5, 0, 0, 7); g.fill(); g.restore();
      g.restore();
      g.globalAlpha = dim;
      g.fillStyle = rgba(p.color, .85); g.beginPath(); g.arc(p.x, p.y, 8, 0, 7); g.fill();
      g.fillStyle = "#fff7e0"; g.beginPath(); g.arc(p.x, p.y, 4.5, 0, 7); g.fill();
      const dots = Math.min(10, Math.floor(num(p.e, 0) / 10));
      for (let k = 0; k < dots; k++) {
        const a = t * 1.6 + k * Math.PI * 2 / Math.max(dots, 1), or = 20 + gs * 4;
        g.fillStyle = rgba("#ffd166", .85); g.beginPath(); g.arc(p.x + Math.cos(a) * or, p.y + Math.sin(a) * or * .6, 2.2, 0, 7); g.fill();
      }
      if (isSelf) {
        g.strokeStyle = "rgba(247,237,216,.35)"; g.lineWidth = 1.5; g.setLineDash([4, 5]);
        g.save(); g.translate(p.x, p.y); g.rotate(t * .8); g.beginPath(); g.arc(0, 0, 16, 0, 7); g.stroke(); g.restore(); g.setLineDash([]);
        if (this.buffActive(1)) { g.strokeStyle = rgba("#3fd8ff", .6); g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 26 + Math.sin(t * 4) * 2, 0, 7); g.stroke(); }
      }
      g.globalAlpha = 1;
    };
    for (const p of this.players.values()) drawBody(p, false);
    if (this.self && !this.attractMode) { drawBody(this.self, true); lights.push({ x: this.self.x, y: this.self.y, r: this.stats().lightR, a: 1 }); }
    for (const p of this.pulses) {
      const age = (now - p.t0) / 700;
      g.globalAlpha = clamp((1 - age) * .7, 0, 1); g.strokeStyle = "#ff4fd8"; g.lineWidth = 3 / (age + .3);
      g.beginPath(); g.arc(p.x, p.y, Math.max(1, age * p.r), 0, 7); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, Math.max(1, age * p.r * .72), 0, 7); g.stroke();
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "lighter";
    for (const p of this.particles) {
      if (!fin(p.x) || !fin(p.y)) continue;
      const f = 1 - p.age / p.life;
      g.globalAlpha = clamp(f * .9, 0, 1); g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, Math.max(.4, p.r * (.5 + f * .5)), 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    g.restore();

    const lg = this.lgx;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.clearRect(0, 0, this.lw, this.lh);
    lg.fillStyle = "rgba(3,2,14," + (this.attractMode ? .6 : B.dark) + ")";
    lg.fillRect(0, 0, this.lw, this.lh);
    lg.globalCompositeOperation = "destination-out";
    const all = lights.concat(sparkLights).slice(0, 96);
    for (const L of all) {
      if (!fin(L.x) || !fin(L.y) || !fin(L.r) || L.r <= 0) continue;
      const px = (this.cw / 2 + (L.x - camX + shx) * zoom) / 2, py = (this.ch / 2 + (L.y - camY + shy) * zoom) / 2, r = L.r * zoom / 2;
      if (!fin(px) || !fin(py) || !fin(r) || r < 1) continue;
      if (px < -r || py < -r || px > this.lw + r || py > this.lh + r) continue;
      const rg = lg.createRadialGradient(px, py, 0, px, py, r);
      rg.addColorStop(0, "rgba(0,0,0," + clamp(L.a, 0, 1) + ")");
      rg.addColorStop(.55, "rgba(0,0,0," + clamp(L.a * .55, 0, 1) + ")");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      lg.fillStyle = rg; lg.beginPath(); lg.arc(px, py, r, 0, 7); lg.fill();
    }
    lg.globalCompositeOperation = "source-over";
    g.drawImage(this.lightCv, 0, 0, this.cw, this.ch);

    g.save(); applyWorld();
    g.textAlign = "center";
    for (const c of chunks) {
      if (c.beacon && inView(c.beacon.x, c.beacon.y, 200)) {
        const s = this.beaconState(c.beacon.id), cap = this.beaconCap(c.beacon);
        g.font = "700 11px 'JetBrains Mono', monospace";
        g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
        const label = s.lit ? "МАЯК " + c.beacon.id + " ✦" : "МАЯК " + c.beacon.id + " · " + Math.floor(clamp(s.e / cap, 0, 1) * 100) + "% · " + cap + "⚡";
        g.strokeText(label, c.beacon.x, c.beacon.y + 32);
        g.fillStyle = rgba("#3fd8ff", .95); g.fillText(label, c.beacon.x, c.beacon.y + 32);
      }
    }
    const drawLabel = p => {
      if (!inView(p.x, p.y, 140)) return;
      const rank = rankOf(p.delivered);
      g.font = "600 12px Manrope, sans-serif"; g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
      const label = (this.net && p.id === this.net.hostId ? "♛ " : "") + p.name;
      g.strokeText(label, p.x, p.y - 28); g.fillStyle = "#f7edd8"; g.fillText(label, p.x, p.y - 28);
      if (rank > 0) { g.font = "9px Manrope, sans-serif"; g.fillStyle = "#ffd166"; g.fillText("★".repeat(rank), p.x, p.y - 41); }
      if (p.emote && p.emote.until > now) {
        const ef = 1 - (p.emote.until - now) / 1600;
        g.font = Math.round(24 + Math.sin(ef * Math.PI) * 8) + "px sans-serif";
        g.globalAlpha = ef > .8 ? clamp((1 - ef) * 5, 0, 1) : 1;
        g.fillText(EMOTES[p.emote.k], p.x, p.y - 58 - ef * 24 - (p.bubble && p.bubble.until > now ? 26 : 0));
        g.globalAlpha = 1;
      }
      if (p.bubble && p.bubble.until > now) {
        const txt = p.bubble.text.length > 30 ? p.bubble.text.slice(0, 29) + "…" : p.bubble.text;
        g.font = "600 12px Manrope, sans-serif";
        const tw = g.measureText(txt).width + 16, bx = p.x - tw / 2, by = p.y - 74;
        g.globalAlpha = clamp(Math.min(1, (p.bubble.until - now) / 500), 0, 1);
        g.fillStyle = "rgba(11,10,46,.94)"; rr(g, bx, by, tw, 24, 8); g.fill();
        g.strokeStyle = rgba(p.color, .5); g.lineWidth = 1; g.stroke();
        g.fillStyle = "#f7edd8"; g.fillText(txt, p.x, by + 16);
        g.globalAlpha = 1;
      }
    };
    for (const p of this.players.values()) drawLabel(p);
    if (this.self && !this.attractMode) drawLabel(this.self);
    for (const p of this.pings) {
      const age = (now - p.t0) / 2500;
      g.save(); g.translate(p.x, p.y); g.globalAlpha = clamp(1 - age, 0, 1);
      g.strokeStyle = p.color; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, Math.max(1, (age * 3 % 1) * 70), 0, 7); g.stroke();
      g.rotate(t * 2); g.strokeRect(-9, -9, 18, 18); g.rotate(-t * 2);
      g.font = "600 11px Manrope, sans-serif"; g.fillStyle = p.color;
      g.fillText(p.name + " → сюда!", 0, -22);
      g.restore(); g.globalAlpha = 1;
    }
    for (const f of this.floaters) {
      const age = (now - f.t0) / 1000;
      g.globalAlpha = clamp(1 - age, 0, 1);
      g.font = "700 13px 'JetBrains Mono', monospace"; g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
      g.strokeText(f.text, f.x, f.y - age * 44); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y - age * 44);
      g.globalAlpha = 1;
    }
    g.restore();

    if (!this.attractMode && this.self) {
      let target = null, bd = 1e9;
      for (const [id, k] of this.known) {
        if (this.beaconState(id).lit) continue;
        const d = dist(k.x, k.y, this.self.x, this.self.y);
        if (d < bd) { bd = d; target = k; }
      }
      if (!target) { const home = World.beaconById("0:0"); if (home) { target = home; bd = dist(home.x, home.y, this.self.x, this.self.y); } }
      if (target) {
        const ang = Math.atan2(target.y - this.self.y, target.x - this.self.x);
        const rx = Math.min(this.cw, this.ch) * .34;
        const ax = this.cw / 2 + Math.cos(ang) * rx, ay = this.ch / 2 + Math.sin(ang) * rx;
        g.save(); g.translate(ax, ay); g.rotate(ang);
        g.globalAlpha = .75; g.fillStyle = "#3fd8ff";
        g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8); g.closePath(); g.fill();
        g.restore();
        g.globalAlpha = .8; g.font = "600 10px 'JetBrains Mono', monospace"; g.textAlign = "center"; g.fillStyle = "#3fd8ff";
        g.fillText(Math.round(bd) + "м", ax, ay + 22);
        g.globalAlpha = 1;
      }
    }
    if (this.vignette) g.drawImage(this.vignette, 0, 0, this.cw, this.ch);
    if (this.hitFlash > .01) { g.fillStyle = "rgba(255,84,112," + clamp(this.hitFlash * .22, 0, 1) + ")"; g.fillRect(0, 0, this.cw, this.ch); }
  }

  drawRadar() {
    const g = this.rdx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = "#07061f"; g.fillRect(0, 0, this.rw, this.rh);
    if (!this.self || !fin(this.self.x) || !fin(this.self.y)) return;
    const R = this.radarRange, sy = R * (this.rh / this.rw);
    const px = x => (x - this.self.x) / (R * 2) * this.rw + this.rw / 2;
    const py = y => (y - this.self.y) / (sy * 2) * this.rh + this.rh / 2;
    const cells = 8;
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
      const wx = this.self.x - R + (i + .5) * (R * 2 / cells);
      const wy = this.self.y - sy + (j + .5) * (sy * 2 / cells);
      const c = World.at(wx, wy);
      g.fillStyle = rgba(c.B.tint, .09);
      g.fillRect(i * this.rw / cells, j * this.rh / cells, this.rw / cells + 1, this.rh / cells + 1);
    }
    g.strokeStyle = "rgba(63,216,255,.12)"; g.lineWidth = 1;
    const gx1 = Math.floor((this.self.x - R) / CHUNK), gx2 = Math.floor((this.self.x + R) / CHUNK);
    if (gx2 - gx1 <= 16) for (let cx = gx1; cx <= gx2; cx++) { const X = px(cx * CHUNK); g.beginPath(); g.moveTo(X, 0); g.lineTo(X, this.rh); g.stroke(); }
    const gy1 = Math.floor((this.self.y - sy) / CHUNK), gy2 = Math.floor((this.self.y + sy) / CHUNK);
    if (gy2 - gy1 <= 16) for (let cy = gy1; cy <= gy2; cy++) { const Y = py(cy * CHUNK); g.beginPath(); g.moveTo(0, Y); g.lineTo(this.rw, Y); g.stroke(); }
    const wt = Date.now() / 1000;
    this.eachChunkNear(this.self.x, this.self.y, Math.min(R, 3200), c => {
      g.fillStyle = rgba(c.B.spark, .65);
      for (const s of c.sparks) {
        if (this.sparkTaken(s.id)) continue;
        const X = px(s.x), Y = py(s.y);
        if (X < 0 || Y < 0 || X > this.rw || Y > this.rh) continue;
        g.fillRect(X - .5, Y - .5, 1.6, 1.6);
      }
      if (c.relic && !(this.st.relics.get(c.relic.id) > Date.now())) { g.fillStyle = RELICS[c.relic.kind].color; g.beginPath(); g.arc(px(c.relic.x), py(c.relic.y), 2.6, 0, 7); g.fill(); }
      g.fillStyle = "rgba(255,84,112,.75)";
      for (const sh of c.shadows) {
        const p = World.shadowPos(sh, wt), X = px(p.x), Y = py(p.y);
        if (X < 0 || Y < 0 || X > this.rw || Y > this.rh) continue;
        g.fillRect(X - 1, Y - 1, 2.4, 2.4);
      }
      if (c.beacon) {
        const s = this.beaconState(c.beacon.id), X = px(c.beacon.x), Y = py(c.beacon.y);
        g.fillStyle = s.lit ? "#3fd8ff" : rgba("#3fd8ff", .4);
        g.beginPath(); g.arc(X, Y, s.lit ? 3.6 : 2.6, 0, 7); g.fill();
        if (s.lit) { g.fillStyle = rgba("#3fd8ff", .2); g.beginPath(); g.arc(X, Y, 8, 0, 7); g.fill(); }
      }
    });
    const now = performance.now();
    for (const p of this.pings) {
      const age = (now - p.t0) / 2500;
      g.strokeStyle = rgba(p.color, clamp(1 - age, 0, 1)); g.lineWidth = 1.5;
      g.beginPath(); g.arc(px(p.x), py(p.y), 3 + age * 12, 0, 7); g.stroke();
    }
    for (const p of this.players.values()) { g.fillStyle = p.color; g.beginPath(); g.arc(px(p.x), py(p.y), 2.6, 0, 7); g.fill(); }
    g.fillStyle = this.self.color; g.beginPath(); g.arc(this.rw / 2, this.rh / 2, 3.4, 0, 7); g.fill();
    g.strokeStyle = "#f7edd8"; g.lineWidth = 1.2; g.beginPath(); g.arc(this.rw / 2, this.rh / 2, 5.4, 0, 7); g.stroke();
    if (Math.hypot(this.self.vx, this.self.vy) > 20) {
      const ang = Math.atan2(this.self.vy, this.self.vx);
      g.beginPath(); g.moveTo(this.rw / 2, this.rh / 2); g.lineTo(this.rw / 2 + Math.cos(ang) * 12, this.rh / 2 + Math.sin(ang) * 12); g.stroke();
    }
    g.fillStyle = "rgba(247,237,216,.5)"; g.font = "700 9px 'JetBrains Mono', monospace"; g.textAlign = "center";
    g.fillText("С", this.rw / 2, 11);
  }
}
