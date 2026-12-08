/* Unified Continuous Diffusion: project page interactions.
   Caption demo, line charts (training dynamics, caption length), radar,
   reveal on scroll, section bar, tabs, zoom, BibTeX copy. No dependencies. */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var SVG_NS = "http://www.w3.org/2000/svg";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canObserve = "IntersectionObserver" in window;
  var animate = canObserve && !reduceMotion;

  // Model styles, as in the paper's plots. Drawing order puts ours on top.
  var STYLE = {
    cd: { name: "Ours", full: "Continuous diffusion (ours)", color: "#197A8A", text: "#136570", width: 2.8, r: 3.8 },
    ar: { name: "AR", full: "Autoregressive", color: "#916159", text: "#865750", width: 2.2, r: 3.2 },
    dd: { name: "DD", full: "Discrete diffusion", color: "#9AA2AD", text: "#636C77", width: 2.2, r: 3.2 }
  };
  var ORDER = ["dd", "ar", "cd"];
  var LIST = ["cd", "ar", "dd"];

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  }

  // Half-up rounding for display (toFixed alone turns 34.05 into "34.0").
  function num(v, d) {
    var f = Math.pow(10, d);
    return (Math.round(v * f + (v >= 0 ? 1e-6 : -1e-6)) / f).toFixed(d);
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function watchWidth(node, fn) {
    var last = node.clientWidth;
    var pending = false;
    function check() {
      pending = false;
      if (node.clientWidth !== last) {
        last = node.clientWidth;
        fn();
      }
    }
    function schedule() {
      if (!pending) {
        pending = true;
        window.requestAnimationFrame(check);
      }
    }
    if ("ResizeObserver" in window) new ResizeObserver(schedule).observe(node);
    else window.addEventListener("resize", schedule);
  }

  // Runs fn once, when `threshold` of node is on screen (or, for a node
  // taller than the screen, when it fills that share of the viewport).
  // The ratio is checked explicitly: engines differ on whether
  // isIntersecting waits for the threshold.
  var REVEAL_STEPS = [];
  for (var rs = 0; rs <= 20; rs++) REVEAL_STEPS.push(rs / 20);

  function onReveal(node, fn, threshold) {
    if (!node) return;
    if (!canObserve) { fn(); return; }
    var t = threshold || 0.3;
    var io = new IntersectionObserver(function (entries) {
      var hit = entries.some(function (e) {
        if (!e.isIntersecting) return false;
        var vh = e.rootBounds ? e.rootBounds.height : window.innerHeight;
        return e.intersectionRatio >= t - 0.001 || e.intersectionRect.height >= vh * t;
      });
      if (hit) {
        io.disconnect();
        fn();
      }
    }, { threshold: REVEAL_STEPS });
    io.observe(node);
  }

  function initReveal() {
    $$("[data-reveal]").forEach(function (node) {
      if (!animate) { node.classList.add("is-in"); return; }
      onReveal(node, function () { node.classList.add("is-in"); });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Section bar: shows once the hero buttons are gone, tracks sections  */
  /* ------------------------------------------------------------------ */
  function initTopbar() {
    var bar = $(".topbar");
    var anchor = $(".hero .links");
    if (!bar || !anchor) return;

    var links = $$(".topbar-links a");
    var list = $(".topbar-links");
    var sections = links
      .map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); })
      .filter(Boolean);
    var current = null;
    var ticking = false;

    function update() {
      ticking = false;
      bar.classList.toggle("is-visible", anchor.getBoundingClientRect().bottom < 0);

      var probe = window.innerHeight * 0.35;
      var id = null;
      sections.forEach(function (s) {
        if (s.getBoundingClientRect().top <= probe) id = s.id;
      });
      var root = document.documentElement;
      if (sections.length && window.innerHeight + window.scrollY >= root.scrollHeight - 4) {
        id = sections[sections.length - 1].id;
      }
      if (id === current) return;
      current = id;
      links.forEach(function (a) {
        if (a.getAttribute("href") === "#" + id) {
          a.setAttribute("aria-current", "true");
          var left = a.offsetLeft - list.offsetLeft;
          if (left < list.scrollLeft || left + a.offsetWidth > list.scrollLeft + list.clientWidth) {
            list.scrollTo({ left: Math.max(0, left - 16), behavior: reduceMotion ? "auto" : "smooth" });
          }
        } else {
          a.removeAttribute("aria-current");
        }
      });
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  /* ------------------------------------------------------------------ */
  /* Overall results at 30B tokens (Tab. 1 of the paper)                 */
  /* ------------------------------------------------------------------ */
  var OVERALL = [
    { key: "lang", label: "Language", metrics: [
      { name: "PPL", full: "Generative perplexity", lower: true, v: { cd: 23.54, ar: 14.68, dd: 30.63 } }
    ] },
    { key: "und", label: "Visual understanding", metrics: [
      { name: "VQA avg.", full: "VQA (average)", v: { cd: 24.60, ar: 21.92, dd: 23.67 } },
      { name: "Short cap.", full: "Short captioning (CIDEr)", v: { cd: 60.35, ar: 82.05, dd: 77.30 } },
      { name: "Long cap.", full: "Long captioning (CAPTURE)", v: { cd: 55.09, ar: 50.78, dd: 45.64 } }
    ] },
    { key: "gen", label: "Visual generation", metrics: [
      { name: "DPG", full: "DPG-Bench", v: { cd: 74.00, ar: 65.16, dd: 59.19 } },
      { name: "FID", full: "FID", lower: true, v: { cd: 23.76, ar: 49.72, dd: 63.02 } },
      { name: "CLIP", full: "CLIPScore", v: { cd: 27.47, ar: 25.31, dd: 23.43 } }
    ] }
  ];
  var OV_MODELS = [
    { key: "cd", name: "Ours", full: "continuous diffusion" },
    { key: "ar", name: "AR", full: "autoregressive" },
    { key: "dd", name: "DD", full: "masked discrete diffusion" }
  ];

  // Score of each model relative to the best of the three (1 = best), and
  // a 0..1 shade between the worst and the best.
  function scoreMetric(m) {
    var rel = {}, best = null, lo = Infinity;
    LIST.forEach(function (k) {
      var vals = LIST.map(function (j) { return m.v[j]; });
      var top = m.lower ? Math.min.apply(null, vals) : Math.max.apply(null, vals);
      rel[k] = m.lower ? top / m.v[k] : m.v[k] / top;
      if (rel[k] >= 1 - 1e-9) best = k;
      lo = Math.min(lo, rel[k]);
    });
    var shade = {};
    LIST.forEach(function (k) { shade[k] = lo >= 1 ? 1 : (rel[k] - lo) / (1 - lo); });
    return { best: best, shade: shade };
  }

  function ovCell(m, k, sc, i) {
    var top = sc.best === k;
    var a = top ? 1 : (0.06 + 0.26 * sc.shade[k]).toFixed(3);
    var title = m.full + ": " + num(m.v[k], 2) + (m.lower ? " (lower is better)" : "");
    return '<td class="ov-cell m-' + k + (top ? " is-top" : "") + '" style="--a:' + a + ";--i:" + i + '" title="' + esc(title) + '">' +
      num(m.v[k], 1) + "</td>";
  }

  function initOverall() {
    var host = $("#overall");
    if (!host) return;
    var flat = [];
    OVERALL.forEach(function (g) { g.metrics.forEach(function (m) { flat.push({ g: g, m: m, sc: scoreMetric(m) }); }); });
    var dir = function (m) { return m.lower ? "&darr;" : "&uarr;"; };
    var mode = "";

    function wide() {
      var h = '<table class="ov ov--wide"><thead><tr class="ov-groups"><td></td>';
      OVERALL.forEach(function (g) {
        h += '<th scope="colgroup" colspan="' + g.metrics.length + '" class="g-' + g.key + '">' + g.label + "</th>";
      });
      h += '</tr><tr class="ov-metrics"><td></td>';
      flat.forEach(function (f) { h += '<th scope="col" title="' + esc(f.m.full) + '">' + esc(f.m.name) + "<span>" + dir(f.m) + "</span></th>"; });
      h += "</tr></thead><tbody>";
      OV_MODELS.forEach(function (md) {
        h += '<tr><th scope="row" class="ov-model m-' + md.key + '"><i class="sw sw--' + md.key + '"></i><span><b>' + md.name + "</b>" + md.full + "</span></th>";
        flat.forEach(function (f, i) { h += ovCell(f.m, md.key, f.sc, i); });
        h += "</tr>";
      });
      return h + "</tbody></table>";
    }

    function tall() {
      var h = '<table class="ov ov--tall"><thead><tr><td></td>';
      OV_MODELS.forEach(function (md) {
        h += '<th scope="col" class="ov-model m-' + md.key + '"><i class="sw sw--' + md.key + '"></i><b>' + md.name + "</b></th>";
      });
      h += "</tr></thead><tbody>";
      var i = 0;
      OVERALL.forEach(function (g) {
        h += '<tr class="ov-grp g-' + g.key + '"><th scope="colgroup" colspan="4">' + g.label + "</th></tr>";
        g.metrics.forEach(function (m) {
          var sc = scoreMetric(m);
          h += '<tr><th scope="row">' + esc(m.full) + " <span>" + dir(m) + "</span></th>";
          OV_MODELS.forEach(function (md) { h += ovCell(m, md.key, sc, i); });
          h += "</tr>";
          i += 1;
        });
      });
      return h + "</tbody></table>";
    }

    function render() {
      var next = host.clientWidth >= 720 ? "wide" : "tall";
      if (next === mode) return;
      mode = next;
      host.innerHTML = next === "wide" ? wide() : tall();
    }
    render();
    watchWidth(host, render);
  }

  /* ------------------------------------------------------------------ */
  /* Line charts                                                         */
  /* ------------------------------------------------------------------ */
  function niceStep(range, count) {
    var raw = range / Math.max(1, count);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var r = raw / mag;
    var nice = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10;
    return nice * mag;
  }

  function linearScale(lo, hi, zero) {
    var step = niceStep(hi - lo, 4);
    var tol = step * 0.03;
    var t0 = Math.floor((lo + tol) / step) * step;
    var t1 = Math.ceil((hi - tol) / step) * step;
    var ticks = [];
    for (var v = t0; v <= t1 + step * 1e-6; v += step) ticks.push(Number(v.toFixed(10)));
    var d0 = Math.min(t0, lo), d1 = Math.max(t1, hi);
    var pad = (d1 - d0) * 0.04;
    var decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return { d0: zero ? 0 : d0 - pad, d1: d1 + pad, ticks: ticks, decimals: decimals, log: false };
  }

  function logScale(lo, hi) {
    var l0 = Math.log10(lo), l1 = Math.log10(hi);
    var pad = (l1 - l0) * 0.07;
    var d0 = Math.pow(10, l0 - pad), d1 = Math.pow(10, l1 + pad);
    var ticks = [];
    for (var e = Math.floor(l0 - pad); e <= Math.ceil(l1 + pad); e++) {
      [1, 2, 3, 5].forEach(function (k) {
        var v = k * Math.pow(10, e);
        if (v >= d0 && v <= d1) ticks.push(v);
      });
    }
    return { d0: d0, d1: d1, ticks: ticks, decimals: 0, log: true };
  }

  function fmt(v, digits, suffix) {
    if (v == null) return "–";
    var s = digits >= 3 ? num(v, digits) : Math.abs(v) < 1 ? num(v, 2) : num(v, digits);
    return s + (suffix || "");
  }

  // A small line chart with direct end labels, a hover guide and a draw-in.
  function lineChart(host) {
    var tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.setAttribute("aria-hidden", "true");
    host.appendChild(tip);
    var fallback = $(".chart-fallback", host);
    if (fallback) fallback.remove();

    var cfg = null;
    var svg = null;
    var armed = false;

    function arm(node) {
      $$(".line", node).forEach(function (p) {
        var len = p.getTotalLength();
        p.style.strokeDasharray = len + " " + len;
        p.style.strokeDashoffset = String(len);
      });
      node.classList.add("is-armed");
    }

    function play(node) {
      node.getBoundingClientRect();
      node.classList.add("is-playing");
      $$(".line", node).forEach(function (p) { p.style.strokeDashoffset = "0"; });
    }

    function render(next, mode) {
      if (next) cfg = next;
      if (!cfg) return;
      var X = cfg.xs;
      var W = Math.max(260, Math.round(host.clientWidth));
      var H = Math.round(host.clientHeight) || 300;
      var narrow = W < 520;
      var M = { t: 12, r: narrow ? 74 : 98, b: 30, l: 44 };
      var iw = W - M.l - M.r, ih = H - M.t - M.b;

      var all = [];
      ORDER.forEach(function (k) { cfg.data[k].forEach(function (v) { if (v != null) all.push(v); }); });
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
      if (cfg.zero) lo = 0;
      var sc = cfg.log ? logScale(lo, hi) : linearScale(lo, hi, cfg.zero);

      var x0 = X[0], x1 = X[X.length - 1];
      var x = function (v) { return M.l + ((v - x0) / (x1 - x0)) * iw; };
      var y = sc.log
        ? function (v) { return M.t + ih - ((Math.log10(v) - Math.log10(sc.d0)) / (Math.log10(sc.d1) - Math.log10(sc.d0))) * ih; }
        : function (v) { return M.t + ih - ((v - sc.d0) / (sc.d1 - sc.d0)) * ih; };

      var node = el("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });

      var g = el("g", {}, node);
      sc.ticks.forEach(function (t) {
        var ty = y(t);
        el("line", { x1: M.l, x2: M.l + iw, y1: ty, y2: ty, "class": "gridline" }, g);
        var label = el("text", { x: M.l - 10, y: ty + 4, "text-anchor": "end", "class": "tick" }, g);
        label.textContent = sc.log ? String(t) : t.toFixed(sc.decimals);
      });
      el("line", { x1: M.l, x2: M.l + iw, y1: M.t + ih + 0.5, y2: M.t + ih + 0.5, "class": "baseline" }, g);
      X.forEach(function (v) {
        var label = el("text", { x: x(v), y: H - 8, "text-anchor": "middle", "class": "tick" }, g);
        label.textContent = cfg.xTick(v);
      });

      var dotsByIndex = X.map(function () { return []; });
      ORDER.forEach(function (k) {
        var s = STYLE[k];
        var vals = cfg.data[k];
        var d = "";
        var pen = false;
        vals.forEach(function (v, i) {
          if (v == null) { pen = false; return; }
          d += (pen ? "L" : "M") + x(X[i]).toFixed(1) + " " + y(v).toFixed(1);
          pen = true;
        });
        el("path", { d: d, "class": "line", stroke: s.color, "stroke-width": s.width }, node);
        vals.forEach(function (v, i) {
          if (v == null) return;
          var c = el("circle", { cx: x(X[i]), cy: y(v), r: s.r, fill: s.color, "class": "dot" }, node);
          dotsByIndex[i].push({ node: c, r: s.r });
        });
      });

      // Direct labels at the right end, nudged apart when they collide.
      var labels = ORDER.map(function (k) {
        var vals = cfg.data[k];
        var v = vals[vals.length - 1];
        return { k: k, v: v, y: y(v) };
      }).sort(function (a, b) { return a.y - b.y; });
      for (var i = 1; i < labels.length; i++) {
        if (labels[i].y - labels[i - 1].y < 16) labels[i].y = labels[i - 1].y + 16;
      }
      var overflow = labels[labels.length - 1].y - (M.t + ih + 4);
      if (overflow > 0) labels.forEach(function (l) { l.y -= overflow; });
      labels.forEach(function (l) {
        var s = STYLE[l.k];
        var t = el("text", { x: M.l + iw + 10, y: l.y + 4, "class": "end-label", fill: s.text }, node);
        var a = el("tspan", {}, t);
        a.textContent = s.name + " ";
        var b = el("tspan", {}, t);
        b.textContent = fmt(l.v, cfg.digits, cfg.suffix);
      });

      // Hover guide and tooltip (nearest x).
      var guide = el("line", { x1: 0, x2: 0, y1: M.t, y2: M.t + ih, "class": "guide", opacity: 0 }, node);
      var overlay = el("rect", { x: M.l - 14, y: 0, width: iw + 28, height: H, fill: "transparent" }, node);
      overlay.style.cursor = "crosshair";

      function show(evt) {
        var box = node.getBoundingClientRect();
        var px = evt.clientX - box.left;
        var idx = 0;
        X.forEach(function (v, j) { if (Math.abs(x(v) - px) < Math.abs(x(X[idx]) - px)) idx = j; });
        var gx = x(X[idx]);
        guide.setAttribute("x1", gx);
        guide.setAttribute("x2", gx);
        guide.setAttribute("opacity", 1);
        dotsByIndex.forEach(function (list, j) {
          list.forEach(function (d) { d.node.setAttribute("r", j === idx ? d.r + 1.6 : d.r); });
        });
        tip.innerHTML = '<div class="tip-head">' + esc(cfg.tipHead(X[idx])) + "</div>" + LIST.map(function (k) {
          var s = STYLE[k];
          return '<div class="tip-row"><i style="background:' + s.color + '"></i>' + s.full +
            "<b>" + fmt(cfg.data[k][idx], cfg.digits, cfg.suffix) + "</b></div>";
        }).join("");
        var tw = tip.offsetWidth;
        var left = gx + 14;
        if (left + tw > W) left = gx - tw - 14;
        tip.style.transform = "translate(" + Math.max(0, left) + "px," + (M.t + 4) + "px)";
        tip.classList.add("is-on");
      }

      function hide() {
        guide.setAttribute("opacity", 0);
        dotsByIndex.forEach(function (list) { list.forEach(function (d) { d.node.setAttribute("r", d.r); }); });
        tip.classList.remove("is-on");
      }

      overlay.addEventListener("pointermove", show);
      overlay.addEventListener("pointerdown", show);
      overlay.addEventListener("pointerleave", hide);

      if (svg) host.replaceChild(node, svg);
      else host.insertBefore(node, tip);
      svg = node;
      tip.classList.remove("is-on");

      if (!animate) return;
      if (mode === "draw") {
        armed = false;
        arm(node);
        play(node);
      } else if (mode === "arm" || armed) {
        armed = true;
        arm(node);
      }
    }

    watchWidth(host, function () { render(null, "static"); });

    return {
      render: render,
      play: function () {
        if (armed && svg) {
          armed = false;
          play(svg);
        }
      }
    };
  }

  /* Training dynamics (paper Fig. 3; exp_results/umm_comparison_main.csv) */
  var X_TRAIN = [5, 10, 15, 20, 25, 30];

  // Long-caption AR values use a length instruction, as in the paper.
  // PPL: AR and ours start at 10B tokens, as in the paper.
  var METRICS = {
    ppl: {
      title: "Generative perplexity", dir: "lower", log: true, digits: 1,
      desc: "Continuations of unseen DCLM prefixes, scored by GPT-2 Large. Log scale.",
      data: {
        cd: [null, 97.09, 36.56, 26.19, 24.50, 23.54],
        ar: [null, 22.866, 15.882, 15.645, 15.413, 14.683],
        dd: [77.609, 43.926, 38.462, 34.714, 32.252, 30.630]
      }
    },
    vqa: {
      title: "VQA accuracy", dir: "higher", digits: 1,
      desc: "Average over 16 Cambrian benchmarks.",
      data: {
        cd: [18.310, 21.083, 22.581, 23.364, 24.399, 24.599],
        ar: [12.037, 17.925, 20.552, 19.477, 20.598, 21.918],
        dd: [16.254, 19.496, 20.824, 21.067, 22.783, 23.673]
      }
    },
    cider: {
      title: "Short captioning (CIDEr)", dir: "higher", digits: 1,
      desc: "COCO Karpathy test split.",
      data: {
        cd: [1.878, 20.197, 37.159, 48.953, 55.452, 60.354],
        ar: [5.605, 59.406, 70.272, 74.678, 73.934, 82.047],
        dd: [4.624, 18.348, 46.477, 56.950, 63.387, 77.299]
      }
    },
    capture: {
      title: "Long captioning (CAPTURE)", dir: "higher", digits: 1,
      desc: "DOCCI and DetailCaps averaged; AR uses a length instruction.",
      data: {
        cd: [14.354, 46.997, 52.649, 53.995, 54.855, 55.089],
        ar: [16.57, 40.89, 46.85, 49.69, 50.99, 50.78],
        dd: [20.615, 32.488, 33.229, 38.431, 44.645, 45.638]
      }
    },
    rep4: {
      title: "Long-caption repetition (rep-4, %)", dir: "lower", digits: 1,
      desc: "Share of repeated 4-grams; DOCCI and DetailCaps averaged.",
      data: {
        cd: [42.718, 0.0825, 0.2734, 0.3758, 0.3096, 0.2359],
        ar: [18.09, 51.28, 23.37, 15.82, 12.30, 10.16],
        dd: [79.304, 70.232, 74.579, 67.567, 62.318, 61.220]
      }
    },
    dpg: {
      title: "DPG-Bench", dir: "higher", digits: 1,
      desc: "Text-to-image prompt following on dense, compositional prompts.",
      data: {
        cd: [16.943, 46.668, 64.550, 70.370, 72.969, 74.002],
        ar: [10.917, 37.885, 53.082, 59.849, 62.637, 65.155],
        dd: [15.807, 34.302, 48.273, 54.148, 57.511, 59.189]
      }
    },
    fid: {
      title: "FID", dir: "lower", log: true, digits: 1,
      desc: "30K COCO-Recap prompts. Log scale.",
      data: {
        cd: [264.93, 136.11, 67.48, 38.70, 27.39, 23.76],
        ar: [249.52, 137.26, 92.57, 70.68, 59.81, 49.72],
        dd: [249.55, 146.39, 98.30, 82.20, 70.31, 63.02]
      }
    },
    clip: {
      title: "CLIPScore", dir: "higher", digits: 1,
      desc: "Image–text alignment on 30K COCO-Recap prompts.",
      data: {
        cd: [11.901, 19.213, 23.717, 26.133, 27.087, 27.467],
        ar: [11.857, 18.243, 22.022, 23.801, 24.694, 25.315],
        dd: [11.677, 16.552, 20.123, 21.988, 22.959, 23.431]
      }
    },
    loss: {
      title: "Visual diffusion loss", dir: "lower", digits: 4,
      desc: "Flow matching loss on 1K held-out CC12M samples.",
      data: {
        cd: [1.3347, 0.9364, 0.8078, 0.7522, 0.7218, 0.7035],
        ar: [1.4006, 1.0044, 0.8734, 0.8154, 0.7835, 0.7628],
        dd: [1.3873, 1.0168, 0.8969, 0.8444, 0.8147, 0.7947]
      }
    }
  };

  function initTraining() {
    var host = $("#chart");
    var picker = $(".metric-picker");
    if (!host || !picker) return;
    var titleEl = $("#chart-title");
    var dirEl = $("#chart-dir");
    var descEl = $("#chart-desc");
    var buttons = $$("button[data-metric]", picker);
    var chart = lineChart(host);
    var current = (buttons.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0] || buttons[0]).dataset.metric;

    function config(id) {
      var m = METRICS[id];
      return {
        xs: X_TRAIN, data: m.data, log: m.log, digits: m.digits,
        xTick: function (v) { return v + "B"; },
        tipHead: function (v) { return v + "B training tokens"; }
      };
    }

    function describe(id) {
      var m = METRICS[id];
      titleEl.textContent = m.title;
      dirEl.textContent = m.dir === "lower" ? "↓ lower is better" : "↑ higher is better";
      descEl.textContent = m.desc;
      host.setAttribute("aria-label", m.title + " over training. At 30B tokens: " +
        LIST.map(function (k) { return STYLE[k].full + " " + fmt(m.data[k][5], m.digits); }).join(", ") + ".");
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.metric === current) return;
        current = btn.dataset.metric;
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        describe(current);
        chart.render(config(current), "draw");
      });
    });

    describe(current);
    chart.render(config(current), "arm");
    onReveal($("#dynamics") || host, chart.play);
    document.documentElement.classList.add("has-chart");
  }

  /* Caption length sweep (exp_results/long_captioning_length_sweep.csv) */
  var X_LEN = [32, 64, 128, 192, 256];
  var SWEEP = {
    "#sweep-rep": {
      digits: 1, suffix: "%", zero: true,
      data: {
        cd: [0.0162, 0.0539, 0.1393, 0.2752, 0.4264],
        ar: [1.1643, 7.9960, 19.1793, 32.2647, 47.0202],
        dd: [6.2126, 30.7987, 53.4613, 69.1951, 77.6219]
      }
    },
    "#sweep-capture": {
      digits: 1,
      data: {
        cd: [40.2587, 49.3928, 53.7599, 55.2044, 55.7027],
        ar: [44.4237, 52.1076, 54.4783, 54.3477, 54.3101],
        dd: [40.1120, 42.8129, 46.0105, 45.5528, 44.3139]
      }
    }
  };

  function initSweep() {
    var card = $("#sweep");
    if (!card) return;
    var charts = Object.keys(SWEEP).map(function (sel) {
      var host = $(sel, card);
      if (!host) return null;
      var s = SWEEP[sel];
      var chart = lineChart(host);
      chart.render({
        xs: X_LEN, data: s.data, digits: s.digits, suffix: s.suffix, zero: s.zero,
        xTick: function (v) { return String(v); },
        tipHead: function (v) { return v + " tokens"; }
      }, "arm");
      return chart;
    }).filter(Boolean);
    onReveal(card, function () { charts.forEach(function (c) { c.play(); }); });
  }

  /* ------------------------------------------------------------------ */
  /* Radar: nine metrics at 30B tokens, each scaled to the best model    */
  /* ------------------------------------------------------------------ */
  var RADAR = [
    { name: "General", metric: "VQA", short: "General", title: "General VQA", task: "und",
      desc: "Everyday image questions.", v: { cd: 23.08, ar: 23.58, dd: 22.97 } },
    { name: "Knowledge", metric: "VQA", short: "Knowledge", title: "Knowledge VQA", task: "und",
      desc: "Science, math and diagram questions.", v: { cd: 26.38, ar: 15.92, dd: 29.37 } },
    { name: "Vision-centric", metric: "VQA", short: "Vision", title: "Vision-centric VQA", task: "und",
      desc: "Spatial relations, counting, depth.", v: { cd: 34.05, ar: 20.84, dd: 29.34 } },
    { name: "Long caption", metric: "CAPTURE", short: "Long cap.", title: "Long captioning (CAPTURE)", task: "und",
      desc: "Detailed captions on DOCCI and DetailCaps.", v: { cd: 55.09, ar: 50.78, dd: 45.64 } },
    { name: "Image gen.", metric: "DPG", short: "DPG", title: "Text-to-image (DPG-Bench)", task: "gen",
      desc: "Following dense, compositional prompts.", v: { cd: 74.00, ar: 65.16, dd: 59.19 } },
    { name: "Image gen.", metric: "FID", short: "FID", title: "Text-to-image (FID)", task: "gen", lower: true,
      desc: "Image quality on COCO-Recap prompts.", v: { cd: 23.76, ar: 49.72, dd: 63.02 } },
    { name: "Language", metric: "PPL", short: "PPL", title: "Language generation (PPL)", task: "lang", lower: true,
      desc: "Generative perplexity of text continuations.", v: { cd: 23.54, ar: 14.68, dd: 30.63 } },
    { name: "Short caption", metric: "CIDEr", short: "Short cap.", title: "Short captioning (CIDEr)", task: "und",
      desc: "One-sentence COCO captions.", v: { cd: 60.35, ar: 82.05, dd: 77.30 } },
    { name: "OCR & Chart", metric: "VQA", short: "OCR", title: "OCR & Chart VQA", task: "und",
      desc: "Reading text, charts and documents.", v: { cd: 14.88, ar: 27.33, dd: 13.01 } }
  ];
  var TASK_TEXT = { lang: "#457ca3", und: "#538061", gen: "#947131" };

  function initRadar() {
    var host = $("#radar");
    if (!host) return;
    var readout = $("#radar-readout");
    var toggles = $$(".radar-legend [data-model]");
    var active = 2;
    var hidden = {};
    var svg = null;
    var axes = [];
    var polys = {};

    function score(a, k) {
      var vals = LIST.map(function (m) { return a.v[m]; });
      return a.lower ? Math.min.apply(null, vals) / a.v[k] : a.v[k] / Math.max.apply(null, vals);
    }

    function best(a) {
      var vals = LIST.map(function (m) { return a.v[m]; });
      return a.lower ? Math.min.apply(null, vals) : Math.max.apply(null, vals);
    }

    function renderReadout(a) {
      if (!readout) return;
      var max = Math.max(a.v.cd, a.v.ar, a.v.dd);
      var top = best(a);
      readout.innerHTML =
        '<p class="ro-title">' + esc(a.title) + '<span class="ro-dir">' + (a.lower ? "↓ lower is better" : "↑ higher is better") + "</span></p>" +
        '<p class="ro-desc">' + esc(a.desc) + "</p>" +
        '<ul class="mini-bars">' + LIST.map(function (k) {
          return '<li class="is-' + k + (a.v[k] === top ? " is-best" : "") + '"><span class="mb-name">' + STYLE[k].name +
            '</span><span class="mb-track"><span class="mb-bar" style="--v:' + (a.v[k] / max).toFixed(3) + '"></span></span>' +
            '<span class="mb-val">' + num(a.v[k], 1) + "</span></li>";
        }).join("") + "</ul>";
    }

    function setActive(i) {
      active = i;
      axes.forEach(function (ax, j) {
        var on = j === i;
        ax.spoke.classList.toggle("is-active", on);
        ax.label.classList.toggle("is-active", on);
        ax.vtx.forEach(function (v) { v.node.setAttribute("r", on ? v.r + 1.8 : v.r); });
      });
      renderReadout(RADAR[i]);
    }

    function draw() {
      var W = Math.round(host.clientWidth);
      if (!W) return;
      var narrow = W < 460;
      var padX = narrow ? 58 : 104;
      var padY = narrow ? 28 : 46;
      var R = Math.max(60, Math.min((W - 2 * padX) / 2, 210));
      var H = Math.round(2 * R + 2 * padY);
      var cx = W / 2, cy = padY + R, n = RADAR.length;
      var node = el("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, "aria-hidden": "true", "class": narrow ? "is-narrow" : "" });
      var ang = function (i) { return -Math.PI / 2 + (i * 2 * Math.PI) / n; };
      var pt = function (i, r) { return [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))]; };

      [0.25, 0.5, 0.75, 1].forEach(function (f) {
        el("circle", { cx: cx, cy: cy, r: (R * f).toFixed(1), "class": f === 1 ? "ring ring--outer" : "ring" }, node);
      });
      var spokes = RADAR.map(function (a, i) {
        var p = pt(i, R);
        return el("line", { x1: cx, y1: cy, x2: p[0].toFixed(1), y2: p[1].toFixed(1), "class": "spoke" }, node);
      });

      var g = el("g", { "class": "polys" }, node);
      g.style.transformOrigin = cx + "px " + cy + "px";
      var vtx = RADAR.map(function () { return []; });
      polys = {};
      ORDER.forEach(function (k) {
        var s = STYLE[k];
        var pts = RADAR.map(function (a, i) { return pt(i, R * score(a, k)); });
        var grp = el("g", { "class": "poly" + (hidden[k] ? " is-off" : "") }, g);
        el("polygon", {
          points: pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "),
          fill: s.color, "fill-opacity": k === "cd" ? 0.17 : 0.07,
          stroke: s.color, "stroke-width": k === "cd" ? 2.6 : 2, "stroke-linejoin": "round"
        }, grp);
        pts.forEach(function (p, i) {
          var c = el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: s.r, fill: s.color, stroke: "#fff", "stroke-width": 1.5 }, grp);
          vtx[i].push({ node: c, r: s.r });
        });
        polys[k] = grp;
      });

      axes = RADAR.map(function (a, i) {
        var hit = el("g", {
          "class": "ax-hit", tabindex: "0", role: "button",
          "aria-label": a.title + ": " + LIST.map(function (k) { return STYLE[k].name + " " + num(a.v[k], 1); }).join(", ")
        }, node);
        var p = pt(i, R + 8);
        el("line", { x1: cx, y1: cy, x2: p[0].toFixed(1), y2: p[1].toFixed(1), "class": "ax-line" }, hit);
        var lp = pt(i, R + (narrow ? 10 : 14));
        var c = Math.cos(ang(i)), sn = Math.sin(ang(i));
        var anchor = c > 0.3 ? "start" : c < -0.3 ? "end" : "middle";
        var lines = narrow ? [a.short + (a.lower ? " ↓" : "")] : [a.name, a.metric + (a.lower ? " ↓" : "")];
        var lh = 15;
        var block = lh * (lines.length - 1);
        var y0 = sn < -0.5 ? lp[1] - block - 4 : sn > 0.5 ? lp[1] + 12 : lp[1] - block / 2 + 4;
        var t = el("text", { x: lp[0].toFixed(1), y: y0.toFixed(1), "text-anchor": anchor, "class": "ax-label" }, hit);
        lines.forEach(function (line, j) {
          var ts = el("tspan", { x: lp[0].toFixed(1), dy: j ? lh : 0, "class": j ? "l2" : "l1" }, t);
          if (!j) ts.setAttribute("fill", TASK_TEXT[a.task]);
          ts.textContent = line;
        });
        hit.addEventListener("pointerenter", function () { setActive(i); });
        hit.addEventListener("focus", function () { setActive(i); });
        hit.addEventListener("click", function () { setActive(i); });
        return { spoke: spokes[i], label: t, vtx: vtx[i] };
      });

      if (svg) host.replaceChild(node, svg);
      else host.appendChild(node);
      svg = node;
      setActive(active);
    }

    toggles.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var k = btn.dataset.model;
        hidden[k] = !hidden[k];
        btn.setAttribute("aria-pressed", hidden[k] ? "false" : "true");
        if (polys[k]) polys[k].classList.toggle("is-off", hidden[k]);
      });
    });

    draw();
    watchWidth(host, draw);
  }

  /* ------------------------------------------------------------------ */
  /* Zoom: figures open full size in a dialog (links work without JS)   */
  /* ------------------------------------------------------------------ */
  function initLightbox() {
    var dlg = $("#lightbox");
    if (!dlg || typeof dlg.showModal !== "function") return;
    var img = $("img", dlg);

    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a.zoom");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      var inner = $("img", a);
      img.src = a.getAttribute("href");
      img.alt = inner ? inner.alt : (a.dataset.alt || "");
      dlg.showModal();
    });

    dlg.addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("close", function () { img.removeAttribute("src"); });
  }

  /* ------------------------------------------------------------------ */
  /* Copy BibTeX                                                         */
  /* ------------------------------------------------------------------ */
  function initCopy() {
    $$("[data-copy]").forEach(function (btn) {
      var label = btn.textContent;
      btn.addEventListener("click", function () {
        var src = $(btn.dataset.copy);
        if (!src) return;
        var text = src.textContent;
        var done = function () {
          btn.textContent = "Copied";
          btn.classList.add("is-done");
          window.setTimeout(function () {
            btn.textContent = label;
            btn.classList.remove("is-done");
          }, 1600);
        };
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(src); done(); });
        } else {
          fallbackCopy(src);
          done();
        }
      });
    });
  }

  function fallbackCopy(node) {
    var range = document.createRange();
    range.selectNodeContents(node);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try { document.execCommand("copy"); } catch (err) { /* leave the text selected */ }
    sel.removeAllRanges();
  }

  function init() {
    initTopbar();
    initOverall();
    initTraining();
    initSweep();
    initRadar();
    initLightbox();
    initCopy();
    initReveal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
