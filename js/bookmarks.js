const Bookmarks = (() => {
  const KINDS = {
    post: { ru: "Запись", ic: "≡", c: "#4a76a8" },
    photo: { ru: "Фотография", ic: "▣", c: "#7ed321" },
    person: { ru: "Человек", ic: "☺", c: "#ffb703" },
    group: { ru: "Группа", ic: "❖", c: "#ff4fd8" },
    track: { ru: "Аудиозапись", ic: "♪", c: "#3fd8ff" },
    link: { ru: "Ссылка", ic: "🔗", c: "#b18cff" }
  };
  const ORDER = ["post", "photo", "person", "group", "track", "link"];
  let rows = [], sel = new Set(), undoBin = null, dragId = null, pageOff = [], gridOn = Store.get("lug-bm-grid", "0") === "1";
  let view = Store.json("lug-bm-view", { q: "", kind: "all", tag: "", sort: "new" });
  const views = () => { const a = Store.json("lug-bm-views", []); return Array.isArray(a) ? a : []; };
  const setViews = a => Store.setJson("lug-bm-views", a);
  const order = () => { const a = Store.json("lug-bm-order", []); return Array.isArray(a) ? a : []; };
  const setOrder = a => Store.setJson("lug-bm-order", a);
  const saveView = () => Store.setJson("lug-bm-view", view);
  const has = (kind, ref) => rows.some(b => b.kind === kind && String(b.ref) === String(ref));

  async function list() {
    const { data, error } = await SB.from("bookmarks").select("*").eq("owner", ME.id).order("pos", { ascending: true }).order("created_at", { ascending: false }).limit(400);
    if (error) throw error;
    rows = (data || []).map(b => ({ ...b, tags: Array.isArray(b.tags) ? b.tags : [] }));
    App.setBadge("bookmarks", rows.length);
    return rows;
  }

  async function add(item, silent) {
    if (has(item.kind, item.ref)) { if (!silent) toast("Уже в закладках", "warn"); return null; }
    const payload = {
      owner: ME.id, kind: item.kind, ref: String(item.ref || ""),
      title: String(item.title || "Без названия").slice(0, 120),
      subtitle: String(item.subtitle || "").slice(0, 160),
      note: String(item.note || "").slice(0, 600),
      tags: (item.tags || []).slice(0, 8).map(t => String(t).slice(0, 24)),
      accent: /^#[0-9a-f]{6}$/i.test(item.accent || "") ? item.accent : (KINDS[item.kind] || KINDS.link).c,
      thumb: String(item.thumb || ""), link: String(item.link || ""), pos: rows.length
    };
    const temp = { ...payload, id: -Date.now(), created_at: new Date().toISOString(), pending: true };
    rows.unshift(temp);
    App.setBadge("bookmarks", rows.length);
    Bus.emit("bookmarks");
    try {
      const { data, error } = await SB.from("bookmarks").insert(payload).select().single();
      if (error) throw error;
      const i = rows.indexOf(temp);
      if (i >= 0) rows[i] = { ...data, tags: data.tags || [] };
      App.setBadge("bookmarks", rows.length);
      Bus.emit("bookmarks");
      if (!silent) toast("Добавлено в закладки", "ok");
      return data;
    } catch (e) {
      rows = rows.filter(x => x !== temp);
      App.setBadge("bookmarks", rows.length);
      Bus.emit("bookmarks");
      if (!silent) fail(e, "Не сохранилось");
      return null;
    }
  }

  async function patch(id, p) {
    const b = rows.find(x => x.id === id);
    if (!b) return;
    const before = { ...b };
    Object.assign(b, p);
    Bus.emit("bookmarks");
    try {
      const { error } = await SB.from("bookmarks").update(p).eq("id", id);
      if (error) throw error;
    } catch (e) { Object.assign(b, before); Bus.emit("bookmarks"); fail(e, "Не сохранилось"); }
  }

  async function removeMany(ids) {
    const backup = rows.filter(b => ids.includes(b.id));
    if (!backup.length) return;
    rows = rows.filter(b => !ids.includes(b.id));
    ids.forEach(i => sel.delete(i));
    undoBin = backup;
    App.setBadge("bookmarks", rows.length);
    Bus.emit("bookmarks");
    try {
      const { error } = await SB.from("bookmarks").delete().in("id", ids);
      if (error) throw error;
      toast(backup.length === 1 ? "Закладка удалена" : "Удалено закладок: " + backup.length, "ok");
    } catch (e) { rows = rows.concat(backup); App.setBadge("bookmarks", rows.length); Bus.emit("bookmarks"); fail(e); }
  }

  async function restore() {
    if (!undoBin) return;
    const back = undoBin; undoBin = null;
    Bus.emit("bookmarks");
    try {
      for (const b of back) {
        const { data, error } = await SB.from("bookmarks").insert({ owner: ME.id, kind: b.kind, ref: b.ref, title: b.title, subtitle: b.subtitle, note: b.note, tags: b.tags, accent: b.accent, thumb: b.thumb, link: b.link, pos: b.pos }).select().single();
        if (error) throw error;
        rows.unshift({ ...data, tags: data.tags || [] });
      }
      App.setBadge("bookmarks", rows.length);
      Bus.emit("bookmarks");
      toast("Возвращено на место", "ok");
    } catch (e) { fail(e, "Не вернулось"); }
  }

  function tile(b, size) {
    const k = KINDS[b.kind] || KINDS.link;
    if (b.kind === "photo" && b.thumb) return h("img", { class: "bm-thumb", src: b.thumb, alt: "", style: { width: size + "px", height: size + "px" } });
    if (b.kind === "person") return h("img", { class: "bm-thumb", src: avatar({ id: b.ref, name: b.title, color: b.accent }, size), alt: "", style: { width: size + "px", height: size + "px" } });
    return h("div", { class: "bm-tile", style: { width: size + "px", height: size + "px", background: "linear-gradient(150deg," + b.accent + ",#1b2233)" } }, [h("span", { text: k.ic })]);
  }

  function openTarget(b) {
    if (!b.link) { toast("У закладки нет адреса", "warn"); return; }
    if (/^https?:/i.test(b.link)) window.open(b.link, "_blank", "noopener");
    else App.go(b.link);
  }

  function tagRow(b, onEdit) {
    const wrap = h("div", { class: "bm-tags" });
    (b.tags || []).forEach(t => wrap.append(h("button", { class: "bm-tag", type: "button", text: "#" + t, title: "Фильтровать по тегу", onclick: () => { view.tag = t; saveView(); Bus.emit("bookmarks"); } })));
    if (onEdit) wrap.append(h("button", { class: "bm-tag add", type: "button", text: "+ тег", onclick: onEdit }));
    return wrap;
  }

  function editor(b, done) {
    const title = h("input", { value: b.title, maxlength: "120" });
    const note = h("textarea", { maxlength: "600", style: { minHeight: "80px" }, placeholder: "Зачем сохранил, что напомнить" });
    note.value = b.note || "";
    const tags = h("input", { value: (b.tags || []).join(", "), placeholder: "через запятую: музыка, ночь, потом" });
    const save = h("button", { class: "btn pri", type: "button", text: "Сохранить" });
    const close = modal("Изменить закладку", h("div", { class: "gc-form" }, [
      h("label", { class: "fld" }, [h("span", { text: "Название" }), title]),
      h("label", { class: "fld" }, [h("span", { text: "Заметка" }), note]),
      h("label", { class: "fld" }, [h("span", { text: "Теги" }), tags])
    ]), c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), save]);
    save.addEventListener("click", async () => {
      save.disabled = true;
      await patch(b.id, { title: title.value.trim().slice(0, 120) || b.title, note: note.value.trim().slice(0, 600), tags: tags.value.split(",").map(s => s.trim().replace(/^#/, "")).filter(Boolean).slice(0, 8) });
      close(); done && done();
    });
    setTimeout(() => title.focus(), 30);
  }

  function drawer(b, done) {
    const k = KINDS[b.kind] || KINDS.link;
    const body = h("div", {}, [
      h("div", { class: "bm-dr-head" }, [tile(b, 72), h("div", { style: { minWidth: "0" } }, [h("div", { class: "bm-dr-t", text: b.title }), h("div", { class: "small muted", text: b.subtitle || k.ru })])]),
      h("table", { class: "info-tbl", style: { marginTop: "12px" } }, [
        h("tr", {}, [h("td", { text: "Тип:" }), h("td", { text: k.ru })]),
        h("tr", {}, [h("td", { text: "Сохранено:" }), h("td", { text: ago(b.created_at) })]),
        h("tr", {}, [h("td", { text: "Адрес:" }), h("td", { text: b.link || "—" })]),
        h("tr", {}, [h("td", { text: "Заметка:" }), h("td", { text: b.note || "пусто" })])
      ]),
      h("div", { style: { marginTop: "10px" } }, [tagRow(b, () => { close(); editor(b, done); })]),
      h("div", { class: "row", style: { marginTop: "14px" } }, [
        h("button", { class: "btn pri", type: "button", text: "Открыть", onclick: () => { close(); openTarget(b); } }),
        h("button", { class: "btn", type: "button", text: "Изменить", onclick: () => { close(); editor(b, done); } }),
        h("button", { class: "btn dgr", type: "button", text: "Удалить", onclick: () => { close(); removeMany([b.id]); } })
      ])
    ]);
    const close = modal("Закладка", body);
  }

  async function sources(kind, q) {
    const s = q.replace(/[%,()]/g, "").trim();
    if (kind === "person") return (await api.people(s, 12)).map(p => ({ kind: "person", ref: p.id, title: fullName(p), subtitle: p.status || p.city || "светляк луга", accent: p.color, link: "#/user/" + p.id }));
    if (kind === "group") {
      const gs = await api.groups();
      return gs.filter(g => !s || g.name.toLowerCase().includes(s.toLowerCase())).slice(0, 12).map(g => ({ kind: "group", ref: g.id, title: g.name, subtitle: g.members + " участников · " + (g.about || ""), accent: g.tint, link: "#/group/" + g.id }));
    }
    if (kind === "track") {
      let r = SB.from("tracks").select("*").order("plays", { ascending: false }).limit(14);
      if (s) r = r.ilike("title", "%" + s + "%");
      const { data, error } = await r;
      if (error) throw error;
      return (data || []).map(t => ({ kind: "track", ref: t.id, title: t.title, subtitle: t.artist + " · " + Math.floor(t.duration / 60) + ":" + String(t.duration % 60).padStart(2, "0"), accent: t.recipe && t.recipe.mood === "chip" ? "#ff4fd8" : "#3fd8ff", link: "#/music" }));
    }
    if (kind === "photo") {
      let r = SB.from("photos").select("*").order("created_at", { ascending: false }).limit(14);
      if (s) r = r.ilike("caption", "%" + s + "%");
      const { data, error } = await r;
      if (error) throw error;
      const people = await profilesOf((data || []).map(p => p.owner));
      return (data || []).map(p => ({ kind: "photo", ref: p.id, title: p.caption || "Фотография " + p.id, subtitle: fullName(people[p.owner]) + " · " + ago(p.created_at), accent: "#7ed321", thumb: p.data, link: p.owner === ME.id ? "#/photos" : "#/user/" + p.owner }));
    }
    let r = SB.from("posts").select("*").order("created_at", { ascending: false }).limit(14);
    if (s) r = r.ilike("body", "%" + s + "%");
    const { data, error } = await r;
    if (error) throw error;
    const people = await profilesOf((data || []).map(p => p.author));
    return (data || []).map(p => ({ kind: "post", ref: p.id, title: String(p.body).slice(0, 70), subtitle: fullName(people[p.author]) + " · " + ago(p.created_at), accent: "#4a76a8", link: p.author === ME.id ? "#/profile" : "#/user/" + p.author }));
  }

  function capture(done) {
    let kind = "post";
    const tabs = h("div", { class: "tabs bm-cap-tabs" });
    const search = h("input", { placeholder: "Поиск внутри раздела", style: { width: "100%" } });
    const results = h("div", { class: "bm-cap-list" });
    const linkForm = h("div", { class: "gc-form" });
    const url = h("input", { placeholder: "https://…", maxlength: "400" });
    const lt = h("input", { placeholder: "Название ссылки", maxlength: "120" });
    const ln = h("textarea", { placeholder: "Заметка", maxlength: "600", style: { minHeight: "60px" } });
    const lg = h("input", { placeholder: "теги через запятую" });
    const lbtn = h("button", { class: "btn pri", type: "button", text: "Сохранить ссылку" });
    linkForm.append(h("label", { class: "fld" }, [h("span", { text: "Адрес" }), url]), h("label", { class: "fld" }, [h("span", { text: "Название" }), lt]), h("label", { class: "fld" }, [h("span", { text: "Заметка" }), ln]), h("label", { class: "fld" }, [h("span", { text: "Теги" }), lg]), lbtn);
    const body = h("div", {}, [tabs, h("div", { style: { padding: "10px 0" } }, [search]), results, linkForm]);
    const close = modal("Добавить закладку", body);
    const paintResults = async () => {
      results.innerHTML = "";
      results.append(h("div", { class: "empty", text: "Ищем…" }));
      try {
        const list = await sources(kind, search.value);
        results.innerHTML = "";
        if (!list.length) { results.append(h("div", { class: "empty", text: "Ничего не нашлось" })); return; }
        list.forEach(it => {
          const already = has(it.kind, it.ref);
          const btn = h("button", { class: "btn sm " + (already ? "" : "pri"), type: "button", text: already ? "✓ есть" : "+ сохранить", disabled: already });
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            const tags = lg.value.split(",").map(s => s.trim().replace(/^#/, "")).filter(Boolean);
            let thumb = "";
            if (it.kind === "photo" && it.thumb) { try { thumb = await shrinkData(it.thumb, 96); } catch (e) { thumb = ""; } }
            const r = await add({ ...it, thumb, tags });
            if (r) { btn.textContent = "✓ есть"; done && done(); } else btn.disabled = false;
          });
          results.append(h("div", { class: "bm-cap-row" }, [
            tile({ ...it, accent: it.accent || KINDS[it.kind].c, thumb: it.thumb }, 36),
            h("div", { style: { flex: "1", minWidth: "0" } }, [h("div", { class: "bm-cap-t", text: it.title }), h("div", { class: "small muted", text: it.subtitle })]),
            btn
          ]));
        });
      } catch (e) { results.innerHTML = ""; results.append(h("div", { class: "empty", text: dbErr(e) })); }
    };
    const setKind = k => {
      kind = k;
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === k));
      const isLink = k === "link";
      linkForm.hidden = !isLink;
      results.hidden = isLink;
      search.hidden = isLink;
      if (!isLink) paintResults();
    };
    ORDER.forEach(k => {
      const b = h("button", { type: "button", "data-k": k, class: k === kind ? "on" : "", text: KINDS[k].ic + " " + KINDS[k].ru });
      b.addEventListener("click", () => setKind(k));
      tabs.append(b);
    });
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(paintResults, 220); });
    lbtn.addEventListener("click", async () => {
      const u = url.value.trim();
      if (!/^https?:\/\/.+/i.test(u)) { toast("Нужен адрес вида https://…", "warn"); url.focus(); return; }
      lbtn.disabled = true;
      let host = u;
      try { host = new URL(u).hostname.replace(/^www\./, ""); } catch (e) {}
      const r = await add({ kind: "link", ref: u, title: lt.value.trim() || host, subtitle: host, note: ln.value.trim(), tags: lg.value.split(",").map(s => s.trim().replace(/^#/, "")).filter(Boolean), accent: "#b18cff", link: u });
      lbtn.disabled = false;
      if (r) { close(); done && done(); }
    });
    setKind("post");
    setTimeout(() => search.focus(), 40);
  }

  function shrinkData(dataUrl, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onerror = () => rej(new Error("img"));
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.width * s)); cv.height = Math.max(1, Math.round(img.height * s));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL("image/jpeg", .7));
      };
      img.src = dataUrl;
    });
  }

  async function starter(done) {
    try {
      const gs = (await api.groups()).filter(g => !g.owner).slice(0, 3);
      const { data: ts } = await SB.from("tracks").select("*").is("owner", null).order("plays", { ascending: false }).limit(3);
      let n = 0;
      for (const g of gs) if (await add({ kind: "group", ref: g.id, title: g.name, subtitle: g.about, accent: g.tint, link: "#/group/" + g.id, tags: ["луг"] }, true)) n++;
      for (const t of (ts || [])) if (await add({ kind: "track", ref: t.id, title: t.title, subtitle: t.artist, accent: "#3fd8ff", link: "#/music", tags: ["музыка"] }, true)) n++;
      toast(n ? "Стартовый набор собран: " + n : "Всё уже в закладках", n ? "ok" : "warn");
      done && done();
    } catch (e) { fail(e); }
  }

  function visible() {
    let l = rows.slice();
    const q = (view.q || "").trim().toLowerCase();
    if (q) l = l.filter(b => (b.title + " " + b.subtitle + " " + b.note + " " + (b.tags || []).join(" ")).toLowerCase().includes(q));
    if (view.kind !== "all") l = l.filter(b => b.kind === view.kind);
    if (view.tag) l = l.filter(b => (b.tags || []).includes(view.tag));
    if (view.sort === "old") l.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    else if (view.sort === "title") l.sort((a, b) => a.title.localeCompare(b.title, "ru"));
    else if (view.sort === "kind") l.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.title.localeCompare(b.title, "ru"));
    else if (view.sort === "custom") { const o = order(); l.sort((a, b) => { const x = o.indexOf(a.id), y = o.indexOf(b.id); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y); }); }
    else l.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return l;
  }

  async function page() {
    const main = el("main");
    main.innerHTML = "";
    const savedBar = h("div", { class: "bm-views" });
    const tabs = h("div", { class: "tabs" });
    const search = h("input", { placeholder: "Поиск по названию, заметке и тегам", value: view.q || "", style: { flex: "1", minWidth: "160px" } });
    const tagSel = h("select", {});
    const sort = h("select", {}, [["new", "Сначала новые"], ["old", "Сначала старые"], ["title", "По названию"], ["kind", "По типу"], ["custom", "Мой порядок"]].map(([k, r]) => h("option", { value: k, text: r })));
    sort.value = view.sort;
    const gridBtn = h("button", { class: "btn sm" + (gridOn ? " pri" : ""), type: "button", text: gridOn ? "▦ плитки" : "☰ список" });
    const addBtn = h("button", { class: "btn pri", type: "button", text: "+ Добавить" });
    const saveViewBtn = h("button", { class: "btn sm", type: "button", text: "Сохранить вид" });
    const bulk = h("div", { class: "mu-bulk" });
    const undo = h("div", { class: "mu-undo" });
    const quick = h("div", { class: "bm-quick" });
    const list = h("div", { class: "bx-body bm-list" });
    const stats = h("div", { class: "bm-stats" });
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои закладки", h("span", { class: "r" }, [h("span", { class: "small muted", text: "всё, что не хочется потерять" })])]),
      tabs,
      h("div", { class: "bx-body" }, [stats, savedBar, h("div", { class: "row", style: { marginTop: "10px" } }, [search, tagSel, sort, gridBtn, addBtn, saveViewBtn]), bulk, undo, quick]),
      list
    ]));

    const paintStats = () => {
      stats.innerHTML = "";
      const total = rows.length;
      stats.append(h("div", { class: "bm-stat total" }, [h("b", { text: String(total) }), h("span", { text: "всего" })]));
      ORDER.forEach(k => {
        const n = rows.filter(b => b.kind === k).length;
        const c = h("button", { class: "bm-stat" + (view.kind === k ? " on" : ""), type: "button", style: { "--c": KINDS[k].c } }, [h("b", { text: String(n) }), h("span", { text: KINDS[k].ru })]);
        c.addEventListener("click", () => { view.kind = view.kind === k ? "all" : k; saveView(); paint(); });
        stats.append(c);
      });
    };
    const paintViews = () => {
      savedBar.innerHTML = "";
      const vs = views();
      if (!vs.length) { savedBar.hidden = true; return; }
      savedBar.hidden = false;
      savedBar.append(h("span", { class: "small muted", text: "Виды:" }));
      vs.forEach((v, i) => {
        const chip = h("div", { class: "bm-view" }, [
          h("button", { type: "button", text: v.name, onclick: () => { view = { ...v.state }; search.value = view.q || ""; sort.value = view.sort; paint(); } }),
          h("button", { class: "x", type: "button", text: "×", title: "Удалить вид", onclick: () => { const a = views(); a.splice(i, 1); setViews(a); paintViews(); } })
        ]);
        savedBar.append(chip);
      });
    };
    const paintTags = () => {
      const all = [...new Set(rows.flatMap(b => b.tags || []))].sort((a, b) => a.localeCompare(b, "ru"));
      tagSel.innerHTML = "";
      tagSel.append(h("option", { value: "", text: "Все теги" }));
      all.forEach(t => tagSel.append(h("option", { value: t, text: "#" + t })));
      tagSel.value = all.includes(view.tag) ? view.tag : "";
      if (!all.includes(view.tag)) view.tag = "";
    };
    const paintBulk = () => {
      bulk.innerHTML = "";
      if (!sel.size) { bulk.hidden = true; return; }
      bulk.hidden = false;
      bulk.append(h("span", { class: "small", text: "Выбрано: " + sel.size }),
        h("button", { class: "btn sm", type: "button", text: "Добавить тег", onclick: () => {
          const inp = h("input", { placeholder: "например: ночь", maxlength: "24" });
          const ok = h("button", { class: "btn pri", type: "button", text: "Добавить" });
          const c = modal("Тег для выбранных", inp, cl => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: cl }), ok]);
          ok.addEventListener("click", async () => {
            const t = inp.value.trim().replace(/^#/, "").slice(0, 24);
            if (!t) return;
            const ids = [...sel];
            c();
            for (const id of ids) { const b = rows.find(x => x.id === id); if (b && !(b.tags || []).includes(t)) await patch(id, { tags: [...(b.tags || []), t].slice(0, 8) }); }
            sel.clear(); paint(); toast("Тег добавлен", "ok");
          });
          setTimeout(() => inp.focus(), 30);
        } }),
        h("button", { class: "btn dgr sm", type: "button", text: "Удалить", onclick: () => confirmBox("Удалить закладки?", "Будет удалено: " + sel.size + ". Несколько секунд можно вернуть.", () => removeMany([...sel]), true) }),
        h("button", { class: "btn sm", type: "button", text: "Снять", onclick: () => { sel.clear(); paint(); } }));
    };
    const paintUndo = () => {
      undo.innerHTML = "";
      if (!undoBin) { undo.hidden = true; return; }
      undo.hidden = false;
      undo.append(h("span", { class: "small", text: "Удалено: " + undoBin.length }),
        h("button", { class: "btn sm", type: "button", text: "Вернуть", onclick: async () => { await restore(); paint(); } }),
        h("button", { class: "link-btn", type: "button", text: "забыть", onclick: () => { undoBin = null; paintUndo(); } }));
    };
    const paintQuick = async () => {
      quick.innerHTML = "";
      if (rows.length > 5) { quick.hidden = true; return; }
      quick.hidden = false;
      quick.append(h("div", { class: "small muted", style: { marginBottom: "6px" }, text: "Быстрое добавление — свежее с луга" }));
      const strip = h("div", { class: "bm-strip" });
      quick.append(strip);
      try {
        const pool = [];
        for (const k of ["track", "group", "post", "photo"]) {
          const s = await sources(k, "");
          s.filter(x => !has(x.kind, x.ref)).slice(0, 2).forEach(x => pool.push(x));
        }
        if (!pool.length) { strip.append(h("span", { class: "small muted", text: "Всё свежее уже сохранено" })); return; }
        pool.forEach(it => {
          const card = h("button", { class: "bm-quick-card", type: "button", style: { "--c": it.accent || KINDS[it.kind].c } }, [
            tile({ ...it, accent: it.accent || KINDS[it.kind].c }, 34),
            h("span", { class: "t", text: it.title }),
            h("span", { class: "k", text: KINDS[it.kind].ru })
          ]);
          card.addEventListener("click", async () => {
            let thumb = "";
            if (it.kind === "photo" && it.thumb) { try { thumb = await shrinkData(it.thumb, 96); } catch (e) {} }
            await add({ ...it, thumb });
            paint();
          });
          strip.append(card);
        });
      } catch (e) { strip.append(h("span", { class: "small muted", text: "Не удалось подсказать" })); }
    };
    const paint = () => {
      paintStats(); paintTags(); paintBulk(); paintUndo(); paintViews();
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === view.kind));
      const vis = visible();
      list.className = "bx-body bm-list" + (gridOn ? " grid" : "");
      list.innerHTML = "";
      if (!rows.length) {
        list.append(h("div", { class: "bm-empty" }, [
          h("div", { class: "bm-empty-art" }, [h("i")]),
          h("h3", { text: "Закладок пока нет" }),
          h("p", { text: "Сохраняй записи, фотографии, людей, группы, аудиозаписи и ссылки — всё ляжет сюда, с заметками и тегами." }),
          h("div", { class: "row", style: { justifyContent: "center" } }, [
            h("button", { class: "btn pri", type: "button", text: "+ Добавить первое", onclick: () => capture(paint) }),
            h("button", { class: "btn", type: "button", text: "Собрать стартовый набор", onclick: () => starter(paint) })
          ])
        ]));
        return;
      }
      if (!vis.length) { list.append(h("div", { class: "empty", text: "Под фильтр ничего не подошло — сбрось поиск или тег." })); return; }
      vis.forEach(b => {
        const cb = h("input", { type: "checkbox", class: "mu-cb" });
        cb.checked = sel.has(b.id);
        cb.addEventListener("change", () => { cb.checked ? sel.add(b.id) : sel.delete(b.id); paintBulk(); });
        const nameBtn = h("button", { class: "bm-name", type: "button", text: b.title });
        nameBtn.addEventListener("click", () => drawer(b, paint));
        const openBtn = h("button", { class: "btn sm", type: "button", text: "Открыть", onclick: () => openTarget(b) });
        const row = h("div", { class: "bm-row" + (b.pending ? " pending" : ""), "data-id": String(b.id) }, [
          h("span", { class: "mu-grip", text: view.sort === "custom" ? "⠿" : "" }),
          cb,
          tile(b, gridOn ? 64 : 42),
          h("div", { class: "bm-body" }, [
            nameBtn,
            h("div", { class: "bm-sub", text: b.subtitle || KINDS[b.kind].ru }),
            b.note ? h("div", { class: "bm-note", text: b.note }) : null,
            tagRow(b, () => editor(b, paint))
          ]),
          h("span", { class: "bm-kind", style: { "--c": KINDS[b.kind].c }, text: KINDS[b.kind].ic + " " + KINDS[b.kind].ru }),
          h("span", { class: "bm-date mono", text: ago(b.created_at) }),
          h("div", { class: "bm-acts" }, [openBtn, h("button", { class: "btn sm", type: "button", text: "✎", title: "Изменить", onclick: () => editor(b, paint) }), h("button", { class: "btn dgr sm", type: "button", text: "×", title: "Удалить", onclick: () => removeMany([b.id]) })])
        ]);
        if (view.sort === "custom") {
          row.draggable = true;
          row.addEventListener("dragstart", () => { dragId = b.id; row.classList.add("drag"); });
          row.addEventListener("dragend", () => { dragId = null; row.classList.remove("drag"); });
          row.addEventListener("dragover", e => { e.preventDefault(); row.classList.add("over"); });
          row.addEventListener("dragleave", () => row.classList.remove("over"));
          row.addEventListener("drop", async e => {
            e.preventDefault(); row.classList.remove("over");
            if (dragId == null || dragId === b.id) return;
            const ids = visible().map(x => x.id);
            const from = ids.indexOf(dragId), to = ids.indexOf(b.id);
            ids.splice(to, 0, ids.splice(from, 1)[0]);
            setOrder(ids); paint();
            for (let i = 0; i < ids.length; i++) { const r = rows.find(x => x.id === ids[i]); if (r && r.pos !== i) { r.pos = i; SB.from("bookmarks").update({ pos: i }).eq("id", ids[i]).then(() => {}).catch(() => {}); } }
          });
        }
        list.append(row);
      });
    };

    [["all", "Все"], ...ORDER.map(k => [k, KINDS[k].ru])].forEach(([k, label]) => {
      const b = h("button", { type: "button", "data-k": k, class: k === view.kind ? "on" : "", text: label, onclick: () => { view.kind = k; saveView(); paint(); } });
      tabs.append(b);
    });
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { view.q = search.value; saveView(); paint(); }, 200); });
    tagSel.addEventListener("change", () => { view.tag = tagSel.value; saveView(); paint(); });
    sort.addEventListener("change", () => { view.sort = sort.value; if (view.sort === "custom" && !order().length) setOrder(rows.map(b => b.id)); saveView(); paint(); });
    gridBtn.addEventListener("click", () => { gridOn = !gridOn; Store.set("lug-bm-grid", gridOn ? "1" : "0"); gridBtn.textContent = gridOn ? "▦ плитки" : "☰ список"; gridBtn.classList.toggle("pri", gridOn); paint(); });
    addBtn.addEventListener("click", () => capture(paint));
    saveViewBtn.addEventListener("click", () => {
      const inp = h("input", { placeholder: "Название вида", maxlength: "30", value: (view.kind === "all" ? "Всё" : KINDS[view.kind].ru) + (view.tag ? " #" + view.tag : "") });
      const ok = h("button", { class: "btn pri", type: "button", text: "Сохранить" });
      const c = modal("Сохранить текущий вид", inp, cl => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: cl }), ok]);
      ok.addEventListener("click", () => { const n = inp.value.trim(); if (!n) return; const a = views(); a.push({ name: n.slice(0, 30), state: { ...view } }); setViews(a.slice(-8)); c(); paintViews(); toast("Вид сохранён", "ok"); });
      setTimeout(() => inp.focus(), 30);
    });

    try { await list(); } catch (e) { list.innerHTML = ""; list.append(h("div", { class: "empty", text: dbErr(e) })); return; }
    paint();
    paintQuick();
    pageOff.push(Bus.on("bookmarks", () => { if (list.isConnected) paint(); }));
    const off = Bus.on("route", () => { pageOff.forEach(f => f()); pageOff = []; off(); });
  }

  function leavePage() { pageOff.forEach(f => { try { f(); } catch (e) {} }); pageOff = []; sel.clear(); }
  async function count() { try { const { count: n } = await SB.from("bookmarks").select("id", { count: "exact", head: true }).eq("owner", ME.id); return int(n, 0); } catch (e) { return 0; } }
  function boot() { const b = el("globalBookmark"); if (b) { b.hidden = false; b.onclick = () => capture(() => Bus.emit("bookmarks")); } }

  return { page, leavePage, capture, count, boot, add };
})();
