(() => {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);

  /* ---------------------------------------------------------------
   * Nav: add a border once the page has scrolled
   * ------------------------------------------------------------- */
  const nav = $('nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------------------------------------------------------------
   * Reveal-on-scroll
   * ------------------------------------------------------------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }
    }, { threshold: 0.12 });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  } else {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  }

  /* ---------------------------------------------------------------
   * Cursor glow on project cards
   * ------------------------------------------------------------- */
  document.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---------------------------------------------------------------
   * Hero: drifting node network that reacts to the cursor
   * ------------------------------------------------------------- */
  (function heroNetwork() {
    const hero = $('top');
    const c = $('bg');
    if (!c || !hero) return;
    const ctx = c.getContext('2d');
    const mouse = { x: -1e4, y: -1e4 };
    let w = 0, h = 0, nodes = [], raf = 0, visible = true;

    function init() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = c.clientWidth; h = c.clientHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(28, Math.min(95, Math.round((w * h) / 15000)));
      nodes = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: 1 + Math.random() * 1.6, violet: Math.random() < 0.25,
      }));
    }

    function draw(advance) {
      ctx.clearRect(0, 0, w, h);
      if (advance) {
        for (const p of nodes) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
        }
      }
      const L = 130, L2 = L * L, M = 190, M2 = M * M;
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
          if (d < L2) {
            ctx.strokeStyle = `rgba(120,200,255,${(1 - d / L2) * 0.3})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        const mx = a.x - mouse.x, my = a.y - mouse.y, md = mx * mx + my * my;
        if (md < M2) {
          ctx.strokeStyle = `rgba(167,139,250,${(1 - md / M2) * 0.6})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
      }
      for (const p of nodes) {
        ctx.fillStyle = p.violet ? 'rgba(167,139,250,.9)' : 'rgba(94,234,212,.85)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    function loop() {
      draw(true);
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    }
    function start() { if (!raf && !reduce) raf = requestAnimationFrame(loop); }

    init(); draw(false);
    if (!reduce) {
      hero.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      });
      hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
      document.addEventListener('visibilitychange', start);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(hero);
      }
      start();
    }
    let t;
    window.addEventListener('resize', () => {
      clearTimeout(t);
      t = setTimeout(() => { init(); draw(false); }, 150);
    });
  })();

  /* ---------------------------------------------------------------
   * Live demo: simulated annealing on Max-Cut
   *
   * Same recipe as qubo-forge / metaheuristics-jvm: single-bit flips,
   * Metropolis acceptance exp(-dE/T), geometric cooling; energy = -cut.
   *
   * Two sizes. Small (14 nodes) can be brute-forced, so the result is
   * checked against the true optimum. Large (48 nodes) cannot (2^47
   * splits), so it is compared with plain greedy descent from the same
   * random start -- which gets stuck, while annealing escapes.
   * ------------------------------------------------------------- */
  (function annealDemo() {
    const cv = $('sa'), spark = $('spark');
    if (!cv || !spark) return;
    const ctx = cv.getContext('2d'), sctx = spark.getContext('2d');

    const W = 640, H = 400, SW = 260, SH = 70;
    const CYAN = '#5eead4', VIOLET = '#a78bfa';
    const MODES = {
      large: { N: 48, TOTAL: 60000, T0: 2.0, T1: 0.05, R: 8,  minD: 50, extra: 8, verify: false },
      small: { N: 14, TOTAL: 2600,  T0: 2.4, T1: 0.05, R: 13, minD: 92, extra: 6, verify: true  },
    };
    let mode = 'large', M = MODES.large;

    const ui = {
      temp: $('r-temp'), cut: $('r-cut'), best: $('r-best'), ref: $('r-opt'), refLabel: $('l-ref'),
      bar: $('bar'), status: $('status'), run: $('run'), neu: $('new'), speed: $('speed'),
      seg: document.querySelectorAll('.seg button'),
    };

    let g, ref, sides, cut, best, bestSides, step, hist, bestHist, lastFlip;
    let raf = 0, running = false, done = false, autoStarted = false;

    const rand = (a, b) => a + Math.random() * (b - a);
    const temperature = (s) => M.T0 * Math.pow(M.T1 / M.T0, s / M.TOTAL);
    const perFrame = () => Math.max(1, Math.round(+ui.speed.value * M.TOTAL / 5000));

    function makeGraph() {
      const N = M.N, pts = [];
      let tries = 0, minD = M.minD;
      while (pts.length < N) {
        const p = { x: rand(36, W - 36), y: rand(34, H - 46) };
        if (pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > minD)) pts.push(p);
        if (++tries > 4000) { tries = 0; minD *= 0.92; }
      }
      const seen = new Set(), edges = [];
      const add = (a, b) => {
        if (a === b) return;
        const lo = Math.min(a, b), hi = Math.max(a, b), k = lo + '-' + hi;
        if (seen.has(k)) return;
        seen.add(k); edges.push([lo, hi]);
      };
      // each node to its two nearest neighbours (creates odd cycles -> a non-trivial cut)
      pts.forEach((p, i) => {
        const order = pts
          .map((q, j) => [Math.hypot(p.x - q.x, p.y - q.y), j])
          .filter((x) => x[1] !== i)
          .sort((u, v) => u[0] - v[0]);
        add(i, order[0][1]); add(i, order[1][1]);
      });
      for (let k = 0; k < M.extra; k++) add((Math.random() * N) | 0, (Math.random() * N) | 0);
      const adj = Array.from({ length: N }, () => []);
      edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
      return { pts, edges, adj };
    }

    function cutOf(s) {
      let c = 0;
      for (const [a, b] of g.edges) if (s[a] !== s[b]) c++;
      return c;
    }

    // exhaustive check, small graph only: 2^(N-1) distinct partitions
    function bruteForce() {
      const E = g.edges, m = E.length, N = M.N;
      let top = 0;
      for (let mask = 0; mask < (1 << (N - 1)); mask++) {
        let c = 0;
        for (let k = 0; k < m; k++) {
          if (((mask >> E[k][0]) & 1) !== ((mask >> E[k][1]) & 1)) c++;
        }
        if (c > top) top = c;
      }
      return top;
    }

    // plain hill climbing from `start`: flip any node that improves the cut, until none does
    function greedy(start) {
      const s = start.slice();
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < M.N; i++) {
          let same = 0, other = 0;
          for (const j of g.adj[i]) (s[j] === s[i] ? same++ : other++);
          if (same > other) { s[i] ^= 1; improved = true; }
        }
      }
      return cutOf(s);
    }

    function propose() {
      const i = (Math.random() * M.N) | 0;
      let same = 0, other = 0;
      for (const j of g.adj[i]) (sides[j] === sides[i] ? same++ : other++);
      const gain = same - other;              // change in cut size if node i flips
      const dE = -gain;                       // energy = -cut
      const T = temperature(step);
      if (dE <= 0 || Math.random() < Math.exp(-dE / T)) {
        sides[i] ^= 1; cut += gain; lastFlip = i;
        if (cut > best) { best = cut; bestSides = sides.slice(); }
      }
      step++;
      hist.push(cut); bestHist.push(best);
    }

    function setStatus(text, ok) {
      ui.status.innerHTML = text;
      ui.status.classList.toggle('ok', !!ok);
    }

    function reset(newGraph) {
      cancelAnimationFrame(raf); raf = 0; running = false; done = false;
      if (newGraph || !g) g = makeGraph();
      sides = Array.from({ length: M.N }, () => (Math.random() < 0.5 ? 0 : 1));
      ref = M.verify ? bruteForce() : greedy(sides);
      cut = cutOf(sides); best = cut; bestSides = sides.slice();
      step = 0; hist = [cut]; bestHist = [cut]; lastFlip = -1;
      ui.refLabel.textContent = M.verify ? 'True optimum' : 'Greedy only';
      ui.run.textContent = 'Anneal';
      setStatus(M.verify
        ? 'Press <b>Anneal</b>. At the end the result is checked against all ' + (1 << (M.N - 1)).toLocaleString('en') + ' distinct partitions.'
        : 'Press <b>Anneal</b>. It starts hot and cools slowly. <b>Greedy only</b> is what you get by never accepting a worse move.');
      render();
    }

    function finish() {
      sides = bestSides.slice(); cut = best; running = false; done = true; lastFlip = -1;
      ui.run.textContent = 'Run again';
      render();
      const E = g.edges.length;
      if (M.verify) {
        if (best === ref) {
          setStatus('✓ Reached the optimum cut of <b>' + ref + '</b> — confirmed by checking all ' + (1 << (M.N - 1)).toLocaleString('en') + ' distinct partitions.', true);
        } else {
          setStatus('Found <b>' + best + '</b>; brute force says the optimum is <b>' + ref + '</b>. Heuristics don\'t guarantee the optimum — run it again.');
        }
      } else if (best > ref) {
        setStatus('Annealing cut <b>' + best + '</b> of ' + E + ' edges. Greedy descent from the same start got stuck at <b>' + ref + '</b>: accepting worse moves early on is what lets annealing escape dead ends.', true);
      } else if (best === ref) {
        setStatus('Annealing tied greedy at <b>' + best + '</b> of ' + E + ' edges on this graph. Try <b>New graph</b>.');
      } else {
        setStatus('This run fell short of greedy (<b>' + best + '</b> vs <b>' + ref + '</b>). Annealing is stochastic — run it again.');
      }
    }

    function tick() {
      const n = perFrame();
      for (let k = 0; k < n && step < M.TOTAL; k++) propose();
      render();
      if (step >= M.TOTAL) { finish(); return; }
      raf = requestAnimationFrame(tick);
    }

    function start() {
      if (done) reset(false);
      if (reduce) {
        while (step < M.TOTAL) propose();
        finish();
        return;
      }
      running = true;
      ui.run.textContent = 'Pause';
      setStatus('Annealing… the temperature falls from ' + M.T0.toFixed(2) + ' to ' + M.T1.toFixed(2) + '.');
      raf = requestAnimationFrame(tick);
    }

    function pause() {
      running = false; cancelAnimationFrame(raf); raf = 0;
      ui.run.textContent = 'Resume';
      setStatus('Paused.');
    }

    /* ---------- drawing ---------- */
    function fit(canvas, lw, lh) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || lw;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round((cw * lh / lw) * dpr);
    }

    function render() {
      const s = cv.width / W;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';

      // edges, batched into two paths (one glow pass instead of one per edge)
      const big = M.N > 20;
      ctx.beginPath();
      for (const [a, b] of g.edges) {
        if (sides[a] === sides[b]) { ctx.moveTo(g.pts[a].x, g.pts[a].y); ctx.lineTo(g.pts[b].x, g.pts[b].y); }
      }
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1.1; ctx.shadowBlur = 0; ctx.stroke();
      ctx.beginPath();
      for (const [a, b] of g.edges) {
        if (sides[a] !== sides[b]) { ctx.moveTo(g.pts[a].x, g.pts[a].y); ctx.lineTo(g.pts[b].x, g.pts[b].y); }
      }
      ctx.strokeStyle = 'rgba(94,234,212,.9)'; ctx.lineWidth = big ? 1.9 : 2.6;
      ctx.shadowColor = CYAN; ctx.shadowBlur = big ? 6 : 10; ctx.stroke();
      ctx.shadowBlur = 0;

      const R = M.R;
      g.pts.forEach((p, i) => {
        const col = sides[i] === 0 ? CYAN : VIOLET;
        if (!big && i === lastFlip && running) {
          ctx.beginPath(); ctx.arc(p.x, p.y, R + 8, 0, Math.PI * 2);
          ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
        ctx.fillStyle = '#080c14'; ctx.fill();
        ctx.lineWidth = big ? 2 : 2.4; ctx.strokeStyle = col; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
      });

      // readouts
      ui.temp.textContent = temperature(Math.min(step, M.TOTAL)).toFixed(2);
      ui.cut.textContent = cut + ' / ' + g.edges.length;
      ui.best.textContent = String(best);
      ui.ref.textContent = String(ref);
      ui.bar.style.width = (100 * step / M.TOTAL) + '%';
      renderSpark();
    }

    function renderSpark() {
      const s = spark.width / SW;
      sctx.setTransform(s, 0, 0, s, 0, 0);
      sctx.clearRect(0, 0, SW, SH);
      const pad = 6, hi = g.edges.length, lo = Math.floor(hi * 0.4);
      const X = (i) => pad + (i / M.TOTAL) * (SW - 2 * pad);
      const Y = (v) => SH - pad - (Math.max(lo, v) - lo) / (hi - lo) * (SH - 2 * pad);

      // reference level (true optimum, or what greedy reached)
      sctx.setLineDash([3, 4]); sctx.strokeStyle = 'rgba(255,255,255,.3)'; sctx.lineWidth = 1;
      sctx.beginPath(); sctx.moveTo(pad, Y(ref)); sctx.lineTo(SW - pad, Y(ref)); sctx.stroke();
      sctx.setLineDash([]);

      const stride = Math.max(1, Math.floor(hist.length / 260));
      const trace = (arr, color, width) => {
        sctx.strokeStyle = color; sctx.lineWidth = width;
        sctx.beginPath();
        let i = 0;
        for (; i < arr.length; i += stride) { i === 0 ? sctx.moveTo(X(i), Y(arr[i])) : sctx.lineTo(X(i), Y(arr[i])); }
        sctx.lineTo(X(arr.length - 1), Y(arr[arr.length - 1]));
        sctx.stroke();
      };
      trace(hist, 'rgba(167,139,250,.6)', 1);
      trace(bestHist, CYAN, 1.8);
    }

    /* ---------- wiring ---------- */
    ui.run.addEventListener('click', () => { if (running) pause(); else start(); });
    ui.neu.addEventListener('click', () => reset(true));
    ui.seg.forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.mode === mode) return;
      mode = b.dataset.mode; M = MODES[mode];
      ui.seg.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      reset(true);
    }));

    function resize() { fit(cv, W, H); fit(spark, SW, SH); if (g) render(); }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(cv); else window.addEventListener('resize', resize);

    fit(cv, W, H); fit(spark, SW, SH);
    reset(true);

    // run once automatically the first time the demo scrolls into view
    if (!reduce && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !autoStarted) {
          autoStarted = true; io.disconnect();
          setTimeout(() => { if (!running && !done) start(); }, 500);
        }
      }, { threshold: 0.55 });
      io.observe(cv);
    }
  })();
})();
