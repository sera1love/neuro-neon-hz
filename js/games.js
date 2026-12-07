const Games = (() => {
  const CKEY = "lug-games-cache";
  const BUILT = [
    { id: "meadow", kind: "html5", title: "Неоновый луг", icon: "spark", tint: "#7c4dff", score: "meadow", unit: "★ ", desc: "Бесконечный ночной луг для любого числа светляков: искры, маяки, тени, восемь апгрейдов и новая ночь каждые четыре маяка.", rules: ["WASD — лететь, Shift — рывок за энергию", "E держать у маяка — вливать, вдвоём резонанс ×1.5", "Space — импульс: отбрасывает соседей и оглушает теней", "F — перелёт к зажжённому маяку, Q — подарить энергию"] },
    { id: "bottle", kind: "html5", title: "Бутылочка", icon: "bottle", tint: "#c2417f", score: "bottle", unit: "★ ", desc: "Горлышко указывает на человека, ты выбираешь действие из трёх, он принимает или уворачивается. Всё попадает в ленту, очарование копится.", rules: ["Пробел или кнопка — крутить бутылку", "Клавиши 1–3 — выбрать действие из карточек", "Цель решает: принять или отбиться", "Принято — очки обоим, уворот — очки только цели"] },
    { id: "cookie", kind: "html5", title: "Печенька", icon: "cookie", tint: "#b07a2a", score: "cookie", unit: "🍪 ", desc: "Взбиваешь сливки и ловишь метку в зелёной зоне. Промахнулся — сливки на печеньке, и ты не проиграл, а выиграл: обязан съесть.", rules: ["Пробел или клик по сцене — старт и стоп метки", "Попал в зону — миска идёт дальше", "Промахнулся — забираешь печеньку и ешь", "Каждый раунд зона уже, метка быстрее"] },
    { id: "slither", kind: "html5", title: "Слизарио", icon: "snake", tint: "#2f9e6e", score: "slither", unit: "длина ", desc: "Неоновая арена: ведёшь змейку, жмёшь ускорение за собственную длину, подрезаешь чужаков и собираешь их искры после столкновений.", rules: ["Мышь или WASD — поворот головы", "Shift, пробел или кнопка GAZ — ускорение", "Ускорение тратит длину, еда возвращает", "Головой в чужое тело — рассыпаешься"] }
  ];
  const LAUNCH = {
    meadow: (m, room) => MG.start(room),
    bottle: (m, room) => Bottle.start(m, room),
    cookie: (m, room) => Cookie.start(m, room),
    slither: (m, room) => Slither.start(m, room)
  };
  let swfList = [], swfPlayer = null, swfWrap = null, view = "catalog", current = null, currentRoom = "", pageOff = [], scanTimer = 0, lastScanSig = "";
  let mount = null, playBox = null, catBox = null, boardBox = null, headTitle = null, headBadge = null, roomInput = null, restartBtn = null, fsBtn = null, reloadBtn = null, boardHead = null;

  const origTeardown = MG.teardown;
  const swfPlays = () => { const o = Store.json("lug-swf-plays", {}); return o && typeof o === "object" ? o : {}; };
  const bumpSwfPlay = id => { const o = swfPlays(); o[id] = int(o[id], 0) + 1; Store.setJson("lug-swf-plays", o); };
  const pretty = f => { const base = String(f).replace(/\.swf$/i, "").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim(); return base ? base.charAt(0).toUpperCase() + base.slice(1) : base; };

  function ghRepo() {
    const cfg = window.LUG_CONFIG || {};
    if (cfg.GH_REPO) return String(cfg.GH_REPO);
    const hn = location.hostname;
    if (/^[a-z0-9-]+\.github\.io$/i.test(hn)) {
      const owner = hn.split(".")[0];
      const seg = location.pathname.split("/").filter(Boolean)[0];
      return seg ? owner + "/" + seg : null;
    }
    return null;
  }

  function stopSwf() {
    if (swfPlayer) {
      try { if (typeof swfPlayer.destroy === "function") swfPlayer.destroy(); } catch (e) {}
      try { swfPlayer.remove(); } catch (e) {}
      swfPlayer = null;
    }
    if (swfWrap) swfWrap.innerHTML = "";
  }
  function stopAll() {
    try { origTeardown(); } catch (e) {}
    try { Bottle.teardown(); } catch (e) {}
    try { Cookie.teardown(); } catch (e) {}
    try { Slither.teardown(); } catch (e) {}
    stopSwf();
  }

  let ruffleP = null;
  function loadRuffle() {
    if (ruffleP) return ruffleP;
    ruffleP = new Promise((res, rej) => {
      const srcs = ["ruffle/ruffle.js", "https://unpkg.com/@ruffle-rs/ruffle/ruffle.js"];
      let i = 0;
      const next = () => {
        if (i >= srcs.length) { rej(new Error("Ruffle не найден: положи распакованный эмулятор в папку ruffle/ рядом с index.html")); return; }
        const s = document.createElement("script");
        s.src = srcs[i++];
        s.onload = () => {
          try {
            if (!window.RufflePlayer) throw new Error("скрипт загружен, но window.RufflePlayer нет");
            res(window.RufflePlayer.newest());
          } catch (e) { rej(e); }
        };
        s.onerror = () => next();
        document.head.appendChild(s);
      };
      next();
    });
    return ruffleP;
  }

  async function discover(force) {
  const cache = Store.json(CKEY, null);
  if (!force && cache && Array.isArray(cache.list) && Date.now() - int(cache.at, 0) < 120000) return cache.list;
  const meta = new Map();
  const custom = Store.json("lug-swf-custom", {});
  try {
    const r = await fetch("games/manifest.json", { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      const arr = Array.isArray(j) ? j : (j && Array.isArray(j.games) ? j.games : []);
      arr.forEach(g => { if (g && g.file) meta.set(String(g.file).toLowerCase(), g); });
    }
  } catch (e) {}
  const found = new Map();
  const add = (file, extra) => {
    const f = String(file || "").trim();
    if (!/\.swf$/i.test(f)) return;
    const key = f.toLowerCase();
    const m = meta.get(key) || {};
    const c = custom[key] || {};
    const def = {
      file: f,
      title: c.title || m.title || pretty(f),
      desc: c.desc || m.desc || "",
      cover: c.cover || m.cover || "",
      width: int(m.width, 0),
      height: int(m.height, 0),
      src: m.src || "games/" + encodeURI(f),
      alt: (extra && extra.alt) || ""
    };
    found.set(key, def);
  };
    const repo = ghRepo();
    if (repo) {
      try {
        const r = await fetch("https://api.github.com/repos/" + repo + "/contents/games", { headers: { Accept: "application/vnd.github+json" } });
        if (r.ok) {
          const items = await r.json();
          (Array.isArray(items) ? items : []).forEach(it => { if (it && it.type === "file" && /\.swf$/i.test(it.name || "")) add(it.name, { alt: it.download_url || "" }); });
        }
      } catch (e) {}
    } else {
      try {
        const r = await fetch("games/", { cache: "no-store" });
        if (r.ok) {
          const ct = (r.headers.get("content-type") || "").toLowerCase();
          if (ct.indexOf("html") >= 0) {
            const txt = await r.text();
            const doc = new DOMParser().parseFromString(txt, "text/html");
            doc.querySelectorAll("a[href]").forEach(a => {
              const href = a.getAttribute("href") || "";
              if (/\.swf$/i.test(href) && !/^[a-z]+:/i.test(href) && href.indexOf("/") < 0) add(decodeURIComponent(href.split("/").pop()));
            });
          }
        }
      } catch (e) {}
    }
    meta.forEach((m, key) => { if (m && m.file && !found.has(key)) add(m.file, {}); });
    const list = [...found.values()].sort((a, b) => a.title.localeCompare(b.title, "ru"));
    Store.setJson(CKEY, { at: Date.now(), list });
    return list;
  }

  async function myRecord(game) {
    try {
      if (game === "meadow") {
        const { data } = await SB.from("scores").select("*").eq("user_id", ME.id).maybeSingle();
        return data ? { v: data.score, note: "ночь " + data.night + " · искр " + data.sparks } : null;
      }
      const { data } = await SB.from("game_scores").select("*").eq("user_id", ME.id).eq("game", game).maybeSingle();
      if (!data) return null;
      const m = data.meta || {};
      return { v: data.score, note: game === "slither" ? "жертв " + int(m.kills, 0) : game === "cookie" ? "раунд " + int(m.round, 1) : "принято " + int(m.done, 0) };
    } catch (e) { return null; }
  }

  async function board(box, game) {
    box.innerHTML = "";
    box.append(h("div", { class: "empty", text: "Считаем рекорды…" }));
    try {
      let rows = [];
      if (game === "meadow") {
        const old = await api.scores();
        rows = old.map(r => ({ id: r.user_id, p: r.p, v: r.score, note: "ночь " + r.night }));
      } else {
        const { data, error } = await SB.from("game_scores").select("*").eq("game", game).order("score", { ascending: false }).limit(15);
        if (error) throw error;
        const people = await profilesOf((data || []).map(r => r.user_id));
        rows = (data || []).map(r => ({ id: r.user_id, p: people[r.user_id], v: r.score, note: game === "slither" ? "жертв " + int(r.meta && r.meta.kills, 0) : game === "cookie" ? "раунд " + int(r.meta && r.meta.round, 1) : "принято " + int(r.meta && r.meta.done, 0) }));
      }
      const unit = (BUILT.find(b => b.score === game) || {}).unit || "";
      box.innerHTML = "";
      if (!rows.length) { box.append(h("div", { class: "empty", text: "Рекордов пока нет — будь первым." })); return; }
      const tbl = h("table", { class: "lb" }, [h("tr", {}, [h("th", { text: "#" }), h("th", { text: "Светляк" }), h("th", { text: "Примечание" }), h("th", { text: "Результат" })])]);
      rows.forEach((r, i) => tbl.append(h("tr", { class: r.id === ME.id ? "me" : "" }, [
        h("td", { text: String(i + 1) }),
        h("td", {}, [h("a", { class: "pl", href: "#/user/" + r.id }, [h("img", { src: avatar(r.p, 26), alt: "" }), fullName(r.p)])]),
        h("td", { class: "muted small", text: r.note }),
        h("td", {}, [h("b", { class: "mono", text: unit + r.v })])
      ])));
      box.append(tbl);
    } catch (e) { box.innerHTML = ""; box.append(h("div", { class: "empty", text: dbErr(e) })); }
  }

  async function pickSrc(def) {
    try {
      const r = await fetch(def.src, { method: "HEAD" });
      if (r.ok) return def.src;
    } catch (e) {}
    if (def.alt) return def.alt;
    return def.src;
  }

  async function launchSwf(def) {
    stopSwf();
    swfWrap.append(h("div", { class: "empty", style: { color: "#cfd8e3" }, text: "Загружаю Ruffle и flash-игру…" }));
    try {
      const ruffle = await loadRuffle();
      const url = await pickSrc(def);
      swfWrap.innerHTML = "";
      const frame = h("div", { class: "swf-frame" });
      swfWrap.append(frame);
      const player = ruffle.createPlayer();
      player.style.width = "100%";
      player.style.height = "100%";
      frame.append(player);
      swfPlayer = player;
      player.load({ url, backgroundColor: "#0b0b12", scale: "showAll", warnOnUnsupportedContent: false, logLevel: "error" });
      bumpSwfPlay("swf:" + def.file.toLowerCase());
    } catch (e) {
      swfWrap.innerHTML = "";
      swfWrap.append(h("div", { class: "empty", style: { color: "#ffb0b8", padding: "24px" }, text: String(e && e.message || e) }));
    }
  }

  function openGame(def, room) {
    stopAll();
    current = def;
    currentRoom = def.kind === "html5" ? (room || Store.get("lug-room-" + def.id, "") || CFG.room) : "";
    view = "play";
    catBox.hidden = true;
    playBox.hidden = false;
    boardBox.parentElement.hidden = def.kind !== "html5";
    if (boardHead) boardHead.textContent = "Таблица рекордов · " + def.title;
    headTitle.textContent = def.title;
    headBadge.textContent = def.kind === "html5" ? "HTML5 · онлайн" : "FLASH · ruffle";
    headBadge.className = "gm-kind2 " + def.kind;
    roomInput.hidden = def.kind !== "html5";
    roomInput.value = currentRoom;
    restartBtn.hidden = def.kind !== "html5";
    fsBtn.hidden = def.kind !== "swf";
    reloadBtn.hidden = def.kind !== "swf";
    mount.innerHTML = "";
    swfWrap = h("div", { class: "swf-stage" });
    if (def.kind === "html5") {
      mount.id = "mg-mount";
      swfWrap.style.border = "none";
      swfWrap.style.background = "transparent";
      swfWrap.style.minHeight = "0";
      mount.append(swfWrap);
      LAUNCH[def.id](swfWrap, currentRoom);
      board(boardBox, def.score);
    } else {
      mount.append(swfWrap);
      launchSwf(def);
    }
    Icons.sweep(playBox);
    setTimeout(() => { try { playBox.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }, 60);
  }

  function backToCatalog() {
    stopAll();
    view = "catalog";
    current = null;
    playBox.hidden = true;
    catBox.hidden = false;
    paintCatalog();
  }

  function cardNode(def) {
  const isSwf = def.kind === "swf";
  const plays = isSwf ? int(swfPlays()["swf:" + def.file.toLowerCase()], 0) : null;
  const cover = def.cover || "";
  const art = cover ? h("img", { class: "gm-cover", src: cover, alt: def.title }) : (isSwf ? h("span", { class: "gm-flashart", text: "SWF" }) : Icons.el(def.icon, "big"));
  const card = h("div", { class: "gm-card", style: { "--tint": def.tint || "#4a76a8" } }, [
    h("span", { class: "gm-kind" + (isSwf ? " flash" : ""), text: isSwf ? "FLASH" : "HTML5" }),
    h("div", { class: "art" }, [art]),
    h("h4", { text: def.title }),
    h("p", { text: def.desc || (isSwf ? "Flash-игра из папки games/, идёт через эмулятор Ruffle прямо в браузере." : "") }),
    h("div", { class: "meta" }, [
      isSwf ? h("span", { text: "запусков: " + plays }) : null,
      isSwf ? h("span", { class: "mono", text: def.file }) : null
    ]),
    h("div", { class: "row", style: { gap: "6px" } }, [
      h("button", { class: "btn pri", type: "button", onclick: () => openGame(def) }, [Icons.el("play"), " Играть"]),
      isSwf ? h("button", { class: "btn sm", type: "button", title: "Редактировать", onclick: () => editSwf(def) }, [Icons.el("edit")]) : null
    ])
  ]);
  return card;
}

function editSwf(def) {
  const title = h("input", { value: def.title, maxlength: "60" });
  const desc = h("textarea", { maxlength: "200", style: { minHeight: "60px" } });
  desc.value = def.desc || "";
  const cover = h("input", { value: def.cover || "", maxlength: "400", placeholder: "https://…/cover.jpg" });
  const save = h("button", { class: "btn pri", type: "button", text: "Сохранить" });
  const body = h("div", { class: "gc-form" }, [
    h("label", { class: "fld" }, [h("span", { text: "Название" }), title]),
    h("label", { class: "fld" }, [h("span", { text: "Описание" }), desc]),
    h("label", { class: "fld" }, [h("span", { text: "Обложка (URL картинки)" }), cover]),
    h("p", { class: "small muted", text: "Изменения сохраняются локально и применяются сразу. Для постоянного хранения добавь поля в manifest.json." })
  ]);
  const close = modal("Редактировать: " + def.file, body, c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), save]);
  save.addEventListener("click", () => {
    def.title = title.value.trim() || def.title;
    def.desc = desc.value.trim();
    def.cover = cover.value.trim();
    const custom = Store.json("lug-swf-custom", {});
    custom[def.file.toLowerCase()] = { title: def.title, desc: def.desc, cover: def.cover };
    Store.setJson("lug-swf-custom", custom);
    close();
    paintCatalog();
    toast("Сохранено", "ok");
  });
  setTimeout(() => title.focus(), 30);
}

  function paintCatalog() {
    const grid = el("gmGrid");
    if (!grid) return;
    grid.innerHTML = "";
    const all = [...BUILT.map(b => ({ ...b })), ...swfList.map(s => ({ ...s, kind: "swf", icon: "bolt", tint: "#a8323a" }))];
    if (!all.length) { grid.append(h("div", { class: "empty", text: "Игр пока нет" })); return; }
    all.forEach(def => grid.append(cardNode(def)));
    const cnt = el("gmCount");
    if (cnt) cnt.textContent = all.length + " шт · flash: " + swfList.length;
  }

  async function rescan(force, silent) {
    try {
      const list = await discover(force);
      const sig = list.map(x => x.file + "|" + x.src).join(",");
      swfList = list;
      if (sig !== lastScanSig) {
        lastScanSig = sig;
        if (view === "catalog") paintCatalog();
        if (!silent && list.length) toast("Flash-игр в каталоге: " + list.length, "ok");
      }
      return list;
    } catch (e) { return swfList; }
  }

  function exportManifest() {
    const payload = { games: swfList.map(g => ({ file: g.file, title: g.title, desc: g.desc || "", width: g.width || 0, height: g.height || 0 })) };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "manifest.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    toast("manifest.json скачан — нужен только для своего домена или описаний", "ok");
  }

  function howto() {
    modal("Как добавить flash-игру", h("div", { class: "gc-form" }, [
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "1. Распакуй Ruffle в папку ruffle/ рядом с index.html (там ruffle.js и wasm-файлы). Если папки нет, плеер сам возьмёт Ruffle с CDN." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "2. Брось .swf в games/ и закоммить: на github.io каталог игр опрашивает GitHub API и подхватывает файл сам, манифест не обязателен." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "3. Локально (python -m http.server и серверы с автоиндексом) список читается прямо из каталога. Обновление — при открытии раздела, каждые 2 минуты фоном и кнопкой «обновить каталог»." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "4. manifest.json нужен только чтобы задать красивые названия/описания или работать на своём домене: { \"games\": [ { \"file\": \"имя.swf\", \"title\": \"Название\", \"desc\": \"Описание\" } ] }." }),
      h("p", { class: "small muted", style: { lineHeight: "1.6" }, text: "Имена с пробелами и символами (&, -, скобки) поддерживаются: пути кодируются автоматически." })
    ]));
  }

  async function page(roomParam) {
    const main = el("main");
    main.innerHTML = "";
    view = "catalog";
    current = null;
    catBox = h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Игры луга", h("span", { class: "r" }, [h("span", { class: "small muted", id: "gmCount", text: "…" }), h("button", { class: "link-btn", type: "button", text: "обновить каталог", onclick: () => rescan(true).then(() => toast("Каталог обновлён", "ok")) }), h("button", { class: "link-btn", type: "button", text: "экспорт manifest.json", onclick: exportManifest }), h("button", { class: "link-btn", type: "button", text: "как добавить игру", onclick: howto })])]),
      h("div", { class: "bx-body" }, [h("div", { class: "gm-grid", id: "gmGrid" })])
    ]);
    headTitle = h("span", { class: "gm-ph-title", text: "" });
    headBadge = h("span", { class: "gm-kind2 html5", text: "" });
    roomInput = h("input", { maxlength: "24", style: { width: "130px" }, title: "Комната для онлайн-игры" });
    restartBtn = h("button", { class: "btn sm", type: "button", text: "перезапустить", onclick: () => { if (current) { Store.set("lug-room-" + current.id, roomInput.value.trim() || CFG.room); openGame(current, roomInput.value.trim()); } } });
    fsBtn = h("button", { class: "btn sm", type: "button", text: "во весь экран", onclick: () => { try { (swfWrap || document.body).requestFullscreen(); } catch (e) {} } });
    reloadBtn = h("button", { class: "btn sm", type: "button", text: "перезагрузить", onclick: () => { if (current && current.kind === "swf") launchSwf(current); } });
    mount = h("div", {});
    boardHead = h("span", { text: "Таблица рекордов" });
    boardBox = h("div", { class: "bx-body" });
    playBox = h("section", { class: "box" }, [
      h("div", { class: "bx-head swf-bar" }, [
        h("button", { class: "btn sm", type: "button", onclick: backToCatalog }, [Icons.el("prev"), " каталог"]),
        headTitle, headBadge,
        h("span", { class: "r" }, [roomInput, restartBtn, fsBtn, reloadBtn])
      ]),
      h("div", { class: "bx-body", style: { padding: "0" } }, [mount])
    ]);
    playBox.hidden = true;
    const boardSection = h("section", { class: "box" }, [h("div", { class: "bx-head" }, [boardHead]), boardBox]);
    main.append(catBox, playBox, boardSection);
    boardSection.hidden = true;
    await rescan(false, true);
    paintCatalog();
    if (roomParam) openGame(BUILT[0], roomParam);
    clearInterval(scanTimer);
    scanTimer = setInterval(() => { if (view === "catalog" && !document.hidden) rescan(false, true); }, 45000);
    pageOff.push(() => clearInterval(scanTimer));
    const onVis = () => { if (view === "catalog" && !document.hidden) rescan(false, true); };
    document.addEventListener("visibilitychange", onVis);
    pageOff.push(() => document.removeEventListener("visibilitychange", onVis));
  }

  function leavePage() {
    pageOff.forEach(f => { try { f(); } catch (e) {} });
    pageOff = [];
    clearInterval(scanTimer);
  }

  MG.page = page;
  MG.teardown = () => { stopAll(); leavePage(); };
  return { page, teardown: MG.teardown, openGame, rescan, BUILT };
})();
