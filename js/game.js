const MG = (() => {
  const CELL = 640, NB = 2, MAXP = 620, SAVE_V = 6, CAP0 = 300;
  const UPG = [
    { k: "speed", n: "Световой шаг", d: "+8% скорости", ic: "➤", cost: [40, 80, 140, 220] },
    { k: "magnet", n: "Магнит искр", d: "+16 радиус сбора", ic: "◎", cost: [35, 70, 120, 190] },
    { k: "bag", n: "Световой мешок", d: "+120 к запасу ⚡", ic: "⬢", cost: [50, 100, 170, 260] },
    { k: "pulse", n: "Отдача", d: "+20% силы импульса", ic: "✦", cost: [45, 90, 150, 230] },
    { k: "flow", n: "Поток", d: "+25% вливания", ic: "≋", cost: [50, 95, 160, 240] },
    { k: "core", n: "Тёплое ядро", d: "+25 жара и regen", ic: "❤", cost: [45, 85, 145, 215] },
    { k: "halo", n: "Ореол", d: "+80 радиус света", ic: "☀", cost: [30, 60, 105, 165] },
    { k: "luck", n: "Удача искр", d: "+15% шанс ×2", ic: "✧", cost: [60, 110, 180, 270] }
  ];
  const BIO = [
    { n: "Луг", sky: ["#05041a", "#0b0a2e", "#161244", "#0e2f4a"], tint: "#9dff3f", grass: "#1d5a66", spark: "#c6ff6b", dark: .68, bonus: 0, shadows: 1 },
    { n: "Низина", sky: ["#04061f", "#0a1030", "#12224a", "#0d3350"], tint: "#3fd8ff", grass: "#17506b", spark: "#7fe9ff", dark: .74, bonus: 1, shadows: 2 },
    { n: "Кристаллы", sky: ["#0a0420", "#170a35", "#241056", "#3a1160"], tint: "#ff4fd8", grass: "#4a2170", spark: "#ff8ae8", dark: .7, bonus: 3, shadows: 2 },
    { n: "Чаща", sky: ["#08030f", "#12061c", "#1c0a2a", "#2a0d24"], tint: "#ff5470", grass: "#3a1030", spark: "#ffb703", dark: .84, bonus: 5, shadows: 3 }
  ];
  const EMOTES = ["❤️", "✨", "😂", "👋"];
  const clampI = v => { const n = int(v, 0); return n > 100000 ? 100000 : n < -100000 ? -100000 : n; };
  const hs = a => { a |= 0; a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); return (a ^ (a >>> 16)) >>> 0; };
  const seedOf = s => { let x = 2166136261 | 0; const t = String(s || "meadow"); for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619); return hs(x) | 0; };
  const rngOf = (seed, cx, cy) => { let a = hs(hs(seed) ^ Math.imul(cx, 0x27d4eb2d) ^ Math.imul(cy, 0x165667b1)) | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const dst = (a, b, c, d) => Math.hypot(num(c, 0) - num(a, 0), num(b, 0) - num(d, 0));
  const rgba = (hex, a) => { const r = parseInt(hex.slice(1, 3), 16) || 0, g = parseInt(hex.slice(3, 5), 16) || 0, b = parseInt(hex.slice(5, 7), 16) || 0; return "rgba(" + r + "," + g + "," + b + "," + clamp(num(a, 1), 0, 1) + ")"; };
  const glowCache = new Map();
  const glow = color => {
    let cv = glowCache.get(color);
    if (cv) return cv;
    cv = document.createElement("canvas"); cv.width = cv.height = 96;
    const g = cv.getContext("2d");
    const rg = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    rg.addColorStop(0, rgba(color, .9)); rg.addColorStop(.3, rgba(color, .36)); rg.addColorStop(.65, rgba(color, .1)); rg.addColorStop(1, rgba(color, 0));
    g.fillStyle = rg; g.fillRect(0, 0, 96, 96);
    glowCache.set(color, cv);
    return cv;
  };
  const Sound = {
    ctx: null, gain: null, muted: Store.get("lug-mg-mute", "0") === "1",
    init() {
      if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.gain = this.ctx.createGain();
        this.gain.gain.value = this.muted ? 0 : .5;
        this.gain.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
    },
    setMuted(m) { this.muted = m; Store.set("lug-mg-mute", m ? "1" : "0"); try { if (this.gain) this.gain.gain.setTargetAtTime(m ? 0 : .5, this.ctx.currentTime, .04); } catch (e) {} },
    tone(f, dur, vol, type, slide) {
      if (!this.ctx || this.muted) return;
      try {
        const c = this.ctx, t = c.currentTime;
        const o = c.createOscillator(); o.type = type || "sine";
        o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + .008);
        g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(g); g.connect(this.gain);
        o.start(t); o.stop(t + dur + .02);
      } catch (e) {}
    },
    pick() { this.tone([523, 659, 784, 880][Math.floor(Math.random() * 4)], .18, .1); },
    feed() { this.tone(280 + Math.random() * 50, .07, .03, "triangle", 360); },
    lit() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, .6, .12), i * 90)); },
    night() { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, .8, .11), i * 130)); },
    pulse() { this.tone(120, .3, .13, "sawtooth", 45); },
    hurt() { this.tone(200, .16, .09, "square", 70); },
    die() { [440, 330, 247, 165].forEach((f, i) => setTimeout(() => this.tone(f, .7, .12), i * 150)); },
    born() { [330, 440, 587, 784].forEach((f, i) => setTimeout(() => this.tone(f, .45, .1), i * 80)); },
    buy() { this.tone(784, .22, .1); setTimeout(() => this.tone(1175, .3, .09), 80); },
    warp() { this.tone(400, .4, .09, "triangle", 2400); },
    nope() { this.tone(190, .12, .06, "square", 130); },
    chat() { this.tone(620, .07, .05, "sine", 900); }
  };

  class Game {
    constructor(host, room) {
      this.host = host;
      this.room = String(room || CFG.room).slice(0, 40);
      this.seed = seedOf(this.room);
      this.tab = ME.id.slice(0, 8) + "-" + Math.random().toString(36).slice(2, 8);
      this.cells = new Map();
      this.players = new Map();
      this.roster = [];
      this.hostTab = this.tab;
      this.joined = Date.now();
      this.st = { taken: new Map(), beacons: new Map([["0:0", { e: 0, lit: true, c: {} }]]), night: 1, lit: 0 };
      this.upg = {}; this.spent = 0;
      UPG.forEach(u => this.upg[u.k] = 0);
      this.parts = []; this.pulses = []; this.floats = []; this.pings = []; this.beams = [];
      this.keys = new Set();
      this.feeding = false; this.feedAcc = 0;
      this.cdPulse = 0; this.cdGift = 0; this.cdWarp = 0; this.cdPing = 0; this.hurtAt = 0;
      this.accMove = 0; this.accHud = 0; this.accRadar = 0; this.accSave = 0; this.accPush = 0; this.accFlush = 0; this.accPrune = 0;
      this.dirty = new Set();
      this.paused = false; this.dead = false; this.running = true;
      this.cam = { x: 512, y: 620, z: 1, shake: 0 };
      this.flash = 0; this.zoomWish = 1;
      this.joy = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
      this.coarse = window.matchMedia && matchMedia("(pointer:coarse)").matches;
      this.errAt = 0; this.saveState = "—";
      this.self = { x: 512 + (Math.random() * 200 - 100), y: 700, vx: 0, vy: 0, e: 0, h: 100, score: 0, sparks: 0, deaths: 0, playMs: 0, sprint: false, bubble: null, emote: null, feedUntil: 0 };
      this.stars = [];
      for (let i = 0; i < 90; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.4, p: Math.random() * 7 });
      this.build();
      this.bind();
      this.resize();
      this.net();
      this.restore();
      this.last = performance.now();
      this.raf = requestAnimationFrame(t => this.loop(t));
    }

    stats() {
      const u = this.upg;
      return {
        speed: 250 * (1 + .08 * u.speed),
        pick: 34 + 16 * u.magnet,
        cap: CAP0 + 120 * u.bag,
        pr: 240 * (1 + .2 * u.pulse),
        pf: 400 * (1 + .2 * u.pulse),
        flow: 12 * (1 + .25 * u.flow),
        heat: 100 + 25 * u.core,
        regen: 3 + .9 * u.core,
        light: 300 + 80 * u.halo,
        luck: .15 * u.luck
      };
    }

    build() {
      const S = this.stats();
      this.dom = {};
      const d = this.dom;
      d.root = h("div", { class: "mg" });
      d.night = h("b", { text: "1" });
      d.lit = h("b", { text: "0" });
      d.bio = h("span", { text: "Луг" });
      d.coord = h("span", { text: "0:0" });
      d.people = h("b", { text: "1" });
      d.save = h("span", { class: "mg-save", text: "—" });
      d.sound = h("button", { class: "mg-btn" + (Sound.muted ? "" : " on"), type: "button", text: Sound.muted ? "🔇 звук" : "🔊 звук", title: "Звук вкл/выкл" });
      d.pause = h("button", { class: "mg-btn", type: "button", text: "⏸ пауза" });
      d.exit = h("button", { class: "mg-btn", type: "button", text: "выйти" });
      d.top = h("div", { class: "mg-top" }, [
        h("span", { class: "mg-title", text: "НЕОНОВЫЙ ЛУГ" }),
        h("span", { class: "mg-chip" }, ["НОЧЬ ", d.night]),
        h("span", { class: "mg-chip" }, ["◆ ", d.lit]),
        h("span", { class: "mg-chip" }, [d.bio, " · ", d.coord]),
        h("span", { class: "mg-chip" }, ["светляков ", d.people]),
        d.save,
        h("span", { class: "r" }, [d.sound, d.pause, d.exit])
      ]);
      d.cv = h("canvas", { class: "mg-cv" });
      d.hint = h("div", { class: "mg-hint", text: "Собирай искры ✦" });
      d.energy = h("b", { text: "0" });
      d.cap = h("span", { class: "cap", text: "/" + S.cap });
      d.score = h("span", { class: "cap", text: "★ 0" });
      d.heatFill = h("i", { style: { width: "100%" } });
      d.heatNum = h("span", { class: "cap", text: "100" });
      d.hud = h("div", { class: "mg-hud" }, [
        h("div", { class: "mg-meter" }, ["⚡", d.energy, d.cap, d.score]),
        h("div", { class: "mg-meter" }, [h("span", { class: "cap", text: "ЖАР" }), h("div", { class: "mg-heat" }, [d.heatFill]), d.heatNum])
      ]);
      d.tPulse = h("button", { class: "mg-t-big", type: "button", text: "✦" });
      d.tFeed = h("button", { class: "mg-t-mid", type: "button", text: "⚡" });
      d.tWarp = h("button", { class: "mg-t-sm", type: "button", text: "F" });
      d.touch = h("div", { class: "mg-touch" }, [d.tWarp, d.tFeed, d.tPulse]);
      d.ov = h("div", { class: "mg-ov" });
      d.ov.hidden = true;
      d.stage = h("div", { class: "mg-stage" }, [d.cv, d.hint, d.hud, d.touch, d.ov]);
      d.radar = h("canvas", { class: "mg-radar" });
      d.upList = h("ul", { class: "mg-up" });
      d.spent = h("span", { class: "r", text: "0⚡" });
      d.reset = h("button", { class: "mg-btn", type: "button", text: "сброс", title: "Вернуть 70% вложенного" });
      d.roster = h("ul", { class: "mg-people" });
      d.chat = h("div", { class: "mg-chat" });
      d.say = h("input", { placeholder: "сказать лугу…", maxlength: "120" });
      d.sayForm = h("form", { class: "mg-say" }, [d.say]);
      d.emotes = h("div", { style: { display: "flex", gap: "5px", marginTop: "6px" } }, EMOTES.map((e, i) => h("button", { class: "mg-btn", type: "button", text: e, onclick: () => this.emote(i) })));
      d.side = h("div", { class: "mg-side" }, [
        h("div", { class: "mg-sec" }, [h("h4", {}, ["РАДАР", h("span", { class: "r", text: "клик — пинг" })]), d.radar]),
        h("div", { class: "mg-sec" }, [h("h4", {}, ["АПГРЕЙДЕР", d.spent]), d.upList, h("div", { style: { marginTop: "7px", display: "flex", gap: "6px", alignItems: "center" } }, [d.reset, h("span", { class: "ud", style: { fontSize: "9px", color: "#a99ecf" }, text: "возврат 70%" })])]),
        h("div", { class: "mg-sec" }, [h("h4", {}, ["СВЕТЛЯКИ"]), d.roster]),
        h("div", { class: "mg-sec" }, [h("h4", {}, ["ЧАТ ЛУГА"]), d.chat, d.sayForm, d.emotes])
      ]);
      d.keys = h("div", { class: "mg-keys" }, [
        h("span", {}, [h("b", { text: "WASD" }), " лететь"]),
        h("span", {}, [h("b", { text: "Shift" }), " рывок"]),
        h("span", {}, [h("b", { text: "Space" }), " импульс"]),
        h("span", {}, [h("b", { text: "E" }), " вливать"]),
        h("span", {}, [h("b", { text: "Q" }), " подарить"]),
        h("span", {}, [h("b", { text: "F" }), " перелёт"]),
        h("span", {}, [h("b", { text: "1–4" }), " эмоции"]),
        h("span", {}, [h("b", { text: "Esc" }), " пауза"])
      ]);
      d.note = h("div", { class: "mg-note", text: "Мир бесконечный: четыре биома, чем дальше от дома — тем дороже искры и злее тени. Зажги маяки вместе с другими светляками. Прогресс пишется в облако." });
      d.root.append(d.top, h("div", { class: "mg-wrap" }, [d.stage, d.side]), d.keys, d.note);
      this.host.innerHTML = "";
      this.host.append(d.root);
      this.cx = d.cv.getContext("2d");
      this.rx = d.radar.getContext("2d");
      this.lightCv = document.createElement("canvas");
      this.lx = this.lightCv.getContext("2d");
      this.buildUpgrades();
      this.sys("Ты на лугу. Комната: " + this.room);
    }

    buildUpgrades() {
      this.dom.upList.innerHTML = "";
      this.upRows = new Map();
      UPG.forEach(u => {
        const pips = h("div", { class: "pips" });
        for (let i = 0; i < u.cost.length; i++) pips.append(h("i"));
        const btn = h("button", { type: "button", onclick: () => this.buy(u.k) });
        const li = h("li", {}, [
          h("div", { class: "ui", text: u.ic }),
          h("div", {}, [h("div", { class: "un", text: u.n }), h("div", { class: "ud", text: u.d }), pips]),
          btn
        ]);
        this.dom.upList.append(li);
        this.upRows.set(u.k, { li, btn, pips });
      });
      this.syncUpgrades();
    }

    syncUpgrades() {
      const e = this.self.e;
      UPG.forEach(u => {
        const r = this.upRows.get(u.k);
        const lvl = this.upg[u.k], max = lvl >= u.cost.length;
        const cost = max ? 0 : u.cost[lvl];
        const label = max ? "МАКС" : cost + "⚡";
        if (r.btn.textContent !== label) r.btn.textContent = label;
        const dis = max || e < cost;
        if (r.btn.disabled !== dis) r.btn.disabled = dis;
        r.li.classList.toggle("can", !max && e >= cost);
        r.li.classList.toggle("max", max);
        for (let i = 0; i < r.pips.children.length; i++) {
          const on = i < lvl ? "on" : "";
          if (r.pips.children[i].className !== on) r.pips.children[i].className = on;
        }
      });
      const sp = this.spent + "⚡";
      if (this.dom.spent.textContent !== sp) this.dom.spent.textContent = sp;
    }

    buy(k) {
      const u = UPG.find(x => x.k === k);
      const lvl = this.upg[k];
      if (lvl >= u.cost.length) { Sound.nope(); return; }
      const cost = u.cost[lvl];
      if (this.self.e < cost) { Sound.nope(); this.say("Не хватает " + Math.ceil(cost - this.self.e) + "⚡"); return; }
      this.self.e -= cost;
      this.spent += cost;
      this.upg[k] = lvl + 1;
      if (k === "core") this.self.h = Math.min(this.stats().heat, this.self.h + 25);
      this.burst(this.self.x, this.self.y, "#9dff3f", 20, 170);
      this.float(this.self.x, this.self.y - 30, u.n + " " + (lvl + 1), "#c6ff6b");
      Sound.buy();
      this.syncUpgrades();
      this.persist(true);
    }

    resetUpgrades() {
      if (!this.spent) { Sound.nope(); return; }
      const back = Math.round(this.spent * .7);
      UPG.forEach(u => this.upg[u.k] = 0);
      this.spent = 0;
      this.self.e = Math.min(this.stats().cap, this.self.e + back);
      this.self.h = Math.min(this.stats().heat, this.self.h);
      this.float(this.self.x, this.self.y - 30, "+" + back + "⚡", "#ffd166");
      Sound.buy();
      this.syncUpgrades();
      this.persist(true);
      this.say("Апгрейды сброшены, возвращено " + back + "⚡");
    }

    bind() {
      const d = this.dom;
      this.onKey = e => {
        const tag = (e.target && e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") { if (e.key === "Escape") e.target.blur(); return; }
        if (!this.running) return;
        const k = String(e.key || "").toLowerCase();
        if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
        if (k === "escape") { this.togglePause(); return; }
        if (this.paused) return;
        this.keys.add(k);
        if (k === " ") this.pulse();
        if (k === "e" || k === "у") this.feeding = true;
        if (k === "q" || k === "й") this.gift();
        if (k === "f" || k === "а") this.travel();
        if (["1", "2", "3", "4"].includes(k)) this.emote(parseInt(k) - 1);
      };
      this.onKeyUp = e => {
        const k = String(e.key || "").toLowerCase();
        this.keys.delete(k);
        if (k === "e" || k === "у") this.feeding = false;
      };
      this.onBlur = () => { this.keys.clear(); this.feeding = false; this.joy.on = false; this.joy.dx = this.joy.dy = 0; };
      this.onResize = () => this.resize();
      this.onHide = () => { if (document.hidden) { this.onBlur(); this.persist(true); } };
      window.addEventListener("keydown", this.onKey);
      window.addEventListener("keyup", this.onKeyUp);
      window.addEventListener("blur", this.onBlur);
      window.addEventListener("resize", this.onResize);
      window.addEventListener("pagehide", this.onHide);
      document.addEventListener("visibilitychange", this.onHide);
      d.cv.addEventListener("contextmenu", e => e.preventDefault());
      d.cv.addEventListener("wheel", e => { e.preventDefault(); this.zoomWish = clamp(this.zoomWish * Math.exp(-num(e.deltaY, 0) * .001), .55, 1.6); }, { passive: false });
      d.cv.addEventListener("pointerdown", e => {
        Sound.init();
        if (!this.coarse || this.paused) return;
        const r = d.cv.getBoundingClientRect();
        if (e.clientX - r.left < r.width * .6 && !this.joy.on) {
          this.joy = { on: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
          try { d.cv.setPointerCapture(e.pointerId); } catch (err) {}
        }
      });
      d.cv.addEventListener("pointermove", e => {
        if (!this.joy.on || e.pointerId !== this.joy.id) return;
        let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
        const l = Math.hypot(dx, dy), m = 48;
        if (l > m) { dx = dx / l * m; dy = dy / l * m; }
        this.joy.dx = dx / m; this.joy.dy = dy / m;
      });
      const joyEnd = e => { if (this.joy.on && e.pointerId === this.joy.id) { this.joy.on = false; this.joy.dx = this.joy.dy = 0; } };
      d.cv.addEventListener("pointerup", joyEnd);
      d.cv.addEventListener("pointercancel", joyEnd);
      d.tPulse.addEventListener("pointerdown", e => { e.preventDefault(); Sound.init(); this.pulse(); });
      d.tFeed.addEventListener("pointerdown", e => { e.preventDefault(); Sound.init(); this.feeding = true; });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => d.tFeed.addEventListener(ev, () => { this.feeding = false; }));
      d.tWarp.addEventListener("pointerdown", e => { e.preventDefault(); this.travel(); });
      d.sound.addEventListener("click", () => { Sound.init(); Sound.setMuted(!Sound.muted); d.sound.textContent = Sound.muted ? "🔇 звук" : "🔊 звук"; d.sound.classList.toggle("on", !Sound.muted); });
      d.pause.addEventListener("click", () => this.togglePause());
      d.exit.addEventListener("click", () => { this.persist(true); App.go("#/games"); });
      d.reset.addEventListener("click", () => this.resetUpgrades());
      d.radar.addEventListener("pointerdown", e => {
        const r = d.radar.getBoundingClientRect();
        if (!r.width) return;
        const now = Date.now();
        if (now - this.cdPing < 1200) return;
        this.cdPing = now;
        const R = 1500;
        const x = this.self.x + ((e.clientX - r.left) / r.width - .5) * R * 2;
        const y = this.self.y + ((e.clientY - r.top) / r.height - .5) * R * 2 * (r.height / r.width);
        this.send({ t: "pg", x: Math.round(x), y: Math.round(y) });
      });
      d.sayForm.addEventListener("submit", e => {
        e.preventDefault();
        const text = d.say.value.trim().slice(0, 120);
        if (!text) return;
        d.say.value = "";
        this.send({ t: "ch", text });
      });
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(d.stage);
    }

    resize() {
      const d = this.dom;
      const r = d.stage.getBoundingClientRect();
      this.w = Math.max(280, Math.round(r.width || 640));
      this.h = Math.max(240, Math.round(r.height || 420));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      d.cv.width = Math.round(this.w * this.dpr);
      d.cv.height = Math.round(this.h * this.dpr);
      this.lw = Math.max(2, Math.round(this.w / 2));
      this.lh = Math.max(2, Math.round(this.h / 2));
      this.lightCv.width = this.lw; this.lightCv.height = this.lh;
      const rr2 = d.radar.getBoundingClientRect();
      this.rw = Math.max(80, Math.round(rr2.width || 210));
      this.rh = Math.max(60, Math.round(rr2.height || 118));
      d.radar.width = Math.round(this.rw * this.dpr);
      d.radar.height = Math.round(this.rh * this.dpr);
      const sky = this.cx.createLinearGradient(0, 0, 0, this.h);
      this.skyCache = null;
      this.sky = sky;
    }

    net() {
      try {
        this.ch = SB.channel("lug-mg:" + this.room, { config: { broadcast: { self: true }, presence: { key: this.tab } } });
        this.ch.on("broadcast", { event: "m" }, ({ payload }) => { if (payload && payload.from) this.onMsg(String(payload.from), payload); });
        this.ch.on("presence", { event: "sync" }, () => this.syncRoster());
        this.ch.subscribe(async st => {
          if (st !== "SUBSCRIBED" || !this.running) return;
          try { await this.ch.track({ id: this.tab, uid: ME.id, name: ME.name, color: ME.color || "#ffb703", at: this.joined }); } catch (e) {}
          this.send({ t: "he" });
          this.syncRoster();
        });
      } catch (e) { this.ch = null; this.sys("Сеть недоступна — играешь один"); }
    }

    send(m) { if (!this.ch) { this.onMsg(this.tab, { ...m, from: this.tab }); return; } try { this.ch.send({ type: "broadcast", event: "m", payload: { ...m, from: this.tab } }); } catch (e) {} }
    isHost() { return this.hostTab === this.tab; }

    syncRoster() {
      if (!this.ch) { this.roster = [{ id: this.tab, uid: ME.id, name: ME.name, color: ME.color || "#ffb703", at: this.joined }]; this.hostTab = this.tab; this.paintRoster(); return; }
      let state = {};
      try { state = this.ch.presenceState() || {}; } catch (e) { return; }
      const arr = [];
      for (const k in state) { const m = Array.isArray(state[k]) ? state[k][0] : null; if (m && m.id) arr.push({ id: String(m.id), uid: String(m.uid || ""), name: String(m.name || "Светляк").slice(0, 20), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#ffb703", at: num(m.at, 0) }); }
      if (!arr.some(p => p.id === this.tab)) arr.push({ id: this.tab, uid: ME.id, name: ME.name, color: ME.color || "#ffb703", at: this.joined });
      arr.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
      const before = new Set(this.roster.map(p => p.id));
      this.roster = arr;
      this.hostTab = arr[0].id;
      arr.forEach(p => { if (!before.has(p.id) && p.id !== this.tab && before.size) this.sys("✦ " + p.name + " залетел на луг"); });
      const now = new Set(arr.map(p => p.id));
      before.forEach(id => { if (!now.has(id)) this.players.delete(id); });
      this.paintRoster();
      if (this.isHost()) arr.forEach(p => { if (!before.has(p.id) && p.id !== this.tab) this.send({ t: "wl", to: p.id, state: this.snapshot() }); });
    }

    paintRoster() {
      const d = this.dom;
      d.roster.innerHTML = "";
      this.roster.slice(0, 12).forEach(p => {
        const remote = this.players.get(p.id);
        const score = p.id === this.tab ? this.self.score : (remote ? remote.score : 0);
        d.roster.append(h("li", {}, [
          h("i", { style: { "--c": p.color } }),
          h("span", { class: "n", text: (p.id === this.hostTab ? "♛ " : "") + p.name + (p.id === this.tab ? " (ты)" : "") }),
          h("span", { class: "s", text: "★" + score })
        ]));
      });
      const n = String(this.roster.length);
      if (d.people.textContent !== n) d.people.textContent = n;
    }

    snapshot() {
      const now = Date.now();
      const taken = [], beacons = [];
      for (const [id, u] of this.st.taken) { if (taken.length >= 300) break; if (u > now) taken.push([id, u]); }
      for (const [id, b] of this.st.beacons) { if (beacons.length >= 160) break; if (b.e > 0 || b.lit) beacons.push([id, Math.round(b.e), b.lit ? 1 : 0]); }
      return { night: this.st.night, lit: this.st.lit, taken, beacons };
    }

    applySync(s) {
      if (!s || typeof s !== "object") return;
      const now = Date.now();
      (Array.isArray(s.taken) ? s.taken : []).forEach(r => { if (Array.isArray(r) && num(r[1], 0) > now) this.st.taken.set(String(r[0]), num(r[1], 0)); });
      (Array.isArray(s.beacons) ? s.beacons : []).forEach(r => {
        if (!Array.isArray(r)) return;
        const b = this.beacon(String(r[0]));
        if (r[2]) b.lit = true;
        const e = num(r[1], 0);
        if (e > b.e) b.e = e;
      });
      this.st.night = Math.max(this.st.night, clamp(int(s.night, 1), 1, 99));
      this.st.lit = Math.max(this.st.lit, int(s.lit, 0));
    }

    onMsg(from, m) {
      if (!m || typeof m !== "object" || !this.running) return;
      const mine = from === this.tab;
      switch (m.t) {
        case "he": if (this.isHost() && !mine) this.send({ t: "wl", to: from, state: this.snapshot() }); break;
        case "wl": if (m.to === this.tab) this.applySync(m.state); break;
        case "sy": if (from === this.hostTab && !mine) this.applySync(m); break;
        case "mv": {
          if (mine) break;
          const x = num(m.x, NaN), y = num(m.y, NaN);
          if (!isFinite(x) || !isFinite(y)) break;
          let p = this.players.get(from);
          if (!p) {
            if (this.players.size > 60) break;
            const meta = this.roster.find(r => r.id === from) || { name: "Светляк", color: "#b18cff", uid: "" };
            p = { x, y, tx: x, ty: y, name: meta.name, color: meta.color, uid: meta.uid, e: 0, h: 100, score: 0, trail: [], bubble: null, emote: null, feedUntil: 0, ph: Math.random() * 7 };
            this.players.set(from, p);
          }
          p.tx = clamp(x, -6e5, 6e5); p.ty = clamp(y, -6e5, 6e5);
          p.e = clamp(int(m.e, 0), 0, 99999); p.h = clamp(int(m.h, 100), 0, 999);
          p.score = clamp(int(m.s, 0), 0, 9e6); p.sprint = !!m.sp;
          break;
        }
        case "pk": {
          if (!this.isHost()) break;
          const id = String(m.id || "");
          if (!/^-?\d+:-?\d+:\d+$/.test(id)) break;
          const cur = this.st.taken.get(id);
          if (cur && cur > Date.now()) break;
          const sp = this.spark(id);
          if (!sp) break;
          const c = this.cell(sp.cx, sp.cy);
          const msg = { t: "tk", id, by: from, v: 6 + BIO[c.biome].bonus + (this.st.night - 1) * 2, until: Date.now() + 20000, x: sp.x, y: sp.y };
          this.applyTaken(msg);
          this.send(msg);
          break;
        }
        case "tk": if (from === this.hostTab || mine) this.applyTaken(m); break;
        case "fd": {
          const id = String(m.b || "");
          const c = this.cellOf(id);
          if (!c || !c.beacon) break;
          const b = this.beacon(id);
          if (b.lit) break;
          const a = clamp(int(m.a, 0), 1, 90);
          const p = mine ? this.self : this.players.get(from);
          if (p) p.feedUntil = performance.now() + 380;
          if (this.isHost()) {
            b.e = Math.min(this.cap(c), b.e + a);
            b.c[from] = (b.c[from] || 0) + a;
            this.dirty.add(id);
            if (b.e >= this.cap(c)) this.light(id, c);
          } else b.e = Math.min(this.cap(c), b.e + a);
          break;
        }
        case "bs": {
          if (from !== this.hostTab) break;
          const b = this.beacon(String(m.b || ""));
          const e = num(m.e, 0);
          if (e > b.e) b.e = e;
          break;
        }
        case "lt": if (from === this.hostTab || mine) this.applyLit(m); break;
        case "nt": if (from === this.hostTab || mine) this.applyNight(m); break;
        case "ch": {
          const text = String(m.text || "").slice(0, 120);
          if (!text) break;
          const meta = this.roster.find(r => r.id === from) || { name: "Светляк", color: "#a99ecf" };
          this.chatLine(meta.name, meta.color, text);
          const p = mine ? this.self : this.players.get(from);
          if (p) p.bubble = { text, until: performance.now() + 4000 };
          Sound.chat();
          break;
        }
        case "em": {
          const p = mine ? this.self : this.players.get(from);
          if (p) p.emote = { k: clamp(int(m.k, 0), 0, 3), until: performance.now() + 1500 };
          break;
        }
        case "ps": {
          const x = num(m.x, NaN), y = num(m.y, NaN);
          if (!isFinite(x) || !isFinite(y)) break;
          const r = clamp(num(m.r, 240), 100, 520), f = clamp(num(m.f, 400), 100, 900);
          this.pulses.push({ x, y, r, t0: performance.now() });
          if (this.pulses.length > 12) this.pulses.shift();
          if (mine) {
            this.cam.shake = Math.max(this.cam.shake, 4);
            this.eachCell(x, y, r + CELL, c => c.sparks.forEach(sp => {
              if (!sp.pending && !this.isTaken(sp.id) && dst(sp.x, sp.y, x, y) < r * .62) { sp.pending = true; this.send({ t: "pk", id: sp.id }); }
            }));
            Sound.pulse();
          } else {
            const dd = dst(this.self.x, this.self.y, x, y);
            if (dd < r && dd > 1 && !this.dead) {
              const k = (1 - dd / r) * f;
              this.self.vx += (this.self.x - x) / dd * k;
              this.self.vy += (this.self.y - y) / dd * k;
              this.cam.shake = Math.max(this.cam.shake, 6 * (1 - dd / r));
              this.burst(this.self.x, this.self.y, "#ff4fd8", 8, 110);
            }
            if (dd < 800) Sound.pulse();
          }
          break;
        }
        case "gf": {
          const a = clamp(int(m.a, 0), 1, 60);
          const src = mine ? this.self : this.players.get(from);
          const dstP = m.to === this.tab ? this.self : this.players.get(m.to);
          if (src && dstP) {
            this.beams.push({ x1: src.x, y1: src.y, x2: dstP.x, y2: dstP.y, t0: performance.now(), color: mine ? (ME.color || "#ffb703") : src.color });
            if (this.beams.length > 10) this.beams.shift();
            this.burst(dstP.x, dstP.y, "#ffd166", 12, 100);
          }
          if (m.to === this.tab) {
            this.self.e = Math.min(this.stats().cap, this.self.e + a);
            this.float(this.self.x, this.self.y - 28, "+" + a + "⚡ подарок", "#ffd166");
            Sound.buy();
            this.syncUpgrades();
          }
          break;
        }
        case "pg": {
          const x = num(m.x, NaN), y = num(m.y, NaN);
          if (!isFinite(x) || !isFinite(y)) break;
          const meta = this.roster.find(r => r.id === from) || { name: "Светляк", color: "#3fd8ff" };
          this.pings.push({ x, y, t0: performance.now(), color: meta.color, name: meta.name });
          if (this.pings.length > 8) this.pings.shift();
          break;
        }
      }
    }

    applyTaken(m) {
      const id = String(m.id || "");
      const until = num(m.until, 0);
      if (this.st.taken.get(id) === until) return;
      this.st.taken.set(id, until);
      const x = num(m.x, NaN), y = num(m.y, NaN);
      if (isFinite(x) && isFinite(y)) this.burst(x, y, "#9dff3f", 9, 120);
      if (m.by === this.tab) {
        const S = this.stats();
        let v = clamp(int(m.v, 6), 1, 60);
        let lucky = false;
        if (Math.random() < S.luck) { v *= 2; lucky = true; }
        this.self.e = Math.min(S.cap, this.self.e + v);
        this.self.sparks++;
        if (isFinite(x)) this.float(x, y - 12, "+" + v + (lucky ? " УДАЧА" : ""), lucky ? "#ffd166" : "#c6ff6b");
        Sound.pick();
        this.syncUpgrades();
      }
    }

    light(id, c) {
      const b = this.beacon(id);
      const msg = { t: "lt", b: id, c: { ...b.c }, x: c.beacon.x, y: c.beacon.y, bonus: 25 };
      this.applyLit(msg);
      this.send(msg);
      this.st.lit++;
      if (this.st.lit % 4 === 0) {
        const nm = { t: "nt", level: this.st.night + 1, lit: this.st.lit };
        this.applyNight(nm);
        this.send(nm);
      }
    }

    applyLit(m) {
      const id = String(m.b || "");
      const b = this.beacon(id);
      if (b.lit) return;
      const c = this.cellOf(id);
      b.lit = true;
      b.e = c ? this.cap(c) : b.e;
      const x = num(m.x, c ? c.beacon.x : NaN), y = num(m.y, c ? c.beacon.y : NaN);
      const contrib = m.c && typeof m.c === "object" ? m.c : {};
      const mine = clamp(int(contrib[this.tab], 0), 0, 99999);
      if (mine) {
        this.self.score += mine;
        this.submit();
      }
      for (const k in contrib) { const p = this.players.get(k); if (p) p.score += clamp(int(contrib[k], 0), 0, 99999); }
      const bonus = clamp(int(m.bonus, 25), 0, 200);
      this.self.e = Math.min(this.stats().cap, this.self.e + bonus);
      this.float(this.self.x, this.self.y - 30, "+" + bonus + "⚡ бонус", "#3fd8ff");
      if (isFinite(x)) {
        this.burst(x, y - 50, "#3fd8ff", 40, 260);
        this.burst(x, y - 50, "#c6ff6b", 18, 180);
        if (dst(x, y, this.self.x, this.self.y) < 1000) this.cam.shake = Math.max(this.cam.shake, 9);
      }
      Sound.lit();
      this.sys("◆ Маяк " + id + " засиял" + (mine ? " — твой вклад " + mine + "⚡" : ""));
      this.paintRoster();
      this.syncUpgrades();
      this.persist(true);
    }

    applyNight(m) {
      const lvl = clamp(int(m.level, 1), 1, 99);
      if (lvl <= this.st.night) return;
      this.st.night = lvl;
      this.st.lit = Math.max(this.st.lit, int(m.lit, 0));
      Sound.night();
      this.cam.shake = Math.max(this.cam.shake, 11);
      this.sys("✦ НОЧЬ " + lvl + ": искры дороже, тени злее, маяки вместительнее");
      for (let i = 0; i < 34; i++) this.parts.push({ x: this.self.x + (Math.random() * 560 - 280), y: this.self.y + (Math.random() * 380 - 220), vx: Math.random() * 130 - 65, vy: -140 - Math.random() * 190, life: 1 + Math.random() * .7, age: 0, r: 2 + Math.random() * 2, color: PALETTE[i % PALETTE.length], g: 190, d: .5 });
      this.persist(true);
    }

    submit() {
      const s = Math.round(this.self.score);
      if (s <= this.submitted) return;
      this.submitted = s;
      api.submitScore(s, this.st.night, this.self.sparks).catch(() => {});
    }

    cell(cx, cy) {
      cx = clampI(cx); cy = clampI(cy);
      const key = cx + ":" + cy;
      const hit = this.cells.get(key);
      if (hit) return hit;
      const rng = rngOf(this.seed, cx, cy);
      const home = cx === 0 && cy === 0;
      let biome = Math.floor(rng() * 4);
      if (home) biome = 0;
      const B = BIO[biome];
      let has = rng() < .42;
      let bx = 150 + rng() * 340, by = 150 + rng() * 340;
      if (home) { has = true; bx = 320; by = 320; }
      const n = 6 + Math.floor(rng() * 7);
      const sparks = [];
      for (let i = 0; i < n; i++) sparks.push({ id: cx + ":" + cy + ":" + i, cx, cy, x: cx * CELL + 40 + rng() * (CELL - 80), y: cy * CELL + 40 + rng() * (CELL - 80), ph: rng() * 6.28, pending: false });
      let sh = Math.floor(rng() * (B.shadows + 1));
      if (home) sh = 0;
      const shadows = [];
      for (let i = 0; i < sh; i++) shadows.push({ ox: cx * CELL + 100 + rng() * (CELL - 200), oy: cy * CELL + 100 + rng() * (CELL - 200), rad: 70 + rng() * 170, spd: .18 + rng() * .3, ph: rng() * 6.28, stun: 0 });
      const grass = [];
      for (let i = 0; i < 16; i++) grass.push({ x: cx * CELL + rng() * CELL, y: cy * CELL + rng() * CELL, h: 11 + rng() * 17, ph: rng() * 6.28, s: .7 + rng() * .7 });
      const ring = Math.max(Math.abs(cx), Math.abs(cy));
      const c = { cx, cy, biome, B, ring, beacon: has ? { id: key, x: cx * CELL + bx, y: cy * CELL + by } : null, sparks, shadows, grass };
      this.cells.set(key, c);
      if (this.cells.size > 220) this.cells.delete(this.cells.keys().next().value);
      return c;
    }
    cellOf(id) {
      if (typeof id !== "string" || !/^-?\d+:-?\d+$/.test(id)) return null;
      const p = id.split(":");
      const c = this.cell(parseInt(p[0], 10), parseInt(p[1], 10));
      return c.beacon ? c : null;
    }
    spark(id) {
      const p = String(id).split(":");
      if (p.length !== 3) return null;
      const c = this.cell(parseInt(p[0], 10), parseInt(p[1], 10));
      return c.sparks[parseInt(p[2], 10)] || null;
    }
    cap(c) { return 160 + 50 * Math.min(c.ring, 8) + 40 * (this.st.night - 1); }
    beacon(id) {
      let b = this.st.beacons.get(id);
      if (!b) { b = { e: 0, lit: false, c: {} }; this.st.beacons.set(id, b); }
      if (!b.c) b.c = {};
      return b;
    }
    isTaken(id) { const u = this.st.taken.get(id); return !!u && u > Date.now(); }
    eachCell(x, y, r, fn) {
      if (!isFinite(x) || !isFinite(y)) return;
      const rad = clamp(num(r, CELL), 0, CELL * 3);
      const x1 = Math.floor((x - rad) / CELL), x2 = Math.floor((x + rad) / CELL);
      const y1 = Math.floor((y - rad) / CELL), y2 = Math.floor((y + rad) / CELL);
      if (x2 - x1 > 8 || y2 - y1 > 8) return;
      for (let cx = x1; cx <= x2; cx++) for (let cy = y1; cy <= y2; cy++) fn(this.cell(cx, cy));
    }

    pulse() {
      if (this.dead || this.paused) return;
      const now = Date.now();
      if (now - this.cdPulse < 4500) { Sound.nope(); return; }
      this.cdPulse = now;
      const S = this.stats();
      this.eachCell(this.self.x, this.self.y, S.pr, c => c.shadows.forEach(sh => {
        const p = this.shadowPos(sh);
        if (dst(p.x, p.y, this.self.x, this.self.y) < S.pr) sh.stun = now + 4000;
      }));
      this.send({ t: "ps", x: Math.round(this.self.x), y: Math.round(this.self.y), r: Math.round(S.pr), f: Math.round(S.pf) });
    }
    gift() {
      if (this.dead || this.paused) return;
      const now = Date.now();
      if (now - this.cdGift < 1200 || this.self.e < 5) { Sound.nope(); return; }
      let best = null, bd = 150;
      for (const [id, p] of this.players) { const d2 = dst(p.x, p.y, this.self.x, this.self.y); if (d2 < bd) { bd = d2; best = id; } }
      if (!best) { Sound.nope(); this.say("Рядом никого — подлети к светляку"); return; }
      this.cdGift = now;
      const a = Math.min(25, Math.floor(this.self.e));
      this.self.e -= a;
      this.float(this.self.x, this.self.y - 28, "−" + a + "⚡", "#ffd166");
      this.send({ t: "gf", to: best, a });
      this.syncUpgrades();
    }
    emote(k) { if (!this.paused) this.send({ t: "em", k: clamp(int(k, 0), 0, 3) }); }
    travel() {
      if (this.dead || this.paused) return;
      const now = Date.now();
      if (now - this.cdWarp < 2500) { Sound.nope(); return; }
      let best = null, bd = 1e9;
      for (const [id, b] of this.st.beacons) {
        if (!b.lit) continue;
        const c = this.cellOf(id);
        if (!c) continue;
        const d2 = dst(c.beacon.x, c.beacon.y, this.self.x, this.self.y);
        if (d2 < bd) { bd = d2; best = c.beacon; }
      }
      if (!best) { Sound.nope(); this.say("Нет зажжённых маяков"); return; }
      if (this.self.e < 30) { Sound.nope(); this.say("Перелёт стоит 30⚡"); return; }
      this.cdWarp = now;
      this.self.e -= 30;
      this.burst(this.self.x, this.self.y, ME.color || "#ffb703", 22, 200);
      this.self.x = best.x + (Math.random() * 100 - 50);
      this.self.y = best.y + 90;
      this.self.vx = this.self.vy = 0;
      this.cam.x = this.self.x; this.cam.y = this.self.y;
      this.burst(this.self.x, this.self.y, "#3fd8ff", 26, 220);
      Sound.warp();
      this.syncUpgrades();
      this.persist(true);
    }
    shadowPos(sh) {
      const t = Date.now() / 1000;
      return { x: sh.ox + Math.cos(t * sh.spd + sh.ph) * sh.rad, y: sh.oy + Math.sin(t * sh.spd * 1.25 + sh.ph * 1.7) * sh.rad * .7 };
    }
    nearBeacon() {
      let best = null, bd = 155;
      this.eachCell(this.self.x, this.self.y, CELL, c => {
        if (!c.beacon) return;
        if (this.beacon(c.beacon.id).lit) return;
        const d2 = dst(c.beacon.x, c.beacon.y, this.self.x, this.self.y);
        if (d2 < bd) { bd = d2; best = c; }
      });
      return best;
    }
    nearLit() {
      let best = null, bd = 1e9;
      for (const [id, b] of this.st.beacons) {
        if (!b.lit) continue;
        const c = this.cellOf(id);
        if (!c) continue;
        const d2 = dst(c.beacon.x, c.beacon.y, this.self.x, this.self.y);
        if (d2 < bd) { bd = d2; best = c.beacon; }
      }
      return best;
    }

    die() {
      if (this.dead) return;
      this.dead = true;
      this.self.deadUntil = Date.now() + 3500;
      this.self.h = 0;
      this.self.deaths++;
      this.feeding = false;
      this.burst(this.self.x, this.self.y, "#ff5470", 30, 190);
      this.cam.shake = Math.max(this.cam.shake, 13);
      Sound.die();
      this.sys("Ты потух. Тени забрали жар…");
      this.overlay("ТЫ ПОТУХ", "Тени выпили весь жар. Светляк гаснет, но искра помнит дорогу к маяку.", [
        h("button", { class: "btn-amber", type: "button", text: "Возродиться сейчас", onclick: () => this.respawn() })
      ]);
      this.persist(true);
    }
    respawn() {
      if (!this.dead) return;
      const b = this.nearLit() || { x: 320, y: 320 };
      this.dead = false;
      this.self.h = this.stats().heat;
      this.self.e = Math.floor(this.self.e * .6);
      this.self.x = b.x + (Math.random() * 120 - 60);
      this.self.y = b.y + 100;
      this.self.vx = this.self.vy = 0;
      this.cam.x = this.self.x; this.cam.y = this.self.y;
      this.dom.ov.hidden = true;
      this.burst(this.self.x, this.self.y, "#ffd166", 28, 220);
      Sound.born();
      this.syncUpgrades();
      this.persist(true);
    }

    overlay(title, text, buttons) {
      const d = this.dom;
      d.ov.innerHTML = "";
      d.ov.append(h("div", {}, [h("h3", { text: title }), h("p", { text }), h("div", { class: "r" }, buttons)]));
      d.ov.hidden = false;
    }
    togglePause() {
      if (this.dead) return;
      this.paused = !this.paused;
      this.dom.pause.textContent = this.paused ? "▶ продолжить" : "⏸ пауза";
      if (this.paused) {
        this.keys.clear(); this.feeding = false;
        this.overlay("ПАУЗА", "Луг подождёт. Прогресс сохранён в облаке.", [
          h("button", { class: "btn-amber", type: "button", text: "Продолжить", onclick: () => this.togglePause() }),
          h("button", { class: "btn-ghost", type: "button", text: "Начать заново", onclick: () => this.restart() }),
          h("button", { class: "btn-ghost", type: "button", text: "Выйти в игры", onclick: () => { this.persist(true); App.go("#/games"); } })
        ]);
        this.persist(true);
      } else this.dom.ov.hidden = true;
    }
    restart() {
      this.paused = false;
      this.dom.pause.textContent = "⏸ пауза";
      this.dom.ov.hidden = true;
      this.dead = false;
      this.st = { taken: new Map(), beacons: new Map([["0:0", { e: 0, lit: true, c: {} }]]), night: 1, lit: 0 };
      UPG.forEach(u => this.upg[u.k] = 0);
      this.spent = 0; this.submitted = 0;
      const S = this.stats();
      this.self = { x: 320 + (Math.random() * 160 - 80), y: 420, vx: 0, vy: 0, e: 0, h: S.heat, score: 0, sparks: 0, deaths: 0, playMs: 0, sprint: false, bubble: null, emote: null, feedUntil: 0 };
      this.cam.x = this.self.x; this.cam.y = this.self.y;
      this.parts.length = 0; this.pulses.length = 0; this.floats.length = 0;
      this.cells.clear();
      this.syncUpgrades();
      this.persist(true);
      this.sys("Новый заход. Домашний маяк снова горит.");
      if (this.isHost()) this.send({ t: "sy", ...this.snapshot() });
    }

    async restore() {
      let data = null;
      try { data = await api.loadSave(this.room); } catch (e) { data = null; }
      if (!data) data = Store.json("lug-mg-save:" + ME.id + ":" + this.room, null);
      if (!data || data.v !== SAVE_V) { this.saveState = "новый луг"; this.dom.save.textContent = "✦ " + this.saveState; return; }
      const s = data.self || {};
      const S = this.stats();
      UPG.forEach(u => this.upg[u.k] = clamp(int((data.upg || {})[u.k], 0), 0, u.cost.length));
      this.spent = Math.max(0, int(data.spent, 0));
      const S2 = this.stats();
      this.self.x = clamp(num(s.x, this.self.x), -6e5, 6e5);
      this.self.y = clamp(num(s.y, this.self.y), -6e5, 6e5);
      this.self.e = clamp(num(s.e, 0), 0, S2.cap);
      this.self.h = clamp(num(s.h, S2.heat), 1, S2.heat);
      this.self.score = Math.max(0, int(s.score, 0));
      this.self.sparks = Math.max(0, int(s.sparks, 0));
      this.self.deaths = Math.max(0, int(s.deaths, 0));
      this.self.playMs = Math.max(0, num(s.playMs, 0));
      this.submitted = this.self.score;
      if (data.world) this.applySync(data.world);
      this.cam.x = this.self.x; this.cam.y = this.self.y;
      this.syncUpgrades();
      this.saveState = "загружено";
      this.dom.save.textContent = "☁ " + this.saveState;
      this.sys("Прогресс восстановлен: ★" + this.self.score + " · ⚡" + Math.floor(this.self.e) + " · ночь " + this.st.night);
    }

    persist(force) {
      if (!this.running) return;
      const now = Date.now();
      const payload = {
        v: SAVE_V, at: now, room: this.room,
        self: { x: Math.round(this.self.x), y: Math.round(this.self.y), e: Math.round(this.self.e), h: Math.round(this.self.h), score: Math.round(this.self.score), sparks: this.self.sparks, deaths: this.self.deaths, playMs: Math.round(this.self.playMs) },
        upg: { ...this.upg }, spent: this.spent,
        world: this.snapshot()
      };
      Store.setJson("lug-mg-save:" + ME.id + ":" + this.room, payload);
      if (force || now - this.accPush > 9000) {
        this.accPush = now;
        this.dom.save.textContent = "☁ сохраняем…";
        api.pushSave(this.room, payload).then(() => {
          if (!this.running) return;
          this.saveState = "сохранено " + new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
          this.dom.save.textContent = "☁ " + this.saveState;
        }).catch(() => {
          if (!this.running) return;
          this.dom.save.textContent = "⚠ только локально";
        });
      }
    }

    burst(x, y, color, n, speed) {
      if (!isFinite(x) || !isFinite(y)) return;
      for (let i = 0; i < n && this.parts.length < MAXP; i++) {
        const a = Math.random() * 6.283, v = speed * (.3 + Math.random() * .7);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .4 + Math.random() * .5, age: 0, r: 1.5 + Math.random() * 2, color, g: 60, d: 2.2 });
      }
    }
    float(x, y, text, color) { if (isFinite(x)) { this.floats.push({ x, y, text, color, t0: performance.now() }); if (this.floats.length > 24) this.floats.shift(); } }
    chatLine(name, color, text) {
      const p = h("p", {}, [h("b", { style: { color }, text: name }), document.createTextNode(text)]);
      this.dom.chat.append(p);
      while (this.dom.chat.children.length > 30) this.dom.chat.firstChild.remove();
      this.dom.chat.scrollTop = this.dom.chat.scrollHeight;
    }
    sys(text) {
      const p = h("p", { class: "sys", text });
      this.dom.chat.append(p);
      while (this.dom.chat.children.length > 30) this.dom.chat.firstChild.remove();
      this.dom.chat.scrollTop = this.dom.chat.scrollHeight;
    }
    say(text) { this.sys(text); }

    loop(now) {
      if (!this.running) return;
      const dt = clamp(num(now, this.last) - this.last, 0, 45) / 1000;
      this.last = num(now, this.last);
      try { if (!this.paused && !document.hidden) this.update(dt, now); } catch (e) { this.fail("update", e); }
      try { this.render(now); } catch (e) { this.fail("render", e); }
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
    fail(where, e) {
      const now = Date.now();
      if (now - this.errAt < 12000) return;
      this.errAt = now;
      console.error("[meadow]", where, e);
      this.sys("Луг споткнулся, но продолжает жить");
    }

    update(dt, now) {
      const s = this.self, S = this.stats();
      s.playMs += dt * 1000;
      if (!isFinite(s.x) || !isFinite(s.y)) { s.x = 320; s.y = 420; s.vx = s.vy = 0; }
      if (this.dead) { if (Date.now() > s.deadUntil) this.respawn(); }
      else {
        let dx = 0, dy = 0;
        const k = this.keys;
        if (k.has("w") || k.has("arrowup") || k.has("ц")) dy -= 1;
        if (k.has("s") || k.has("arrowdown") || k.has("ы")) dy += 1;
        if (k.has("a") || k.has("arrowleft") || k.has("ф")) dx -= 1;
        if (k.has("d") || k.has("arrowright") || k.has("в")) dx += 1;
        if (this.joy.on) { dx = this.joy.dx; dy = this.joy.dy; }
        const l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        const moving = l > .12;
        const sprint = k.has("shift") && moving && s.e > 0;
        s.sprint = sprint;
        const spd = S.speed * (sprint ? 1.55 : 1);
        const f = 1 - Math.exp(-dt * 8);
        s.vx += (dx * spd - s.vx) * f;
        s.vy += (dy * spd - s.vy) * f;
        s.x = clamp(s.x + s.vx * dt, -6e5, 6e5);
        s.y = clamp(s.y + s.vy * dt, -6e5, 6e5);
        if (sprint) s.e = Math.max(0, s.e - 3 * dt);
        this.eachCell(s.x, s.y, S.pick + CELL * .5, c => {
          c.sparks.forEach(sp => {
            if (sp.pending || this.isTaken(sp.id)) return;
            if (dst(sp.x, sp.y, s.x, s.y) < S.pick) { sp.pending = true; this.send({ t: "pk", id: sp.id }); }
          });
        });
        const bc = this.nearBeacon();
        if (this.feeding && bc && s.e >= 1) {
          this.feedAcc += dt;
          s.feedUntil = now + 380;
          if (this.feedAcc >= .22) {
            this.feedAcc = 0;
            let crowd = 1;
            for (const p of this.players.values()) if (dst(p.x, p.y, bc.beacon.x, bc.beacon.y) < 210) crowd++;
            const a = Math.min(Math.floor(s.e), Math.max(1, Math.round(S.flow * (crowd >= 2 ? 1.5 : 1))));
            if (a > 0) { s.e -= a; this.send({ t: "fd", b: bc.beacon.id, a }); Sound.feed(); this.syncUpgrades(); }
          }
        } else this.feedAcc = .18;
        const lit = this.nearLit();
        const safe = lit && dst(lit.x, lit.y, s.x, s.y) < 230;
        s.h = Math.min(S.heat, s.h + (S.regen + (safe ? 13 : 0)) * dt);
        const mul = 1 + .16 * (this.st.night - 1);
        this.eachCell(s.x, s.y, CELL, c => c.shadows.forEach(sh => {
          if (sh.stun > Date.now()) return;
          const p = this.shadowPos(sh);
          if (lit && dst(p.x, p.y, lit.x, lit.y) < 250) return;
          if (dst(p.x, p.y, s.x, s.y) < 50) {
            s.h -= 17 * mul * dt;
            this.flash = Math.min(1, this.flash + dt * 2);
            if (now - this.hurtAt > 430) { this.hurtAt = now; Sound.hurt(); this.cam.shake = Math.max(this.cam.shake, 3); this.burst(s.x, s.y, "#ff5470", 4, 80); }
          }
        }));
        if (s.h <= 0) this.die();
        this.accMove += dt;
        const rate = this.roster.length > 12 ? .25 : this.roster.length > 5 ? .16 : .1;
        if (this.accMove >= rate) {
          this.accMove = 0;
          this.send({ t: "mv", x: Math.round(s.x), y: Math.round(s.y), e: Math.floor(s.e), h: Math.round(s.h), s: Math.round(s.score), sp: sprint ? 1 : 0 });
        }
      }
      for (const p of this.players.values()) {
        const f = 1 - Math.exp(-dt * 11);
        p.x += (p.tx - p.x) * f;
        p.y += (p.ty - p.y) * f;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 16) p.trail.shift();
      }
      if (this.isHost()) {
        this.accFlush += dt;
        if (this.accFlush > .25) {
          this.accFlush = 0;
          for (const id of this.dirty) { const b = this.beacon(id); if (!b.lit) this.send({ t: "bs", b: id, e: Math.round(b.e) }); }
          this.dirty.clear();
          this.accSave += dt;
          if (this.accSave > 6) { this.accSave = 0; this.send({ t: "sy", ...this.snapshot() }); }
        }
      }
      const cf = 1 - Math.exp(-dt * 5);
      this.cam.x += (s.x + s.vx * .28 - this.cam.x) * cf;
      this.cam.y += (s.y + s.vy * .28 - this.cam.y) * cf;
      this.cam.z += (clamp(this.zoomWish, .55, 1.6) - (s.sprint ? .04 : 0) - this.cam.z) * (1 - Math.exp(-dt * 4));
      this.cam.z = clamp(this.cam.z, .5, 1.7);
      this.cam.shake *= Math.exp(-dt * 6);
      this.flash *= Math.exp(-dt * 2.4);
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        const dr = Math.exp(-dt * p.d);
        p.vx *= dr; p.vy *= dr; p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      if (this.parts.length > MAXP) this.parts.splice(0, this.parts.length - MAXP);
      this.pulses = this.pulses.filter(p => now - p.t0 < 650);
      this.floats = this.floats.filter(f => now - f.t0 < 1000);
      this.pings = this.pings.filter(p => now - p.t0 < 2400);
      this.beams = this.beams.filter(b => now - b.t0 < 480);
      this.accPrune += dt;
      if (this.accPrune > 5) {
        this.accPrune = 0;
        const t = Date.now();
        for (const [id, u] of this.st.taken) if (u < t - 4000) this.st.taken.delete(id);
        this.persist(false);
      }
      this.accHud += dt;
      if (this.accHud > .18) { this.accHud = 0; this.hud(); }
      this.accRadar += dt;
      if (this.accRadar > .14) { this.accRadar = 0; this.radar(); }
    }

    hud() {
      const d = this.dom, s = this.self, S = this.stats();
      const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
      set(d.energy, String(Math.floor(s.e)));
      set(d.cap, "/" + S.cap);
      set(d.score, "★ " + Math.round(s.score));
      set(d.heatNum, String(Math.max(0, Math.round(s.h))));
      d.heatFill.style.width = clamp(s.h / S.heat * 100, 0, 100) + "%";
      set(d.night, String(this.st.night));
      set(d.lit, String(this.st.lit));
      const c = this.cell(Math.floor(s.x / CELL), Math.floor(s.y / CELL));
      set(d.bio, c.B.n);
      set(d.coord, Math.round(s.x) + ":" + Math.round(s.y));
      const bc = this.nearBeacon();
      let hint = "Собирай искры ✦", hot = false;
      if (bc) {
        let crowd = 1;
        for (const p of this.players.values()) if (dst(p.x, p.y, bc.beacon.x, bc.beacon.y) < 210) crowd++;
        hint = (this.coarse ? "Держи ⚡" : "Держи E") + " — влить в маяк " + Math.floor(this.beacon(bc.beacon.id).e / this.cap(bc) * 100) + "%" + (crowd >= 2 ? " · РЕЗОНАНС ×1.5" : "");
        hot = true;
      } else if (s.e >= 270) { hint = "Запас полон — неси к маяку или качай апгрейд"; hot = true; }
      set(d.hint, hint);
      d.hint.classList.toggle("hot", hot);
      const cd = Math.max(0, 4500 - (Date.now() - this.cdPulse));
      d.tPulse.style.opacity = cd > 0 ? ".45" : "1";
      this.syncUpgrades();
      this.paintRoster();
    }

    render(now) {
      const g = this.cx, t = now / 1000;
      const cx = num(this.cam.x, 320), cy = num(this.cam.y, 420), z = clamp(num(this.cam.z, 1), .5, 1.7);
      const home = this.cell(Math.floor(cx / CELL), Math.floor(cy / CELL));
      const B = home.B;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (!this.skyCache || this.skyBio !== home.biome || this.skyH !== this.h) {
        const sk = g.createLinearGradient(0, 0, 0, this.h);
        sk.addColorStop(0, B.sky[0]); sk.addColorStop(.45, B.sky[1]); sk.addColorStop(.78, B.sky[2]); sk.addColorStop(1, B.sky[3]);
        this.skyCache = sk; this.skyBio = home.biome; this.skyH = this.h;
      }
      g.fillStyle = this.skyCache;
      g.fillRect(0, 0, this.w, this.h);
      for (const st of this.stars) {
        const sx = ((st.x * this.w - cx * .05) % this.w + this.w) % this.w;
        const sy = ((st.y * this.h - cy * .05) % this.h + this.h) % this.h;
        g.globalAlpha = .18 + .3 * (.5 + .5 * Math.sin(t * 1.3 + st.p));
        g.fillStyle = "#f7edd8";
        g.fillRect(sx, sy, st.r, st.r);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "screen";
      for (let i = 0; i < 2; i++) {
        const base = this.h * (.2 + i * .22);
        g.beginPath(); g.moveTo(0, base);
        for (let x = 0; x <= this.w; x += 48) g.lineTo(x, base + Math.sin(x * .005 + t * .22 + i * 1.7) * 38 + Math.sin(x * .0015 - t * .1) * 54);
        g.lineTo(this.w, base + 140); g.lineTo(0, base + 140); g.closePath();
        const bg = g.createLinearGradient(0, base - 50, 0, base + 140);
        bg.addColorStop(0, rgba(i ? "#3fd8ff" : B.tint, 0));
        bg.addColorStop(.5, rgba(i ? "#3fd8ff" : B.tint, .055));
        bg.addColorStop(1, rgba(i ? "#3fd8ff" : B.tint, 0));
        g.fillStyle = bg; g.fill();
      }
      g.globalCompositeOperation = "source-over";
      const shx = (Math.random() - .5) * this.cam.shake, shy = (Math.random() - .5) * this.cam.shake;
      const world = () => { g.translate(this.w / 2, this.h / 2); g.scale(z, z); g.translate(-cx + shx, -cy + shy); };
      g.save(); world();
      const vw = this.w / z, vh = this.h / z;
      const x1 = cx - vw / 2 - 80, y1 = cy - vh / 2 - 130, x2 = cx + vw / 2 + 80, y2 = cy + vh / 2 + 170;
      const see = (x, y, m) => isFinite(x) && isFinite(y) && x > x1 - (m || 0) && x < x2 + (m || 0) && y > y1 - (m || 0) && y < y2 + (m || 0);
      const c1 = Math.floor(x1 / CELL), c2 = Math.floor(x2 / CELL), r1 = Math.floor(y1 / CELL), r2 = Math.floor(y2 / CELL);
      const cells = [];
      if (c2 - c1 <= 8 && r2 - r1 <= 8) for (let a = c1; a <= c2; a++) for (let b = r1; b <= r2; b++) cells.push(this.cell(a, b));
      const lights = [];
      g.lineWidth = 2;
      for (const c of cells) {
        g.strokeStyle = c.B.grass;
        for (const gr of c.grass) {
          if (!see(gr.x, gr.y)) continue;
          const sw = Math.sin(t * 1.15 + gr.ph) * 4;
          g.beginPath();
          g.moveTo(gr.x, gr.y);
          g.quadraticCurveTo(gr.x + sw * .5, gr.y - gr.h * .6, gr.x + sw, gr.y - gr.h);
          g.moveTo(gr.x + 4 * gr.s, gr.y);
          g.quadraticCurveTo(gr.x + 4 + sw * .4, gr.y - gr.h * .5, gr.x + 4 + sw * .8, gr.y - gr.h * .72);
          g.stroke();
        }
      }
      for (const c of cells) {
        if (c.beacon && see(c.beacon.x, c.beacon.y, 560)) {
          const b = this.beacon(c.beacon.id), cp = this.cap(c), bx = c.beacon.x, by = c.beacon.y;
          lights.push({ x: bx, y: by - 40, r: b.lit ? 470 : 130, a: b.lit ? 1 : .55 });
          if (b.lit) {
            g.globalCompositeOperation = "lighter";
            const beam = g.createLinearGradient(0, by - 620, 0, by - 70);
            beam.addColorStop(0, rgba("#3fd8ff", 0)); beam.addColorStop(1, rgba("#3fd8ff", .26));
            g.fillStyle = beam; g.fillRect(bx - 14, by - 620, 28, 550);
            g.globalAlpha = .48 + .12 * Math.sin(t * 3);
            g.drawImage(glow("#3fd8ff"), bx - 160, by - 200, 320, 320);
            g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
          }
          g.fillStyle = "#1a1546";
          g.beginPath(); g.ellipse(bx, by, 38, 14, 0, 0, 6.284); g.fill();
          g.lineWidth = 5; g.strokeStyle = rgba("#3fd8ff", .16);
          g.beginPath(); g.arc(bx, by, 46, 0, 6.284); g.stroke();
          if (b.lit) { g.strokeStyle = rgba("#c6ff6b", .8); g.beginPath(); g.arc(bx, by, 46, 0, 6.284); g.stroke(); }
          else { g.strokeStyle = "#3fd8ff"; g.beginPath(); g.arc(bx, by, 46, -1.5708, -1.5708 + clamp(b.e / cp, 0, 1) * 6.284); g.stroke(); }
          const cg = g.createLinearGradient(0, by - 88, 0, by - 8);
          cg.addColorStop(0, rgba("#3fd8ff", b.lit ? .85 : .22)); cg.addColorStop(1, rgba("#221a5e", .9));
          g.fillStyle = cg;
          g.beginPath(); g.moveTo(bx, by - 88); g.lineTo(bx + 13, by - 55); g.lineTo(bx + 9, by - 9); g.lineTo(bx - 9, by - 9); g.lineTo(bx - 13, by - 55); g.closePath(); g.fill();
          g.lineWidth = 1.5; g.strokeStyle = rgba("#3fd8ff", b.lit ? 1 : .6); g.stroke();
          g.fillStyle = rgba(b.lit ? "#f7edd8" : "#3fd8ff", b.lit ? .9 : .32 + .2 * Math.sin(t * 2.4));
          g.beginPath(); g.arc(bx, by - 50, b.lit ? 6 : 4, 0, 6.284); g.fill();
          if (b.lit) for (let k = 0; k < 5; k++) { const a = t * 1.3 + k * 1.2566; g.fillStyle = rgba("#c6ff6b", .8); g.beginPath(); g.arc(bx + Math.cos(a) * 54, by - 48 + Math.sin(a) * 20, 2.1, 0, 6.284); g.fill(); }
        }
        for (const sp of c.sparks) {
          if (this.isTaken(sp.id) || !see(sp.x, sp.y)) continue;
          const y = sp.y + Math.sin(t * 2 + sp.ph) * 4;
          if (lights.length < 74) lights.push({ x: sp.x, y, r: 58, a: .5 });
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = sp.pending ? .2 : .48;
          g.drawImage(glow(c.B.spark), sp.x - 22, y - 22, 44, 44);
          g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
          g.save(); g.translate(sp.x, y); g.rotate(t * .8 + sp.ph);
          g.globalAlpha = sp.pending ? .35 : 1;
          g.fillStyle = c.B.spark;
          g.beginPath();
          for (let i = 0; i < 8; i++) { const a = i * .7854, r = i % 2 ? 2.5 : 7; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
          g.closePath(); g.fill();
          g.fillStyle = "#f7ffd8"; g.beginPath(); g.arc(0, 0, 1.7, 0, 6.284); g.fill();
          g.restore(); g.globalAlpha = 1;
        }
        for (const sh of c.shadows) {
          const p = this.shadowPos(sh);
          if (!see(p.x, p.y, 70)) continue;
          const stunned = sh.stun > Date.now();
          g.globalAlpha = stunned ? .3 : .85;
          g.fillStyle = "#12061c";
          g.beginPath(); g.ellipse(p.x, p.y, 25, 19 + Math.sin(t * 3 + sh.ph) * 3, 0, 0, 6.284); g.fill();
          g.lineWidth = 1.5; g.strokeStyle = rgba("#ff5470", stunned ? .3 : .7); g.stroke();
          g.fillStyle = stunned ? "#a99ecf" : "#ff5470";
          g.beginPath(); g.arc(p.x - 7, p.y - 3, 2.5, 0, 6.284); g.arc(p.x + 7, p.y - 3, 2.5, 0, 6.284); g.fill();
          g.globalAlpha = 1;
        }
      }
      for (const b of this.beams) {
        const age = (now - b.t0) / 480;
        g.globalAlpha = clamp(1 - age, 0, 1);
        const lg = g.createLinearGradient(b.x1, b.y1, b.x2, b.y2);
        lg.addColorStop(0, b.color); lg.addColorStop(1, "#ffd166");
        g.strokeStyle = lg; g.lineWidth = 3;
        g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();
        g.globalAlpha = 1;
      }
      const fly = (p, self) => {
        if (!see(p.x, p.y, 110)) return;
        const col = self ? (ME.color || "#ffb703") : p.color;
        const dim = num(p.h, 100) <= 0 ? .32 : 1;
        if (p.trail && p.trail.length > 1) {
          g.globalCompositeOperation = "lighter";
          for (let i = 0; i < p.trail.length; i++) {
            const tr = p.trail[i], f = i / p.trail.length;
            g.globalAlpha = f * (p.sprint ? .42 : .26) * dim;
            g.fillStyle = col;
            g.beginPath(); g.arc(tr.x, tr.y, 2 + f * 4.5, 0, 6.284); g.fill();
          }
          g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
        }
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = .52 * dim;
        g.drawImage(glow(col), p.x - 34, p.y - 34, 68, 68);
        g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
        const flap = Math.sin(t * 21 + (p.ph || 0)) * .34;
        g.fillStyle = "rgba(247,237,216," + (.3 * dim) + ")";
        g.save(); g.translate(p.x, p.y);
        g.save(); g.rotate(-.5 - flap); g.beginPath(); g.ellipse(-8, -5, 10, 4.4, 0, 0, 6.284); g.fill(); g.restore();
        g.save(); g.rotate(.5 + flap); g.beginPath(); g.ellipse(8, -5, 10, 4.4, 0, 0, 6.284); g.fill(); g.restore();
        g.restore();
        g.globalAlpha = dim;
        g.fillStyle = rgba(col, .85); g.beginPath(); g.arc(p.x, p.y, 8, 0, 6.284); g.fill();
        g.fillStyle = "#fff7e0"; g.beginPath(); g.arc(p.x, p.y, 4.4, 0, 6.284); g.fill();
        const dots = Math.min(9, Math.floor(num(p.e, 0) / 25));
        for (let k = 0; k < dots; k++) {
          const a = t * 1.5 + k * 6.283 / Math.max(dots, 1);
          g.fillStyle = rgba("#ffd166", .85);
          g.beginPath(); g.arc(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 13, 2.1, 0, 6.284); g.fill();
        }
        if (self) {
          g.strokeStyle = "rgba(247,237,216,.32)"; g.lineWidth = 1.4; g.setLineDash([4, 5]);
          g.save(); g.translate(p.x, p.y); g.rotate(t * .8); g.beginPath(); g.arc(0, 0, 16, 0, 6.284); g.stroke(); g.restore(); g.setLineDash([]);
        }
        g.globalAlpha = 1;
      };
      for (const p of this.players.values()) fly(p, false);
      if (!this.dead || true) fly(this.self, true);
      lights.push({ x: this.self.x, y: this.self.y, r: this.stats().light, a: 1 });
      for (const p of this.pulses) {
        const age = (now - p.t0) / 650;
        g.globalAlpha = clamp((1 - age) * .7, 0, 1);
        g.strokeStyle = "#ff4fd8"; g.lineWidth = 3 / (age + .3);
        g.beginPath(); g.arc(p.x, p.y, Math.max(1, age * p.r), 0, 6.284); g.stroke();
        g.beginPath(); g.arc(p.x, p.y, Math.max(1, age * p.r * .7), 0, 6.284); g.stroke();
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = "lighter";
      for (const p of this.parts) {
        const f = 1 - p.age / p.life;
        g.globalAlpha = clamp(f * .9, 0, 1);
        g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, Math.max(.4, p.r * (.5 + f * .5)), 0, 6.284); g.fill();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      g.restore();
      const lx = this.lx;
      lx.setTransform(1, 0, 0, 1, 0, 0);
      lx.clearRect(0, 0, this.lw, this.lh);
      lx.fillStyle = "rgba(3,2,14," + B.dark + ")";
      lx.fillRect(0, 0, this.lw, this.lh);
      lx.globalCompositeOperation = "destination-out";
      for (const L of lights) {
        const px = (this.w / 2 + (L.x - cx + shx) * z) / 2, py = (this.h / 2 + (L.y - cy + shy) * z) / 2, r = L.r * z / 2;
        if (!isFinite(px) || !isFinite(py) || !isFinite(r) || r < 1) continue;
        if (px < -r || py < -r || px > this.lw + r || py > this.lh + r) continue;
        const rg = lx.createRadialGradient(px, py, 0, px, py, r);
        rg.addColorStop(0, "rgba(0,0,0," + clamp(L.a, 0, 1) + ")");
        rg.addColorStop(.55, "rgba(0,0,0," + clamp(L.a * .5, 0, 1) + ")");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        lx.fillStyle = rg;
        lx.beginPath(); lx.arc(px, py, r, 0, 6.284); lx.fill();
      }
      lx.globalCompositeOperation = "source-over";
      g.drawImage(this.lightCv, 0, 0, this.w, this.h);
      g.save(); world();
      g.textAlign = "center";
      const label = p => {
        if (!see(p.x, p.y, 130)) return;
        const name = p === this.self ? ME.name : p.name;
        const col = p === this.self ? (ME.color || "#ffb703") : p.color;
        g.font = "600 12px Manrope, sans-serif";
        g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
        g.strokeText(name, p.x, p.y - 27);
        g.fillStyle = "#f7edd8"; g.fillText(name, p.x, p.y - 27);
        const sc = Math.round(p === this.self ? this.self.score : p.score);
        if (sc > 0) { g.font = "9px Manrope, sans-serif"; g.fillStyle = "#ffd166"; g.fillText("★" + sc, p.x, p.y - 39); }
        if (p.emote && p.emote.until > now) {
          const f = 1 - (p.emote.until - now) / 1500;
          g.font = Math.round(22 + Math.sin(f * 3.14) * 7) + "px sans-serif";
          g.globalAlpha = f > .8 ? clamp((1 - f) * 5, 0, 1) : 1;
          g.fillText(EMOTES[p.emote.k], p.x, p.y - 54 - f * 22);
          g.globalAlpha = 1;
        }
        if (p.bubble && p.bubble.until > now) {
          const txt = p.bubble.text.length > 28 ? p.bubble.text.slice(0, 27) + "…" : p.bubble.text;
          g.font = "600 12px Manrope, sans-serif";
          const tw = g.measureText(txt).width + 14;
          g.globalAlpha = clamp((p.bubble.until - now) / 400, 0, 1);
          g.fillStyle = "rgba(11,10,46,.94)";
          g.beginPath();
          const bx = p.x - tw / 2, by = p.y - 72;
          g.moveTo(bx + 7, by); g.arcTo(bx + tw, by, bx + tw, by + 22, 7); g.arcTo(bx + tw, by + 22, bx, by + 22, 7); g.arcTo(bx, by + 22, bx, by, 7); g.arcTo(bx, by, bx + tw, by, 7); g.closePath(); g.fill();
          g.lineWidth = 1; g.strokeStyle = rgba(col, .5); g.stroke();
          g.fillStyle = "#f7edd8"; g.fillText(txt, p.x, by + 15);
          g.globalAlpha = 1;
        }
      };
      for (const p of this.players.values()) label(p);
      label(this.self);
      for (const c of cells) {
        if (!c.beacon || !see(c.beacon.x, c.beacon.y, 180)) continue;
        const b = this.beacon(c.beacon.id), cp = this.cap(c);
        const txt = b.lit ? "МАЯК " + c.beacon.id + " ✦" : "МАЯК " + c.beacon.id + " · " + Math.floor(clamp(b.e / cp, 0, 1) * 100) + "% из " + cp + "⚡";
        g.font = "700 11px 'JetBrains Mono', monospace";
        g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
        g.strokeText(txt, c.beacon.x, c.beacon.y + 30);
        g.fillStyle = rgba("#3fd8ff", .95); g.fillText(txt, c.beacon.x, c.beacon.y + 30);
      }
      for (const p of this.pings) {
        const age = (now - p.t0) / 2400;
        g.save(); g.translate(p.x, p.y);
        g.globalAlpha = clamp(1 - age, 0, 1);
        g.strokeStyle = p.color; g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, Math.max(1, (age * 3 % 1) * 64), 0, 6.284); g.stroke();
        g.rotate(t * 2); g.strokeRect(-8, -8, 16, 16); g.rotate(-t * 2);
        g.font = "600 11px Manrope, sans-serif"; g.fillStyle = p.color;
        g.fillText(p.name + " → сюда", 0, -20);
        g.restore(); g.globalAlpha = 1;
      }
      for (const f of this.floats) {
        const age = (now - f.t0) / 1000;
        g.globalAlpha = clamp(1 - age, 0, 1);
        g.font = "700 13px 'JetBrains Mono', monospace";
        g.lineWidth = 3; g.strokeStyle = "rgba(5,4,26,.9)";
        g.strokeText(f.text, f.x, f.y - age * 42);
        g.fillStyle = f.color; g.fillText(f.text, f.x, f.y - age * 42);
        g.globalAlpha = 1;
      }
      g.restore();
      let target = null, bd = 1e9;
      for (const c of cells) {
        if (!c.beacon || this.beacon(c.beacon.id).lit) continue;
        const d2 = dst(c.beacon.x, c.beacon.y, this.self.x, this.self.y);
        if (d2 < bd) { bd = d2; target = c.beacon; }
      }
      if (!target) { const h0 = this.cell(0, 0).beacon; target = h0; bd = dst(h0.x, h0.y, this.self.x, this.self.y); }
      if (target && bd > 220) {
        const a = Math.atan2(target.y - this.self.y, target.x - this.self.x);
        const rad = Math.min(this.w, this.h) * .36;
        const ax = this.w / 2 + Math.cos(a) * rad, ay = this.h / 2 + Math.sin(a) * rad;
        g.save(); g.translate(ax, ay); g.rotate(a);
        g.globalAlpha = .72; g.fillStyle = "#3fd8ff";
        g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, -7); g.lineTo(-4, 0); g.lineTo(-8, 7); g.closePath(); g.fill();
        g.restore();
        g.globalAlpha = .8; g.textAlign = "center";
        g.font = "600 10px 'JetBrains Mono', monospace"; g.fillStyle = "#3fd8ff";
        g.fillText(Math.round(bd) + "м", ax, ay + 20);
        g.globalAlpha = 1;
      }
      if (this.flash > .01) { g.fillStyle = "rgba(255,84,112," + clamp(this.flash * .2, 0, 1) + ")"; g.fillRect(0, 0, this.w, this.h); }
    }

    radar() {
      const g = this.rx, R = 1500;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = "#07061f"; g.fillRect(0, 0, this.rw, this.rh);
      const s = this.self;
      const sy = R * (this.rh / this.rw);
      const px = x => (x - s.x) / (R * 2) * this.rw + this.rw / 2;
      const py = y => (y - s.y) / (sy * 2) * this.rh + this.rh / 2;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        const wx = s.x - R + (i + .5) * (R * 2 / 6), wy = s.y - sy + (j + .5) * (sy * 2 / 6);
        const c = this.cell(Math.floor(wx / CELL), Math.floor(wy / CELL));
        g.fillStyle = rgba(c.B.tint, .1);
        g.fillRect(i * this.rw / 6, j * this.rh / 6, this.rw / 6 + 1, this.rh / 6 + 1);
      }
      g.strokeStyle = "rgba(63,216,255,.12)"; g.lineWidth = 1;
      const gx1 = Math.floor((s.x - R) / CELL), gx2 = Math.floor((s.x + R) / CELL);
      if (gx2 - gx1 <= 12) for (let a = gx1; a <= gx2; a++) { const X = px(a * CELL); g.beginPath(); g.moveTo(X, 0); g.lineTo(X, this.rh); g.stroke(); }
      const gy1 = Math.floor((s.y - sy) / CELL), gy2 = Math.floor((s.y + sy) / CELL);
      if (gy2 - gy1 <= 12) for (let b = gy1; b <= gy2; b++) { const Y = py(b * CELL); g.beginPath(); g.moveTo(0, Y); g.lineTo(this.rw, Y); g.stroke(); }
      this.eachCell(s.x, s.y, R, c => {
        g.fillStyle = rgba(c.B.spark, .6);
        for (const sp of c.sparks) {
          if (this.isTaken(sp.id)) continue;
          const X = px(sp.x), Y = py(sp.y);
          if (X < 0 || Y < 0 || X > this.rw || Y > this.rh) continue;
          g.fillRect(X - .5, Y - .5, 1.5, 1.5);
        }
        g.fillStyle = "rgba(255,84,112,.7)";
        for (const sh of c.shadows) {
          const p = this.shadowPos(sh), X = px(p.x), Y = py(p.y);
          if (X < 0 || Y < 0 || X > this.rw || Y > this.rh) continue;
          g.fillRect(X - 1, Y - 1, 2.3, 2.3);
        }
        if (c.beacon) {
          const b = this.beacon(c.beacon.id), X = px(c.beacon.x), Y = py(c.beacon.y);
          g.fillStyle = b.lit ? "#3fd8ff" : rgba("#3fd8ff", .42);
          g.beginPath(); g.arc(X, Y, b.lit ? 3.4 : 2.4, 0, 6.284); g.fill();
          if (b.lit) { g.fillStyle = rgba("#3fd8ff", .18); g.beginPath(); g.arc(X, Y, 8, 0, 6.284); g.fill(); }
        }
      });
      const now = performance.now();
      for (const p of this.pings) {
        const age = (now - p.t0) / 2400;
        g.strokeStyle = rgba(p.color, clamp(1 - age, 0, 1)); g.lineWidth = 1.4;
        g.beginPath(); g.arc(px(p.x), py(p.y), 3 + age * 11, 0, 6.284); g.stroke();
      }
      for (const p of this.players.values()) { g.fillStyle = p.color; g.beginPath(); g.arc(px(p.x), py(p.y), 2.5, 0, 6.284); g.fill(); }
      g.fillStyle = ME.color || "#ffb703";
      g.beginPath(); g.arc(this.rw / 2, this.rh / 2, 3.2, 0, 6.284); g.fill();
      g.strokeStyle = "#f7edd8"; g.lineWidth = 1.2;
      g.beginPath(); g.arc(this.rw / 2, this.rh / 2, 5.2, 0, 6.284); g.stroke();
      g.fillStyle = "rgba(247,237,216,.45)";
      g.font = "700 9px 'JetBrains Mono', monospace"; g.textAlign = "center";
      g.fillText("С", this.rw / 2, 10);
    }

    destroy() {
      this.running = false;
      this.persist(true);
      try { cancelAnimationFrame(this.raf); } catch (e) {}
      window.removeEventListener("keydown", this.onKey);
      window.removeEventListener("keyup", this.onKeyUp);
      window.removeEventListener("blur", this.onBlur);
      window.removeEventListener("resize", this.onResize);
      window.removeEventListener("pagehide", this.onHide);
      document.removeEventListener("visibilitychange", this.onHide);
      try { this.ro.disconnect(); } catch (e) {}
      if (this.ch) { try { this.ch.untrack(); SB.removeChannel(this.ch); } catch (e) {} this.ch = null; }
      this.players.clear();
      this.cells.clear();
      this.parts.length = 0;
      this.host.innerHTML = "";
    }
  }

  let game = null, mount = null;

  async function page(room) {
    const main = el("main");
    main.innerHTML = "";
    const card = h("div", { class: "game-card" }, [
      h("div", { class: "gc-art" }, [h("i")]),
      h("div", {}, [
        h("h3", { text: "НЕОНОВЫЙ ЛУГ" }),
        h("p", { text: "Бесконечный ночной луг на четверых и больше. Собирай искры, вливай их в маяки, качай восемь апгрейдов и не дай теням выпить твой жар. Каждые четыре маяка — новая ночь." }),
        h("div", { class: "gc-btns" }, [
          h("button", { class: "btn-amber", type: "button", text: "✦ Играть", onclick: () => start(room || CFG.room) }),
          h("button", { class: "btn-ghost", type: "button", text: "Позвать друга", onclick: () => pickFriend() }),
          h("button", { class: "btn-ghost", type: "button", text: "Своя комната", onclick: () => newRoom() })
        ])
      ])
    ]);
    const lbBody = h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Считаем рекорды…" })]);
    mount = h("div", {});
    main.append(
      h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Игры", h("span", { class: "r" }, [h("span", { class: "small muted", text: "прогресс в облаке" })])]), h("div", { class: "bx-body" }, [card])]),
      mount,
      h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Таблица светочей", h("span", { class: "r" }, [h("button", { class: "link-btn", type: "button", text: "обновить", onclick: () => loadLb(lbBody) })])]), lbBody])
    );
    loadLb(lbBody);
    if (room) start(room);
  }

  async function loadLb(body) {
    try {
      const rows = await api.scores();
      body.innerHTML = "";
      if (!rows.length) { body.append(h("div", { class: "empty", text: "Рекордов пока нет — зажги первый маяк и стань первым светочем." })); return; }
      const tbl = h("table", { class: "lb" }, [h("tr", {}, [h("th", { text: "#" }), h("th", { text: "Светляк" }), h("th", { text: "Сияние" }), h("th", { text: "Ночь" }), h("th", { text: "Искр" })])]);
      rows.forEach((r, i) => {
        tbl.append(h("tr", { class: r.user_id === ME.id ? "me" : "" }, [
          h("td", { text: String(i + 1) }),
          h("td", {}, [h("a", { class: "pl", href: "#/user/" + r.user_id }, [h("img", { src: avatar(r.p, 26), alt: "" }), r.p.name])]),
          h("td", { text: "★ " + r.score }),
          h("td", { text: String(r.night) }),
          h("td", { text: String(r.sparks) })
        ]));
      });
      body.append(tbl);
    } catch (e) { body.innerHTML = ""; body.append(h("div", { class: "empty", text: "Рекорды не загрузились" })); }
  }

  function start(room) {
    Sound.init();
    teardown();
    if (!mount) return;
    game = new Game(mount, room);
    mount.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function teardown() { if (game) { try { game.destroy(); } catch (e) { console.error(e); } game = null; } }
  function newRoom() {
    const inp = h("input", { value: "луг-" + Math.random().toString(36).slice(2, 6), maxlength: "24" });
    modal("Своя комната", h("div", {}, [h("p", { class: "muted small", style: { marginBottom: "8px" }, text: "Друзья попадут в тот же луг, если введут такое же имя комнаты." }), inp]), close => [
      h("button", { class: "btn", type: "button", text: "Отмена", onclick: close }),
      h("button", { class: "btn pri", type: "button", text: "Создать луг", onclick: () => { const v = inp.value.trim().replace(/[^\wа-яА-Я-]/g, "").slice(0, 24) || CFG.room; close(); App.go("#/games?room=" + encodeURIComponent(v)); } })
    ]);
    setTimeout(() => inp.focus(), 30);
  }
  async function pickFriend() {
    try {
      const rows = (await api.friendRows()).filter(r => r.status === "accepted");
      if (!rows.length) { toast("Сначала добавь друзей — раздел «Друзья»", "warn"); App.go("#/friends"); return; }
      const list = h("div", {}, rows.map(r => h("div", { class: "fr-row" }, [
        h("img", { class: "ava", src: avatar(r.other, 50), alt: "" }),
        h("div", { class: "fb" }, [h("a", { href: "#/user/" + r.other.id, style: { fontWeight: "bold" }, text: r.other.name }), h("div", { class: "small muted", text: ONLINE.has(r.other.id) ? "в сети" : "не в сети" })]),
        h("div", { class: "fa" }, [h("button", { class: "btn pri sm", type: "button", text: "Позвать на луг", onclick: () => { el("modal").hidden = true; Chat.invite(r.other.id); } })])
      ])));
      modal("Кого позвать на луг?", list);
    } catch (e) { toast("Не удалось загрузить друзей", "err"); }
  }

  return { page, teardown, start };
})();
