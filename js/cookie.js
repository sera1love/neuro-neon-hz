const Cookie = (() => {
  const BOTS = ["Плюш", "Кекс", "Батон", "Сливка", "Пончик", "Валера"];
  const NOM = ["Ням.", "Хрусть.", "Это победа, если что.", "Сливки отличные.", "Ещё бы печеньку.", "Я страдал ради этого."];
  const Snd = {
    ctx: null, gain: null, muted: Store.get("lug-mute", "0") === "1",
    init() { if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; } try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); this.gain = this.ctx.createGain(); this.gain.gain.value = this.muted ? 0 : .5; this.gain.connect(this.ctx.destination); } catch (e) { this.ctx = null; } },
    mute(m) { this.muted = m; Store.set("lug-mute", m ? "1" : "0"); try { if (this.gain) this.gain.gain.setTargetAtTime(m ? 0 : .5, this.ctx.currentTime, .04); } catch (e) {} },
    t(f, d, v, type, slide) { if (!this.ctx || this.muted) return; try { const c = this.ctx, t0 = c.currentTime, o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + d); const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .008); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(g); g.connect(this.gain); o.start(t0); o.stop(t0 + d + .02); } catch (e) {} },
    whisk() { this.t(220 + Math.random() * 90, .07, .035, "triangle", 330); },
    good() { [659, 880, 1175].forEach((f, i) => setTimeout(() => this.t(f, .35, .1), i * 70)); },
    splash() { this.t(700, .3, .1, "sine", 140); this.t(180, .35, .07, "triangle", 90); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.t(f, .5, .1), i * 90)); },
    bite() { this.t(150 + Math.random() * 60, .12, .09, "square", 70); },
    nope() { this.t(180, .12, .06, "square", 120); }
  };
  let inst = null;

  class Game {
    constructor(host, room) {
      this.host = host;
      this.room = String(room || "cookie").slice(0, 40);
      this.tab = ME.id.slice(0, 8) + "-" + Math.random().toString(36).slice(2, 7);
      this.roster = []; this.bots = []; this.hostTab = this.tab;
      this.turn = 0; this.round = 1; this.stops = 0;
      this.phase = "idle"; this.winner = null; this.result = null;
      this.pos = .5; this.dir = 1; this.zoneC = .5; this.zoneW = .26; this.speed = .62;
      this.cream = 0; this.peaks = 0; this.whiskA = 0; this.bites = 0; this.dollop = 0;
      this.parts = []; this.stats = new Map(); this.rows = new Map();
      this.running = true; this.errAt = 0; this.botStop = false;
      this.aHud = 0; this.aWhisk = 0; this.deadline = 0; this.submitted = 0;
      this.build(); this.bind(); this.resize(); this.net(); this.paint();
      this.timer = setInterval(() => this.tick(), 350);
      this.last = performance.now();
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
    build() {
      const d = this.d = {};
      d.count = h("b", { text: "1" }); d.round = h("b", { text: "1" });
      d.sound = h("button", { class: "ck-btn" + (Snd.muted ? "" : " on"), type: "button", text: Snd.muted ? "🔇 звук" : "🔊 звук" });
      d.bots = h("button", { class: "ck-btn", type: "button", text: "+ компания" });
      d.exit = h("button", { class: "ck-btn", type: "button", text: "выйти" });
      d.cv = h("canvas", { class: "ck-cv" });
      d.hint = h("div", { class: "ck-hint", text: "Взбивай сливки и останови метку в зелёной зоне" });
      d.stage = h("div", { class: "ck-stage" }, [d.cv, d.hint]);
      d.zone = h("i", { class: "ck-zone" });
      d.mark = h("i", { class: "ck-mark" });
      d.bar = h("div", { class: "ck-bar" }, [d.zone, d.mark]);
      d.primary = h("button", { class: "ck-btn pri big", type: "button", text: "🥄 Взбивать сливки", onclick: () => this.press() });
      d.eatBtn = h("button", { class: "ck-btn pri big", type: "button", text: "😋 Съесть печеньку", onclick: () => this.press() });
      d.eatBtn.hidden = true;
      d.actions = h("div", { class: "ck-actions" }, [d.primary, d.eatBtn]);
      d.cardTitle = h("h4", { text: "ОЧЕРЕДЬ" });
      d.cardText = h("p", { text: "" });
      d.card = h("div", { class: "ck-card" }, [d.cardTitle, d.cardText]);
      d.people = h("ul", { class: "ck-people" });
      d.log = h("div", { class: "ck-log" });
      d.say = h("input", { placeholder: "сказать за столом…", maxlength: "160" });
      d.sayForm = h("form", { class: "ck-say" }, [d.say]);
      d.root = h("div", { class: "ck" }, [
        h("div", { class: "ck-top" }, [h("span", { class: "ck-title", text: "ПЕЧЕНЬКА" }), h("span", { class: "ck-chip" }, ["за столом ", d.count]), h("span", { class: "ck-chip" }, ["раунд ", d.round]), h("span", { class: "r" }, [d.sound, d.bots, d.exit])]),
        h("div", { class: "ck-wrap" }, [
          h("div", { class: "ck-main" }, [d.stage, h("div", { class: "ck-panel" }, [d.bar, d.actions, d.card])]),
          h("div", { class: "ck-side" }, [
            h("div", { class: "ck-sec" }, [h("h4", {}, ["СЪЕДЕНО ПЕЧЕНЕК"]), d.people]),
            h("div", { class: "ck-sec" }, [h("h4", {}, ["ЗА СТОЛОМ"]), d.log, d.sayForm])
          ])
        ]),
        h("div", { class: "ck-keys", html: "Правило перевёрнутое: <b>кто промахнулся — тот выиграл</b>. Сливки падают на печеньку, и победитель обязан её съесть. Печеньки — это очки. <b>Пробел</b> или клик по сцене — взбивать и останавливать." })
      ]);
      this.host.innerHTML = "";
      this.host.append(d.root);
      this.cx = d.cv.getContext("2d");
      this.sys("Кухня открыта. Комната: " + this.room);
    }
    bind() {
      const d = this.d;
      d.bots.addEventListener("click", () => this.addBots());
      d.exit.addEventListener("click", () => App.go("#/games"));
      d.sound.addEventListener("click", () => { Snd.init(); Snd.mute(!Snd.muted); d.sound.textContent = Snd.muted ? "🔇 звук" : "🔊 звук"; d.sound.classList.toggle("on", !Snd.muted); });
      d.sayForm.addEventListener("submit", e => { e.preventDefault(); const t = d.say.value.trim().slice(0, 160); if (!t) return; d.say.value = ""; this.send({ t: "say", text: t }); });
      d.cv.addEventListener("pointerdown", e => { e.preventDefault(); Snd.init(); this.press(); });
      this.kd = e => {
        const tag = (e.target && e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (e.key === " ") { e.preventDefault(); Snd.init(); this.press(); }
      };
      this.rs = () => this.resize();
      window.addEventListener("keydown", this.kd);
      window.addEventListener("resize", this.rs);
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(d.stage);
    }
    resize() {
      const r = this.d.stage.getBoundingClientRect();
      this.w = Math.max(280, Math.round(r.width || 620));
      this.h = Math.max(240, Math.round(r.height || 400));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.d.cv.width = Math.round(this.w * this.dpr);
      this.d.cv.height = Math.round(this.h * this.dpr);
    }
    net() {
      try {
        this.ch = SB.channel("lug-cookie:" + this.room, { config: { broadcast: { self: true }, presence: { key: this.tab } } });
        this.ch.on("broadcast", { event: "m" }, ({ payload }) => { if (payload && payload.from) this.onMsg(String(payload.from), payload); });
        this.ch.on("presence", { event: "sync" }, () => this.syncRoster());
        this.ch.subscribe(async s => { if (s !== "SUBSCRIBED" || !this.running) return; try { await this.ch.track({ id: this.tab, uid: ME.id, name: fullName(ME), color: ME.color || "#ffb703", avatar: ME.avatar || "", at: Date.now() }); } catch (e) {} this.syncRoster(); });
      } catch (e) { this.ch = null; this.syncRoster(); }
    }
    send(m) { if (!this.ch) { this.onMsg(this.tab, { ...m, from: this.tab }); return; } try { this.ch.send({ type: "broadcast", event: "m", payload: { ...m, from: this.tab } }); } catch (e) {} }
    isHost() { return this.hostTab === this.tab; }
    syncRoster() {
      let st = {};
      if (this.ch) { try { st = this.ch.presenceState() || {}; } catch (e) { return; } }
      const arr = [];
      for (const k in st) { const m = Array.isArray(st[k]) ? st[k][0] : null; if (m && m.id) arr.push({ id: String(m.id), uid: String(m.uid || ""), name: String(m.name || "Гость").slice(0, 30), avatar: String(m.avatar || ""), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#ffb703", at: num(m.at, 0), bot: false }); }
      if (!arr.some(p => p.id === this.tab)) arr.push({ id: this.tab, uid: ME.id, name: fullName(ME), avatar: ME.avatar || "", color: ME.color || "#ffb703", at: Date.now(), bot: false });
      arr.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
      this.roster = arr; this.hostTab = arr[0].id;
      this.paint();
    }
    seats() { return [...this.roster, ...this.bots]; }
    seat(id) { return this.seats().find(s => s.id === id) || null; }
    turnSeat() { const s = this.seats(); return s.length ? s[this.turn % s.length] : null; }
    addBots() {
      if (!this.isHost()) { this.sys("Гостей зовёт хозяин кухни"); Snd.nope(); return; }
      const add = [];
      for (let i = 0; i < 3; i++) add.push({ id: "bot-" + Math.random().toString(36).slice(2, 7), name: BOTS[(this.bots.length + i) % BOTS.length], avatar: "", color: PALETTE[(this.bots.length + i + 1) % PALETTE.length], bot: true, skill: .5 + Math.random() * .4, at: Date.now() });
      this.send({ t: "bots", list: add });
    }
    press() {
      const t = this.turnSeat();
      if (this.phase === "eat") { if (this.winner === this.tab) this.send({ t: "eat" }); else Snd.nope(); return; }
      if (!t || t.id !== this.tab) { Snd.nope(); return; }
      if (this.phase === "idle") this.send({ t: "start", c: .18 + Math.random() * .64 });
      else if (this.phase === "whip") {
        const hit = Math.abs(this.pos - this.zoneC) <= this.zoneW / 2;
        const perfect = Math.abs(this.pos - this.zoneC) <= this.zoneW / 6;
        this.send({ t: "stop", pos: this.pos, hit: hit ? 1 : 0, perfect: perfect ? 1 : 0 });
      }
    }
    onMsg(from, m) {
      if (!this.running || !m) return;
      switch (m.t) {
        case "bots": (m.list || []).forEach(b => { if (this.bots.length < 6) this.bots.push(b); }); this.sys("За стол подсел народ"); this.paint(); break;
        case "start":
          this.phase = "whip"; this.pos = 0; this.dir = 1;
          this.zoneC = clamp(num(m.c, .5), .12, .88);
          this.zoneW = Math.max(.075, .27 - (this.round - 1) * .021);
          this.speed = .6 + (this.round - 1) * .085;
          this.result = null; this.cream = 0; this.peaks = 0; this.bites = 0; this.dollop = 0;
          this.paint();
          break;
        case "stop": {
          this.pos = clamp(num(m.pos, .5), 0, 1);
          this.d.mark.style.left = (this.pos * 100) + "%";
          const hit = !!m.hit, perfect = !!m.perfect;
          this.phase = "result"; this.stops++;
          const t = this.turnSeat();
          this.result = { hit, perfect, who: t ? t.name : "Кто-то" };
          if (hit) {
            this.peaks = perfect ? 3 : 2; this.cream = 1;
            Snd.good();
            this.feed(perfect ? "ИДЕАЛЬНЫЕ ПИКИ" : "Пики взбиты", (t ? t.name : "Кто-то") + " останавливает метку точно в зоне и передаёт миску дальше.", perfect ? "#5dff9d" : "#c6ff6b");
            this.deadline = Date.now() + 1500;
          } else {
            this.winner = t ? t.id : null; this.dollop = 1;
            this.splash(); Snd.splash();
            setTimeout(() => { if (this.running) Snd.win(); }, 260);
            this.feed("🍪 ПОБЕДИТЕЛЬ", (t ? t.name : "Кто-то") + " промахнулся — сливки шлёпнулись на печеньку. По правилам кухни это победа: надо съесть.", "#ffb703");
            this.phase = "eat"; this.deadline = Date.now() + 6500;
          }
          this.paint();
          break;
        }
        case "eat": {
          if (this.phase !== "eat") break;
          const w = this.seat(this.winner);
          const st = this.stats.get(this.winner) || { c: 0 };
          st.c++; this.stats.set(this.winner, st);
          this.bites = 3;
          for (let i = 0; i < 26; i++) this.parts.push({ x: this.w * .74, y: this.h * .7, vx: Math.random() * 220 - 110, vy: -60 - Math.random() * 160, life: .6 + Math.random() * .5, age: 0, r: 1.5 + Math.random() * 3, c: Math.random() < .5 ? "#e0a95c" : "#fff6e2", g: 340 });
          Snd.bite();
          setTimeout(() => { if (this.running) Snd.bite(); }, 180);
          this.line(w ? w.name : "Кто-то", w ? w.color : "#ffb703", NOM[Math.floor(Math.random() * NOM.length)]);
          this.feed("Съедено 🍪", (w ? w.name : "Кто-то") + " съел печеньку со сливками. Всего: " + st.c, "#ff8ae8");
          if (this.winner === this.tab) this.submit(st.c);
          this.phase = "done"; this.deadline = Date.now() + 1500;
          this.paint();
          break;
        }
        case "next":
          this.turn = int(m.turn, this.turn + 1) % Math.max(1, this.seats().length);
          this.round = clamp(int(m.round, this.round), 1, 40);
          this.phase = "idle"; this.winner = null; this.result = null;
          this.dollop = 0; this.bites = 0; this.cream = 0; this.peaks = 0;
          this.deadline = 0; this.botStop = false;
          this.paint();
          break;
        case "say": { const s = this.seat(from) || { name: "Гость", color: "#ffb703" }; this.line(s.name, s.color, String(m.text || "").slice(0, 160)); break; }
      }
    }
    splash() {
      for (let i = 0; i < 30; i++) this.parts.push({ x: this.w * .36, y: this.h * .5, vx: Math.random() * 300 - 40, vy: -80 - Math.random() * 200, life: .6 + Math.random() * .6, age: 0, r: 2 + Math.random() * 4, c: "#fff6e2", g: 420 });
    }
    tick() {
      if (!this.running || !this.isHost()) return;
      const t = this.turnSeat(), now = Date.now();
      if (this.phase === "idle" && t && t.bot) { this.send({ t: "start", c: .18 + Math.random() * .64 }); this.deadline = now + 900 + Math.random() * 1200; this.botStop = true; return; }
      if (this.phase === "whip" && this.botStop && now > this.deadline) {
        this.botStop = false;
        const skill = t && t.bot ? (t.skill || .6) : .6;
        const aim = Math.random() < skill;
        const raw = aim ? this.zoneC + (Math.random() - .5) * this.zoneW * .8 : this.zoneC + (Math.random() < .5 ? -1 : 1) * (this.zoneW / 2 + .06 + Math.random() * .3);
        const p = clamp(raw, 0, 1);
        const hit = Math.abs(p - this.zoneC) <= this.zoneW / 2;
        this.send({ t: "stop", pos: p, hit: hit ? 1 : 0, perfect: hit && Math.abs(p - this.zoneC) <= this.zoneW / 6 ? 1 : 0 });
        return;
      }
      if (this.phase === "result" && this.deadline && now > this.deadline) { this.advance(); return; }
      if (this.phase === "eat" && this.deadline) {
        const w = this.seat(this.winner);
        if (w && w.bot && now > this.deadline - 4600) { this.send({ t: "eat" }); return; }
        if (now > this.deadline) this.send({ t: "eat" });
        return;
      }
      if (this.phase === "done" && this.deadline && now > this.deadline) this.advance();
    }
    advance() {
      const seats = this.seats();
      const nr = Math.floor(this.stops / Math.max(2, seats.length)) + 1;
      this.send({ t: "next", turn: (this.turn + 1) % Math.max(1, seats.length), round: nr });
      this.deadline = 0;
    }
    submit(v) {
      if (v <= this.submitted) return;
      this.submitted = v;
      SB.from("game_scores").upsert({ user_id: ME.id, game: "cookie", score: v, meta: { round: this.round }, updated_at: new Date().toISOString() }).then(() => {}).catch(() => {});
    }
    line(name, color, text) { this.d.log.append(h("p", {}, [h("b", { style: { color }, text: name }), document.createTextNode(text)])); this.trim(); }
    feed(title, text, color) { this.d.log.append(h("p", { class: "act" }, [h("b", { style: { color }, text: title }), h("span", { text: " " + text })])); this.trim(); }
    sys(text) { this.d.log.append(h("p", { class: "sys", text })); this.trim(); }
    trim() { while (this.d.log.children.length > 50) this.d.log.firstChild.remove(); this.d.log.scrollTop = this.d.log.scrollHeight; }
    paint() {
      const d = this.d, seats = this.seats(), t = this.turnSeat();
      const set = (n, v) => { if (n.textContent !== v) n.textContent = v; };
      set(d.count, String(seats.length));
      set(d.round, String(this.round));
      d.zone.style.left = ((this.zoneC - this.zoneW / 2) * 100) + "%";
      d.zone.style.width = (this.zoneW * 100) + "%";
      d.bar.classList.toggle("live", this.phase === "whip");
      const mine = !!(t && t.id === this.tab);
      const showPrimary = this.phase === "idle" || this.phase === "whip";
      d.primary.hidden = !showPrimary;
      d.primary.disabled = !mine;
      set(d.primary, this.phase === "whip" ? (mine ? "✋ СТОП!" : "Взбивает " + (t ? t.name : "…")) : (mine ? "🥄 Взбивать сливки" : "Взбивает " + (t ? t.name : "…")));
      d.eatBtn.hidden = !(this.phase === "eat" && this.winner === this.tab);
      const w = this.seat(this.winner);
      let title = "ОЧЕРЕДЬ", text = "";
      if (this.phase === "idle") text = "Миска у " + (t ? t.name : "…") + ". Останови метку в зелёной зоне — передашь дальше. Промахнёшься — заберёшь печеньку себе.";
      else if (this.phase === "whip") { title = "ВЗБИВАНИЕ"; text = "Лови момент. Пробел или клик по сцене тоже останавливает."; }
      else if (this.phase === "result") { title = this.result && this.result.perfect ? "ИДЕАЛЬНО" : "ПИКИ ВЗБИТЫ"; text = (this.result ? this.result.who : "Кто-то") + " попадает в зону. Сливки держат форму, миска идёт дальше."; }
      else if (this.phase === "eat") { title = "🍪 ПОБЕДИТЕЛЬ"; text = (w ? w.name : "Кто-то") + " промахнулся — сливки на печеньке. Проигравший выиграл: надо съесть."; }
      else if (this.phase === "done") { title = "СЪЕДЕНО"; text = (w ? w.name : "Кто-то") + " справился с печенькой. Миска идёт по кругу."; }
      set(d.cardTitle, title);
      set(d.cardText, text);
      set(d.hint, this.phase === "whip" ? "Стоп в зелёной зоне · зона " + Math.round(this.zoneW * 100) + "% · скорость ×" + this.speed.toFixed(2) : this.phase === "eat" ? "Печенька со сливками ждёт победителя" : "Взбивай сливки и останови метку в зелёной зоне");
      const ids = new Set(seats.map(s => s.id));
      for (const [id, row] of this.rows) if (!ids.has(id)) { row.li.remove(); this.rows.delete(id); }
      seats.forEach(s => {
        let row = this.rows.get(s.id);
        if (!row) {
          const nm = h("span", { class: "n" }), sc = h("span", { class: "s" });
          const li = h("li", {}, [h("img", { src: s.avatar && s.avatar.startsWith("data:image") ? s.avatar : avatar({ id: s.uid || s.id, name: s.name, color: s.color }, 22), alt: "" }), nm, sc]);
          d.people.append(li);
          row = { li, nm, sc };
          this.rows.set(s.id, row);
        }
        const st = this.stats.get(s.id) || { c: 0 };
        set(row.nm, (s.bot ? "🤖 " : "") + s.name + (t && t.id === s.id ? " ← миска" : ""));
        set(row.sc, "🍪" + st.c);
        row.li.classList.toggle("me", s.id === this.tab);
      });
      d.bots.disabled = !this.isHost() || this.bots.length >= 6;
    }
    loop(now) {
      if (!this.running) return;
      const dt = clamp(num(now, this.last) - this.last, 0, 45) / 1000;
      this.last = num(now, this.last);
      try { this.update(dt); } catch (e) { this.err("update", e); }
      try { this.render(); } catch (e) { this.err("render", e); }
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
    err(w, e) { const n = Date.now(); if (n - this.errAt < 12000) return; this.errAt = n; console.error("[cookie]", w, e); }
    update(dt) {
      if (this.phase === "whip") {
        this.pos += this.dir * this.speed * dt * 1.6;
        if (this.pos > 1) { this.pos = 1; this.dir = -1; }
        if (this.pos < 0) { this.pos = 0; this.dir = 1; }
        this.d.mark.style.left = (this.pos * 100) + "%";
        this.whiskA += dt * 16;
        this.cream = Math.min(1, this.cream + dt * .5);
        this.aWhisk += dt;
        if (this.aWhisk > .13) { this.aWhisk = 0; Snd.whisk(); }
      } else this.whiskA += dt * 1.4;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .99;
      }
      if (this.parts.length > 320) this.parts.splice(0, this.parts.length - 320);
      this.aHud += dt;
      if (this.aHud > .35) { this.aHud = 0; this.paint(); }
    }
    render() {
      const g = this.cx, w = this.w, h = this.h, t = performance.now() / 1000;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#3a2418"); bg.addColorStop(.55, "#5a3a22"); bg.addColorStop(1, "#2c1a10");
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,220,170,.06)"; g.lineWidth = 2;
      for (let y = 24; y < h; y += 26) { g.beginPath(); g.moveTo(0, y + Math.sin(y * .3) * 3); g.lineTo(w, y - Math.sin(y * .2) * 3); g.stroke(); }
      const lamp = g.createRadialGradient(w * .4, h * .1, 10, w * .4, h * .1, h * 1.1);
      lamp.addColorStop(0, "rgba(255,214,140,.3)"); lamp.addColorStop(1, "rgba(255,214,140,0)");
      g.fillStyle = lamp; g.fillRect(0, 0, w, h);
      const bx = w * .36, by = h * .62, bw = Math.min(150, w * .26), bh = bw * .52;
      g.fillStyle = "rgba(0,0,0,.3)";
      g.beginPath(); g.ellipse(bx, by + bh * .72, bw * 1.05, bh * .28, 0, 0, 6.284); g.fill();
      const bowl = g.createLinearGradient(bx - bw, by - bh, bx + bw, by + bh);
      bowl.addColorStop(0, "#e9eef5"); bowl.addColorStop(.45, "#b9c6d6"); bowl.addColorStop(1, "#7d8ea3");
      g.fillStyle = bowl;
      g.beginPath(); g.moveTo(bx - bw, by - bh * .3); g.quadraticCurveTo(bx, by + bh * 1.5, bx + bw, by - bh * .3); g.closePath(); g.fill();
      g.strokeStyle = "#5d6b7e"; g.lineWidth = 2; g.stroke();
      const lvl = by - bh * .3 + 6;
      g.save();
      g.beginPath(); g.moveTo(bx - bw + 4, by - bh * .3); g.quadraticCurveTo(bx, by + bh * 1.42, bx + bw - 4, by - bh * .3); g.closePath(); g.clip();
      const cr = g.createLinearGradient(0, lvl - 20, 0, by + bh);
      cr.addColorStop(0, "#fffaf0"); cr.addColorStop(1, "#f0dfc4");
      g.fillStyle = cr;
      g.beginPath();
      g.moveTo(bx - bw, lvl + 8);
      for (let x = -bw; x <= bw; x += 12) g.lineTo(bx + x, lvl + 8 + Math.sin(x * .07 + t * (this.phase === "whip" ? 9 : 2)) * (this.phase === "whip" ? 6 : 2));
      g.lineTo(bx + bw, by + bh * 1.6); g.lineTo(bx - bw, by + bh * 1.6); g.closePath(); g.fill();
      g.restore();
      g.fillStyle = "#fffaf0";
      for (let i = 0; i < this.peaks; i++) {
        const px = bx + (i - (this.peaks - 1) / 2) * 26;
        g.beginPath(); g.moveTo(px - 13, lvl + 6); g.quadraticCurveTo(px - 4, lvl - 26, px, lvl - 34); g.quadraticCurveTo(px + 4, lvl - 26, px + 13, lvl + 6); g.closePath(); g.fill();
      }
      g.save();
      g.translate(bx, lvl - 42);
      g.rotate(Math.sin(this.whiskA) * (this.phase === "whip" ? .5 : .12));
      g.strokeStyle = "#cfd8e3"; g.lineWidth = 5; g.lineCap = "round";
      g.beginPath(); g.moveTo(0, -66); g.lineTo(0, -14); g.stroke();
      g.strokeStyle = "#9aa7b6"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-9, -80); g.lineTo(9, -80); g.stroke();
      g.strokeStyle = "#e6edf5"; g.lineWidth = 2.4;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(i * 13, 8, i * 5, 30); g.stroke(); }
      g.restore();
      const cxp = w * .74, cyp = h * .7, cr2 = Math.min(58, w * .1);
      g.fillStyle = "rgba(0,0,0,.3)";
      g.beginPath(); g.ellipse(cxp, cyp + cr2 * .5, cr2 * 1.7, cr2 * .35, 0, 0, 6.284); g.fill();
      g.fillStyle = "#eef3f9";
      g.beginPath(); g.ellipse(cxp, cyp + cr2 * .3, cr2 * 1.6, cr2 * .45, 0, 0, 6.284); g.fill();
      g.strokeStyle = "#c3cede"; g.lineWidth = 2; g.stroke();
      g.save();
      g.beginPath(); g.arc(cxp, cyp, cr2, 0, 6.284);
      if (this.bites > 0) g.arc(cxp + cr2 * .8, cyp - cr2 * .5, cr2 * .45, 0, 6.284, true);
      if (this.bites > 1) g.arc(cxp - cr2 * .7, cyp - cr2 * .6, cr2 * .42, 0, 6.284, true);
      if (this.bites > 2) g.arc(cxp + cr2 * .2, cyp + cr2 * .8, cr2 * .4, 0, 6.284, true);
      g.closePath();
      const ck = g.createRadialGradient(cxp - cr2 * .3, cyp - cr2 * .3, 4, cxp, cyp, cr2);
      ck.addColorStop(0, "#f0c078"); ck.addColorStop(1, "#c07f34");
      g.fillStyle = ck; g.fill("evenodd");
      g.strokeStyle = "#8a5620"; g.lineWidth = 2; g.stroke();
      g.restore();
      g.fillStyle = "#5a3413";
      [[-.35, -.2], [.3, -.35], [.1, .3], [-.4, .35], [.45, .2]].forEach(([dx, dy]) => { g.beginPath(); g.arc(cxp + dx * cr2, cyp + dy * cr2, cr2 * .1, 0, 6.284); g.fill(); });
      if (this.dollop > 0 && this.bites < 3) {
        g.fillStyle = "#fffaf0";
        g.beginPath();
        g.moveTo(cxp - cr2 * .8, cyp - cr2 * .1);
        g.quadraticCurveTo(cxp - cr2 * .3, cyp - cr2 * 1.1, cxp, cyp - cr2 * 1.25);
        g.quadraticCurveTo(cxp + cr2 * .35, cyp - cr2 * 1.05, cxp + cr2 * .8, cyp - cr2 * .1);
        g.quadraticCurveTo(cxp, cyp + cr2 * .25, cxp - cr2 * .8, cyp - cr2 * .1);
        g.closePath(); g.fill();
        g.fillStyle = "#ff5470";
        g.beginPath(); g.arc(cxp, cyp - cr2 * 1.3, cr2 * .16, 0, 6.284); g.fill();
      }
      const seat = this.turnSeat();
      if (seat) {
        g.textAlign = "center";
        g.font = "700 13px Manrope, sans-serif";
        const label = (seat.bot ? "🤖 " : "") + seat.name + (this.phase === "eat" ? " ест" : " взбивает");
        const tw = g.measureText(label).width + 18;
        const lx = bx - tw / 2, ly = by - bh - 96;
        g.fillStyle = "rgba(20,10,4,.72)";
        g.beginPath();
        g.moveTo(lx + 8, ly); g.arcTo(lx + tw, ly, lx + tw, ly + 24, 8); g.arcTo(lx + tw, ly + 24, lx, ly + 24, 8); g.arcTo(lx, ly + 24, lx, ly, 8); g.arcTo(lx, ly, lx + tw, ly, 8); g.closePath(); g.fill();
        g.strokeStyle = seat.color; g.lineWidth = 1.4; g.stroke();
        g.fillStyle = "#fff2dc"; g.fillText(label, bx, ly + 16);
      }
      for (const p of this.parts) { const f = 1 - p.age / p.life; g.globalAlpha = clamp(f, 0, 1); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * (.4 + f * .6), 0, 6.284); g.fill(); }
      g.globalAlpha = 1;
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75);
      vg.addColorStop(0, "rgba(20,10,4,0)"); vg.addColorStop(1, "rgba(20,10,4,.55)");
      g.fillStyle = vg; g.fillRect(0, 0, w, h);
    }
    destroy() {
      this.running = false;
      clearInterval(this.timer);
      try { cancelAnimationFrame(this.raf); } catch (e) {}
      window.removeEventListener("keydown", this.kd);
      window.removeEventListener("resize", this.rs);
      try { this.ro.disconnect(); } catch (e) {}
      if (this.ch) { try { this.ch.untrack(); SB.removeChannel(this.ch); } catch (e) {} this.ch = null; }
      this.parts.length = 0; this.rows.clear();
      this.host.innerHTML = "";
    }
  }
  function start(host, room) { Snd.init(); teardown(); inst = new Game(host, room); }
  function teardown() { if (inst) { try { inst.destroy(); } catch (e) {} inst = null; } }
  return { start, teardown };
})();
