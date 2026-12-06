const Store = {
  ok: (function () { try { localStorage.setItem("nm-probe", "1"); localStorage.removeItem("nm-probe"); return true; } catch (e) { return false; } })(),
  get(k, d) { if (!this.ok) return d; try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { if (!this.ok) return; try { localStorage.setItem(k, v); } catch (e) {} },
  json(k, d) { try { const raw = this.get(k, null); if (raw == null) return d; const p = JSON.parse(raw); return p && typeof p === "object" ? p : d; } catch (e) { return d; } },
  setJson(k, o) { try { this.set(k, JSON.stringify(o)); } catch (e) {} },
  del(k) { if (!this.ok) return; try { localStorage.removeItem(k); } catch (e) {} }
};
const SAVE_VER = 4;
const Save = {
  key(room) { return "nm-save-" + SAVE_VER + ":" + (room || "main"); },
  read(room) { const o = Store.json(this.key(room), null); return o && o.v === SAVE_VER ? o : null; },
  write(room, data) { Store.setJson(this.key(room), data); },
  clear(room) { Store.del(this.key(room)); }
};
const num = (v, d) => typeof v === "number" && isFinite(v) ? v : d;
const int = (v, d) => { const n = num(v, d); return Math.round(n); };
const ID_RE = /^-?\d{1,7}:-?\d{1,7}$/;
const SPARK_RE = /^-?\d{1,7}:-?\d{1,7}:\d{1,3}$/;
const RELIC_RE = /^r-?\d{1,7}:-?\d{1,7}$/;
const fmtDur = ms => { const s = Math.max(0, Math.floor(num(ms, 0) / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h > 0 ? h + "ч " + m + "м" : m + "м " + (s % 60) + "с"; };
