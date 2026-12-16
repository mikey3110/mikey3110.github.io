(() => {
  "use strict";
  document.documentElement.classList.remove("no-js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- API console ---------------- */
  const RESPONSES = {
    me: {
      status: "200 OK", cls: "ok", ms: 12,
      body: {
        name: "Vijayendra Kumar Dasari",
        role: "Java Full Stack Developer",
        location: "Kadapa, Andhra Pradesh",
        education: "B.Tech CSE, MITS (2023 – 2027)",
        openTo: ["full-stack", "backend", "internship"],
      },
    },
    stack: {
      status: "200 OK", cls: "ok", ms: 9,
      body: {
        backend: ["Java", "Spring Boot", "Spring MVC", "Spring Security", "JWT"],
        data: ["Spring Data JPA", "Hibernate", "MySQL"],
        frontend: ["React", "Tailwind CSS", "JavaScript", "HTML", "CSS"],
        tools: ["Git", "Maven", "Swagger"],
      },
    },
    projects: {
      status: "200 OK", cls: "ok", ms: 17,
      body: {
        name: "Turf Booking Management System",
        endpoints: 41,
        roles: ["CUSTOMER", "TURF_OWNER", "ADMIN"],
        auth: "JWT + Spring Security",
        frontend: "React + Vite + Tailwind",
        repo: "github.com/mikey3110/TurfBookingManagementSystem",
      },
    },
    hire: {
      status: "201 Created", cls: "created", ms: 21,
      body: {
        message: "Great choice. Let's talk!",
        email: "dasarivijayendrakumar@gmail.com",
        availableFrom: 2027,
        next: "scroll to /contact",
      },
    },
  };

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function highlight(json) {
    return esc(json).replace(
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)|([{}\[\],])/g,
      (m, str, colon, bool, num, punct) => {
        if (str) return colon ? `<span class="j-key">${str}</span><span class="j-p">${colon}</span>` : `<span class="j-str">${str}</span>`;
        if (bool) return `<span class="j-bool">${bool}</span>`;
        if (num) return `<span class="j-num">${num}</span>`;
        return `<span class="j-p">${punct}</span>`;
      }
    );
  }

  const out = document.getElementById("response");
  const statusline = document.getElementById("statusline");
  const latency = document.getElementById("latency");
  const tabs = [...document.querySelectorAll(".ep")];
  let token = 0;

  function send(key, animate = true) {
    const r = RESPONSES[key];
    if (!r) return;
    const my = ++token;
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.ep === key)));
    latency.textContent = "sending…";
    statusline.innerHTML = `<span class="muted">waiting for response…</span>`;
    out.innerHTML = "";
    const render = () => {
      if (my !== token) return;
      latency.textContent = `${r.ms} ms`;
      statusline.innerHTML = `<span class="${r.cls}">HTTP/1.1 ${r.status}</span> · application/json`;
      const lines = highlight(JSON.stringify(r.body, null, 2)).split("\n");
      out.innerHTML = lines
        .map((l, i) => `<span class="ln" style="animation-delay:${animate && !reduce ? i * 45 : 0}ms">${l || " "}</span>`)
        .join("");
    };
    animate && !reduce ? setTimeout(render, 260) : render();
  }

  tabs.forEach((t, i) => {
    t.addEventListener("click", () => send(t.dataset.ep));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      n.focus();
      send(n.dataset.ep);
    });
  });
  send("me", false);

  /* ---------------- header + nav state ---------------- */
  const bar = document.querySelector(".bar");
  const onScroll = () => bar.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const navLinks = [...document.querySelectorAll(".bar nav a")];
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const navObs = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${e.target.id}`));
      }),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    sections.forEach((s) => navObs.observe(s));

    /* reveal on scroll */
    const revObs = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); revObs.unobserve(e.target); }
      }),
      { rootMargin: "0px 0px -8% 0px" }
    );
    document.querySelectorAll(".reveal").forEach((el) => revObs.observe(el));

    /* light up the booking trace hop by hop */
    const hops = [...document.querySelectorAll(".trace li")];
    const traceObs = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      traceObs.disconnect();
      hops.forEach((li, i) => setTimeout(() => li.classList.add("lit"), reduce ? 0 : 250 + i * 260));
    }, { threshold: 0.4 });
    const trace = document.querySelector(".trace");
    if (trace) traceObs.observe(trace);
  } else {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));
    document.querySelectorAll(".trace li").forEach((el) => el.classList.add("lit"));
  }

  /* ---------------- copy email ---------------- */
  const copy = document.getElementById("copy");
  const copied = document.getElementById("copied");
  copy?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.email);
      copied.textContent = "✓ copied to clipboard";
    } catch {
      copied.textContent = copy.dataset.email;
    }
    setTimeout(() => (copied.textContent = ""), 2600);
  });

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------------- background: requests flowing on a grid ---------------- */
  const canvas = document.getElementById("flow");
  const ctx = canvas.getContext("2d");
  const GAP = 56;
  const COLORS = ["110,231,160", "110,231,160", "110,231,160", "242,196,109", "140,200,255"];
  let W = 0, H = 0, dpr = 1, cols = 0, rows = 0, packets = [], mouse = { x: -999, y: -999 }, running = true;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(W / GAP) + 1; rows = Math.ceil(H / GAP) + 1;
    const n = Math.round(Math.min(18, Math.max(7, (W * H) / 90000)));
    packets = Array.from({ length: n }, spawn);
    if (reduce) drawStatic();
  }

  function spawn() {
    const c = Math.floor(Math.random() * cols), r = Math.floor(Math.random() * rows);
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const d = dirs[Math.floor(Math.random() * 4)];
    return {
      x: c * GAP, y: r * GAP, dx: d[0], dy: d[1],
      speed: 0.6 + Math.random() * 0.9,
      trail: [], life: 240 + Math.random() * 420,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  }

  function drawGrid() {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = c * GAP, y = r * GAP;
        const d = Math.hypot(x - mouse.x, y - mouse.y);
        const near = Math.max(0, 1 - d / 180);
        ctx.fillStyle = `rgba(141,155,147,${0.13 + near * 0.5})`;
        ctx.fillRect(x - 1, y - 1, 2 + near * 1.5, 2 + near * 1.5);
      }
    }
  }

  function drawStatic() {
    ctx.clearRect(0, 0, W, H);
    drawGrid();
  }

  function step() {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    drawGrid();
    for (let i = 0; i < packets.length; i++) {
      const p = packets[i];
      p.x += p.dx * p.speed; p.y += p.dy * p.speed;
      p.trail.push([p.x, p.y]);
      if (p.trail.length > 46) p.trail.shift();
      // at a grid node: maybe turn (requests take orthogonal hops, like a call graph)
      const onNode = Math.abs(p.x % GAP) < p.speed && Math.abs(p.y % GAP) < p.speed;
      if (onNode && Math.random() < 0.28) {
        p.x = Math.round(p.x / GAP) * GAP; p.y = Math.round(p.y / GAP) * GAP;
        const turn = Math.random() < 0.5 ? 1 : -1;
        [p.dx, p.dy] = [p.dy * turn, -p.dx * turn];
      }
      p.life -= 1;
      if (p.life < 0 || p.x < -GAP || p.y < -GAP || p.x > W + GAP || p.y > H + GAP) { packets[i] = spawn(); continue; }
      const fade = Math.min(1, p.life / 60);
      for (let t = 1; t < p.trail.length; t++) {
        const a = (t / p.trail.length) * 0.5 * fade;
        ctx.strokeStyle = `rgba(${p.color},${a})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.trail[t - 1][0], p.trail[t - 1][1]);
        ctx.lineTo(p.trail[t][0], p.trail[t][1]);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(${p.color},${0.9 * fade})`;
      ctx.shadowColor = `rgba(${p.color},0.9)`;
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    requestAnimationFrame(step);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (reduce) drawStatic();
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    running = !document.hidden && !reduce;
    if (running) requestAnimationFrame(step);
  });
  resize();
  if (!reduce) requestAnimationFrame(step);
})();
