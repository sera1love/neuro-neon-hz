const Games = (() => {
  const CATALOG = [
    { k: "meadow", em: "✦", name: "Неоновый луг", room: "meadow", unit: "★ ", metric: "сияние", desc: "Бесконечный ночной луг для любого числа светляков. Собирай искры, вливай их в маяки, качай восемь апгрейдов и не дай теням выпить твой жар. Каждые четыре маяка — новая ночь.", rules: ["WASD — лететь, Shift — рывок за энергию", "E держать у маяка — вливать, вдвоём резонанс ×1.5", "Space — импульс: отбрасывает соседей и оглушает теней", "F — перелёт к зажжённому маяку, Q — подарить энергию"] },
    { k: "bottle", em: "🍾", name: "Бутылочка", room: "bottle", unit: "★ ", metric: "очарование", desc: "Та самая бутылочка. Крутишь — горлышко указывает на человека, выбираешь ему действие из трёх, он принимает или уворачивается. Никакой правды на слово: всё происходит здесь и попадает в ленту.", rules: ["Пробел или кнопка — крутить бутылку", "Клавиши 1–4 — выбрать действие из трёх карточек", "Цель решает: принять или отбиться", "Принято — очки обоим, уворот — очки только цели"] },
    { k: "cookie", em: "🍪", name: "Печенька", room: "cookie", unit: "🍪 ", metric: "печенек", desc: "Взбиваешь сливки и ловишь метку в зелёной зоне. Промахнулся — сливки шлёпаются на печеньку, и ты не проиграл, а выиграл: обязан её съесть. Съеденные печеньки и есть очки.", rules: ["Пробел или клик по сцене — старт и стоп метки", "Попал в зону — миска идёт дальше", "Промахнулся — забираешь печеньку и ешь её", "Каждый раунд зона уже, а метка быстрее"] },
    { k: "slither", em: "🐍", name: "Слизарио", room: "slither", unit: "длина ", metric: "длина", desc: "Неоновая арена на 340 искр. Ведёшь змейку мышью, жмёшь ускорение за собственную длину и подрезаешь чужаков. Врезался головой в чужое тело — рассыпался, но рекорд остаётся.", rules: ["Мышь или WASD — поворот головы", "Shift, пробел или зажатая кнопка — ускорение", "Ускорение тратит длину, еда её возвращает", "Головой в чужое тело — рассыпаешься искрами"] }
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
      return { v: data.score, note: game === "slither" ? "жертв " + int(m.kills, 0) : game === "cookie" ? "раунд " + int(m.round, 1) : "принято " + int(m.done, 0) + " · уворотов " + int(m.dodge, 0) };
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
      rows.forEach((r, i) => box.append(h("div", { class: "gm-lb" + (r.id === ME.id ? " me" : "") }, [
        h("span", { class: "mono muted", style: { width: "20px" }, text: String(i + 1) }),
        h("img", { src: avatar(r.p, 26), alt: "" }),
        h("a", { class: "n", href: "#/user/" + r.id, text: fullName(r.p) }),
        h("span", { class: "small muted", text: r.note }),
        h("span", { class: "v", text: unit + r.v })
      ])));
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
    setTimeout(() => { try { mount.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }, 80);
  }

  async function page(room) {
    const main = el("main");
    main.innerHTML = "";
    if (room) { const hit = CATALOG.find(c => room.indexOf(c.k) === 0); if (hit) current = hit.k; }
    const tabs = h("div", { class: "gm-tabs" });
    const hero = h("div", { class: "bx-body" });
    lbBody = h("div", { class: "bx-body" });
    mount = h("div", { id: "mg-mount" });
    const paint = async () => {
      const c = CATALOG.find(x => x.k === current);
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === current));
      hero.innerHTML = "";
      const roomInput = h("input", { value: room || c.room, maxlength: "24" });
      const recBox = h("div", { class: "gm-rec", text: "твой рекорд: считаем…" });
      hero.append(h("div", { class: "gm-hero " + c.k }, [
        h("div", { class: "gm-art " + c.k }, [h("i")]),
        h("div", { style: { minWidth: "0", flex: "1" } }, [
          h("h3", { text: c.name.toUpperCase() }),
          h("p", { text: c.desc }),
          h("ul", { class: "gm-rules" }, c.rules.map(r => h("li", { text: r }))),
          h("div", { class: "gc-btns" }, [
            h("button", { class: "btn-amber", type: "button", text: c.em + " Играть", onclick: () => launch(c.k, roomInput.value.trim().replace(/[^\wа-яА-Я-]/g, "").slice(0, 24) || c.room) }),
            h("button", { class: "btn-ghost", type: "button", text: "Позвать друга", onclick: inviteFriend }),
            h("button", { class: "btn-ghost", type: "button", text: "Своя комната", onclick: () => { const v = "луг-" + Math.random().toString(36).slice(2, 6); roomInput.value = v; launch(c.k, v); } })
          ]),
          h("div", { class: "gm-room" }, [h("span", { class: "small", style: { color: "#c9bfe6" }, text: "Комната:" }), roomInput, h("span", { class: "small", style: { color: "#9b93b8" }, text: "одинаковая комната = одна игра" })]),
          recBox
        ])
      ]));
      board(lbBody, c.k);
      const rec = await myRecord(c.k);
      recBox.textContent = rec ? "твой рекорд: " + c.unit + rec.v + " · " + rec.note : "твой рекорд: пока пусто, самое время начать";
    };
    CATALOG.forEach(c => {
      const b = h("button", { type: "button", class: "gm-tab" + (c.k === current ? " on" : ""), "data-k": c.k }, [h("span", { class: "em", text: c.em }), c.name]);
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
