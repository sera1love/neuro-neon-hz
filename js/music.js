const Music = (() => {
  const ARC_SEARCH = "https://archive.org/advancedsearch.php";
  const ARC_META = "https://archive.org/metadata/";
  const ARC_DL = "https://archive.org/download/";
  const isHttp = s => typeof s === "string" && s.indexOf("http") === 0;
  const mmss = s => { s = Math.max(0, Math.floor(num(s, 0))); if (!isFinite(s)) s = 0; return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const provOf = t => t && t.provider === "archive" ? "ARCHIVE" : t && isHttp(t.src) ? "ССЫЛКА" : "НЕТ ССЫЛКИ";
  const provCls = t => t && t.provider === "archive" ? "arc" : isHttp(t && t.src) ? "url" : "bad";
  const toastGuard = {};
  const toastOnce = (k, t, c) => { const n = Date.now(); if (toastGuard[k] && n - toastGuard[k] < 5000) return; toastGuard[k] = n; toast(t, c); };
  let dragQ = null;

  const Core = {
    ctx: null, gain: null, analyser: null, node: null,
    ensure() {
      if (this.ctx) return true;
      try {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return false;
        this.ctx = new A();
        this.gain = this.ctx.createGain();
        this.gain.gain.value = AudioBus.muted ? 0 : Player.vol;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = .8;
        this.gain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        return true;
      } catch (e) { this.ctx = null; return false; }
    }
  };

  const AudioBus = {
    ctxs: new Set(), muted: Store.get("lug-mute", "0") === "1", timer: null,
    patch() {
      const N = window.AudioContext || window.webkitAudioContext;
      if (!N || N.__lug) return;
      const W = function (...a) { const c = new N(...a); AudioBus.ctxs.add(c); if (AudioBus.muted) { try { c.suspend(); } catch (e) {} } return c; };
      W.prototype = N.prototype; W.__lug = true;
      window.AudioContext = W;
      if (window.webkitAudioContext) window.webkitAudioContext = W;
    },
    apply() {
      this.ctxs.forEach(c => { try { this.muted ? c.suspend() : c.resume(); } catch (e) {} });
      Player.applyAudio();
      const b = el("globalSound");
      if (b) { Icons.set(b, this.muted ? "sndOff" : "sndOn"); b.classList.toggle("off", this.muted); b.title = this.muted ? "Звук выключен — включить" : "Звук включён — выключить всё"; }
    },
    toggle() { this.muted = !this.muted; this.apply(); toast(this.muted ? "Звук выключен везде" : "Звук включён", "ok"); },
    start() {
      this.patch();
      clearInterval(this.timer);
      this.timer = setInterval(() => { if (this.muted) { this.ctxs.forEach(c => { try { if (c.state === "running") c.suspend(); } catch (e) {} }); if (Player.ad) Player.ad.muted = true; } }, 900);
      const b = el("globalSound");
      if (b) { b.hidden = false; Icons.set(b, this.muted ? "sndOff" : "sndOn"); b.classList.toggle("off", this.muted); b.onclick = () => this.toggle(); }
    }
  };

  const corsCache = new Map();
  async function corsSafe(url) {
    let origin = "";
    try { origin = new URL(url).origin; } catch (e) { return false; }
    if (corsCache.has(origin)) return corsCache.get(origin);
    let ok = false;
    try {
      const r = await fetch(url, { method: "HEAD", mode: "cors" });
      ok = r.ok || r.status === 405 || r.status === 416;
      if (!ok) {
        const r2 = await fetch(url, { method: "GET", mode: "cors", headers: { Range: "bytes=0-1" } });
        ok = r2.ok || r2.status === 206;
        r2.body && r2.body.cancel && r2.body.cancel().catch(() => {});
      }
    } catch (e) { ok = false; }
    corsCache.set(origin, ok);
    return ok;
  }

  const Player = {
    aw: null, ad: null, active: null, srcNode: null, freq: new Uint8Array(256),
    queue: [], index: -1,
    vol: clamp(parseFloat(Store.get("lug-vol", "1")), 0, 1, 1),
    rate: clamp(parseFloat(Store.get("lug-rate", "1")), .5, 2, 1),
    shuffle: Store.get("lug-shuffle", "0") === "1", repeat: Store.get("lug-repeat", "1") === "1",
    built: false, els: null, liked: new Set(), current: null, err: "", buf: false, realSpec: false,
    raf: 0, loopOn: false, wasPlaying: false, session: null,
    bindEl(a) {
      a.addEventListener("play", () => { if (this.active === a) { this.err = ""; this.buf = false; this.paint(); } });
      a.addEventListener("pause", () => { if (this.active === a) { this.buf = false; this.paint(); } });
      a.addEventListener("ended", () => { if (this.active === a) { this.paint(); this.onEnded(); } });
      a.addEventListener("waiting", () => { if (this.active === a) { this.buf = true; this.paint(); } });
      a.addEventListener("playing", () => { if (this.active === a) { this.buf = false; this.paint(); } });
      a.addEventListener("canplay", () => { if (this.active === a) { this.buf = false; this.paint(); } });
      a.addEventListener("error", () => { if (this.active === a) { this.err = "поток не открылся (ссылка мертва или источник закрыл доступ)"; this.buf = false; this.paint(); } });
    },
    ensureWeb() {
      if (!this.aw) { this.aw = new Audio(); this.aw.preload = "auto"; this.bindEl(this.aw); }
      if (Core.ensure() && !this.srcNode) {
        try { this.srcNode = Core.ctx.createMediaElementSource(this.aw); this.srcNode.connect(Core.gain); } catch (e) { this.srcNode = null; }
      }
      return this.aw;
    },
    ensureDirect() {
      if (!this.ad) { this.ad = new Audio(); this.ad.preload = "auto"; this.bindEl(this.ad); }
      return this.ad;
    },
    applyAudio() {
      const muted = AudioBus.muted, vol = this.vol;
      if (Core.ctx && Core.gain) { try { Core.gain.gain.setTargetAtTime(muted ? 0 : vol, Core.ctx.currentTime, .03); if (!muted && Core.ctx.state === "suspended") Core.ctx.resume(); } catch (e) {} }
      if (this.aw) { this.aw.volume = 1; this.aw.muted = false; }
      if (this.ad) { this.ad.volume = muted ? 0 : vol; this.ad.muted = muted; }
    },
    isPlaying() { const a = this.active; return !!(a && !a.paused && !a.ended && a.readyState > 0); },
    position() { const a = this.active; return a && isFinite(a.currentTime) ? a.currentTime : 0; },
    duration() { const a = this.active; if (a && isFinite(a.duration) && a.duration > 0) return a.duration; return this.current ? num(this.current.duration, 0) : 0; },
    setQueue(list, id) { this.queue = list.slice(); const i = id == null ? -1 : this.queue.findIndex(t => t.id === id); this.index = i >= 0 ? i : 0; this.paintQueue(); },
    pause() { if (this.active) { try { this.active.pause(); } catch (e) {} } this.paint(); },
    pauseAll() { [this.aw, this.ad].forEach(a => { if (a) { try { a.pause(); } catch (e) {} } }); this.paint(); },
    async playTrack(t, queue) {
      if (!t) return;
      if (!isHttp(t.src)) { toastOnce("nourl", "У «" + t.title + "» нет внешней ссылки. Открой карточку и вставь ссылку на mp3.", "warn"); return; }
      if (queue) this.setQueue(queue, t.id);
      else if (!this.queue.some(x => x.id === t.id)) { this.queue.push(t); this.index = this.queue.length - 1; this.paintQueue(); }
      else this.index = this.queue.findIndex(x => x.id === t.id);
      this.current = t;
      this.err = ""; this.buf = true;
      const safe = await corsSafe(t.src);
      this.realSpec = safe;
      const a = safe ? this.ensureWeb() : this.ensureDirect();
      const other = safe ? this.ad : this.aw;
      if (other) { try { other.pause(); } catch (e) {} }
      this.active = a;
      if (AudioBus.muted) { AudioBus.muted = false; AudioBus.apply(); }
      if (safe) a.crossOrigin = "anonymous"; else a.removeAttribute("crossorigin");
      if (a.getAttribute("data-src") !== t.src) { a.src = t.src; a.setAttribute("data-src", t.src); }
      a.playbackRate = this.rate;
      this.applyAudio();
      this.show();
      this.startLoop();
      this.session = { id: t.id, acc: 0, last: 0, counted: false };
      try { await a.play(); this.buf = false; } catch (e) { this.buf = false; toastOnce("play", "Браузер не дал звук или поток недоступен: " + (e && e.message || ""), "warn"); }
      Store.set("lug-last", String(t.id));
      Store.set("lug-playing", "1");
      this.paint();
      this.paintQueue();
      try { const { data } = await SB.from("track_likes").select("track_id").eq("user_id", ME.id); this.liked = new Set((data || []).map(x => x.track_id)); this.paint(); } catch (e) {}
    },
    countPlay() {
      const t = this.current;
      if (!t || t.id <= 0) return;
      SB.rpc("bump_plays", { tid: t.id }).then(() => {}).catch(() => {});
      t.plays = int(t.plays, 0) + 1;
      Bus.emit("tracks");
    },
    toggle() {
      if (!this.current) { if (this.queue.length) this.playTrack(this.queue[0]); else App.go("#/music"); return; }
      if (this.isPlaying()) { this.pause(); Store.set("lug-playing", "0"); }
      else this.playTrack(this.current);
    },
    step(dir) {
      const playable = this.queue.filter(t => isHttp(t.src));
      if (!playable.length) return;
      let i;
      if (this.shuffle && playable.length > 1) { do { i = Math.floor(Math.random() * playable.length); } while (playable[i].id === (this.current || {}).id); }
      else { const c = playable.findIndex(t => t.id === (this.current || {}).id); i = (c + dir + playable.length) % playable.length; }
      this.playTrack(playable[i]);
    },
    onEnded() {
      if (this.session && !this.session.counted) { this.session.counted = true; this.countPlay(); }
      if (this.repeat && this.current) { const a = this.active; if (a) { a.currentTime = 0; a.play().catch(() => {}); } }
      else this.step(1);
    },
    seek(f) { const a = this.active, d = this.duration(); if (a && d) { try { a.currentTime = clamp(num(f, 0), 0, 1) * d; if (this.session) this.session.last = a.currentTime; } catch (e) {} } },
    startLoop() {
      if (this.loopOn) return;
      this.loopOn = true;
      const step = () => {
        if (!this.loopOn) return;
        this.tick();
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    },
    tick() {
      const playing = this.isPlaying();
      let data = null;
      if (playing) {
        if (this.realSpec && this.active === this.aw && Core.analyser) {
          try { Core.analyser.getByteFrequencyData(this.freq); data = this.freq; } catch (e) { data = this.fakeSpec(performance.now() / 1000); }
        } else data = this.fakeSpec(performance.now() / 1000);
      }
      this.drawViz(data);
      paintBig(data);
      this.tickTime();
      if (playing && this.session && !this.session.counted) {
        const pos = this.position();
        const dpos = clamp(pos - (this.session.last || pos), 0, 2);
        this.session.last = pos;
        this.session.acc += dpos;
        const need = Math.min(30, (this.duration() || 60) * .5);
        if (this.session.acc >= need) { this.session.counted = true; this.countPlay(); toastOnce("play-count-" + this.session.id, "Прослушивание засчитано", "ok"); }
      }
      if (playing !== this.wasPlaying) { this.wasPlaying = playing; this.paint(); this.paintQueue(); }
    },
    tickTime() {
      if (!this.els || !this.current) return;
      const p = this.position(), d = this.duration() || 1;
      this.els.cur.textContent = mmss(p);
      this.els.dur.textContent = mmss(this.duration());
      if (document.activeElement !== this.els.seek) this.els.seek.value = String(Math.round(clamp(p / d, 0, 1) * 1000));
    },
    toggleQueue() {
      const d = this.els;
      if (!d) return;
      d.settBox.hidden = true;
      d.queueBox.hidden = !d.queueBox.hidden;
      if (!d.queueBox.hidden) this.paintQueue();
    },
    toggleSett() {
      const d = this.els;
      if (!d) return;
      d.queueBox.hidden = true;
      d.settBox.hidden = !d.settBox.hidden;
      if (!d.settBox.hidden) this.paintSett();
    },
    paintQueue() {
      const d = this.els;
      if (!d || !d.queueBox) return;
      const box = d.queueBox;
      box.innerHTML = "";
      box.append(h("div", { class: "plq-head" }, [
        h("span", { text: "Очередь · " + this.queue.length }),
        h("button", { class: "link-btn", type: "button", text: "очистить", onclick: () => { this.queue = []; this.index = -1; this.paintQueue(); } })
      ]));
      const ul = h("ul", { class: "plq-list" });
      if (!this.queue.length) ul.append(h("li", { class: "empty", text: "Очередь пуста — добавь треки из списка выше" }));
      this.queue.forEach((t, i) => {
        const li = h("li", { class: this.current && this.current.id === t.id && this.isPlaying() ? "on" : "", draggable: "true" }, [
          h("span", { class: "plq-n mono", text: String(i + 1) }),
          h("button", { class: "plq-t", type: "button", text: t.title, title: t.title, onclick: () => this.playTrack(t) }),
          h("span", { class: "plq-a", text: t.artist }),
          h("button", { class: "plq-x", type: "button", text: "×", title: "Убрать из очереди", onclick: () => { this.queue.splice(i, 1); if (this.index >= i) this.index = Math.max(0, this.index - 1); this.paintQueue(); } })
        ]);
        li.addEventListener("dragstart", () => { dragQ = i; });
        li.addEventListener("dragend", () => { dragQ = null; });
        li.addEventListener("dragover", e => e.preventDefault());
        li.addEventListener("drop", e => {
          e.preventDefault();
          if (dragQ == null || dragQ === i) return;
          this.queue.splice(i, 0, this.queue.splice(dragQ, 1)[0]);
          dragQ = null;
          if (this.current) this.index = this.queue.findIndex(x => x.id === this.current.id);
          this.paintQueue();
        });
        ul.append(li);
      });
      box.append(ul);
    },
    paintSett() {
      const d = this.els;
      if (!d || !d.settBox) return;
      const box = d.settBox;
      box.innerHTML = "";
      const speed = h("select", {}, [["0.5", "0.5×"], ["0.75", "0.75×"], ["1", "1×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["2", "2×"]].map(([v, l]) => h("option", { value: v, text: l })));
      speed.value = String(this.rate);
      speed.addEventListener("change", () => { this.rate = clamp(parseFloat(speed.value), .5, 2, 1); Store.set("lug-rate", String(this.rate)); if (this.active) this.active.playbackRate = this.rate; });
      const rep = h("button", { class: "btn sm" + (this.repeat ? " pri" : ""), type: "button", text: this.repeat ? "повтор: вкл" : "повтор: выкл" });
      rep.addEventListener("click", () => { this.repeat = !this.repeat; Store.set("lug-repeat", this.repeat ? "1" : "0"); this.paint(); this.paintSett(); });
      const shf = h("button", { class: "btn sm" + (this.shuffle ? " pri" : ""), type: "button", text: this.shuffle ? "вперемешку: вкл" : "вперемешку: выкл" });
      shf.addEventListener("click", () => { this.shuffle = !this.shuffle; Store.set("lug-shuffle", this.shuffle ? "1" : "0"); this.paint(); this.paintSett(); });
      box.append(
        h("div", { class: "pls-row" }, [h("span", { text: "Скорость потока" }), speed]),
        h("div", { class: "pls-row" }, [h("span", { text: "Режимы" }), h("span", { class: "row", style: { gap: "6px" } }, [rep, shf])]),
        h("p", { class: "small muted", style: { lineHeight: "1.55", marginTop: "4px" }, text: "Громкость — ползунок на панели, один на всё. Эквалайзер-спектр настоящий, если источник отдаёт CORS (archive.org отдаёт); иначе полосы декоративные, и плеер пишет об этом прямо." })
      );
    },
    fakeSpec(t) {
      const a = new Uint8Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 256; a[i] = clamp(150 * (1 - x) * (.5 + .5 * Math.sin(t * 4.6 + x * 19)) + 42 * Math.sin(t * 2.3 + i * .6) + 55, 0, 255); }
      return a;
    },
    build() {
      if (this.built) return;
      const host = el("player");
      if (!host) return;
      const d = this.els = {};
      d.prev = h("button", { class: "pl-btn", type: "button", title: "Предыдущая" }, [Icons.el("prev")]);
      d.play = h("button", { class: "pl-btn main", type: "button", title: "Играть / пауза" }, [Icons.el("play")]);
      d.next = h("button", { class: "pl-btn", type: "button", title: "Следующая" }, [Icons.el("next")]);
      d.art = h("div", { class: "pl-art" }, [h("i")]);
      d.badge = h("span", { class: "pl-badge url", text: "" });
      d.title = h("div", { class: "pl-t", text: "Ничего не играет" });
      d.artist = h("div", { class: "pl-a", text: "выбери трек в списке — плеер всегда под рукой" });
      d.cur = h("span", { class: "pl-time mono", text: "0:00" });
      d.seek = h("input", { class: "pl-seek", type: "range", min: "0", max: "1000", value: "0", title: "Перемотка" });
      d.dur = h("span", { class: "pl-time mono", text: "0:00" });
      d.viz = h("canvas", { class: "pl-viz" });
      d.like = h("button", { class: "pl-btn", type: "button", title: "Мне нравится" }, [Icons.el("like")]);
      d.queue = h("button", { class: "pl-btn sm", type: "button", title: "Очередь", text: "≡" });
      d.sett = h("button", { class: "pl-btn sm", type: "button", title: "Настройки звука" }, [Icons.el("gear")]);
      d.shuf = h("button", { class: "pl-btn sm", type: "button", title: "Перемешать", text: "S" });
      d.rep = h("button", { class: "pl-btn sm", type: "button", title: "Повторять", text: "R" });
      d.vol = h("input", { class: "pl-vol", type: "range", min: "0", max: "100", step: "1", value: String(Math.round(this.vol * 100)), title: "Громкость " + Math.round(this.vol * 100) + "%" });
      d.open = h("a", { class: "pl-btn sm", href: "#/music", title: "Все аудиозаписи" }, [Icons.el("menu")]);
      d.close = h("button", { class: "pl-btn sm", type: "button", title: "Скрыть плеер", text: "×" });
      d.queueBox = h("div", { class: "pl-queue", hidden: true });
      d.settBox = h("div", { class: "pl-sett", hidden: true });
      d.root = h("div", { class: "player" }, [d.queueBox, d.settBox, h("div", { class: "pl-wrap wrap" }, [
        h("div", { class: "pl-ctrl" }, [d.prev, d.play, d.next]),
        d.art,
        h("div", { class: "pl-meta" }, [h("div", { class: "pl-trow" }, [d.title, d.badge]), d.artist]),
        h("div", { class: "pl-line" }, [d.cur, d.seek, d.dur]),
        d.viz,
        h("div", { class: "pl-extra" }, [d.like, d.queue, d.sett, d.shuf, d.rep, d.vol, d.open, d.close])
      ])]);
      host.append(d.root);
      this.built = true;
      d.play.addEventListener("click", () => this.toggle());
      d.prev.addEventListener("click", () => this.step(-1));
      d.next.addEventListener("click", () => this.step(1));
      d.seek.addEventListener("input", () => this.seek(d.seek.value / 1000));
      d.vol.addEventListener("input", () => {
        this.vol = clamp(int(d.vol.value, 100) / 100, 0, 1);
        Store.set("lug-vol", String(this.vol));
        this.applyAudio();
        d.vol.title = "Громкость " + Math.round(this.vol * 100) + "%";
      });
      d.shuf.addEventListener("click", () => { this.shuffle = !this.shuffle; Store.set("lug-shuffle", this.shuffle ? "1" : "0"); this.paint(); });
      d.rep.addEventListener("click", () => { this.repeat = !this.repeat; Store.set("lug-repeat", this.repeat ? "1" : "0"); this.paint(); });
      d.like.addEventListener("click", () => this.current && this.current.id > 0 && toggleLike(this.current, () => this.paint()));
      d.queue.addEventListener("click", () => this.toggleQueue());
      d.sett.addEventListener("click", () => this.toggleSett());
      d.close.addEventListener("click", () => { this.pauseAll(); d.root.hidden = true; d.queueBox.hidden = true; d.settBox.hidden = true; document.body.classList.remove("playerbar"); Store.set("lug-playing", "0"); });
      document.addEventListener("click", e => {
        if (!d.queueBox.hidden && !d.queueBox.contains(e.target) && !d.queue.contains(e.target)) d.queueBox.hidden = true;
        if (!d.settBox.hidden && !d.settBox.contains(e.target) && !d.sett.contains(e.target)) d.settBox.hidden = true;
      });
      this.startLoop();
      this.paint();
    },
    show() {
      this.build();
      if (this.els) { this.els.root.hidden = false; document.body.classList.add("playerbar"); }
    },
    paint() {
      if (!this.built) return;
      const d = this.els, t = this.current;
      const playing = this.isPlaying();
      d.play.innerHTML = "";
      d.play.appendChild(Icons.el(playing ? "pause" : "play"));
      d.play.classList.toggle("on", playing);
      d.play.title = playing ? "Пауза" : this.buf ? "Буферизация…" : "Играть";
      d.title.textContent = t ? t.title : "Ничего не играет";
      d.artist.textContent = t ? t.artist + (this.buf ? " · буферизация…" : this.err ? " · " + this.err : playing && !this.realSpec ? " · спектр декоративный (источник без CORS)" : "") : "выбери трек в списке — плеер всегда под рукой";
      d.badge.textContent = t ? provOf(t) : "";
      d.badge.hidden = !t;
      d.badge.className = "pl-badge " + (t ? provCls(t) : "url");
      d.like.innerHTML = "";
      d.like.appendChild(Icons.el("like"));
      d.like.classList.toggle("liked", !!(t && t.id > 0 && this.liked.has(t.id)));
      d.dur.textContent = t ? mmss(this.duration()) : "0:00";
      d.shuf.classList.toggle("on", this.shuffle);
      d.rep.classList.toggle("on", this.repeat);
      d.art.style.setProperty("--c", t ? (t.provider === "archive" ? "#3fd8ff" : "#ffb703") : "#4a76a8");
      d.art.classList.toggle("spin", playing);
      d.art.classList.toggle("buf", this.buf);
      d.root.classList.toggle("live", playing);
    },
    drawViz(data) {
      const cv = this.els && this.els.viz;
      if (!cv) return;
      const r = cv.getBoundingClientRect();
      if (r.width < 4) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(40, Math.round(r.width || 120)), hh = Math.max(16, Math.round(r.height || 30));
      if (cv.width !== w * dpr || cv.height !== hh * dpr) { cv.width = w * dpr; cv.height = hh * dpr; }
      const g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, hh);
      const n = 28;
      for (let i = 0; i < n; i++) {
        const v = data ? data[Math.floor(i / n * data.length * .7)] / 255 : .04;
        const bh = Math.max(2, v * hh);
        const grd = g.createLinearGradient(0, hh, 0, hh - bh);
        grd.addColorStop(0, "#4a76a8"); grd.addColorStop(.6, "#5b88bd"); grd.addColorStop(1, "#ffd166");
        g.fillStyle = grd;
        g.fillRect(i * (w / n) + 1, hh - bh, w / n - 2, bh);
      }
    }
  };

  let pageOff = [], bigCv = null, rows = [], view = Store.json("lug-music-view", { filter: "all", sort: "new", q: "" }), undoBin = null, dragId = null;
  const order = () => { const a = Store.json("lug-music-order", []); return Array.isArray(a) ? a : []; };
  const setOrder = a => Store.setJson("lug-music-order", a);

  function paintBig(data) {
    if (!bigCv || !bigCv.isConnected) return;
    const r = bigCv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(200, Math.round(r.width || 600)), hh = Math.max(60, Math.round(r.height || 96));
    if (bigCv.width !== w * dpr || bigCv.height !== hh * dpr) { bigCv.width = w * dpr; bigCv.height = hh * dpr; }
    const g = bigCv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#101a2c"; g.fillRect(0, 0, w, hh);
    const n = 64;
    for (let i = 0; i < n; i++) {
      const v = data ? data[Math.floor(i / n * data.length * .75)] / 255 : .03 + .02 * Math.sin(i * .4 + performance.now() / 900);
      const bh = Math.max(2, v * (hh - 16));
      const grd = g.createLinearGradient(0, hh, 0, hh - bh);
      grd.addColorStop(0, "#3b6289"); grd.addColorStop(.5, "#5b88bd"); grd.addColorStop(1, "#ffd166");
      g.fillStyle = grd;
      g.fillRect(i * (w / n) + 1.5, hh - bh - 4, w / n - 3, bh);
    }
    if (!Player.isPlaying()) {
      g.fillStyle = "rgba(220,230,240,.5)";
      g.font = "600 11px Tahoma, sans-serif";
      g.textAlign = "center";
      g.fillText(Player.buf ? "буферизация потока…" : "ничего не хранится у нас: звук льётся напрямую с источника", w / 2, hh / 2 + 4);
    }
  }

  async function fetchRows() {
    const { data, error } = await SB.from("tracks").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw error;
    const list = data || [];
    const { data: lk } = await SB.from("track_likes").select("track_id,user_id");
    const likes = lk || [];
    const owners = await profilesOf(list.map(t => t.owner).filter(Boolean));
    Player.liked = new Set(likes.filter(l => l.user_id === ME.id).map(l => l.track_id));
    return list.map(t => ({ ...t, src: typeof t.src === "string" ? t.src : "", likes: likes.filter(l => l.track_id === t.id).length, liked: Player.liked.has(t.id), owner_p: t.owner ? owners[t.owner] : null }));
  }

  async function toggleLike(t, after) {
    const was = Player.liked.has(t.id);
    was ? Player.liked.delete(t.id) : Player.liked.add(t.id);
    t.liked = !was; t.likes += was ? -1 : 1;
    Bus.emit("tracks"); after && after();
    try {
      const r = was ? await SB.from("track_likes").delete().eq("track_id", t.id).eq("user_id", ME.id) : await SB.from("track_likes").insert({ track_id: t.id, user_id: ME.id });
      if (r.error && r.error.code !== "23505") throw r.error;
    } catch (e) {
      was ? Player.liked.add(t.id) : Player.liked.delete(t.id);
      t.liked = was; t.likes += was ? 1 : -1;
      Bus.emit("tracks"); after && after();
      fail(e, "Лайк не сохранился");
    }
  }

  function probe(url) {
    return new Promise(res => {
      const a = new Audio();
      a.preload = "metadata";
      const done = (ok, dur) => { clean(); res({ ok, dur }); };
      const clean = () => { a.removeEventListener("loadedmetadata", onOk); a.removeEventListener("error", onBad); };
      const onOk = () => done(true, isFinite(a.duration) ? Math.round(a.duration) : 0);
      const onBad = () => done(false, 0);
      a.addEventListener("loadedmetadata", onOk);
      a.addEventListener("error", onBad);
      a.src = url;
      setTimeout(() => done(a.readyState >= 1, isFinite(a.duration) ? Math.round(a.duration) : 0), 9000);
    });
  }

  async function arcSearch(q, rowsN) {
    const url = ARC_SEARCH + "?q=" + encodeURIComponent(q + " AND mediatype:(audio)") + "&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&rows=" + (rowsN || 10) + "&page=1&output=json";
    const r = await fetch(url);
    if (!r.ok) throw new Error("archive.org ответил HTTP " + r.status);
    const j = await r.json();
    return ((j && j.response && j.response.docs) || []).map(d => ({ id: d.identifier, title: Array.isArray(d.title) ? d.title[0] : (d.title || d.identifier), creator: Array.isArray(d.creator) ? d.creator[0] : (d.creator || ""), year: d.year || "" }));
  }

  async function arcTrack(identifier) {
    const r = await fetch(ARC_META + encodeURIComponent(identifier));
    if (!r.ok) throw new Error("метаданные archive.org: HTTP " + r.status);
    const j = await r.json();
    const files = (j && j.files) || [];
    const mp3 = files.find(f => f.format === "VBR MP3" || /\.mp3$/i.test(f.name || "")) || files.find(f => /\.ogg$/i.test(f.name || ""));
    if (!mp3) throw new Error("в этом предмете нет аудиофайла");
    return { url: ARC_DL + encodeURIComponent(identifier) + "/" + encodeURIComponent(mp3.name), len: int(mp3.length, 0), size: int(mp3.size, 0) };
  }

  async function addTrack(payload, play) {
    const { data, error } = await SB.from("tracks").insert(payload).select().single();
    if (error) throw error;
    const row = { ...data, likes: 0, liked: false, owner_p: ME };
    rows = rows.filter(x => x.id !== data.id);
    rows.unshift(row);
    Bus.emit("tracks");
    if (play) Player.playTrack(row, visible());
    return row;
  }

  function addUrlModal(refresh) {
    const url = h("input", { placeholder: "https://…/track.mp3", maxlength: "600" });
    const title = h("input", { maxlength: "60", placeholder: "Название" });
    const artist = h("input", { maxlength: "40", value: fullName(ME) });
    const status = h("div", { class: "small muted", text: "Ссылка проверяется прослушиванием заголовков: если поток открывается, запись создастся." });
    const go = h("button", { class: "btn pri", type: "button", text: "Проверить и добавить" });
    go.addEventListener("click", async () => {
      const u = url.value.trim();
      if (!isHttp(u)) { status.textContent = "Нужна ссылка вида https://… на mp3/ogg/wav."; return; }
      go.disabled = true;
      status.textContent = "проверяю поток…";
      const p = await probe(u);
      if (!p.ok) { status.textContent = "Поток не открылся: ссылка мертва, закрыта политикой источника или это не аудио."; go.disabled = false; return; }
      const t = title.value.trim() || decodeURIComponent(u.split("/").pop() || "Без названия");
      try {
        await addTrack({ owner: ME.id, title: t.slice(0, 60), artist: (artist.value.trim() || fullName(ME)).slice(0, 40), src: u, provider: "url", external_id: "", duration: p.dur, recipe: {} }, true);
        toast("Запись добавлена и играет", "ok");
        close(); refresh();
      } catch (e) { fail(e, "Не сохранилось"); go.disabled = false; }
    });
    const close = modal("Добавить трек по ссылке", h("div", { class: "gc-form" }, [
      h("p", { class: "small muted", style: { lineHeight: "1.6", marginBottom: "10px" }, text: "Файл остаётся у своего владельца: мы храним только ссылку, название и исполнителя. Подходит любой прямой mp3/ogg/wav, доступный по https." }),
      h("label", { class: "fld" }, [h("span", { text: "Ссылка на аудио" }), url]),
      h("label", { class: "fld" }, [h("span", { text: "Название" }), title]),
      h("label", { class: "fld" }, [h("span", { text: "Исполнитель" }), artist]),
      status
    ]), c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), go]);
    setTimeout(() => url.focus(), 40);
  }

  function archiveModal(refresh) {
    const q = h("input", { placeholder: "например: public domain jazz 1925", style: { flex: "1", minWidth: "160px" } });
    const go = h("button", { class: "btn pri", type: "button", text: "Искать на archive.org" });
    const results = h("div", { class: "arc-list" });
    const seed = h("button", { class: "btn", type: "button", text: "Стартовый набор в фонотеку" });
    let busy = false;
    const run = async query => {
      if (busy) return;
      busy = true;
      results.innerHTML = "";
      results.append(h("div", { class: "empty", text: "Ищем на archive.org…" }));
      try {
        const docs = await arcSearch(query, 12);
        results.innerHTML = "";
        if (!docs.length) { results.append(h("div", { class: "empty", text: "Ничего не нашлось, попробуй другой запрос" })); return; }
        for (const d of docs) {
          const row = h("div", { class: "arc-row" }, [
            h("div", { style: { flex: "1", minWidth: "0" } }, [h("div", { class: "arc-t", text: d.title }), h("div", { class: "small muted", text: (d.creator || "неизвестный исполнитель") + (d.year ? " · " + d.year : "") + " · " + d.id })]),
            h("button", { class: "btn sm", type: "button", text: "▶ превью" }),
            h("button", { class: "btn pri sm", type: "button", text: "+ в фонотеку" })
          ]);
          const pv = row.querySelectorAll("button")[0];
          const ad = row.querySelectorAll("button")[1];
          pv.addEventListener("click", async () => {
            pv.disabled = true; pv.textContent = "…";
            try {
              const t = await arcTrack(d.id);
              Player.playTrack({ id: -1, title: d.title, artist: d.creator || "archive.org", src: t.url, duration: t.len, provider: "archive", plays: 0, likes: 0 }, null);
              pv.textContent = "▶ играет";
            } catch (e) { pv.textContent = "нет аудио"; toastOnce("arc", String(e && e.message || e), "warn"); }
            pv.disabled = false;
          });
          ad.addEventListener("click", async () => {
            ad.disabled = true; ad.textContent = "…";
            try {
              const t = await arcTrack(d.id);
              await addTrack({ owner: ME.id, title: String(d.title).slice(0, 60), artist: String(d.creator || "archive.org").slice(0, 40), src: t.url, provider: "archive", external_id: d.id, duration: t.len, recipe: {} }, false);
              ad.textContent = "✓ добавлено";
              refresh();
            } catch (e) { ad.textContent = "ошибка"; toastOnce("arc", String(e && e.message || e), "warn"); ad.disabled = false; }
          });
          results.append(row);
        }
      } catch (e) { results.innerHTML = ""; results.append(h("div", { class: "empty", text: String(e && e.message || e) })); }
      finally { busy = false; }
    };
    go.addEventListener("click", () => run(q.value.trim() || "public domain"));
    q.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(q.value.trim() || "public domain"); } });
    seed.addEventListener("click", async () => {
      seed.disabled = true; seed.textContent = "собираю…";
      try {
        const docs = await arcSearch("publicdomain AND collection:(78rpm)", 6);
        let n = 0;
        for (const d of docs) {
          try {
            const t = await arcTrack(d.id);
            await addTrack({ owner: ME.id, title: String(d.title).slice(0, 60), artist: String(d.creator || "archive.org").slice(0, 40), src: t.url, provider: "archive", external_id: d.id, duration: t.len, recipe: {} }, false);
            n++;
          } catch (e) {}
        }
        toast(n ? "Стартовый набор: " + n + " записей из archive.org" : "Не удалось собрать набор, попробуй поиск руками", n ? "ok" : "warn");
        refresh();
      } catch (e) { fail(e, "archive.org недоступен"); }
      finally { seed.disabled = false; seed.textContent = "Стартовый набор в фонотеку"; }
    });
    modal("Поиск музыки на archive.org", h("div", {}, [
      h("p", { class: "small muted", style: { lineHeight: "1.6", marginBottom: "10px" }, text: "Archive.org отдаёт аудио напрямую и разрешает горячие ссылки и CORS, поэтому спектр в плеере будет настоящий. Ничего не копируется к нам: в базу ложится только ссылка и метаданные." }),
      h("div", { class: "row" }, [q, go]),
      h("div", { class: "row", style: { marginTop: "8px" } }, [seed]),
      results
    ]));
    setTimeout(() => q.focus(), 40);
  }

  function editor(existing, refresh) {
    const title = h("input", { value: existing.title, maxlength: "60" });
    const artist = h("input", { value: existing.artist, maxlength: "40" });
    const url = h("input", { value: existing.src || "", maxlength: "600", placeholder: "https://…/track.mp3" });
    const status = h("div", { class: "small muted", text: existing.provider === "archive" ? "Источник: archive.org, идентификатор " + (existing.external_id || "—") : "Источник: прямая ссылка" });
    const save = h("button", { class: "btn pri", type: "button", text: "Сохранить" });
    save.addEventListener("click", async () => {
      const u = url.value.trim();
      if (!isHttp(u)) { status.textContent = "Ссылка должна начинаться с https://"; return; }
      save.disabled = true;
      try {
        const { data, error } = await SB.from("tracks").update({ title: title.value.trim().slice(0, 60) || existing.title, artist: artist.value.trim().slice(0, 40) || existing.artist, src: u, provider: u.indexOf("archive.org") >= 0 ? "archive" : "url" }).eq("id", existing.id).select().single();
        if (error) throw error;
        const i = rows.findIndex(x => x.id === existing.id);
        if (i >= 0) rows[i] = { ...rows[i], ...data };
        if (Player.current && Player.current.id === existing.id) { Player.current.src = data.src; if (Player.aw) Player.aw.removeAttribute("data-src"); if (Player.ad) Player.ad.removeAttribute("data-src"); }
        toast("Запись обновлена", "ok");
        close(); refresh();
      } catch (e) { fail(e, "Не сохранилось"); save.disabled = false; }
    });
    const close = modal("Изменить запись", h("div", { class: "gc-form" }, [
      h("label", { class: "fld" }, [h("span", { text: "Название" }), title]),
      h("label", { class: "fld" }, [h("span", { text: "Исполнитель" }), artist]),
      h("label", { class: "fld" }, [h("span", { text: "Ссылка на аудио" }), url]),
      status
    ]), c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), save]);
    setTimeout(() => title.focus(), 30);
  }

  function removeTrack(t, refresh) {
    confirmBox("Удалить запись?", "«" + t.title + "» исчезнет из фонотеки. Сам файл останется у владельца — мы лишь уберём ссылку.", async () => {
      const backup = t;
      rows = rows.filter(x => x.id !== t.id);
      undoBin = [backup];
      Bus.emit("undo-music");
      refresh();
      try {
        const { error } = await SB.from("tracks").delete().eq("id", t.id);
        if (error) throw error;
        toast("Запись удалена", "ok");
      } catch (e) { rows.unshift(backup); refresh(); fail(e); }
    }, true);
  }

  async function restoreUndo(refresh) {
    if (!undoBin || !undoBin.length) return;
    const back = undoBin; undoBin = null;
    try {
      for (const t of back) {
        const { data, error } = await SB.from("tracks").insert({ owner: ME.id, title: t.title, artist: t.artist, src: t.src, provider: t.provider || "url", external_id: t.external_id || "", duration: t.duration, recipe: t.recipe || {}, plays: t.plays }).select().single();
        if (error) throw error;
        rows.unshift({ ...data, likes: t.likes, liked: t.liked, owner_p: ME });
      }
      toast("Возвращено на место", "ok");
      refresh();
    } catch (e) { fail(e, "Не вернулось"); }
  }

  function drawer(t, refresh) {
    const has = isHttp(t.src);
    let modalClose = () => {};
    const body = h("div", { class: "dr" }, [
      h("div", { class: "dr-head" }, [
        h("div", { class: "dr-art", style: { "--c": t.provider === "archive" ? "#3fd8ff" : has ? "#ffb703" : "#ff5470" } }, [h("i")]),
        h("div", {}, [h("div", { class: "dr-t", text: t.title }), h("div", { class: "dr-a", text: t.artist })])
      ]),
      h("table", { class: "info-tbl" }, [
        h("tr", {}, [h("td", { text: "Источник:" }), h("td", { text: t.provider === "archive" ? "archive.org (" + (t.external_id || "—") + ")" : has ? "прямая ссылка" : "ссылка не указана" })]),
        h("tr", {}, [h("td", { text: "Длительность:" }), h("td", { text: mmss(t.duration) })]),
        h("tr", {}, [h("td", { text: "Прослушиваний:" }), h("td", { text: String(t.plays) })]),
        h("tr", {}, [h("td", { text: "Отметок:" }), h("td", { text: String(t.likes) })]),
        h("tr", {}, [h("td", { text: "Добавил:" }), h("td", {}, [t.owner_p ? h("a", { href: "#/user/" + t.owner, text: fullName(t.owner_p) }) : "фонотека луга"])])
      ]),
      has ? h("p", { class: "small", style: { marginTop: "10px" } }, [h("a", { href: t.src, target: "_blank", rel: "noopener", text: "открыть поток в новой вкладке" })]) : h("p", { class: "small", style: { marginTop: "10px", color: "var(--danger)" }, text: "Запись без ссылки: вставь её через «Изменить» или удали строку." }),
      h("p", { class: "small muted", style: { marginTop: "8px", lineHeight: "1.6" }, text: "Прослушивание засчитывается после 30 секунд фактического звучания (или половины короткого трека), так что накрутить счётчик кнопкой play больше не выйдет." }),
      h("div", { class: "row", style: { marginTop: "12px" } }, [
        has ? h("button", { class: "btn pri", type: "button", onclick: () => Player.playTrack(t, visible()) }, [Icons.el("play"), " Слушать"]) : null,
        h("button", { class: "btn", type: "button", text: t.liked ? "В избранном" : "В избранное", onclick: e => { toggleLike(t, () => { e.target.textContent = t.liked ? "В избранном" : "В избранное"; refresh(); }); } }),
        t.owner === ME.id ? h("button", { class: "btn", type: "button", text: "Изменить", onclick: () => { modalClose(); editor(t, refresh); } }) : null,
        t.owner === ME.id ? h("button", { class: "btn dgr", type: "button", text: "Удалить", onclick: () => { modalClose(); removeTrack(t, refresh); } }) : null
      ])
    ]);
    modalClose = modal("Аудиозапись", body);
  }

  function visible() {
    let l = rows.slice();
    const q = (view.q || "").trim().toLowerCase();
    if (q) l = l.filter(t => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q));
    if (view.filter === "mine") l = l.filter(t => t.owner === ME.id);
    if (view.filter === "liked") l = l.filter(t => Player.liked.has(t.id));
    if (view.filter === "arc") l = l.filter(t => t.provider === "archive");
    if (view.filter === "system") l = l.filter(t => !t.owner);
    if (view.sort === "pop") l.sort((a, b) => b.plays - a.plays || b.likes - a.likes);
    else if (view.sort === "title") l.sort((a, b) => a.title.localeCompare(b.title, "ru"));
    else if (view.sort === "custom") { const o = order(); l.sort((a, b) => { const x = o.indexOf(a.id), y = o.indexOf(b.id); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y); }); }
    else l.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return l;
  }

  async function diag() {
    const out = [];
    out.push({ ok: (window.LUG_BUILD || "") === "r13", text: "сборка интерфейса: " + (window.LUG_BUILD || "НЕ ОПРЕДЕЛЕНА — страница из кэша, жми Ctrl+Shift+R") });
    let arc = true, amsg = "";
    try { const r = await fetch(ARC_SEARCH + "?q=mediatype:(audio)&rows=1&output=json"); if (!r.ok) { arc = false; amsg = "HTTP " + r.status; } }
    catch (e) { arc = false; amsg = String(e && e.message || e); }
    out.push({ ok: arc, text: arc ? "archive.org доступен — поиск, стриминг и настоящий спектр работают" : "archive.org из этой сети недоступен: " + amsg + " (прямые ссылки всё равно работают)" });
    const dead = rows.filter(t => !isHttp(t.src)).length;
    if (dead) out.push({ ok: false, text: "Записей без ссылки: " + dead + " — открой карточку и вставь ссылку или удали их" });
    return out;
  }

  async function page() {
    const main = el("main");
    main.innerHTML = "";
    bigCv = h("canvas", { class: "mu-big" });
    const search = h("input", { placeholder: "Поиск по названию и исполнителю", value: view.q || "", style: { flex: "1", minWidth: "150px" } });
    const sort = h("select", {}, [["new", "Сначала новые"], ["pop", "Популярные"], ["title", "По названию"], ["custom", "Мой порядок"]].map(([k, r]) => h("option", { value: k, text: r })));
    sort.value = view.sort;
    const addUrl = h("button", { class: "btn", type: "button" }, [Icons.el("plus"), " Ссылка на mp3"]);
    const addArc = h("button", { class: "btn pri", type: "button" }, [Icons.el("search"), " Найти на archive.org"]);
    const reloadBtn = h("button", { class: "btn sm", type: "button", text: "обновить" });
    const diagBox = h("div", { class: "mu-diag" });
    const tabs = h("div", { class: "tabs" });
    const undo = h("div", { class: "mu-undo" });
    const list = h("div", { class: "bx-body mu-list" });
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои аудиозаписи", h("span", { class: "r" }, [h("span", { class: "small muted", text: "ничего не храним — стримим с источников" })])]),
      tabs,
      h("div", { class: "bx-body" }, [bigCv, diagBox, h("div", { class: "row", style: { marginTop: "10px" } }, [search, sort, addUrl, addArc, reloadBtn]), undo]),
      list
    ]));
    const paintDiag = async () => {
      diagBox.innerHTML = "";
      let res = [];
      try { res = await diag(); } catch (e) { return; }
      const bad = res.filter(r => !r.ok);
      if (!bad.length) { diagBox.hidden = true; return; }
      diagBox.hidden = false;
      res.forEach(r => diagBox.append(h("div", { class: "mu-diag-line " + (r.ok ? "ok" : "bad") }, [h("i", { text: r.ok ? "✓" : "!" }), h("span", { text: r.text })])));
    };
    const refresh = () => paint();
    const paint = () => {
      const vis = visible();
      list.innerHTML = "";
      if (!vis.length) list.append(h("div", { class: "empty", text: rows.length ? "Ничего не нашлось — сбрось поиск или вкладку." : "Фонотека пуста. Найди музыку на archive.org или вставь прямую ссылку на mp3." }));
      vis.forEach((t, i) => {
        const active = Player.current && Player.current.id === t.id;
        const playing = active && Player.isPlaying();
        const has = isHttp(t.src);
        const playBtn = h("button", { class: "mu-play" + (playing ? " on" : "") + (has ? "" : " bad"), type: "button", title: has ? "Слушать" : "Нет ссылки" }, [Icons.el(has ? (playing ? "pause" : "play") : "help")]);
        playBtn.addEventListener("click", () => { if (!has) { drawer(t, paint); return; } if (playing) { Player.pause(); Store.set("lug-playing", "0"); } else Player.playTrack(t, vis); paint(); });
        const like = h("button", { class: "mu-like" + (t.liked ? " on" : ""), type: "button" }, [Icons.el("like"), " " + t.likes]);
        like.addEventListener("click", () => toggleLike(t, paint));
        const nameBtn = h("button", { class: "mu-name", type: "button", text: t.title });
        nameBtn.addEventListener("click", () => drawer(t, paint));
        const row = h("div", { class: "mu-row" + (active ? " active" : ""), "data-id": String(t.id), draggable: "true" }, [
          h("span", { class: "mu-grip", text: "=" }),
          playBtn,
          h("span", { class: "mu-n mono", text: String(i + 1) }),
          h("div", { class: "mu-meta" }, [nameBtn, h("div", { class: "mu-art", text: t.artist + (t.owner === ME.id ? " · твоя" : t.owner ? "" : " · фонотека") })]),
          h("span", { class: "mu-tag " + provCls(t), text: provOf(t) }),
          h("span", { class: "mu-dur mono", text: mmss(t.duration) }),
          h("span", { class: "mu-plays mono", title: "прослушиваний", text: t.plays }),
          like,
          t.owner === ME.id ? h("button", { class: "btn sm", type: "button", title: "Изменить", onclick: () => editor(t, paint) }, [Icons.el("edit")]) : null,
          t.owner === ME.id ? h("button", { class: "btn dgr sm", type: "button", title: "Удалить", onclick: () => removeTrack(t, paint) }, [Icons.el("trash")]) : null
        ]);
        row.addEventListener("dragstart", e => {
          if (view.sort !== "custom") { e.preventDefault(); toastOnce("drag", "Перетаскивание работает в сортировке «Мой порядок» — переключи её в списке выше", "warn"); return; }
          dragId = t.id; row.classList.add("drag");
        });
        row.addEventListener("dragend", () => { dragId = null; row.classList.remove("drag"); });
        row.addEventListener("dragover", e => { if (view.sort === "custom") { e.preventDefault(); row.classList.add("over"); } });
        row.addEventListener("dragleave", () => row.classList.remove("over"));
        row.addEventListener("drop", e => {
          e.preventDefault(); row.classList.remove("over");
          if (view.sort !== "custom" || dragId == null || dragId === t.id) return;
          const ids = visible().map(x => x.id);
          const from = ids.indexOf(dragId), to = ids.indexOf(t.id);
          ids.splice(to, 0, ids.splice(from, 1)[0]);
          setOrder(ids); paint();
        });
        list.append(row);
      });
      paintUndo(); Player.paint(); Player.paintQueue(); Icons.sweep(list);
    };
    const paintUndo = () => {
      undo.innerHTML = "";
      if (!undoBin) { undo.hidden = true; return; }
      undo.hidden = false;
      undo.append(h("span", { class: "small", text: "Удалено записей: " + undoBin.length }),
        h("button", { class: "btn sm", type: "button", text: "Вернуть", onclick: () => restoreUndo(paint) }),
        h("button", { class: "link-btn", type: "button", text: "забыть", onclick: () => { undoBin = null; paintUndo(); } }));
    };
    [["all", "Все"], ["arc", "Archive.org"], ["pop", "Популярные"], ["mine", "Мои"], ["liked", "Избранные"], ["system", "Фонотека луга"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === view.filter ? "on" : "", text: label, onclick: () => { view.filter = k; if (k === "pop") view.sort = "pop"; sort.value = view.sort; Store.setJson("lug-music-view", view); tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); paint(); } });
      tabs.append(b);
    });
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { view.q = search.value; Store.setJson("lug-music-view", view); paint(); }, 200); });
    sort.addEventListener("change", () => { view.sort = sort.value; if (view.sort === "custom" && !order().length) setOrder(rows.map(t => t.id)); Store.setJson("lug-music-view", view); paint(); });
    addUrl.addEventListener("click", () => addUrlModal(paint));
    addArc.addEventListener("click", () => archiveModal(paint));
    reloadBtn.addEventListener("click", async () => { try { rows = await fetchRows(); paint(); paintDiag(); toast("Список обновлён", "ok"); } catch (e) { fail(e); } });
    try { rows = await fetchRows(); } catch (e) { list.innerHTML = ""; list.append(h("div", { class: "empty", text: dbErr(e) })); return; }
    Player.show();
    Player.setQueue(visible().filter(t => isHttp(t.src)), Player.current ? Player.current.id : undefined);
    paint();
    paintDiag();
    paintBig(null);
    pageOff.push(Bus.on("tracks", () => { if (list.isConnected) paint(); }));
    pageOff.push(Bus.on("undo-music", paintUndo));
  }

  function leavePage() {
    pageOff.forEach(f => { try { f(); } catch (e) {} });
    pageOff = [];
    bigCv = null;
  }

  async function boot() {
    AudioBus.start();
    Player.build();
    Player.show();
    try {
      const last = int(Store.get("lug-last", "0"), 0);
      if (!last) return;
      const { data } = await SB.from("tracks").select("*").eq("id", last).maybeSingle();
      if (!data || !isHttp(data.src)) return;
      Player.current = data;
      Player.queue = [data];
      Player.index = 0;
      Player.paint();
      Player.paintQueue();
      if (Store.get("lug-playing", "0") === "1") {
        const go = () => { Player.playTrack(data); window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
        window.addEventListener("pointerdown", go, { once: true });
        window.addEventListener("keydown", go, { once: true });
      }
    } catch (e) {}
  }

  return { page, leavePage, boot, player: Player };
})();
