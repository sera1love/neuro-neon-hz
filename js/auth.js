const Auth = (() => {
  let mode = "in", phonePending = "", cooldown = 0;
  function msg(text, kind) {
    const box = el("authMsg");
    if (!box) return;
    if (!text) { box.hidden = true; return; }
    box.hidden = false;
    box.className = "auth-msg " + (kind || "err");
    box.textContent = text;
  }
  function paint() {
    setText("authTitle", mode === "in" ? "Вход" : "Регистрация");
    setText("authSwap", mode === "in" ? "регистрация" : "у меня есть аккаунт");
    setText("authGo", mode === "in" ? "Войти" : "Создать аккаунт");
    const nf = el("nameFld"); if (nf) nf.hidden = mode === "in";
    const p = el("aPass"); if (p) p.setAttribute("autocomplete", mode === "in" ? "current-password" : "new-password");
    msg("");
  }
  function fireflies() {
    const box = el("promoFire");
    if (!box) return;
    box.innerHTML = "";
    for (let i = 0; i < 7; i++) box.append(h("i", { style: { left: (4 + i * 12) + "%", top: (18 + (i * 37) % 62) + "%", animationDelay: (-i * 1.3) + "s", animationDuration: (7 + i) + "s", background: PALETTE[i % PALETTE.length], boxShadow: "0 0 12px 4px " + PALETTE[i % PALETTE.length] + "88" } }));
  }
  function human(err) {
    const t = String(err && err.message || err);
    if (/Invalid login/i.test(t)) return "Почта или пароль не подошли.";
    if (/already registered|already exists|User already/i.test(t)) return "Такой аккаунт уже есть — попробуй войти.";
    if (/Email not confirmed/i.test(t)) return "Почта не подтверждена — проверь ящик.";
    if (/Password should be/i.test(t)) return "Пароль должен быть не короче 6 символов.";
    if (/not enabled|unsupported provider|provider is not enabled/i.test(t)) return "Этот способ входа выключен в Supabase → Authentication → Providers.";
    if (/phone.*disabled|Unsupported phone provider|SMS/i.test(t)) return "Телефонный вход не настроен: включи Phone в Supabase и подключи SMS-провайдера.";
    if (/rate limit|security purposes|after \d+ seconds/i.test(t)) return "Слишком часто — подожди полминуты.";
    if (/Unable to validate|invalid.*phone/i.test(t)) return "Номер не прошёл проверку. Формат: +7 900 123-45-67.";
    if (/expired|invalid otp|Invalid token/i.test(t)) return "Код неверный или устарел — запроси новый.";
    return dbErr(err);
  }
  async function submit(e) {
    e.preventDefault();
    if (!SB) { msg("Сначала подключи проект Supabase — ссылка «настроить подключение» ниже."); return; }
    const email = val("aMail").trim(), pass = val("aPass");
    if (!email || pass.length < 6) { msg("Нужна почта и пароль не короче 6 символов."); return; }
    const btn = el("authGo"); if (btn) btn.disabled = true;
    try {
      if (mode === "up") {
        const name = (val("aName").trim() || email.split("@")[0]).slice(0, 24);
        const surname = val("aSurname").trim().slice(0, 24);
        const { data, error } = await SB.auth.signUp({ email, password: pass, options: { data: { name, surname }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        msg(data && !data.session ? "Письмо с подтверждением ушло на " + email + ". Подтверди и войди." : "Аккаунт создан, входим…", "ok");
      } else {
        const { error } = await SB.auth.signInWithPassword({ email, password: pass });
        if (error) throw error;
      }
    } catch (err) { msg(human(err)); }
    finally { if (btn) btn.disabled = false; }
  }
  async function google() {
    if (!SB) { msg("Сначала подключи проект Supabase."); return; }
    msg("");
    try {
      const { error } = await SB.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    } catch (err) { msg(human(err)); }
  }
  function normPhone(raw) {
    let s = String(raw || "").replace(/[^\d+]/g, "");
    if (s.startsWith("8") && s.length === 11) s = "+7" + s.slice(1);
    if (!s.startsWith("+")) s = "+" + s;
    return /^\+\d{8,15}$/.test(s) ? s : "";
  }
  async function sendCode(e) {
    e.preventDefault();
    if (!SB) { msg("Сначала подключи проект Supabase."); return; }
    if (Date.now() < cooldown) { msg("Код уже отправлен — подожди " + Math.ceil((cooldown - Date.now()) / 1000) + "с."); return; }
    const phone = normPhone(val("aPhone"));
    if (!phone) { msg("Номер в формате +7 900 123-45-67."); return; }
    const btn = el("phoneSend"); if (btn) btn.disabled = true;
    try {
      const { error } = await SB.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } });
      if (error) throw error;
      phonePending = phone; cooldown = Date.now() + 30000;
      const pf = el("phoneForm"), cf = el("codeForm");
      if (pf) pf.hidden = true;
      if (cf) cf.hidden = false;
      msg("Код ушёл на " + phone, "ok");
      const c = el("aCode"); if (c) c.focus();
    } catch (err) { msg(human(err)); }
    finally { if (btn) btn.disabled = false; }
  }
  async function verifyCode(e) {
    e.preventDefault();
    if (!phonePending) { msg("Сначала запроси код."); return; }
    const token = val("aCode").trim();
    if (!/^\d{4,8}$/.test(token)) { msg("Код — это цифры из SMS."); return; }
    const btn = el("phoneVerify"); if (btn) btn.disabled = true;
    try {
      const { error } = await SB.auth.verifyOtp({ phone: phonePending, token, type: "sms" });
      if (error) throw error;
      msg("Готово, входим…", "ok");
    } catch (err) { msg(human(err)); }
    finally { if (btn) btn.disabled = false; }
  }
  function resetPhone() {
    phonePending = "";
    const cf = el("codeForm"), pf = el("phoneForm");
    if (cf) cf.hidden = true;
    if (pf) pf.hidden = false;
    const c = el("aCode"); if (c) c.value = "";
    msg("");
  }
  function saveCfg() {
    const url = val("cfgUrl").trim().replace(/\/+$/, ""), key = val("cfgKey").trim();
    if (!/^https:\/\/.+/.test(url) || key.length < 30) { msg("Похоже, URL или ключ введены не полностью."); return; }
    Store.setJson("lug-cfg", { url, key });
    location.reload();
  }
  function init() {
    setText("authYear", String(new Date().getFullYear()));
    fireflies();
    paint();
    on("authForm", "submit", submit);
    on("authSwap", "click", e => { e.preventDefault(); mode = mode === "in" ? "up" : "in"; paint(); });
    on("googleBtn", "click", google);
    on("phoneToggle", "click", () => { const b = el("phoneBox"); if (!b) return; b.hidden = !b.hidden; if (!b.hidden) { const p = el("aPhone"); if (p) p.focus(); } });
    on("phoneForm", "submit", sendCode);
    on("codeForm", "submit", verifyCode);
    on("phoneReset", "click", resetPhone);
    on("cfgToggle", "click", e => { e.preventDefault(); const s = el("setup"); if (s) s.hidden = !s.hidden; });
    on("cfgSave", "click", saveCfg);
    const u = el("cfgUrl"), k = el("cfgKey");
    if (u) u.value = CFG.url;
    if (k) k.value = CFG.key;
    if (!CFG.url || !CFG.key) {
      const s = el("setup"); if (s) s.hidden = false;
      msg("Проект Supabase ещё не подключён. Вставь URL и anon-ключ ниже — они сохранятся в этом браузере.", "ok");
    }
  }
  function show() { document.body.classList.add("guest"); const a = el("auth"), s = el("shell"); if (a) a.hidden = false; if (s) s.hidden = true; }
  function hide() { document.body.classList.remove("guest"); const a = el("auth"), s = el("shell"); if (a) a.hidden = true; if (s) s.hidden = false; }
  return { init, show, hide };
})();
