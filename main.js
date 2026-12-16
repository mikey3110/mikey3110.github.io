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
      u = Math.min(1, Math.max(0, u));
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
    const PAD = opts.pad || 0;                            // extra terrain past the edges, for sideways parallax
    const sunG = el("g", { class: "layer", "data-depth": "sun" }, svg);
    const sx = W * S.sunAt[0], sy = H * S.sunAt[1] * (opts.sunLift || 1), sr = S.sunR * Math.max(0.6, scale * 1.4);
    if (opts.rays !== false) {
      // faint shafts of light fanning down from the sun
      const ray = el("radialGradient", { id: `${id}-ray`, gradientUnits: "userSpaceOnUse", cx: sx, cy: sy, r: Math.max(W, H) * 0.85 }, defs);
      el("stop", { offset: 0, "stop-color": S.sun, "stop-opacity": 0.42 }, ray);
      el("stop", { offset: 1, "stop-color": S.sun, "stop-opacity": 0 }, ray);
      const R = Math.max(W, H) * 1.2, toLeft = sx > W / 2;
      let rd = "";
      for (let k = 0; k < 7; k++) {
        const a = (toLeft ? Math.PI * 0.56 : Math.PI * 0.12) + k * 0.075 + rand() * 0.03, w = 0.008 + rand() * 0.018;
        rd += `M${sx.toFixed(1)},${sy.toFixed(1)}L${(sx + Math.cos(a - w) * R).toFixed(1)},${(sy + Math.sin(a - w) * R).toFixed(1)}L${(sx + Math.cos(a + w) * R).toFixed(1)},${(sy + Math.sin(a + w) * R).toFixed(1)}Z`;
      }
      el("path", { d: rd, fill: `url(#${id}-ray)`, opacity: 0.55 }, sunG);
    }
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
    const fmt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    let nearYs = null, nearStep = 1;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const base = H * (horizon + (1 - horizon) * (0.32 + t * 0.62));
      const amp = H * (1 - horizon) * (0.95 - t * 0.62) * (opts.ampScale || 1);
      const far = i < 2, rocky = i <= n - 3;
      // more octaves on the ranges give broken, rocky silhouettes; the forest hills stay soft
      const f = noise1(rand, far ? [[3, 1], [7, 0.55], [17, 0.27], [41, 0.13], [97, 0.06], [211, 0.025]]
        : rocky ? [[2, 1], [5, 0.52], [13, 0.24], [31, 0.1], [73, 0.045], [160, 0.02]]
        : [[2, 1], [5, 0.5], [13, 0.2], [31, 0.07]]);
      const step = Math.max(3, W / 420);
      const ys = [];
      for (let x = -PAD; x <= W + PAD + step; x += step) {
        let v = f((x + PAD) / (W + 2 * PAD));
        if (far) v = 1 - Math.abs(v * 2 - 1);                // ridged: sharper peaks far away
        const env = opts.clearLeft ? 0.38 + 0.62 * smoothstep(0.18, 0.78, x / W) : 1;
        ys.push([x, base - v * amp * env]);
      }
      const d = `M${-PAD},${H} L` + ys.map(fmt).join(" L") + ` L${W + PAD},${H} Z`;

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
        const lower = ys.slice().reverse().map(([x, y]) => [x, y + depth(y)]);
        el("path", { d: `M${ys.map(fmt).join(" L")} L${lower.map(fmt).join(" L")} Z`, fill: "#f7fafc", opacity: 0.92 }, g);
      }
      if (rocky) {
        // light and shade, face by face: find peaks and valleys on a smoothed profile, then shade each slope
        // from the ridge line down to a sloping spine under its peak, so faces read as planes of rock
        const win = Math.max(2, Math.round(Math.max(W / 70, amp * 0.22) / step));
        const sm = ys.map((_, k) => {
          let a = 0, c = 0;
          for (let q = Math.max(0, k - win); q <= Math.min(ys.length - 1, k + win); q++) { a += ys[q][1]; c++; }
          return a / c;
        });
        const ext = [0];
        let dir = 0;
        for (let k = 1; k < sm.length; k++) {
          const nd = Math.sign(sm[k] - sm[k - 1]);
          if (nd && dir && nd !== dir) {
            const last = ext[ext.length - 1];
            if (Math.abs(sm[k - 1] - sm[last]) > amp * 0.05) ext.push(k - 1);
          }
          if (nd) dir = nd;
        }
        ext.push(ys.length - 1);
        let shade = "", lit = "";
        for (let q = 0; q < ext.length - 1; q++) {
          const a = ext[q], b = ext[q + 1];
          const [pa, pb] = [ys[a], ys[b]];
          const peakFirst = pa[1] < pb[1], peak = peakFirst ? pa : pb, valley = peakFirst ? pb : pa;
          const rise = pb[1] - pa[1];                                  // < 0 means the slope climbs to the right
          const away = rise * (sx > (pa[0] + pb[0]) / 2 ? 1 : -1) < 0;
          const drop = valley[1] - peak[1];
          if (drop < amp * 0.04 || Math.abs(pb[0] - pa[0]) < drop * 0.9) continue;   // skip sliver faces
          // faces run down past the end of the fade, so their lower edges are never visible
          const foot = Math.max(valley[1], base) + amp * 0.12;
          const spine = [peak[0] + (valley[0] - peak[0]) * 0.4, foot];
          const pts = ys.slice(a, b + 1);
          // the face closes along a slanted line from the valley to a point below its peak; neighbouring faces
          // then leave a V-shaped gully between them instead of meeting on a vertical seam
          const poly = `M${pts.map(fmt).join(" L")} L${fmt(spine)}Z`;
          if (away) shade += poly; else lit += poly;
        }
        const dark = mix(S.ridges[i], "#1b2430", 0.5);
        const topY = Math.min(...ys.map((p) => p[1]));
        const fade = (key, color, op) => {
          // strongest at the summits, gone by the foot of the range, so no face ends in a hard edge
          const gr = el("linearGradient", { id: `${id}-${key}${i}`, gradientUnits: "userSpaceOnUse", x1: 0, y1: topY, x2: 0, y2: base + amp * 0.05 }, defs);
          el("stop", { offset: 0, "stop-color": color, "stop-opacity": op }, gr);
          el("stop", { offset: 0.55, "stop-color": color, "stop-opacity": op * 0.6 }, gr);
          el("stop", { offset: 1, "stop-color": color, "stop-opacity": 0 }, gr);
          return `url(#${id}-${key}${i})`;
        };
        if (shade) el("path", { d: shade, fill: fade("sh", dark, i === 0 ? 0.22 : far ? 0.3 : 0.38) }, g);
        if (lit) el("path", { d: lit, fill: fade("lt", S.sun, i === 0 ? 0.16 : far ? 0.24 : 0.18) }, g);
      }
      if (S.trees.includes(i)) {
        const near = i === n - 1;
        const color = mix(S.ridges[i], "#0c1a16", near ? 0.35 : 0.2);
        const count = Math.round(((W + 2 * PAD) / (near ? 26 : 18)) * (opts.treeDensity || 1));
        for (let k = 0; k < count; k++) {
          if (rand() < 0.35) continue;
          const x = rand() * (W + 2 * PAD) - PAD, idx = Math.min(ys.length - 1, Math.round((x + PAD) / step));
          if (opts.motif && near && Math.abs(x - W / 2) < W * 0.3) continue;   // keep the subject clear
          const h = (near ? 34 + rand() * 46 : 16 + rand() * 22) * Math.max(0.55, scale * 1.15);
          pine(x, ys[idx][1] + h * 0.18, h, color, g);
        }
      }
      // a band of mist settles in front of each far range
      if (i < n - 1) {
        const mg = el("linearGradient", { id: `${id}-m${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        el("stop", { offset: 0, "stop-color": S.haze, "stop-opacity": 0 }, mg);
        el("stop", { offset: 1, "stop-color": S.haze, "stop-opacity": 0.55 - t * 0.35 }, mg);
        el("rect", { x: -PAD, y: base - amp * 0.35, width: W + 2 * PAD, height: amp * 0.5 + H * 0.06, fill: `url(#${id}-m${i})` }, g);
      }
      if (i === n - 1) { nearYs = ys; nearStep = step; }
    }
    if (opts.ground) {
      // solid ground under the nearest trees, so text placed there stays readable
      const c = mix(S.ridges[n - 1], "#0c1a16", 0.3);
      const gg = el("g", { class: "layer", "data-depth": String(n - 1) }, svg);
      el("rect", { x: -PAD, y: H - opts.ground, width: W + 2 * PAD, height: opts.ground + 200, fill: c }, gg);
    }
    if (opts.motif && MOTIFS[opts.motif]) {
      const ground = (x) => nearYs[Math.max(0, Math.min(nearYs.length - 1, Math.round((x + PAD) / nearStep)))][1];
      MOTIFS[opts.motif](el("g", { class: "motif" }, svg), W, H, ground, S, defs, id);
    }
    return [...svg.querySelectorAll(".layer")];
  }

  /* ================= a subject for each project, standing in its landscape ================= */
  const P = (g, d, fill, extra = {}) => el("path", Object.assign({ d, fill }, extra), g);
  const MOTIFS = {
    // a floodlit cricket turf in the valley
    turf(g, W, H, ground) {
      const cx = W / 2, top = ground(cx) - 34;
      P(g, `M${cx - 190},${top} L${cx + 190},${top} L${cx + 380},${H + 2} L${cx - 380},${H + 2}Z`, "#4f8a4c");
      for (let k = 0; k < 10; k += 2) {
        const a = -190 + k * 38, b = -190 + (k + 1) * 38, A = -380 + k * 76, B = -380 + (k + 1) * 76;
        P(g, `M${cx + a},${top} L${cx + b},${top} L${cx + B},${H + 2} L${cx + A},${H + 2}Z`, "#5c9a57");
      }
      P(g, `M${cx - 176},${top + 5} L${cx + 176},${top + 5} L${cx + 350},${H - 4} L${cx - 350},${H - 4}Z`, "none", { stroke: "#ffffff", "stroke-opacity": 0.75, "stroke-width": 1.6 });
      P(g, `M${cx - 9},${top + 12} L${cx + 9},${top + 12} L${cx + 22},${H - 10} L${cx - 22},${H - 10}Z`, "#d9c89a");
      P(g, `M${cx - 6},${top + 12} v-7 M${cx},${top + 12} v-7 M${cx + 6},${top + 12} v-7 M${cx - 14},${H - 12} v-12 M${cx},${H - 12} v-12 M${cx + 14},${H - 12} v-12`, "none", { stroke: "#f5f0e2", "stroke-width": 1.6 });
      // perimeter net
      P(g, `M${cx - 192},${top} L${cx + 192},${top}`, "none", { stroke: "#2c3a36", "stroke-width": 2 });
      for (let k = -4; k <= 4; k++) P(g, `M${cx + k * 48},${top} v-14`, "none", { stroke: "#2c3a36", "stroke-width": 1.4 });
      P(g, `M${cx - 192},${top - 14} L${cx + 192},${top - 14}`, "none", { stroke: "#2c3a36", "stroke-width": 0.8, "stroke-opacity": 0.6 });
      [-260, 260].forEach((dx) => {
        const x = cx + dx, base = ground(x) + 10, tp = base - 150;
        P(g, `M${x - 2.5},${base} L${x + 2.5},${base} L${x + 1.5},${tp} L${x - 1.5},${tp}Z`, "#34403e");
        const glow = el("radialGradient", { id: `fl${x}` }, g);
        el("stop", { offset: 0, "stop-color": "#fffbe6", "stop-opacity": 0.9 }, glow);
        el("stop", { offset: 1, "stop-color": "#fffbe6", "stop-opacity": 0 }, glow);
        el("circle", { cx: x, cy: tp - 6, r: 46, fill: `url(#fl${x})` }, g);
        el("rect", { x: x - 16, y: tp - 14, width: 32, height: 14, rx: 2, fill: "#34403e" }, g);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) el("circle", { cx: x - 11 + c * 7.3, cy: tp - 10 + r * 6, r: 2.3, fill: "#fffdf0" }, g);
      });
    },
    // a trail-side task board: three columns, cards moving to done
    tasks(g, W, H, ground) {
      const cx = W / 2, gy = ground(cx) + 4, bw = 270, bh = 128, by = gy - 46 - bh;
      el("ellipse", { cx, cy: gy + 2, rx: 170, ry: 9, fill: "#1f3a33", opacity: 0.25 }, g);
      [-110, 110].forEach((dx) => el("rect", { x: cx + dx - 5, y: by + 20, width: 10, height: gy - by - 18, fill: "#6b4a33" }, g));
      P(g, `M${cx - bw / 2 - 18},${by - 4} L${cx},${by - 40} L${cx + bw / 2 + 18},${by - 4}Z`, "#7a4f34");
      P(g, `M${cx - bw / 2 - 18},${by - 4} L${cx},${by - 40} L${cx + bw / 2 + 18},${by - 4}`, "none", { stroke: "#5a3a26", "stroke-width": 3 });
      el("rect", { x: cx - bw / 2, y: by, width: bw, height: bh, rx: 4, fill: "#8a5d3e" }, g);
      el("rect", { x: cx - bw / 2 + 8, y: by + 8, width: bw - 16, height: bh - 16, rx: 2, fill: "#efe4cc" }, g);
      const colW = (bw - 16) / 3;
      const cols = [["#f4d27a", "#f4d27a", "#f4d27a"], ["#9cc9e8", "#9cc9e8"], ["#a9d6a3", "#a9d6a3", "#a9d6a3"]];
      cols.forEach((cards, c) => {
        const x0 = cx - bw / 2 + 8 + c * colW;
        if (c) el("line", { x1: x0, y1: by + 14, x2: x0, y2: by + bh - 14, stroke: "#c9b996", "stroke-width": 1 }, g);
        el("rect", { x: x0 + 10, y: by + 15, width: colW - 20, height: 5, rx: 2.5, fill: "#8a7a5c" }, g);
        cards.forEach((col, k) => {
          const y = by + 28 + k * 27;
          el("rect", { x: x0 + 9, y, width: colW - 18, height: 21, rx: 3, fill: col, transform: `rotate(${(k % 2 ? 1.5 : -1.2)} ${x0 + colW / 2} ${y + 10})` }, g);
          el("rect", { x: x0 + 15, y: y + 6, width: colW - 44, height: 2.6, rx: 1.3, fill: "#5c5240", opacity: 0.55 }, g);
          el("rect", { x: x0 + 15, y: y + 12, width: colW - 56, height: 2.6, rx: 1.3, fill: "#5c5240", opacity: 0.4 }, g);
          if (c === 2) {
            el("circle", { cx: x0 + colW - 19, cy: y + 10.5, r: 5.2, fill: "#1d6b52" }, g);
            P(g, `M${x0 + colW - 21.6},${y + 10.6} l1.8,1.9 l3.4,-3.6`, "none", { stroke: "#fff", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" });
          }
        });
      });
      el("circle", { cx: cx - bw / 2 + 14, cy: by + 13, r: 2.4, fill: "#c0392b" }, g);
      el("circle", { cx: cx + bw / 2 - 14, cy: by + 13, r: 2.4, fill: "#c0392b" }, g);
    },
    // a small hospital at dusk, windows lit
    hospital(g, W, H, ground, S, defs, id) {
      const cx = W / 2, gy = ground(cx) + 6, w = 290, h = 112, x0 = cx - w / 2, y0 = gy - h;
      el("ellipse", { cx, cy: gy + 3, rx: w * 0.72, ry: 10, fill: "#22223a", opacity: 0.3 }, g);
      el("rect", { x: x0 + w - 30, y: y0 + 34, width: 96, height: h - 34, fill: "#ddd2d0" }, g);
      el("rect", { x: x0 + w - 30, y: y0 + 30, width: 100, height: 6, fill: "#a99aa2" }, g);
      el("rect", { x: x0, y: y0, width: w, height: h, fill: "#f0e7e4" }, g);
      el("rect", { x: x0 + w * 0.72, y: y0, width: w * 0.28, height: h, fill: "#000", opacity: 0.06 }, g);
      el("rect", { x: x0 - 6, y: y0 - 7, width: w + 12, height: 9, fill: "#b2a4ab" }, g);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
        if (r === 2 && (c === 3 || c === 4 || c === 5)) continue;
        const on = (r * 9 + c) % 3 !== 1;
        el("rect", { x: x0 + 14 + c * 30.5, y: y0 + 14 + r * 30, width: 17, height: 19, rx: 1.5, fill: on ? "#ffd27a" : "#7c7286" }, g);
      }
      for (let c = 0; c < 3; c++) el("rect", { x: x0 + w + 2 + c * 22, y: y0 + 48, width: 13, height: 15, rx: 1.5, fill: c === 1 ? "#7c7286" : "#ffd27a" }, g);
      el("rect", { x: cx - 26, y: gy - 34, width: 52, height: 34, fill: "#ffe7b3" }, g);
      el("line", { x1: cx, y1: gy - 34, x2: cx, y2: gy, stroke: "#c9b08a", "stroke-width": 1.4 }, g);
      el("rect", { x: cx - 40, y: gy - 42, width: 80, height: 8, rx: 2, fill: "#8f8196" }, g);
      el("rect", { x: cx - 19, y: y0 - 42, width: 38, height: 34, rx: 6, fill: "#ffffff" }, g);
      el("rect", { x: cx - 4.5, y: y0 - 37, width: 9, height: 24, rx: 1.5, fill: "#d64545" }, g);
      el("rect", { x: cx - 12, y: y0 - 29.5, width: 24, height: 9, rx: 1.5, fill: "#d64545" }, g);
      P(g, `M${cx - 30},${gy} L${cx + 30},${gy} L${cx + 70},${H + 2} L${cx - 70},${H + 2}Z`, "#d8c3b8", { opacity: 0.75 });
      [-120, 120].forEach((dx) => {
        const x = cx + dx;
        el("rect", { x: x - 1.2, y: gy - 38, width: 2.4, height: 40, fill: "#4a4558" }, g);
        el("circle", { cx: x, cy: gy - 40, r: 9, fill: "#ffe2a8", opacity: 0.45 }, g);
        el("circle", { cx: x, cy: gy - 40, r: 3.2, fill: "#fff3d6" }, g);
      });
    },
    // a college building with a clock tower
    campus(g, W, H, ground) {
      const cx = W / 2, gy = ground(cx) + 6, stone = "#ebe5da", shade = "#d3cbbd", roof = "#6f7f8e";
      el("ellipse", { cx, cy: gy + 3, rx: 230, ry: 10, fill: "#22343c", opacity: 0.25 }, g);
      el("rect", { x: cx - 18, y: gy - 170, width: 36, height: 90, fill: stone }, g);
      P(g, `M${cx - 24},${gy - 170} L${cx},${gy - 204} L${cx + 24},${gy - 170}Z`, roof);
      el("circle", { cx, cy: gy - 146, r: 12, fill: "#ffffff", stroke: "#8a8070", "stroke-width": 2 }, g);
      P(g, `M${cx},${gy - 146} v-8 M${cx},${gy - 146} l6,3`, "none", { stroke: "#3a3a3a", "stroke-width": 1.6, "stroke-linecap": "round" });
      el("line", { x1: cx, y1: gy - 204, x2: cx, y2: gy - 222, stroke: "#5b5b5b", "stroke-width": 1.4 }, g);
      P(g, `M${cx},${gy - 222} l14,4 l-14,4Z`, "#1d6b52");
      [-1, 1].forEach((s) => {
        const x = s < 0 ? cx - 200 : cx + 70;
        el("rect", { x, y: gy - 66, width: 130, height: 66, fill: s < 0 ? stone : shade }, g);
        el("rect", { x: x - 4, y: gy - 72, width: 138, height: 7, fill: roof }, g);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) el("rect", { x: x + 12 + c * 23, y: gy - 56 + r * 26, width: 12, height: 17, rx: 6, fill: "#8fa7ba" }, g);
      });
      el("rect", { x: cx - 74, y: gy - 92, width: 148, height: 92, fill: stone }, g);
      P(g, `M${cx - 84},${gy - 92} L${cx},${gy - 128} L${cx + 84},${gy - 92}Z`, stone, { stroke: roof, "stroke-width": 5, "stroke-linejoin": "round" });
      el("circle", { cx, cy: gy - 104, r: 7, fill: "#8fa7ba" }, g);
      for (let k = 0; k < 6; k++) el("rect", { x: cx - 62 + k * 23.5, y: gy - 86, width: 8, height: 72, fill: "#f7f3ea", stroke: "#cfc6b6", "stroke-width": 0.8 }, g);
      el("rect", { x: cx - 13, y: gy - 44, width: 26, height: 30, rx: 13, fill: "#5d6f80" }, g);
      for (let k = 0; k < 3; k++) el("rect", { x: cx - 80 - k * 6, y: gy - 14 + k * 5, width: 160 + k * 12, height: 5, fill: k % 2 ? "#d8d0c2" : "#e4ddd0" }, g);
    },
  };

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
      clearLeft: !portrait, fit: "none", ampScale: portrait ? 0.7 : 1, pad: 80,
    });
    const cw = contact.clientWidth, ch = contact.clientHeight;
    const cin = contact.querySelector(".contact-inner");
    const cBottom = (cin.offsetTop + cin.offsetHeight) / ch;
    contactLayers = paint(contactSvg, "golden", cw, ch, { seed: 5, horizon: Math.min(0.8, cBottom + 0.02), fit: "none", ampScale: 0.75, sunLift: 1.05, ground: 58 });
    document.querySelectorAll(".card-art").forEach((svg, i) => paint(svg, svg.dataset.scene, 800, 350, { seed: 101 + i * 17, horizon: 0.3, ampScale: 0.6, treeDensity: 0.8, motif: svg.dataset.motif }));
    drawTopo();
    onScroll();
  }

  /* ================= depth on scroll and pointer (transform only) ================= */
  const DEPTH = { sun: 0.45, clouds: 0.38, 0: 0.32, 1: 0.26, 2: 0.2, 3: 0.14, 4: 0.08, 5: 0.03 };
  const DX = { sun: 5, clouds: 9, 0: 8, 1: 13, 2: 19, 3: 26, 4: 34, 5: 44 };   // near layers slide further
  const bar = document.getElementById("bar");
  const treeEl = document.getElementById("tree");
  let ticking = false, mx = 0, my = 0, mxT = 0, myT = 0, easing = false;
  function placeHero() {
    const y = window.scrollY;
    if (y >= hero.offsetHeight) return;
    heroLayers.forEach((g) => {
      const k = g.dataset.depth;
      g.setAttribute("transform", `translate(${(-mx * DX[k]).toFixed(2)} ${(y * DEPTH[k] - my * DX[k] * 0.35).toFixed(2)})`);
    });
    if (treeEl) treeEl.style.transform = `translate3d(${(-mx * 52).toFixed(2)}px, ${(-my * 10).toFixed(2)}px, 0)`;
  }
  function ease() {
    mx += (mxT - mx) * 0.07; my += (myT - my) * 0.07;
    placeHero();
    if (Math.abs(mxT - mx) + Math.abs(myT - my) > 0.0008) requestAnimationFrame(ease); else easing = false;
  }
  if (!reduce && window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener("pointermove", (e) => {
      mxT = e.clientX / window.innerWidth - 0.5; myT = e.clientY / window.innerHeight - 0.5;
      if (!easing && window.scrollY < hero.offsetHeight) { easing = true; requestAnimationFrame(ease); }
    }, { passive: true });
  }
  function onScroll() {
    ticking = false;
    const y = window.scrollY;
    bar.classList.toggle("scrolled", y > 12);
    if (reduce) return;
    placeHero();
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

  /* ================= fine film grain over the painted scenes ================= */
  try {
    const gc = document.createElement("canvas"); gc.width = gc.height = 160;
    const gx = gc.getContext("2d"), img = gx.createImageData(160, 160), r = rng(9);
    for (let i = 0; i < img.data.length; i += 4) { const v = r() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 11; }
    gx.putImageData(img, 0, 0);
    root.style.setProperty("--grain", `url(${gc.toDataURL()})`);
  } catch { /* grain is decoration only */ }

  window.__landscape = { paint };   // used by the profile-art renderer
})();
