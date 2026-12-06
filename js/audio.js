const AudioEngine = {
  ctx: null, master: null, sfx: null, amb: null, noiseBuf: null, lp: null, timer: null,
  muted: Store.get("nm-muted", "0") === "1",
  vol: clampNum(parseFloat(Store.get("nm-vol", "0.8")), 0, 1, 0.8),
  init() {
    if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
      this.amb = this.ctx.createGain(); this.amb.gain.value = 0.8; this.amb.connect(this.master);
      const len = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ambient();
      this.timer = setInterval(() => { try { if (this.ctx && this.ctx.state === "running" && Math.random() < 0.7) this.cricket(); } catch (e) {} }, 1800);
    } catch (e) { this.ctx = null; }
  },
  setMuted(m) { this.muted = !!m; Store.set("nm-muted", m ? "1" : "0"); try { if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.05); } catch (e) {} },
  setVol(v) { this.vol = clampNum(v, 0, 1, 0.8); Store.set("nm-vol", String(this.vol)); try { if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05); } catch (e) {} },
  setBiome(i) { try { if (this.lp) this.lp.frequency.setTargetAtTime([340, 260, 520, 180][i] || 340, this.ctx.currentTime, 1.2); } catch (e) {} },
  suspend() { try { if (this.ctx && this.ctx.state === "running") this.ctx.suspend(); } catch (e) {} },
  resume() { try { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); } catch (e) {} },
  ambient() {
    const c = this.ctx;
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 340;
    const g = c.createGain(); g.gain.value = 0.045;
    this.lp.connect(g); g.connect(this.amb);
    [110, 164.81, 220].forEach((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? "sine" : "triangle"; o.frequency.value = f; o.detune.value = i * 4 - 4; o.connect(this.lp); o.start(); });
    const lfo = c.createOscillator(); lfo.frequency.value = 0.05;
    const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(this.lp.frequency); lfo.start();
    const w = c.createBufferSource(); w.buffer = this.noiseBuf; w.loop = true;
    const wf = c.createBiquadFilter(); wf.type = "lowpass"; wf.frequency.value = 260;
    const wg = c.createGain(); wg.gain.value = 0.014;
    w.connect(wf); wf.connect(wg); wg.connect(this.amb); w.start();
  },
  cricket() {
    const c = this.ctx, t0 = c.currentTime + Math.random() * 0.4;
    for (let i = 0; i < 3; i++) {
      const src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 4200 + Math.random() * 600; bp.Q.value = 9;
      const g = c.createGain(); const t = t0 + i * 0.07;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.015, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      src.connect(bp); bp.connect(g); g.connect(this.amb); src.start(t); src.stop(t + 0.08);
    }
  },
  bell(f, dur, vol, when) {
    if (!this.ctx) return;
    try {
      dur = dur || 0.5; vol = vol || 0.12; when = when || 0;
      const c = this.ctx, t = c.currentTime + when;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(this.sfx);
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(g);
      const o2 = c.createOscillator(); o2.type = "sine"; o2.frequency.value = f * 2.01;
      const g2 = c.createGain(); g2.gain.value = 0.3; o2.connect(g2); g2.connect(g);
      o.start(t); o.stop(t + dur); o2.start(t); o2.stop(t + dur);
    } catch (e) {}
  },
  noise(dur, f0, f1, vol, type) {
    if (!this.ctx) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const fl = c.createBiquadFilter(); fl.type = type || "lowpass"; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(fl); fl.connect(g); g.connect(this.sfx); src.start(t); src.stop(t + dur);
    } catch (e) {}
  },
  blip(f0, f1, dur, vol, type) {
    if (!this.ctx) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur);
    } catch (e) {}
  },
  collect() { const p = [523.25, 587.33, 659.25, 783.99, 880]; this.bell(p[Math.floor(Math.random() * p.length)], 0.2, 0.08); },
  pulse() { this.noise(0.35, 900, 160, 0.16); this.blip(90, 45, 0.3, 0.13); },
  push() { this.blip(120, 60, 0.14, 0.15); },
  feedTick() { this.blip(260 + Math.random() * 60, 340, 0.08, 0.03, "triangle"); },
  gift() { this.bell(659.25, 0.3, 0.1); this.bell(987.77, 0.4, 0.1, 0.1); },
  lit() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, 0.7, 0.13, i * 0.09)); this.noise(0.8, 3000, 6000, 0.03, "highpass"); },
  night() { [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, 0.9, 0.12, i * 0.14)); this.noise(1.4, 2000, 8000, 0.04, "highpass"); },
  hurt() { this.blip(220, 70, 0.18, 0.1, "sawtooth"); },
  death() { [440, 330, 247, 165].forEach((f, i) => this.bell(f, 0.8, 0.12, i * 0.16)); this.noise(1.2, 700, 90, 0.1); },
  respawn() { [330, 440, 587, 784].forEach((f, i) => this.bell(f, 0.5, 0.1, i * 0.08)); },
  upgrade() { this.bell(784, 0.25, 0.1); this.bell(1175, 0.35, 0.09, 0.08); },
  relic() { [659, 880, 1175].forEach((f, i) => this.bell(f, 0.4, 0.1, i * 0.06)); },
  travel() { this.noise(0.5, 400, 3200, 0.08, "bandpass"); this.bell(1046, 0.4, 0.08, 0.1); },
  chat() { this.blip(600, 900, 0.07, 0.05); },
  emote() { this.blip(700, 1100, 0.1, 0.05, "triangle"); },
  ping() { this.bell(880, 0.5, 0.08); this.bell(880, 0.5, 0.035, 0.28); },
  join() { this.bell(440, 0.25, 0.05); this.bell(660, 0.3, 0.05, 0.09); },
  leave() { this.bell(660, 0.25, 0.04); this.bell(440, 0.3, 0.04, 0.09); },
  click() { this.blip(500, 400, 0.05, 0.035, "triangle"); },
  deny() { this.blip(200, 140, 0.12, 0.06, "square"); }
};
function clampNum(v, a, b, d) { return typeof v === "number" && isFinite(v) ? (v < a ? a : v > b ? b : v) : d; }
