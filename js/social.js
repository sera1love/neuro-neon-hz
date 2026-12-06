const Social = (() => {
  function postNode(p, onChange) {
    const canDel = p.author === ME.id || p.wall_id === ME.id;
    const likeBtn = h("a", { href: "#", class: "like" + (p.liked ? " on" : "") }, [p.liked ? "♥" : "♡", " " + p.likes]);
    likeBtn.addEventListener("click", async e => {
      e.preventDefault();
      const was = p.liked;
      p.liked = !was; p.likes += was ? -1 : 1;
      likeBtn.className = "like" + (p.liked ? " on" : "");
      likeBtn.textContent = "";
      likeBtn.append(p.liked ? "♥" : "♡", " " + p.likes);
      try { await api.like(p.id, was); } catch (err) { fail(err, "Лайк не сохранился"); }
    });
    const cmts = h("div", { class: "cmts" });
    const paintComments = () => {
      cmts.innerHTML = "";
      p.comments.forEach(c => cmts.append(h("div", { class: "cmt" }, [
        h("img", { class: "ava", src: avatar(c.author_p, 28), alt: "" }),
        h("div", { style: { minWidth: "0" } }, [
          h("div", {}, [h("a", { class: "cn", href: "#/user/" + c.author, text: fullName(c.author_p) }), " ", h("span", { class: "pt small muted", text: ago(c.created_at) })]),
          h("div", { class: "cx", text: c.body })
        ]),
        c.author === ME.id ? h("button", { class: "link-btn", type: "button", text: "×", onclick: async () => { try { await api.delComment(c.id); p.comments = p.comments.filter(x => x.id !== c.id); paintComments(); } catch (e) { fail(e); } } }) : null
      ])));
    };
    paintComments();
    const cInput = h("input", { placeholder: "Написать комментарий…", maxlength: "600" });
    const cForm = h("form", { class: "cmt-form" }, [cInput, h("button", { class: "btn sm", type: "submit", text: "Отправить" })]);
    cForm.addEventListener("submit", async e => {
      e.preventDefault();
      const body = cInput.value.trim();
      if (!body) return;
      cInput.value = "";
      try { await api.comment(p.id, body); p.comments.push({ id: Date.now(), author: ME.id, author_p: ME, body, created_at: new Date().toISOString() }); paintComments(); }
      catch (err) { fail(err, "Комментарий не ушёл"); cInput.value = body; }
    });
    const wrap = h("div", {}, [cmts, cForm]);
    let open = p.comments.length > 0;
    wrap.hidden = !open;
    const toggle = h("a", { href: "#", class: "small", text: "комментарии (" + p.comments.length + ")", onclick: e => { e.preventDefault(); open = !open; wrap.hidden = !open; } });
    return h("div", { class: "post" }, [
      h("img", { class: "ava", src: avatar(p.author_p, 50), alt: "" }),
      h("div", { class: "pb" }, [
        h("div", { class: "ph" }, [
          h("a", { class: "pn", href: "#/user/" + p.author, text: fullName(p.author_p) }),
          h("span", { class: "pt", text: ago(p.created_at) }),
          p.wall_kind === "group" ? h("a", { class: "pt", href: "#/group/" + p.wall_id, text: "в группе" }) : null
        ]),
        h("div", { class: "px", text: p.body }),
        h("div", { class: "pf" }, [likeBtn, toggle, canDel ? h("button", { class: "link-btn", type: "button", text: "удалить", onclick: () => confirmBox("Удалить запись?", "Запись исчезнет со стены вместе с лайками и комментариями.", async () => { try { await api.delPost(p.id); onChange && onChange(); toast("Запись удалена", "ok"); } catch (e) { fail(e); } }, true) }) : null]),
        wrap
      ])
    ]);
  }
  function composer(kind, id, onDone, placeholder) {
    const ta = h("textarea", { placeholder: placeholder || "Что у тебя нового, светляк?", maxlength: "2000" });
    const btn = h("button", { class: "btn pri", type: "submit", text: "Написать" });
    const form = h("form", { class: "composer" }, [ta, h("div", { class: "cr" }, [h("span", { class: "small muted", text: "Ctrl+Enter — отправить" }), btn])]);
    const go = async () => {
      const body = ta.value.trim();
      if (!body) { toast("Пустая запись не отправляется", "warn"); return; }
      btn.disabled = true;
      try { await api.post(kind, id, body); ta.value = ""; onDone && onDone(); toast("Запись на стене", "ok"); }
      catch (e) { fail(e, "Не отправилось"); }
      finally { btn.disabled = false; }
    };
    form.addEventListener("submit", e => { e.preventDefault(); go(); });
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
    return form;
  }
  function wallBox(kind, id, title, canPost) {
    const body = h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Загружаем стену…" })]);
    const load = async () => {
      try {
        const posts = await api.wall(kind, id);
        body.innerHTML = "";
        if (canPost) body.append(composer(kind, id, load));
        if (!posts.length) body.append(h("div", { class: "empty", text: "Пока пусто. Первая запись — твоя." }));
        posts.forEach(p => body.append(postNode(p, load)));
      } catch (e) { body.innerHTML = ""; body.append(h("div", { class: "empty", text: dbErr(e) })); }
    };
    load();
    return { box: h("section", { class: "box" }, [h("div", { class: "bx-head" }, [title]), body]), load };
  }
  function lightbox(photos, index) {
    let i = clamp(index, 0, photos.length - 1);
    const img = h("img", { src: photos[i].data, alt: "" });
    const cap = h("div", { class: "small muted", style: { marginTop: "8px" } });
    const counter = h("span", { class: "small muted" });
    const paint = () => { img.src = photos[i].data; cap.textContent = photos[i].caption || "без подписи"; counter.textContent = (i + 1) + " / " + photos.length; };
    paint();
    modal("Фотография", h("div", { class: "lightbox" }, [img, cap, h("div", { class: "lb-nav" }, [
      h("button", { class: "btn", type: "button", text: "← назад", onclick: () => { i = (i - 1 + photos.length) % photos.length; paint(); } }),
      counter,
      h("button", { class: "btn", type: "button", text: "вперёд →", onclick: () => { i = (i + 1) % photos.length; paint(); } })
    ])]));
  }
  async function profilePage(id) {
    const uid = uidOk(id) ? id : ME.id;
    const mine = uid === ME.id;
    const main = el("main");
    const [{ data: p }, rows, photos] = await Promise.all([
      SB.from("profiles").select("*").eq("id", uid).maybeSingle(),
      api.friendRows().catch(() => []),
      api.photos(uid).catch(() => [])
    ]);
    if (!p) { main.innerHTML = ""; main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Такого светляка нет" })])])); return; }
    rememberProfile(p);
    const friends = rows.filter(r => r.status === "accepted");
    const rel = rows.find(r => r.other.id === uid);
    main.innerHTML = "";
    const status = h("div", { class: "p-status", text: p.status || (mine ? "расскажи, как ты светишь" : "статус не указан") });
    const actions = h("div", { class: "p-actions" });
    if (mine) {
      actions.append(h("a", { class: "btn", href: "#/settings", text: "Редактировать страницу" }));
      actions.append(h("button", { class: "btn", type: "button", text: "Сменить статус", onclick: () => {
        const inp = h("input", { value: p.status || "", maxlength: "120", placeholder: "например: лечу к маяку" });
        const close = modal("Новый статус", inp, c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), h("button", { class: "btn pri", type: "button", text: "Сохранить", onclick: async () => { try { const np = await api.saveMe({ status: inp.value.trim() }); status.textContent = np.status || "статус не указан"; c(); toast("Статус обновлён", "ok"); } catch (e) { fail(e); } } })]);
        setTimeout(() => inp.focus(), 30);
      } }));
      actions.append(h("a", { class: "btn", href: "#/photos", text: "Загрузить фото" }));
    } else {
      actions.append(h("a", { class: "btn pri", href: "#/im/" + uid, text: "Написать сообщение" }));
      if (!rel) actions.append(h("button", { class: "btn", type: "button", text: "Добавить в друзья", onclick: async () => { try { await api.request(uid); toast("Заявка отправлена", "ok"); App.go("#/user/" + uid); } catch (e) { fail(e); } } }));
      else if (rel.status === "pending" && rel.requester === ME.id) actions.append(h("span", { class: "muted small", text: "заявка отправлена" }));
      else if (rel.status === "pending") actions.append(h("button", { class: "btn pri", type: "button", text: "Принять заявку", onclick: async () => { try { await api.accept(rel.a, rel.b); toast("Теперь вы друзья", "ok"); App.go("#/user/" + uid); } catch (e) { fail(e); } } }));
      else actions.append(h("button", { class: "btn dgr", type: "button", text: "Удалить из друзей", onclick: () => confirmBox("Удалить из друзей?", fullName(p) + " исчезнет из твоего списка.", async () => { try { await api.drop(rel.a, rel.b); App.go("#/user/" + uid); } catch (e) { fail(e); } }, true) }));
      actions.append(h("button", { class: "btn", type: "button", text: "Позвать на луг", onclick: () => Chat.invite(uid) }));
    }
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, [fullName(p), h("span", { class: "r" }, [h("span", { class: "small muted", text: ONLINE.has(uid) ? "● в сети" : "○ не в сети" })])]),
      h("div", { class: "bx-body" }, [h("div", { class: "profile-top" }, [
        h("img", { class: "ava-big", src: avatar(p, 200), alt: fullName(p) }),
        h("div", { style: { minWidth: "0" } }, [
          h("div", { class: "p-name" }, [fullName(p), ONLINE.has(uid) ? h("i", { class: "dot on" }) : null]),
          status,
          h("table", { class: "info-tbl" }, [
            h("tr", {}, [h("td", { text: "Город:" }), h("td", { text: p.city || "не указан" })]),
            h("tr", {}, [h("td", { text: "О себе:" }), h("td", { text: p.about || "—" })]),
            h("tr", {}, [h("td", { text: "На лугу с:" }), h("td", { text: ago(p.created_at) })]),
            h("tr", {}, [h("td", { text: "Был в сети:" }), h("td", { text: ONLINE.has(uid) ? "в сети" : ago(p.last_seen) })])
          ]),
          actions
        ])
      ])])
    ]));
    const fBox = h("div", { class: "bx-body" });
    if (!friends.length) fBox.append(h("div", { class: "empty", text: "Друзей пока нет" }));
    else fBox.append(h("div", { class: "grid-people" }, friends.slice(0, 8).map(r => h("a", { class: "pc", href: "#/user/" + r.other.id }, [h("img", { src: avatar(r.other, 88), alt: "" }), h("span", { class: "nm", text: fullName(r.other) })]))));
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Друзья", h("span", { class: "r" }, [h("span", { class: "small muted", text: String(friends.length) }), mine ? h("a", { href: "#/friends", text: "все друзья" }) : null])]), fBox]));
    const pBox = h("div", { class: "bx-body" });
    if (!photos.length) pBox.append(h("div", { class: "empty", text: "Фотографий пока нет" }));
    else pBox.append(h("div", { class: "photos-grid" }, photos.slice(0, 6).map((ph, i) => h("img", { src: ph.data, alt: ph.caption || "фото", onclick: () => lightbox(photos, i) }))));
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Фотографии", h("span", { class: "r" }, [h("span", { class: "small muted", text: String(photos.length) }), mine ? h("a", { href: "#/photos", text: "мои фото" }) : null])]), pBox]));
    main.append(wallBox("profile", uid, "Стена", true).box);
  }
  async function feedPage() {
    const main = el("main");
    main.innerHTML = "";
    const rows = await api.friendRows().catch(() => []);
    const groups = await api.groups().catch(() => []);
    const friendIds = rows.filter(r => r.status === "accepted").map(r => r.other.id);
    const groupIds = groups.filter(g => g.joined).map(g => g.id);
    let filter = "all";
    const body = h("div", { class: "bx-body" });
    const tabs = h("div", { class: "tabs" });
    const load = async () => {
      body.innerHTML = "";
      body.append(h("div", { class: "empty", text: "Собираем новости…" }));
      try {
        let posts = await api.feed(friendIds, groupIds);
        if (filter === "friends") posts = posts.filter(p => p.wall_kind === "profile");
        if (filter === "groups") posts = posts.filter(p => p.wall_kind === "group");
        body.innerHTML = "";
        body.append(composer("profile", ME.id, load, "Поделись с друзьями…"));
        if (!posts.length) body.append(h("div", { class: "empty", text: "В ленте тихо. Напиши сам или добавь друзей." }));
        posts.forEach(p => body.append(postNode(p, load)));
      } catch (e) { body.innerHTML = ""; body.append(h("div", { class: "empty", text: dbErr(e) })); }
    };
    [["all", "Все"], ["friends", "Друзья"], ["groups", "Группы"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === filter ? "on" : "", text: label, onclick: () => { filter = k; tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); load(); } });
      tabs.append(b);
    });
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Новости", h("span", { class: "r" }, [h("button", { class: "link-btn", type: "button", text: "обновить", onclick: () => load() })])]), tabs, body]));
    load();
  }
  async function friendsPage() {
    const main = el("main");
    main.innerHTML = "";
    const rows = await api.friendRows().catch(() => []);
    const accepted = rows.filter(r => r.status === "accepted");
    const incoming = rows.filter(r => r.status === "pending" && r.requester !== ME.id);
    const outgoing = rows.filter(r => r.status === "pending" && r.requester === ME.id);
    let tab = "all";
    const body = h("div", { class: "bx-body" });
    const tabs = h("div", { class: "tabs" });
    const search = h("input", { placeholder: "Найти светляка по имени или фамилии", style: { width: "100%" } });
    const rowNode = (p, right) => h("div", { class: "fr-row" }, [
      h("img", { class: "ava", src: avatar(p, 50), alt: "" }),
      h("div", { class: "fb" }, [h("a", { href: "#/user/" + p.id, style: { fontWeight: "bold" }, text: fullName(p) }), h("div", { class: "small muted", text: (ONLINE.has(p.id) ? "● в сети · " : "○ ") + (p.status || p.city || "светляк луга") })]),
      h("div", { class: "fa" }, right)
    ]);
    const paint = () => {
      body.innerHTML = "";
      const list = tab === "all" ? accepted : tab === "online" ? accepted.filter(r => ONLINE.has(r.other.id)) : tab === "in" ? incoming : outgoing;
      if (!list.length) { body.append(h("div", { class: "empty", text: tab === "in" ? "Новых заявок нет" : tab === "out" ? "Исходящих заявок нет" : "Здесь пока никого. Найди светляков поиском выше." })); return; }
      list.forEach(r => {
        const p = r.other, right = [];
        if (tab === "in") {
          right.push(h("button", { class: "btn pri sm", type: "button", text: "Принять", onclick: async () => { try { await api.accept(r.a, r.b); toast("Друг добавлен", "ok"); App.go("#/friends"); } catch (e) { fail(e); } } }));
          right.push(h("button", { class: "btn sm", type: "button", text: "Отклонить", onclick: async () => { try { await api.drop(r.a, r.b); App.go("#/friends"); } catch (e) { fail(e); } } }));
        } else if (tab === "out") {
          right.push(h("button", { class: "btn sm", type: "button", text: "Отменить", onclick: async () => { try { await api.drop(r.a, r.b); App.go("#/friends"); } catch (e) { fail(e); } } }));
        } else {
          right.push(h("a", { class: "btn sm", href: "#/im/" + p.id, text: "Сообщение" }));
          right.push(h("button", { class: "btn sm", type: "button", text: "На луг", onclick: () => Chat.invite(p.id) }));
          right.push(h("button", { class: "btn dgr sm", type: "button", text: "Удалить", onclick: () => confirmBox("Удалить из друзей?", fullName(p) + " больше не будет в списке.", async () => { try { await api.drop(r.a, r.b); App.go("#/friends"); } catch (e) { fail(e); } }, true) }));
        }
        body.append(rowNode(p, right));
      });
    };
    [["all", "Все друзья"], ["online", "В сети"], ["in", "Заявки (" + incoming.length + ")"], ["out", "Исходящие"]].forEach(([k, label]) => {
      const b = h("button", { type: "button", class: k === tab ? "on" : "", text: label, onclick: () => { tab = k; tabs.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); paint(); } });
      tabs.append(b);
    });
    let timer = 0;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      const q = search.value.trim();
      timer = setTimeout(async () => {
        if (!q) { tab = "all"; tabs.querySelectorAll("button").forEach((x, i) => x.classList.toggle("on", i === 0)); paint(); return; }
        tabs.querySelectorAll("button").forEach(x => x.classList.remove("on"));
        body.innerHTML = "";
        body.append(h("div", { class: "empty", text: "Ищем…" }));
        try {
          const found = await api.people(q, 20);
          body.innerHTML = "";
          if (!found.length) { body.append(h("div", { class: "empty", text: "Никого не нашли по «" + q + "»" })); return; }
          found.forEach(p => {
            const rel = rows.find(r => r.other.id === p.id);
            const right = [h("a", { class: "btn sm", href: "#/im/" + p.id, text: "Написать" })];
            if (!rel) right.push(h("button", { class: "btn pri sm", type: "button", text: "В друзья", onclick: async () => { try { await api.request(p.id); toast("Заявка ушла", "ok"); App.go("#/friends"); } catch (e) { fail(e); } } }));
            else right.push(h("span", { class: "small muted", text: rel.status === "accepted" ? "уже друг" : "заявка есть" }));
            body.append(rowNode(p, right));
          });
        } catch (e) { body.innerHTML = ""; body.append(h("div", { class: "empty", text: dbErr(e) })); }
      }, 260);
    });
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Друзья", h("span", { class: "r" }, [h("span", { class: "small muted", text: accepted.length + " друзей" })])]), tabs, h("div", { class: "bx-body" }, [search]), body]));
    paint();
  }
  async function photosPage() {
    const main = el("main");
    main.innerHTML = "";
    const file = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
    const cap = h("input", { placeholder: "Подпись к фото (не обязательно)", maxlength: "160", style: { flex: "1", minWidth: "140px" } });
    const upBtn = h("button", { class: "btn pri", type: "button", text: "Загрузить фотографию" });
    const grid = h("div", { class: "bx-body" });
    const load = async () => {
      grid.innerHTML = "";
      try {
        const photos = await api.photos(ME.id);
        if (!photos.length) { grid.append(h("div", { class: "empty", text: "Фотографий ещё нет. Загрузи первую — она появится на странице." })); return; }
        grid.append(h("div", { class: "photos-grid" }, photos.map((ph, i) => h("img", { src: ph.data, alt: ph.caption || "фото", onclick: () => lightbox(photos, i) }))));
        grid.append(h("div", { style: { marginTop: "12px" } }, photos.map(ph => h("div", { class: "fr-row" }, [
          h("img", { class: "ava", src: ph.data, alt: "" }),
          h("div", { class: "fb" }, [h("div", { text: ph.caption || "без подписи" }), h("div", { class: "small muted", text: ago(ph.created_at) })]),
          h("div", { class: "fa" }, [
            h("button", { class: "btn sm", type: "button", text: "Подпись", onclick: () => {
              const inp = h("input", { value: ph.caption || "", maxlength: "160" });
              modal("Подпись к фото", inp, c => [h("button", { class: "btn", type: "button", text: "Отмена", onclick: c }), h("button", { class: "btn pri", type: "button", text: "Сохранить", onclick: async () => { try { await api.setCaption(ph.id, inp.value.trim()); c(); load(); toast("Подпись сохранена", "ok"); } catch (e) { fail(e); } } })]);
            } }),
            h("button", { class: "btn dgr sm", type: "button", text: "Удалить", onclick: () => confirmBox("Удалить фото?", "Фотография исчезнет навсегда.", async () => { try { await api.delPhoto(ph.id); load(); toast("Фото удалено", "ok"); } catch (e) { fail(e); } }, true) })
          ])
        ]))));
      } catch (e) { grid.append(h("div", { class: "empty", text: dbErr(e) })); }
    };
    upBtn.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      upBtn.disabled = true;
      upBtn.textContent = "Сжимаем…";
      try {
        const data = await shrinkImage(f, 1000, .82);
        if (data.length > 1200000) throw new Error("Фото слишком большое даже после сжатия");
        await api.addPhoto(data, cap.value.trim());
        cap.value = "";
        toast("Фотография добавлена", "ok");
        await load();
      } catch (e) { fail(e, "Не вышло загрузить фото"); }
      finally { upBtn.disabled = false; upBtn.textContent = "Загрузить фотографию"; file.value = ""; }
    });
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои фотографии", h("span", { class: "r" }, [h("span", { class: "small muted", text: "сжимается до 1000px" })])]),
      h("div", { class: "bx-body" }, [h("div", { class: "row" }, [upBtn, cap, file])]),
      grid
    ]));
    load();
  }
  async function groupsPage(id) {
    const main = el("main");
    main.innerHTML = "";
    if (id) {
      const g = await api.group(id);
      if (!g) { main.append(h("section", { class: "box" }, [h("div", { class: "bx-body" }, [h("div", { class: "empty", text: "Группа не найдена" })])])); return; }
      main.append(h("section", { class: "box" }, [
        h("div", { class: "bx-head" }, [g.name, h("span", { class: "r" }, [h("a", { href: "#/groups", text: "все группы" })])]),
        h("div", { class: "bx-body" }, [
          h("div", { class: "grp" }, [
            h("div", { class: "gi", style: { background: g.tint }, text: g.name.charAt(0) }),
            h("div", { class: "gb" }, [
              h("div", { class: "gn", text: g.name }),
              h("div", { class: "small muted", style: { margin: "4px 0 8px" }, text: g.about }),
              h("div", { class: "small muted", text: g.members + " участников" }),
              h("div", { class: "row", style: { marginTop: "8px" } }, [
                g.joined ? h("button", { class: "btn", type: "button", text: "Выйти из группы", onclick: async () => { try { await api.leave(g.id); App.go("#/group/" + g.id); } catch (e) { fail(e); } } })
                  : h("button", { class: "btn pri", type: "button", text: "Вступить в группу", onclick: async () => { try { await api.join(g.id); toast("Добро пожаловать", "ok"); App.go("#/group/" + g.id); } catch (e) { fail(e); } } }),
                h("a", { class: "btn", href: "#/games", text: "Играть вместе" })
              ])
            ])
          ]),
          g.people.length ? h("div", { class: "grid-people", style: { marginTop: "10px" } }, g.people.slice(0, 12).map(p => h("a", { class: "pc", href: "#/user/" + p.id }, [h("img", { src: avatar(p, 88), alt: "" }), h("span", { class: "nm", text: fullName(p) })]))) : h("div", { class: "empty", text: "Участников пока нет — будь первым" })
        ])
      ]));
      main.append(wallBox("group", g.id, "Стена группы", g.joined).box);
      return;
    }
    const groups = await api.groups().catch(() => []);
    const search = h("input", { placeholder: "Поиск группы", style: { width: "100%" } });
    const body = h("div", { class: "bx-body" });
    const paint = () => {
      const q = search.value.trim().toLowerCase();
      body.innerHTML = "";
      const list = groups.filter(g => !q || g.name.toLowerCase().includes(q));
      if (!list.length) { body.append(h("div", { class: "empty", text: "Ничего не нашли" })); return; }
      list.forEach(g => body.append(h("div", { class: "grp" }, [
        h("div", { class: "gi", style: { background: g.tint }, text: g.name.charAt(0) }),
        h("div", { class: "gb" }, [h("a", { class: "gn", href: "#/group/" + g.id, text: g.name }), h("div", { class: "small muted", text: g.about }), h("div", { class: "small muted", text: g.members + " участников" + (g.joined ? " · ты участник" : "") })]),
        h("div", { class: "fa" }, [g.joined
          ? h("button", { class: "btn sm", type: "button", text: "Выйти", onclick: async () => { try { await api.leave(g.id); App.go("#/groups"); } catch (e) { fail(e); } } })
          : h("button", { class: "btn pri sm", type: "button", text: "Вступить", onclick: async () => { try { await api.join(g.id); toast("Ты в группе", "ok"); App.go("#/groups"); } catch (e) { fail(e); } } })])
      ])));
    };
    search.addEventListener("input", paint);
    main.append(h("section", { class: "box" }, [h("div", { class: "bx-head" }, ["Группы", h("span", { class: "r" }, [h("span", { class: "small muted", text: groups.length + " клубов" })])]), h("div", { class: "bx-body" }, [search]), body]));
    paint();
  }
  async function settingsPage() {
    const main = el("main");
    main.innerHTML = "";
    const name = h("input", { value: ME.name || "", maxlength: "24" });
    const surname = h("input", { value: ME.surname || "", maxlength: "24" });
    const status = h("input", { value: ME.status || "", maxlength: "120" });
    const city = h("input", { value: ME.city || "", maxlength: "60" });
    const about = h("textarea", { maxlength: "400", style: { minHeight: "70px" } });
    about.value = ME.about || "";
    const avaImg = h("img", { class: "ava-big", src: avatar(ME, 180), alt: "", style: { width: "180px", height: "180px" } });
    const file = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
    const sw = h("div", { class: "swatches" });
    let color = ME.color || PALETTE[0];
    PALETTE.forEach(c => {
      const b = h("button", { type: "button", class: c === color ? "on" : "", style: { "--c": c }, title: c, onclick: () => { color = c; sw.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on"); avaImg.src = avatar({ ...ME, color, avatar: "" }, 180); } });
      sw.append(b);
    });
    const theme = h("select", {}, [h("option", { value: "day", text: "Классический день" }), h("option", { value: "night", text: "Ночной луг" })]);
    theme.value = Store.get("lug-theme", "day");
    theme.addEventListener("change", () => { Store.set("lug-theme", theme.value); document.body.classList.toggle("night", theme.value === "night"); });
    const saveBtn = h("button", { class: "btn pri", type: "submit", text: "Сохранить страницу" });
    const form = h("form", {}, [
      h("label", { class: "fld" }, [h("span", { text: "Имя" }), name]),
      h("label", { class: "fld" }, [h("span", { text: "Фамилия" }), surname]),
      h("label", { class: "fld" }, [h("span", { text: "Статус" }), status]),
      h("label", { class: "fld" }, [h("span", { text: "Город" }), city]),
      h("label", { class: "fld" }, [h("span", { text: "О себе" }), about]),
      h("div", { class: "fld" }, [h("span", { text: "Цвет свечения" }), sw]),
      h("label", { class: "fld" }, [h("span", { text: "Оформление" }), theme]),
      saveBtn
    ]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      saveBtn.disabled = true;
      try {
        await api.saveMe({ name: name.value.trim().slice(0, 24) || ME.name, surname: surname.value.trim().slice(0, 24), status: status.value.trim(), city: city.value.trim(), about: about.value.trim(), color });
        avaImg.src = avatar(ME, 180);
        App.paintMe();
        toast("Страница сохранена", "ok");
      } catch (err) { fail(err, "Не сохранилось"); }
      finally { saveBtn.disabled = false; }
    });
    const upBtn = h("button", { class: "btn", type: "button", text: "Загрузить аватар" });
    const genBtn = h("button", { class: "btn", type: "button", text: "Сгенерировать светляка" });
    upBtn.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      upBtn.disabled = true;
      try { const data = await shrinkImage(f, 320, .85); await api.saveMe({ avatar: data }); avaImg.src = avatar(ME, 180); App.paintMe(); toast("Аватар обновлён", "ok"); }
      catch (err) { fail(err, "Не вышло"); }
      finally { upBtn.disabled = false; file.value = ""; }
    });
    genBtn.addEventListener("click", async () => { try { await api.saveMe({ avatar: "" }); avaImg.src = avatar(ME, 180); App.paintMe(); toast("Светляк перерисован", "ok"); } catch (e) { fail(e); } });
    const wipe = h("button", { class: "btn dgr", type: "button", text: "Очистить мои записи, фото и рекорды" });
    wipe.addEventListener("click", () => confirmBox("Очистить всё моё?", "Удалятся записи, комментарии, фотографии, рекорд и сохранение игры. Аккаунт останется.", async () => { try { await api.wipeMine(); toast("Данные очищены", "ok"); App.go("#/profile"); } catch (e) { fail(e); } }, true));
    main.append(h("section", { class: "box" }, [
      h("div", { class: "bx-head" }, ["Мои настройки"]),
      h("div", { class: "bx-body" }, [h("div", { class: "set-grid" }, [
        h("div", {}, [avaImg, h("div", { style: { display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px" } }, [upBtn, genBtn, file])]),
        h("div", { style: { minWidth: "0" } }, [form, h("hr", { style: { margin: "16px 0", border: "none", borderTop: "1px solid var(--line)" } }), h("div", { class: "small muted", style: { marginBottom: "8px" }, text: "Аккаунт " + ME.id.slice(0, 8) + " · вход через Supabase Auth" }), h("div", { class: "row" }, [wipe, h("button", { class: "btn", type: "button", text: "Выйти из аккаунта", onclick: () => App.logout() })])])
      ])])
    ]));
  }
  return { profilePage, feedPage, friendsPage, photosPage, groupsPage, settingsPage, lightbox, wallBox, postNode };
})();
