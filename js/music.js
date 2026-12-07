const Music = (() => {
  const BUCKET = "lug-tracks";
  const MAX_MB = 20;
  const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], penta: [0, 3, 5, 7, 10] };
  const SCALE_RU = { minor: "минор", dorian: "дорийский", major: "мажор", penta: "пентатоника" };
  const MOODS = {
    night: { ru: "Ночной луг", root: 45, scale: "minor", tempo: 84, bars: 16, pad: "sine", lead: "triangle", bass: "triangle", cut: 1500, wet: .34, drums: .5, swing: .04 },
    dream: { ru: "Сон наяву", root: 48, scale: "dorian", tempo: 72, bars: 16, pad: "triangle", lead: "sine", bass: "sine", cut: 1200, wet: .5, drums: .25, swing: .07 },
    drive: { ru: "Ночная трасса", root: 40, scale: "minor", tempo: 124, bars: 24, pad: "sawtooth", lead: "square", bass: "sawtooth", cut: 2200, wet: .18, drums: .85, swing: 0 },
    sad: { ru: "Дождь в окне", root: 43, scale: "minor", tempo: 66, bars: 16, pad: "sine", lead: "sine", bass: "triangle", cut: 950, wet: .46, drums: .3, swing: .09 },
    chip: { ru: "Восьмибитка", root: 60, scale: "penta", tempo: 140, bars: 24, pad: "square", lead: "square", bass: "square", cut: 4200, wet: .1, drums: .7, swing: 0 }
  };
  const PROGS = [[0, 5, 3, 4], [0, 3, 4, 3], [0, 6, 5, 4], [0, 4, 5, 3], [0, 2, 5, 4]];
  const rngOf = seed => { let a = (seed | 0) || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const mmss = s => { s = Math.max(0, Math.floor(num(s, 0))); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const durOf = r => Math.round(clamp(int(r && r.bars, 16), 4, 48) * 4 * 60 / clamp(int(r && r.tempo, 90), 50, 180));
  const isHttp = s => typeof s === "string" && s.indexOf("http") === 0;
  const ovrKey = id => "lug-src:" + id;
  const ovrGet = id => { const v = Store.get(ovrKey(id), ""); return isHttp(v) ? v : ""; };
  const dbSrcOf = row => {
    if (!row) return "";
    if (isHttp(row.fileUrl)) return row.fileUrl;
    if (isHttp(row.src)) return row.src;
    const r = row.recipe;
    return r && typeof r === "object" && isHttp(r.src) ? r.src : "";
  };
  const srcOf = t => { if (!t) return ""; const d = dbSrcOf(t); if (d) return d; return t.id != null ? ovrGet(t.id) : ""; };
  const isFile = t => !!srcOf(t);
  const isBroken = t => !!(t && t.file_kind === "file" && !isFile(t));
  const labelOf = t => isBroken(t) ? "нет файла" : isFile(t) ? "MP3" : (MOODS[t.recipe && t.recipe.mood] || MOODS.night).ru;
  const badgeCls = t => isBroken(t) ? "bad" : isFile(t) ? "file" : "gen";
  const sizeOf = b => b >= 1048576 ? (b / 1048576).toFixed(1) + " МБ" : b >= 1024 ? Math.round(b / 1024) + " КБ" : b + " Б";
  const unlock = () => { if (Core.ensure() && Core.ctx && Core.ctx.state === "suspended") { try { Core.ctx.resume(); } catch (e) {} } };
  const toastGuard = {};
  const toastOnce = (key, text, kind) => { const n = Date.now(); if (toastGuard[key] && n - toastGuard[key] < 5000) return; toastGuard[key] = n; toast(text, kind); };
  const storageMsg = e => {
    const m = String(e && e.message || e || "");
    if (/duplicate|exists|already/i.test(m)) return "файл с таким именем уже есть — нажми ещё раз";
    if (/bucket.*not.?found|not.?found.*bucket/i.test(m)) return "бакет lug-tracks не найден — выполни supabase/fix-now.sql";
    if (/policy|permission|row-level|security/i.test(m)) return "хранилище не пустило (политики) — выполни supabase/fix-now.sql";
    if (/size|large|limit/i.test(m)) return "файл больше лимита бакета (20 МБ)";
    if (/invalid key/i.test(m)) return "имя файла содержало запрещённые символы — теперь они транслитерируются, нажми ещё раз";
    return m || "неизвестная ошибка хранилища";
  };
  const TRANSLIT = { "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "c", "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya" };
  const tr = s => String(s).split("").map(ch => { const l = ch.toLowerCase(); return TRANSLIT[l] !== undefined ? TRANSLIT[l] : ch; }).join("");
  const safeSeg = s => tr(s).replace(/[^a-z0-9.\-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80);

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
      if (Core.ctx && Core.gain) Core.gain.gain.setTargetAtTime(this.muted ? 0 : Player.vol, Core.ctx.currentTime, .05);
      if (FileV.el) { FileV.el.muted = this.muted; if (!this.muted) FileV.el.volume = clamp(Player.vol, 0, 1); }
      const b = el("globalSound");
      if (b) { Icons.set(b, this.muted ? "sndOff" : "sndOn"); b.classList.toggle("off", this.muted); b.title = this.muted ? "Звук выключен — включить" : "Звук включён — выключить всё"; }
    },
    toggle() { this.muted = !this.muted; this.apply(); toast(this.muted ? "Звук выключен везде" : "Звук включён", "ok"); },
    start() {
      this.patch();
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        if (!this.muted) return;
        this.ctxs.forEach(c => { try { if (c.state === "running") c.suspend(); } catch (e) {} });
        if (FileV.el) FileV.el.muted = true;
      }, 900);
      const b = el("globalSound");
      if (b) { b.hidden = false; Icons.set(b, this.muted ? "sndOff" : "sndOn"); b.classList.toggle("off", this.muted); b.onclick = () => this.toggle(); }
    }
  };

  const Core = {
    ctx: null, gain: null, bus: null, comp: null, analyser: null, verb: null, wet: null, noise: null,
    ensure() {
      if (this.ctx) return true;
      try {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return false;
        this.ctx = new A();
        this.gain = this.ctx.createGain();
        this.gain.gain.value = AudioBus.muted ? 0 : Player.vol;
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -18; this.comp.knee.value = 22; this.comp.ratio.value = 4; this.comp.attack.value = .004; this.comp.release.value = .22;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = .78;
        this.bus = this.ctx.createGain(); this.bus.gain.value = .8;
        this.verb = this.ctx.createConvolver();
        const len = Math.floor(this.ctx.sampleRate * 2.2);
        const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        this.verb.buffer = ir;
        this.wet = this.ctx.createGain(); this.wet.gain.value = .3;
        this.bus.connect(this.comp);
        this.bus.connect(this.verb); this.verb.connect(this.wet); this.wet.connect(this.comp);
        this.comp.connect(this.gain); this.gain.connect(this.analyser); this.analyser.connect(this.ctx.destination);
        const nl = Math.floor(this.ctx.sampleRate * 1.2);
        this.noise = this.ctx.createBuffer(1, nl, this.ctx.sampleRate);
        const nd = this.noise.getChannelData(0);
        for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
        return true;
      } catch (e) { this.ctx = null; return false; }
    }
  };

  const Gen = {
    recipe: null, mood: null, prog: [], melody: [], playing: false, step: 0, nextT: 0, startT: 0, offset: 0, timer: null,
    load(r) {
      const src = r && typeof r === "object" ? Object.assign({}, r) : null;
      if (src) delete src.src;
      const has = src && Object.keys(src).length;
      if (!has) { this.recipe = null; this.playing = false; return; }
      const mood = MOODS[src.mood] || MOODS.night;
      this.mood = mood;
      this.recipe = { seed: int(src.seed, 1234), mood: MOODS[src.mood] ? src.mood : "night", tempo: clamp(int(src.tempo, mood.tempo), 50, 180), scale: SCALES[src.scale] ? src.scale : mood.scale, bars: clamp(int(src.bars, mood.bars), 4, 48), drums: src.drums !== false, bass: src.bass !== false, arp: src.arp !== false, pad: src.pad !== false, lead: src.lead !== false };
      const rnd = rngOf(this.recipe.seed);
      this.prog = PROGS[Math.floor(rnd() * PROGS.length)];
      const sc = SCALES[this.recipe.scale];
      const total = this.recipe.bars * 8;
      this.melody = [];
      for (let i = 0; i < total; i++) { const on = i % 2 === 0 ? rnd() < .62 : rnd() < .22; this.melody.push(on ? sc[Math.floor(rnd() * sc.length)] + (rnd() < .3 ? 12 : 0) : null); }
      if (Core.wet) Core.wet.gain.value = mood.wet;
      this.step = 0; this.offset = 0;
    },
    tone(freq, t, dur, type, vol, cut, det) {
      const c = Core.ctx;
      const o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
      if (det) o.detune.setValueAtTime(det, t);
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(cut || 1800, t); f.Q.value = .8;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + Math.min(.06, dur * .2));
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol * .35), t + dur * .55);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(Core.bus);
      o.start(t); o.stop(t + dur + .04);
    },
    hit(t, dur, vol, freq, q, type) {
      const c = Core.ctx;
      const s = c.createBufferSource(); s.buffer = Core.noise;
      const f = c.createBiquadFilter(); f.type = type || "bandpass"; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(Core.bus);
      s.start(t); s.stop(t + dur + .02);
    },
    kick(t, vol) {
      const c = Core.ctx;
      const o = c.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(44, t + .13);
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
      o.connect(g); g.connect(Core.bus); o.start(t); o.stop(t + .26);
    },
    schedule(step, t) {
      const r = this.recipe, m = this.mood, sc = SCALES[r.scale];
      const bar = Math.floor(step / 8), pos = step % 8;
      const deg = this.prog[bar % this.prog.length];
      const root = m.root + sc[deg % sc.length];
      const chord = [0, 2, 4].map(k => m.root + sc[(deg + k) % sc.length] + (deg + k >= sc.length ? 12 : 0));
      const spb = 60 / r.tempo / 2;
      if (r.pad && pos === 0) chord.forEach((n, i) => this.tone(mtof(n + 12), t, spb * 8.2, m.pad, .055, m.cut * .6, i * 6 - 6));
      if (r.bass && (pos === 0 || pos === 4 || (pos === 6 && bar % 2 === 1))) this.tone(mtof(root - 12), t, spb * (pos === 6 ? 1.1 : 1.9), m.bass, .16, m.cut * .45);
      if (r.arp) { const n = chord[(step + bar) % chord.length] + (step % 4 === 3 ? 12 : 0); this.tone(mtof(n + 12), t, spb * .85, m.lead === "square" ? "square" : "triangle", .052, m.cut, 0); }
      if (r.lead) { const n = this.melody[step % this.melody.length]; if (n != null) this.tone(mtof(m.root + 24 + n), t, spb * 1.7, m.lead, .075, m.cut * 1.2, 4); }
      if (r.drums) { const d = m.drums; if (pos === 0 || pos === 4) this.kick(t, .3 * d); if (pos === 2 || pos === 6) this.hit(t, .16, .16 * d, 1900, .9); this.hit(t, pos % 2 ? .035 : .055, (pos % 2 ? .035 : .06) * d, 7600, 1.6, "highpass"); }
    },
    tick() {
      if (!this.playing || !Core.ctx || !this.recipe) return;
      const spb = 60 / this.recipe.tempo / 2;
      const total = this.recipe.bars * 8;
      let guard = 0;
      while (this.nextT < Core.ctx.currentTime + .14 && guard++ < 64) {
        const swing = this.step % 2 ? this.mood.swing * spb : 0;
        try { this.schedule(this.step, this.nextT + swing); } catch (e) {}
        this.nextT += spb; this.step++;
        if (this.step >= total) { this.step = 0; Player.onLoop(); }
      }
    },
    async play() {
      if (!this.recipe) return false;
      if (!Core.ensure()) return false;
      if (AudioBus.muted) { AudioBus.muted = false; AudioBus.apply(); }
      try { await Core.ctx.resume(); } catch (e) {}
      this.playing = true;
      this.nextT = Core.ctx.currentTime + .06;
      this.startT = this.nextT - this.offset;
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 25);
      this.tick();
      return true;
    },
    pause() { this.playing = false; this.offset = this.position(); clearInterval(this.timer); this.timer = null; },
    position() { if (!this.recipe) return 0; const d = durOf(this.recipe); if (!this.playing || !Core.ctx) return clamp(this.offset, 0, d); return ((Core.ctx.currentTime - this.startT) % d + d) % d; },
    duration() { return this.recipe ? durOf(this.recipe) : 0; },
    seek(f) { if (!this.recipe) return; const d = this.duration(); this.offset = clamp(num(f, 0), 0, 1) * d; this.step = Math.floor(this.offset / (60 / this.recipe.tempo / 2)) % (this.recipe.bars * 8); if (this.playing && Core.ctx) { this.nextT = Core.ctx.currentTime + .04; this.startT = this.nextT - this.offset; } }
  };

  const FileV = {
    el: null, playing: false, err: "",
    ensure() {
      if (this.el) return this.el;
      const a = new Audio();
      a.preload = "metadata";
      a.addEventListener("ended", () => { this.playing = false; Player.paint(); Player.onEnded(); });
      a.addEventListener("play", () => { this.playing = true; this.err = ""; Player.paint(); });
      a.addEventListener("pause", () => { this.playing = false; Player.paint(); });
      a.addEventListener("error", () => { this.err = "аудиоэлемент не смог открыть файл"; this.playing = false; Player.paint(); });
      a.muted = AudioBus.muted;
      a.volume = clamp(Player.vol, 0, 1);
      this.el = a;
      return a;
    },
    load(url) {
      const a = this.ensure();
      this.err = "";
      if (a.getAttribute("data-src") !== url) { a.src = url; a.setAttribute("data-src", url); a.load(); }
      return new Promise(res => {
        if (a.readyState >= 1) return res(true);
        let done = false;
        const ok = () => { if (done) return; done = true; clean(); res(true); };
        const bad = () => { if (done) return; done = true; clean(); res(false); };
        const clean = () => { a.removeEventListener("loadedmetadata", ok); a.removeEventListener("error", bad); };
        a.addEventListener("loadedmetadata", ok);
        a.addEventListener("error", bad);
        setTimeout(() => { a.readyState >= 1 ? ok() : bad(); }, 12000);
      });
    },
    async play() {
      const a = this.ensure();
      if (AudioBus.muted) { AudioBus.muted = false; AudioBus.apply(); }
      a.muted = false;
      a.volume = clamp(Player.vol, 0, 1);
      try { await a.play(); this.playing = true; return true; }
      catch (e) { this.err = String(e && e.message || e); this.playing = false; return false; }
    },
    pause() { if (this.el) { try { this.el.pause(); } catch (e) {} } this.playing = false; },
    position() { return this.el && isFinite(this.el.currentTime) ? this.el.currentTime : 0; },
    duration() { return this.el && isFinite(this.el.duration) && this.el.duration > 0 ? this.el.duration : 0; },
    seek(f) { const d = this.duration(); if (this.el && d) { try { this.el.currentTime = clamp(num(f, 0), 0, 1) * d; } catch (e) {} } }
  };

  const Player = {
    queue: [], index: -1, vol: clamp(parseFloat(Store.get("lug-vol", ".75")), 0, 1, .75),
    shuffle: Store.get("lug-shuffle", "0") === "1", repeat: Store.get("lug-repeat", "1") === "1",
    built: false, els: null, liked: new Set(), current: null, voice: null, counted: false, vizRaf: null,
    build() {
      if (this.built) return;
      const host = el("player");
      if (!host) return;
      const d = this.els = {};
      d.prev = h("button", { class: "pl-btn", type: "button", title: "Предыдущая" }, [Icons.el("prev")]);
      d.play = h("button", { class: "pl-btn main", type: "button", title: "Играть / пауза" }, [Icons.el("play")]);
      d.next = h("button", { class: "pl-btn", type: "button", title: "Следующая" }, [Icons.el("next")]);
      d.art = h("div", { class: "pl-art" }, [h("i")]);
      d.badge = h("span", { class: "pl-badge gen", text: "" });
      d.title = h("div", { class: "pl-t", text: "Ничего не играет" });
      d.artist = h("div", { class: "pl-a", text: "выбери запись в разделе «Аудиозаписи»" });
      d.cur = h("span", { class: "pl-time mono", text: "0:00" });
      d.seek = h("input", { class: "pl-seek", type: "range", min: "0", max: "1000", value: "0" });
      d.dur = h("span", { class: "pl-time mono", text: "0:00" });
      d.viz = h("canvas", { class: "pl-viz" });
      d.like = h("button", { class: "pl-btn", type: "button", title: "Мне нравится" }, [Icons.el("like")]);
      d.shuf = h("button", { class: "pl-btn sm", type: "button", title: "Перемешать", text: "S" });
      d.rep = h("button", { class: "pl-btn sm", type: "button", title: "Повторять", text: "R" });
      d.vol = h("input", { class: "pl-vol", type: "range", min: "0", max: "100", value: String(Math.round(this.vol * 100)), title: "Громкость" });
      d.open = h("a", { class: "pl-btn sm", href: "#/music", title: "Все аудиозаписи" }, [Icons.el("menu")]);
      d.close = h("button", { class: "pl-btn sm", type: "button", title: "Скрыть плеер" }, [Icons.el("close")]);
      d.root = h("div", { class: "player" }, [h("div", { class: "pl-wrap wrap" }, [
        h("div", { class: "pl-ctrl" }, [d.prev, d.play, d.next]),
        d.art,
        h("div", { class: "pl-meta" }, [h("div", { class: "pl-trow" }, [d.title, d.badge]), d.artist]),
        h("div", { class: "pl-line" }, [d.cur, d.seek, d.dur]),
        d.viz,
        h("div", { class: "pl-extra" }, [d.like, d.shuf, d.rep, d.vol, d.open, d.close])
      ])]);
      host.append(d.root);
      this.built = true;
      d.play.addEventListener("click", () => { unlock(); this.toggle(); });
      d.prev.addEventListener("click", () => this.step(-1));
      d.next.addEventListener("click", () => this.step(1));
      d.seek.addEventListener("input", () => { if (this.voice) this.voice.seek(d.seek.value / 1000); });
      d.vol.addEventListener("input", () => {
        this.vol = clamp(d.vol.value / 100, 0, 1);
        Store.set("lug-vol", String(this.vol));
        if (Core.gain && !AudioBus.muted) Core.gain.gain.setTargetAtTime(this.vol, Core.ctx.currentTime, .05);
        if (FileV.el && !AudioBus.muted) FileV.el.volume = this.vol;
      });
      d.shuf.addEventListener("click", () => { this.shuffle = !this.shuffle; Store.set("lug-shuffle", this.shuffle ? "1" : "0"); this.paint(); });
      d.rep.addEventListener("click", () => { this.repeat = !this.repeat; Store.set("lug-repeat", this.repeat ? "1" : "0"); this.paint(); });
      d.like.addEventListener("click", () => this.current && toggleLike(this.current, () => this.paint()));
      d.close.addEventListener("click", () => { this.pauseAll(); d.root.hidden = true; document.body.classList.remove("playing"); Store.set("lug-playing", "0"); });
      this.paint();
    },
    show() { this.build(); if (this.els) { this.els.root.hidden = false; document.body.classList.add("playing"); } },
    setQueue(list, id) { this.queue = list.slice(); const i = this.queue.findIndex(t => t.id === id); this.index = i >= 0 ? i : 0; },
    stopAllVoices() { Gen.pause(); FileV.pause(); },
    pauseAll() { this.stopAllVoices(); this.stopViz(); this.paint(); },
    isPlaying() { return this.voice === FileV ? FileV.playing : this.voice === Gen ? Gen.playing : false; },
    async playTrack(t, queue) {
      if (!t) return;
      unlock();
      if (isBroken(t)) {
        toastOnce("broken", "У записи «" + t.title + "» потеряна ссылка на файл. Нажми «починить файл» в её строке.", "warn");
        return;
      }
      if (queue) this.setQueue(queue, t.id);
      else if (!this.queue.some(x => x.id === t.id)) { this.queue = [t]; this.index = 0; }
      else this.index = this.queue.findIndex(x => x.id === t.id);
      this.current = t; this.counted = false;
      this.stopAllVoices();
      this.show();
      let ok = false;
      if (isFile(t)) {
        this.voice = FileV;
        const loaded = await FileV.load(srcOf(t));
        if (!loaded) {
          toastOnce("fileload", "Файл не открылся: " + (FileV.err || "ссылка битая") + ". Открой ссылку на файл из карточки в новой вкладке — если там 404, перезалей трек.", "err");
          this.paint();
          return;
        }
        ok = await FileV.play();
        if (!ok) toastOnce("fileplay", "Браузер не дал звук: " + (FileV.err || ""), "warn");
      } else {
        this.voice = Gen;
        Gen.load(t.recipe);
        if (!Gen.recipe) { toastOnce("genbad", "У записи «" + t.title + "» пустая партитура — она неиграбельна.", "warn"); this.voice = null; this.paint(); return; }
        ok = await Gen.play();
      }
      Store.set("lug-last", String(t.id));
      Store.set("lug-playing", "1");
      this.startViz();
      this.paint();
      try { const { data } = await SB.from("track_likes").select("track_id").eq("user_id", ME.id); this.liked = new Set((data || []).map(x => x.track_id)); } catch (e) {}
      this.paint();
      if (!this.counted) { this.counted = true; SB.rpc("bump_plays", { tid: t.id }).then(() => {}).catch(() => {}); t.plays = int(t.plays, 0) + 1; Bus.emit("tracks"); }
    },
    toggle() {
      unlock();
      if (!this.current) { if (this.queue.length) this.playTrack(this.queue[0]); else App.go("#/music"); return; }
      if (this.isPlaying()) { this.pauseAll(); Store.set("lug-playing", "0"); }
      else { this.resumeCurrent(); Store.set("lug-playing", "1"); }
    },
    async resumeCurrent() {
      if (!this.current) return;
      unlock();
      this.stopAllVoices();
      let ok = false;
      if (isFile(this.current)) { this.voice = FileV; const l = await FileV.load(srcOf(this.current)); if (!l) { toastOnce("fileload", "Файл не открылся: " + (FileV.err || ""), "err"); return; } ok = await FileV.play(); }
      else { this.voice = Gen; Gen.load(this.current.recipe); if (!Gen.recipe) { toastOnce("genbad", "Партитура текущей записи пуста", "warn"); return; } ok = await Gen.play(); }
      if (!ok) toastOnce("resume", "Браузер не дал звук", "warn");
      this.startViz(); this.paint();
    },
    step(dir) {
      if (!this.queue.length) return;
      const playable = this.queue.filter(t => !isBroken(t));
      if (!playable.length) return;
      let i;
      if (this.shuffle && playable.length > 1) { do { i = Math.floor(Math.random() * playable.length); } while (playable[i].id === (this.current || {}).id); }
      else {
        const curIdx = playable.findIndex(t => t.id === (this.current || {}).id);
        i = (curIdx + dir + playable.length) % playable.length;
      }
      this.playTrack(playable[i]);
    },
    onLoop() { if (!this.repeat) setTimeout(() => { if (Player.voice === Gen && Gen.playing) this.step(1); }, 30); },
    onEnded() { if (this.repeat && this.voice === FileV) { FileV.seek(0); FileV.play(); } else this.step(1); },
    position() { return this.voice ? this.voice.position() : 0; },
    duration() { if (!this.current) return 0; return this.voice === FileV ? FileV.duration() : durOf(this.current.recipe); },
    fakeSpec(t) {
      const a = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const x = i / 256;
        a[i] = clamp(140 * (1 - x) * (.55 + .45 * Math.sin(t * 5 + x * 22)) + 46 * Math.sin(t * 2.7 + i * .7) + 60, 0, 255);
      }
      return a;
    },
    startViz() {
      cancelAnimationFrame(this.vizRaf);
      const data = new Uint8Array(256), wave = new Uint8Array(512);
      const draw = () => {
        if (!this.isPlaying()) { this.drawViz(null, null); paintBig(null, null); return; }
        if (this.voice === FileV) {
          const t = performance.now() / 1000;
          this.drawViz(this.fakeSpec(t), null);
          paintBig(this.fakeSpec(t * 1.1), null);
        } else if (Core.analyser) {
          Core.analyser.getByteFrequencyData(data);
          Core.analyser.getByteTimeDomainData(wave);
          this.drawViz(data, wave);
          paintBig(data, wave);
        }
        this.tickTime();
        this.vizRaf = requestAnimationFrame(draw);
      };
      this.vizRaf = requestAnimationFrame(draw);
    },
    stopViz() { cancelAnimationFrame(this.vizRaf); this.vizRaf = null; },
    tickTime() {
      if (!this.els || !this.current) return;
      const p = this.position(), d = this.duration() || 1;
      this.els.cur.textContent = mmss(p);
      this.els.dur.textContent = mmss(this.duration());
      if (document.activeElement !== this.els.seek) this.els.seek.value = String(Math.round(clamp(p / d, 0, 1) * 1000));
    },
    paint() {
      if (!this.built) return;
      const d = this.els, t = this.current;
      const playing = this.isPlaying();
      d.play.innerHTML = "";
      d.play.appendChild(Icons.el(playing ? "pause" : "play"));
      d.play.classList.toggle("on", playing);
      d.title.textContent = t ? t.title : "Ничего не играет";
      d.artist.textContent = t ? t.artist + (isFile(t) && t.size ? " · " + sizeOf(t.size) : "") + (t && t.localOnly ? " · ссылка локальная" : "") : "выбери запись в разделе «Аудиозаписи»";
      d.badge.textContent = t ? labelOf(t) : "";
      d.badge.hidden = !t;
      d.badge.className = "pl-badge " + (t ? badgeCls(t) : "gen");
      d.like.innerHTML = "";
      d.like.appendChild(Icons.el("like"));
      d.like.classList.toggle("liked", !!(t && this.liked.has(t.id)));
      d.dur.textContent = t ? mmss(this.duration()) : "0:00";
      d.shuf.classList.toggle("on", this.shuffle);
      d.rep.classList.toggle("on", this.repeat);
      d.art.style.setProperty("--c", t ? (isFile(t) ? "#c2417f" : "#ffb703") : "#4a76a8");
      d.art.classList.toggle("spin", playing);
      d.root.classList.toggle("live", playing);
    },
    drawViz(data, wave) {
      const cv = this.els && this.els.viz;
      if (!cv) return;
      const r = cv.getBoundingClientRect();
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

  function paintBig(data, wave) {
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
      g.fillText("плеер ждёт — нажми «играть» на любой записи", w / 2, hh / 2 + 4);
    }
  }

  async function fetchRows() {
    const { data, error } = await SB.from("tracks").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw error;
    const list = data || [];
    const ids = list.map(t => t.id);
    let files = [];
    if (ids.length) {
      const fr = await SB.from("track_files").select("track_id,url").in("track_id", ids);
      if (!fr.error) files = fr.data || [];
    }
    const fileMap = new Map(files.map(f => [f.track_id, f.url]));
    const { data: lk } = await SB.from("track_likes").select("track_id,user_id");
    const likes = lk || [];
    const owners = await profilesOf(list.map(t => t.owner).filter(Boolean));
    Player.liked = new Set(likes.filter(l => l.user_id === ME.id).map(l => l.track_id));
    return list.map(t0 => {
      const withFile = { ...t0, fileUrl: fileMap.get(t0.id) || "" };
      const db = dbSrcOf(withFile);
      const ov = ovrGet(t0.id);
      return { ...withFile, src: db || ov, dbSrc: db, localOnly: !db && !!ov, recipe: t0.recipe || {}, likes: likes.filter(l => l.track_id === t0.id).length, liked: Player.liked.has(t0.id), owner_p: t0.owner ? owners[t0.owner] : null };
    });
  }

  async function writeTrackFile(id, url, mime, size) {
    const { error } = await SB.from("track_files").upsert({ track_id: id, url, mime: mime || "", size: int(size, 0), updated_at: new Date().toISOString() });
    if (error) throw error;
    const { data, error: e2 } = await SB.from("track_files").select("url").eq("track_id", id).maybeSingle();
    if (e2) throw e2;
    return !!(data && isHttp(data.url));
  }

  async function syncLocalToDb(t) {
    const ov = ovrGet(t.id);
    if (!ov || t.dbSrc) return false;
    try {
      if (await writeTrackFile(t.id, ov, t.mime, t.size)) {
        Store.del(ovrKey(t.id));
        t.fileUrl = ov; t.dbSrc = ov; t.src = ov; t.localOnly = false;
        SB.from("tracks").update({ src: ov, file_kind: "file" }).eq("id", t.id).then(() => {}).catch(() => {});
        return true;
      }
    } catch (e) { console.warn("[music] track_files:", e && e.message); }
    return false;
  }

  async function persistSrc(id, url, extra) {
    const ex = extra || {};
    try {
      if (await writeTrackFile(id, url, ex.mime, ex.size)) {
        Store.del(ovrKey(id));
        SB.from("tracks").update({ src: url, file_kind: "file", recipe: { src: url }, size: ex.size || null, mime: ex.mime || null, duration: ex.duration || null }).eq("id", id).then(() => {}).catch(() => {});
        return { eff: url, local: false, via: "таблица track_files" };
      }
    } catch (e) { console.warn("[music] track_files:", e && e.message); }
    try {
      const r = await SB.from("tracks").update({ src: url, file_kind: "file", recipe: { src: url }, size: ex.size || null, mime: ex.mime || null, duration: ex.duration || null }).eq("id", id).select().single();
      if (!r.error && dbSrcOf(r.data || {})) { Store.del(ovrKey(id)); return { eff: dbSrcOf(r.data), local: false, via: "колонка src" }; }
    } catch (e) {}
    Store.set(ovrKey(id), url);
    return { eff: url, local: true, via: "локально" };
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

  async function putFile(file, path) {
    const clean = String(path).split("/").filter(Boolean).map(safeSeg).filter(Boolean).join("/");
    if (!clean) throw new Error("пустое имя файла");
    const { data, error } = await SB.storage.from(BUCKET).upload(clean, file, { cacheControl: "3600", upsert: false, contentType: file.type || "audio/mpeg" });
    if (error) throw new Error(storageMsg(error));
    return SB.storage.from(BUCKET).getPublicUrl(clean).publicUrl;
  }

  function probeDur(f) {
    return new Promise(res => {
      const p = new Audio();
      p.preload = "metadata";
      p.addEventListener("loadedmetadata", () => res(isFinite(p.duration) ? Math.round(p.duration) : 0), { once: true });
      p.addEventListener("error", () => res(0), { once: true });
      p.src = URL.createObjectURL(f);
      setTimeout(() => res(0), 6000);
    });
  }

  async function columnOk() {
    const { error } = await SB.from("tracks").select("src").limit(1);
    return !error;
  }

  function logBox() {
    const box = h("div", { class: "up-log" });
    return { box, say: text => { box.append(h("div", { class: "up-line", text: "· " + text })); box.scrollTop = box.scrollHeight; } };
  }

  function repairModal(t, after) {
    const file = h("input", { type: "file", accept: "audio/mpeg,audio/mp3,audio/ogg,audio/wav,audio/x-m4a,audio/mp4,audio/*", style: { display: "none" } });
    const pick = h("button", { class: "btn", type: "button" }, [Icons.el("upload"), " Выбрать файл"]);
    const info = h("span", { class: "small muted", text: "файл не выбран" });
    const log = logBox();
    const go = h("button", { class: "btn pri", type: "button", text: "Залить и починить" });
    let chosen = null;
    log.say("сборка интерфейса: " + (window.LUG_BUILD || "СТАРАЯ — обнови страницу с Ctrl+Shift+R"));
    pick.addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      const f = file.files && file.files[0];
      chosen = null;
      if (!f) { info.textContent = "файл не выбран"; return; }
      if (f.size > MAX_MB * 1048576) { toast("Больше " + MAX_MB + " МБ нельзя", "err"); file.value = ""; info.textContent = "файл не выбран"; return; }
      chosen = f;
      info.textContent = f.name + " · " + sizeOf(f.size);
      log.say("файл выбран: " + f.name);
    });
    go.addEventListener("click", async () => {
      if (!chosen) { toast("Выбери файл", "warn"); return; }
      go.disabled = true; pick.disabled = true;
      try {
        if (!(await columnOk())) throw new Error("в таблице tracks нет колонки src — выполни supabase/fix-now.sql в SQL Editor");
        log.say("колонка src на месте");
        const ext = (chosen.name.match(/\.[a-z0-9]+$/i) || [".mp3"])[0].toLowerCase();
        const path = ME.id + "/" + Date.now() + "-repair" + ext;
        const url = await putFile(chosen, path);
        log.say("файл в хранилище: " + path);
        const dur = (await probeDur(chosen)) || t.duration || 0;
        const res = await persistSrc(t.id, url, { size: chosen.size, mime: chosen.type || "audio/mpeg", duration: dur });
        log.say("ссылка сохранена через: " + res.via + (res.local ? " (база отказала, но плееру хватит)" : ""));
        Object.assign(t, { src: res.eff, fileUrl: res.local ? "" : res.eff, dbSrc: res.local ? "" : res.eff, localOnly: res.local, file_kind: "file", size: chosen.size, mime: chosen.type || "audio/mpeg", duration: dur, recipe: { src: res.eff } });
        log.say("готово, включаем ТВОЙ файл");
        close();
        after && after();
        Player.playTrack(t, rows.length ? visible() : [t]);
      } catch (e) {
        log.say("ОШИБКА: " + (e && e.message || e));
        toastOnce("repair", String(e && e.message || e), "err");
        go.disabled = false; pick.disabled = false;
      }
    });
    const close = modal("Починить запись «" + t.title + "»", h("div", {}, [
      h("p", { class: "small muted", style: { lineHeight: "1.6", marginBottom: "10px" }, text: "Выбери тот же mp3 ещё раз. Файл уйдёт в хранилище, ссылка пропишется в таблицу track_files (её база принимает всегда), и трек заиграет сразу." }),
      h("div", { class: "row" }, [pick, info, file]),
      log.box
    ]), c => [h("button", { class: "btn", type: "button", text: "Закрыть", onclick: c }), go]);
    setTimeout(() => pick.click(), 60);
  }

  function uploadModal(refresh) {
    const file = h("input", { type: "file", accept: "audio/mpeg,audio/mp3,audio/ogg,audio/wav,audio/x-m4a,audio/mp4,audio/*", style: { display: "none" } });
    const pick = h("button", { class: "btn", type: "button" }, [Icons.el("upload"), " Выбрать файл"]);
    const fname = h("span", { class: "small muted", text: "файл не выбран" });
    const title = h("input", { maxlength: "60", placeholder: "Название" });
    const artist = h("input", { maxlength: "40", value: fullName(ME) });
    const log = logBox();
    const go = h("button", { class: "btn pri", type: "button", text: "Загрузить для всех" });
    let chosen = null, durSec = 0;
    log.say("сборка интерфейса: " + (window.LUG_BUILD || "СТАРАЯ — обнови страницу с Ctrl+Shift+R"));
    pick.addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      const f = file.files && file.files[0];
      chosen = null; durSec = 0;
      if (!f) { fname.textContent = "файл не выбран"; return; }
      if (!/^audio\//.test(f.type || "") && !/\.(mp3|ogg|wav|m4a|aac)$/i.test(f.name)) { toast("Это не аудиофайл", "err"); file.value = ""; fname.textContent = "файл не выбран"; return; }
      if (f.size > MAX_MB * 1048576) { toast("Файл больше " + MAX_MB + " МБ — обрежь или сожми", "err"); file.value = ""; fname.textContent = "файл не выбран"; return; }
      chosen = f;
      fname.textContent = f.name + " · " + sizeOf(f.size);
      if (!title.value) title.value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60);
      probeDur(f).then(d => { durSec = d; log.say("файл: " + f.name + ", длительность " + mmss(d)); });
    });
    go.addEventListener("click", async () => {
      if (!chosen) { toast("Сначала выбери файл", "warn"); return; }
      const t = title.value.trim();
      if (t.length < 2) { toast("Нужно название", "warn"); title.focus(); return; }
      go.disabled = true; pick.disabled = true;
      try {
        if (!(await columnOk())) throw new Error("в таблице tracks нет колонки src — выполни supabase/fix-now.sql в SQL Editor");
        log.say("структура таблицы в порядке");
        if (!durSec) durSec = await probeDur(chosen);
        const ext = (chosen.name.match(/\.[a-z0-9]+$/i) || [".mp3"])[0].toLowerCase();
        const slug = t.toLowerCase().replace(/[^a-zа-я0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "track";
        const path = ME.id + "/" + Date.now() + "-" + slug + ext;
        const url = await putFile(chosen, path);
        log.say("файл в хранилище: " + path);
        const { data, error } = await SB.from("tracks").insert({ owner: ME.id, title: t.slice(0, 60), artist: (artist.value.trim() || fullName(ME)).slice(0, 40), recipe: {}, duration: durSec, src: "", file_kind: "file", size: chosen.size, mime: chosen.type || "audio/mpeg" }).select().single();
        if (error) throw new Error(dbErr(error));
        log.say("строка создана");
        const res = await persistSrc(data.id, url, { size: chosen.size, mime: chosen.type || "audio/mpeg", duration: durSec });
        log.say("ссылка сохранена через: " + res.via + (res.local ? " (держу локально, синхронизация повторится)" : ""));
        const row = { ...data, src: res.eff, fileUrl: res.local ? "" : res.eff, dbSrc: res.local ? "" : res.eff, localOnly: res.local, recipe: {}, likes: 0, liked: false, owner_p: ME };
        rows = rows.filter(x => x.id !== data.id);
        rows.unshift(row);
        log.say("готово, включаем ТВОЙ файл");
        close();
        refresh();
        Player.playTrack(row, visible());
      } catch (e) {
        log.say("ОШИБКА: " + (e && e.message || e));
        toastOnce("upload", String(e && e.message || e), "err");
        go.disabled = false; pick.disabled = false;
      }
    });
    const close = modal("Загрузить mp3 для всех", h("div", { class: "gc-form" }, [
      h("p", { class: "small muted", style: { lineHeight: "1.6", marginBottom: "10px" }, text: "Файл уйдёт в публичное хранилище Supabase, а ссылка — в отдельную таблицу track_files, которую слышат все в этой сети. До " + MAX_MB + " МБ. Все шаги дублируются в лог." }),
      h("div", { class: "row" }, [pick, fname, file]),
      h("label", { class: "fld", style: { marginTop: "10px" } }, [h("span", { text: "Название" }), title]),
      h("label", { class: "fld" }, [h("span", { text: "Исполнитель" }), artist]),
      log.box
    ]), c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), go]);
    setTimeout(() => pick.click(), 60);
  }

  function storagePath(t) {
    const s = srcOf(t);
    if (!s) return null;
    const marker = "/object/public/" + BUCKET + "/";
    const i = s.indexOf(marker);
    return i >= 0 ? decodeURIComponent(s.slice(i + marker.length)) : null;
  }

  function editor(existing, refresh) {
    const isF = isFile(existing);
    const base = existing ? Object.assign({}, existing.recipe) : { seed: Math.floor(Math.random() * 99999), mood: "night", tempo: 84, scale: "minor", bars: 16, drums: true, bass: true, arp: true, pad: true, lead: true };
    delete base.src;
    const title = h("input", { value: existing ? existing.title : "", maxlength: "60", placeholder: "Название записи" });
    const artist = h("input", { value: existing ? existing.artist : fullName(ME), maxlength: "40" });
    const extra = isF ? [h("p", { class: "small muted", style: { lineHeight: "1.6" }, text: "Это загруженный файл (" + sizeOf(existing.size || 0) + ", " + mmss(existing.duration) + "). Меняются только название и исполнитель." })] : isBroken(existing) ? [h("p", { class: "small", style: { lineHeight: "1.6", color: "var(--danger)" }, text: "У записи потеряна ссылка на файл — закрой это окно и нажми «починить файл» в строке." })] : [];
    const mood = h("select", {}, Object.keys(MOODS).map(k => h("option", { value: k, text: MOODS[k].ru })));
    mood.value = base.mood;
    const scale = h("select", {}, Object.keys(SCALES).map(k => h("option", { value: k, text: SCALE_RU[k] })));
    scale.value = base.scale;
    const tempo = h("input", { type: "range", min: "50", max: "180", value: String(base.tempo || 84) });
    const tempoV = h("b", { class: "mono", text: (base.tempo || 84) + " BPM" });
    const bars = h("input", { type: "range", min: "4", max: "48", step: "4", value: String(base.bars || 16) });
    const barsV = h("b", { class: "mono", text: (base.bars || 16) + " тактов" });
    const seedV = h("b", { class: "mono", text: String(base.seed) });
    const dice = h("button", { class: "btn sm", type: "button" }, [Icons.el("dice"), " зерно"]);
    const parts = {};
    const partRow = h("div", { class: "ed-parts" });
    [["pad", "Пэд"], ["bass", "Бас"], ["arp", "Арпеджио"], ["lead", "Соло"], ["drums", "Ударные"]].forEach(([k, ru]) => {
      const cb = h("input", { type: "checkbox" });
      cb.checked = base[k] !== false;
      cb.addEventListener("change", () => { base[k] = cb.checked; audition(); });
      parts[k] = cb;
      partRow.append(h("label", { class: "chk" }, [cb, ru]));
    });
    const lenV = h("span", { class: "small muted" });
    const read = () => {
      base.mood = mood.value; base.scale = scale.value;
      base.tempo = int(tempo.value, 84); base.bars = int(bars.value, 16);
      Object.keys(parts).forEach(k => base[k] = parts[k].checked);
      tempoV.textContent = base.tempo + " BPM";
      barsV.textContent = base.bars + " тактов";
      seedV.textContent = String(base.seed);
      lenV.textContent = "луп " + mmss(durOf(base));
      return base;
    };
    const audition = () => { read(); unlock(); Player.stopAllVoices(); Player.voice = Gen; Gen.load(base); Gen.play().then(() => { Player.current = { id: existing ? existing.id : -1, title: title.value || "Черновик", artist: artist.value || fullName(ME), recipe: Object.assign({}, base), plays: 0, likes: 0, src: "" }; Player.show(); Player.startViz(); Player.paint(); }); };
    mood.addEventListener("change", () => { const m = MOODS[mood.value]; tempo.value = String(m.tempo); scale.value = m.scale; bars.value = String(m.bars); audition(); });
    [tempo, bars, scale].forEach(n => n.addEventListener("input", audition));
    dice.addEventListener("click", () => { base.seed = Math.floor(Math.random() * 99999); audition(); });
    const preview = h("button", { class: "btn", type: "button" }, [Icons.el("play"), " Послушать"]);
    preview.addEventListener("click", audition);
    const save = h("button", { class: "btn pri", type: "button", text: existing ? "Сохранить" : "Добавить в фонотеку" });
    const genFields = isF || isBroken(existing) ? [] : [
      h("label", { class: "fld" }, [h("span", { text: "Настроение" }), mood]),
      h("label", { class: "fld" }, [h("span", { text: "Лад" }), scale]),
      h("div", { class: "fld" }, [h("span", {}, ["Темп · ", tempoV]), tempo]),
      h("div", { class: "fld" }, [h("span", {}, ["Длина · ", barsV]), bars]),
      h("div", { class: "fld" }, [h("span", { text: "Партии" }), partRow]),
      h("div", { class: "row" }, [h("span", { class: "small muted" }, ["зерно ", seedV]), dice, preview, lenV])
    ];
    const body = h("div", { class: "gc-form" }, [...extra, h("label", { class: "fld" }, [h("span", { text: "Название" }), title]), h("label", { class: "fld" }, [h("span", { text: "Исполнитель" }), artist]), ...genFields]);
    const close = modal(existing ? "Изменить запись" : "Своя аудиозапись", body, c => [h("button", { class: "btn", type: "button", text: "Закрыть", onclick: () => { if (Player.current && Player.current.id === -1) Player.pauseAll(); c(); } }), save]);
    if (!isF && !isBroken(existing)) read();
    save.addEventListener("click", async () => {
      const t = title.value.trim();
      if (t.length < 2) { toast("Название хотя бы из двух букв", "warn"); title.focus(); return; }
      save.disabled = true;
      const keep = srcOf(existing);
      const payload = isF || isBroken(existing)
        ? { title: t.slice(0, 60), artist: (artist.value.trim() || fullName(ME)).slice(0, 40) }
        : { title: t.slice(0, 60), artist: (artist.value.trim() || fullName(ME)).slice(0, 40), recipe: read(), duration: durOf(base) };
      try {
        const { data, error } = await SB.from("tracks").update(payload).eq("id", existing.id).select().single();
        if (error) throw error;
        const merged = { ...rows.find(x => x.id === existing.id), ...data, fileUrl: existing.fileUrl || "" };
        merged.src = keep || dbSrcOf(merged) || ovrGet(existing.id);
        merged.recipe = Object.assign({}, data.recipe || existing.recipe || {});
        if (keep && isFile(existing)) merged.fileUrl = keep;
        const i = rows.findIndex(x => x.id === existing.id);
        if (i >= 0) rows[i] = merged;
        toast("Запись обновлена", "ok");
        close(); refresh();
      } catch (e) { fail(e, "Не сохранилось"); save.disabled = false; }
    });
    setTimeout(() => title.focus(), 40);
  }

  function removeTrack(t, refresh) {
    confirmBox("Удалить запись?", "«" + t.title + "» исчезнет из фонотеки" + (isFile(t) ? ", файл уйдёт из хранилища через минуту" : "") + ".", async () => {
      const backup = t;
      rows = rows.filter(x => x.id !== t.id);
      undoBin = [backup];
      Bus.emit("undo-music");
      refresh();
      try {
        const { error } = await SB.from("tracks").delete().eq("id", t.id);
        if (error) throw error;
        Store.del(ovrKey(t.id));
        SB.from("track_files").delete().eq("track_id", t.id).then(() => {}).catch(() => {});
        toast("Запись удалена", "ok");
        const path = storagePath(t);
        if (path) setTimeout(() => { if (undoBin && undoBin[0] === backup) SB.storage.from(BUCKET).remove([path]).then(() => {}).catch(() => {}); }, 60000);
      } catch (e) { rows.unshift(backup); refresh(); fail(e); }
    }, true);
  }

  async function restoreUndo(refresh) {
    if (!undoBin || !undoBin.length) return;
    const back = undoBin; undoBin = null;
    try {
      for (const t of back) {
        const s = srcOf(t);
        const { data, error } = await SB.from("tracks").insert({ owner: ME.id, title: t.title, artist: t.artist, recipe: {}, duration: t.duration, src: "", file_kind: t.file_kind || "gen", size: t.size || 0, mime: t.mime || "", plays: t.plays }).select().single();
        if (error) throw error;
        if (s && t.file_kind === "file") { try { await writeTrackFile(data.id, s, t.mime, t.size); } catch (e) { Store.set(ovrKey(data.id), s); } }
        rows.unshift({ ...data, fileUrl: s && t.file_kind === "file" ? s : "", src: s, dbSrc: s && t.file_kind === "file" ? s : "", localOnly: !!s && t.file_kind === "file" ? false : !!s, likes: t.likes, liked: t.liked, owner_p: ME });
      }
      toast("Возвращено на место", "ok");
      refresh();
    } catch (e) { fail(e, "Не вернулось"); }
  }

  function drawer(t, refresh) {
    const f = isFile(t);
    const br = isBroken(t);
    const url = srcOf(t);
    let modalClose = () => {};
    const body = h("div", { class: "dr" }, [
      h("div", { class: "dr-head" }, [
        h("div", { class: "dr-art", style: { "--c": f ? "#c2417f" : br ? "#ff5470" : "#ffb703" } }, [h("i")]),
        h("div", {}, [h("div", { class: "dr-t", text: t.title }), h("div", { class: "dr-a", text: t.artist })])
      ]),
      h("table", { class: "info-tbl" }, [
        h("tr", {}, [h("td", { text: "Источник:" }), h("td", { text: br ? "файл потерян" : t.localOnly ? "файл есть, ссылка пока локальная" : f ? "загруженный файл (" + (t.mime || "audio") + ", " + sizeOf(t.size || 0) + ")" : "партитура, собирается браузером" })]),
        f ? h("tr", {}, [h("td", { text: "Длительность:" }), h("td", { text: mmss(t.duration) })]) : h("tr", {}, [h("td", { text: "Настроение:" }), h("td", { text: (MOODS[t.recipe.mood] || MOODS.night).ru })]),
        f ? null : h("tr", {}, [h("td", { text: "Лад:" }), h("td", { text: SCALE_RU[t.recipe.scale] || t.recipe.scale })]),
        f ? null : h("tr", {}, [h("td", { text: "Темп:" }), h("td", { text: t.recipe.tempo + " BPM" })]),
        h("tr", {}, [h("td", { text: "Прослушиваний:" }), h("td", { text: String(t.plays) })]),
        h("tr", {}, [h("td", { text: "Отметок:" }), h("td", { text: String(t.likes) })]),
        h("tr", {}, [h("td", { text: "Загрузил:" }), h("td", {}, [t.owner_p ? h("a", { href: "#/user/" + t.owner, text: fullName(t.owner_p) }) : "фонотека луга"])])
      ]),
      f ? h("p", { class: "small", style: { marginTop: "10px" } }, [h("a", { href: url, target: "_blank", rel: "noopener", text: "открыть сам файл в новой вкладке" })]) : null,
      br ? h("p", { class: "small", style: { marginTop: "10px", color: "var(--danger)", lineHeight: "1.6" }, text: "Запись без рабочей ссылки на файл. Кнопка ниже дозальёт файл и пропишет ссылку в track_files." }) : null,
      h("div", { class: "row", style: { marginTop: "12px" } }, [
        br ? h("button", { class: "btn pri", type: "button", onclick: () => { modalClose(); repairModal(t, refresh); } }, [Icons.el("upload"), " Починить файл"]) : h("button", { class: "btn pri", type: "button", onclick: () => Player.playTrack(t, visible()) }, [Icons.el("play"), " Слушать"]),
        t.localOnly ? h("button", { class: "btn", type: "button", text: "Синхронизировать с базой", onclick: async e => { e.target.disabled = true; const ok = await syncLocalToDb(t); e.target.disabled = false; toast(ok ? "Ссылка теперь в базе" : "База снова отказала — ссылка остаётся локальной", ok ? "ok" : "warn"); refresh(); } }) : null,
        h("button", { class: "btn", type: "button", text: t.liked ? "В избранном" : "В избранное", onclick: e => { toggleLike(t, () => { e.target.textContent = t.liked ? "В избранном" : "В избранное"; refresh(); }); } }),
        t.owner === ME.id && !br ? h("button", { class: "btn", type: "button", text: "Изменить", onclick: () => { modalClose(); editor(t, refresh); } }) : null,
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
    if (view.filter === "system") l = l.filter(t => !t.owner);
    if (view.filter === "files") l = l.filter(t => isFile(t) || isBroken(t));
    if (view.sort === "pop") l.sort((a, b) => b.plays - a.plays || b.likes - a.likes);
    else if (view.sort === "title") l.sort((a, b) => a.title.localeCompare(b.title, "ru"));
    else if (view.sort === "custom") { const o = order(); l.sort((a, b) => { const x = o.indexOf(a.id), y = o.indexOf(b.id); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y); }); }
    else l.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return l;
  }

  async function diag() {
    const out = [];
    out.push({ ok: (window.LUG_BUILD || "") === "r9", text: "сборка интерфейса: " + (window.LUG_BUILD || "НЕ ОПРЕДЕЛЕНА — страница из кэша, жми Ctrl+Shift+R") });
    const col = await columnOk();
    out.push({ ok: col, text: col ? "колонка tracks.src на месте" : "НЕТ колонки tracks.src → выполни supabase/fix-now.sql" });
    let tf = true, tfmsg = "";
    try { const r = await SB.from("track_files").select("track_id").limit(1); if (r.error) { tf = false; tfmsg = r.error.message; } }
    catch (e) { tf = false; tfmsg = String(e && e.message || e); }
    out.push({ ok: tf, text: tf ? "таблица track_files на месте" : "НЕТ таблицы track_files → выполни supabase/track-files.sql: " + tfmsg });
    let bok = true, bmsg = "";
    try { const b = await SB.storage.from(BUCKET).list("", { limit: 1 }); if (b.error) { bok = false; bmsg = storageMsg(b.error); } }
    catch (e) { bok = false; bmsg = String(e && e.message || e); }
    out.push({ ok: bok, text: bok ? "бакет lug-tracks доступен" : "бакет lug-tracks недоступен: " + bmsg });
    const loc = rows.filter(r => r.localOnly).length;
    if (loc) out.push({ ok: true, text: "Записей с локальной ссылкой: " + loc + " — звук работает, дописка в базу повторится сама" });
    return out;
  }

  async function page() {
    const main = el("main");
    main.innerHTML = "";
    bigCv = h("canvas", { class: "mu-big" });
    const search = h("input", { placeholder: "Поиск по названию и исполнителю", value: view.q || "", style: { flex: "1", minWidth: "150px" } });
    const sort = h("select", {}, [["new", "Сначала новые"], ["pop", "Популярные"], ["title", "По названию"], ["custom", "Мой порядок"]].map(([k, r]) => h("option", { value: k, text: r })));
    sort.value = view.sort;
    const addGen = h("button", { class: "btn", type: "button" }, [Icons.el("plus"), " Своя партитура"]);
    const addFile = h("button", { class: "btn pri", type: "button" }, [Icons.el("upload"), " Загрузить mp3"]);
    const reloadBtn = h("button", { class: "btn sm", type: "button", text: "обновить список" });
    const diagBox = h("div", { class: "mu-diag" });
    const tabs = h("div", { class: "tabs" });
    const undo = h("div", { class: "mu-undo" });
    const list = h("div", { class: "bx-body mu-list" });
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои аудиозаписи", h("span", { class: "r" }, [h("span", { class: "small muted", text: "файлы и живые партитуры" })])]),
      tabs,
      h("div", { class: "bx-body" }, [bigCv, diagBox, h("div", { class: "row", style: { marginTop: "10px" } }, [search, sort, addGen, addFile, reloadBtn]), undo]),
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
      const broken = rows.filter(isBroken).length;
      list.innerHTML = "";
      if (broken) list.append(h("div", { class: "mu-warn" }, [Icons.el("help"), h("span", { text: "Записей без файла: " + broken + " — нажми «починить файл» в строке, окно покажет лог каждого шага." })]));
      if (!vis.length) list.append(h("div", { class: "empty", text: rows.length ? "Ничего не нашлось — сбрось поиск или вкладку." : "Фонотека пуста. Загрузи mp3 или собери партитуру." }));
      vis.forEach((t, i) => {
        const active = Player.current && Player.current.id === t.id;
        const playing = active && Player.isPlaying();
        const f = isFile(t);
        const br = isBroken(t);
        const playBtn = h("button", { class: "mu-play" + (playing ? " on" : "") + (br ? " bad" : ""), type: "button", title: br ? "Файл потерян — починить" : "Слушать" }, [Icons.el(br ? "help" : playing ? "pause" : "play")]);
        playBtn.addEventListener("click", () => { unlock(); if (br) { repairModal(t, paint); return; } if (playing) { Player.pauseAll(); Store.set("lug-playing", "0"); } else Player.playTrack(t, vis); paint(); });
        const like = h("button", { class: "mu-like" + (t.liked ? " on" : ""), type: "button" }, [Icons.el("like"), " " + t.likes]);
        like.addEventListener("click", () => toggleLike(t, paint));
        const nameBtn = h("button", { class: "mu-name", type: "button", text: t.title });
        nameBtn.addEventListener("click", () => drawer(t, paint));
        const row = h("div", { class: "mu-row" + (active ? " active" : "") + (br ? " broken" : ""), "data-id": String(t.id) }, [
          h("span", { class: "mu-grip", text: view.sort === "custom" ? "=" : "" }),
          playBtn,
          h("span", { class: "mu-n mono", text: String(i + 1) }),
          h("div", { class: "mu-meta" }, [nameBtn, h("div", { class: "mu-art" }, [document.createTextNode(t.artist + (t.owner === ME.id ? " · твоя" : t.owner ? "" : " · фонотека")), t.localOnly ? h("span", { class: "mu-local", title: "Ссылка хранится локально, синхронизация с базой повторится автоматически", text: " · ссылка локальная" }) : null])]),
          h("span", { class: "mu-tag " + badgeCls(t), text: labelOf(t) }),
          h("span", { class: "mu-dur mono", text: mmss(f ? t.duration : durOf(t.recipe)) }),
          h("span", { class: "mu-plays mono", title: "прослушиваний", text: t.plays }),
          like,
          t.owner === ME.id && br ? h("button", { class: "btn sm", type: "button", title: "Починить файл", onclick: () => repairModal(t, paint) }, [Icons.el("upload"), " починить"]) : null,
          t.owner === ME.id && !br ? h("button", { class: "btn sm", type: "button", title: "Изменить", onclick: () => editor(t, paint) }, [Icons.el("edit")]) : null,
          t.owner === ME.id ? h("button", { class: "btn dgr sm", type: "button", title: "Удалить", onclick: () => removeTrack(t, paint) }, [Icons.el("trash")]) : null
        ]);
        if (view.sort === "custom" && !br) {
          row.draggable = true;
          row.addEventListener("dragstart", () => { dragId = t.id; row.classList.add("drag"); });
          row.addEventListener("dragend", () => { dragId = null; row.classList.remove("drag"); });
          row.addEventListener("dragover", e => { e.preventDefault(); row.classList.add("over"); });
          row.addEventListener("dragleave", () => row.classList.remove("over"));
          row.addEventListener("drop", e => {
            e.preventDefault(); row.classList.remove("over");
            if (dragId == null || dragId === t.id) return;
            const ids = visible().map(x => x.id);
            const from = ids.indexOf(dragId), to = ids.indexOf(t.id);
            ids.splice(to, 0, ids.splice(from, 1)[0]);
            setOrder(ids); paint();
          });
        }
        list.append(row);
      });
      paintUndo(); Player.paint(); Icons.sweep(list);
    };
    const paintUndo = () => {
      undo.innerHTML = "";
      if (!undoBin) { undo.hidden = true; return; }
      undo.hidden = false;
      undo.append(h("span", { class: "small", text: "Удалено записей: " + undoBin.length }),
        h("button", { class: "btn sm", type: "button", text: "Вернуть", onclick: () => restoreUndo(paint) }),
        h("button", { class: "link-btn", type: "button", text: "забыть", onclick: () => { undoBin = null; paintUndo(); } }));
    };
    [["all", "Все"], ["files", "Загруженные"], ["pop", "Популярные"], ["mine", "Мои"], ["liked", "Избранные"], ["system", "Фонотека луга"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === view.filter ? "on" : "", text: label, onclick: () => { view.filter = k; if (k === "pop") view.sort = "pop"; sort.value = view.sort; Store.setJson("lug-music-view", view); tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); paint(); } });
      tabs.append(b);
    });
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { view.q = search.value; Store.setJson("lug-music-view", view); paint(); }, 200); });
    sort.addEventListener("change", () => { view.sort = sort.value; if (view.sort === "custom" && !order().length) setOrder(rows.map(t => t.id)); Store.setJson("lug-music-view", view); paint(); });
    addGen.addEventListener("click", () => editor(null, paint));
    addFile.addEventListener("click", () => uploadModal(paint));
    reloadBtn.addEventListener("click", async () => { try { rows = await fetchRows(); paint(); paintDiag(); toast("Список обновлён", "ok"); } catch (e) { fail(e); } });
    try { rows = await fetchRows(); } catch (e) { list.innerHTML = ""; list.append(h("div", { class: "empty", text: dbErr(e) })); return; }
    const locals = rows.filter(r => r.localOnly);
    if (locals.length) {
      let fixed = 0;
      for (const r of locals.slice(0, 5)) { if (await syncLocalToDb(r)) fixed++; }
      if (fixed) { toast("Ссылок синхронизировано с базой: " + fixed, "ok"); rows = await fetchRows(); }
    }
    Player.setQueue(visible().filter(t => !isBroken(t)), Player.current ? Player.current.id : (visible()[0] || {}).id);
    paint();
    paintDiag();
    paintBig(null, null);
    if (Player.isPlaying()) Player.startViz();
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
    if (Player.els) Player.els.root.hidden = true;
    try {
      const last = int(Store.get("lug-last", "0"), 0);
      if (!last) return;
      const { data } = await SB.from("tracks").select("*").eq("id", last).maybeSingle();
      if (!data) return;
      const fr = await SB.from("track_files").select("url").eq("track_id", last).maybeSingle();
      data.fileUrl = fr && fr.data ? fr.data.url : "";
      const s = srcOf(data);
      Player.current = { ...data, recipe: data.recipe || {}, src: s, dbSrc: dbSrcOf(data), localOnly: !dbSrcOf(data) && !!s };
      Player.queue = [Player.current];
      Player.index = 0;
      Player.voice = null;
      Player.show();
      Player.paint();
      if (Store.get("lug-playing", "0") === "1" && !isBroken(Player.current)) {
        const go = () => { unlock(); Player.resumeCurrent(); window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
        window.addEventListener("pointerdown", go, { once: true });
        window.addEventListener("keydown", go, { once: true });
      }
    } catch (e) {}
  }

  return { page, leavePage, boot, player: Player };
})();
