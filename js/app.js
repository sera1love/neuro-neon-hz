const App = (() => {
  const NAV = [["profile", "Моя страница", "home"], ["feed", "Новости", "menu"], ["im", "Мои сообщения", "mail"], ["answers", "Мои ответы", "help"], ["friends", "Мои друзья", "friends"], ["photos", "Мои фотографии", "photos"], ["music", "Мои аудиозаписи", "note"], ["bookmarks", "Мои закладки", "bookmark"], ["groups", "Мои группы", "groups"], ["games", "Игры", "spark"], ["settings", "Мои настройки", "gear"]];
  let route = "", badges = { im: 0, friends: 0, answers: 0, bookmarks: 0 }, presence = null, live = null, started = false, searchTimer = 0, tTouch = 0, tBadge = 0;
  function paintMe() {
    if (!ME) return;
    const a = el("topAvatar"); if (a) a.src = avatar(ME, 24);
    setText("topName", fullName(ME));
  }
  function buildNav() {
    const nav = el("nav");
    if (!nav) return;
    nav.innerHTML = "";
    NAV.forEach(([key, label, ic]) => {
      const cnt = h("span", { class: "cnt" + (key === "bookmarks" ? " calm" : ""), text: "0" });
      cnt.hidden = !badges[key];
      nav.append(h("li", {}, [h("a", { href: "#/" + key, "data-k": key }, [h("span", { class: "ic" }, [Icons.el(ic)]), label, cnt])]));
    });
    paintNav();
  }
  function paintNav() {
    const nav = el("nav");
    if (!nav) return;
    const key = (route.split("/")[0] || "profile").replace(/^\//, "");
    nav.querySelectorAll("a").forEach(a => {
      const k = a.dataset.k;
      a.classList.toggle("on", k === key || (key === "user" && k === "profile") || (key === "group" && k === "groups"));
      const c = a.querySelector(".cnt"), v = badges[k] || 0;
      if (c) { c.textContent = String(v); c.hidden = !v; }
    });
  }
  function setBadge(key, n) {
    badges[key] = Math.max(0, int(n, 0));
    paintNav();
    const total = badges.im + badges.answers;
    document.title = (total ? "(" + total + ") " : "") + "ЛУГ — старая добрая сеть светляков";
  }
  async function refreshBadges() {
    if (!ME) return;
    try { const msgs = await api.messages(300); setBadge("im", msgs.filter(m => m.sender !== ME.id && !m.read_at).length); } catch (e) {}
    try { const rows = await api.friendRows(); setBadge("friends", rows.filter(r => r.status === "pending" && r.requester !== ME.id).length); } catch (e) {}
    try { setBadge("answers", await Answers.unread()); } catch (e) {}
    try { setBadge("bookmarks", await Bookmarks.count()); } catch (e) {}
  }
  function paintOnline() {
    const box = el("onlineList");
    if (!box) return;
    box.innerHTML = "";
    const ids = [...ONLINE].filter(id => id !== ME.id).slice(0, 10);
    if (!ids.length) { box.append(h("li", { class: "small muted", text: "Пока только ты. Позови друзей." })); return; }
    ids.forEach(id => {
      const p = cacheProfiles.get(id) || { id, name: "Светляк", color: "#4a76a8" };
      box.append(h("li", {}, [h("i", { class: "dot on" }), h("img", { src: avatar(p, 24), alt: "" }), h("a", { class: "nm", href: "#/user/" + id, text: fullName(p) })]));
    });
  }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  async function render() {
    if (!ME) return;
    const raw = (location.hash || "#/profile").slice(1);
    const [path, query] = raw.split("?");
    const parts = path.split("/").filter(Boolean);
    const key = parts[0] || "profile", arg = parts[1] || "";
    const params = new URLSearchParams(query || "");
    route = path;
    Bus.emit("route", path);
    try { Chat.teardown(); } catch (e) {}
    try { MG.teardown(); } catch (e) {}
    try { Music.leavePage(); } catch (e) {}
    try { Bookmarks.leavePage(); } catch (e) {}
    const res = el("gResults"); if (res) res.hidden = true;
    paintNav();
    const main = el("main");
    if (!main) return;
    main.innerHTML = "";
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Загружаем…" })])]));
    try {
      if (key === "profile") await Social.profilePage(ME.id);
      else if (key === "user") await Social.profilePage(arg);
      else if (key === "feed") await Social.feedPage();
      else if (key === "im") await Chat.page(arg);
      else if (key === "answers") await Answers.page();
      else if (key === "friends") await Social.friendsPage();
      else if (key === "photos") await Social.photosPage();
      else if (key === "music") await Music.page();
      else if (key === "bookmarks") await Bookmarks.page();
      else if (key === "groups") await Social.groupsPage(null);
      else if (key === "group") await Social.groupsPage(arg);
      else if (key === "games") await MG.page(params.get("room") || "");
      else if (key === "settings") await Social.settingsPage();
      else await Social.profilePage(ME.id);
    } catch (e) {
      console.error("[lug] route", e);
      main.innerHTML = "";
      main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Что-то пошло не так"]), h("div", { class: "bx-body" }, [
        h("p", { class: "muted", style: { lineHeight: "1.7" }, text: dbErr(e) }),
        h("div", { class: "row", style: { marginTop: "12px" } }, [
          h("button", { class: "btn pri", type: "button", text: "Попробовать снова", onclick: () => render() }),
          h("a", { class: "btn", href: "#/profile", text: "На мою страницу" })
        ])
      ])]));
    }
    Icons.sweep(main);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function bindSearch() {
    const input = el("gSearch"), box = el("gResults");
    if (!input || !box) return;
    const hide = () => { box.hidden = true; };
    document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== input) hide(); });
    input.addEventListener("keydown", e => { if (e.key === "Escape") { hide(); input.blur(); } });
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
          people.forEach(p => box.append(h("a", { href: "#/user/" + p.id, onclick: hide }, [h("img", { src: avatar(p, 26), alt: "" }), h("span", { text: fullName(p) }), h("span", { class: "k", text: ONLINE.has(p.id) ? "в сети" : "человек" })])));
          gs.forEach(g => box.append(h("a", { href: "#/group/" + g.id, onclick: hide }, [h("div", { class: "gsq", style: { background: g.tint }, text: g.mark || g.name.charAt(0) }), h("span", { text: g.name }), h("span", { class: "k", text: "группа" })])));
        } catch (e) { box.innerHTML = ""; box.append(h("div", { class: "empty", text: dbErr(e) })); }
      }, 250);
    });
  }
  const Ping = {
    ctx: null,
    play() {
      if (Store.get("lug-mute", "0") === "1") return;
      try {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return;
        if (!this.ctx) this.ctx = new A();
        const c = this.ctx, t = c.currentTime, o = c.createOscillator();
        o.type = "sine"; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(990, t + .09);
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .25);
      } catch (e) {}
    }
  };
  function realtime() {
    if (live) { try { SB.removeChannel(live); } catch (e) {} }
    try {
      live = SB.channel("lug-live-" + ME.id.slice(0, 8))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, p => {
          if (!p.new || !String(p.new.pair || "").includes(ME.id)) return;
          Bus.emit("message", p.new);
          if (p.new.sender !== ME.id) { setBadge("im", badges.im + 1); Ping.play(); }
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "friends" }, () => refreshBadges())
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "likes" }, () => refreshBadges())
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments" }, () => refreshBadges())
        .on("postgres_changes", { event: "*", schema: "public", table: "tracks" }, () => Bus.emit("tracks"))
        .on("postgres_changes", { event: "*", schema: "public", table: "bookmarks" }, p => { if (p.new && p.new.owner === ME.id && p.eventType === "INSERT") setBadge("bookmarks", badges.bookmarks + 1); })
        .subscribe();
    } catch (e) { live = null; }
  }
  function presenceStart() {
    if (presence) { try { SB.removeChannel(presence); } catch (e) {} }
    try {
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
          ONLINE.add(id); ids.push(id);
          if (m.name) rememberProfile({ id, name: String(m.name), surname: "", color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#4a76a8" });
        }
        paintOnline();
        profilesOf(ids).then(paintOnline).catch(() => {});
      });
      presence.subscribe(async s => { if (s !== "SUBSCRIBED") return; try { await presence.track({ id: ME.id, name: fullName(ME), color: ME.color || "#4a76a8", at: Date.now() }); } catch (e) {} });
    } catch (e) { presence = null; }
  }
  async function logout() {
    try { MG.teardown(); } catch (e) {}
    try { Chat.teardown(); } catch (e) {}
    try { Music.leavePage(); } catch (e) {}
    try { Bookmarks.leavePage(); } catch (e) {}
    clearInterval(tTouch); clearInterval(tBadge);
    if (presence) { try { await presence.untrack(); SB.removeChannel(presence); } catch (e) {} presence = null; }
    if (live) { try { SB.removeChannel(live); } catch (e) {} live = null; }
    try { await SB.auth.signOut(); } catch (e) {}
    started = false; ME = null; ONLINE.clear();
    Auth.show();
    toast("Ты вышел. Луг подождёт.", "ok");
  }
  async function start() {
    if (started) { paintMe(); return; }
    started = true;
    Auth.hide();
    document.body.classList.toggle("night", Store.get("lug-theme", "day") === "night");
    if (window.matchMedia && matchMedia("(pointer:coarse)").matches) document.body.classList.add("touch");
    Icons.start();
    paintMe();
    buildNav();
    bindSearch();
    on("logout", "click", () => confirmBox("Выйти из аккаунта?", "Прогресс игры и записи останутся на месте.", () => logout()));
    try { await Music.boot(); } catch (e) { console.error("[music]", e); }
    try { Bookmarks.boot(); } catch (e) { console.error("[bookmarks]", e); }
    presenceStart();
    realtime();
    await refreshBadges();
    await render();
    tTouch = setInterval(() => api.touch(), 60000);
    tBadge = setInterval(() => refreshBadges(), 45000);
    api.touch();
    Bus.on("me", () => { paintMe(); if (presence) { try { presence.track({ id: ME.id, name: fullName(ME), color: ME.color || "#4a76a8", at: Date.now() }); } catch (e) {} } });
    Bus.on("route", () => Icons.sweep());
    window.addEventListener("keydown", e => {
      const tag = (e.target && e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); Bookmarks.capture(() => refreshBadges()); }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) { const s = el("gSearch"); if (s) { e.preventDefault(); s.focus(); } }
    });
  }
  async function boot() {
    try { Auth.init(); } catch (e) { console.error("[lug] auth init", e); }
    if (!CFG.url || !CFG.key) { Auth.show(); return; }
    try {
      SB = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }, realtime: { params: { eventsPerSecond: 25 } } });
    } catch (e) { Auth.show(); toast("Не удалось подключиться к Supabase", "err"); return; }
    window.addEventListener("hashchange", () => { if (ME) render(); });
    let handled = false;
    const enter = async () => {
      if (handled) return;
      handled = true;
      try { const me = await api.loadMe(); if (me) await start(); else { handled = false; Auth.show(); } }
      catch (e) { handled = false; console.error(e); Auth.show(); toast(dbErr(e), "err"); }
    };
    SB.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") { started = false; ME = null; Auth.show(); return; }
      if (session) enter();
    });
    try {
      const { data } = await SB.auth.getSession();
      if (data && data.session) await enter(); else Auth.show();
    } catch (e) { Auth.show(); }
    window.addEventListener("error", ev => console.error("[lug]", ev.error || ev.message));
    window.addEventListener("unhandledrejection", ev => console.error("[lug] promise", ev.reason));
  }
  return { go, setBadge, paintMe, logout, boot, render };
})();

App.boot();
