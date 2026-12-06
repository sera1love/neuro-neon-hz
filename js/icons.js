const Icons = (() => {
  const S = {
    menu: "M4 6h16M4 12h16M4 18h16",
    mail: "M3 6h18v12H3zM3 7l9 6 9-6",
    help: "M12 21a9 9 0 1 0-9-9M9.5 9a2.5 2.5 0 0 1 5 .3c0 1.7-2.5 2-2.5 3.4M12 17h.01",
    friends: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    photos: "M3 5h18v14H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M21 15l-5-5-9 9",
    note: "M9 18V6l10-2v11M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
    bookmark: "M6 3h12v18l-6-4-6 4z",
    groups: "M12 3l4 4-4 4-4-4zM12 13l4 4-4 4-4-4zM5 8l3 3-3 3-3-3zM19 8l3 3-3 3-3-3z",
    spark: "M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1",
    sndOn: "M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
    sndOff: "M11 5L6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6",
    play: "M8 5v14l11-7z",
    pause: "M7 5h4v14H7zM13 5h4v14h-4z",
    prev: "M6 6h2v12H6zM18 6l-8 6 8 6z",
    next: "M16 6h2v12h-2zM6 6l8 6-8 6z",
    bolt: "M13 2L3 14h7l-1 8 11-12h-7z",
    bottle: "M10 2h4v4l2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10l2-4zM9 13h6",
    cookie: "M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-5 4 4 0 0 1-4-4zM9 10h.01M14 14h.01M10 15h.01",
    snake: "M4 7c4 0 4 4 8 4s4-4 8-4M4 14c4 0 4 4 8 4s4-4 8-4",
    upload: "M12 16V4M6 10l6-6 6 6M4 20h16",
    dice: "M4 4h16v16H4zM9 9h.01M15 9h.01M9 15h.01M15 15h.01M12 12h.01",
    like: "M12 21s-7-4.6-9.5-8.5C.6 9.6 2.6 6 6 6c2 0 3.2 1 4 2 .8-1 2-2 4-2 3.4 0 5.4 3.6 3.5 6.5C19 16.4 12 21 12 21z",
    check: "M4 12l5 5L20 6",
    cross: "M6 6l12 12M18 6L6 18",
    home: "M3 11l9-8 9 8M5 10v10h14V10",
    edit: "M4 20h4L20 8l-4-4L4 16z",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
    plus: "M12 5v14M5 12h14",
    close: "M6 6l12 12M18 6L6 18",
    bullet: "M12 10l3 2-3 2-3-2z",
    hand: "M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5a1.5 1.5 0 0 1 3 0v8M17 13a4 4 0 0 1-4 6h-2a5 5 0 0 1-5-5v-3a1.5 1.5 0 0 1 3 0",
    kiss: "M12 21s-7-4.6-9.5-8.5C.6 9.6 2.6 6 6 6c2 0 3.2 1 4 2 .8-1 2-2 4-2 3.4 0 5.4 3.6 3.5 6.5C19 16.4 12 21 12 21zM12 9v2",
    mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3",
    camera: "M3 7h4l2-2h6l2 2h4v12H3zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7",
    shush: "M12 21s-7-4.6-9.5-8.5C.6 9.6 2.6 6 6 6c2 0 3.2 1 4 2M4 4l16 16",
    clover: "M12 12a4 4 0 1 1 4-4 4 4 0 1 1-4 4 4 4 0 1 1-4 4 4 4 0 1 1 4-4z",
    masks: "M4 5h8v6a4 4 0 0 1-8 0zM12 9h8v6a4 4 0 0 1-8 0z",
    tag: "M3 12l9-9h9v9l-9 9zM16 8h.01",
    whisk: "M12 3v8M9 11c0 4 1.5 6 3 10 1.5-4 3-6 3-10M9 11h6",
    eat: "M7 3v8a2 2 0 0 0 4 0V3M9 3v18M17 3c-2 3-2 6 0 8v10",
    dance: "M12 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7v6M12 13l-4 8M12 13l4 8M8 9l4-2 4 2",
    letter: "M3 5h18v14H3zM3 6l9 7 9-7",
    hug: "M12 21s-7-4.6-9.5-8.5C.6 9.6 2.6 6 6 6c2 0 3.2 1 4 2M20 6c-2 0-3.2 1-4 2M12 21s7-4.6 9.5-8.5"
  };
  const FILLED = { play: 1, pause: 1, prev: 1, next: 1, like: 1, spark: 1, bolt: 1, bookmark: 1, bullet: 1 };
  const MAP = { "🔊": "sndOn", "🔇": "sndOff", "⏸": "pause", "▶": "play", "⏮": "prev", "⏭": "next", "✦": "spark", "⚡": "bolt", "🍾": "bottle", "🍪": "cookie", "🐍": "snake", "🔖": "bookmark", "❖": "groups", "☺": "friends", "▣": "photos", "♪": "note", "⚙": "gear", "✉": "mail", "☰": "menu", "⬆": "upload", "🎲": "dice", "♥": "like", "♡": "like", "✔": "check", "✖": "cross", "🤝": "hand", "💋": "kiss", "🤗": "hug", "💌": "letter", "✨": "spark", "🪶": "whisk", "🎤": "mic", "💃": "dance", "🖐": "hand", "📸": "camera", "🤫": "shush", "🍀": "clover", "🎭": "masks", "🏷": "tag", "🥄": "whisk", "✋": "hand", "😋": "eat", "❤": "like", "◆": "groups", "◉": "home", "≡": "menu", "❔": "help", "✧": "spark", "⠿": "menu", "✎": "edit", "☀": "spark", "🔗": "bullet", "●": "bullet", "○": "bullet", "▸": "bullet", "⚑": "bookmark", "☾": "note" };
  const KEEP = { "❤️": 1, "✨": 0, "😂": 1, "👋": 1, "🤖": 1 };
  delete MAP["✨"];
  const NS = "http://www.w3.org/2000/svg";
  function el(name, cls) {
    const d = S[name] || S.bullet;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "ico" + (cls ? " " + cls : ""));
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    if (FILLED[name]) { p.setAttribute("fill", "currentColor"); p.setAttribute("stroke", "none"); }
    else { p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", "2"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); }
    svg.appendChild(p);
    return svg;
  }
  function set(node, name) {
    if (!node) return;
    node.innerHTML = "";
    node.appendChild(el(name));
  }
  const EMO = /^\p{Extended_Pictographic}\uFE0F?/u;
  const SEL = "button,.snd,.nav .ic,.gm-tab .em,.pl-btn,.mu-play,.bt-act .ic,.mu-grip,.bt-btn,.ck-btn,.sl-btn,.mg-btn";
  function sweep(root) {
    const scope = root || document;
    let nodes;
    try { nodes = scope.querySelectorAll(SEL); } catch (e) { return; }
    for (const node of nodes) {
      const fc = node.firstChild;
      if (!fc || fc.nodeType !== 3) continue;
      const txt = fc.nodeValue || "";
      const m = txt.match(EMO);
      if (!m) continue;
      const em = m[0];
      if (KEEP[em]) continue;
      const rest = txt.slice(em.length);
      node.insertBefore(el(MAP[em] || "bullet"), fc);
      fc.nodeValue = rest;
    }
  }
  let timer = null;
  function start() {
    sweep();
    clearInterval(timer);
    timer = setInterval(() => sweep(), 700);
  }
  return { el, set, sweep, start, MAP };
})();
