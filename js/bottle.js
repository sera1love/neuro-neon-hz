const Bottle = (() => {
  const ACTS = [
    { i: "💋", t: "Поцеловать в щёчку", l: "звонкий чмок в щёчку. Виртуально, но засчитано по-настоящему." },
    { i: "🤗", t: "Обнять крепко", l: "обнимает так, что хрустят пиксели." },
    { i: "💌", t: "Признаться в симпатии", l: "берёт глубокий вдох и признаётся. Свидетели — весь стол." },
    { i: "✨", t: "Сделать комплимент", l: "говорит комплимент, и он обязан быть настоящим." },
    { i: "🪶", t: "Пощекотать", l: "запускает щекотку через экран. Увёртываться бесполезно." },
    { i: "🎤", t: "Спеть серенаду", l: "поёт серенаду. Одна строчка, но с душой." },
    { i: "💃", t: "Станцевать вместе", l: "вытаскивает на танец прямо посреди комнаты." },
    { i: "🖐", t: "Шуточный подзатыльник", l: "даёт лёгкий дружеский подзатыльник. Не больно, но обидно." },
    { i: "📸", t: "Селфи вдвоём", l: "делает совместное селфи и вешает его на стену." },
    { i: "🤫", t: "Пошептать секрет", l: "шепчет секрет на ухо. Останется между ними." },
    { i: "🍪", t: "Угостить печенькой", l: "вручает печеньку со сливками. Сладкая взятка." },
    { i: "🤝", t: "Пожать руку как дипломаты", l: "жмёт руку с видом посла двух великих держав." },
    { i: "🍀", t: "Назвать талисманом", l: "объявляет своим талисманом удачи на весь вечер." },
    { i: "🎭", t: "Пантомима вдвоём", l: "показывает пантомиму, зал угадывает." },
    { i: "🏷", t: "Придумать общий ник", l: "изобретает парный ник для двоих." },
    { i: "✋", t: "Дать пять через экран", l: "шлёпает пятюню через монитор. Звук был." }
  ];
  const BOTS = ["Кекс", "Мотылёк", "Плюш", "Тень", "Искра", "Валера"];
  const BOT_YES = ["Ладно, принимаю!", "Ну иди сюда.", "Засчитано, мне понравилось.", "Так и быть, но я запомнил.", "Ха, отлично."];
  const BOT_NO = ["Уворачиваюсь!", "Не в этот раз.", "Ловкость 100.", "Мимо кассы.", "Я быстрее бутылки."];
  const Snd = {
    ctx: null, gain: null, muted: Store.get("lug-mute", "0") === "1",
    init() { if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; } try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); this.gain = this.ctx.createGain(); this.gain.gain.value = this.muted ? 0 : .5; this.gain.connect(this.ctx.destination); } catch (e) { this.ctx = null; } },
    mute(m) { this.muted = m; Store.set("lug-mute", m ? "1" : "0"); try { if (this.gain) this.gain.gain.setTargetAtTime(m ? 0 : .5, this.ctx.currentTime, .04); } catch (e) {} },
    t(f, d, v, type, slide) { if (!this.ctx || this.muted) return; try { const c = this.ctx, t0 = c.currentTime, o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + d); const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(g); g.connect(this.gain); o.start(t0); o.stop(t0 + d + .02); } catch (e) {} },
    spin() { this.t(150, 2.4, .05, "triangle", 700); this.t(300, 2.4, .02, "sine", 1400); },
    land() { [784, 1046, 1318].forEach((f, i) => setTimeout(() => this.t(f, .45, .11), i * 80)); },
    pick() { this.t(620, .18, .09, "triangle", 880); },
    yes() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.t(f, .5, .1), i * 70)); },
    no() { this.t(420, .22, .09, "square", 180); },
    nope() { this.t(180, .12, .06, "square", 120); }
  };
  let inst = null;

  class Game {
    constructor(host, room) {
      this.host = host;
      this.room = String(room || "bottle").slice(0, 40);
      this.tab = ME.id.slice(0, 8) + "-" + Math.random().toString(36).slice(2, 7);
      this.roster = []; this.bots = []; this.hostTab = this.tab; this.rows = new Map();
      this.turn = 0; this.target = null; this.actor = null; this.phase = "idle";
      this.offer = [0, 1, 2]; this.act = null; this.angle = 0; this.spinning = false; this.round = 0;
      this.stats = new Map(); this.running = true; this.deadline = 0; this.submitted = 0;
      this.build(); this.bind(); this.net(); this.paint();
      this.timer = setInterval(() => this.tick(), 400);
    }
    build() {
      const d = this.d = {};
      d.count = h("b", { text: "1" }); d.round = h("b", { text: "0" });
      d.sound = h("button", { class: "bt-btn", type: "button", text: Snd.muted ? "🔇" : "🔊" });
      d.bots = h("button", { class: "bt-btn", type: "button", text: "+ компания" });
      d.exit = h("button", { class: "bt-btn", type: "button", text: "выйти" });
      d.table = h("div", { class: "bt-table" });
      d.shadow = h("div", { class: "bt-shadow" });
      d.bottle = h("div", { class: "bt-bottle", html: '<svg viewBox="0 0 60 230"><defs><linearGradient id="btGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#07301f"/><stop offset=".16" stop-color="#1f7d52"/><stop offset=".34" stop-color="#9df7cd"/><stop offset=".5" stop-color="#2fa271"/><stop offset=".74" stop-color="#0f5136"/><stop offset="1" stop-color="#05231a"/></linearGradient><linearGradient id="btCork" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5a22"/><stop offset=".4" stop-color="#e0a95c"/><stop offset="1" stop-color="#7a4c1c"/></linearGradient></defs><path d="M30 2 l7 12 h-14 z" fill="#ffd166"/><rect x="23" y="12" width="14" height="16" rx="4" fill="url(#btCork)" stroke="#4a2c0e" stroke-width="1.5"/><path d="M24 27 h12 v34 c0 8 14 16 14 34 v108 a12 12 0 0 1 -12 12 h-16 a12 12 0 0 1 -12 -12 v-108 c0 -18 14 -26 14 -34 z" fill="url(#btGlass)" stroke="#04211a" stroke-width="2"/><path d="M28 40 c0 12 -12 20 -12 36 v104" stroke="#eafff5" stroke-width="4" stroke-linecap="round" fill="none" opacity=".55"/><path d="M44 78 v96" stroke="#04211a" stroke-width="3" stroke-linecap="round" opacity=".35"/><rect x="12" y="118" width="36" height="46" rx="4" fill="#f7edd8" stroke="#c9b48c" stroke-width="1.5"/><text x="30" y="136" font-family="Verdana,sans-serif" font-size="11" font-weight="bold" fill="#3b6289" text-anchor="middle">ЛУГ</text><text x="30" y="150" font-family="Verdana,sans-serif" font-size="8" fill="#77808a" text-anchor="middle">2007</text><ellipse cx="30" cy="196" rx="14" ry="6" fill="#04211a" opacity=".35"/></svg>' });
      d.hub = h("div", { class: "bt-hub" });
      d.table.append(d.shadow, d.bottle, d.hub);
      d.spinBtn = h("button", { class: "bt-btn pri big", type: "button", text: "🍾 Крутить бутылку", onclick: () => this.spin() });
      d.actBtns = [0, 1, 2].map(i => {
        const ic = h("span", { class: "ic" }), tx = h("span", { class: "tx" }), kb = h("span", { class: "kb", text: String(i + 1) });
        const b = h("button", { class: "bt-act", type: "button", onclick: () => this.choose(i) }, [ic, tx, kb]);
        b.hidden = true;
        return { b, ic, tx };
      });
      d.yes = h("button", { class: "bt-btn pri big", type: "button", text: "✔ Принять", onclick: () => this.respond(true) });
      d.no = h("button", { class: "bt-btn big", type: "button", text: "✖ Отбиться", onclick: () => this.respond(false) });
      d.yes.hidden = d.no.hidden = true;
      d.actions = h("div", { class: "bt-actions" }, [d.spinBtn, ...d.actBtns.map(a => a.b), d.yes, d.no]);
      d.cardTitle = h("h4", { text: "ОЧЕРЕДЬ" });
      d.cardText = h("p", { text: "" });
      d.cardNote = h("p", { class: "small", style: { marginTop: "8px", color: "#c0a8c4" } });
      d.card = h("div", { class: "bt-card" }, [d.cardTitle, d.cardText, d.cardNote]);
      d.stage = h("div", { class: "bt-stage" }, [d.table, d.actions, d.card]);
      d.log = h("div", { class: "bt-log" });
      d.people = h("ul", { class: "bt-people" });
      d.say = h("input", { placeholder: "сказать компании…", maxlength: "160" });
      d.sayForm = h("form", { class: "bt-say" }, [d.say]);
      d.root = h("div", { class: "bt" }, [
        h("div", { class: "bt-top" }, [h("span", { class: "bt-title", text: "БУТЫЛОЧКА" }), h("span", { class: "bt-chip" }, ["за столом ", d.count]), h("span", { class: "bt-chip" }, ["круг ", d.round]), h("span", { class: "r" }, [d.sound, d.bots, d.exit])]),
        h("div", { class: "bt-wrap" }, [d.stage, h("div", { class: "bt-side" }, [
          h("div", { class: "bt-sec" }, [h("h4", {}, ["ОЧАРОВАНИЕ"]), d.people]),
          h("div", { class: "bt-sec" }, [h("h4", {}, ["ЛЕНТА ДЕЙСТВИЙ"]), d.log, d.sayForm])
        ])]),
        h("div", { class: "bt-keys", text: "Как в той самой бутылочке: крутишь — горлышко указывает на человека, выбираешь ему действие, он принимает или уворачивается. Никакой правды на слово — всё происходит здесь и видно в ленте. Одному скучно: жми «+ компания»." })
      ]);
      this.host.innerHTML = "";
      this.host.append(d.root);
      this.sys("Комната: " + this.room + ". Крути бутылку.");
    }
    bind() {
      const d = this.d;
      d.bots.addEventListener("click", () => this.addBots());
      d.exit.addEventListener("click", () => App.go("#/games"));
      d.sound.addEventListener("click", () => { Snd.init(); Snd.mute(!Snd.muted); d.sound.textContent = Snd.muted ? "🔇" : "🔊"; });
      d.sayForm.addEventListener("submit", e => { e.preventDefault(); const t = d.say.value.trim().slice(0, 160); if (!t) return; d.say.value = ""; this.send({ t: "say", text: t }); });
      this.kd = e => {
        const tag = (e.target && e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (e.key === " " && this.phase === "idle") { e.preventDefault(); Snd.init(); this.spin(); }
        if (["1", "2", "3"].includes(e.key) && this.phase === "pick" && this.actor === this.tab) this.choose(parseInt(e.key) - 1);
        if (this.phase === "respond" && this.target === this.tab) {
          if (e.key.toLowerCase() === "y" || e.key === "Enter") this.respond(true);
          if (e.key.toLowerCase() === "n") this.respond(false);
        }
      };
      window.addEventListener("keydown", this.kd);
    }
    net() {
      try {
        this.ch = SB.channel("lug-bottle:" + this.room, { config: { broadcast: { self: true }, presence: { key: this.tab } } });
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
      for (const k in st) { const m = Array.isArray(st[k]) ? st[k][0] : null; if (m && m.id) arr.push({ id: String(m.id), uid: String(m.uid || ""), name: String(m.name || "Светляк").slice(0, 30), avatar: String(m.avatar || ""), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#ffb703", at: num(m.at, 0), bot: false }); }
      if (!arr.some(p => p.id === this.tab)) arr.push({ id: this.tab, uid: ME.id, name: fullName(ME), avatar: ME.avatar || "", color: ME.color || "#ffb703", at: Date.now(), bot: false });
      arr.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
      this.roster = arr; this.hostTab = arr[0].id;
      this.paint();
    }
    seats() { return [...this.roster, ...this.bots]; }
    seat(id) { return this.seats().find(s => s.id === id) || null; }
    turnSeat() { const s = this.seats(); return s.length ? s[this.turn % s.length] : null; }
    addBots() {
      if (!this.isHost()) { this.sys("Компанию подсаживает хозяин комнаты"); Snd.nope(); return; }
      const add = [];
      for (let i = 0; i < 3; i++) add.push({ id: "bot-" + Math.random().toString(36).slice(2, 7), name: BOTS[(this.bots.length + i) % BOTS.length], avatar: "", color: PALETTE[(this.bots.length + i + 2) % PALETTE.length], bot: true, skill: .55 + Math.random() * .35, at: Date.now() });
      this.send({ t: "bots", list: add });
    }
    spin() {
      const t = this.turnSeat();
      if (!t || t.id !== this.tab) { Snd.nope(); this.sys("Сейчас крутит " + (t ? t.name : "кто-то")); return; }
      if (this.phase !== "idle" || this.spinning) { Snd.nope(); return; }
      const seats = this.seats();
      if (seats.length < 2) { Snd.nope(); this.sys("Нужно хотя бы двое — жми «+ компания»"); return; }
      let idx = Math.floor(Math.random() * seats.length);
      if (seats[idx].id === t.id) idx = (idx + 1) % seats.length;
      const deck = [];
      while (deck.length < 3) { const a = Math.floor(Math.random() * ACTS.length); if (!deck.includes(a)) deck.push(a); }
      this.send({ t: "spin", target: seats[idx].id, actor: t.id, deg: 360 / seats.length * idx, deck, round: this.round + 1 });
    }
    choose(i) {
      if (this.phase !== "pick" || this.actor !== this.tab) { Snd.nope(); return; }
      const a = this.offer[clamp(i, 0, this.offer.length - 1)];
      if (a == null) return;
      this.send({ t: "act", a });
    }
    respond(ok) {
      if (this.phase !== "respond" || this.target !== this.tab) { Snd.nope(); return; }
      this.send({ t: "res", ok: ok ? 1 : 0 });
    }
    onMsg(from, m) {
      if (!this.running || !m) return;
      switch (m.t) {
        case "bots": (m.list || []).forEach(b => { if (this.bots.length < 6) this.bots.push(b); }); this.sys("За стол подсел народ"); this.paint(); break;
        case "spin": {
          if (this.spinning) return;
          this.spinning = true; this.phase = "spin";
          this.target = m.target; this.actor = m.actor;
          this.offer = Array.isArray(m.deck) && m.deck.length ? m.deck : [0, 1, 2];
          this.round = int(m.round, this.round + 1);
          const seats = this.seats(), idx = Math.max(0, seats.findIndex(s => s.id === m.target));
          const deg = num(m.deg, 360 / Math.max(1, seats.length) * idx);
          this.angle += 360 * 5 + (((deg - (this.angle % 360)) % 360) + 360) % 360;
          this.d.bottle.style.transform = "rotate(" + this.angle + "deg)";
          this.d.table.classList.add("spinning");
          Snd.init(); Snd.spin();
          this.sys("Бутылка пошла по кругу…");
          this.paint();
          clearTimeout(this.spinT);
          this.spinT = setTimeout(() => {
            if (!this.running) return;
            this.spinning = false; this.phase = "pick";
            this.d.table.classList.remove("spinning");
            this.deadline = Date.now() + 14000;
            Snd.land();
            const who = this.seat(this.target);
            this.sys("Горлышко смотрит на " + (who ? who.name : "кого-то"));
            this.paint();
            const a = this.seat(this.actor);
            if (a && a.bot && this.isHost()) setTimeout(() => { if (this.running && this.phase === "pick") this.send({ t: "act", a: this.offer[Math.floor(Math.random() * this.offer.length)] }); }, 1200);
          }, 4500);
          break;
        }
        case "act": {
          this.act = ACTS[clamp(int(m.a, 0), 0, ACTS.length - 1)];
          this.phase = "respond"; this.deadline = Date.now() + 14000;
          Snd.pick();
          const a = this.seat(this.actor), t = this.seat(this.target);
          this.feed((a ? a.name : "Кто-то") + " → " + (t ? t.name : "кому-то"), this.act.i + " " + this.act.t, a ? a.color : "#ff8ae8");
          this.paint();
          if (t && t.bot && this.isHost()) {
            clearTimeout(this.botT);
            this.botT = setTimeout(() => {
              if (!this.running || this.phase !== "respond") return;
              const ok = Math.random() < (t.skill || .7);
              this.line(t.name, t.color, ok ? BOT_YES[Math.floor(Math.random() * BOT_YES.length)] : BOT_NO[Math.floor(Math.random() * BOT_NO.length)]);
              this.send({ t: "res", ok: ok ? 1 : 0, as: t.id });
            }, 1500 + Math.random() * 1400);
          }
          break;
        }
        case "res": {
          if (this.phase !== "respond") break;
          const ok = !!m.ok;
          const aid = this.actor, tid = m.as || this.target;
          const a = this.seat(aid), t = this.seat(tid);
          const sa = this.stats.get(aid) || { s: 0, done: 0, dodge: 0 };
          const st = this.stats.get(tid) || { s: 0, done: 0, dodge: 0 };
          if (ok) { sa.s += 3; sa.done++; st.s += 2; st.done++; Snd.yes(); }
          else { st.s += 2; st.dodge++; Snd.no(); }
          this.stats.set(aid, sa); this.stats.set(tid, st);
          this.feed(ok ? "Принято ✔" : "Уворот ✖", (a ? a.name : "Кто-то") + " " + (this.act ? this.act.l : "") + " " + (t ? t.name : "Кто-то") + (ok ? " принимает." : " уворачивается."), ok ? "#5dff9d" : "#ffb703");
          const seats = this.seats();
          const ni = seats.findIndex(s => s.id === tid);
          this.turn = ni >= 0 ? ni : (this.turn + 1) % Math.max(1, seats.length);
          this.phase = "idle"; this.act = null; this.target = null; this.actor = null; this.deadline = 0;
          this.paint();
          if (tid === this.tab || aid === this.tab) this.submit();
          break;
        }
        case "say": { const s = this.seat(from) || { name: "Светляк", color: "#ff8ae8" }; this.line(s.name, s.color, String(m.text || "").slice(0, 160)); break; }
      }
    }
    tick() {
      if (!this.running || !this.isHost()) return;
      const t = this.turnSeat();
      if (this.phase === "idle" && t && t.bot && !this.spinning) {
        const seats = this.seats();
        if (seats.length < 2) return;
        let idx = Math.floor(Math.random() * seats.length);
        if (seats[idx].id === t.id) idx = (idx + 1) % seats.length;
        const deck = [];
        while (deck.length < 3) { const a = Math.floor(Math.random() * ACTS.length); if (!deck.includes(a)) deck.push(a); }
        this.send({ t: "spin", target: seats[idx].id, actor: t.id, deg: 360 / seats.length * idx, deck, round: this.round + 1 });
        return;
      }
      if (this.deadline && Date.now() > this.deadline) {
        if (this.phase === "pick") this.send({ t: "act", a: this.offer[0] });
        else if (this.phase === "respond") this.send({ t: "res", ok: 0, as: this.target });
        this.deadline = 0;
      }
    }
    submit() {
      const me = this.stats.get(this.tab);
      const v = me ? me.s : 0;
      if (v <= this.submitted) return;
      this.submitted = v;
      SB.from("game_scores").upsert({ user_id: ME.id, game: "bottle", score: v, meta: { done: me.done, dodge: me.dodge }, updated_at: new Date().toISOString() }).then(() => {}).catch(() => {});
    }
    line(name, color, text) { this.d.log.append(h("p", {}, [h("b", { style: { color }, text: name }), document.createTextNode(text)])); this.trim(); }
    feed(title, text, color) { this.d.log.append(h("p", { class: "act" }, [h("b", { style: { color }, text: title }), h("span", { text: " " + text })])); this.trim(); }
    sys(text) { this.d.log.append(h("p", { class: "sys", text })); this.trim(); }
    trim() { while (this.d.log.children.length > 50) this.d.log.firstChild.remove(); this.d.log.scrollTop = this.d.log.scrollHeight; }
    paint() {
      const d = this.d, seats = this.seats(), turn = this.turnSeat();
      const set = (n, v) => { if (n.textContent !== v) n.textContent = v; };
      set(d.count, String(seats.length));
      set(d.round, String(this.round));
      const nodes = d.table.querySelectorAll(".bt-seat");
      if (nodes.length !== seats.length) {
        nodes.forEach(n => n.remove());
        seats.forEach(s => {
          const node = h("div", { class: "bt-seat", "data-id": s.id }, [
            h("img", { src: s.avatar && s.avatar.startsWith("data:image") ? s.avatar : avatar({ id: s.uid || s.id, name: s.name, color: s.color }, 52), alt: "" }),
            h("div", { class: "nm", text: (s.bot ? "🤖 " : "") + s.name })
          ]);
          d.table.append(node);
        });
      }
      d.table.querySelectorAll(".bt-seat").forEach((node, i) => {
        const s = seats[i];
        if (!s) return;
        const a = (i / seats.length) * Math.PI * 2 - Math.PI / 2;
        node.style.left = (50 + Math.cos(a) * 43) + "%";
        node.style.top = (50 + Math.sin(a) * 43) + "%";
        node.classList.toggle("turn", !!(turn && turn.id === s.id));
        node.classList.toggle("target", this.target === s.id);
        node.classList.toggle("me", s.id === this.tab);
        node.dataset.id = s.id;
      });
      const mineTurn = !!(turn && turn.id === this.tab);
      d.spinBtn.hidden = this.phase !== "idle";
      d.spinBtn.disabled = !mineTurn || seats.length < 2;
      set(d.spinBtn, mineTurn ? "🍾 Крутить бутылку" : "Крутит " + (turn ? turn.name : "…"));
      const picking = this.phase === "pick";
      d.actBtns.forEach((a, i) => {
        a.b.hidden = !picking;
        a.b.disabled = this.actor !== this.tab;
        const act = ACTS[this.offer[i] != null ? this.offer[i] : i];
        set(a.ic, act.i);
        set(a.tx, act.t);
      });
      const responding = this.phase === "respond" && this.target === this.tab;
      d.yes.hidden = d.no.hidden = !responding;
      const a = this.seat(this.actor), t = this.seat(this.target);
      let title = "ОЧЕРЕДЬ", text = "", note = "";
      if (this.phase === "idle") text = "Крутит " + (turn ? turn.name : "…") + (seats.length < 2 ? ". Нужно минимум двое — добавь компанию." : ". Пробел тоже работает.");
      else if (this.phase === "spin") { title = "КРУТИТСЯ"; text = "Стекло пошло по кругу, сейчас кто-то попадёт…"; }
      else if (this.phase === "pick") { title = "ВЫБЕРИ ДЕЙСТВИЕ"; text = (a ? a.name : "Кто-то") + " → " + (t ? t.name : "кому-то"); note = this.actor === this.tab ? "Клавиши 1, 2, 3 тоже выбирают." : "Выбирает " + (a ? a.name : "кто-то") + "…"; }
      else if (this.phase === "respond") { title = (this.act ? this.act.i + " " + this.act.t : "ДЕЙСТВИЕ").toUpperCase(); text = (a ? a.name : "Кто-то") + " " + (this.act ? this.act.l : "") + " " + (t ? t.name : "Кто-то") + "."; note = responding ? "Y — принять, N — отбиться." : "Решает " + (t ? t.name : "кто-то") + "…"; }
      set(d.cardTitle, title); set(d.cardText, text); set(d.cardNote, note);
      const ids = new Set(seats.map(s => s.id));
      for (const [id, row] of this.rows) if (!ids.has(id)) { row.li.remove(); this.rows.delete(id); }
      seats.slice().sort((x, y) => (this.stats.get(y.id) || { s: 0 }).s - (this.stats.get(x.id) || { s: 0 }).s).forEach(s => {
        let row = this.rows.get(s.id);
        if (!row) {
          const nm = h("span", { class: "n" }), sc = h("span", { class: "s" });
          const li = h("li", {}, [h("img", { src: s.avatar && s.avatar.startsWith("data:image") ? s.avatar : avatar({ id: s.uid || s.id, name: s.name, color: s.color }, 22), alt: "" }), nm, sc]);
          d.people.append(li);
          row = { li, nm, sc };
          this.rows.set(s.id, row);
        }
        const st = this.stats.get(s.id) || { s: 0 };
        set(row.nm, (s.bot ? "🤖 " : "") + s.name + (turn && turn.id === s.id ? " ← крутит" : ""));
        set(row.sc, "★" + st.s);
        row.li.classList.toggle("me", s.id === this.tab);
        d.people.append(row.li);
      });
      d.bots.disabled = !this.isHost() || this.bots.length >= 6;
    }
    destroy() {
      this.running = false;
      clearInterval(this.timer); clearTimeout(this.spinT); clearTimeout(this.botT);
      window.removeEventListener("keydown", this.kd);
      if (this.ch) { try { this.ch.untrack(); SB.removeChannel(this.ch); } catch (e) {} this.ch = null; }
      this.rows.clear();
      this.host.innerHTML = "";
    }
  }
  function start(host, room) { Snd.init(); teardown(); inst = new Game(host, room); }
  function teardown() { if (inst) { try { inst.destroy(); } catch (e) {} inst = null; } }
  return { start, teardown };
})();
