const Auth = (() => {
  let mode = "in";
  let phonePending = "";
  let cooldown = 0;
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
      box.append(h("i", { style: { left: (4 + i * 12) + "%", top: (18 + (i * 37) % 62) + "%", animationDelay: (-i * 1.3) + "s", animationDuration: (7 + i) + "s", background: PALETTE[i % PALETTE.length], boxShadow: "0 0 12px 4px " + PALETTE[i % PALETTE.length] + "88" } }));
    }
  }
  function humanError(err) {
    const t = String(err && err.message || err);
    if (/Invalid login/i.test(t)) return "Почта или пароль не подошли.";
    if (/already registered|exists/i.test(t)) return "Такой аккаунт уже есть — попробуй войти.";
    if (/Email not confirmed/i.test(t)) return "Почта ещё не подтверждена — проверь ящик.";
    if (/not enabled|unsupported|provider is not enabled/i.test(t)) return "Этот способ входа выключен в Supabase → Authentication → Providers.";
    if (/phone.*disabled|Unsupported phone provider|SMS/i.test(t)) return "Телефонный вход не настроен: включи Phone в Supabase и подключи SMS-провайдера (Twilio и т.п.).";
    if (/rate limit|security purposes|after \d+ seconds/i.test(t)) return "Слишком часто — подожди полминуты и попробуй снова.";
    if (/Unable to validate|invalid.*phone/i.test(t)) return "Номер не прошёл проверку. Формат: +7 900 123-45-67.";
    if (/expired|invalid otp|Invalid token|token has expired/i.test(t)) return "Код неверный или устарел — запроси новый.";
    return t;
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
    } catch (err) { msg(humanError(err)); }
    finally { el("authGo").disabled = false; }
  }
  async function google() {
    if (!SB) { msg("Сначала подключи проект Supabase."); return; }
    msg("");
    try {
      const { error } = await SB.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    } catch (err) { msg(humanError(err)); }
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
    const phone = normPhone(el("aPhone").value);
    if (!phone) { msg("Номер в формате +7 900 123-45-67 (8–15 цифр после +)."); return; }
    el("phoneSend").disabled = true;
    try {
      const { error } = await SB.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } });
      if (error) throw error;
      phonePending = phone;
      cooldown = Date.now() + 30000;
      el("phoneForm").hidden = true;
      el("codeForm").hidden = false;
      msg("Код ушёл на " + phone + ". Введи его ниже.", "ok");
      setTimeout(() => el("aCode").focus(), 30);
    } catch (err) { msg(humanError(err)); }
    finally { el("phoneSend").disabled = false; }
  }
  async function verifyCode(e) {
    e.preventDefault();
    if (!phonePending) { msg("Сначала запроси код."); return; }
    const token = el("aCode").value.trim();
    if (!/^\d{4,8}$/.test(token)) { msg("Код — это цифры из SMS."); return; }
    el("phoneVerify").disabled = true;
    try {
      const { error } = await SB.auth.verifyOtp({ phone: phonePending, token, type: "sms" });
      if (error) throw error;
      msg("Готово, входим…", "ok");
    } catch (err) { msg(humanError(err)); }
    finally { el("phoneVerify").disabled = false; }
  }
  function resetPhone() {
    phonePending = "";
    el("codeForm").hidden = true;
    el("phoneForm").hidden = false;
    el("aCode").value = "";
    msg("");
    el("aPhone").focus();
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
    el("googleBtn").addEventListener("click", google);
    el("phoneToggle").addEventListener("click", () => { el("phoneBox").hidden = !el("phoneBox").hidden; if (!el("phoneBox").hidden) el("aPhone").focus(); });
    el("phoneForm").addEventListener("submit", sendCode);
    el("codeForm").addEventListener("submit", verifyCode);
    el("phoneReset").addEventListener("click", resetPhone);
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
