const WORLD_W = 3200, WORLD_H = 2000;
const PALETTE = ["#ffb703", "#9dff3f", "#3fd8ff", "#ff4fd8", "#ff5470", "#b18cff", "#5dff9d", "#6ea8ff"];
const EMOTES = ["❤️", "✨", "😂", "👋"];
const RANK_T = [60, 200, 500, 1200];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const rankOf = d => RANK_T.filter(t => d >= t).length;
const fmtTime = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

const rgbCache = new Map();
function hexRgb(h) {
  let v = rgbCache.get(h);
  if (!v) { v = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; rgbCache.set(h, v); }
  return v;
}
const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };

const glowCache = new Map();
function glowSprite(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, rgba(color, 0.85));
  rg.addColorStop(0.25, rgba(color, 0.38));
  rg.addColorStop(0.6, rgba(color, 0.12));
  rg.addColorStop(1, rgba(color, 0));
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  glowCache.set(color, c);
  return c;
}
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

class Game {
  constructor() {
    this.cv = document.getElementById("field");
    this.cx = this.cv.getContext("2d");
    this.mm = document.getElementById("minimap");
    this.mmx = this.mm.getContext("2d");
    this.net = null;
    this.profile = null;
    this.attractMode = true;
    this.players = new Map();
    this.rosterMeta = new Map();
    this.rosterArr = [];
    this.firstRoster = true;
    this.world = { ready: false, seq: 0, round: 0, start: 0, beacons: [], sparks: [], win: null };
    this.self = null;
    this.hostSeq = 0;
    this.bootstrapped = false;
    this.donePicks = new Set();
    this.lastWinKey = "";
    this.cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.8, tz: 0.8, shake: 0 };
    this.particles = []; this.pulses = []; this.beams = []; this.pings = []; this.floaters = [];
    this.keys = new Set();
    this.feedHeld = false; this.feedAcc = 0;
    this.pulseAt = 0; this.giftAt = 0; this.emoteAt = 0; this.pingAt = 0;
    this.moveAcc = 0; this.hudAcc = 0; this.mmAcc = 0; this.trailAcc = 0;
    this.snapAcc = 0; this.spawnAt = 0; this.fireworkAt = 0;
    this.sparkSeq = 0;
    this.contrib = {}; this.roundContrib = {};
    this.quality = localStorage.getItem("nm-particles") || "high";
    this.glowOn = localStorage.getItem("nm-glow") !== "0";
    this.joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
    this.coarse = matchMedia("(pointer:coarse)").matches;
    if (this.coarse) document.body.classList.add("touch");
    this.grass = []; this.mush = []; this.stars = []; this.fog = []; this.motes = [];
    for (let i = 0; i < 220; i++) this.grass.push({ x: rand(0, WORLD_W), y: rand(0, WORLD_H), h: rand(14, 30), ph: rand(0, 7), c: Math.random() < 0.5 ? "#123a4f" : "#1d5a66" });
    for (let i = 0; i < 22; i++) this.mush.push({ x: rand(60, WORLD_W - 60), y: rand(60, WORLD_H - 60), s: rand(0.7, 1.4), ph: rand(0, 7) });
    for (let i = 0; i < 120; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: rand(0.5, 1.6), ph: rand(0, 7) });
    for (let i = 0; i < 6; i++) this.fog.push({ x: rand(0, WORLD_W), y: rand(0, WORLD_H), r: rand(380, 620), vx: rand(-9, 9), vy: rand(-5, 5) });
    for (let i = 0; i < 50; i++) this.motes.push({ x: rand(0, WORLD_W), y: rand(0, WORLD_H), ph: rand(0, 7), sp: rand(0.3, 1), c: Math.random() < 0.5 ? "#b18cff" : "#ffd166" });
    this.skyGrad = null; this.vignette = null;
    this.bindDom();
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => { document.hidden ? AudioEngine.suspend() : AudioEngine.resume(); });
    this.last = performance.now();
    this.hbTimer = setInterval(() => { if (this.net && !this.attractMode) this.net.send({ t: "hb" }); }, 20000);
    requestAnimationFrame(t => this.frame(t));
  }

  bindDom() {
    const $ = id => document.getElementById(id);
    this.el = {
      roundNum: $("roundNum"), pips: $("beaconPips"), pCount: $("pCount"), netDot: $("netDot"), netLabel: $("netLabel"),
      rosterList: $("rosterList"), roster: $("roster"), toasts: $("toasts"), chatLog: $("chatLog"), chatForm: $("chatForm"),
      chatInput: $("chatInput"), energyNum: $("energyNum"), delNum: $("delNum"), ctxHint: $("ctxHint"),
      pulseBtn: $("pulseBtn"), pulseRing: $("pulseRing"), pulseCd: $("pulseCd"), veil: $("veil"),
      winOverlay: $("winOverlay"), winSub: $("winSub"), winTop: $("winTop"), winCount: $("winCount"),
      joyBase: $("joyBase"), joyKnob: $("joyKnob"), tPulse: $("tPulse"), tFeed: $("tFeed"), tGift: $("tGift"),
      minimapWrap: $("minimapWrap"), netChip: $("netChip")
    };
    this.rosterRows = new Map();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality === "low" ? 1.5 : 2);
    this.cw = window.innerWidth; this.ch = window.innerHeight;
    this.cv.width = Math.round(this.cw * this.dpr); this.cv.height = Math.round(this.ch * this.dpr);
    const mr = this.mm.getBoundingClientRect();
    this.mmw = mr.width || 168; this.mmh = mr.height || 105;
    this.mm.width = Math.round(this.mmw * this.dpr); this.mm.height = Math.round(this.mmh * this.dpr);
    const g = this.cx.createLinearGradient(0, 0, 0, this.ch);
    g.addColorStop(0, "#05041a"); g.addColorStop(0.45, "#0b0a2e"); g.addColorStop(0.75, "#161244"); g.addColorStop(1, "#0e2f4a");
    this.skyGrad = g;
    const v = document.createElement("canvas"); v.width = 512; v.height = 512;
    const vg = v.getContext("2d");
    const rg = vg.createRadialGradient(256, 256, 140, 256, 256, 360);
    rg.addColorStop(0, "rgba(5,4,26,0)"); rg.addColorStop(1, "rgba(5,4,26,0.55)");
    vg.fillStyle = rg; vg.fillRect(0, 0, 512, 512);
    this.vignette = v;
  }

  bindInput() {
    window.addEventListener("keydown", e => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        if (e.key === "Escape") this.closeChat();
        return;
      }
      if (document.body.classList.contains("in-lobby")) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "enter") { e.preventDefault(); this.openChat(); return; }
      if (k === "escape") {
        if (!this.el.chatForm.hidden) this.closeChat();
        else if (!document.getElementById("settings").hidden) document.getElementById("settings").hidden = true;
        else if (!this.el.winOverlay.hidden) this.el.winOverlay.hidden = true;
        return;
      }
      if (k === "m") { document.getElementById("soundBtn").click(); return; }
      this.keys.add(k);
      if (k === " ") this.tryPulse();
      if (k === "q") this.tryGift();
      if (k === "e") this.feedHeld = true;
      if (["1", "2", "3", "4"].includes(k)) this.tryEmote(parseInt(k) - 1);
    });
    window.addEventListener("keyup", e => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === "e") this.feedHeld = false;
    });
    this.cv.addEventListener("wheel", e => {
      e.preventDefault();
      this.cam.tz = clamp(this.cam.tz * Math.exp(-e.deltaY * 0.0012), 0.55, 1.5);
    }, { passive: false });
    this.cv.addEventListener("contextmenu", e => e.preventDefault());
    this.cv.addEventListener("pointerdown", e => {
      if (!this.coarse || this.attractMode) return;
      if (e.clientX < this.cw * 0.55 && !this.joy.active) {
        this.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
        this.el.joyBase.hidden = false;
        this.el.joyBase.style.left = e.clientX + "px";
        this.el.joyBase.style.top = e.clientY + "px";
        this.cv.setPointerCapture(e.pointerId);
      }
    });
    this.cv.addEventListener("pointermove", e => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy), m = 52;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      this.joy.dx = dx / m; this.joy.dy = dy / m;
      this.el.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const joyEnd = e => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        this.joy.active = false; this.joy.dx = this.joy.dy = 0;
        this.el.joyBase.hidden = true;
        this.el.joyKnob.style.transform = "translate(-50%,-50%)";
      }
    };
    this.cv.addEventListener("pointerup", joyEnd);
    this.cv.addEventListener("pointercancel", joyEnd);
    this.el.pulseBtn.addEventListener("click", () => this.tryPulse());
    this.el.tPulse.addEventListener("pointerdown", e => { e.preventDefault(); this.tryPulse(); });
    this.el.tFeed.addEventListener("pointerdown", e => { e.preventDefault(); this.feedHeld = true; this.el.tFeed.classList.add("on"); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => this.el.tFeed.addEventListener(ev, () => { this.feedHeld = false; this.el.tFeed.classList.remove("on"); }));
    this.el.tGift.addEventListener("pointerdown", e => { e.preventDefault(); this.tryGift(); });
    document.querySelectorAll(".t-emotes button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); this.tryEmote(parseInt(b.dataset.k)); }));
    this.mm.addEventListener("pointerdown", e => {
      if (this.attractMode || !this.world.ready) return;
      const r = this.mm.getBoundingClientRect();
      const x = clamp((e.clientX - r.left) / r.width * WORLD_W, 0, WORLD_W);
      const y = clamp((e.clientY - r.top) / r.height * WORLD_H, 0, WORLD_H);
      const now = Date.now();
      if (now - this.pingAt < 2000) return;
      this.pingAt = now;
      this.net.send({ t: "ping", x: Math.round(x), y: Math.round(y) });
    });
    document.getElementById("zoomIn").addEventListener("click", () => { this.cam.tz = clamp(this.cam.tz * 1.2, 0.55, 1.5); });
    document.getElementById("zoomOut").addEventListener("click", () => { this.cam.tz = clamp(this.cam.tz / 1.2, 0.55, 1.5); });
    document.getElementById("chatOpen").addEventListener("click", () => this.openChat());
    this.el.chatForm.addEventListener("submit", e => {
      e.preventDefault();
      const text = this.el.chatInput.value.trim().slice(0, 120);
      if (text && this.net) this.net.send({ t: "chat", text });
      this.closeChat();
    });
    document.getElementById("winClose").addEventListener("click", () => { this.el.winOverlay.hidden = true; });
  }

  openChat() {
    this.el.chatForm.hidden = false;
    this.el.chatInput.focus();
    this.keys.clear(); this.feedHeld = false;
  }
  closeChat() {
    this.el.chatForm.hidden = true;
    this.el.chatInput.value = "";
    this.el.chatInput.blur();
  }

  attract() {
    this.attractMode = true;
    this.net = null;
    this.players.clear();
    this.self = null;
    this.donePicks.clear();
    this.lastWinKey = "";
    this.particles.length = 0; this.pulses.length = 0; this.beams.length = 0; this.pings.length = 0; this.floaters.length = 0;
    const w = this.genWorld(1);
    this.world = { ready: true, seq: 0, round: 1, start: Date.now(), beacons: w.beacons, sparks: w.sparks, win: null };
    this.cam.tz = 0.8;
    this.el.winOverlay.hidden = true;
    this.el.veil.hidden = true;
    document.body.classList.add("in-lobby");
  }

  begin(net, profile) {
    this.net = net;
    this.profile = profile;
    this.attractMode = false;
    this.players.clear();
    this.rosterMeta.clear();
    this.rosterArr = [];
    this.firstRoster = true;
    this.world = { ready: false, seq: 0, round: 0, start: 0, beacons: [], sparks: [], win: null };
    this.hostSeq = 0;
    this.bootstrapped = false;
    this.donePicks = new Set();
    this.lastWinKey = "";
    this.contrib = {}; this.roundContrib = {};
    this.particles.length = 0; this.pulses.length = 0; this.beams.length = 0; this.pings.length = 0; this.floaters.length = 0;
    this.self = {
      id: net.selfId, name: profile.name, color: profile.color,
      x: rand(400, WORLD_W - 400), y: rand(400, WORLD_H - 400), vx: 0, vy: 0,
      e: 0, delivered: 0, collected: 0, s: false, trail: [], bubble: null, emote: null, feedUntil: 0, phase: rand(0, 7)
    };
    this.cam.x = this.self.x; this.cam.y = this.self.y; this.cam.tz = 1;
    this.cam.zoom = 1;
    this.el.chatLog.innerHTML = "";
    this.el.winOverlay.hidden = true;
    this.el.veil.hidden = false;
    this.rosterRows.clear();
    this.el.rosterList.innerHTML = "";
    document.body.classList.remove("in-lobby");
    this.sysMsg("Добро пожаловать на луг, " + profile.name + " ✦");
    net.on("roster", arr => { if (net === this.net) this.onRoster(arr); });
    net.on("msg", (from, m) => { if (net === this.net) this.onMsg(from, m); });
    net.on("status", st => { if (net === this.net) this.onStatus(st); });
    net.on("fatal", () => { if (net === this.net && window.MeadowMain) window.MeadowMain.fallbackSolo(); });
  }

  onStatus(st) {
    const labels = { online: window.MeadowMain ? window.MeadowMain.modeLabel : "Онлайн", connecting: "Подключаемся…", reconnect: "Переподключение…", solo: "Соло-луг", error: "Обрыв связи" };
    this.el.netLabel.textContent = labels[st] || st;
    this.el.netDot.className = st === "online" ? "online" : st === "solo" ? "solo" : st === "connecting" ? "connecting" : st === "reconnect" ? "reconnect" : "error";
    if (st === "reconnect") this.toast("Связь дрогнула — переподключаемся…", "warn");
  }

  onRoster(arr) {
    const prev = new Set(this.rosterMeta.keys());
    const meta = new Map();
    arr.forEach(p => meta.set(p.id, p));
    if (!this.firstRoster) {
      arr.forEach(p => {
        if (!prev.has(p.id) && p.id !== this.net.selfId) { this.sysMsg("✦ " + p.name + " залетел на луг"); AudioEngine.join(); }
      });
      prev.forEach(id => {
        if (!meta.has(id)) {
          const m = this.rosterMeta.get(id);
          this.sysMsg((m ? m.name : "Светляк") + " улетел с луга");
          AudioEngine.leave();
          this.players.delete(id);
        }
      });
    }
    this.firstRoster = false;
    this.rosterMeta = meta;
    this.rosterArr = arr;
    for (const [id, p] of this.players) { const m = meta.get(id); if (m) { p.name = m.name; p.color = m.color; } }
    if (this.net.amHost()) {
      this.hostSeq = Math.max(this.hostSeq, this.world.seq);
      if (!this.world.ready && !this.bootstrapped) { this.bootstrapped = true; this.startRound(1); }
      else if (this.world.ready) arr.forEach(p => { if (!prev.has(p.id) && p.id !== this.net.selfId) this.sendWelcome(p.id); });
    }
    this.rebuildRoster();
  }

  rebuildRoster() {
    this.el.rosterList.innerHTML = "";
    this.rosterRows.clear();
    const hostId = this.net ? this.net.hostId : null;
    this.rosterArr.forEach(p => {
      const li = document.createElement("li");
      if (this.net && p.id === this.net.selfId) li.className = "me";
      const dot = document.createElement("i"); dot.style.setProperty("--c", p.color);
      const n = document.createElement("span"); n.className = "n"; n.textContent = p.name;
      li.append(dot, n);
      if (p.id === hostId) { const c = document.createElement("b"); c.className = "crown"; c.textContent = "♛"; c.title = "Хранитель луга"; li.append(c); }
      const e = document.createElement("span"); e.className = "e";
      const d = document.createElement("span"); d.className = "d";
      li.append(e, d);
      this.el.rosterList.append(li);
      this.rosterRows.set(p.id, { e, d });
    });
    this.el.pCount.textContent = this.rosterArr.length;
  }

  fromHost(from) { return from === "server" || (this.net && from === this.net.hostId); }

  onMsg(from, m) {
    const me = this.net.selfId;
    const isMe = from === me;
    switch (m.t) {
      case "hello":
        if (this.net.amHost() && !isMe && this.world.ready) this.sendWelcome(from);
        break;
      case "welcome":
        if (m.to === me && m.world && m.world.seq > this.world.seq) this.applyWorld(m.world);
        break;
      case "world":
        if (this.fromHost(from) && !isMe && m.seq > this.world.seq) this.applyWorld(m);
        break;
      case "round":
        if (this.fromHost(from) && m.seq > this.world.seq) this.applyRound(m);
        break;
      case "move":
        if (!isMe) this.applyMove(from, m.x, m.y, m.vx, m.vy, m.e, m.s, m.d);
        break;
      case "moves":
        (m.p || []).forEach(r => { if (r[0] !== me) this.applyMove(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7]); });
        break;
      case "chat": {
        const p = isMe ? this.self : this.players.get(from);
        const name = isMe ? this.self.name : (p ? p.name : (this.rosterMeta.get(from) || {}).name || "Светляк");
        const color = isMe ? this.self.color : (p ? p.color : "#a99ecf");
        if (p) p.bubble = { text: m.text, until: performance.now() + 4200 };
        this.chatMsg(name, color, m.text);
        if (isMe || (p && this.self && dist(p.x, p.y, this.self.x, this.self.y) < 700)) AudioEngine.chat();
        break;
      }
      case "emote": {
        const p = isMe ? this.self : this.players.get(from);
        if (p) p.emote = { k: clamp(m.k | 0, 0, 3), until: performance.now() + 1600 };
        AudioEngine.emote();
        break;
      }
      case "pulse": {
        this.pulses.push({ x: m.x, y: m.y, t0: performance.now(), color: isMe ? this.self.color : ((this.players.get(from) || {}).color || "#ff4fd8") });
        if (isMe) {
          this.cam.shake = Math.max(this.cam.shake, 4);
          this.world.sparks.forEach(s => { if (!s.pending && dist(s.x, s.y, m.x, m.y) < 150) { s.pending = true; this.net.send({ t: "pick", id: s.id }); } });
        } else if (this.self) {
          const d = dist(this.self.x, this.self.y, m.x, m.y);
          if (d < 260 && d > 1) {
            const k = (1 - d / 260) * 420;
            this.self.vx += (this.self.x - m.x) / d * k;
            this.self.vy += (this.self.y - m.y) / d * k;
            this.cam.shake = Math.max(this.cam.shake, 6 * (1 - d / 260));
            AudioEngine.push();
            this.burst(this.self.x, this.self.y, "#ff4fd8", 8, 120);
          }
        }
        if (isMe || (this.self && dist(m.x, m.y, this.self.x, this.self.y) < 800)) AudioEngine.pulse();
        break;
      }
      case "gift": {
        const a = clamp(m.a | 0, 1, 50);
        const src = isMe ? this.self : this.players.get(from);
        const dst = m.to === me ? this.self : this.players.get(m.to);
        if (src && dst) {
          this.beams.push({ x1: src.x, y1: src.y, x2: dst.x, y2: dst.y, t0: performance.now(), color: src.color });
          this.burst(dst.x, dst.y, "#ffd166", 12, 100);
        }
        if (m.to === me) {
          this.self.e += a;
          this.floater(this.self.x, this.self.y - 30, "+" + a + "⚡", "#ffd166");
          this.toast((src ? src.name : "Кто-то") + " поделился с тобой энергией!", "good");
          AudioEngine.gift();
        }
        break;
      }
      case "ping": {
        const name = isMe ? this.self.name : ((this.rosterMeta.get(from) || {}).name || "Светляк");
        const color = isMe ? this.self.color : ((this.rosterMeta.get(from) || {}).color || "#3fd8ff");
        this.pings.push({ x: m.x, y: m.y, t0: performance.now(), color, name });
        if (this.self && dist(m.x, m.y, this.self.x, this.self.y) < 900) AudioEngine.ping();
        break;
      }
      case "feed": {
        const b = this.world.beacons.find(x => x.id === m.b);
        if (!b || b.lit) break;
        const a = clamp(m.a | 0, 1, 60);
        b.e = Math.min(b.cap, b.e + a);
        const p = isMe ? this.self : this.players.get(from);
        if (p) p.feedUntil = performance.now() + 400;
        if (this.net.amHost()) {
          b.contrib = b.contrib || {};
          b.contrib[from] = (b.contrib[from] || 0) + a;
          this.roundContrib[from] = (this.roundContrib[from] || 0) + a;
          if (b.e >= b.cap) {
            const litMsg = { t: "lit", b: b.id, contrib: { ...b.contrib }, bonus: 20 };
            this.applyLit(litMsg);
            this.net.send(litMsg);
            if (this.world.beacons.every(x => x.lit)) {
              const top = Object.entries(this.roundContrib).sort((a, b2) => b2[1] - a[1]).slice(0, 5).map(([id, v]) => ({ id, a: v }));
              const winMsg = { t: "win", n: this.world.round, ms: Date.now() - this.world.start, nextIn: 6, top };
              this.applyWin(winMsg);
              this.net.send(winMsg);
            }
          }
        }
        break;
      }
      case "pick": {
        if (!this.net.amHost()) break;
        const i = this.world.sparks.findIndex(s => s.id === m.id);
        if (i >= 0) {
          const s = this.world.sparks[i];
          this.world.sparks.splice(i, 1);
          const pickedMsg = { t: "picked", id: s.id, by: from, v: 5, x: s.x, y: s.y };
          this.applyPicked(pickedMsg);
          this.net.send(pickedMsg);
        }
        break;
      }
      case "picked":
        if (this.fromHost(from)) this.applyPicked(m);
        break;
      case "spawn":
        if (this.fromHost(from)) this.applySpawn(m);
        break;
      case "lit":
        if (this.fromHost(from)) this.applyLit(m);
        break;
      case "win":
        if (this.fromHost(from)) this.applyWin(m);
        break;
    }
  }

  applyPicked(m) {
    if (this.donePicks.has(m.id)) return;
    this.donePicks.add(m.id);
    const i = this.world.sparks.findIndex(s => s.id === m.id);
    let sx = m.x, sy = m.y;
    if (i >= 0) { sx = this.world.sparks[i].x; sy = this.world.sparks[i].y; this.world.sparks.splice(i, 1); }
    if (sx != null) this.burst(sx, sy, "#9dff3f", 10, 130);
    if (m.by === this.net.selfId) {
      this.self.e += m.v;
      this.self.collected++;
      if (sx != null) this.floater(sx, sy - 14, "+" + m.v, "#c6ff6b");
      AudioEngine.collect();
    }
  }

  applySpawn(m) {
    (m.s || []).forEach(s => { if (!this.world.sparks.find(x => x.id === s.id)) this.world.sparks.push({ ...s }); });
  }

  applyLit(m) {
    const b = this.world.beacons.find(x => x.id === m.b);
    if (!b || b.lit) return;
    b.lit = true; b.e = b.cap;
    const me = this.net.selfId;
    const mine = (m.contrib || {})[me] || 0;
    if (mine) this.self.delivered += mine;
    for (const id in (m.contrib || {})) {
      const p = this.players.get(id);
      if (p) p.delivered += m.contrib[id];
    }
    this.self.e += m.bonus || 20;
    this.floater(this.self.x, this.self.y - 30, "+" + (m.bonus || 20) + "⚡ бонус", "#3fd8ff");
    this.burst(b.x, b.y - 60, "#3fd8ff", 40, 260);
    this.burst(b.x, b.y - 60, "#c6ff6b", 20, 180);
    if (dist(b.x, b.y, this.self.x, this.self.y) < 900) this.cam.shake = Math.max(this.cam.shake, 10);
    const idx = this.world.beacons.indexOf(b) + 1;
    this.toast("Маяк " + idx + " зажжён! Все получают +20⚡", "good");
    this.sysMsg("◆ Маяк " + idx + " засиял" + (mine ? " — твой вклад " + mine + "⚡" : ""));
    AudioEngine.lit();
  }

  applyWin(m) {
    const key = m.n + ":" + m.ms;
    if (this.lastWinKey === key) return;
    this.lastWinKey = key;
    this.world.win = { n: m.n, ms: m.ms, nextIn: m.nextIn, top: m.top || [], until: Date.now() + m.nextIn * 1000 };
    this.showWin();
    this.cam.shake = Math.max(this.cam.shake, 12);
    AudioEngine.win();
  }

  applyMove(id, x, y, vx, vy, e, s, d) {
    let p = this.players.get(id);
    if (!p) {
      const meta = this.rosterMeta.get(id) || { name: "Светляк", color: "#b18cff" };
      p = { id, name: meta.name, color: meta.color, x, y, tx: x, ty: y, vx: 0, vy: 0, e: 0, s: false, delivered: 0, trail: [], bubble: null, emote: null, feedUntil: 0, phase: rand(0, 7) };
      this.players.set(id, p);
    }
    p.tx = x; p.ty = y; p.vx = vx; p.vy = vy; p.e = e; p.s = !!s;
    if (d != null) p.delivered = d;
  }

  applyRound(m) {
    this.world.seq = m.seq;
    this.world.round = m.n;
    this.world.start = m.start || Date.now();
    this.world.beacons = (m.beacons || []).map(b => ({ ...b, e: b.e || 0, lit: !!b.lit }));
    this.world.sparks = (m.sparks || []).map(s => ({ ...s }));
    this.world.ready = true;
    this.world.win = null;
    this.donePicks.clear();
    this.lastWinKey = "";
    this.roundContrib = {};
    this.el.winOverlay.hidden = true;
    this.el.veil.hidden = true;
    this.toast("Ночь " + m.n + " — зажгите " + m.beacons.length + " маяков!", "info");
    this.sysMsg("◆ Ночь " + m.n + ": маяков " + m.beacons.length + ", ёмкость " + m.beacons[0].cap + "⚡");
    AudioEngine.round();
  }

  applyWorld(w) {
    this.world.seq = w.seq;
    this.world.round = w.round || w.n;
    this.world.start = w.start || Date.now();
    this.world.beacons = (w.beacons || []).map(b => ({ ...b, e: b.e || 0, lit: !!b.lit }));
    this.world.sparks = (w.sparks || []).map(s => ({ ...s }));
    this.world.ready = true;
    this.donePicks.clear();
    this.el.veil.hidden = true;
    if (w.win) {
      this.world.win = { ...w.win, until: Date.now() + w.win.nextIn * 1000 };
      this.showWin();
    } else if (w.t === "world" && this.world.win && Date.now() > this.world.win.until + 2000) {
      this.world.win = null;
      this.el.winOverlay.hidden = true;
    }
    if (this.self) this.self.id = this.net.selfId;
  }

  showWin() {
    const w = this.world.win;
    if (!w) return;
    this.el.winSub.textContent = "Ночь " + w.n + " · время " + fmtTime(w.ms);
    this.el.winTop.innerHTML = "";
    (w.top || []).forEach((r, i) => {
      const li = document.createElement("li");
      const medal = document.createElement("span"); medal.className = "medal"; medal.textContent = (i + 1) + ".";
      const name = document.createElement("span"); name.className = "wn";
      const meta = r.id === this.net.selfId ? this.self : (this.rosterMeta.get(r.id) || this.players.get(r.id));
      name.textContent = meta ? meta.name : "Улетевший светляк";
      const amt = document.createElement("span"); amt.className = "wa"; amt.textContent = "★ " + r.a;
      li.append(medal, name, amt);
      this.el.winTop.append(li);
    });
    this.el.winOverlay.hidden = false;
  }

  genWorld(n) {
    const bCount = Math.min(2 + n, 7);
    const cap = 120 + 40 * n;
    const beacons = [];
    let tries = 0;
    while (beacons.length < bCount && tries++ < 600) {
      const x = rand(300, WORLD_W - 300), y = rand(300, WORLD_H - 300);
      if (beacons.every(b => dist(b.x, b.y, x, y) > 520)) beacons.push({ id: "b" + (beacons.length + 1), x: Math.round(x), y: Math.round(y), cap, e: 0, lit: false });
    }
    const sparks = [];
    const target = 24 + 6 * beacons.length;
    while (sparks.length < target) {
      const x = rand(120, WORLD_W - 120), y = rand(120, WORLD_H - 120);
      if (beacons.every(b => dist(b.x, b.y, x, y) > 140)) sparks.push({ id: "s" + (++this.sparkSeq), x: Math.round(x), y: Math.round(y) });
    }
    return { beacons, sparks, target };
  }

  startRound(n) {
    const w = this.genWorld(n);
    const msg = { t: "round", seq: ++this.hostSeq, n, start: Date.now(), beacons: w.beacons, sparks: w.sparks };
    this.applyRound(msg);
    this.net.send(msg);
  }

  snapshot() {
    const w = {
      t: "world", seq: this.world.seq, round: this.world.round, start: this.world.start,
      beacons: this.world.beacons.map(b => ({ id: b.id, x: b.x, y: b.y, cap: b.cap, e: Math.round(b.e), lit: b.lit })),
      sparks: this.world.sparks.map(s => ({ id: s.id, x: s.x, y: s.y }))
    };
    if (this.world.win && Date.now() < this.world.win.until) {
      w.win = { n: this.world.win.n, ms: this.world.win.ms, nextIn: Math.max(1, Math.ceil((this.world.win.until - Date.now()) / 1000)), top: this.world.win.top };
    }
    return w;
  }

  sendWelcome(to) { this.net.send({ t: "welcome", to, world: this.snapshot() }); }

  hostTick(now, dt) {
    if (!this.net.amHost() || !this.world.ready) return;
    const target = 24 + 6 * this.world.beacons.length;
    if (this.world.sparks.length < target && now - this.spawnAt > 700) {
      this.spawnAt = now;
      const batch = [];
      const count = target - this.world.sparks.length > 6 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const x = rand(120, WORLD_W - 120), y = rand(120, WORLD_H - 120);
        if (this.world.beacons.some(b => dist(b.x, b.y, x, y) < 140)) continue;
        batch.push({ id: this.net.selfId + "-" + (++this.sparkSeq), x: Math.round(x), y: Math.round(y) });
      }
      if (batch.length) {
        const msg = { t: "spawn", s: batch };
        this.applySpawn(msg);
        this.net.send(msg);
      }
    }
    if (this.world.win && now > this.world.win.until) {
      const next = this.world.round + 1;
      this.world.win = null;
      this.startRound(next);
    }
    this.snapAcc += dt;
    if (this.snapAcc > 2) {
      this.snapAcc = 0;
      const w = this.snapshot();
      w.seq = ++this.hostSeq;
      this.net.send(w);
    }
  }

  tryPulse() {
    if (this.attractMode || !this.world.ready || !this.self) return;
    const now = Date.now();
    if (now - this.pulseAt < 5000) return;
    this.pulseAt = now;
    this.net.send({ t: "pulse", x: Math.round(this.self.x), y: Math.round(this.self.y) });
  }
  tryGift() {
    if (this.attractMode || !this.world.ready || !this.self) return;
    const now = Date.now();
    if (now - this.giftAt < 1200 || this.self.e < 5) return;
    let best = null, bd = 130;
    for (const p of this.players.values()) {
      const d = dist(p.x, p.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    this.giftAt = now;
    const a = Math.min(25, Math.floor(this.self.e));
    this.self.e -= a;
    this.floater(this.self.x, this.self.y - 30, "−" + a + "⚡", "#ffd166");
    this.net.send({ t: "gift", to: best.id, a });
  }
  tryEmote(k) {
    if (this.attractMode || !this.world.ready) return;
    const now = Date.now();
    if (now - this.emoteAt < 600) return;
    this.emoteAt = now;
    this.net.send({ t: "emote", k });
  }

  nearestBeacon() {
    if (!this.self) return null;
    let best = null, bd = 150;
    for (const b of this.world.beacons) {
      if (b.lit) continue;
      const d = dist(b.x, b.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  nearestPlayer() {
    if (!this.self) return null;
    let best = null, bd = 130;
    for (const p of this.players.values()) {
      const d = dist(p.x, p.y, this.self.x, this.self.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  update(now, dt) {
    const t = now / 1000;
    this.fog.forEach(f => {
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.x < -f.r) f.x = WORLD_W + f.r; if (f.x > WORLD_W + f.r) f.x = -f.r;
      if (f.y < -f.r) f.y = WORLD_H + f.r; if (f.y > WORLD_H + f.r) f.y = -f.r;
    });
    if (this.attractMode) {
      this.cam.x = WORLD_W / 2 + Math.cos(t * 0.07) * 420;
      this.cam.y = WORLD_H / 2 + Math.sin(t * 0.05) * 260;
      this.cam.zoom = lerp(this.cam.zoom, this.cam.tz, 1 - Math.exp(-dt * 3));
      this.updateParticles(dt);
      return;
    }
    if (!this.self) return;
    const s = this.self;
    if (this.world.ready) {
      let dx = 0, dy = 0;
      if (this.keys.has("w") || this.keys.has("arrowup") || this.keys.has("ц")) dy -= 1;
      if (this.keys.has("s") || this.keys.has("arrowdown") || this.keys.has("ы")) dy += 1;
      if (this.keys.has("a") || this.keys.has("arrowleft") || this.keys.has("ф")) dx -= 1;
      if (this.keys.has("d") || this.keys.has("arrowright") || this.keys.has("в")) dx += 1;
      if (this.joy.active) { dx = this.joy.dx; dy = this.joy.dy; }
      const dl = Math.hypot(dx, dy);
      if (dl > 1) { dx /= dl; dy /= dl; }
      const moving = dl > 0.1;
      const sprint = (this.keys.has("shift")) && moving && s.e > 0;
      s.s = sprint;
      const speed = sprint ? 460 : 280;
      const k = 1 - Math.exp(-dt * 8);
      s.vx = lerp(s.vx, dx * speed, k);
      s.vy = lerp(s.vy, dy * speed, k);
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x < 20) { s.x = 20; s.vx *= -0.4; }
      if (s.x > WORLD_W - 20) { s.x = WORLD_W - 20; s.vx *= -0.4; }
      if (s.y < 20) { s.y = 20; s.vy *= -0.4; }
      if (s.y > WORLD_H - 20) { s.y = WORLD_H - 20; s.vy *= -0.4; }
      if (sprint) s.e = Math.max(0, s.e - 3 * dt);
      for (const sp of this.world.sparks) {
        if (!sp.pending && dist(sp.x, sp.y, s.x, s.y) < 34) { sp.pending = true; this.net.send({ t: "pick", id: sp.id }); }
      }
      const b = this.nearestBeacon();
      if (this.feedHeld && b && s.e >= 1) {
        this.feedAcc += dt;
        s.feedUntil = performance.now() + 400;
        if (this.feedAcc >= 0.25) {
          this.feedAcc = 0;
          const a = Math.min(9, Math.floor(s.e));
          if (a > 0) { s.e -= a; this.net.send({ t: "feed", b: b.id, a }); AudioEngine.feedTick(); }
        }
      } else this.feedAcc = 0.2;
      this.moveAcc += dt;
      const rate = this.rosterArr.length > 16 ? 0.25 : this.rosterArr.length > 8 ? 0.166 : 0.1;
      if (this.moveAcc >= rate && !document.hidden) {
        this.moveAcc = 0;
        this.net.send({ t: "move", x: Math.round(s.x), y: Math.round(s.y), vx: Math.round(s.vx), vy: Math.round(s.vy), e: Math.floor(s.e), s: sprint ? 1 : 0, d: s.delivered });
      }
      this.hostTick(Date.now(), dt);
    }
    for (const p of this.players.values()) {
      const k = 1 - Math.exp(-dt * 12);
      p.x = lerp(p.x, p.tx, k);
      p.y = lerp(p.y, p.ty, k);
    }
    this.trailAcc += dt;
    if (this.trailAcc > 0.03) {
      this.trailAcc = 0;
      const maxTrail = this.rosterArr.length > 20 ? 14 : 26;
      const push = p => { p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > maxTrail) p.trail.shift(); };
      push(s);
      for (const p of this.players.values()) push(p);
    }
    const lookX = s.x + s.vx * 0.3, lookY = s.y + s.vy * 0.3;
    const ck = 1 - Math.exp(-dt * 5);
    this.cam.x = lerp(this.cam.x, lookX, ck);
    this.cam.y = lerp(this.cam.y, lookY, ck);
    this.cam.tz = clamp(this.cam.tz, 0.55, 1.5);
    this.cam.zoom = lerp(this.cam.zoom, this.cam.tz - (s.s ? 0.04 : 0), 1 - Math.exp(-dt * 4));
    this.cam.shake *= Math.exp(-dt * 6);
    const vw = this.cw / this.cam.zoom, vh = this.ch / this.cam.zoom;
    this.cam.x = vw < WORLD_W ? clamp(this.cam.x, vw / 2, WORLD_W - vw / 2) : WORLD_W / 2;
    this.cam.y = vh < WORLD_H ? clamp(this.cam.y, vh / 2, WORLD_H - vh / 2) : WORLD_H / 2;
    if (this.world.win && Date.now() < this.world.win.until && now - this.fireworkAt > 350) {
      this.fireworkAt = now;
      const lit = this.world.beacons.filter(b => b.lit);
      if (lit.length) {
        const b = lit[Math.floor(Math.random() * lit.length)];
        this.particles.push({ x: b.x + rand(-40, 40), y: b.y - 80, vx: rand(-60, 60), vy: rand(-420, -300), life: 1.1, age: 0, r: 3, color: PALETTE[Math.floor(Math.random() * PALETTE.length)], grav: 260, drag: 0.4, rocket: true });
      }
    }
    this.updateParticles(dt);
    this.pulses = this.pulses.filter(p => now - p.t0 < 700);
    this.beams = this.beams.filter(b => now - b.t0 < 500);
    this.pings = this.pings.filter(p => now - p.t0 < 2500);
    this.floaters = this.floaters.filter(f => now - f.t0 < 900);
    this.hudAcc += dt;
    if (this.hudAcc > 0.25) { this.hudAcc = 0; this.syncHud(); }
    this.mmAcc += dt;
    if (this.mmAcc > 0.1) { this.mmAcc = 0; this.drawMinimap(); }
  }

  updateParticles(dt) {
    const cap = this.quality === "low" ? 260 : 700;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        if (p.rocket) this.burst(p.x, p.y, p.color, this.quality === "low" ? 16 : 36, 240);
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      p.vx *= Math.exp(-dt * p.drag);
      p.vy *= Math.exp(-dt * p.drag);
      p.vy += (p.grav || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  burst(x, y, color, n, speed) {
    const cap = this.quality === "low" ? 260 : 700;
    for (let i = 0; i < n && this.particles.length < cap; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(speed * 0.3, speed);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), age: 0, r: rand(1.5, 3.5), color, grav: 60, drag: 2.2 });
    }
  }
  floater(x, y, text, color) { this.floaters.push({ x, y, text, color, t0: performance.now() }); }

  syncHud() {
    const s = this.self;
    if (!s) return;
    this.el.energyNum.textContent = Math.floor(s.e);
    this.el.delNum.textContent = s.delivered;
    this.el.roundNum.textContent = this.world.round || 1;
    this.el.pips.innerHTML = "";
    this.world.beacons.forEach(b => {
      const sp = document.createElement("span");
      sp.textContent = "◆";
      if (b.lit) sp.className = "lit";
      this.el.pips.append(sp);
    });
    for (const [id, row] of this.rosterRows) {
      const p = id === this.net.selfId ? s : this.players.get(id);
      row.e.textContent = "⚡" + (p ? Math.floor(p.e) : 0);
      row.d.textContent = "★" + (p ? p.delivered : 0);
    }
    const cd = Math.max(0, 5000 - (Date.now() - this.pulseAt));
    this.el.pulseRing.style.strokeDashoffset = (163.4 * (1 - cd / 5000)).toFixed(1);
    this.el.pulseBtn.classList.toggle("cooling", cd > 0);
    this.el.tPulse.classList.toggle("cooling", cd > 0);
    this.el.pulseCd.textContent = cd > 0 ? Math.ceil(cd / 1000) : "";
    const b = this.nearestBeacon(), np = this.nearestPlayer();
    let hint = "Собирай искры ✦", hot = false;
    if (b) { hint = this.coarse ? "Держи ⚡ — влей энергию в маяк" : "Держи E — влей энергию в маяк"; hot = true; }
    else if (np && s.e >= 5) { hint = this.coarse ? "ДАР — поделиться (25⚡)" : "Q — поделиться энергией (25⚡)"; hot = true; }
    this.el.ctxHint.textContent = hint;
    this.el.ctxHint.classList.toggle("hot", hot);
    if (this.world.win && !this.el.winOverlay.hidden) {
      const left = Math.max(0, Math.ceil((this.world.win.until - Date.now()) / 1000));
      this.el.winCount.textContent = "Новая ночь через " + left + "…";
    }
    const anyFeed = performance.now();
    for (const p of this.players.values()) {
      if (p.feedUntil > anyFeed) {
        const b = this.world.beacons.find(x => !x.lit && dist(x.x, x.y, p.x, p.y) < 170);
        if (b) this.stream(p.x, p.y, b.x, b.y - 40, p.color);
      }
    }
    if (s.feedUntil > anyFeed) {
      const b = this.nearestBeacon();
      if (b) this.stream(s.x, s.y, b.x, b.y - 40, s.color);
    }
  }

  stream(x1, y1, x2, y2, color) {
    const cap = this.quality === "low" ? 260 : 700;
    for (let i = 0; i < 3 && this.particles.length < cap; i++) {
      const t = Math.random();
      const d = dist(x1, y1, x2, y2) || 1;
      this.particles.push({
        x: lerp(x1, x2, t) + rand(-8, 8), y: lerp(y1, y2, t) + rand(-8, 8),
        vx: (x2 - x1) / d * 160, vy: (y2 - y1) / d * 160,
        life: 0.4, age: 0, r: 2, color: Math.random() < 0.5 ? color : "#3fd8ff", grav: 0, drag: 0.2
      });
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
    d.className = "toast " + (type || "info");
    d.textContent = text;
    this.el.toasts.append(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 320); }, 3600);
  }

  frame(now) {
    const dt = clamp(now - this.last, 0, 50) / 1000;
    this.last = now;
    this.update(now, dt);
    this.render(now);
    requestAnimationFrame(t => this.frame(t));
  }

  render(now) {
    const g = this.cx, t = now / 1000;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = this.skyGrad;
    g.fillRect(0, 0, this.cw, this.ch);
    g.save();
    for (const st of this.stars) {
      const sx = ((st.x * this.cw - this.cam.x * 0.06) % this.cw + this.cw) % this.cw;
      const sy = ((st.y * this.ch - this.cam.y * 0.06) % this.ch + this.ch) % this.ch;
      g.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.4 + st.ph));
      g.fillStyle = "#f7edd8";
      g.fillRect(sx, sy, st.r, st.r);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "screen";
    const bands = [["#9dff3f", 0.05, 0.9], ["#3fd8ff", 0.06, 1.4], ["#ff4fd8", 0.04, 2.1]];
    bands.forEach(([col, al, off], i) => {
      g.beginPath();
      const baseY = this.ch * (0.18 + i * 0.14);
      g.moveTo(0, baseY);
      for (let x = 0; x <= this.cw; x += 40) {
        g.lineTo(x, baseY + Math.sin(x * 0.004 + t * 0.25 + off) * 46 + Math.sin(x * 0.0013 - t * 0.12 + off) * 70);
      }
      g.lineTo(this.cw, baseY + 150); g.lineTo(0, baseY + 150); g.closePath();
      const bg = g.createLinearGradient(0, baseY - 60, 0, baseY + 150);
      bg.addColorStop(0, rgba(col, 0)); bg.addColorStop(0.5, rgba(col, al)); bg.addColorStop(1, rgba(col, 0));
      g.fillStyle = bg; g.fill();
    });
    g.globalCompositeOperation = "source-over";
    g.restore();
    const shx = (Math.random() - 0.5) * this.cam.shake, shy = (Math.random() - 0.5) * this.cam.shake;
    g.save();
    g.translate(this.cw / 2, this.ch / 2);
    g.scale(this.cam.zoom, this.cam.zoom);
    g.translate(-this.cam.x + shx, -this.cam.y + shy);
    const vw = this.cw / this.cam.zoom, vh = this.ch / this.cam.zoom;
    const vx1 = this.cam.x - vw / 2 - 80, vy1 = this.cam.y - vh / 2 - 80, vx2 = this.cam.x + vw / 2 + 80, vy2 = this.cam.y + vh / 2 + 160;
    const inView = (x, y, m = 0) => x > vx1 - m && x < vx2 + m && y > vy1 - m && y < vy2 + m;
    g.strokeStyle = rgba("#3fd8ff", 0.1);
    g.lineWidth = 3;
    g.strokeRect(0, 0, WORLD_W, WORLD_H);
    if (this.glowOn) {
      g.globalCompositeOperation = "screen";
      for (const f of this.fog) {
        if (!inView(f.x, f.y, f.r)) continue;
        g.globalAlpha = 0.05;
        g.drawImage(glowSprite("#b18cff"), f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    g.lineWidth = 2;
    for (const gr of this.grass) {
      if (!inView(gr.x, gr.y)) continue;
      const sway = Math.sin(t * 1.2 + gr.ph) * 4;
      g.strokeStyle = gr.c;
      g.beginPath();
      g.moveTo(gr.x, gr.y);
      g.quadraticCurveTo(gr.x + sway * 0.5, gr.y - gr.h * 0.6, gr.x + sway, gr.y - gr.h);
      g.moveTo(gr.x + 4, gr.y);
      g.quadraticCurveTo(gr.x + 4 + sway * 0.4, gr.y - gr.h * 0.5, gr.x + 4 + sway * 0.8, gr.y - gr.h * 0.75);
      g.stroke();
    }
    for (const m of this.mush) {
      if (!inView(m.x, m.y)) continue;
      const glow = 0.3 + 0.15 * Math.sin(t * 2 + m.ph);
      if (this.glowOn) { g.globalCompositeOperation = "lighter"; g.globalAlpha = glow; g.drawImage(glowSprite("#3fd8ff"), m.x - 24 * m.s, m.y - 30 * m.s, 48 * m.s, 48 * m.s); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
      g.fillStyle = "#2a2158";
      g.fillRect(m.x - 2 * m.s, m.y - 8 * m.s, 4 * m.s, 9 * m.s);
      g.fillStyle = rgba("#3fd8ff", 0.75);
      g.beginPath(); g.ellipse(m.x, m.y - 9 * m.s, 7 * m.s, 4.5 * m.s, 0, Math.PI, 0); g.fill();
    }
    for (const mo of this.motes) {
      const mx = mo.x + Math.sin(t * mo.sp + mo.ph) * 30, my = mo.y + Math.cos(t * mo.sp * 0.7 + mo.ph) * 22;
      if (!inView(mx, my)) continue;
      g.globalAlpha = 0.16 + 0.1 * Math.sin(t * 2 + mo.ph);
      g.fillStyle = mo.c;
      g.beginPath(); g.arc(mx, my, 1.6, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    this.world.beacons.forEach((b, bi) => {
      if (!inView(b.x, b.y, 600)) return;
      if (b.lit && this.glowOn) {
        g.globalCompositeOperation = "lighter";
        const beam = g.createLinearGradient(0, b.y - 620, 0, b.y - 80);
        beam.addColorStop(0, rgba("#3fd8ff", 0)); beam.addColorStop(1, rgba("#3fd8ff", 0.3));
        g.fillStyle = beam;
        g.fillRect(b.x - 14, b.y - 620, 28, 540);
        g.globalAlpha = 0.5 + 0.12 * Math.sin(t * 3 + bi);
        g.drawImage(glowSprite("#3fd8ff"), b.x - 160, b.y - 200, 320, 320);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      g.fillStyle = "#1a1546";
      g.beginPath(); g.ellipse(b.x, b.y, 40, 15, 0, 0, 7); g.fill();
      g.strokeStyle = rgba("#3fd8ff", 0.3); g.lineWidth = 2; g.stroke();
      g.lineWidth = 5;
      g.strokeStyle = rgba("#3fd8ff", 0.15);
      g.beginPath(); g.arc(b.x, b.y, 48, 0, Math.PI * 2); g.stroke();
      if (!b.lit) {
        g.strokeStyle = "#3fd8ff";
        g.beginPath(); g.arc(b.x, b.y, 48, -Math.PI / 2, -Math.PI / 2 + (b.e / b.cap) * Math.PI * 2); g.stroke();
      } else {
        g.strokeStyle = rgba("#c6ff6b", 0.8);
        g.beginPath(); g.arc(b.x, b.y, 48, 0, Math.PI * 2); g.stroke();
      }
      const cg = g.createLinearGradient(0, b.y - 92, 0, b.y - 8);
      cg.addColorStop(0, rgba("#3fd8ff", b.lit ? 0.85 : 0.2));
      cg.addColorStop(1, rgba("#221a5e", 0.9));
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(b.x, b.y - 92); g.lineTo(b.x + 14, b.y - 58); g.lineTo(b.x + 10, b.y - 10);
      g.lineTo(b.x - 10, b.y - 10); g.lineTo(b.x - 14, b.y - 58); g.closePath();
      g.fill();
      g.strokeStyle = rgba("#3fd8ff", b.lit ? 1 : 0.6); g.lineWidth = 1.5; g.stroke();
      g.beginPath(); g.moveTo(b.x, b.y - 92); g.lineTo(b.x, b.y - 10); g.strokeStyle = rgba("#f7edd8", 0.25); g.stroke();
      const coreA = b.lit ? 0.9 : 0.3 + 0.2 * Math.sin(t * 2.5 + bi);
      g.fillStyle = rgba(b.lit ? "#f7edd8" : "#3fd8ff", coreA);
      g.beginPath(); g.arc(b.x, b.y - 52, b.lit ? 6 : 4, 0, 7); g.fill();
      if (b.lit) {
        for (let k = 0; k < 5; k++) {
          const a = t * 1.4 + k * Math.PI * 2 / 5;
          g.fillStyle = rgba("#c6ff6b", 0.8);
          g.beginPath(); g.arc(b.x + Math.cos(a) * 58, b.y - 50 + Math.sin(a) * 22, 2.2, 0, 7); g.fill();
        }
      }
      g.font = "700 11px 'JetBrains Mono', monospace";
      g.textAlign = "center";
      g.fillStyle = rgba("#3fd8ff", 0.85);
      g.fillText(b.lit ? "МАЯК " + (bi + 1) + " ✦" : "МАЯК " + (bi + 1) + " · " + Math.floor(b.e / b.cap * 100) + "%", b.x, b.y + 30);
    });
    for (const s of this.world.sparks) {
      if (!inView(s.x, s.y)) continue;
      const bob = Math.sin(t * 2 + s.x * 0.01) * 4;
      const y = s.y + bob;
      const al = s.pending ? 0.3 : 1;
      if (this.glowOn) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.5 * al;
        g.drawImage(glowSprite("#9dff3f"), s.x - 24, y - 24, 48, 48);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      g.save();
      g.translate(s.x, y);
      g.rotate(t * 0.8 + s.x);
      g.globalAlpha = al;
      g.fillStyle = "#c6ff6b";
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, r = i % 2 ? 2.6 : 7;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
      g.fillStyle = "#f7ffd8";
      g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fill();
      g.restore();
      g.globalAlpha = 1;
    }
    for (const p of this.pings) {
      const age = (now - p.t0) / 2500;
      g.save();
      g.translate(p.x, p.y);
      g.globalAlpha = 1 - age;
      g.strokeStyle = p.color; g.lineWidth = 2;
      const rr2 = (age * 3 % 1) * 70;
      g.beginPath(); g.arc(0, 0, rr2, 0, 7); g.stroke();
      g.rotate(t * 2);
      g.strokeRect(-9, -9, 18, 18);
      g.rotate(-t * 2);
      g.font = "600 11px Manrope, sans-serif"; g.textAlign = "center";
      g.fillStyle = p.color;
      g.fillText(p.name + " → сюда!", 0, -22);
      g.restore();
      g.globalAlpha = 1;
    }
    for (const b of this.beams) {
      const age = (now - b.t0) / 500;
      g.globalAlpha = 1 - age;
      const lg = g.createLinearGradient(b.x1, b.y1, b.x2, b.y2);
      lg.addColorStop(0, b.color); lg.addColorStop(1, "#ffd166");
      g.strokeStyle = lg; g.lineWidth = 3;
      g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();
      const px = lerp(b.x1, b.x2, age), py = lerp(b.y1, b.y2, age);
      if (this.glowOn) { g.globalCompositeOperation = "lighter"; g.drawImage(glowSprite("#ffd166"), px - 16, py - 16, 32, 32); g.globalCompositeOperation = "source-over"; }
      g.globalAlpha = 1;
    }
    const drawFly = (p, isSelf) => {
      if (!inView(p.x, p.y, 120)) return;
      const glowScale = 1 + Math.min(p.delivered || 0, 1200) / 1200 * 0.8;
      if (p.trail.length > 1) {
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < p.trail.length; i++) {
          const tr = p.trail[i], f = i / p.trail.length;
          g.globalAlpha = f * (p.s ? 0.45 : 0.28);
          g.fillStyle = p.color;
          g.beginPath(); g.arc(tr.x, tr.y, 2 + f * 5, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      if (this.glowOn) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.55;
        const hr = 34 * glowScale;
        g.drawImage(glowSprite(p.color), p.x - hr, p.y - hr, hr * 2, hr * 2);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      const flap = Math.sin(t * 22 + p.phase) * 0.35;
      g.fillStyle = "rgba(247,237,216,0.3)";
      g.save(); g.translate(p.x, p.y);
      g.save(); g.rotate(-0.5 - flap); g.beginPath(); g.ellipse(-8, -5, 10, 4.5, 0, 0, 7); g.fill(); g.restore();
      g.save(); g.rotate(0.5 + flap); g.beginPath(); g.ellipse(8, -5, 10, 4.5, 0, 0, 7); g.fill(); g.restore();
      g.restore();
      g.fillStyle = rgba(p.color, 0.85);
      g.beginPath(); g.arc(p.x, p.y, 8, 0, 7); g.fill();
      g.fillStyle = "#fff7e0";
      g.beginPath(); g.arc(p.x, p.y, 4.5, 0, 7); g.fill();
      const dots = Math.min(10, Math.floor((p.e || 0) / 10));
      for (let k = 0; k < dots; k++) {
        const a = t * 1.6 + k * Math.PI * 2 / Math.max(dots, 1);
        const or = 20 + glowScale * 4;
        g.fillStyle = rgba("#ffd166", 0.85);
        g.beginPath(); g.arc(p.x + Math.cos(a) * or, p.y + Math.sin(a) * or * 0.6, 2.2, 0, 7); g.fill();
      }
      if (isSelf) {
        g.strokeStyle = "rgba(247,237,216,0.35)";
        g.lineWidth = 1.5;
        g.setLineDash([4, 5]);
        g.save(); g.translate(p.x, p.y); g.rotate(t * 0.8);
        g.beginPath(); g.arc(0, 0, 16, 0, 7); g.stroke();
        g.restore();
        g.setLineDash([]);
      }
      const rank = rankOf(p.delivered || 0);
      g.textAlign = "center";
      g.font = "600 12px Manrope, sans-serif";
      g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,0.85)";
      const label = (this.net && p.id === this.net.hostId ? "♛ " : "") + p.name;
      g.strokeText(label, p.x, p.y - 28);
      g.fillStyle = "#f7edd8";
      g.fillText(label, p.x, p.y - 28);
      if (rank > 0) {
        g.font = "9px Manrope, sans-serif";
        g.fillStyle = "#ffd166";
        g.fillText("★".repeat(rank), p.x, p.y - 41);
      }
      if (p.emote && p.emote.until > now) {
        const ef = 1 - (p.emote.until - now) / 1600;
        g.font = Math.round(24 + Math.sin(ef * Math.PI) * 8) + "px sans-serif";
        g.globalAlpha = ef > 0.8 ? (1 - ef) * 5 : 1;
        g.fillText(EMOTES[p.emote.k], p.x, p.y - 58 - ef * 24 - (p.bubble && p.bubble.until > now ? 26 : 0));
        g.globalAlpha = 1;
      }
      if (p.bubble && p.bubble.until > now) {
        const txt = p.bubble.text.length > 30 ? p.bubble.text.slice(0, 29) + "…" : p.bubble.text;
        g.font = "600 12px Manrope, sans-serif";
        const tw = g.measureText(txt).width + 16;
        const bx = p.x - tw / 2, by = p.y - 74;
        g.globalAlpha = Math.min(1, (p.bubble.until - now) / 500);
        g.fillStyle = "rgba(11,10,46,0.92)";
        rr(g, bx, by, tw, 24, 8); g.fill();
        g.strokeStyle = rgba(p.color, 0.5); g.lineWidth = 1; g.stroke();
        g.beginPath(); g.moveTo(p.x - 4, by + 24); g.lineTo(p.x + 4, by + 24); g.lineTo(p.x, by + 30); g.closePath();
        g.fillStyle = "rgba(11,10,46,0.92)"; g.fill();
        g.fillStyle = "#f7edd8";
        g.fillText(txt, p.x, by + 16);
        g.globalAlpha = 1;
      }
    };
    for (const p of this.players.values()) drawFly(p, false);
    if (this.self && !this.attractMode) drawFly(this.self, true);
    for (const p of this.pulses) {
      const age = (now - p.t0) / 700;
      g.globalAlpha = (1 - age) * 0.7;
      g.strokeStyle = "#ff4fd8";
      g.lineWidth = 3 / (age + 0.3);
      g.beginPath(); g.arc(p.x, p.y, age * 260, 0, 7); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, age * 260 * 0.72, 0, 7); g.stroke();
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "lighter";
    for (const p of this.particles) {
      const f = 1 - p.age / p.life;
      g.globalAlpha = f * 0.9;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.r * (0.5 + f * 0.5), 0, 7); g.fill();
      if (p.rocket && this.glowOn) { g.globalAlpha = f * 0.5; g.drawImage(glowSprite(p.color), p.x - 12, p.y - 12, 24, 24); }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.textAlign = "center";
    for (const f of this.floaters) {
      const age = (now - f.t0) / 900;
      g.globalAlpha = 1 - age;
      g.font = "700 13px 'JetBrains Mono', monospace";
      g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,0.85)";
      g.strokeText(f.text, f.x, f.y - age * 40);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y - age * 40);
    }
    g.globalAlpha = 1;
    g.restore();
    g.drawImage(this.vignette, 0, 0, this.cw, this.ch);
  }

  drawMinimap() {
    const g = this.mmx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = "#0b0a2e";
    g.fillRect(0, 0, this.mmw, this.mmh);
    const sx = this.mmw / WORLD_W, sy = this.mmh / WORLD_H;
    g.fillStyle = rgba("#9dff3f", 0.7);
    for (const s of this.world.sparks) g.fillRect(s.x * sx - 0.5, s.y * sy - 0.5, 1.5, 1.5);
    for (const b of this.world.beacons) {
      g.fillStyle = b.lit ? "#3fd8ff" : rgba("#3fd8ff", 0.35);
      g.beginPath(); g.arc(b.x * sx, b.y * sy, b.lit ? 3.5 : 2.5, 0, 7); g.fill();
      if (b.lit) { g.fillStyle = rgba("#3fd8ff", 0.2); g.beginPath(); g.arc(b.x * sx, b.y * sy, 7, 0, 7); g.fill(); }
    }
    const now = performance.now();
    for (const p of this.pings) {
      const age = (now - p.t0) / 2500;
      g.strokeStyle = rgba(p.color, 1 - age);
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(p.x * sx, p.y * sy, 3 + age * 10, 0, 7); g.stroke();
    }
    for (const p of this.players.values()) {
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x * sx, p.y * sy, 2.4, 0, 7); g.fill();
    }
    if (this.self && !this.attractMode) {
      g.fillStyle = this.self.color;
      g.beginPath(); g.arc(this.self.x * sx, this.self.y * sy, 3, 0, 7); g.fill();
      g.strokeStyle = "#f7edd8"; g.lineWidth = 1;
      g.beginPath(); g.arc(this.self.x * sx, this.self.y * sy, 4.5, 0, 7); g.stroke();
      const vw = this.cw / this.cam.zoom * sx, vh = this.ch / this.cam.zoom * sy;
      g.strokeStyle = "rgba(247,237,216,0.35)";
      g.strokeRect(this.cam.x * sx - vw / 2, this.cam.y * sy - vh / 2, vw, vh);
    }
  }
}
