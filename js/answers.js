const Answers = (() => {
  const seenKey = () => "lug-seen:" + (ME ? ME.id : "x");
  const seen = () => { const o = Store.json(seenKey(), {}); return o && typeof o === "object" ? o : {}; };
  const markSeen = keys => { const o = seen(); keys.forEach(k => { o[k] = Date.now(); }); const cut = Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 400); const out = {}; cut.forEach(k => out[k] = o[k]); Store.setJson(seenKey(), out); };

  async function collect() {
    const items = [];
    const rows = await api.friendRows().catch(() => []);
    rows.filter(r => r.status === "pending" && r.requester !== ME.id).forEach(r => items.push({
      key: "fr:" + r.a + ":" + r.b, type: "friend", ts: r.created_at, who: r.other,
      text: "хочет добавить тебя в друзья", raw: r
    }));
    const { data: myPosts } = await SB.from("posts").select("id,body").eq("author", ME.id).limit(60);
    const ids = (myPosts || []).map(p => p.id);
    if (ids.length) {
      const [lk, cm] = await Promise.all([
        SB.from("likes").select("*").in("post_id", ids).neq("user_id", ME.id).order("created_at", { ascending: false }).limit(40),
        SB.from("comments").select("*").in("post_id", ids).neq("author", ME.id).order("created_at", { ascending: false }).limit(40)
      ]);
      const people = await profilesOf([...(lk.data || []).map(x => x.user_id), ...(cm.data || []).map(x => x.author)]);
      const bodyOf = id => { const p = (myPosts || []).find(x => x.id === id); return p ? String(p.body).slice(0, 60) : "запись"; };
      (lk.data || []).forEach(x => items.push({ key: "lk:" + x.post_id + ":" + x.user_id, type: "like", ts: x.created_at, who: people[x.user_id], text: "оценил твою запись «" + bodyOf(x.post_id) + "»", post: x.post_id }));
      (cm.data || []).forEach(x => items.push({ key: "cm:" + x.id, type: "comment", ts: x.created_at, who: people[x.author], text: "ответил: «" + String(x.body).slice(0, 70) + "»", post: x.post_id }));
    }
    const msgs = await api.messages(200).catch(() => []);
    const invPeople = await profilesOf(msgs.filter(m => m.kind === "invite" && m.sender !== ME.id).map(m => m.sender));
    msgs.filter(m => m.kind === "invite" && m.sender !== ME.id).forEach(m => {
      let room = CFG.room;
      try { room = JSON.parse(m.body).room || CFG.room; } catch (e) {}
      items.push({ key: "iv:" + m.id, type: "invite", ts: m.created_at, who: invPeople[m.sender], text: "зовёт тебя на луг", room, pair: m.pair });
    });
    const { data: myGroups } = await SB.from("groups").select("id,name").eq("owner_id", ME.id);
    const gids = (myGroups || []).map(g => g.id);
    if (gids.length) {
      const { data: gm } = await SB.from("group_members").select("*").in("group_id", gids).neq("user_id", ME.id).order("created_at", { ascending: false }).limit(30);
      const people = await profilesOf((gm || []).map(x => x.user_id));
      (gm || []).forEach(x => {
        const g = (myGroups || []).find(y => y.id === x.group_id);
        items.push({ key: "gm:" + x.group_id + ":" + x.user_id, type: "group", ts: x.created_at, who: people[x.user_id], text: "вступил в твою группу «" + (g ? g.name : "") + "»", group: x.group_id });
      });
    }
    items.sort((a, b) => Date.parse(b.ts || 0) - Date.parse(a.ts || 0));
    return items.slice(0, 80);
  }

  async function unread() {
    try {
      const s = seen();
      const items = await collect();
      return items.filter(i => !s[i.key]).length;
    } catch (e) { return 0; }
  }

  const ICON = { friend: "☺", like: "♥", comment: "💬", invite: "✦", group: "❖" };
  const LABEL = { friend: "Заявка в друзья", like: "Оценка", comment: "Ответ", invite: "Приглашение в игру", group: "Группа" };

  async function page() {
    const main = el("main");
    main.innerHTML = "";
    const body = h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Собираем ответы…" })]);
    const tabs = h("div", { class: "tabs" });
    const markBtn = h("button", { class: "link-btn", type: "button", text: "отметить всё прочитанным" });
    let filter = "all", items = [], cache = {};
    const paint = () => {
      const s = seen();
      const list = items.filter(i => filter === "all" || i.type === filter);
      body.innerHTML = "";
      if (!list.length) { body.append(h("div", { class: "empty", text: filter === "all" ? "Пока тихо. Как только кто-то ответит — появится здесь." : "В этой вкладке пусто." })); return; }
      list.forEach(i => {
        const fresh = !s[i.key];
        const actions = [];
        if (i.type === "friend") {
          actions.push(h("button", { class: "btn pri sm", type: "button", text: "Принять", onclick: async () => { try { await api.accept(i.raw.a, i.raw.b); toast("Друг добавлен", "ok"); markSeen([i.key]); reload(); } catch (e) { fail(e); } } }));
          actions.push(h("button", { class: "btn sm", type: "button", text: "Отклонить", onclick: async () => { try { await api.drop(i.raw.a, i.raw.b); markSeen([i.key]); reload(); } catch (e) { fail(e); } } }));
        } else if (i.type === "invite") {
          actions.push(h("button", { class: "btn pri sm", type: "button", text: "Войти в луг", onclick: () => { markSeen([i.key]); App.go("#/games?room=" + encodeURIComponent(i.room)); } }));
          actions.push(h("a", { class: "btn sm", href: "#/im/" + i.who.id, text: "Ответить" }));
        } else if (i.type === "group") {
          actions.push(h("a", { class: "btn sm", href: "#/group/" + i.group, text: "Открыть группу" }));
        } else {
          actions.push(h("a", { class: "btn sm", href: "#/user/" + ME.id, text: "К записи" }));
          if (i.type === "comment") actions.push(h("a", { class: "btn sm", href: "#/im/" + i.who.id, text: "Ответить" }));
        }
        const row = h("div", { class: "ans" + (fresh ? " fresh" : "") }, [
          h("span", { class: "ic " + i.type, text: ICON[i.type] }),
          h("img", { class: "ava", src: avatar(i.who, 44), alt: "" }),
          h("div", { class: "ab" }, [
            h("div", {}, [h("a", { class: "an", href: "#/user/" + i.who.id, text: fullName(i.who) }), " ", h("span", { text: i.text })]),
            h("div", { class: "small muted", text: LABEL[i.type] + " · " + ago(i.ts) })
          ]),
          h("div", { class: "aa" }, actions)
        ]);
        row.addEventListener("click", e => { if (e.target === row || e.target.classList.contains("ab")) { markSeen([i.key]); row.classList.remove("fresh"); App.setBadge("answers", items.filter(x => !seen()[x.key]).length); } });
        body.append(row);
      });
    };
    const reload = async () => {
      try { items = await collect(); } catch (e) { body.innerHTML = ""; body.append(h("div", { class: "empty", text: dbErr(e) })); return; }
      App.setBadge("answers", items.filter(i => !seen()[i.key]).length);
      paint();
    };
    markBtn.addEventListener("click", () => { markSeen(items.map(i => i.key)); App.setBadge("answers", 0); paint(); toast("Всё отмечено прочитанным", "ok"); });
    [["all", "Все"], ["friend", "Заявки"], ["like", "Оценки"], ["comment", "Ответы"], ["invite", "Игры"], ["group", "Группы"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === filter ? "on" : "", text: label, onclick: () => { filter = k; tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); paint(); } });
      tabs.append(b);
    });
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои ответы", h("span", { class: "r" }, [markBtn, h("button", { class: "link-btn", type: "button", text: "обновить", onclick: reload })])]),
      tabs, body
    ]));
    await reload();
    const off = Bus.on("message", () => { if (el("main").querySelector(".ans")) reload(); });
    const timer = setInterval(() => { if (!document.hidden && el("main").querySelector(".ans")) reload(); }, 30000);
    const stop = Bus.on("route", () => { off(); clearInterval(timer); stop(); });
  }

  return { page, unread, collect };
})();
