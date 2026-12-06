const Chat = (() => {
  let dialogs = [], current = null, currentProfile = null, sub = null, typingCh = null, typingTimer = 0, lastTypingSent = 0, off = [];
  async function loadDialogs() {
    const msgs = await api.messages(400);
    const map = new Map();
    msgs.forEach(m => {
      const other = m.pair.split(":").find(x => x !== ME.id);
      if (!uidOk(other)) return;
      const d = map.get(other) || { other, last: m, unread: 0 };
      if (Date.parse(m.created_at) > Date.parse(d.last.created_at)) d.last = m;
      if (m.sender !== ME.id && !m.read_at) d.unread++;
      map.set(other, d);
    });
    const people = await profilesOf([...map.keys()]);
    dialogs = [...map.values()].map(d => ({ ...d, p: people[d.other] })).sort((a, b) => Date.parse(b.last.created_at) - Date.parse(a.last.created_at));
    const rows = await api.friendRows().catch(() => []);
    rows.filter(r => r.status === "accepted").forEach(r => { if (!dialogs.some(d => d.other === r.other.id)) dialogs.push({ other: r.other.id, p: r.other, last: null, unread: 0 }); });
    return dialogs;
  }
  function unreadTotal() { return dialogs.reduce((s, d) => s + d.unread, 0); }
  async function page(otherId) {
    const main = el("main");
    main.innerHTML = "";
    await loadDialogs();
    const listBox = h("ul", { class: "dlg-list" });
    const search = h("input", { placeholder: "Поиск по диалогам" });
    const thread = h("div", { class: "im-thread" });
    const box = h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои сообщения", h("span", { class: "r" }, [h("button", { class: "link-btn", type: "button", text: "обновить", onclick: () => page(current) })])]),
      h("div", { class: "im" }, [h("div", { class: "im-list" }, [h("div", { class: "im-search" }, [search]), listBox]), thread])
    ]);
    main.append(box);
    const paintList = () => {
      const q = search.value.trim().toLowerCase();
      listBox.innerHTML = "";
      const list = dialogs.filter(d => !q || (d.p.name || "").toLowerCase().includes(q));
      if (!list.length) { listBox.append(h("li", { class: "empty", text: "Диалогов пока нет. Напиши другу из списка друзей." })); return; }
      list.forEach(d => {
        const node = h("li", { class: "dlg" + (d.other === current ? " on" : "") }, [
          h("img", { class: "ava", src: avatar(d.p, 40), alt: "" }),
          h("div", { class: "db" }, [
            h("div", { class: "dn" }, [d.p.name, ONLINE.has(d.other) ? h("i", { class: "dot on" }) : null]),
            h("div", { class: "dx", text: d.last ? (d.last.sender === ME.id ? "ты: " : "") + (d.last.kind === "invite" ? "приглашение на луг" : d.last.body) : "нет сообщений" })
          ]),
          d.unread ? h("span", { class: "du", text: String(d.unread) }) : null
        ]);
        node.addEventListener("click", () => App.go("#/im/" + d.other));
        listBox.append(node);
      });
    };
    search.addEventListener("input", paintList);
    paintList();
    App.setBadge("im", unreadTotal());
    if (!otherId) {
      thread.append(h("div", { class: "empty", style: { margin: "auto" }, text: "Выбери диалог слева или напиши другу со его страницы." }));
      return;
    }
    current = otherId;
    const pair = pairOf(ME.id, otherId);
    const { data: p } = await SB.from("profiles").select("*").eq("id", otherId).maybeSingle();
    currentProfile = p || { id: otherId, name: "Светляк", color: "#4a76a8" };
    rememberProfile(currentProfile);
    const body = h("div", { class: "th-body" });
    const typing = h("div", { class: "typing" });
    const input = h("input", { placeholder: "Напиши сообщение…", maxlength: "1200" });
    const sendBtn = h("button", { class: "btn pri", type: "submit", text: "Отправить" });
    const form = h("form", { class: "th-send" }, [input, sendBtn]);
    thread.append(
      h("div", { class: "th-head" }, [
        h("img", { class: "ava", src: avatar(currentProfile, 32), alt: "" }),
        h("div", {}, [h("a", { href: "#/user/" + otherId, style: { fontWeight: "bold" }, text: currentProfile.name }), h("div", { class: "small muted", text: ONLINE.has(otherId) ? "в сети" : "был " + ago(currentProfile.last_seen) })]),
        h("div", { class: "r" }, [h("button", { class: "btn sm", type: "button", text: "Позвать на луг", onclick: () => invite(otherId) })])
      ]),
      body, typing, form
    );
    const msgNode = m => {
      const mine = m.sender === ME.id;
      if (m.kind === "invite") {
        let room = CFG.room;
        try { room = (JSON.parse(m.body).room) || CFG.room; } catch (e) {}
        return h("div", { class: "msg inv " + (mine ? "me" : "") }, [h("div", { class: "inv-card" }, [
          h("b", { text: "✦ Приглашение на Неоновый луг" }),
          h("div", { class: "small", text: mine ? "Ты позвал друга зажигать маяки." : currentProfile.name + " зовёт тебя зажигать маяки вместе." }),
          h("div", { style: { marginTop: "7px" } }, [h("button", { class: "btn sm pri", type: "button", text: "Войти в луг", onclick: () => App.go("#/games?room=" + encodeURIComponent(room)) })]),
          h("span", { class: "mt", text: clock(m.created_at) })
        ])]);
      }
      return h("div", { class: "msg " + (mine ? "me" : "") }, [document.createTextNode(m.body), h("span", { class: "mt", text: clock(m.created_at) + (mine ? (m.read_at ? " · прочитано" : " · отправлено") : "") })]);
    };
    let messages = [];
    const paintThread = () => {
      body.innerHTML = "";
      if (!messages.length) body.append(h("div", { class: "empty", text: "Начни разговор — первое сообщение всегда самое сложное." }));
      messages.forEach(m => body.append(msgNode(m)));
      body.scrollTop = body.scrollHeight;
    };
    const refresh = async () => {
      messages = await api.thread(pair, 150);
      paintThread();
      await api.markRead(pair);
      const d = dialogs.find(x => x.other === otherId);
      if (d) { d.unread = 0; d.last = messages[messages.length - 1] || d.last; }
      paintList();
      App.setBadge("im", unreadTotal());
    };
    await refresh();
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      const temp = { id: -Date.now(), pair, sender: ME.id, body: text, kind: "text", created_at: new Date().toISOString(), read_at: null };
      messages.push(temp); paintThread();
      try {
        const real = await api.send(pair, text);
        const i = messages.indexOf(temp);
        if (i >= 0) messages[i] = real;
        const d = dialogs.find(x => x.other === otherId);
        if (d) d.last = real; else dialogs.unshift({ other: otherId, p: currentProfile, last: real, unread: 0 });
        paintList(); paintThread();
      } catch (err) {
        messages = messages.filter(m => m !== temp); paintThread();
        toast("Сообщение не ушло: " + (err.message || ""), "err");
        input.value = text;
      }
    });
    if (typingCh) { try { SB.removeChannel(typingCh); } catch (e) {} typingCh = null; }
    typingCh = SB.channel("lug-typing:" + pair, { config: { broadcast: { self: false } } });
    typingCh.on("broadcast", { event: "t" }, ({ payload }) => {
      if (!payload || payload.from !== otherId) return;
      typing.textContent = currentProfile.name + " печатает…";
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => { typing.textContent = ""; }, 2200);
    });
    typingCh.subscribe();
    input.addEventListener("input", () => {
      const now = Date.now();
      if (now - lastTypingSent < 1200 || !typingCh) return;
      lastTypingSent = now;
      try { typingCh.send({ type: "broadcast", event: "t", payload: { from: ME.id } }); } catch (e) {}
    });
    off.forEach(f => f()); off = [];
    off.push(Bus.on("message", async m => {
      if (!m || m.pair !== pair) { if (m && String(m.pair || "").includes(ME.id)) { const d = dialogs.find(x => x.other === m.pair.split(":").find(y => y !== ME.id)); if (d) { d.last = m; if (m.sender !== ME.id) d.unread++; } else await loadDialogs(); paintList(); App.setBadge("im", unreadTotal()); } return; }
      if (messages.some(x => x.id === m.id)) return;
      messages.push(m); paintThread();
      if (m.sender !== ME.id) await api.markRead(pair);
      const d = dialogs.find(x => x.other === otherId);
      if (d) { d.last = m; d.unread = 0; }
      paintList();
    }));
    setTimeout(() => input.focus(), 40);
  }
  async function invite(otherId) {
    const pair = pairOf(ME.id, otherId);
    const room = "duo-" + pair.slice(0, 8);
    try {
      await api.send(pair, JSON.stringify({ room }), "invite");
      toast("Приглашение отправлено", "ok");
      App.go("#/games?room=" + encodeURIComponent(room));
    } catch (e) { toast("Не отправилось: " + (e.message || ""), "err"); }
  }
  function teardown() {
    off.forEach(f => f()); off = [];
    if (typingCh) { try { SB.removeChannel(typingCh); } catch (e) {} typingCh = null; }
    clearTimeout(typingTimer);
    current = null;
  }
  return { page, invite, loadDialogs, unreadTotal, teardown };
})();
