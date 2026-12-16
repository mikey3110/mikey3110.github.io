/* nature.js: a swaying blossom tree and falling petals and leaves, with wind and cursor gusts.
   Everything is procedural, drawn on two canvases, and paused when hidden, off-screen or toggled off. */
(() => {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const treeCanvas = document.getElementById("tree");
  const fx = document.getElementById("petals");
  const toggle = document.getElementById("motion-toggle");
  const hero = document.querySelector(".hero");
  if (!treeCanvas || !fx) return;
  const tctx = treeCanvas.getContext("2d");
  const fctx = fx.getContext("2d");
  const DPR = Math.min(window.devicePixelRatio || 1, 2);

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const R = Math.random;

  /* ---------------- wind: slow base drift + gusts + the cursor ---------------- */
  const wind = { x: 0.35, gust: 0, t: 0, kick: 0 };
  function updateWind(dt) {
    wind.t += dt;
    wind.kick *= Math.exp(-dt * 1.4);                 // a click or a fast pass of the cursor, settling back
    // layered sines read as irregular gusts without looking periodic
    const g = Math.sin(wind.t * 0.31) * 0.6 + Math.sin(wind.t * 0.77 + 1.3) * 0.3 + Math.sin(wind.t * 1.9 + 4.1) * 0.12;
    wind.gust = Math.max(0, g) ** 2 + wind.kick;
    wind.x = 0.25 + wind.gust * 1.4;
  }
  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, last: 0 };
  window.addEventListener("pointermove", (e) => {
    const now = performance.now(), dt = Math.max(16, now - pointer.last);
    pointer.vx = ((e.clientX - pointer.x) / dt) * 16;
    pointer.vy = ((e.clientY - pointer.y) / dt) * 16;
    if (Math.abs(pointer.vx) > 200) pointer.vx = 0;   // first event jump
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.last = now;
    // brushing past the tree stirs its branches
    const r = treeCanvas.getBoundingClientRect();
    if (e.clientX > r.left + r.width * 0.25 && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) {
      wind.kick = Math.min(1.4, wind.kick + Math.hypot(pointer.vx, pointer.vy) * 0.01);
    }
  }, { passive: true });

  /* ---------------- sprites: drawn once, reused for every particle ---------------- */
  function sprite(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR);
    const x = c.getContext("2d");
    x.scale(DPR, DPR);
    draw(x, w, h);
    return c;
  }
  function petalSprite(c1, c2) {
    return sprite(26, 24, (x, w, h) => {
      // a cherry petal: rounded with a small notch at the tip
      const g = x.createLinearGradient(0, h, w, 0);
      g.addColorStop(0, c2); g.addColorStop(1, c1);
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(w * 0.5, h * 0.96);
      x.bezierCurveTo(w * 0.02, h * 0.72, w * 0.04, h * 0.12, w * 0.36, h * 0.06);
      x.quadraticCurveTo(w * 0.47, h * 0.14, w * 0.5, h * 0.2);
      x.quadraticCurveTo(w * 0.53, h * 0.14, w * 0.64, h * 0.06);
      x.bezierCurveTo(w * 0.96, h * 0.12, w * 0.98, h * 0.72, w * 0.5, h * 0.96);
      x.fill();
      x.strokeStyle = "rgba(214, 110, 140, 0.25)"; x.lineWidth = 0.8;
      x.beginPath(); x.moveTo(w * 0.5, h * 0.9); x.quadraticCurveTo(w * 0.47, h * 0.55, w * 0.5, h * 0.3); x.stroke();
    });
  }
  function leafSprite(c1, c2) {
    return sprite(30, 16, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(1, h / 2);
      x.bezierCurveTo(w * 0.3, -h * 0.15, w * 0.75, h * 0.02, w - 1, h / 2);
      x.bezierCurveTo(w * 0.75, h * 0.98, w * 0.3, h * 1.15, 1, h / 2);
      x.fill();
      x.strokeStyle = "rgba(255,255,255,0.35)"; x.lineWidth = 0.7;
      x.beginPath(); x.moveTo(2, h / 2); x.quadraticCurveTo(w * 0.5, h * 0.44, w - 3, h / 2); x.stroke();
    });
  }
  const PETALS = [
    petalSprite("#ffe3ea", "#f6a9bd"), petalSprite("#ffd5df", "#ee8fab"),
    petalSprite("#fff1f4", "#f8c1cf"), petalSprite("#fbd0dc", "#e87e9e"),
  ];
  const LEAVES = [
    leafSprite("#a8c97f", "#5e8b4a"), leafSprite("#c9d98b", "#7fa25a"),
    leafSprite("#e6c27a", "#c08a3e"), leafSprite("#8fb98a", "#3f6f4f"),
  ];

  /* ---------------- the blossom tree ---------------- */
  let branches = [], tips = [], clusters = [], TW = 0, TH = 0;

  function blossomSprite(r, seed) {
    const rand = rng(seed);
    const size = r * 2.6;
    return sprite(size, size, (x, w) => {
      const c = w / 2;
      const cols = ["#f7b8c8", "#fbd3dd", "#f29bb3", "#fde6ec", "#ec8aa6"];
      for (let i = 0; i < 46; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
        const rr = 2 + rand() * 4.2;
        x.globalAlpha = 0.55 + rand() * 0.45;
        x.fillStyle = cols[Math.floor(rand() * cols.length)];
        x.beginPath(); x.arc(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.82, rr, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
    });
  }

  function growTree() {
    const rect = treeCanvas.getBoundingClientRect();
    TW = rect.width; TH = rect.height;
    treeCanvas.width = Math.round(TW * DPR); treeCanvas.height = Math.round(TH * DPR);
    tctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const rand = rng(2027);
    branches = []; tips = []; clusters = [];
    const unit = Math.min(TW * 0.9, TH) / 560;
    (function grow(x, y, ang, len, width, depth, parent) {
      const b = { ang, len, width, depth, parent, phase: rand() * 6.28, kids: [] };
      branches.push(b);
      if (parent) parent.kids.push(b);
      if (depth >= 6 || len < 12 * unit) { tips.push(b); return; }
      const n = depth < 1 ? 2 : rand() < 0.35 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const spread = (0.28 + rand() * 0.34) * (i % 2 ? 1 : -1) + (rand() - 0.5) * 0.16;
        let a = ang + spread;
        a += (-Math.PI / 2 - 0.35 - a) * 0.28;          // branches reach for the light, leaning gently left
        grow(0, 0, a, len * (0.68 + rand() * 0.12), width * 0.64, depth + 1, b);
      }
    })(0, 0, -Math.PI / 2 - 0.12, 128 * unit, 20 * unit, 0, null);
    // inner branches carry smaller, scattered blooms so the crown has depth
    branches.filter((b) => b.depth >= 4 && !tips.includes(b)).forEach((b, i) => {
      if (rand() < 0.75) clusters.push({ tip: b, img: blossomSprite(16 * unit + rand() * 12 * unit, 900 + i), off: [(rand() - 0.5) * 14, (rand() - 0.5) * 14] });
    });
    tips.forEach((t, i) => clusters.push({ tip: t, img: blossomSprite(26 * unit + rand() * 18 * unit, 50 + i), off: [(rand() - 0.5) * 10, (rand() - 0.5) * 10] }));
    tree.base = { x: TW * 0.74, y: TH + 4 };
  }
  const tree = { base: { x: 0, y: 0 }, time: 0 };

  function drawTree(time) {
    tctx.clearRect(0, 0, TW, TH);
    const sway = (b) => {
      // deeper, thinner branches bend more; the wind gust leans the whole canopy
      const flex = b.depth / 7;
      return Math.sin(time * 1.1 + b.phase) * 0.018 * flex + Math.sin(time * 0.43 + b.depth) * 0.01 * flex + wind.gust * 0.05 * flex * flex;
    };
    tctx.lineCap = "round";
    tctx.strokeStyle = "#4a3935";
    const pos = new Map();
    for (const b of branches) {
      const start = b.parent ? pos.get(b.parent).end : tree.base;
      const ang = (b.parent ? pos.get(b.parent).ang : 0) + (b.parent ? b.ang - b.parent.ang : b.ang) + sway(b);
      const end = { x: start.x + Math.cos(ang) * b.len, y: start.y + Math.sin(ang) * b.len };
      pos.set(b, { end, ang });
      tctx.lineWidth = Math.max(1, b.width);
      tctx.beginPath(); tctx.moveTo(start.x, start.y);
      // a slight bend keeps branches from looking like straight sticks
      const mx = (start.x + end.x) / 2 + Math.sin(b.phase) * b.len * 0.08, my = (start.y + end.y) / 2;
      tctx.quadraticCurveTo(mx, my, end.x, end.y);
      tctx.stroke();
    }
    for (const c of clusters) {
      const p = pos.get(c.tip).end;
      const s = c.img.width / DPR;
      tctx.drawImage(c.img, p.x - s / 2 + c.off[0], p.y - s / 2 + c.off[1], s, s);
      c.world = p;
    }
  }

  /* ---------------- falling petals and leaves ---------------- */
  let W = 0, H = 0, parts = [];
  function resizeFx() {
    W = window.innerWidth; H = window.innerHeight;
    fx.width = Math.round(W * DPR); fx.height = Math.round(H * DPR);
    fctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function spawn(fromTree) {
    const leaf = R() < 0.28;
    const z = 0.45 + R() * 1.0;                       // depth: near pieces are bigger, faster, sharper
    const p = {
      img: leaf ? LEAVES[(R() * LEAVES.length) | 0] : PETALS[(R() * PETALS.length) | 0],
      leaf, z,
      x: R() * W * 1.1 - W * 0.05, y: -30 - R() * H * 0.3,
      vx: 0, vy: 0,
      size: (leaf ? 22 : 18) * z,
      rot: R() * 6.28, vr: (R() - 0.5) * 0.05,
      flip: R() * 6.28, vflip: 0.03 + R() * 0.05,
      swayP: R() * 6.28, swayF: 0.6 + R() * 0.9,
      fall: (leaf ? 0.75 : 0.5) + R() * 0.35,
      life: 0,
    };
    if (fromTree && clusters.length) {
      const c = clusters[(R() * clusters.length) | 0];
      if (c.world) {
        const r = treeCanvas.getBoundingClientRect();
        p.x = r.left + c.world.x; p.y = r.top + c.world.y;
        p.leaf = false; p.img = PETALS[(R() * PETALS.length) | 0]; p.size = 18 * z;
      }
    }
    return p;
  }

  function count() {
    const heroVisible = hero.getBoundingClientRect().bottom > H * 0.2;
    const base = W < 700 ? 18 : 34;
    return heroVisible ? base : Math.round(base * 0.45);
  }

  function stepFx(dt, time) {
    fctx.clearRect(0, 0, W, H);
    const want = count();
    while (parts.length < want) parts.push(spawn(R() < 0.6));
    const treeRect = treeCanvas.getBoundingClientRect();
    const treeOn = treeRect.bottom > 0 && treeRect.top < H;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      // flutter: a falling petal swings side to side and slows as it presents its face to the air
      const face = Math.abs(Math.cos(p.flip));
      const sway = Math.sin(time * p.swayF + p.swayP) * (p.leaf ? 1.1 : 0.8);
      let ax = (wind.x * 0.9 + sway) * p.z - p.vx * 0.04;
      let ay = (p.fall * (0.55 + 0.45 * (1 - face))) * p.z - p.vy * 0.05;
      // the cursor pushes nearby pieces along with its movement, with a little swirl
      const dx = p.x - pointer.x, dy = p.y - pointer.y, d2 = dx * dx + dy * dy;
      if (d2 < 22000) {
        const f = (1 - d2 / 22000) * 0.5;
        ax += pointer.vx * f * 0.12 + (dx / 40) * f - dy / 220 * f;
        ay += pointer.vy * f * 0.12 + (dy / 40) * f + dx / 220 * f;
        p.vflip += 0.004 * f;
      }
      p.vx += ax * dt * 2.2; p.vy += ay * dt * 2.2;
      p.x += p.vx * dt * 30; p.y += p.vy * dt * 30;
      p.rot += (p.vr + wind.gust * 0.02 * (p.vr > 0 ? 1 : -1)) * dt * 60;
      p.flip += p.vflip * dt * 60;
      p.vflip += (0.045 - p.vflip) * 0.01;

      if (p.y > H + 40 || p.x > W + 60 || p.x < -80 || p.life > 40) {
        parts.splice(i, 1);
        if (parts.length < want) parts.push(spawn(treeOn && R() < 0.7));
        continue;
      }
      const sx = Math.cos(p.flip);                      // 3D tumble squashed onto the screen
      fctx.save();
      fctx.translate(p.x, p.y);
      fctx.rotate(p.rot);
      fctx.scale(1, Math.max(0.08, Math.abs(sx)));
      fctx.globalAlpha = Math.min(1, p.life * 2) * (0.55 + p.z * 0.3) * (sx < 0 ? 0.82 : 1);
      const s = p.size;
      fctx.drawImage(p.img, -s / 2, -s / 2 * (p.img.height / p.img.width), s, s * (p.img.height / p.img.width));
      fctx.restore();
    }
    pointer.vx *= 0.9; pointer.vy *= 0.9;
  }

  /* ---------------- a click releases a swirl of petals and a gust ---------------- */
  function burst(x, y, n) {
    for (let i = 0; i < n; i++) {
      const p = spawn(false), a = R() * Math.PI * 2, s = 1.5 + R() * 4.5;
      p.x = x; p.y = y; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 1.8;
      p.leaf = R() < 0.15; p.img = p.leaf ? LEAVES[(R() * LEAVES.length) | 0] : PETALS[(R() * PETALS.length) | 0];
      p.size = (p.leaf ? 22 : 18) * p.z; p.vflip = 0.12 + R() * 0.1; p.life = 0.5;
      parts.push(p);
    }
    wind.kick = Math.min(1.6, wind.kick + 0.9);
  }
  window.addEventListener("pointerdown", (e) => {
    if (paused || reduce || e.button > 0) return;
    burst(e.clientX, e.clientY, W < 700 ? 10 : 16);
  }, { passive: true });

  /* ---------------- a few birds crossing the morning sky ---------------- */
  const birds = [];
  function resetFlock() {
    birds.length = 0;
    const hy = hero.offsetHeight, y0 = hy * (0.1 + R() * 0.06), n = 3 + ((R() * 3) | 0), dir = 1;
    for (let i = 0; i < n; i++) birds.push({ x: -40 - i * (22 + R() * 18), y: y0 + (R() - 0.5) * 30 + i * 6, s: 0.7 + R() * 0.5, ph: R() * 6.28, sp: 34 + R() * 10, dir });
  }
  function drawBirds(dt, time) {
    if (!birds.length) return;
    const top = hero.getBoundingClientRect().top;
    fctx.strokeStyle = "rgba(38, 52, 48, 0.62)"; fctx.lineCap = "round"; fctx.lineJoin = "round";
    let gone = true;
    for (const b of birds) {
      b.x += b.sp * dt; b.y += Math.sin(time * 0.7 + b.ph) * 4 * dt;
      if (b.x < W + 40) gone = false;
      const flap = Math.sin(time * 7.5 + b.ph), w = 9 * b.s, y = b.y + top;
      fctx.lineWidth = 1.5 * b.s;
      fctx.beginPath();
      fctx.moveTo(b.x - w, y - flap * w * 0.55);
      fctx.quadraticCurveTo(b.x - w * 0.45, y - w * 0.35 - flap * w * 0.25, b.x, y);
      fctx.quadraticCurveTo(b.x + w * 0.45, y - w * 0.35 - flap * w * 0.25, b.x + w, y - flap * w * 0.55);
      fctx.stroke();
    }
    if (gone) { birds.length = 0; setTimeout(resetFlock, 9000 + R() * 12000); }
  }

  /* ---------------- loop, visibility, pause ---------------- */
  let frameNo = 0, running = !reduce, paused = reduce, last = performance.now(), time = 0, heroOn = true;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    updateWind(dt);
    if (heroOn && (frameNo++ & 1) === 0) drawTree(time);
    stepFx(dt, time);
    if (heroOn) drawBirds(dt, time);
    requestAnimationFrame(frame);
  }
  function setRunning() {
    const next = !paused && !document.hidden;
    if (next && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    running = next;
    if (!running && paused) fctx.clearRect(0, 0, W, H);
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => { heroOn = es[0].isIntersecting; }).observe(hero);
  }
  document.addEventListener("visibilitychange", setRunning);
  function syncToggle() {
    toggle.setAttribute("aria-pressed", String(paused));
    toggle.textContent = paused ? "Play motion" : "Pause motion";
  }
  toggle.addEventListener("click", () => { paused = !paused; syncToggle(); setRunning(); if (paused) drawTree(time); });
  syncToggle();

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { resizeFx(); growTree(); drawTree(time); }, 160); });

  const init = () => {
    resizeFx(); growTree(); drawTree(0);
    if (running) {
      // start with the air already full, not an empty sky
      for (let i = 0; i < count(); i++) { const p = spawn(false); p.y = R() * H; p.life = 1; parts.push(p); }
      requestAnimationFrame(frame);
      setTimeout(resetFlock, 1500);
    }
  };
  window.__nature = { count: () => parts.length, paused: () => paused, kick: () => wind.kick };   // for automated checks
  if (document.readyState === "complete") init(); else window.addEventListener("load", init);
})();
