const Bottle = (() => {
  const TRUTH = [
    "Какое самое нелепое сообщение ты отправлял не тому человеку?",
    "Какой статус в соцсети ты писал в 2007 и до сих пор помнишь?",
    "Кому из присутствующих ты бы доверил свой пароль от почты?",
    "Что ты гуглил последним и готов признаться?",
    "Какая песня стыдно-любимая у тебя есть?",
    "Расскажи про самый провальный подкат в твоей жизни.",
    "Кого из сидящих ты бы взял в разведку и почему?",
    "Какую отмазку ты использовал чаще всего?",
    "Что ты делал, когда думал, что камера выключена?",
    "Какой сон ты помнишь до сих пор?",
    "Признайся: сколько вкладок открыто у тебя прямо сейчас?",
    "Кому ты последний раз врал по-доброму?",
    "Какая привычка у тебя самая странная?",
    "Что бы ты изменил в своём первом профиле в соцсети?",
    "Кто из сидящих лучше всех переживает неловкие паузы?",
    "Какое прозвище у тебя было в школе?",
    "Расскажи про раз, когда ты гордился собой зря.",
    "Что ты прячешь в закладках браузера?",
    "Какой комплимент ты помнишь годами?",
    "Из-за чего ты последний раз не спал до утра?",
    "Какое правило ты нарушаешь регулярно?",
    "Кому здесь ты бы позвонил в три ночи?",
    "Что ты обещаешь себе каждый понедельник?",
    "Какая твоя самая бесполезная суперсила?"
  ];
  const DARE = [
    "Напиши в общий чат комплимент соседу справа.",
    "Изобрази бутылку, которая устала крутиться, три секунды.",
    "Спой строчку любой песни капсом в чат.",
    "Придумай всем сидящим по званию и объяви их.",
    "Расскажи анекдот. Плохой тоже считается.",
    "Сделай селфи-лицо и опиши его словами.",
    "Напиши статус для своей страницы прямо сейчас и зачитай.",
    "Говори следующие две реплики только стихами.",
    "Изобрази любого из сидящих, пусть угадают кого.",
    "Признайся в любви маяку из «Неонового луга».",
    "Придумай название группы, в которую все захотят вступить.",
    "Назови три вещи, за которые ты благодарен сегодня.",
    "Покажи руками, как ты танцуешь, когда никто не видит.",
    "Прочитай последнее сообщение в чате голосом диктора.",
    "Придумай девиз этой компании из четырёх слов.",
    "Расскажи про свой день так, будто это трейлер фильма.",
    "Отправь другу приглашение в слизарио и позови всех.",
    "Скажи что-нибудь на выдуманном языке с переводом.",
    "Опиши соседа слева тремя прилагательными.",
    "Изобрази звук старого модема.",
    "Придумай новую традицию для этой компании.",
    "Назови свой главный талант и докажи одной фразой.",
    "Пожелай всем что-то, но обязательно смешное.",
    "Сделай вид, что ты ведущий новостей, и объяви перерыв."
  ];
  const BOT_NAMES = ["Кекс", "Мотылёк", "Плюш", "Тень", "Искра", "Валера"];
  const BOT_LINES = ["Сделано, я герой.", "Ну это было просто.", "Считаю, что засчитано.", "Я справился, но осуждаю.", "Легко. Дальше.", "Мне понадобилась секунда храбрости."];
  const Snd = {
    ctx: null, gain: null, muted: Store.get("lug-mute", "0") === "1",
    init() { if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; } try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); this.gain = this.ctx.createGain(); this.gain.gain.value = this.muted ? 0 : .5; this.gain.connect(this.ctx.destination); } catch (e) { this.ctx = null; } },
    mute(m) { this.muted = m; Store.set("lug-mute", m ? "1" : "0"); try { if (this.gain) this.gain.gain.setTargetAtTime(m ? 0 : .5, this.ctx.currentTime, .04); } catch (e) {} },
    t(f, d, v, type, slide) { if (!this.ctx || this.muted) return; try { const c = this.ctx, t0 = c.currentTime, o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + d); const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(g); g.connect(this.gain); o.start(t0); o.stop(t0 + d + .02); } catch (e) {} },
    spin() { this.t(180, 1.6, .05, "triangle", 620); },
    land() { [784, 1046, 1318].forEach((f, i) => setTimeout(() => this.t(f, .4, .1), i * 80)); },
    pick() { this.t(660, .2, .09); },
    nope() { this.t(180, .12, .06, "square", 120); },
    done() { [523, 659, 880].forEach((f, i) => setTimeout(() => this.t(f, .45, .1), i * 90)); }
  };
  let inst = null;

  class Game {
    constructor(host, room) {
      this.host = host;
      this.room = String(room || "bottle").slice(0, 40);
      this.tab = ME.id.slice(0, 8) + "-" + Math.random().toString(36).slice(2, 7);
      this.roster = []; this.bots = []; this.hostTab = this.tab;
      this.turn = 0; this.target = null; this.phase = "idle"; this.prompt = null; this.kind = null;
      this.angle = 0; this.spinning = false; this.round = 0;
      this.stats = new Map();
      this.running = true;
      this.build(); this.bind(); this.net(); this.paint();
      this.timer = setInterval(() => this.tick(), 500);
    }
    build() {
      const d = this.d = {};
      d.count = h("b", { text: "1" });
      d.round = h("b", { text: "0" });
      d.sound = h("button", { class: "bt-btn", type: "button", text: Snd.muted ? "🔇" : "🔊" });
      d.bots = h("button", { class: "bt-btn", type: "button", text: "+ боты" });
      d.exit = h("button", { class: "bt-btn", type: "button", text: "выйти" });
      d.table = h("div", { class: "bt-table" });
      d.bottle = h("div", { class: "bt-bottle", html: '<svg viewBox="0 0 26 150"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f7d5c"/><stop offset=".35" stop-color="#7ff0b8"/><stop offset=".6" stop-color="#2f7d5c"/><stop offset="1" stop-color="#14402f"/></linearGradient></defs><rect x="10" y="2" width="6" height="26" rx="3" fill="#c9a227"/><path d="M10 26 h6 l4 22 v76 a6 6 0 0 1 -6 6 h-2 a6 6 0 0 1 -6 -6 v-76 z" fill="url(#bg)" stroke="#0d2b20" stroke-width="1"/><rect x="8" y="70" width="10" height="26" rx="2" fill="#f7edd8" opacity=".85"/><circle cx="13" cy="8" r="4" fill="#ffd166"/></svg>' });
      d.hub = h("div", { class: "bt-hub" });
      d.table.append(d.bottle, d.hub);
      d.card = h("div", { class: "bt-card" });
      d.stage = h("div", { class: "bt-stage" }, [d.table, d.card]);
      d.spin = h("button", { class: "bt-btn pri", type: "button", text: "Крутить бутылку" });
      d.truth = h("button", { class: "bt-btn", type: "button", text: "Правда" });
      d.dare = h("button", { class: "bt-btn", type: "button", text: "Задание" });
      d.done = h("button", { class: "bt-btn pri", type: "button", text: "Выполнено" });
      d.pass = h("button", { class: "bt-btn", type: "button", text: "Пас" });
      d.actions = h("div", { class: "bt-actions" }, [d.spin, d.truth, d.dare, d.done, d.pass]);
      d.log = h("div", { class: "bt-log" });
      d.people = h("ul", { class: "bt-people" });
      d.say = h("input", { placeholder: "сказать компании…", maxlength: "160" });
      d.sayForm = h("form", { class: "bt-say" }, [d.say]);
      d.root = h("div", { class: "bt" }, [
        h("div", { class: "bt-top" }, [h("span", { class: "bt-title", text: "БУТЫЛОЧКА" }), h("span", { class: "bt-chip" }, ["за столом ", d.count]), h("span", { class: "bt-chip" }, ["круг ", d.round]), h("span", { class: "r" }, [d.sound, d.bots, d.exit])]),
        h("div", { class: "bt-wrap" }, [d.stage, h("div", { class: "bt-side" }, [
          h("div", { class: "bt-sec" }, [h("h4", {}, ["КТО ЗДЕСЬ"]), d.people]),
          h("div", { class: "bt-sec" }, [h("h4", {}, ["ЧТО ПРОИСХОДИТ"]), d.log, d.sayForm])
        ])]),
        h("div", { class: "bt-keys", text: "Крутит тот, чья очередь. Бутылка выбирает жертву, жертва берёт «Правду» или «Задание» и отвечает в чат. Одному скучно — жми «+ боты», они живые и всё выполняют." })
      ]);
      this.host.innerHTML = "";
      this.host.append(d.root);
      d.stage.insertBefore(d.actions, d.card);
      this.sys("Комната: " + this.room + ". Крути бутылку.");
    }
    bind() {
      const d = this.d;
      d.spin.addEventListener("click", () => this.spin());
      d.truth.addEventListener("click", () => this.choose("truth"));
      d.dare.addEventListener("click", () => this.choose("dare"));
      d.done.addEventListener("click", () => this.finish(true));
      d.pass.addEventListener("click", () => this.finish(false));
      d.bots.addEventListener("click", () => this.addBots());
      d.exit.addEventListener("click", () => App.go("#/games"));
      d.sound.addEventListener("click", () => { Snd.init(); Snd.mute(!Snd.muted); d.sound.textContent = Snd.muted ? "🔇" : "🔊"; });
      d.sayForm.addEventListener("submit", e => { e.preventDefault(); const t = d.say.value.trim().slice(0, 160); if (!t) return; d.say.value = ""; this.send({ t: "say", text: t }); });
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
      this.roster = arr;
      this.hostTab = arr[0].id;
      this.paint();
    }
    seats() { return [...this.roster, ...this.bots]; }
    seatById(id) { return this.seats().find(s => s.id === id) || null; }
    turnSeat() { const s = this.seats(); return s.length ? s[this.turn % s.length] : null; }
    addBots() {
      if (!this.isHost()) { this.sys("Ботов добавляет хозяин комнаты"); Snd.nope(); return; }
      const add = [];
      for (let i = 0; i < 3; i++) {
        const nm = BOT_NAMES[(this.bots.length + i) % BOT_NAMES.length];
        add.push({ id: "bot-" + Math.random().toString(36).slice(2, 7), name: nm, avatar: "", color: PALETTE[(this.bots.length + i) % PALETTE.length], bot: true, at: Date.now() });
      }
      this.send({ t: "bots", list: add });
    }
    spin() {
      const t = this.turnSeat();
      if (!t || t.id !== this.tab) { Snd.nope(); this.sys("Сейчас крутит " + (t ? t.name : "кто-то")); return; }
      if (this.spinning || this.phase === "choose" || this.phase === "answer") { Snd.nope(); return; }
      const seats = this.seats();
      if (seats.length < 2) { Snd.nope(); this.sys("Нужно хотя бы двое. Жми «+ боты»."); return; }
      let idx = Math.floor(Math.random() * seats.length);
      if (seats[idx].id === t.id) idx = (idx + 1) % seats.length;
      const deg = 360 / seats.length * idx;
      this.send({ t: "spin", target: seats[idx].id, deg, round: this.round + 1 });
    }
    choose(kind) {
      if (this.phase !== "choose" || this.target !== this.tab) { Snd.nope(); return; }
      const deck = kind === "truth" ? TRUTH : DARE;
      this.send({ t: "task", kind, text: deck[Math.floor(Math.random() * deck.length)] });
    }
    finish(ok) {
      if (this.phase !== "answer" || this.target !== this.tab) { Snd.nope(); return; }
      this.send({ t: ok ? "done" : "pass" });
    }
    onMsg(from, m) {
      if (!this.running || !m) return;
      const mine = from === this.tab;
      switch (m.t) {
        case "bots": if (this.isHost() || mine) { (m.list || []).forEach(b => { if (this.bots.length < 6) this.bots.push(b); }); this.paint(); this.sys("За стол подсадились боты"); } break;
        case "spin": {
          if (this.spinning) return;
          this.spinning = true; this.phase = "spin"; this.target = m.target; this.round = int(m.round, this.round + 1);
          const seats = this.seats(), idx = Math.max(0, seats.findIndex(s => s.id === m.target));
          const deg = num(m.deg, 360 / Math.max(1, seats.length) * idx);
          this.angle += 360 * 4 + ((deg - (this.angle % 360)) + 360) % 360;
          this.d.bottle.style.transform = "rotate(" + this.angle + "deg)";
          Snd.init(); Snd.spin();
          const who = this.seatById(m.target);
          this.sys("Бутылка крутится…");
          clearTimeout(this.spinT);
          this.spinT = setTimeout(() => {
            if (!this.running) return;
            this.spinning = false; this.phase = "choose";
            Snd.land();
            this.sys("Бутылка указала на " + (who ? who.name : "кого-то"));
            this.paint();
            if (who && who.bot && this.isHost()) setTimeout(() => { if (this.running && this.phase === "choose") this.send({ t: "task", kind: Math.random() < .5 ? "truth" : "dare", text: (Math.random() < .5 ? TRUTH : DARE)[Math.floor(Math.random() * 24)], as: who.id }); }, 1100);
          }, 4300);
          this.paint();
          break;
        }
        case "task": {
          this.phase = "answer"; this.kind = m.kind; this.prompt = m.text;
          if (m.as) this.target = m.as;
          Snd.pick();
          const who = this.seatById(this.target);
          this.line(who ? who.name : "Кто-то", who ? who.color : "#ff8ae8", (m.kind === "truth" ? "выбрал правду" : "взял задание"));
          this.paint();
          const seat = this.seatById(this.target);
          if (seat && seat.bot && this.isHost()) {
            clearTimeout(this.botT);
            this.botT = setTimeout(() => { if (this.running && this.phase === "answer") { this.line(seat.name, seat.color, BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)]); this.send({ t: "done", as: seat.id }); } }, 2600);
          }
          break;
        }
        case "done": case "pass": {
          const id = m.as || this.target;
          const seat = this.seatById(id);
          const ok = m.t === "done";
          const cur = this.stats.get(id) || { done: 0, pass: 0 };
          ok ? cur.done++ : cur.pass++;
          this.stats.set(id, cur);
          if (ok) Snd.done(); else Snd.nope();
          this.line(seat ? seat.name : "Кто-то", seat ? seat.color : "#ff8ae8", ok ? "выполнил ✔" : "пас ✖");
          this.phase = "idle"; this.prompt = null; this.target = null;
          this.turn = (this.turn + 1) % Math.max(1, this.seats().length);
          this.paint();
          break;
        }
        case "say": {
          const meta = this.seatById(from) || { name: "Светляк", color: "#ff8ae8" };
          this.line(meta.name, meta.color, String(m.text || "").slice(0, 160));
          break;
        }
      }
    }
    tick() {
      if (!this.running) return;
      const t = this.turnSeat();
      if (t && t.bot && this.isHost() && this.phase === "idle" && !this.spinning) {
        const seats = this.seats();
        let idx = Math.floor(Math.random() * seats.length);
        if (seats[idx].id === t.id) idx = (idx + 1) % seats.length;
        this.send({ t: "spin", target: seats[idx].id, deg: 360 / seats.length * idx, round: this.round + 1 });
      }
    }
    line(name, color, text) { this.d.log.append(h("p", {}, [h("b", { style: { color }, text: name }), document.createTextNode(text)])); this.trim(); }
    sys(text) { this.d.log.append(h("p", { class: "sys", text })); this.trim(); }
    trim() { while (this.d.log.children.length > 40) this.d.log.firstChild.remove(); this.d.log.scrollTop = this.d.log.scrollHeight; }
    paint() {
      const d = this.d, seats = this.seats(), turn = this.turnSeat();
      d.count.textContent = String(seats.length);
      d.round.textContent = String(this.round);
      d.table.querySelectorAll(".bt-seat").forEach(n => n.remove());
      const R = 44;
      seats.forEach((s, i) => {
        const a = (i / seats.length) * Math.PI * 2 - Math.PI / 2;
        const node = h("div", { class: "bt-seat" + (turn && turn.id === s.id ? " turn" : "") + (this.target === s.id ? " target" : "") + (s.id === this.tab ? " me" : "") }, [
          h("img", { src: s.avatar && s.avatar.startsWith("data:image") ? s.avatar : avatar({ id: s.uid || s.id, name: s.name, color: s.color }, 46), alt: "" }),
          h("div", { class: "nm", text: (s.bot ? "🤖 " : "") + s.name })
        ]);
        node.style.left = (50 + Math.cos(a) * R) + "%";
        node.style.top = (50 + Math.sin(a) * R) + "%";
        d.table.append(node);
      });
      const mineTurn = turn && turn.id === this.tab;
      const mineTarget = this.target === this.tab;
      d.spin.hidden = this.phase !== "idle";
      d.spin.disabled = !mineTurn || seats.length < 2;
      d.spin.textContent = mineTurn ? "Крутить бутылку" : "Крутит " + (turn ? turn.name : "…");
      d.truth.hidden = d.dare.hidden = !(this.phase === "choose" && mineTarget);
      d.done.hidden = d.pass.hidden = !(this.phase === "answer" && mineTarget);
      d.card.innerHTML = "";
      const who = this.seatById(this.target);
      if (this.phase === "spin") d.card.append(h("h4", { text: "КРУТИТСЯ" }), h("p", { text: "Бутылка решает судьбу…" }));
      else if (this.phase === "choose") d.card.append(h("h4", { text: "ВЫБОР" }), h("p", {}, [h("span", { class: "who", text: who ? who.name : "Кто-то" }), ", правда или задание?"]));
      else if (this.phase === "answer") d.card.append(h("h4", { text: this.kind === "truth" ? "ПРАВДА" : "ЗАДАНИЕ" }), h("p", { text: this.prompt || "" }), h("div", { class: "small", style: { marginTop: "8px", color: "#c0a8c4" }, text: "Отвечает " + (who ? who.name : "кто-то") + " — вслух или в чат" }));
      else d.card.append(h("h4", { text: "ОЧЕРЕДЬ" }), h("p", {}, ["Крутит ", h("span", { class: "who", text: turn ? turn.name : "…" }), seats.length < 2 ? ". Нужно минимум двое — добавь ботов." : ". Жми кнопку."]));
      d.people.innerHTML = "";
      seats.forEach(s => {
        const st = this.stats.get(s.id) || { done: 0, pass: 0 };
        d.people.append(h("li", {}, [
          h("img", { src: s.avatar && s.avatar.startsWith("data:image") ? s.avatar : avatar({ id: s.uid || s.id, name: s.name, color: s.color }, 22), alt: "" }),
          h("span", { class: "n", text: (s.bot ? "🤖 " : "") + s.name + (turn && turn.id === s.id ? " ← крутит" : "") }),
          h("span", { class: "s", text: "✔" + st.done + " ✖" + st.pass })
        ]));
      });
      d.bots.disabled = !this.isHost() || this.bots.length >= 6;
    }
    destroy() {
      this.running = false;
      clearInterval(this.timer); clearTimeout(this.spinT); clearTimeout(this.botT);
      if (this.ch) { try { this.ch.untrack(); SB.removeChannel(this.ch); } catch (e) {} this.ch = null; }
      this.host.innerHTML = "";
    }
  }
  function start(host, room) { Snd.init(); teardown(); inst = new Game(host, room); }
  function teardown() { if (inst) { try { inst.destroy(); } catch (e) {} inst = null; } }
  return { start, teardown };
})();
