const Games = (() => {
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

  async function discover() {
    const out = new Map();
    const add = (file, meta) => {
      const f = String(file || "").trim();
      if (!/\.swf$/i.test(f)) return;
      const key = f.toLowerCase();
      if (out.has(key)) { Object.assign(out.get(key), meta || {}); return; }
      out.set(key, Object.assign({ file: f, title: pretty(f), desc: "", src: "games/" + encodeURI(f) }, meta || {}));
    };
    try {
      const r = await fetch("games/manifest.json", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        const arr = Array.isArray(j) ? j : (j && Array.isArray(j.games) ? j.games : []);
        arr.forEach(g => { if (g && g.file) add(g.file, { title: g.title || pretty(g.file), desc: g.desc || "", width: int(g.width, 0), height: int(g.height, 0), src: g.src ? String(g.src) : "games/" + encodeURI(g.file) }); });
      }
    } catch (e) {}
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
    try {
      if (window.SB) {
        const l = await SB.storage.from("lug-games").list("", { limit: 100 });
        (l.data || []).forEach(o => { if (/\.swf$/i.test(o.name)) add(o.name, { src: SB.storage.from("lug-games").getPublicUrl(o.name).publicUrl }); });
      }
    } catch (e) {}
    return [...out.values()].sort((a, b) => a.title.localeCompare(b.title, "ru"));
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

  async function launchSwf(def) {
    stopSwf();
    swfWrap.append(h("div", { class: "empty", style: { color: "#cfd8e3" }, text: "Загружаю Ruffle и flash-игру…" }));
    try {
      const ruffle = await loadRuffle();
      swfWrap.innerHTML = "";
      const frame = h("div", { class: "swf-frame" });
      swfWrap.append(frame);
      const player = ruffle.createPlayer();
      player.style.width = "100%";
      player.style.height = "100%";
      frame.append(player);
      swfPlayer = player;
      player.load({ url: def.src, backgroundColor: "#0b0b12", scale: "showAll", warnOnUnsupportedContent: false, logLevel: "error" });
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
    boardBox.hidden = def.kind !== "html5";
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
      mount.append(swfWrap);
      swfWrap.style.border = "none";
      swfWrap.style.background = "transparent";
      swfWrap.style.minHeight = "0";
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
    const card = h("div", { class: "gm-card", style: { "--tint": def.tint || "#4a76a8" } }, [
      h("span", { class: "gm-kind" + (isSwf ? " flash" : ""), text: isSwf ? "FLASH" : "HTML5" }),
      h("div", { class: "art" }, [isSwf ? h("span", { class: "gm-flashart", text: "SWF" }) : Icons.el(def.icon, "big")]),
      h("h4", { text: def.title }),
      h("p", { text: def.desc || (isSwf ? "Flash-игра из папки games/, идёт через эмулятор Ruffle прямо в браузере." : "") }),
      h("div", { class: "meta" }, [
        h("span", { text: isSwf ? "запусков: " + plays : "" }),
        isSwf ? h("span", { class: "mono", text: def.file }) : null
      ]),
      h("button", { class: "btn pri", type: "button", onclick: () => openGame(def) }, [Icons.el("play"), " Играть"])
    ]);
    return card;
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

  async function rescan(silent) {
    const list = await discover();
    const sig = list.map(x => x.file + "|" + x.src).join(",");
    swfList = list;
    if (sig !== lastScanSig) {
      lastScanSig = sig;
      if (view === "catalog") paintCatalog();
      if (!silent && list.length) toast("Flash-игр в каталоге: " + list.length, "ok");
    }
    return list;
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
    toast("manifest.json скачан — положи его в games/ и закоммить", "ok");
  }

  function howto() {
    modal("Как добавить flash-игру", h("div", { class: "gc-form" }, [
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "1. Распакуй Ruffle в папку ruffle/ рядом с index.html (там должен лежать ruffle.js и wasm-файлы)." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "2. Брось файл игры в games/ — например games/рандом_игра.swf." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "3. Локально (python -m http.server и любые серверы с автоиндексом) игра появится сама: раздел сканирует список каталога при каждом открытии и каждые 45 секунд." }),
      h("p", { style: { lineHeight: "1.65", fontSize: "12px" }, text: "4. На GitHub Pages листинга каталога нет, поэтому нажми «экспорт manifest.json», положи файл в games/ и закоммить: дальше новые игры добавляются одной строкой в манифест или загрузкой в бакет lug-games." }),
      h("p", { class: "small muted", style: { lineHeight: "1.6" }, text: "Формат строки манифеста: { \"file\": \"имя.swf\", \"title\": \"Название\", \"desc\": \"Описание\", \"width\": 800, \"height\": 600 }. Поля кроме file необязательны." })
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
    fsBtn = h("button", { class: "btn sm", type: "button", text: "во весь экран", onclick: () => { const w = swfWrap && swfWrap.firstElementChild ? swfWrap : null; try { (w || document.body).requestFullscreen(); } catch (e) {} } });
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
    main.append(catBox, playBox, h("section", { class: "box", id: "gmBoardBox" }, [h("div", { class: "bx-head" }, [boardHead]), boardBox]));
    boardBox.parentElement.hidden = true;
    await rescan(true);
    paintCatalog();
    if (roomParam) openGame(BUILT[0], roomParam);
    clearInterval(scanTimer);
    scanTimer = setInterval(() => { if (view === "catalog" && !document.hidden) rescan(true); }, 45000);
    pageOff.push(() => clearInterval(scanTimer));
    const onVis = () => { if (view === "catalog" && !document.hidden) rescan(true); };
    document.addEventListener("visibilitychange", onVis);
    pageOff.push(() => document.removeEventListener("visibilitychange", onVis));
    pageOff.push(Bus.on("route", p => { if (!String(p || "").startsWith("/games")) { clearInterval(scanTimer); } }));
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
