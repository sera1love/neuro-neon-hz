const CFG = (() => {
  const base = window.LUG_CONFIG || {};
  let over = {};
  try { over = JSON.parse(localStorage.getItem("lug-cfg") || "{}") || {}; } catch (e) { over = {}; }
  return {
    url: (over.url || base.SUPABASE_URL || "").trim(),
    key: (over.key || base.SUPABASE_ANON_KEY || "").trim(),
    room: base.GAME_ROOM || "meadow"
  };
})();
const el = id => document.getElementById(id);
const num = (v, d) => typeof v === "number" && isFinite(v) ? v : d;
const int = (v, d) => Math.round(num(v, d));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uidOk = s => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const pairOf = (a, b) => [a, b].sort().join(":");
const Store = {
  ok: (() => { try { localStorage.setItem("lug-p", "1"); localStorage.removeItem("lug-p"); return true; } catch (e) { return false; } })(),
  get(k, d) { if (!this.ok) return d; try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { if (!this.ok) return; try { localStorage.setItem(k, v); } catch (e) {} },
  json(k, d) { try { const r = this.get(k, null); if (r == null) return d; const p = JSON.parse(r); return p && typeof p === "object" ? p : d; } catch (e) { return d; } },
  setJson(k, o) { try { this.set(k, JSON.stringify(o)); } catch (e) {} },
  del(k) { if (!this.ok) return; try { localStorage.removeItem(k); } catch (e) {} }
};
function h(tag, attrs, kids) {
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(n.style, v);
    else n.setAttribute(k, v);
  }
  (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(c => { if (c == null || c === false) return; n.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return n;
}
function toast(text, kind) {
  const box = el("toasts");
  const t = h("div", { class: "toast " + (kind || ""), text });
  box.append(t);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, 3600);
}
function modal(title, bodyNode, footer) {
  const card = el("modalCard");
  card.innerHTML = "";
  const close = () => { el("modal").hidden = true; card.innerHTML = ""; };
  card.append(h("div", { class: "mh" }, [title, h("button", { type: "button", text: "×", onclick: close })]));
  card.append(h("div", { class: "mb" }, [bodyNode]));
  if (footer) card.append(h("div", { class: "mf" }, footer(close)));
  el("modal").hidden = false;
  el("modal").onclick = e => { if (e.target === el("modal")) close(); };
  return close;
}
function confirmBox(title, text, onYes, danger) {
  modal(title, h("p", { class: "muted", style: { lineHeight: "1.7" }, text }), close => [
    h("button", { class: "btn", type: "button", text: "Отмена", onclick: close }),
    h("button", { class: "btn " + (danger ? "dgr" : "pri"), type: "button", text: "Да, сделать", onclick: () => { close(); onYes(); } })
  ]);
}
function ago(iso) {
  const t = Date.parse(iso || "");
  if (!isFinite(t)) return "";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "только что";
  if (s < 3600) return Math.floor(s / 60) + " мин назад";
  if (s < 86400) return Math.floor(s / 3600) + " ч назад";
  const d = new Date(t);
  const p = n => String(n).padStart(2, "0");
  return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}
const clock = iso => { const t = Date.parse(iso || ""); if (!isFinite(t)) return ""; const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const PALETTE = ["#ffb703", "#7ed321", "#3fd8ff", "#ff4fd8", "#ff5470", "#b18cff", "#5dff9d", "#4a76a8"];
function avatar(p, size) {
  size = size || 50;
  if (p && p.avatar && p.avatar.startsWith("data:image")) return p.avatar;
  const seedStr = String((p && p.id) || "x");
  let hsh = 2166136261;
  for (let i = 0; i < seedStr.length; i++) hsh = Math.imul(hsh ^ seedStr.charCodeAt(i), 16777619);
  const col = (p && /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : PALETTE[Math.abs(hsh) % PALETTE.length]);
  const rot = Math.abs(hsh >> 8) % 40 - 20;
  const letter = esc(String((p && p.name) || "С").trim().charAt(0).toUpperCase() || "С");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="58%" r="52%"><stop offset="0%" stop-color="#fff7e0"/><stop offset="42%" stop-color="${col}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="#101a33"/><rect width="100" height="100" fill="url(#g)" opacity=".35"/><g transform="rotate(${rot} 50 58)"><ellipse cx="35" cy="42" rx="17" ry="8" fill="#f7edd8" opacity=".45" transform="rotate(-30 35 42)"/><ellipse cx="65" cy="42" rx="17" ry="8" fill="#f7edd8" opacity=".45" transform="rotate(30 65 42)"/><circle cx="50" cy="60" r="24" fill="url(#g)"/><circle cx="50" cy="60" r="12" fill="${col}"/><circle cx="50" cy="60" r="5.5" fill="#fff7e0"/></g><text x="50" y="94" font-family="Verdana,sans-serif" font-size="15" font-weight="bold" fill="${col}" text-anchor="middle" opacity=".9">${letter}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
let SB = null, ME = null;
const ONLINE = new Set();
const Bus = {
  m: {},
  on(k, f) { (this.m[k] = this.m[k] || []).push(f); return () => { this.m[k] = (this.m[k] || []).filter(x => x !== f); }; },
  emit(k, ...a) { (this.m[k] || []).forEach(f => { try { f(...a); } catch (e) { console.error("[lug]", k, e); } }); }
};
const cacheProfiles = new Map();
async function profilesOf(ids) {
  const want = [...new Set(ids.filter(uidOk))];
  const missing = want.filter(id => !cacheProfiles.has(id));
  if (missing.length) {
    const { data } = await SB.from("profiles").select("*").in("id", missing);
    (data || []).forEach(p => cacheProfiles.set(p.id, p));
  }
  const out = {};
  want.forEach(id => { out[id] = cacheProfiles.get(id) || { id, name: "Светляк", color: "#4a76a8" }; });
  return out;
}
function rememberProfile(p) { if (p && p.id) cacheProfiles.set(p.id, p); }
async function decorate(posts) {
  if (!posts.length) return [];
  const ids = posts.map(p => p.id);
  const [likes, comments] = await Promise.all([
    SB.from("likes").select("post_id,user_id").in("post_id", ids),
    SB.from("comments").select("*").in("post_id", ids).order("created_at", { ascending: true })
  ]);
  const cs = comments.data || [];
  const people = await profilesOf([...posts.map(p => p.author), ...cs.map(c => c.author)]);
  return posts.map(p => {
    const ls = (likes.data || []).filter(l => l.post_id === p.id);
    return { ...p, author_p: people[p.author], likes: ls.length, liked: ls.some(l => l.user_id === ME.id), comments: cs.filter(c => c.post_id === p.id).map(c => ({ ...c, author_p: people[c.author] })) };
  });
}
const api = {
  async loadMe() {
    const { data: s } = await SB.auth.getSession();
    const u = s && s.session && s.session.user;
    if (!u) return null;
    let { data: p } = await SB.from("profiles").select("*").eq("id", u.id).maybeSingle();
    if (!p) {
      const meta = u.user_metadata || {};
      const name = (meta.name || meta.full_name || (u.email || "светляк").split("@")[0]).slice(0, 24);
      const ins = await SB.from("profiles").insert({ id: u.id, name, color: PALETTE[Math.abs(u.id.charCodeAt(0)) % PALETTE.length] }).select().single();
      p = ins.data || { id: u.id, name, color: "#ffb703", status: "", city: "", about: "", avatar: "" };
    }
    ME = p; rememberProfile(p);
    return p;
  },
  async saveMe(patch) {
    const { data, error } = await SB.from("profiles").update(patch).eq("id", ME.id).select().single();
    if (error) throw error;
    ME = data; rememberProfile(data); Bus.emit("me");
    return data;
  },
  async touch() { try { await SB.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", ME.id); } catch (e) {} },
  async people(q, limit) {
    let req = SB.from("profiles").select("*").neq("id", ME.id).order("last_seen", { ascending: false }).limit(limit || 24);
    if (q) req = req.ilike("name", "%" + q.replace(/[%,]/g, "") + "%");
    const { data, error } = await req;
    if (error) throw error;
    (data || []).forEach(rememberProfile);
    return data || [];
  },
  async wall(kind, id) {
    const { data, error } = await SB.from("posts").select("*").eq("wall_kind", kind).eq("wall_id", id).order("created_at", { ascending: false }).limit(40);
    if (error) throw error;
    return decorate(data || []);
  },
  async feed(friendIds, groupIds) {
    const authors = [ME.id, ...friendIds];
    const [a, b] = await Promise.all([
      SB.from("posts").select("*").eq("wall_kind", "profile").in("wall_id", authors).order("created_at", { ascending: false }).limit(40),
      groupIds.length ? SB.from("posts").select("*").eq("wall_kind", "group").in("wall_id", groupIds).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] })
    ]);
    const all = [...(a.data || []), ...(b.data || [])].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at)).slice(0, 40);
    return decorate(all);
  },
  async post(kind, id, body) {
    const { error } = await SB.from("posts").insert({ author: ME.id, wall_kind: kind, wall_id: id, body: body.slice(0, 2000) });
    if (error) throw error;
  },
  async delPost(id) { const { error } = await SB.from("posts").delete().eq("id", id); if (error) throw error; },
  async like(id, on) {
    const r = on ? await SB.from("likes").delete().eq("post_id", id).eq("user_id", ME.id) : await SB.from("likes").insert({ post_id: id, user_id: ME.id });
    if (r.error && r.error.code !== "23505") throw r.error;
  },
  async comment(id, body) { const { error } = await SB.from("comments").insert({ post_id: id, author: ME.id, body: body.slice(0, 600) }); if (error) throw error; },
  async delComment(id) { const { error } = await SB.from("comments").delete().eq("id", id); if (error) throw error; },
  async friendRows() {
    const { data, error } = await SB.from("friends").select("*").or("a.eq." + ME.id + ",b.eq." + ME.id);
    if (error) throw error;
    const rows = data || [];
    const people = await profilesOf(rows.map(r => r.a === ME.id ? r.b : r.a));
    return rows.map(r => ({ ...r, other: people[r.a === ME.id ? r.b : r.a] }));
  },
  async request(other) {
    const [a, b] = [ME.id, other].sort();
    const { error } = await SB.from("friends").insert({ a, b, requester: ME.id, status: "pending" });
    if (error && error.code !== "23505") throw error;
  },
  async accept(a, b) { const { error } = await SB.from("friends").update({ status: "accepted" }).eq("a", a).eq("b", b); if (error) throw error; },
  async drop(a, b) { const { error } = await SB.from("friends").delete().eq("a", a).eq("b", b); if (error) throw error; },
  async messages(limit) {
    const { data, error } = await SB.from("messages").select("*").like("pair", "%" + ME.id + "%").order("created_at", { ascending: false }).limit(limit || 400);
    if (error) throw error;
    return data || [];
  },
  async thread(pair, limit) {
    const { data, error } = await SB.from("messages").select("*").eq("pair", pair).order("created_at", { ascending: false }).limit(limit || 120);
    if (error) throw error;
    return (data || []).reverse();
  },
  async send(pair, body, kind) {
    const { data, error } = await SB.from("messages").insert({ pair, sender: ME.id, body: body.slice(0, 1200), kind: kind || "text" }).select().single();
    if (error) throw error;
    return data;
  },
  async markRead(pair) { try { await SB.from("messages").update({ read_at: new Date().toISOString() }).eq("pair", pair).neq("sender", ME.id).is("read_at", null); } catch (e) {} },
  async photos(owner) {
    const { data, error } = await SB.from("photos").select("*").eq("owner", owner).order("created_at", { ascending: false }).limit(60);
    if (error) throw error;
    return data || [];
  },
  async addPhoto(data, caption) { const { error } = await SB.from("photos").insert({ owner: ME.id, data, caption: (caption || "").slice(0, 160) }); if (error) throw error; },
  async delPhoto(id) { const { error } = await SB.from("photos").delete().eq("id", id); if (error) throw error; },
  async setCaption(id, c) { const { error } = await SB.from("photos").update({ caption: c.slice(0, 160) }).eq("id", id); if (error) throw error; },
  async groups() {
    const [g, m] = await Promise.all([SB.from("groups").select("*").order("name"), SB.from("group_members").select("group_id,user_id")]);
    if (g.error) throw g.error;
    const rows = m.data || [];
    return (g.data || []).map(x => ({ ...x, members: rows.filter(r => r.group_id === x.id).length, joined: rows.some(r => r.group_id === x.id && r.user_id === ME.id) }));
  },
  async group(id) {
    const { data, error } = await SB.from("groups").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    const { data: m } = await SB.from("group_members").select("user_id").eq("group_id", id);
    const ids = (m || []).map(r => r.user_id);
    const people = await profilesOf(ids);
    return data ? { ...data, members: ids.length, joined: ids.includes(ME.id), people: ids.map(i => people[i]) } : null;
  },
  async join(id) { const { error } = await SB.from("group_members").insert({ group_id: id, user_id: ME.id }); if (error && error.code !== "23505") throw error; },
  async leave(id) { const { error } = await SB.from("group_members").delete().eq("group_id", id).eq("user_id", ME.id); if (error) throw error; },
  async scores() {
    const { data, error } = await SB.from("scores").select("*").order("score", { ascending: false }).limit(20);
    if (error) throw error;
    const people = await profilesOf((data || []).map(r => r.user_id));
    return (data || []).map(r => ({ ...r, p: people[r.user_id] }));
  },
  async submitScore(score, night, sparks) {
    const { data } = await SB.from("scores").select("*").eq("user_id", ME.id).maybeSingle();
    if (data && data.score >= score) return data;
    const { error } = await SB.from("scores").upsert({ user_id: ME.id, score: int(score, 0), night: int(night, 1), sparks: int(sparks, 0), updated_at: new Date().toISOString() });
    if (error) throw error;
    Bus.emit("scores");
    return null;
  },
  async loadSave(room) {
    const { data, error } = await SB.from("game_saves").select("*").eq("user_id", ME.id).eq("room", room).maybeSingle();
    if (error) throw error;
    return data ? data.data : null;
  },
  async pushSave(room, payload) {
    const { error } = await SB.from("game_saves").upsert({ user_id: ME.id, room, data: payload, updated_at: new Date().toISOString() });
    if (error) throw error;
  },
  async wipeMine() {
    await Promise.all([
      SB.from("posts").delete().eq("author", ME.id),
      SB.from("comments").delete().eq("author", ME.id),
      SB.from("photos").delete().eq("owner", ME.id),
      SB.from("scores").delete().eq("user_id", ME.id),
      SB.from("game_saves").delete().eq("user_id", ME.id)
    ]);
  }
};
function shrinkImage(file, max, quality) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error("Не читается файл"));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error("Не картинка"));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale)), hh = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
        cv.getContext("2d").drawImage(img, 0, 0, w, hh);
        res(cv.toDataURL("image/jpeg", quality || 0.82));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
