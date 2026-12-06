const Groups = (() => {
  const TINTS = ["#4a76a8", "#ffb703", "#ff4fd8", "#7ed321", "#ff5470", "#3fd8ff", "#b18cff", "#5dff9d"];
  const MARKS = ["", "✦", "◆", "❖", "☀", "❤", "✧", "♪", "☾", "⚑"];
  async function list() {
    const [g, m] = await Promise.all([SB.from("groups").select("*").order("created_at", { ascending: false }), SB.from("group_members").select("group_id,user_id")]);
    if (g.error) throw g.error;
    const rows = m.data || [];
    return (g.data || []).map(x => ({ ...x, members: rows.filter(r => r.group_id === x.id).length, joined: rows.some(r => r.group_id === x.id && r.user_id === ME.id), mine: x.owner_id === ME.id }));
  }
  function markOf(g) { return g.mark || g.name.charAt(0).toUpperCase(); }
  function createModal(onDone) {
    let tint = TINTS[Math.floor(Math.random() * TINTS.length)], mark = "";
    const name = h("input", { maxlength: "48", placeholder: "Например: Ночные посиделки" });
    const about = h("textarea", { maxlength: "240", style: { minHeight: "64px" }, placeholder: "О чём эта группа" });
    const prevIcon = h("div", { class: "gi", style: { background: tint }, text: "Н" });
    const prevName = h("div", { style: { fontWeight: "bold" }, text: "Название группы" });
    const prevAbout = h("div", { class: "small muted", text: "Описание появится здесь" });
    const tints = h("div", { class: "gc-tints" });
    TINTS.forEach(c => {
      const b = h("button", { type: "button", class: c === tint ? "on" : "", style: { "--c": c }, onclick: () => { tint = c; prevIcon.style.background = c; tints.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); } });
      tints.append(b);
    });
    const marks = h("div", { class: "gc-tints" });
    MARKS.forEach(mk => {
      const b = h("button", { type: "button", class: mk === mark ? "on" : "", style: { "--c": "var(--vk-h)", color: "var(--link)", fontWeight: "bold" }, text: mk || "Аа", onclick: () => { mark = mk; prevIcon.textContent = mk || (name.value.trim().charAt(0).toUpperCase() || "Н"); marks.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); } });
      marks.append(b);
    });
    name.addEventListener("input", () => { prevName.textContent = name.value.trim() || "Название группы"; if (!mark) prevIcon.textContent = name.value.trim().charAt(0).toUpperCase() || "Н"; });
    about.addEventListener("input", () => { prevAbout.textContent = about.value.trim() || "Описание появится здесь"; });
    const btn = h("button", { class: "btn pri", type: "button", text: "Создать группу" });
    const body = h("div", { class: "gc-form" }, [
      h("div", { class: "gc-preview" }, [prevIcon, h("div", { style: { minWidth: "0" } }, [prevName, prevAbout])]),
      h("label", { class: "fld" }, [h("span", { text: "Название" }), name]),
      h("label", { class: "fld" }, [h("span", { text: "Описание" }), about]),
      h("div", { class: "fld" }, [h("span", { text: "Цвет" }), tints]),
      h("div", { class: "fld" }, [h("span", { text: "Значок" }), marks])
    ]);
    const close = modal("Новая группа", body, c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), btn]);
    btn.addEventListener("click", async () => {
      const n = name.value.trim();
      if (n.length < 3) { toast("Название хотя бы из 3 символов", "warn"); name.focus(); return; }
      btn.disabled = true;
      try {
        const id = (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, ch => { const r = Math.random() * 16 | 0; return (ch === "x" ? r : (r & 3 | 8)).toString(16); }));
        const { error } = await SB.from("groups").insert({ id, name: n.slice(0, 48), about: about.value.trim().slice(0, 240), tint, mark, owner_id: ME.id });
        if (error) throw error;
        await SB.from("group_members").insert({ group_id: id, user_id: ME.id });
        close();
        toast("Группа создана", "ok");
        onDone ? onDone(id) : App.go("#/group/" + id);
      } catch (e) { fail(e, "Группа не создалась"); btn.disabled = false; }
    });
    setTimeout(() => name.focus(), 40);
  }
  function editModal(g, onDone) {
    let tint = g.tint, mark = g.mark || "";
    const name = h("input", { value: g.name, maxlength: "48" });
    const about = h("textarea", { maxlength: "240", style: { minHeight: "64px" } });
    about.value = g.about || "";
    const tints = h("div", { class: "gc-tints" });
    TINTS.forEach(c => {
      const b = h("button", { type: "button", class: c === tint ? "on" : "", style: { "--c": c }, onclick: () => { tint = c; tints.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); } });
      tints.append(b);
    });
    const marks = h("div", { class: "gc-tints" });
    MARKS.forEach(mk => {
      const b = h("button", { type: "button", class: mk === mark ? "on" : "", style: { "--c": "var(--vk-h)", color: "var(--link)", fontWeight: "bold" }, text: mk || "Аа", onclick: () => { mark = mk; marks.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); } });
      marks.append(b);
    });
    const btn = h("button", { class: "btn pri", type: "button", text: "Сохранить" });
    const close = modal("Настройки группы", h("div", { class: "gc-form" }, [
      h("label", { class: "fld" }, [h("span", { text: "Название" }), name]),
      h("label", { class: "fld" }, [h("span", { text: "Описание" }), about]),
      h("div", { class: "fld" }, [h("span", { text: "Цвет" }), tints]),
      h("div", { class: "fld" }, [h("span", { text: "Значок" }), marks])
    ]), c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), btn]);
    btn.addEventListener("click", async () => {
      const n = name.value.trim();
      if (n.length < 3) { toast("Название хотя бы из 3 символов", "warn"); return; }
      btn.disabled = true;
      try {
        const { error } = await SB.from("groups").update({ name: n.slice(0, 48), about: about.value.trim().slice(0, 240), tint, mark }).eq("id", g.id);
        if (error) throw error;
        close(); toast("Группа обновлена", "ok"); onDone && onDone();
      } catch (e) { fail(e); btn.disabled = false; }
    });
  }
  async function page(id) {
    const main = el("main");
    main.innerHTML = "";
    if (id) {
      let g;
      try {
        const { data, error } = await SB.from("groups").select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        g = data;
      } catch (e) { main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: dbErr(e) })])])); return; }
      if (!g) { main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Группа не найдена" })])])); return; }
      const { data: mm } = await SB.from("group_members").select("user_id").eq("group_id", id);
      const ids = (mm || []).map(r => r.user_id);
      const people = await profilesOf(ids);
      const joined = ids.includes(ME.id), owner = g.owner_id === ME.id;
      const reload = () => App.go("#/group/" + id);
      main.append(h("section", { class: "box" }, [
        h("div", { class: "bx-head" }, [g.name, owner ? h("span", { class: "own", text: "твоя группа" }) : null, h("span", { class: "r" }, [h("a", { href: "#/groups", text: "все группы" })])]),
        h("div", { class: "bx-body" }, [
          h("div", { class: "grp" }, [
            h("div", { class: "gi", style: { background: g.tint }, text: markOf(g) }),
            h("div", { class: "gb" }, [
              h("div", { class: "gn", text: g.name }),
              h("div", { class: "small muted", style: { margin: "4px 0 8px" }, text: g.about || "без описания" }),
              h("div", { class: "small muted", text: ids.length + " участников · создана " + ago(g.created_at) }),
              h("div", { class: "row", style: { marginTop: "8px" } }, [
                joined ? h("button", { class: "btn", type: "button", text: "Выйти из группы", onclick: async () => { try { await api.leave(id); reload(); } catch (e) { fail(e); } } })
                  : h("button", { class: "btn pri", type: "button", text: "Вступить", onclick: async () => { try { await api.join(id); toast("Добро пожаловать", "ok"); reload(); } catch (e) { fail(e); } } }),
                h("a", { class: "btn", href: "#/games", text: "Играть вместе" }),
                owner ? h("button", { class: "btn", type: "button", text: "Редактировать", onclick: () => editModal(g, reload) }) : null,
                owner ? h("button", { class: "btn dgr", type: "button", text: "Удалить группу", onclick: () => confirmBox("Удалить группу?", "Группа, её стена и список участников исчезнут навсегда.", async () => { try { const { error } = await SB.from("groups").delete().eq("id", id); if (error) throw error; toast("Группа удалена", "ok"); App.go("#/groups"); } catch (e) { fail(e); } }, true) }) : null
              ])
            ])
          ]),
          ids.length ? h("div", { class: "grid-people", style: { marginTop: "10px" } }, ids.slice(0, 18).map(i => people[i]).filter(Boolean).map(p => h("a", { class: "pc", href: "#/user/" + p.id }, [h("img", { src: avatar(p, 88), alt: "" }), h("span", { class: "nm", text: fullName(p) })]))) : h("div", { class: "empty", text: "Участников пока нет — будь первым" })
        ])
      ]));
      main.append(Social.wallBox("group", id, "Стена группы", joined).box);
      return;
    }
    let groups = [];
    try { groups = await list(); } catch (e) { main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: dbErr(e) })])])); return; }
    const search = h("input", { placeholder: "Поиск группы", style: { flex: "1", minWidth: "150px" } });
    const createBtn = h("button", { class: "btn pri", type: "button", text: "+ Создать группу", onclick: () => createModal() });
    const body = h("div", { class: "bx-body" });
    const tabs = h("div", { class: "tabs" });
    let filter = "all";
    const paint = () => {
      const q = search.value.trim().toLowerCase();
      let ls = groups.filter(g => !q || g.name.toLowerCase().includes(q) || (g.about || "").toLowerCase().includes(q));
      if (filter === "mine") ls = ls.filter(g => g.mine);
      if (filter === "joined") ls = ls.filter(g => g.joined);
      ls.sort((a, b) => b.members - a.members);
      body.innerHTML = "";
      if (!ls.length) { body.append(h("div", { class: "empty", text: filter === "mine" ? "Ты ещё не создал ни одной группы. Нажми «Создать группу»." : "Ничего не нашли" })); return; }
      ls.forEach(g => body.append(h("div", { class: "grp" }, [
        h("div", { class: "gi", style: { background: g.tint }, text: markOf(g) }),
        h("div", { class: "gb" }, [
          h("div", {}, [h("a", { class: "gn", href: "#/group/" + g.id, text: g.name }), g.mine ? h("span", { class: "own", text: "твоя" }) : null]),
          h("div", { class: "small muted", text: g.about || "без описания" }),
          h("div", { class: "small muted", text: g.members + " участников" + (g.joined ? " · ты участник" : "") })
        ]),
        h("div", { class: "fa" }, [
          g.joined ? h("button", { class: "btn sm", type: "button", text: "Выйти", onclick: async () => { try { await api.leave(g.id); groups = await list(); paint(); } catch (e) { fail(e); } } })
            : h("button", { class: "btn pri sm", type: "button", text: "Вступить", onclick: async () => { try { await api.join(g.id); toast("Ты в группе", "ok"); groups = await list(); paint(); } catch (e) { fail(e); } } })
        ])
      ])));
    };
    [["all", "Все"], ["joined", "Где я состою"], ["mine", "Мои группы"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === filter ? "on" : "", text: label, onclick: () => { filter = k; tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); paint(); } });
      tabs.append(b);
    });
    search.addEventListener("input", paint);
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Группы", h("span", { class: "r" }, [h("span", { class: "small muted", text: groups.length + " клубов" })])]),
      tabs,
      h("div", { class: "bx-body" }, [h("div", { class: "row" }, [search, createBtn])]),
      body
    ]));
    paint();
  }
  Social.groupsPage = page;
  return { page, createModal };
})();
