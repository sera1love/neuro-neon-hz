const Games = (() => {
  const CATALOG = [
    { k: "meadow", ic: "spark", name: "Неоновый луг", room: "meadow", unit: "★ ", tint: "#7c4dff", desc: "Бесконечный ночной луг для любого числа светляков. Собирай искры, вливай их в маяки, качай восемь апгрейдов и не дай теням выпить твой жар. Каждые четыре маяка — новая ночь.", rules: ["WASD — лететь, Shift — рывок за энергию", "E держать у маяка — вливать, вдвоём резонанс ×1.5", "Space — импульс: отбрасывает соседей и оглушает теней", "F — перелёт к зажжённому маяку, Q — подарить энергию"] },
    { k: "bottle", ic: "bottle", name: "Бутылочка", room: "bottle", unit: "★ ", tint: "#c2417f", desc: "Та самая бутылочка. Крутишь — горлышко указывает на человека, выбираешь ему действие из трёх, он принимает или уворачивается. Никакой правды на слово: всё происходит здесь и попадает в ленту.", rules: ["Пробел или кнопка — крутить бутылку", "Клавиши 1–3 — выбрать действие из карточек", "Цель решает: принять или отбиться", "Принято — очки обоим, уворот — очки только цели"] },
    { k: "cookie", ic: "cookie", name: "Печенька", room: "cookie", unit: "", tint: "#b07a2a", desc: "Взбиваешь сливки и ловишь метку в зелёной зоне. Промахнулся — сливки шлёпаются на печеньку, и ты не проиграл, а выиграл: обязан её съесть. Съеденные печеньки и есть очки.", rules: ["Пробел или клик по сцене — старт и стоп метки", "Попал в зону — миска идёт дальше", "Промахнулся — забираешь печеньку и ешь её", "Каждый раунд зона уже, а метка быстрее"] },
    { k: "slither", ic: "snake", name: "Слизарио", room: "slither", unit: "длина ", tint: "#2f9e6e", desc: "Неоновая арена на 340 искр. Ведёшь змейку мышью, жмёшь ускорение за собственную длину и подрезаешь чужаков. Врезался головой в чужое тело — рассыпался, но рекорд остаётся.", rules: ["Мышь или WASD — поворот головы", "Shift, пробел или зажатая кнопка — ускорение", "Ускорение тратит длину, еда её возвращает", "Головой в чужое тело — рассыпаешься искрами"] }
  ];
  const origTeardown = MG.teardown;
  let current = "meadow", mount = null, lbBody = null;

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
      const unit = (CATALOG.find(c => c.k === game) || {}).unit || "";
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

  function stopAll() {
    try { origTeardown(); } catch (e) {}
    try { Bottle.teardown(); } catch (e) {}
    try { Cookie.teardown(); } catch (e) {}
    try { Slither.teardown(); } catch (e) {}
  }

  function launch(k, room) {
    stopAll();
    if (!mount) return;
    mount.innerHTML = "";
    if (k === "meadow") MG.start(room);
    else if (k === "bottle") Bottle.start(mount, room);
    else if (k === "cookie") Cookie.start(mount, room);
    else Slither.start(mount, room);
    Icons.sweep(mount);
    setTimeout(() => { try { mount.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }, 80);
  }

  async function page(room) {
    const main = el("main");
    main.innerHTML = "";
    if (room) { const hit = CATALOG.find(c => room.indexOf(c.k) === 0); if (hit) current = hit.k; }
    const tabs = h("div", { class: "tabs" });
    const hero = h("div", { class: "bx-body" });
    lbBody = h("div", { class: "bx-body" });
    mount = h("div", { id: "mg-mount" });
    const paint = async () => {
      const c = CATALOG.find(x => x.k === current);
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === current));
      hero.innerHTML = "";
      const roomInput = h("input", { value: room || c.room, maxlength: "24" });
      const recBox = h("div", { class: "gm-rec", text: "твой рекорд: считаем…" });
      hero.append(h("div", { class: "gm-hero", style: { "--tint": c.tint } }, [
        h("div", { class: "gm-art", style: { "--c": c.tint } }, [Icons.el(c.ic, "big")]),
        h("div", { style: { minWidth: "0", flex: "1" } }, [
          h("h3", { text: c.name }),
          h("p", { text: c.desc }),
          h("ul", { class: "gm-rules" }, c.rules.map(r => h("li", { text: r }))),
          h("div", { class: "row" }, [
            h("button", { class: "btn pri", type: "button", onclick: () => launch(c.k, roomInput.value.trim().replace(/[^\wа-яА-Я-]/g, "").slice(0, 24) || c.room) }, [Icons.el("play"), " Играть"]),
            h("button", { class: "btn", type: "button", onclick: inviteFriend }, [Icons.el("friends"), " Позвать друга"]),
            h("button", { class: "btn", type: "button", onclick: () => { const v = "луг-" + Math.random().toString(36).slice(2, 6); roomInput.value = v; launch(c.k, v); } }, [Icons.el("plus"), " Своя комната"])
          ]),
          h("div", { class: "gm-room" }, [h("span", { class: "small muted", text: "Комната:" }), roomInput, h("span", { class: "small muted", text: "одинаковая комната = одна игра" })]),
          recBox
        ])
      ]));
      board(lbBody, c.k);
      const rec = await myRecord(c.k);
      recBox.textContent = rec ? "твой рекорд: " + c.unit + rec.v + " · " + rec.note : "твой рекорд: пока пусто, самое время начать";
      Icons.sweep(hero);
    };
    CATALOG.forEach(c => {
      const b = h("button", { type: "button", class: c.k === current ? "on" : "", "data-k": c.k }, [Icons.el(c.ic), " " + c.name]);
      b.addEventListener("click", () => { stopAll(); current = c.k; room = ""; if (mount) mount.innerHTML = ""; paint(); });
      tabs.append(b);
    });
    main.append(
      h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Игры луга", h("span", { class: "r" }, [h("span", { class: "small muted", text: "четыре штуки, все живые" })])]), tabs, hero]),
      mount,
      h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Таблица рекордов", h("span", { class: "r" }, [h("button", { class: "link-btn", type: "button", text: "обновить", onclick: () => board(lbBody, current) })])]), lbBody])
    );
    await paint();
    if (room) launch(current, room);
  }

  async function inviteFriend() {
    try {
      const rows = (await api.friendRows()).filter(r => r.status === "accepted");
      if (!rows.length) { toast("Сначала добавь друзей", "warn"); App.go("#/friends"); return; }
      modal("Кого позвать?", h("div", {}, rows.map(r => h("div", { class: "fr-row" }, [
        h("img", { class: "ava", src: avatar(r.other, 50), alt: "" }),
        h("div", { class: "fb" }, [h("a", { href: "#/user/" + r.other.id, style: { fontWeight: "bold" }, text: fullName(r.other) }), h("div", { class: "small muted", text: ONLINE.has(r.other.id) ? "в сети" : "не в сети" })]),
        h("div", { class: "fa" }, [h("button", { class: "btn pri sm", type: "button", text: "Позвать", onclick: () => { const m = el("modal"); if (m) m.hidden = true; Chat.invite(r.other.id); } })])
      ]))));
    } catch (e) { fail(e); }
  }

  MG.page = page;
  MG.teardown = stopAll;
  return { page, teardown: stopAll, launch };
})();
