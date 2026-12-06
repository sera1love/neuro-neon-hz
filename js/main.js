(function () {
  const cfg = window.MEADOW_CONFIG || {};
  World.setSeed(seedOf(cfg.ROOM || "main"));
  const game = new Game();
  game.attract();
  let detected = null, currentNet = null;
  let chosenColor = localStorage.getItem("nm-color") || PALETTE[0];
  if (!PALETTE.includes(chosenColor)) chosenColor = PALETTE[0];
  const $ = id => document.getElementById(id);
  const nameInput = $("nameInput"), joinBtn = $("joinBtn"), modeChip = $("modeChip"), modeNote = $("modeNote");
  const ADJ = ["Шустрый", "Неоновый", "Лунный", "Искристый", "Тёплый", "Дерзкий", "Сонный", "Храбрый"];
  const NOUN = ["Светляк", "Огонёк", "Жучок", "Лучик", "Мотылёк"];
  const randomName = () => ADJ[Math.floor(Math.random() * ADJ.length)] + " " + NOUN[Math.floor(Math.random() * NOUN.length)] + "-" + Math.floor(rand(10, 99));
  nameInput.value = localStorage.getItem("nm-name") || randomName();
  $("diceBtn").addEventListener("click", () => { nameInput.value = randomName(); AudioEngine.click(); });

  const sw = $("swatches");
  PALETTE.forEach(c => {
    const b = document.createElement("button");
    b.type = "button"; b.style.setProperty("--c", c); b.title = c;
    if (c === chosenColor) b.classList.add("sel");
    b.addEventListener("click", () => {
      chosenColor = c;
      sw.querySelectorAll("button").forEach(x => x.classList.remove("sel"));
      b.classList.add("sel"); AudioEngine.click();
    });
    sw.append(b);
  });

  function setMode(label, note) {
    modeChip.innerHTML = "<i></i>";
    modeChip.append(document.createTextNode(label));
    modeNote.textContent = note;
  }
  async function detect() {
    if (cfg.JAVA_WS) return { mode: "java", url: cfg.JAVA_WS, label: "Java-сервер", note: "Мир ведёт внешний Java-сервер. Комната: " + (cfg.ROOM || "main") };
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch("api/ping", { signal: ctl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (r.ok && (await r.text()).trim() === "pong")
        return { mode: "java", url: (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws?room=" + encodeURIComponent(cfg.ROOM || "main"), label: "Java-сервер", note: "Этот луг раздаёт и ведёт Java-сервер. Открой соседние вкладки — уже онлайн." };
    } catch (e) {}
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY)
      return { mode: "supabase", label: "Supabase Realtime", note: "Онлайн через Supabase. Комната: " + (cfg.ROOM || "main") + ". Зови друзей той же ссылкой." };
    return { mode: "solo", label: "Соло-тренировка", note: "Онлайн выключен: впиши ключи Supabase в js/config.js или запусти Java-сервер. Мир и апгрейды работают полностью." };
  }
  detect().then(d => { detected = d; setMode(d.label, d.note); joinBtn.disabled = false; });

  function makeNet(d, profile) {
    if (d.mode === "java") return new JavaNet(d.url, profile);
    if (d.mode === "supabase") return new SupabaseNet(cfg, profile);
    return new SoloNet(profile);
  }
  function join() {
    const name = (nameInput.value.trim() || randomName()).slice(0, 16);
    localStorage.setItem("nm-name", name);
    localStorage.setItem("nm-color", chosenColor);
    const profile = { name, color: chosenColor };
    AudioEngine.init(); AudioEngine.click();
    if (currentNet) currentNet.destroy();
    currentNet = makeNet(detected, profile);
    window.MeadowMain.modeLabel = detected.label;
    game.begin(currentNet, profile);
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
      game.begin(currentNet, profile);
      currentNet.start();
      game.onStatus("solo");
    }
  };
  $("lobbyForm").addEventListener("submit", e => { e.preventDefault(); if (detected) join(); });

  const soundBtn = $("soundBtn");
  function syncSound() { $("icoOn").hidden = AudioEngine.muted; $("icoOff").hidden = !AudioEngine.muted; }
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
  particleSel.addEventListener("change", () => { game.quality = particleSel.value; localStorage.setItem("nm-particles", game.quality); game.resize(); });
  const glowChk = $("glowChk");
  glowChk.checked = game.glowOn;
  glowChk.addEventListener("change", () => { game.glowOn = glowChk.checked; localStorage.setItem("nm-glow", game.glowOn ? "1" : "0"); });
  const shakeChk = $("shakeChk");
  shakeChk.checked = game.shakeOn;
  shakeChk.addEventListener("change", () => { game.shakeOn = shakeChk.checked; localStorage.setItem("nm-shake", game.shakeOn ? "1" : "0"); });
  $("respawnNow").addEventListener("click", () => { settings.hidden = true; game.travelAt = 0; game.self.e = Math.max(game.self.e, 25); game.travelTo("0:0"); });
  $("menuBtn").addEventListener("click", () => { settings.hidden = true; if (currentNet) { currentNet.destroy(); currentNet = null; } game.attract(); });
  $("helpBtn").addEventListener("click", () => { game.el.helpOverlay.hidden = !game.el.helpOverlay.hidden; AudioEngine.click(); });

  const rosterToggle = $("rosterToggle"), roster = $("roster");
  const upgToggle = $("upgToggle"), dock = $("rightDock");
  if (window.innerWidth < 980) { roster.classList.remove("open"); dock.classList.remove("open"); upgToggle.classList.remove("on"); }
  else upgToggle.classList.add("on");
  rosterToggle.addEventListener("click", () => { roster.classList.toggle("open"); rosterToggle.classList.toggle("on", roster.classList.contains("open")); AudioEngine.click(); });
  upgToggle.addEventListener("click", () => { dock.classList.toggle("open"); upgToggle.classList.toggle("on", dock.classList.contains("open")); AudioEngine.click(); });
  rosterToggle.classList.toggle("on", roster.classList.contains("open"));
})();
