const Auth = (() => {
  let mode = "in";
  function msg(text, kind) {
    const box = el("authMsg");
    if (!text) { box.hidden = true; return; }
    box.hidden = false;
    box.className = "auth-msg " + (kind || "err");
    box.textContent = text;
  }
  function paint() {
    el("authTitle").textContent = mode === "in" ? "Вход" : "Регистрация";
    el("authSwap").textContent = mode === "in" ? "регистрация" : "у меня есть аккаунт";
    el("nameFld").hidden = mode === "in";
    el("authGo").textContent = mode === "in" ? "Войти" : "Создать аккаунт";
    el("aPass").setAttribute("autocomplete", mode === "in" ? "current-password" : "new-password");
    msg("");
  }
  function fireflies() {
    const box = el("promoFire");
    box.innerHTML = "";
    for (let i = 0; i < 7; i++) {
      const f = h("i", { style: { left: (4 + i * 12) + "%", top: (18 + (i * 37) % 62) + "%", animationDelay: (-i * 1.3) + "s", animationDuration: (7 + i) + "s", background: PALETTE[i % PALETTE.length], boxShadow: "0 0 12px 4px " + PALETTE[i % PALETTE.length] + "88" } });
      box.append(f);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (!SB) { msg("Сначала подключи проект Supabase — ссылка «настроить подключение» ниже."); return; }
    const email = el("aMail").value.trim(), pass = el("aPass").value;
    if (!email || pass.length < 6) { msg("Нужна почта и пароль не короче 6 символов."); return; }
    el("authGo").disabled = true;
    try {
      if (mode === "up") {
        const name = (el("aName").value.trim() || email.split("@")[0]).slice(0, 24);
        const { data, error } = await SB.auth.signUp({ email, password: pass, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (data && !data.session) msg("Письмо с подтверждением ушло на " + email + ". Подтверди и войди.", "ok");
        else msg("Аккаунт создан, входим…", "ok");
      } else {
        const { error } = await SB.auth.signInWithPassword({ email, password: pass });
        if (error) throw error;
      }
    } catch (err) {
      const t = String(err && err.message || err);
      msg(/Invalid login/i.test(t) ? "Почта или пароль не подошли." : /already registered|exists/i.test(t) ? "Такой аккаунт уже есть — попробуй войти." : /Email not confirmed/i.test(t) ? "Почта ещё не подтверждена — проверь ящик." : t);
    } finally { el("authGo").disabled = false; }
  }
  async function oauth(provider) {
    if (!SB) { msg("Сначала подключи проект Supabase."); return; }
    msg("");
    try {
      const { error } = await SB.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    } catch (err) {
      const t = String(err && err.message || err);
      msg(/not enabled|unsupported/i.test(t) ? "Провайдер " + provider + " выключен в Supabase → Authentication → Providers." : t);
    }
  }
  function saveCfg() {
    const url = el("cfgUrl").value.trim().replace(/\/+$/, ""), key = el("cfgKey").value.trim();
    if (!/^https:\/\/.+/.test(url) || key.length < 30) { msg("Похоже, URL или ключ введены не полностью."); return; }
    Store.setJson("lug-cfg", { url, key });
    location.reload();
  }
  function init() {
    el("authYear").textContent = new Date().getFullYear();
    fireflies();
    paint();
    el("authForm").addEventListener("submit", submit);
    el("authSwap").addEventListener("click", e => { e.preventDefault(); mode = mode === "in" ? "up" : "in"; paint(); });
    document.querySelectorAll(".btn-oauth").forEach(b => b.addEventListener("click", () => oauth(b.dataset.p)));
    el("cfgToggle").addEventListener("click", e => { e.preventDefault(); el("setup").hidden = !el("setup").hidden; });
    el("cfgSave").addEventListener("click", saveCfg);
    el("cfgUrl").value = CFG.url;
    el("cfgKey").value = CFG.key;
    if (!CFG.url || !CFG.key) {
      el("setup").hidden = false;
      msg("Проект Supabase ещё не подключён. Вставь URL и anon-ключ ниже — они сохранятся в этом браузере.", "ok");
    }
  }
  function show() { document.body.classList.add("guest"); el("auth").hidden = false; el("shell").hidden = true; }
  function hide() { document.body.classList.remove("guest"); el("auth").hidden = true; el("shell").hidden = false; }
  return { init, show, hide };
})();
