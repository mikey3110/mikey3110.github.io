(() => {
  "use strict";
  const root = document.documentElement;
  root.classList.remove("no-js");
  root.classList.add("js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";

  /* ================= deterministic noise ================= */
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  const smoothstep = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));

  // 1D fractal noise, sampled 0..1 across the width
  function noise1(rand, octaves) {
    const tables = octaves.map(([n]) => Array.from({ length: n + 2 }, rand));
    return (u) => {
      let v = 0, total = 0;
      octaves.forEach(([n, w], i) => {
        const f = u * n, k = Math.floor(f), s = smooth(f - k);
        v += w * (tables[i][k] * (1 - s) + tables[i][k + 1] * s);
        total += w;
      });
      return v / total;
    };
  }

  // 2D value noise for the contour map
  function noise2(seed) {
    const perm = Array.from({ length: 512 }, (_, i) => i & 255);
    const r = rng(seed);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
    const val = (x, y) => perm[(perm[x & 255] + y) & 511] / 255;
    const base = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), sx = smooth(x - xi), sy = smooth(y - yi);
      const a = val(xi, yi), b = val(xi + 1, yi), c = val(xi, yi + 1), d = val(xi + 1, yi + 1);
      return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    };
    return (x, y) => (base(x, y) * 0.6 + base(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + base(x * 4.3 + 11, y * 4.3 + 5) * 0.12);
  }

  /* ================= colour helpers ================= */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const A = hex(a), B = hex(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  };

  /* ================= scenes: a landscape in six lights ================= */
  const SCENES = {
    morning: {
      sky: ["#c4daea", "#e3edf1", "#f6efe2"], sun: "#fffaf0", sunAt: [0.78, 0.2], sunR: 46, haze: "#edf2f2",
      ridges: ["#bccdd8", "#9fb6c4", "#7f9ba8", "#5e8185", "#3f6760", "#284a41"], snow: [0], trees: [4, 5], clouds: 4,
    },
    mist: {
      sky: ["#d3e0df", "#e6edeb", "#f2f3ef"], sun: "#ffffff", sunAt: [0.22, 0.28], sunR: 30, haze: "#eef2ef",
      ridges: ["#c7d4d1", "#abbfba", "#89a59e", "#62857a", "#3f6354"], snow: [], trees: [3, 4], clouds: 2,
    },
    noon: {
      sky: ["#9fcbe6", "#c9e2ef", "#eaf4f4"], sun: "#ffffff", sunAt: [0.7, 0.16], sunR: 26, haze: "#e4eff2",
      ridges: ["#abc7d8", "#82a8bf", "#5f8ca2", "#417174", "#2c5648"], snow: [0], trees: [4], clouds: 3,
    },
    dusk: {
      sky: ["#e9bfb0", "#f3d7c6", "#fbecdd"], sun: "#fff3e2", sunAt: [0.32, 0.5], sunR: 54, haze: "#f6e4d8",
      ridges: ["#d6b8b6", "#b8999f", "#8f7a8b", "#645c72", "#3d3e52"], snow: [], trees: [4], clouds: 1,
    },
    alpine: {
      sky: ["#b5cfe4", "#d8e6ef", "#f1f5f6"], sun: "#ffffff", sunAt: [0.18, 0.22], sunR: 24, haze: "#eaf0f4",
      ridges: ["#d3dfe8", "#a9bdcc", "#7e97a9", "#557080", "#35515b"], snow: [0, 1], trees: [4], clouds: 2,
    },
    golden: {
      sky: ["#e8b893", "#f4d2b2", "#fbe9d8"], sun: "#fff4e3", sunAt: [0.5, 0.62], sunR: 70, haze: "#f8e2cf",
      ridges: ["#dcb6a0", "#bf9482", "#96747a", "#665869", "#3b3b50", "#22263a"], snow: [], trees: [4, 5], clouds: 2,
    },
  };

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function pine(x, y, h, color, g) {
    // a stack of three soft triangles on a short trunk
    const w = h * 0.42;
    let d = `M${x - w * 0.12},${y} L${x + w * 0.12},${y} L${x + w * 0.12},${y - h * 0.16} L${x - w * 0.12},${y - h * 0.16}Z`;
    [[0.16, 1, 0.55], [0.42, 0.78, 0.8], [0.64, 0.56, 1]].forEach(([b, s, top]) => {
      const by = y - h * b, ty = y - h * top, ww = w * s;
      d += ` M${x - ww},${by} Q${x - ww * 0.3},${by - (by - ty) * 0.35} ${x},${ty} Q${x + ww * 0.3},${by - (by - ty) * 0.35} ${x + ww},${by}Z`;
    });
    el("path", { d, fill: color }, g);
  }

  /**
   * Paint a landscape into an <svg>.
   * opts.horizon: 0..1, where the farthest range sits. opts.clearLeft keeps the left side low for text.
   */
  function paint(svg, name, W, H, opts = {}) {
    const S = SCENES[name], seed = opts.seed || 7;
    const rand = rng(seed);
    const id = `${svg.id || name}-${seed}`;
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", opts.fit || "xMidYMax slice");
    const defs = el("defs", {}, svg);

    const sky = el("linearGradient", { id: `${id}-sky`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    S.sky.forEach((c, i) => el("stop", { offset: i / (S.sky.length - 1), "stop-color": c }, sky));
    const glow = el("radialGradient", { id: `${id}-glow` }, defs);
    el("stop", { offset: 0, "stop-color": S.sun, "stop-opacity": 0.85 }, glow);
    el("stop", { offset: 0.35, "stop-color": S.sun, "stop-opacity": 0.25 }, glow);
    el("stop", { offset: 1, "stop-color": S.sun, "stop-opacity": 0 }, glow);
    const blur = el("filter", { id: `${id}-blur`, x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: Math.max(6, W / 120) }, blur);

    el("rect", { width: W, height: H, fill: `url(#${id}-sky)` }, svg);

    const scale = Math.min(W, H * 1.6) / 1600;          // keeps features in proportion on any canvas
    const sunG = el("g", { class: "layer", "data-depth": "sun" }, svg);
    const sx = W * S.sunAt[0], sy = H * S.sunAt[1] * (opts.sunLift || 1), sr = S.sunR * Math.max(0.6, scale * 1.4);
    el("circle", { cx: sx, cy: sy, r: sr * 5, fill: `url(#${id}-glow)` }, sunG);
    el("circle", { cx: sx, cy: sy, r: sr, fill: S.sun }, sunG);

    const cloudG = el("g", { class: "layer", "data-depth": "clouds", filter: `url(#${id}-blur)`, opacity: 0.7 }, svg);
    for (let i = 0; i < S.clouds; i++) {
      const cx = W * (0.1 + rand() * 0.8), cy = H * (0.1 + rand() * 0.25), cw = (180 + rand() * 260) * Math.max(0.5, scale * 1.3);
      for (let k = 0; k < 4; k++) {
        el("ellipse", { cx: cx + (k - 1.5) * cw * 0.28, cy: cy + (k % 2) * cw * 0.03, rx: cw * (0.22 + rand() * 0.1), ry: cw * 0.07, fill: "#ffffff" }, cloudG);
      }
    }

    const n = S.ridges.length;
    const horizon = opts.horizon != null ? opts.horizon : 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const base = H * (horizon + (1 - horizon) * (0.32 + t * 0.62));
      const amp = H * (1 - horizon) * (0.95 - t * 0.62) * (opts.ampScale || 1);
      const far = i < 2;
      const f = noise1(rand, far ? [[3, 1], [7, 0.55], [17, 0.24], [41, 0.1]] : [[2, 1], [5, 0.5], [13, 0.2], [31, 0.07]]);
      const step = Math.max(4, W / 320);
      const ys = [];
      for (let x = 0; x <= W + step; x += step) {
        let v = f(x / W);
        if (far) v = 1 - Math.abs(v * 2 - 1);                // ridged: sharper peaks far away
        const env = opts.clearLeft ? 0.38 + 0.62 * smoothstep(0.18, 0.78, x / W) : 1;
        ys.push([x, base - v * amp * env]);
      }
      const d = `M0,${H} L` + ys.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L") + ` L${W},${H} Z`;

      const grad = el("linearGradient", { id: `${id}-r${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el("stop", { offset: 0, "stop-color": S.ridges[i] }, grad);
      el("stop", { offset: 1, "stop-color": mix(S.ridges[i], S.haze, 0.42 - t * 0.3) }, grad);

      const g = el("g", { class: "layer", "data-depth": String(i) }, svg);
      el("path", { d, fill: `url(#${id}-r${i})` }, g);

      if (S.snow.includes(i)) {
        // snow hugs the terrain: thickest on the highest peaks, thinning to nothing at the snow line
        const top = Math.min(...ys.map((p) => p[1]));
        const line = top + amp * 0.32;
        const depth = (y) => Math.max(0, (line - y) / (line - top)) ** 1.4 * amp * 0.16;
        const upper = ys.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
        const lower = ys.slice().reverse().map(([x, y]) => `${x.toFixed(1)},${(y + depth(y)).toFixed(1)}`);
        el("path", { d: `M${upper.join(" L")} L${lower.join(" L")} Z`, fill: "#f7fafc", opacity: 0.92 }, g);
      }
      if (S.trees.includes(i)) {
        const near = i === n - 1;
        const color = mix(S.ridges[i], "#0c1a16", near ? 0.35 : 0.2);
        const count = Math.round((W / (near ? 26 : 18)) * (opts.treeDensity || 1));
        for (let k = 0; k < count; k++) {
          if (rand() < 0.35) continue;
          const x = rand() * W, idx = Math.min(ys.length - 1, Math.round(x / step));
          const h = (near ? 34 + rand() * 46 : 16 + rand() * 22) * Math.max(0.55, scale * 1.15);
          pine(x, ys[idx][1] + h * 0.18, h, color, g);
        }
      }
      // a band of mist settles in front of each far range
      if (i < n - 1) {
        const mg = el("linearGradient", { id: `${id}-m${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        el("stop", { offset: 0, "stop-color": S.haze, "stop-opacity": 0 }, mg);
        el("stop", { offset: 1, "stop-color": S.haze, "stop-opacity": 0.55 - t * 0.35 }, mg);
        el("rect", { x: 0, y: base - amp * 0.35, width: W, height: amp * 0.5 + H * 0.06, fill: `url(#${id}-m${i})` }, g);
      }
    }
    if (opts.ground) {
      // solid ground under the nearest trees, so text placed there stays readable
      const c = mix(S.ridges[n - 1], "#0c1a16", 0.3);
      const gg = el("g", { class: "layer", "data-depth": String(n - 1) }, svg);
      el("rect", { x: 0, y: H - opts.ground, width: W, height: opts.ground + 200, fill: c }, gg);
    }
    return [...svg.querySelectorAll(".layer")];
  }

  /* ================= contour lines (marching squares) ================= */
  function drawTopo() {
    const svg = document.getElementById("topo");
    const W = window.innerWidth, H = window.innerHeight, cell = W < 700 ? 18 : 24;
    const cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1;
    const field = noise2(31);
    const v = [];
    for (let j = 0; j <= rows; j++) { v[j] = []; for (let i = 0; i <= cols; i++) v[j][i] = field(i * 0.075, j * 0.075); }
    const levels = [];
    for (let l = 0.3; l < 0.76; l += 0.032) levels.push(l);
    let html = "";
    levels.forEach((lv, li) => {
      let d = "";
      const lerp = (a, b) => (lv - a) / (b - a);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], e = v[j + 1][i];
        const k = (a > lv) << 3 | (b > lv) << 2 | (c > lv) << 1 | (e > lv);
        if (k === 0 || k === 15) continue;
        const x = i * cell, y = j * cell;
        const T = [x + cell * lerp(a, b), y], R = [x + cell, y + cell * lerp(b, c)];
        const B = [x + cell * lerp(e, c), y + cell], L = [x, y + cell * lerp(a, e)];
        const seg = { 1: [L, B], 2: [B, R], 3: [L, R], 4: [T, R], 5: [L, T, B, R], 6: [T, B], 7: [L, T],
          8: [L, T], 9: [T, B], 10: [T, R, L, B], 11: [T, R], 12: [L, R], 13: [B, R], 14: [L, B] }[k];
        for (let s = 0; s < seg.length; s += 2) d += `M${seg[s][0].toFixed(1)},${seg[s][1].toFixed(1)}L${seg[s + 1][0].toFixed(1)},${seg[s + 1][1].toFixed(1)}`;
      }
      if (d) html += `<path class="${li % 5 === 0 ? "major" : ""}" d="${d}"/>`;
    });
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    svg.innerHTML = html;
  }

  /* ================= build ================= */
  const hero = document.querySelector(".hero");
  const heroSvg = document.getElementById("hero-scene");
  const contact = document.querySelector(".contact");
  const contactSvg = document.getElementById("contact-scene");
  let heroLayers = [], contactLayers = [];

  function build() {
    const hw = hero.clientWidth, hh = hero.clientHeight;
    const inner = hero.querySelector(".hero-inner");
    const textBottom = (inner.offsetTop + inner.offsetHeight) / hh;
    const portrait = hw < 760;
    heroLayers = paint(heroSvg, "morning", hw, hh, {
      seed: 11, horizon: Math.min(0.72, Math.max(0.46, textBottom - (portrait ? 0.02 : 0.2))),
      clearLeft: !portrait, fit: "none", ampScale: portrait ? 0.7 : 1,
    });
    const cw = contact.clientWidth, ch = contact.clientHeight;
    const cin = contact.querySelector(".contact-inner");
    const cBottom = (cin.offsetTop + cin.offsetHeight) / ch;
    contactLayers = paint(contactSvg, "golden", cw, ch, { seed: 5, horizon: Math.min(0.8, cBottom + 0.02), fit: "none", ampScale: 0.75, sunLift: 1.05, ground: 58 });
    document.querySelectorAll(".card-art").forEach((svg, i) => paint(svg, svg.dataset.scene, 800, 350, { seed: 101 + i * 17, horizon: 0.3, ampScale: 0.6, treeDensity: 0.8 }));
    drawTopo();
    onScroll();
  }

  /* ================= depth on scroll (transform only) ================= */
  const DEPTH = { sun: 0.45, clouds: 0.38, 0: 0.32, 1: 0.26, 2: 0.2, 3: 0.14, 4: 0.08, 5: 0.03 };
  const bar = document.getElementById("bar");
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = window.scrollY;
    bar.classList.toggle("scrolled", y > 12);
    if (reduce) return;
    if (y < hero.offsetHeight) heroLayers.forEach((g) => g.setAttribute("transform", `translate(0 ${(y * DEPTH[g.dataset.depth]).toFixed(1)})`));
    const r = contact.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) {
      const p = r.top;   // 0 when the section reaches the top of the viewport
      contactLayers.forEach((g) => g.setAttribute("transform", `translate(0 ${(p * DEPTH[g.dataset.depth] * 0.5).toFixed(1)})`));
    }
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  let rt, lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      // mobile browsers fire resize when the toolbar hides; only rebuild on real width changes
      if (Math.abs(window.innerWidth - lastW) > 40 || window.innerWidth > 760) { lastW = window.innerWidth; build(); }
    }, 180);
  });

  const start = () => build();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start();

  /* ================= reveal + current section ================= */
  if ("IntersectionObserver" in window) {
    const items = document.querySelectorAll(".section .title, .section .statement, .about-body, .panel, .card, .timeline, .more");
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    items.forEach((n) => {
      if (n.getBoundingClientRect().top > window.innerHeight) { n.classList.add("rise"); io.observe(n); }
    });

    const links = [...document.querySelectorAll(".bar nav a")];
    const nav = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("href") === `#${e.target.id}`)));
    }), { rootMargin: "-45% 0px -50% 0px" });
    links.forEach((a) => { const s = document.querySelector(a.getAttribute("href")); if (s) nav.observe(s); });
  }

  /* ================= copy email ================= */
  const copy = document.getElementById("copy"), copied = document.getElementById("copied");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.email);
      copied.textContent = "Email copied. Talk soon!";
    } catch {
      copied.textContent = `Couldn’t copy automatically. The address is ${copy.dataset.email}`;
    }
    clearTimeout(copy._t);
    copy._t = setTimeout(() => (copied.textContent = ""), 3200);
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
