const App = (() => {
  const NAV = [
    ["profile", "Моя страница", "◉"],
    ["feed", "Новости", "≡"],
    ["im", "Мои сообщения", "✉"],
    ["friends", "Мои друзья", "☺"],
    ["photos", "Мои фотографии", "▣"],
    ["groups", "Мои группы", "❖"],
    ["games", "Игры", "✦"],
    ["settings", "Мои настройки", "⚙"]
  ];
  let route = "", badges = { im: 0, friends: 0 }, presence = null, live = null, started = false, searchTimer = 0, touchTimer = 0, badgeTimer = 0;

  function paintMe() {
    if (!ME) return;
    el("topAvatar").src = avatar(ME, 24);
    el("topName").textContent = ME.name;
  }
  function buildNav() {
    const nav = el("nav");
    nav.innerHTML = "";
    NAV.forEach(([key, label, ic]) => {
      const cnt = h("span", { class: "cnt", text: "0" });
      cnt.hidden = !badges[key];
      const a = h("a", { href: "#/" + key, "data-k": key }, [h("span", { class: "ic", text: ic }), label, cnt]);
      nav.append(h("li", {}, [a]));
    });
    paintNav();
  }
  function paintNav() {
    const key = route.split("/")[0] || "profile";
    el("nav").querySelectorAll("a").forEach(a => {
      const k = a.dataset.k;
      a.classList.toggle("on", k === key || (key === "user" && k === "profile") || (key === "group" && k === "groups"));
      const cnt = a.querySelector(".cnt");
      const v = badges[k] || 0;
      cnt.textContent = String(v);
      cnt.hidden = !v;
    });
  }
  function setBadge(key, n) {
    badges[key] = Math.max(0, int(n, 0));
    paintNav();
    const total = badges.im;
    document.title = (total ? "(" + total + ") " : "") + "ЛУГ — старая добрая сеть светляков";
  }
  async function refreshBadges() {
    try {
      const msgs = await api.messages(300);
      setBadge("im", msgs.filter(m => m.sender !== ME.id && !m.read_at).length);
    } catch (e) {}
    try {
      const rows = await api.friendRows();
      setBadge("friends", rows.filter(r => r.status === "pending" && r.requester !== ME.id).length);
    } catch (e) {}
  }
  function paintOnline() {
    const box = el("onlineList");
    box.innerHTML = "";
    const ids = [...ONLINE].filter(id => id !== ME.id).slice(0, 10);
    if (!ids.length) { box.append(h("li", { class: "small muted", text: "Пока только ты. Позови друзей." })); return; }
    ids.forEach(id => {
      const p = cacheProfiles.get(id) || { id, name: "Светляк", color: "#4a76a8" };
      box.append(h("li", {}, [h("i", { class: "dot on" }), h("img", { src: avatar(p, 24), alt: "" }), h("a", { class: "nm", href: "#/user/" + id, text: p.name })]));
    });
  }
  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }
  async function render() {
    const raw = (location.hash || "#/profile").slice(1);
    const [path, query] = raw.split("?");
    const parts = path.split("/").filter(Boolean);
    const key = parts[0] || "profile";
    const arg = parts[1] || "";
    const params = new URLSearchParams(query || "");
    route = path;
    Chat.teardown();
    MG.teardown();
    el("gResults").hidden = true;
    paintNav();
    const main = el("main");
    main.innerHTML = "";
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Загружаем…" })])]));
    try {
      if (key === "profile") await Social.profilePage(ME.id);
      else if (key === "user") await Social.profilePage(uidOk(arg) ? arg : ME.id);
      else if (key === "feed") await Social.feedPage();
      else if (key === "im") await Chat.page(uidOk(arg) ? arg : null);
      else if (key === "friends") await Social.friendsPage();
      else if (key === "photos") await Social.photosPage();
      else if (key === "groups") await Social.groupsPage(null);
      else if (key === "group") await Social.groupsPage(arg);
      else if (key === "games") await MG.page(params.get("room") || "");
      else if (key === "settings") await Social.settingsPage();
      else await Social.profilePage(ME.id);
    } catch (e) {
      console.error("[lug] route", e);
      main.innerHTML = "";
      main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Что-то пошло не так"]), h("div", { class: "bx-body" }, [
        h("p", { class: "muted", style: { lineHeight: "1.7" }, text: String(e && e.message || e) }),
        h("div", { style: { marginTop: "12px", display: "flex", gap: "8px" } }, [
          h("button", { class: "btn pri", type: "button", text: "Попробовать снова", onclick: () => render() }),
          h("a", { class: "btn", href: "#/profile", text: "На мою страницу" })
        ])
      ])]));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function bindSearch() {
    const input = el("gSearch"), box = el("gResults");
    const hide = () => { box.hidden = true; };
    document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== input) hide(); });
    input.addEventListener("input", () => {
      clearTimeout(searchTimer);
      const q = input.value.trim();
      if (!q) { hide(); return; }
      searchTimer = setTimeout(async () => {
        box.innerHTML = "";
        box.hidden = false;
        box.append(h("div", { class: "empty", text: "Ищем…" }));
        try {
          const [people, groups] = await Promise.all([api.people(q, 8), api.groups()]);
          const gs = groups.filter(g => g.name.toLowerCase().includes(q.toLowerCase())).slice(0, 4);
          box.innerHTML = "";
          if (!people.length && !gs.length) { box.append(h("div", { class: "empty", text: "Никого не нашли" })); return; }
          people.forEach(p => box.append(h("a", { href: "#/user/" + p.id, onclick: hide }, [h("img", { src: avatar(p, 26), alt: "" }), h("span", { text: p.name }), h("span", { class: "k", text: ONLINE.has(p.id) ? "в сети" : "человек" })])));
          gs.forEach(g => box.append(h("a", { href: "#/group/" + g.id, onclick: hide }, [h("div", { style: { width: "26px", height: "26px", borderRadius: "2px", background: g.tint, color: "#fff", display: "grid", placeItems: "center", fontWeight: "bold" }, text: g.name.charAt(0) }), h("span", { text: g.name }), h("span", { class: "k", text: "группа" })])));
        } catch (e) { box.innerHTML = ""; box.append(h("div", { class: "empty", text: "Поиск недоступен" })); }
      }, 250);
    });
    input.addEventListener("keydown", e => { if (e.key === "Escape") { hide(); input.blur(); } });
  }
  function realtime() {
    if (live) { try { SB.removeChannel(live); } catch (e) {} }
    live = SB.channel("lug-live-" + ME.id.slice(0, 8))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, p => { if (p.new && String(p.new.pair || "").includes(ME.id)) { Bus.emit("message", p.new); if (p.new.sender !== ME.id) { setBadge("im", badges.im + 1); Sound.notify(); } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "friends" }, () => refreshBadges())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments" }, () => { if (route.startsWith("/profile") || route.startsWith("/feed") || route.startsWith("/user")) render(); })
      .subscribe();
  }
  const Sound = {
    ctx: null,
    notify() {
      if (Store.get("lug-mg-mute", "0") === "1") return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!this.ctx) this.ctx = new AC();
        const c = this.ctx, t = c.currentTime;
        const o = c.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(660, t);
        o.frequency.exponentialRampToValueAtTime(990, t + .09);
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(.07, t + .01);
        g.gain.exponentialRampToValueAtTime(.0001, t + .22);
        o.connect(g); g.connect(c.destination);
        o.start(t); o.stop(t + .25);
      } catch (e) {}
    }
  };
  function presenceStart() {
    if (presence) { try { SB.removeChannel(presence); } catch (e) {} }
    presence = SB.channel("lug-online", { config: { presence: { key: ME.id } } });
    presence.on("presence", { event: "sync" }, () => {
      let state = {};
      try { state = presence.presenceState() || {}; } catch (e) { return; }
      ONLINE.clear();
      const ids = [];
      for (const k in state) {
        const m = Array.isArray(state[k]) ? state[k][0] : null;
        if (!m) continue;
        const id = String(m.id || k);
        if (!uidOk(id)) continue;
        ONLINE.add(id);
        ids.push(id);
        if (m.name) rememberProfile({ id, name: String(m.name), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#4a76a8", avatar: "", status: "", city: "", about: "", last_seen: new Date().toISOString(), created_at: new Date().toISOString() });
      }
      profilesOf(ids).then(paintOnline).catch(paintOnline);
      paintOnline();
    });
    presence.subscribe(async st => {
      if (st !== "SUBSCRIBED") return;
      try { await presence.track({ id: ME.id, name: ME.name, color: ME.color || "#4a76a8", at: Date.now() }); } catch (e) {}
    });
  }
  async function logout() {
    MG.teardown();
    Chat.teardown();
    clearInterval(touchTimer); clearInterval(badgeTimer);
    if (presence) { try { await presence.untrack(); SB.removeChannel(presence); } catch (e) {} presence = null; }
    if (live) { try { SB.removeChannel(live); } catch (e) {} live = null; }
    try { await SB.auth.signOut(); } catch (e) {}
    ME = null; ONLINE.clear();
    Auth.show();
    toast("Ты вышел. Луг подождёт.", "ok");
  }
  async function start() {
    if (started) { paintMe(); return; }
    started = true;
    Auth.hide();
    document.body.classList.toggle("night", Store.get("lug-theme", "day") === "night");
    if (window.matchMedia && matchMedia("(pointer:coarse)").matches) document.body.classList.add("touch");
    paintMe();
    buildNav();
    bindSearch();
    el("logout").addEventListener("click", () => confirmBox("Выйти из аккаунта?", "Прогресс игры и записи останутся на месте.", () => logout()));
    presenceStart();
    realtime();
    await refreshBadges();
    await render();
    touchTimer = setInterval(() => { api.touch(); }, 60000);
    badgeTimer = setInterval(() => { refreshBadges(); }, 45000);
    api.touch();
    Bus.on("me", () => { paintMe(); if (presence) presence.track({ id: ME.id, name: ME.name, color: ME.color || "#4a76a8", at: Date.now() }).catch(() => {}); });
    Bus.on("scores", () => { if (route.startsWith("/games")) render(); });
  }
  async function boot() {
    Auth.init();
    if (!CFG.url || !CFG.key) { Auth.show(); return; }
    try {
      SB = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }, realtime: { params: { eventsPerSecond: 25 } } });
    } catch (e) {
      Auth.show();
      toast("Не удалось подключиться к Supabase", "err");
      return;
    }
    window.addEventListener("hashchange", () => { if (ME) render(); });
    let handled = false;
    SB.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_OUT") { started = false; ME = null; Auth.show(); return; }
      if (!session || handled) return;
      handled = true;
      try {
        const me = await api.loadMe();
        if (!me) { Auth.show(); return; }
        await start();
      } catch (e) {
        console.error(e);
        Auth.show();
        toast("Профиль не загрузился: " + (e.message || ""), "err");
      }
    });
    try {
      const { data } = await SB.auth.getSession();
      if (data && data.session && !handled) {
        handled = true;
        const me = await api.loadMe();
        if (me) await start(); else Auth.show();
      } else if (!data || !data.session) Auth.show();
    } catch (e) { Auth.show(); }
    window.addEventListener("error", ev => { console.error("[lug]", ev.error || ev.message); });
    window.addEventListener("unhandledrejection", ev => { console.error("[lug] promise", ev.reason); });
  }
  return { go, setBadge, paintMe, logout, boot, render };
})();

App.boot();
