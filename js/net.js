class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; }
  emit(ev, ...a) { (this._h[ev] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error("[meadow]", ev, e); } }); }
}
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("load"));
    document.head.appendChild(s);
  });
}
const uid = p => p + Math.random().toString(36).slice(2, 10);
const cleanProfile = p => ({ name: String(p && p.name || "Светляк").slice(0, 16), color: /^#[0-9a-fA-F]{6}$/.test(p && p.color) ? p.color : "#ffb703" });

class SoloNet extends Emitter {
  constructor(profile) { super(); this.profile = cleanProfile(profile); this.selfId = uid("solo-"); this.hostId = this.selfId; this.dead = false; }
  start() { this.emit("status", "solo"); this.emit("roster", [{ id: this.selfId, name: this.profile.name, color: this.profile.color, joinedAt: Date.now() }]); }
  send(m) { queueMicrotask(() => { if (!this.dead && m && typeof m === "object") this.emit("msg", this.selfId, { ...m, from: this.selfId }); }); }
  amHost() { return true; }
  destroy() { this.dead = true; }
}

class JavaNet extends Emitter {
  constructor(url, profile) { super(); this.url = url; this.profile = cleanProfile(profile); this.selfId = null; this.hostId = "server"; this.dead = false; this.retry = 0; }
  start() { this.emit("status", "connecting"); this.connect(); }
  connect() {
    if (this.dead) return;
    try { this.ws = new WebSocket(this.url); } catch (e) { this.retrySoon(); return; }
    this.ws.onopen = () => { this.retry = 0; try { this.ws.send(JSON.stringify({ t: "join", name: this.profile.name, color: this.profile.color })); } catch (e) {} };
    this.ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== "object") return;
      if (m.t === "you") { this.selfId = String(m.id || ""); this.emit("seed", int(m.seed, World.seed)); this.emit("status", "online"); return; }
      if (m.t === "roster") { this.emit("roster", Array.isArray(m.p) ? m.p.filter(p => p && p.id) : []); return; }
      this.emit("msg", m.from || "server", m);
    };
    this.ws.onclose = () => { if (!this.dead) this.retrySoon(); };
    this.ws.onerror = () => { try { this.ws.close(); } catch (e) {} };
  }
  retrySoon() {
    if (this.retry > 4) { this.dead = true; this.emit("fatal"); return; }
    this.emit("status", "reconnect");
    setTimeout(() => this.connect(), Math.min(8000, 800 * Math.pow(2, this.retry++)));
  }
  send(m) { try { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); } catch (e) {} }
  amHost() { return false; }
  destroy() { this.dead = true; try { this.ws.close(); } catch (e) {} }
}

class SupabaseNet extends Emitter {
  constructor(cfg, profile) {
    super();
    this.cfg = cfg; this.profile = cleanProfile(profile);
    this.selfId = uid("u"); this.joinedAt = Date.now(); this.hostId = this.selfId;
    this.queue = []; this.subscribed = false; this.dead = false; this.retry = 0; this.reopening = false;
  }
  async start() {
    this.emit("status", "connecting");
    try {
      if (!window.supabase) await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js");
      this.client = window.supabase.createClient(this.cfg.SUPABASE_URL, this.cfg.SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 30 } } });
      this.open();
    } catch (e) { this.emit("fatal"); }
  }
  open() {
    if (this.dead) return;
    let ch;
    try { ch = this.client.channel("meadow:" + (this.cfg.ROOM || "main"), { config: { broadcast: { self: true }, presence: { key: this.selfId } } }); }
    catch (e) { this.emit("fatal"); return; }
    this.ch = ch;
    ch.on("broadcast", { event: "m" }, ({ payload }) => { if (payload && typeof payload === "object" && payload.from) this.emit("msg", String(payload.from), payload); });
    ch.on("presence", { event: "sync" }, () => this.syncRoster());
    ch.subscribe(async st => {
      if (this.dead) return;
      if (st === "SUBSCRIBED") {
        this.subscribed = true; this.retry = 0;
        try { await ch.track({ id: this.selfId, name: this.profile.name, color: this.profile.color, joinedAt: this.joinedAt }); } catch (e) {}
        this.emit("status", "online");
        this.flush(); this.send({ t: "hello" }); this.syncRoster();
      } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
        if (this.subscribed || st !== "CLOSED") { this.emit("status", "reconnect"); this.reopen(); }
      }
    });
  }
  reopen() {
    if (this.dead || this.reopening) return;
    if (this.retry > 6) { this.dead = true; this.emit("fatal"); return; }
    this.reopening = true; this.subscribed = false;
    setTimeout(async () => {
      if (this.dead) return;
      try { await this.client.removeChannel(this.ch); } catch (e) {}
      this.reopening = false; this.open();
    }, Math.min(8000, 1000 * Math.pow(2, this.retry++)));
  }
  syncRoster() {
    let st = {};
    try { st = this.ch.presenceState() || {}; } catch (e) { return; }
    const arr = [];
    for (const k in st) { const m = Array.isArray(st[k]) ? st[k][0] : null; if (m && m.id) arr.push({ id: String(m.id), name: String(m.name || "Светляк").slice(0, 16), color: /^#[0-9a-fA-F]{6}$/.test(m.color) ? m.color : "#b18cff", joinedAt: num(m.joinedAt, 0) }); }
    if (!arr.find(p => p.id === this.selfId)) arr.push({ id: this.selfId, name: this.profile.name, color: this.profile.color, joinedAt: this.joinedAt });
    arr.sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
    this.hostId = arr[0] ? arr[0].id : this.selfId;
    this.emit("roster", arr);
  }
  send(m) {
    if (!m || typeof m !== "object") return;
    const payload = { ...m, from: this.selfId };
    if (!this.subscribed) { if (this.queue.length < 200) this.queue.push(payload); return; }
    try { this.ch.send({ type: "broadcast", event: "m", payload }); } catch (e) {}
  }
  flush() { this.queue.splice(0).forEach(p => { try { this.ch.send({ type: "broadcast", event: "m", payload: p }); } catch (e) {} }); }
  amHost() { return this.hostId === this.selfId; }
  destroy() { this.dead = true; try { this.ch.untrack(); this.client.removeChannel(this.ch); } catch (e) {} }
}
