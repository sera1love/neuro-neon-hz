const Slither = (() => {
  const R = 2000, FOOD = 340, SEG = 5, SPACING = 3;
  const COLORS = ["#5dff9d", "#3fd8ff", "#ff4fd8", "#ffb703", "#ff5470", "#b18cff", "#c6ff6b", "#6ea8ff"];
  const BOT_NAMES = ["Пиявка", "Кабель", "Шланг", "Угорь", "Провод", "Ленточка", "Змейка", "Трос"];
  const hs = a => { a |= 0; a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); return (a ^ (a >>> 16)) >>> 0; };
  const seedOf = s => { let x = 2166136261 | 0; const t = String(s || "slither"); for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619); return hs(x) | 0; };
  const rngOf = seed => { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const Snd = {
    ctx: null, gain: null, muted: Store.get("lug-mute", "0") === "1",
    init() { if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; } try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); this.gain = this.ctx.createGain(); this.gain.gain.value = this.muted ? 0 : .45; this.gain.connect(this.ctx.destination); } catch (e) { this.ctx = null; } },
    t(f, d, v, type, slide) { if (!this.ctx || this.muted || Store.get("lug-mute", "0") === "1") return; try { const c = this.ctx, t0 = c.currentTime, o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + d); const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .008); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(g); g.connect(this.gain); o.start(t0); o.stop(t0 + d + .02); } catch (e) {} },
    eat() { this.t([660, 784, 880, 1046][Math.floor(Math.random() * 4)], .1, .05); },
    boost() { this.t(140, .12, .04, "sawtooth", 240); },
    die() { [440, 330, 220, 140].forEach((f, i) => setTimeout(() => this.t(f, .5, .1, "triangle"), i * 90)); },
    kill() { [784, 1046, 1318].forEach((f, i) => setTimeout(() => this.t(f, .3, .09), i * 60)); },
    born() { [330, 494, 659].forEach((f, i) => setTimeout(() => this.t(f, .3, .08), i * 70)); }
  };
  let inst = null;

  class Snake {
    constructor(x, y, color, name, bot) {
      this.x = num(x, 0); this.y = num(y, 0);
      this.a = Math.random() * 6.283; this.ta = this.a;
      this.len = 24; this.color = color; this.name = name; this.bot = !!bot;
      this.path = [];
      for (let i = 0; i < 96; i++) this.path.push({ x: this.x - Math.cos(this.a) * i * SEG, y: this.y - Math.sin(this.a) * i * SEG });
      this.alive = true; this.boost = false; this.acc = 0; this.score = 24; this.kills = 0; this.respawnAt = 0; this.wander = 0;
      this.tx = this.x; this.ty = this.y;
    }
    radius() { return 6 + Math.min(9, Math.max(10, this.len) / 90); }
    segs() {
      const out = [];
      if (!this.path.length) return out;
      for (let i = 0; i < this.len; i++) { const p = this.path[i * SPACING]; if (p) out.push(p); }
      return out;
    }
    move(dt, speed) {
      if (!isFinite(this.x) || !isFinite(this.y)) { this.x = 0; this.y = 0; }
      const d = angDiff(this.a, this.ta);
      const turn = 3.4 * dt;
      this.a += clamp(d, -turn, turn);
      const v = speed * (this.boost && this.len > 22 ? 1.85 : 1);
      this.x += Math.cos(this.a) * v * dt;
      this.y += Math.sin(this.a) * v * dt;
      const dd = Math.hypot(this.x, this.y);
      if (dd > R - 20) { const k = (R - 20) / dd; this.x *= k; this.y *= k; this.ta = Math.atan2(-this.y, -this.x); this.a = this.ta; }
      this.acc += v * dt;
      let guard = 0;
      while (this.acc >= SEG && guard++ < 40) { this.acc -= SEG; this.path.unshift({ x: this.x, y: this.y }); }
      const need = this.len * SPACING + 6;
      if (this.path.length > need) this.path.length = need;
      if (this.boost && this.len > 22) { this.len = Math.max(12, this.len - 9 * dt); this.score = Math.max(this.score, Math.floor(this.len)); }
    }
  }

  class Game {
    constructor(host, room) {
      this.host = host; this.room = String(room || "slither").slice(0, 40);
      this.seed = seedOf(this.room);
      this.tab = ME.id.slice(0, 8) + "-" + Math.random().toString(36).slice(2, 7);
      const rng = rngOf(this.seed);
      this.food = []; this.eaten = new Map();
      for (let i = 0; i < FOOD; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * (R - 60); this.food.push({ id: i, x: Math.cos(a) * r, y: Math.sin(a) * r, c: COLORS[Math.floor(rng() * COLORS.length)], v: 1 + Math.floor(rng() * 3) }); }
      this.me = new Snake(0, 0, ME.color || COLORS[0], fullName(ME), false);
      this.bots = []; this.remotes = new Map(); this.parts = []; this.hostTab = this.tab; this.roster = [];
      for (let i = 0; i < 7; i++) this.bots.push(this.newBot(i));
      this.cam = { x: 0, y: 0, z: 1 }; this.zoom = 1;
      this.pointer = { x: 0, y: 0, on: false }; this.keys = new Set(); this.joy = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
      this.dead = false; this.paused = false; this.running = true; this.best = 24; this.submitted = 0;
      this.aNet = 0; this.aHud = 0; this.aMini = 0; this.aBot = 0; this.errAt = 0;
      this.build(); this.bind(); this.resize(); this.net();
      this.last = performance.now();
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
    newBot(i) {
      const a = Math.random() * 6.283, r = 400 + Math.random() * (R - 700);
      const b = new Snake(Math.cos(a) * r, Math.sin(a) * r, COLORS[(i + 2) % COLORS.length], BOT_NAMES[i % BOT_NAMES.length], true);
      b.len = 24 + Math.floor(Math.random() * 60);
      b.id = "bot" + i;
      return b;
    }
    build() {
      const d = this.d = {};
      d.len = h("b", { text: "24" }); d.kills = h("b", { text: "0" }); d.rank = h("b", { text: "1" });
      d.sound = h("button", { class: "sl-btn", type: "button", text: "звук" });
      d.pause = h("button", { class: "sl-btn", type: "button", text: "пауза" });
      d.exit = h("button", { class: "sl-btn", type: "button", text: "выйти" });
      d.cv = h("canvas", { class: "sl-cv" });
      d.hint = h("div", { class: "sl-hint", text: "Веди мышью · Shift — ускорение" });
      d.ov = h("div", { class: "sl-ov" }); d.ov.hidden = true;
      d.boost = h("button", { type: "button", text: "GAZ" });
      d.stage = h("div", { class: "sl-stage" }, [d.cv, d.hint, h("div", { class: "sl-hud" }, [
        h("div", { class: "sl-meter" }, ["длина ", d.len]),
        h("div", { class: "sl-meter" }, ["жертв ", d.kills]),
        h("div", { class: "sl-meter" }, ["место ", d.rank])
      ]), h("div", { class: "sl-touch" }, [d.boost]), d.ov]);
      d.mini = h("canvas", { class: "sl-mini" });
      d.board = h("ul", { class: "sl-board" });
      d.root = h("div", { class: "sl" }, [
        h("div", { class: "sl-top" }, [h("span", { class: "sl-title", text: "СЛИЗАРИО" }), h("span", { class: "sl-chip" }, ["искр на арене ", h("b", { text: String(FOOD) })]), h("span", { class: "r" }, [d.sound, d.pause, d.exit])]),
        h("div", { class: "sl-wrap" }, [d.stage, h("div", { class: "sl-side" }, [
          h("div", { class: "sl-sec" }, [h("h4", {}, ["КАРТА"]), d.mini]),
          h("div", { class: "sl-sec" }, [h("h4", {}, ["ЛИДЕРЫ АРЕНЫ"]), d.board])
        ])]),
        h("div", { class: "sl-keys", text: "Мышь или WASD — поворот · Shift / пробел / кнопка GAZ — ускорение за длину · Esc — пауза · колесо — зум. Головой в чужое тело — рассыпаешься искрами." })
      ]);
      this.host.innerHTML = "";
      this.host.append(d.root);
      this.cx = d.cv.getContext("2d");
      this.mx = d.mini.getContext("2d");
    }
    bind() {
      const d = this.d;
      this.kd = e => {
        const tag = (e.target && e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (!this.running) return;
        const k = String(e.key || "").toLowerCase();
        if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
        if (k === "escape") { this.togglePause(); return; }
        if (this.paused) return;
        this.keys.add(k);
        if (k === "shift" || k === " ") this.me.boost = true;
      };
      this.ku = e => { const k = String(e.key || "").toLowerCase(); this.keys.delete(k); if (k === "shift" || k === " ") this.me.boost = false; };
      this.bl = () => { this.keys.clear(); this.me.boost = false; this.joy.on = false; };
      this.rs = () => this.resize();
      this.hd = () => { if (document.hidden) this.bl(); };
      window.addEventListener("keydown", this.kd);
      window.addEventListener("keyup", this.ku);
      window.addEventListener("blur", this.bl);
      window.addEventListener("resize", this.rs);
      document.addEventListener("visibilitychange", this.hd);
      d.cv.addEventListener("pointermove", e => { const r = d.cv.getBoundingClientRect(); this.pointer.x = e.clientX - r.left; this.pointer.y = e.clientY - r.top; this.pointer.on = true; });
      d.cv.addEventListener("pointerdown", e => {
        Snd.init();
        if (this.paused) return;
        const r = d.cv.getBoundingClientRect();
        this.pointer.x = e.clientX - r.left; this.pointer.y = e.clientY - r.top; this.pointer.on = true;
        if (e.pointerType === "touch") { this.joy = { on: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 }; try { d.cv.setPointerCapture(e.pointerId); } catch (x) {} }
        else this.me.boost = true;
        if (this.dead) this.respawn();
      });
      d.cv.addEventListener("pointerup", e => { if (e.pointerType !== "touch") this.me.boost = false; if (this.joy.on && e.pointerId === this.joy.id) this.joy.on = false; });
      d.cv.addEventListener("pointercancel", () => { this.joy.on = false; this.me.boost = false; });
      d.cv.addEventListener("wheel", e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(-num(e.deltaY, 0) * .001), .55, 1.5); }, { passive: false });
      d.cv.addEventListener("contextmenu", e => e.preventDefault());
      d.boost.addEventListener("pointerdown", e => { e.preventDefault(); Snd.init(); this.me.boost = true; });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => d.boost.addEventListener(ev, () => { this.me.boost = false; }));
      d.sound.addEventListener("click", () => { Snd.init(); Snd.muted = !Snd.muted; Store.set("lug-mute", Snd.muted ? "1" : "0"); d.sound.textContent = Snd.muted ? "звук выкл" : "звук"; d.sound.classList.toggle("on", !Snd.muted); });
      d.pause.addEventListener("click", () => this.togglePause());
      d.exit.addEventListener("click", () => App.go("#/games"));
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(d.stage);
    }
    resize() {
      const r = this.d.stage.getBoundingClientRect();
      this.w = Math.max(280, Math.round(r.width || 640));
      this.h = Math.max(240, Math.round(r.height || 420));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.d.cv.width = Math.round(this.w * this.dpr);
      this.d.cv.height = Math.round(this.h * this.dpr);
      const m = this.d.mini.getBoundingClientRect();
      this.mw = Math.max(60, Math.round(m.width || 190)); this.mh = Math.max(50, Math.round(m.height || 110));
      this.d.mini.width = Math.round(this.mw * this.dpr);
      this.d.mini.height = Math.round(this.mh * this.dpr);
    }
    net() {
      try {
        this.ch = SB.channel("lug-slither:" + this.room, { config: { broadcast: { self: true }, presence: { key: this.tab } } });
        this.ch.on("broadcast", { event: "m" }, ({ payload }) => { if (payload && payload.from) { try { this.onMsg(String(payload.from), payload); } catch (e) {} } });
        this.ch.on("presence", { event: "sync" }, () => { try { this.syncRoster(); } catch (e) {} });
        this.ch.subscribe(async s => { if (s !== "SUBSCRIBED" || !this.running) return; try { await this.ch.track({ id: this.tab, name: fullName(ME), color: ME.color || COLORS[0], at: Date.now() }); } catch (e) {} this.syncRoster(); });
      } catch (e) { this.ch = null; }
    }
    send(m) { if (!this.ch) return; try { this.ch.send({ type: "broadcast", event: "m", payload: { ...m, from: this.tab } }); } catch (e) {} }
    isHost() { return this.hostTab === this.tab; }
    syncRoster() {
      if (!this.ch) return;
      let st = {};
      try { st = this.ch.presenceState() || {}; } catch (e) { return; }
      const arr = [];
      for (const k in st) { const m = Array.isArray(st[k]) ? st[k][0] : null; if (m && m.id) arr.push({ id: String(m.id), name: String(m.name || "Змейка"), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORS[1], at: num(m.at, 0) }); }
      arr.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
      this.roster = arr;
      this.hostTab = arr.length ? arr[0].id : this.tab;
      const ids = new Set(arr.map(p => p.id));
      for (const id of [...this.remotes.keys()]) if (!ids.has(id)) this.remotes.delete(id);
    }
    onMsg(from, m) {
      if (!this.running || !m || from === this.tab) return;
      if (m.t === "mv") {
        let s = this.remotes.get(from);
        const meta = this.roster.find(r => r.id === from) || { name: "Змейка", color: COLORS[1] };
        if (!s) { if (this.remotes.size > 40) return; s = new Snake(num(m.x, 0), num(m.y, 0), meta.color, meta.name, false); s.id = from; this.remotes.set(from, s); }
        s.tx = num(m.x, s.x); s.ty = num(m.y, s.y); s.ta = num(m.a, s.a);
        s.len = clamp(int(m.l, 24), 10, 4000); s.boost = !!m.b; s.alive = !m.d;
        s.name = meta.name; s.color = meta.color;
      } else if (m.t === "eat") {
        this.eaten.set(int(m.id, -1), Date.now() + 9000);
      } else if (m.t === "bots" && !this.isHost()) {
        (Array.isArray(m.b) ? m.b : []).forEach(r => {
          let b = this.bots.find(x => x.id === r.id);
          if (!b) { if (this.bots.length > 12) return; b = new Snake(num(r.x, 0), num(r.y, 0), r.c || COLORS[2], r.n || "Бот", true); b.id = String(r.id); this.bots.push(b); }
          b.tx = num(r.x, b.x); b.ty = num(r.y, b.y); b.ta = num(r.a, b.a);
          b.len = clamp(int(r.l, 24), 10, 4000); b.alive = !!r.al;
        });
      } else if (m.t === "die") {
        const s = this.remotes.get(from);
        if (s && s.alive) { s.alive = false; this.burst(s.x, s.y, s.color, 26); }
      }
    }
    burst(x, y, c, n) { if (!isFinite(x) || !isFinite(y)) return; for (let i = 0; i < n && this.parts.length < 400; i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 180; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .5 + Math.random() * .5, age: 0, r: 1.5 + Math.random() * 3, c }); } }
    others() {
      const out = [];
      for (const b of this.bots) if (b.alive) out.push(b);
      for (const s of this.remotes.values()) if (s.alive) out.push(s);
      return out;
    }
    hit(s) {
      if (!s || !s.alive) return null;
      const r = s.radius();
      for (const o of this.others()) {
        if (o === s || !o.path || o.path.length < 8) continue;
        const or2 = o.radius() * .8 + r;
        const lim = or2 * or2;
        for (let i = 6; i < o.path.length; i += 6) {
          const p = o.path[i];
          const dx = p.x - s.x, dy = p.y - s.y;
          if (dx * dx + dy * dy < lim) return o;
        }
      }
      return null;
    }
    eatAt(s) {
      if (!s || !s.alive) return;
      const r = s.radius() + 12, r2 = r * r;
      const now = Date.now();
      for (const f of this.food) {
        const u = this.eaten.get(f.id);
        if (u && u > now) continue;
        const dx = f.x - s.x, dy = f.y - s.y;
        if (dx * dx + dy * dy < r2) {
          this.eaten.set(f.id, now + 9000);
          s.len = Math.min(4000, s.len + f.v * 2.2);
          s.score = Math.max(s.score, Math.floor(s.len));
          if (s === this.me) { Snd.eat(); this.send({ t: "eat", id: f.id }); this.burst(f.x, f.y, f.c, 4); }
        }
      }
    }
    die(s, killer) {
      if (!s || !s.alive) return;
      s.alive = false;
      this.burst(s.x, s.y, s.color, 34);
      const now = Date.now();
      for (let i = 0; i < s.len; i += 6) {
        const p = s.path[i * SPACING];
        if (!p) continue;
        const f = this.food.find(x => (this.eaten.get(x.id) || 0) < now);
        if (f) { f.x = p.x; f.y = p.y; f.v = 3; this.eaten.set(f.id, now + 12000); }
      }
      if (s === this.me) {
        this.dead = true; Snd.die();
        this.best = Math.max(this.best, Math.floor(s.score));
        this.submit();
        this.send({ t: "die" });
        this.overlay("ТЫ РАССЫПАЛСЯ", "Длина " + Math.floor(s.score) + " · жертв " + s.kills + ". Искры остались на арене — собери их заново.", [
          h("button", { class: "sl-btn-amber", type: "button", text: "Возродиться", onclick: () => this.respawn() }),
          h("button", { class: "sl-btn-ghost", type: "button", text: "Выйти в игры", onclick: () => App.go("#/games") })
        ]);
      } else if (s.bot) s.respawnAt = now + 3000;
      if (killer === this.me) { this.me.kills++; Snd.kill(); this.me.len = Math.min(4000, this.me.len + 12); }
    }
    respawn() {
      const a = Math.random() * 6.283, r = Math.random() * 700;
      this.me = new Snake(Math.cos(a) * r, Math.sin(a) * r, ME.color || COLORS[0], fullName(ME), false);
      this.dead = false;
      this.d.ov.hidden = true;
      Snd.born();
      this.burst(this.me.x, this.me.y, this.me.color, 20);
    }
    submit() {
      const v = Math.floor(this.best);
      if (v <= this.submitted) return;
      this.submitted = v;
      SB.from("game_scores").upsert({ user_id: ME.id, game: "slither", score: v, meta: { kills: this.me.kills }, updated_at: new Date().toISOString() }).then(() => {}).catch(() => {});
    }
    overlay(title, text, buttons) { this.d.ov.innerHTML = ""; this.d.ov.append(h("div", {}, [h("h3", { text: title }), h("p", { text }), h("div", { class: "r" }, buttons)])); this.d.ov.hidden = false; }
    togglePause() {
      if (this.dead) return;
      this.paused = !this.paused;
      this.d.pause.textContent = this.paused ? "продолжить" : "пауза";
      if (this.paused) {
        this.keys.clear(); this.me.boost = false;
        this.overlay("ПАУЗА", "Арена подождёт. Рекорд уже записан.", [h("button", { class: "sl-btn-amber", type: "button", text: "Продолжить", onclick: () => this.togglePause() }), h("button", { class: "sl-btn-ghost", type: "button", text: "Выйти в игры", onclick: () => App.go("#/games") })]);
      } else this.d.ov.hidden = true;
    }
    loop(now) {
      if (!this.running) return;
      const dt = clamp(num(now, this.last) - this.last, 0, 45) / 1000;
      this.last = num(now, this.last);
      try { if (!this.paused && !document.hidden) this.update(dt); } catch (e) { this.err("update", e); }
      try { this.render(); } catch (e) { this.err("render", e); }
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
    err(w, e) { const n = Date.now(); if (n - this.errAt < 12000) return; this.errAt = n; console.error("[slither]", w, e); }
    update(dt) {
      const me = this.me;
      if (!this.dead && me.alive) {
        let dx = 0, dy = 0;
        const k = this.keys;
        if (k.has("w") || k.has("arrowup") || k.has("ц")) dy -= 1;
        if (k.has("s") || k.has("arrowdown") || k.has("ы")) dy += 1;
        if (k.has("a") || k.has("arrowleft") || k.has("ф")) dx -= 1;
        if (k.has("d") || k.has("arrowright") || k.has("в")) dx += 1;
        if (this.joy.on) { dx = this.joy.dx; dy = this.joy.dy; }
        if (dx || dy) me.ta = Math.atan2(dy, dx);
        else if (this.pointer.on) me.ta = Math.atan2(this.pointer.y - this.h / 2, this.pointer.x - this.w / 2);
        if (me.boost && me.len > 22 && Math.random() < dt * 14) Snd.boost();
        me.move(dt, 190);
        this.eatAt(me);
        const killer = this.hit(me);
        if (killer) this.die(me, killer);
        this.best = Math.max(this.best, Math.floor(me.score));
      }
      for (const s of this.remotes.values()) {
        if (!s.alive) continue;
        s.x += (s.tx - s.x) * clamp(dt * 12, 0, 1);
        s.y += (s.ty - s.y) * clamp(dt * 12, 0, 1);
        s.a += angDiff(s.a, s.ta) * clamp(dt * 10, 0, 1);
        s.acc += 190 * dt;
        let g2 = 0;
        while (s.acc >= SEG && g2++ < 40) { s.acc -= SEG; s.path.unshift({ x: s.x, y: s.y }); }
        const need = s.len * SPACING + 6;
        if (s.path.length > need) s.path.length = need;
      }
      if (this.isHost()) {
        for (let i = 0; i < this.bots.length; i++) {
          const b = this.bots[i];
          if (!b.alive) { if (Date.now() > b.respawnAt) this.bots[i] = this.newBot(i); continue; }
          b.wander -= dt;
          if (b.wander <= 0) {
            b.wander = .6 + Math.random() * 1.2;
            let best = null, bd = 1e9;
            const now = Date.now();
            for (const f of this.food) { if ((this.eaten.get(f.id) || 0) > now) continue; const d2 = (f.x - b.x) ** 2 + (f.y - b.y) ** 2; if (d2 < bd) { bd = d2; best = f; } }
            if (best && bd < 490000) b.ta = Math.atan2(best.y - b.y, best.x - b.x);
            else b.ta = Math.atan2(-b.y, -b.x) + (Math.random() - .5);
            b.boost = Math.random() < .12 && b.len > 40;
          }
          if (Math.hypot(b.x, b.y) > R - 260) b.ta = Math.atan2(-b.y, -b.x);
          b.move(dt, 150);
          this.eatAt(b);
          const killer = this.hit(b);
          if (killer) this.die(b, killer);
        }
        this.aBot += dt;
        if (this.aBot > .14) { this.aBot = 0; this.send({ t: "bots", b: this.bots.map(b => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), a: +b.a.toFixed(2), l: Math.floor(b.len), c: b.color, n: b.name, al: b.alive ? 1 : 0 })) }); }
      } else {
        for (const b of this.bots) {
          if (!b.alive) continue;
          b.x += (b.tx - b.x) * clamp(dt * 10, 0, 1);
          b.y += (b.ty - b.y) * clamp(dt * 10, 0, 1);
          b.a += angDiff(b.a, b.ta) * clamp(dt * 8, 0, 1);
          b.acc += 150 * dt;
          let g3 = 0;
          while (b.acc >= SEG && g3++ < 40) { b.acc -= SEG; b.path.unshift({ x: b.x, y: b.y }); }
          const need = b.len * SPACING + 6;
          if (b.path.length > need) b.path.length = need;
        }
      }
      this.aNet += dt;
      if (this.aNet > .08) { this.aNet = 0; this.send({ t: "mv", x: Math.round(me.x), y: Math.round(me.y), a: +me.a.toFixed(2), l: Math.floor(me.len), b: me.boost ? 1 : 0, d: this.dead ? 1 : 0 }); }
      for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.age += dt; if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }
      const cf = clamp(dt * 6, 0, 1);
      this.cam.x += (me.x - this.cam.x) * cf;
      this.cam.y += (me.y - this.cam.y) * cf;
      this.cam.z += (clamp(this.zoom, .55, 1.5) * clamp(1 - me.len / 2600, .55, 1) - this.cam.z) * clamp(dt * 3, 0, 1);
      this.aHud += dt;
      if (this.aHud > .2) { this.aHud = 0; this.hud(); }
      this.aMini += dt;
      if (this.aMini > .16) { this.aMini = 0; this.mini(); }
      if (this.eaten.size > 500) { const now = Date.now(); for (const [id, u] of this.eaten) if (u < now) this.eaten.delete(id); }
    }
    hud() {
      const all = [this.me, ...this.others()].sort((a, b) => b.len - a.len);
      const rank = all.indexOf(this.me) + 1;
      this.d.len.textContent = String(Math.floor(this.me.len));
      this.d.kills.textContent = String(this.me.kills);
      this.d.rank.textContent = String(rank > 0 ? rank : 1);
      this.d.board.innerHTML = "";
      all.slice(0, 9).forEach(s => this.d.board.append(h("li", { class: s === this.me ? "me" : "" }, [h("i", { style: { "--c": s.color } }), h("span", { class: "n", text: (s.bot ? "[бот] " : "") + s.name }), h("span", { class: "v", text: String(Math.floor(s.len)) })])));
      this.d.hint.textContent = this.dead ? "Ты рассыпался — кликни по арене" : this.me.boost ? "Ускорение тратит длину" : "Веди мышью · Shift — ускорение";
    }
    render() {
      const g = this.cx, z = clamp(this.cam.z, .4, 1.6), cx = this.cam.x, cy = this.cam.y;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const bg = g.createRadialGradient(this.w / 2, this.h / 2, 40, this.w / 2, this.h / 2, Math.max(this.w, this.h));
      bg.addColorStop(0, "#062028"); bg.addColorStop(1, "#02090f");
      g.fillStyle = bg; g.fillRect(0, 0, this.w, this.h);
      g.save();
      g.translate(this.w / 2, this.h / 2); g.scale(z, z); g.translate(-cx, -cy);
      const vw = this.w / z, vh = this.h / z;
      const x1 = cx - vw / 2, y1 = cy - vh / 2, x2 = cx + vw / 2, y2 = cy + vh / 2;
      g.strokeStyle = "rgba(93,255,157,.06)"; g.lineWidth = 1;
      const step = 120;
      for (let x = Math.floor(x1 / step) * step; x < x2; x += step) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2); g.stroke(); }
      for (let y = Math.floor(y1 / step) * step; y < y2; y += step) { g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); }
      g.strokeStyle = "rgba(255,84,112,.5)"; g.lineWidth = 6;
      g.beginPath(); g.arc(0, 0, R, 0, 6.284); g.stroke();
      const now = Date.now();
      g.globalCompositeOperation = "lighter";
      for (const f of this.food) {
        if ((this.eaten.get(f.id) || 0) > now) continue;
        if (f.x < x1 - 20 || f.x > x2 + 20 || f.y < y1 - 20 || f.y > y2 + 20) continue;
        const pulse = .6 + .4 * Math.sin(now / 380 + f.id);
        g.globalAlpha = .28 * pulse;
        g.fillStyle = f.c;
        g.beginPath(); g.arc(f.x, f.y, 11 + f.v * 2, 0, 6.284); g.fill();
        g.globalAlpha = 1;
        g.beginPath(); g.arc(f.x, f.y, 2.6 + f.v * .7, 0, 6.284); g.fill();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      const drawSnake = s => {
        if (!s || !s.alive || !s.path || !s.path.length) return;
        const segs = s.segs();
        if (!segs.length) return;
        const r = s.radius();
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = .14;
        g.fillStyle = s.color;
        for (let i = segs.length - 1; i >= 0; i -= 3) { const p = segs[i]; if (p.x < x1 - 60 || p.x > x2 + 60 || p.y < y1 - 60 || p.y > y2 + 60) continue; g.beginPath(); g.arc(p.x, p.y, r * 2, 0, 6.284); g.fill(); }
        g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
        for (let i = segs.length - 1; i >= 0; i--) {
          const p = segs[i];
          if (p.x < x1 - 60 || p.x > x2 + 60 || p.y < y1 - 60 || p.y > y2 + 60) continue;
          const t2 = 1 - i / Math.max(1, segs.length);
          g.fillStyle = i % 6 < 3 ? s.color : "rgba(255,255,255,.16)";
          g.beginPath(); g.arc(p.x, p.y, r * (.62 + t2 * .38), 0, 6.284); g.fill();
        }
        g.fillStyle = s.color;
        g.beginPath(); g.arc(s.x, s.y, r * 1.12, 0, 6.284); g.fill();
        g.strokeStyle = "rgba(2,9,15,.6)"; g.lineWidth = 1.4; g.stroke();
        const ex = Math.cos(s.a), ey = Math.sin(s.a), px = -ey, py = ex;
        for (const sgn of [-1, 1]) {
          const exx = s.x + ex * r * .5 + px * sgn * r * .5, eyy = s.y + ey * r * .5 + py * sgn * r * .5;
          g.fillStyle = "#fff"; g.beginPath(); g.arc(exx, eyy, r * .34, 0, 6.284); g.fill();
          g.fillStyle = "#04121a"; g.beginPath(); g.arc(exx + ex * r * .14, eyy + ey * r * .14, r * .17, 0, 6.284); g.fill();
        }
      };
      for (const b of this.bots) drawSnake(b);
      for (const s of this.remotes.values()) drawSnake(s);
      if (!this.dead) drawSnake(this.me);
      g.globalCompositeOperation = "lighter";
      for (const p of this.parts) { const f = 1 - p.age / p.life; g.globalAlpha = clamp(f, 0, 1); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * f, 0, 6.284); g.fill(); }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      g.textAlign = "center";
      const plate = (s, self) => {
        if (!s || !s.alive) return;
        if (s.x < x1 - 60 || s.x > x2 + 60 || s.y < y1 - 60 || s.y > y2 + 60) return;
        const label = (s.bot ? "[бот] " : "") + s.name;
        g.font = "700 " + (self ? 13 : 12) + "px Tahoma, sans-serif";
        const w = g.measureText(label).width + 14, r = s.radius();
        const bx = s.x - w / 2, by = s.y - r - 26;
        g.fillStyle = "rgba(2,9,15,.8)";
        g.fillRect(bx, by, w, 19);
        g.strokeStyle = self ? "#ffd166" : s.color; g.lineWidth = 1.2; g.strokeRect(bx, by, w, 19);
        g.fillStyle = self ? "#ffd166" : "#dff7ee";
        g.fillText(label, s.x, by + 14);
      };
      for (const b of this.bots) plate(b, false);
      for (const s of this.remotes.values()) plate(s, false);
      plate(this.me, true);
      g.restore();
      const vg = g.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * .35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * .72);
      vg.addColorStop(0, "rgba(2,9,15,0)"); vg.addColorStop(1, "rgba(2,9,15,.6)");
      g.fillStyle = vg; g.fillRect(0, 0, this.w, this.h);
    }
    mini() {
      const g = this.mx, w = this.mw, hh = this.mh;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = "#02090f"; g.fillRect(0, 0, w, hh);
      const s = Math.min(w, hh) / (R * 2.15), cx = w / 2, cy = hh / 2;
      g.strokeStyle = "rgba(255,84,112,.4)"; g.lineWidth = 1.2;
      g.beginPath(); g.arc(cx, cy, R * s, 0, 6.284); g.stroke();
      const dot = (x, y, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(cx + x * s, cy + y * s, r, 0, 6.284); g.fill(); };
      for (const b of this.bots) if (b.alive) dot(b.x, b.y, b.color, 1.8);
      for (const r of this.remotes.values()) if (r.alive) dot(r.x, r.y, r.color, 2);
      if (!this.dead) { dot(this.me.x, this.me.y, "#ffd166", 3); g.strokeStyle = "#fff"; g.lineWidth = 1; g.beginPath(); g.arc(cx + this.me.x * s, cy + this.me.y * s, 4.6, 0, 6.284); g.stroke(); }
    }
    destroy() {
      this.running = false;
      this.submit();
      try { cancelAnimationFrame(this.raf); } catch (e) {}
      window.removeEventListener("keydown", this.kd);
      window.removeEventListener("keyup", this.ku);
      window.removeEventListener("blur", this.bl);
      window.removeEventListener("resize", this.rs);
      document.removeEventListener("visibilitychange", this.hd);
      try { this.ro.disconnect(); } catch (e) {}
      if (this.ch) { try { this.ch.untrack(); SB.removeChannel(this.ch); } catch (e) {} this.ch = null; }
      this.remotes.clear(); this.parts.length = 0;
      this.host.innerHTML = "";
    }
  }
  function start(host, room) { Snd.init(); teardown(); inst = new Game(host, room); }
  function teardown() { if (inst) { try { inst.destroy(); } catch (e) {} inst = null; } }
  return { start, teardown };
})();
