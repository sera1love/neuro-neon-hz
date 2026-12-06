(function () {
  const cfg = window.MEADOW_CONFIG || {};
  const ROOM = String(cfg.ROOM || "main").slice(0, 32) || "main";
  World.setSeed(seedOf(ROOM));
  const $ = id => document.getElementById(id);
  let game;
  try { game = new Game(); game.attract(); }
  catch (e) {
    console.error(e);
    document.body.innerHTML = '<div style="padding:40px;font-family:system-ui;color:#f7edd8;background:#0b0a2e;min-height:100vh"><h1>Луг не открылся</h1><p style="color:#a99ecf;margin-top:12px">Обнови страницу с очисткой кэша (Ctrl+F5). Если повторяется — пришли текст из консоли (F12).</p></div>';
    return;
  }
  let detected = null, currentNet = null;
  const boot = Save.read(ROOM);
  let chosenColor = (boot && boot.profile && boot.profile.color) || Store.get("nm-color", PALETTE[0]);
  if (!PALETTE.includes(chosenColor)) chosenColor = PALETTE[0];
  const nameInput = $("nameInput"), joinBtn = $("joinBtn"), modeChip = $("modeChip"), modeNote = $("modeNote");
  const ADJ = ["Шустрый", "Неоновый", "Лунный", "Искристый", "Тёплый", "Дерзкий", "Сонный", "Храбрый"];
  const NOUN = ["Светляк", "Огонёк", "Жучок", "Лучик", "Мотылёк"];
  const randomName = () => ADJ[Math.floor(Math.random() * ADJ.length)] + " " + NOUN[Math.floor(Math.random() * NOUN.length)] + "-" + Math.floor(rand(10, 99));
  nameInput.value = (boot && boot.profile && boot.profile.name) || Store.get("nm-name", "") || randomName();
  $("diceBtn").addEventListener("click", () => { nameInput.value = randomName(); AudioEngine.click(); });

  const sw = $("swatches");
  PALETTE.forEach(c => {
    const b = document.createElement("button");
    b.type = "button"; b.style.setProperty("--c", c); b.title = c;
    if (c === chosenColor) b.classList.add("sel");
    b.addEventListener("click", () => { chosenColor = c; sw.querySelectorAll("button").forEach(x => x.classList.remove("sel")); b.classList.add("sel"); Store.set("nm-color", c); AudioEngine.click(); });
    sw.append(b);
  });

  function renderSaveCard() {
    const s = Save.read(ROOM);
    const card = $("saveCard"), box = $("saveStats");
    if (!s || !s.self) { card.hidden = true; return; }
    card.hidden = false;
    box.innerHTML = "";
    const items = ["★ " + int(s.self.delivered, 0), "⚡ " + int(s.self.e, 0), "Ночь " + int(s.world && s.world.night, 1), "◆ " + int(s.world && s.world.lit, 0), "в игре " + fmtDur(s.self.playMs), "искр " + int(s.self.collected, 0), "потуханий " + int(s.self.deaths, 0)];
    items.forEach(t => { const sp = document.createElement("span"); sp.textContent = t; box.append(sp); });
  }
  renderSaveCard();
  $("saveWipe").addEventListener("click", () => {
    Save.clear(ROOM);
    UPGRADES.forEach(u => game.upg[u.k] = 0);
    game.spent = 0; game.saveUpgrades(); game.syncUpgradeButtons();
    renderSaveCard();
    AudioEngine.deny();
    game.toast("Сохранение очищено — начнём с чистого луга", "info");
  });
  $("storeNote").textContent = Store.ok ? "Прогресс сохраняется в этом браузере автоматически." : "Браузер запретил localStorage (приватный режим?) — прогресс живёт только до закрытия вкладки.";

  function setMode(label, note) { modeChip.innerHTML = "<i></i>"; modeChip.append(document.createTextNode(label)); modeNote.textContent = note; }
  async function detect() {
    if (cfg.JAVA_WS) return { mode: "java", url: cfg.JAVA_WS, label: "Java-сервер", note: "Мир ведёт внешний Java-сервер. Комната: " + ROOM };
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch("api/ping", { signal: ctl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (r.ok && (await r.text()).trim() === "pong")
        return { mode: "java", url: (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws?room=" + encodeURIComponent(ROOM), label: "Java-сервер", note: "Этот луг раздаёт и ведёт Java-сервер. Открой соседние вкладки — уже онлайн." };
    } catch (e) {}
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY)
      return { mode: "supabase", label: "Supabase Realtime", note: "Онлайн через Supabase. Комната: " + ROOM + ". Зови друзей той же ссылкой." };
    return { mode: "solo", label: "Соло-тренировка", note: "Онлайн выключен: впиши ключи Supabase в js/config.js или запусти Java-сервер. Мир, апгрейды и сохранение работают полностью." };
  }
  detect().then(d => { detected = d; setMode(d.label, d.note); joinBtn.disabled = false; })
    .catch(() => { detected = { mode: "solo", label: "Соло-луг", note: "" }; setMode("Соло-луг", ""); joinBtn.disabled = false; });

  function makeNet(d, profile) {
    if (d.mode === "java") return new JavaNet(d.url, profile);
    if (d.mode === "supabase") return new SupabaseNet(cfg, profile);
    return new SoloNet(profile);
  }
  function join() {
    const name = (nameInput.value.trim() || randomName()).slice(0, 16);
    Store.set("nm-name", name); Store.set("nm-color", chosenColor);
    const profile = { name, color: chosenColor };
    AudioEngine.init(); AudioEngine.click();
    if (currentNet) currentNet.destroy();
    currentNet = makeNet(detected, profile);
    window.MeadowMain.modeLabel = detected.label;
    game.begin(currentNet, profile, { room: ROOM, mode: detected.mode });
    currentNet.start();
    if (detected.mode === "solo") game.onStatus("solo");
  }
  window.MeadowMain = {
    modeLabel: "",
    fallbackSolo() {
      game.toast("Онлайн недоступен — включена соло-тренировка", "warn");
      if (currentNet) currentNet.destroy();
      const profile = game.profile || { name: nameInput.value.trim() || randomName(), color: chosenColor };
      currentNet = new SoloNet(profile);
      this.modeLabel = "Соло-луг";
      game.begin(currentNet, profile, { room: ROOM, mode: "solo" });
      currentNet.start();
      game.onStatus("solo");
    }
  };
  $("lobbyForm").addEventListener("submit", e => { e.preventDefault(); if (detected) join(); });

  const soundBtn = $("soundBtn");
  function syncSound() { $("icoOn").hidden = AudioEngine.muted; $("icoOff").hidden = !AudioEngine.muted; soundBtn.classList.toggle("on", !AudioEngine.muted); }
  soundBtn.addEventListener("click", () => { AudioEngine.setMuted(!AudioEngine.muted); syncSound(); });
  syncSound();

  const settings = $("settings"), gearBtn = $("gearBtn");
  gearBtn.addEventListener("click", e => { e.stopPropagation(); settings.hidden = !settings.hidden; AudioEngine.click(); });
  document.addEventListener("click", e => { if (!settings.hidden && !settings.contains(e.target) && !gearBtn.contains(e.target)) settings.hidden = true; });
  const volRange = $("volRange");
  volRange.value = Math.round(AudioEngine.vol * 100);
  volRange.addEventListener("input", () => AudioEngine.setVol(volRange.value / 100));
  const particleSel = $("particleSel");
  particleSel.value = game.quality;
  particleSel.addEventListener("change", () => { game.quality = particleSel.value === "low" ? "low" : "high"; Store.set("nm-particles", game.quality); game.resize(); });
  const glowChk = $("glowChk");
  glowChk.checked = game.glowOn;
  glowChk.addEventListener("change", () => { game.glowOn = glowChk.checked; Store.set("nm-glow", game.glowOn ? "1" : "0"); });
  const shakeChk = $("shakeChk");
  shakeChk.checked = game.shakeOn;
  shakeChk.addEventListener("change", () => { game.shakeOn = shakeChk.checked; Store.set("nm-shake", game.shakeOn ? "1" : "0"); });
  $("respawnNow").addEventListener("click", () => { settings.hidden = true; game.goHome(); });
  const wipeBtn = $("wipeBtn");
  let wipeArmed = 0;
  wipeBtn.addEventListener("click", () => {
    const now = Date.now();
    if (now - wipeArmed > 4000) { wipeArmed = now; wipeBtn.textContent = "Точно сбросить? Нажми ещё раз"; wipeBtn.classList.add("armed"); AudioEngine.deny(); setTimeout(() => { if (Date.now() - wipeArmed >= 3900) { wipeBtn.textContent = "Сбросить прогресс"; wipeBtn.classList.remove("armed"); } }, 4100); return; }
    wipeArmed = 0; wipeBtn.textContent = "Сбросить прогресс"; wipeBtn.classList.remove("armed");
    settings.hidden = true;
    game.wipeProgress();
    renderSaveCard();
  });
  $("menuBtn").addEventListener("click", () => {
    settings.hidden = true;
    game.persist();
    if (currentNet) { currentNet.destroy(); currentNet = null; }
    game.attract();
    renderSaveCard();
  });
  $("helpBtn").addEventListener("click", () => { game.el.helpOverlay.hidden = !game.el.helpOverlay.hidden; AudioEngine.click(); });

  const rosterToggle = $("rosterToggle"), roster = $("roster");
  const upgToggle = $("upgToggle"), dock = $("rightDock");
  if (window.innerWidth < 980) { roster.classList.remove("open"); dock.classList.remove("open"); }
  rosterToggle.classList.toggle("on", roster.classList.contains("open"));
  upgToggle.classList.toggle("on", dock.classList.contains("open"));
  rosterToggle.addEventListener("click", () => { roster.classList.toggle("open"); rosterToggle.classList.toggle("on", roster.classList.contains("open")); AudioEngine.click(); });
  upgToggle.addEventListener("click", () => { dock.classList.toggle("open"); upgToggle.classList.toggle("on", dock.classList.contains("open")); AudioEngine.click(); game.resize(); });

  let errShown = 0;
  window.addEventListener("error", ev => {
    console.error("[meadow]", ev.error || ev.message);
    if (Date.now() - errShown > 20000) { errShown = Date.now(); try { game.toast("Мелкая ошибка перехвачена — луг продолжает жить", "warn"); } catch (e) {} }
  });
  window.addEventListener("unhandledrejection", ev => { console.error("[meadow] promise", ev.reason); });
})();
