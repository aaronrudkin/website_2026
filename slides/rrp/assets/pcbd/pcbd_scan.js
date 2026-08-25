/**
 * PCBD photocopier scan overlay.
 *
 * Horizontal (default): density from pcbd_column.json; index i ↔ SVG x = i.
 * Vertical: density from pcbd_row.json; index i ↔ SVG y = i.
 * Sectional: pcbd_sectional.json → [[yMin, yMax], densities[]]; sequential
 *            horizontal sweeps, one per y band.
 *
 * Host attributes (fragment timeline):
 *   data-pcbd-scan-fragment            primary scan
 *   data-pcbd-scan-invert-fragment     optional invert
 *   data-pcbd-scan-fail-fragment       optional fail X
 *   data-pcbd-scan-clear-fragment      clear until vertical (if any)
 *   data-pcbd-scan-v-fragment          vertical scan
 *   data-pcbd-scan-arrows-fragment     break arrows after vertical (one click)
 *   data-pcbd-scan-clear2-fragment     clear after vertical / before sectional
 *   data-pcbd-scan-s-fragment          sectional sweeps
 *   data-pcbd-scan-s-parallel="true"   run all sectional bands together
 *   data-pcbd-scan-clear3-fragment     clear after sectional (e.g. frame4)
 *   data-pcbd-scan-json / -v-json / -s-json
 *   data-pcbd-scan-duration / -v-duration / -s-duration
 *   data-pcbd-scan-viewbox, -ymin/ymax, -xmin/xmax
 *   data-pcbd-scan-opacity="linear"|"boost"  horizontal opacity map
 *     (default: piecewise; vertical always linear; boost = low-density floor)
 */
(function () {
  "use strict";

  const DEFAULT_JSON = "assets/pcbd/pcbd_column.json";
  const DEFAULT_DURATION_MS = 2800;
  const DEFAULT_INVERT_DURATION_MS = 900;
  const DEFAULT_RGB = "37, 99, 235";
  const DEFAULT_HEAD = "#FF0000";
  const DEFAULT_VIEWBOX = "0 0 595 842";
  const SVG_NS = "http://www.w3.org/2000/svg";

  /** @type {Map<string, Promise<*>>} */
  const jsonCache = new Map();
  let hostSeq = 0;

  const mapOpacity = function (p) {
    const x = Number(p);
    if (!(x > 0.1)) return 0;
    if (x <= 0.5) return ((x - 0.1) / 0.4) * 0.25;
    return 0.25 + ((x - 0.5) / 0.5) * 0.75;
  };

  /** Raw density → opacity (no piecewise remapping). Used for vertical sweeps
   *  and hosts with data-pcbd-scan-opacity="linear". */
  const mapOpacityLinear = function (p) {
    const x = Number(p);
    if (!(x > 0)) return 0;
    return x > 1 ? 1 : x;
  };

  /** Saxony-style: floor ≤0.05 to 0; bump (0.05, 0.2) up to 0.2; else raw. */
  const mapOpacityBoost = function (p) {
    const x = Number(p);
    if (!(x > 0.05)) return 0;
    if (x < 0.2) return 0.2;
    return x > 1 ? 1 : x;
  };

  const loadJson = function (url) {
    if (!jsonCache.has(url)) {
      // Prefer embedded data (pcbd_data.js). fetch() is blocked under file://
      // in Safari/Chrome; script tags still load, so embedding is required for
      // opening job_talk.html directly.
      const embedded =
        typeof window !== "undefined" &&
        window.__PCBD_JSON__ &&
        Object.prototype.hasOwnProperty.call(window.__PCBD_JSON__, url)
          ? window.__PCBD_JSON__[url]
          : null;

      const promise =
        embedded != null
          ? Promise.resolve(embedded)
          : fetch(url).then(function (res) {
              if (!res.ok) throw new Error("Failed to load " + url);
              return res.json();
            });

      jsonCache.set(url, promise);
    }
    return jsonCache.get(url);
  };

  const parseViewBox = function (raw) {
    const parts = String(raw || DEFAULT_VIEWBOX)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length !== 4 || parts.some(function (n) { return !Number.isFinite(n); })) {
      return { minX: 0, minY: 0, width: 595, height: 842, attr: DEFAULT_VIEWBOX };
    }
    return {
      minX: parts[0],
      minY: parts[1],
      width: parts[2],
      height: parts[3],
      attr: parts.join(" ")
    };
  };

  const parseRange = function (host, minAttr, maxAttr, fallbackMin, fallbackMax) {
    const rawMin = parseFloat(host.getAttribute(minAttr));
    const rawMax = parseFloat(host.getAttribute(maxAttr));
    const minV = Number.isFinite(rawMin) ? rawMin : fallbackMin;
    const maxV = Number.isFinite(rawMax) ? rawMax : fallbackMax;
    const lo = Math.min(minV, maxV);
    const hi = Math.max(minV, maxV);
    return { min: lo, max: hi, size: Math.max(0, hi - lo) };
  };

  const parseFragmentAttr = function (host, name) {
    const n = parseInt(host.getAttribute(name), 10);
    return Number.isFinite(n) ? n : null;
  };

  const ensureLayer = function (host) {
    let layer = host.querySelector(":scope > .pcbd-scan-layer");
    if (layer) return layer;

    const uid = "pcbd-scan-" + String(++hostSeq);
    const vb = parseViewBox(host.getAttribute("data-pcbd-scan-viewbox"));
    const contentY = parseRange(
      host,
      "data-pcbd-scan-ymin",
      "data-pcbd-scan-ymax",
      vb.minY,
      vb.minY + vb.height
    );
    const contentX = parseRange(
      host,
      "data-pcbd-scan-xmin",
      "data-pcbd-scan-xmax",
      vb.minX,
      vb.minX + vb.width
    );
    const headColor = host.getAttribute("data-pcbd-scan-head") || DEFAULT_HEAD;

    layer = document.createElement("div");
    layer.className = "pcbd-scan-layer";
    layer.setAttribute("aria-hidden", "true");

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.classList.add("pcbd-scan-svg");
    svg.setAttribute("viewBox", vb.attr);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("width", String(vb.width));
    svg.setAttribute("height", String(vb.height));
    svg.setAttribute("focusable", "false");

    const defs = document.createElementNS(SVG_NS, "defs");
    const clip = document.createElementNS(SVG_NS, "clipPath");
    clip.setAttribute("id", uid + "-clip");
    const clipRect = document.createElementNS(SVG_NS, "rect");
    clip.appendChild(clipRect);
    defs.appendChild(clip);

    // Finished sectional bands (no clip)
    const committed = document.createElementNS(SVG_NS, "g");
    committed.classList.add("pcbd-scan-committed");

    const masks = document.createElementNS(SVG_NS, "g");
    masks.classList.add("pcbd-scan-masks");
    masks.setAttribute("clip-path", "url(#" + uid + "-clip)");

    const maskDensity = document.createElementNS(SVG_NS, "g");
    maskDensity.classList.add("pcbd-scan-mask", "pcbd-scan-mask-density");
    maskDensity.setAttribute("opacity", "1");

    const maskInvert = document.createElementNS(SVG_NS, "g");
    maskInvert.classList.add("pcbd-scan-mask", "pcbd-scan-mask-invert");
    maskInvert.setAttribute("opacity", "0");

    masks.appendChild(maskDensity);
    masks.appendChild(maskInvert);

    const head = document.createElementNS(SVG_NS, "rect");
    head.classList.add("pcbd-scan-head");
    head.setAttribute("fill", headColor);
    head.setAttribute("opacity", "0");

    const failPad = 18;
    const failX = document.createElementNS(SVG_NS, "path");
    failX.classList.add("pcbd-scan-fail-x");
    failX.setAttribute(
      "d",
      "M" + (contentX.min + failPad) + " " + (contentY.min + failPad) + " " +
        (contentX.max - failPad) + " " + (contentY.max - failPad) +
        "M" + (contentX.min + failPad) + " " + (contentY.max - failPad) + " " +
        (contentX.max - failPad) + " " + (contentY.min + failPad)
    );
    failX.setAttribute("fill", "none");
    failX.setAttribute("stroke", "#ff0000");
    failX.setAttribute("stroke-width", "14");
    failX.setAttribute("stroke-linecap", "butt");
    failX.setAttribute("opacity", "0");

    svg.appendChild(defs);
    svg.appendChild(committed);
    svg.appendChild(masks);
    svg.appendChild(head);
    svg.appendChild(failX);

    const arrows = document.createElementNS(SVG_NS, "g");
    arrows.classList.add("pcbd-scan-break-arrows");
    arrows.setAttribute("opacity", "0");
    svg.appendChild(arrows);

    layer.appendChild(svg);
    host.appendChild(layer);

    layer._pcbdParts = {
      uid: uid,
      svg: svg,
      committed: committed,
      masks: masks,
      maskDensity: maskDensity,
      maskInvert: maskInvert,
      clipRect: clipRect,
      head: head,
      failX: failX,
      arrows: arrows,
      viewBox: vb,
      baseContentY: { minY: contentY.min, maxY: contentY.max, height: contentY.size },
      contentY: { minY: contentY.min, maxY: contentY.max, height: contentY.size },
      contentX: { minX: contentX.min, maxX: contentX.max, width: contentX.size }
    };
    return layer;
  };

  const leadingGutterEnd = function (values) {
    for (let i = 0; i < values.length; i++) {
      if (values[i] > 0) return i;
    }
    return values.length;
  };

  const clearGroup = function (group) {
    while (group.firstChild) group.removeChild(group.firstChild);
  };

  const fillMaskGroup = function (group, values, mapFn, state, opts) {
    opts = opts || {};
    if (!opts.append) clearGroup(group);

    const vb = state.viewBox;
    const contentY = opts.contentY || state.contentY;
    const contentX = state.contentX;
    const rgb = state.rgb;
    const axis = state.axis || "x";
    let i = 0;
    const n = values.length;
    while (i < n) {
      const raw = values[i];
      let j = i + 1;
      while (j < n && values[j] === raw) j += 1;
      const alpha = mapFn(raw, i);
      if (alpha > 0) {
        const rect = document.createElementNS(SVG_NS, "rect");
        if (axis === "y") {
          rect.setAttribute("x", String(contentX.minX));
          rect.setAttribute("y", String(vb.minY + i));
          rect.setAttribute("width", String(contentX.width));
          rect.setAttribute("height", String(j - i));
        } else {
          rect.setAttribute("x", String(vb.minX + i));
          rect.setAttribute("y", String(contentY.minY));
          rect.setAttribute("width", String(j - i));
          rect.setAttribute("height", String(contentY.height));
        }
        rect.setAttribute("fill", "rgba(" + rgb + ", " + alpha + ")");
        group.appendChild(rect);
      }
      i = j;
    }
  };

  const opacityMapFor = function (state) {
    if (state.axis === "y") return mapOpacityLinear;
    if (state.opacityMode === "linear") return mapOpacityLinear;
    if (state.opacityMode === "boost") return mapOpacityBoost;
    return mapOpacity;
  };

  const buildMasks = function (state) {
    const gutterEnd = leadingGutterEnd(state.values);
    const mapFn = opacityMapFor(state);
    fillMaskGroup(state.maskDensity, state.values, mapFn, state);
    fillMaskGroup(
      state.maskInvert,
      state.values,
      function (raw, i) {
        if (i < gutterEnd) return 0;
        return 1 - mapFn(raw);
      },
      state
    );
  };

  const setMaskBlend = function (state, invertAmount) {
    const t = Math.max(0, Math.min(1, invertAmount));
    state.maskDensity.setAttribute("opacity", String(1 - t));
    state.maskInvert.setAttribute("opacity", String(t));
    state.invertAmount = t;
  };

  const setFailX = function (state, visible) {
    if (!state.failX) return;
    state.failX.setAttribute("opacity", visible ? "1" : "0");
    state.failVisible = !!visible;
    if (visible) state.layer.classList.add("is-failed");
    else state.layer.classList.remove("is-failed");
  };

  /** Two longest interior zero-runs in a 1-d density series (row sweep gaps). */
  const findBreakMids = function (values) {
    if (!values || !values.length) return [];
    let first = -1;
    let last = -1;
    for (let i = 0; i < values.length; i++) {
      if (values[i] > 0) {
        first = i;
        break;
      }
    }
    for (let i = values.length - 1; i >= 0; i--) {
      if (values[i] > 0) {
        last = i;
        break;
      }
    }
    if (first < 0 || last <= first) return [];

    const runs = [];
    let i = first + 1;
    while (i < last) {
      if (values[i] <= 0) {
        let j = i;
        while (j < last && values[j] <= 0) j += 1;
        if (j - 1 < last) {
          runs.push({
            start: i,
            end: j - 1,
            len: j - i,
            mid: (i + (j - 1)) / 2
          });
        }
        i = j;
      } else {
        i += 1;
      }
    }
    runs.sort(function (a, b) {
      return b.len - a.len;
    });
    return runs
      .slice(0, 2)
      .map(function (r) {
        return r.mid;
      })
      .sort(function (a, b) {
        return a - b;
      });
  };

  const appendRightArrow = function (group, tipX, tipY) {
    const length = 64;
    const headLen = 22;
    const headHalf = 14;
    const stemHalf = 5;
    const baseX = tipX - length;
    const neckX = tipX - headLen;
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute(
      "d",
      "M" + baseX + " " + (tipY - stemHalf) +
        "H" + neckX +
        "V" + (tipY - headHalf) +
        "L" + tipX + " " + tipY +
        "L" + neckX + " " + (tipY + headHalf) +
        "V" + (tipY + stemHalf) +
        "H" + baseX +
        "Z"
    );
    path.setAttribute("fill", "#ff0000");
    path.setAttribute("stroke", "#ff0000");
    path.setAttribute("stroke-width", "1");
    group.appendChild(path);
  };

  const setBreakArrows = function (state, visible) {
    if (!state.arrows) return;
    clearGroup(state.arrows);
    if (!visible) {
      state.arrows.setAttribute("opacity", "0");
      state.arrowsVisible = false;
      state.layer.classList.remove("is-arrows");
      return;
    }
    const mids = findBreakMids(state.values);
    const tipX = state.contentX.minX + 36;
    mids.forEach(function (midY) {
      appendRightArrow(state.arrows, tipX, midY);
    });
    state.arrows.setAttribute("opacity", mids.length ? "1" : "0");
    state.arrowsVisible = mids.length > 0;
    if (mids.length) state.layer.classList.add("is-arrows");
    else state.layer.classList.remove("is-arrows");
  };

  const paintReveal = function (host, progress, showHead) {
    const state = host._pcbdScan;
    if (!state || !state.ready) return;

    const vb = state.viewBox;
    const contentY = state.contentY;
    const contentX = state.contentX;
    const t = Math.max(0, Math.min(1, progress));
    const axis = state.axis || "x";

    if (axis === "y") {
      const revealY = vb.minY + t * vb.height;
      state.clipRect.setAttribute("x", String(contentX.minX));
      state.clipRect.setAttribute("y", String(vb.minY));
      state.clipRect.setAttribute("width", String(contentX.width));
      state.clipRect.setAttribute("height", String(Math.max(0, revealY - vb.minY)));
      state.head.setAttribute("x", String(contentX.minX));
      state.head.setAttribute("y", String(revealY - 1.5));
      state.head.setAttribute("width", String(contentX.width));
      state.head.setAttribute("height", "3");
    } else {
      const revealX = vb.minX + t * vb.width;
      state.clipRect.setAttribute("x", String(vb.minX));
      state.clipRect.setAttribute("y", String(contentY.minY));
      state.clipRect.setAttribute("width", String(Math.max(0, revealX - vb.minX)));
      state.clipRect.setAttribute("height", String(contentY.height));
      state.head.setAttribute("x", String(revealX - 1.5));
      state.head.setAttribute("y", String(contentY.minY));
      state.head.setAttribute("width", "3");
      state.head.setAttribute("height", String(contentY.height));
    }
    state.head.setAttribute("opacity", showHead ? "1" : "0");
  };

  const cancelAnim = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    if (state.raf != null) {
      cancelAnimationFrame(state.raf);
      state.raf = null;
    }
  };

  const clearCommitted = function (state) {
    if (state.committed) clearGroup(state.committed);
  };

  const clearScan = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    cancelAnim(host);
    state.progress = 0;
    state.status = "idle";
    state.inverted = false;
    state.sectionIndex = 0;
    state.contentY = {
      minY: state.baseContentY.minY,
      maxY: state.baseContentY.maxY,
      height: state.baseContentY.height
    };
    state.layer.classList.remove("is-active", "is-done", "is-running", "is-inverted", "is-failed", "is-arrows");
    clearCommitted(state);
    setMaskBlend(state, 0);
    setFailX(state, false);
    setBreakArrows(state, false);
    paintReveal(host, 0, false);
  };

  /** Remove overlay DOM + host state. JSON cache is kept for fast re-entry. */
  const destroyHost = function (host) {
    if (!host) return;
    cancelAnim(host);
    const layer = host.querySelector(":scope > .pcbd-scan-layer");
    if (layer) layer.remove();
    delete host._pcbdScan;
  };

  const finishScan = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    cancelAnim(host);
    state.progress = 1;
    state.status = "done";
    state.inverted = false;
    state.layer.classList.add("is-active", "is-done");
    state.layer.classList.remove("is-running", "is-inverted");
    setMaskBlend(state, 0);
    paintReveal(host, 1, false);
  };

  const finishFail = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    cancelAnim(host);
    state.progress = 1;
    state.status = "failed";
    state.layer.classList.add("is-active", "is-done");
    state.layer.classList.remove("is-running");
    setMaskBlend(state, 0);
    paintReveal(host, 1, false);
    setFailX(state, true);
  };

  const finishInvert = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    cancelAnim(host);
    state.progress = 1;
    state.status = "inverted";
    state.inverted = true;
    state.layer.classList.add("is-active", "is-done", "is-inverted");
    state.layer.classList.remove("is-running");
    setMaskBlend(state, 1);
    setFailX(state, false);
    paintReveal(host, 1, false);
  };

  const applySeries = function (state, values, axis) {
    state.values = values;
    state.axis = axis || "x";
    clearCommitted(state);
    buildMasks(state);
    setMaskBlend(state, 0);
    setFailX(state, false);
  };

  const commitActiveDensity = function (state) {
    // Clone finished density rects into the unclipped committed layer
    const nodes = state.maskDensity.childNodes;
    for (let i = 0; i < nodes.length; i++) {
      state.committed.appendChild(nodes[i].cloneNode(true));
    }
  };

  const animateScan = function (host) {
    const state = host._pcbdScan;
    if (!state || !state.values) return;

    cancelAnim(host);
    state.status = "running";
    state.inverted = false;
    state.layer.classList.add("is-active", "is-running");
    state.layer.classList.remove("is-done", "is-inverted", "is-failed");
    setMaskBlend(state, 0);
    setFailX(state, false);

    const duration = state.mode === "vertical" ? state.vDurationMs : state.durationMs;
    const t0 = performance.now();

    const tick = function (now) {
      const t = Math.min(1, (now - t0) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      state.progress = eased;
      paintReveal(host, eased, true);
      if (t < 1) {
        state.raf = requestAnimationFrame(tick);
      } else {
        state.raf = null;
        finishScan(host);
      }
    };

    paintReveal(host, 0, true);
    state.raf = requestAnimationFrame(tick);
  };

  const animateInvert = function (host, towardInvert) {
    const state = host._pcbdScan;
    if (!state || !state.values) return;

    cancelAnim(host);
    paintReveal(host, 1, false);
    state.progress = 1;
    state.status = towardInvert ? "inverting" : "uninverting";
    state.layer.classList.add("is-active", "is-running");
    state.layer.classList.remove("is-done", "is-failed");
    setFailX(state, false);

    const from = state.invertAmount || 0;
    const to = towardInvert ? 1 : 0;
    const duration = state.invertDurationMs;
    const t0 = performance.now();

    const tick = function (now) {
      const t = Math.min(1, (now - t0) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setMaskBlend(state, from + (to - from) * eased);
      if (t < 1) {
        state.raf = requestAnimationFrame(tick);
      } else {
        state.raf = null;
        if (towardInvert) finishInvert(host);
        else finishScan(host);
      }
    };

    state.raf = requestAnimationFrame(tick);
  };

  const startSection = function (state, index) {
    const section = state.sections[index];
    const y0 = Math.min(section.yMin, section.yMax);
    const y1 = Math.max(section.yMin, section.yMax);
    state.sectionIndex = index;
    state.contentY = { minY: y0, maxY: y1, height: y1 - y0 };
    state.axis = "x";
    state.values = section.values;
    buildMasks(state);
    setMaskBlend(state, 0);
  };

  const sectionYRange = function (section) {
    const y0 = Math.min(section.yMin, section.yMax);
    const y1 = Math.max(section.yMin, section.yMax);
    return { minY: y0, maxY: y1, height: y1 - y0 };
  };

  const unionSectionY = function (sections) {
    let yMin = Infinity;
    let yMax = -Infinity;
    sections.forEach(function (section) {
      const y = sectionYRange(section);
      yMin = Math.min(yMin, y.minY);
      yMax = Math.max(yMax, y.maxY);
    });
    return { minY: yMin, maxY: yMax, height: Math.max(0, yMax - yMin) };
  };

  const buildParallelSectionMasks = function (state) {
    clearCommitted(state);
    clearGroup(state.maskDensity);
    clearGroup(state.maskInvert);
    state.axis = "x";
    state.contentY = unionSectionY(state.sections);
    const mapFn = opacityMapFor(state);
    state.sections.forEach(function (section) {
      fillMaskGroup(state.maskDensity, section.values, mapFn, state, {
        append: true,
        contentY: sectionYRange(section)
      });
    });
    setMaskBlend(state, 0);
  };

  const animateSectional = function (host) {
    const state = host._pcbdScan;
    if (!state || !state.sections || !state.sections.length) return;

    if (state.sParallel) {
      animateSectionalParallel(host);
      return;
    }

    cancelAnim(host);
    clearCommitted(state);
    setBreakArrows(state, false);
    state.status = "running";
    state.mode = "sectional";
    state.layer.classList.add("is-active", "is-running");
    state.layer.classList.remove("is-done", "is-inverted", "is-failed", "is-arrows");
    setFailX(state, false);

    const duration = state.sDurationMs;
    let sectionIndex = 0;

    const runSection = function () {
      startSection(state, sectionIndex);
      paintReveal(host, 0, true);
      const t0 = performance.now();

      const tick = function (now) {
        const t = Math.min(1, (now - t0) / duration);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        state.progress = eased;
        paintReveal(host, eased, true);
        if (t < 1) {
          state.raf = requestAnimationFrame(tick);
          return;
        }
        state.raf = null;
        // Commit this band, hide active (committed holds it), advance
        paintReveal(host, 1, false);
        commitActiveDensity(state);
        clearGroup(state.maskDensity);
        clearGroup(state.maskInvert);
        sectionIndex += 1;
        if (sectionIndex < state.sections.length) {
          runSection();
        } else {
          finishSectional(host);
        }
      };

      state.raf = requestAnimationFrame(tick);
    };

    runSection();
  };

  const animateSectionalParallel = function (host) {
    const state = host._pcbdScan;
    if (!state || !state.sections || !state.sections.length) return;

    cancelAnim(host);
    setBreakArrows(state, false);
    state.status = "running";
    state.mode = "sectional";
    state.layer.classList.add("is-active", "is-running");
    state.layer.classList.remove("is-done", "is-inverted", "is-failed", "is-arrows");
    setFailX(state, false);
    buildParallelSectionMasks(state);

    const duration = state.sDurationMs;
    const t0 = performance.now();

    const tick = function (now) {
      const t = Math.min(1, (now - t0) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      state.progress = eased;
      paintReveal(host, eased, true);
      if (t < 1) {
        state.raf = requestAnimationFrame(tick);
        return;
      }
      state.raf = null;
      finishSectional(host);
    };

    paintReveal(host, 0, true);
    state.raf = requestAnimationFrame(tick);
  };

  const finishSectional = function (host) {
    const state = host._pcbdScan;
    if (!state) return;
    cancelAnim(host);
    setBreakArrows(state, false);
    // Ensure every section is committed at full reveal
    if (state.sections && state.committed) {
      clearCommitted(state);
      state.sections.forEach(function (section) {
        const y0 = Math.min(section.yMin, section.yMax);
        const y1 = Math.max(section.yMin, section.yMax);
        state.contentY = { minY: y0, maxY: y1, height: y1 - y0 };
        state.axis = "x";
        state.values = section.values;
        buildMasks(state);
        commitActiveDensity(state);
      });
      clearGroup(state.maskDensity);
      clearGroup(state.maskInvert);
    }
    state.progress = 1;
    state.status = "done";
    state.mode = "sectional";
    state.layer.classList.add("is-active", "is-done");
    state.layer.classList.remove("is-running");
    state.head.setAttribute("opacity", "0");
    // Collapse active clip so only committed shows
    state.clipRect.setAttribute("width", "0");
    state.clipRect.setAttribute("height", "0");
  };

  const loadPrimary = function (state) {
    return loadJson(state.jsonUrl).then(function (data) {
      const values = data[state.key];
      if (!values || !values.length) {
        throw new Error("No PCBD series for key: " + state.key);
      }
      state.contentY = {
        minY: state.baseContentY.minY,
        maxY: state.baseContentY.maxY,
        height: state.baseContentY.height
      };
      applySeries(state, values, state.primaryAxis);
      state.mode = "primary";
      return state;
    });
  };

  const loadVertical = function (state) {
    return loadJson(state.vJsonUrl).then(function (data) {
      const key = state.vKey || state.key;
      const values = data[key];
      if (!values || !values.length) {
        throw new Error("No PCBD row series for key: " + key);
      }
      state.contentY = {
        minY: state.baseContentY.minY,
        maxY: state.baseContentY.maxY,
        height: state.baseContentY.height
      };
      applySeries(state, values, "y");
      state.mode = "vertical";
      return state;
    });
  };

  const loadSectional = function (state) {
    return loadJson(state.sJsonUrl).then(function (data) {
      const key = state.sKey || state.key;
      const raw = data[key];
      if (!raw || !raw.length) {
        throw new Error("No PCBD sectional series for key: " + key);
      }
      state.sections = raw.map(function (entry) {
        const yRange = entry[0];
        const values = entry[1];
        return {
          yMin: Number(yRange[0]),
          yMax: Number(yRange[1]),
          values: values
        };
      });
      state.mode = "sectional";
      clearCommitted(state);
      return state;
    });
  };

  const ensureReady = function (host) {
    if (host._pcbdScan && host._pcbdScan.ready) {
      return Promise.resolve(host._pcbdScan);
    }

    const key = host.getAttribute("data-pcbd-scan-key");
    const jsonUrl = host.getAttribute("data-pcbd-scan-json") || DEFAULT_JSON;
    const durationMs = parseInt(host.getAttribute("data-pcbd-scan-duration"), 10) || DEFAULT_DURATION_MS;
    const vDurationMs = parseInt(host.getAttribute("data-pcbd-scan-v-duration"), 10) || durationMs;
    const sDurationMs = parseInt(host.getAttribute("data-pcbd-scan-s-duration"), 10) || durationMs;
    const invertDurationMs =
      parseInt(host.getAttribute("data-pcbd-scan-invert-duration"), 10) || DEFAULT_INVERT_DURATION_MS;
    const rgb = host.getAttribute("data-pcbd-scan-rgb") || DEFAULT_RGB;
    const primaryAxis = (host.getAttribute("data-pcbd-scan-axis") || "x").toLowerCase() === "y" ? "y" : "x";
    const opacityRaw = (host.getAttribute("data-pcbd-scan-opacity") || "").toLowerCase();
    const opacityMode =
      opacityRaw === "linear" || opacityRaw === "boost" ? opacityRaw : "piecewise";
    const vJsonUrl = host.getAttribute("data-pcbd-scan-v-json") || "assets/pcbd/pcbd_row.json";
    const vKey = host.getAttribute("data-pcbd-scan-v-key") || key;
    const sJsonUrl = host.getAttribute("data-pcbd-scan-s-json") || "assets/pcbd/pcbd_sectional.json";
    const sKey = host.getAttribute("data-pcbd-scan-s-key") || key;
    const sParallel =
      (host.getAttribute("data-pcbd-scan-s-parallel") || "").toLowerCase() === "true";

    if (!key) return Promise.reject(new Error("pcbd-scan-host missing data-pcbd-scan-key"));

    const layer = ensureLayer(host);
    const parts = layer._pcbdParts;

    host._pcbdScan = {
      host: host,
      key: key,
      jsonUrl: jsonUrl,
      vJsonUrl: vJsonUrl,
      vKey: vKey,
      sJsonUrl: sJsonUrl,
      sKey: sKey,
      sParallel: sParallel,
      primaryAxis: primaryAxis,
      axis: primaryAxis,
      opacityMode: opacityMode,
      durationMs: durationMs,
      vDurationMs: vDurationMs,
      sDurationMs: sDurationMs,
      invertDurationMs: invertDurationMs,
      rgb: rgb,
      layer: layer,
      svg: parts.svg,
      committed: parts.committed,
      masks: parts.masks,
      maskDensity: parts.maskDensity,
      maskInvert: parts.maskInvert,
      clipRect: parts.clipRect,
      head: parts.head,
      failX: parts.failX,
      arrows: parts.arrows,
      viewBox: parts.viewBox,
      baseContentY: parts.baseContentY,
      contentY: parts.contentY,
      contentX: parts.contentX,
      values: null,
      sections: null,
      sectionIndex: 0,
      ready: false,
      status: "idle",
      progress: 0,
      invertAmount: 0,
      inverted: false,
      failVisible: false,
      mode: "primary",
      raf: null
    };

    return loadPrimary(host._pcbdScan).then(function (state) {
      state.ready = true;
      return state;
    });
  };

  const hosts = function () {
    return Array.prototype.slice.call(
      document.querySelectorAll(".pcbd-scan-host[data-pcbd-scan-fragment]")
    );
  };

  const hostsOnSlide = function (slide) {
    if (!slide) return [];
    return Array.prototype.slice.call(
      slide.querySelectorAll(".pcbd-scan-host[data-pcbd-scan-fragment]")
    );
  };

  const isHostOnCurrentSlide = function (host) {
    if (typeof Reveal === "undefined" || !host) return false;
    const current = Reveal.getCurrentSlide();
    return !!(current && current.contains(host));
  };

  const fragmentIndexOf = function (el) {
    if (!el) return null;
    const raw = el.getAttribute("data-fragment-index");
    if (raw == null || raw === "") return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  };

  const currentFragmentIndex = function () {
    if (typeof Reveal === "undefined") return -1;
    const indices = Reveal.getIndices();
    return indices && typeof indices.f === "number" ? indices.f : -1;
  };

  const syncHostToFragment = function (host, fragmentIndex, opts) {
    opts = opts || {};
    const scanAt = parseFragmentAttr(host, "data-pcbd-scan-fragment");
    const invertAt = parseFragmentAttr(host, "data-pcbd-scan-invert-fragment");
    const failAt = parseFragmentAttr(host, "data-pcbd-scan-fail-fragment");
    const clearAt = parseFragmentAttr(host, "data-pcbd-scan-clear-fragment");
    const verticalAt = parseFragmentAttr(host, "data-pcbd-scan-v-fragment");
    const arrowsAt = parseFragmentAttr(host, "data-pcbd-scan-arrows-fragment");
    const clear2At = parseFragmentAttr(host, "data-pcbd-scan-clear2-fragment");
    const sectionalAt = parseFragmentAttr(host, "data-pcbd-scan-s-fragment");
    const clear3At = parseFragmentAttr(host, "data-pcbd-scan-clear3-fragment");
    if (scanAt == null) return;

    const abortIfLeftSlide = function () {
      if (isHostOnCurrentSlide(host)) return false;
      destroyHost(host);
      return true;
    };

    ensureReady(host)
      .then(function (state) {
        // Drop stale async work if the user left this slide mid-load.
        if (abortIfLeftSlide()) return null;

        if (fragmentIndex < scanAt) {
          clearScan(host);
          return null;
        }

        // Later phases first
        if (clear3At != null && fragmentIndex >= clear3At) {
          clearScan(host);
          return null;
        }

        if (sectionalAt != null && fragmentIndex >= sectionalAt) {
          const run = function () {
            if (abortIfLeftSlide()) return;
            setBreakArrows(state, false);
            if (fragmentIndex === sectionalAt && opts.animate) {
              animateSectional(host);
            } else {
              finishSectional(host);
            }
          };
          if (state.mode !== "sectional" || !state.sections) {
            return loadSectional(state).then(run);
          }
          run();
          return null;
        }

        if (clear2At != null && fragmentIndex >= clear2At) {
          clearScan(host);
          return null;
        }

        if (arrowsAt != null && fragmentIndex >= arrowsAt) {
          const run = function () {
            if (abortIfLeftSlide()) return;
            if (fragmentIndex === arrowsAt && opts.animate) {
              // Keep finished vertical overlay; reveal arrows
              finishScan(host);
            } else {
              finishScan(host);
            }
            setBreakArrows(state, true);
          };
          if (state.mode !== "vertical") {
            return loadVertical(state).then(run);
          }
          run();
          return null;
        }

        if (verticalAt != null && fragmentIndex >= verticalAt) {
          const run = function () {
            if (abortIfLeftSlide()) return;
            setBreakArrows(state, false);
            if (fragmentIndex === verticalAt && opts.animate) {
              animateScan(host);
            } else {
              finishScan(host);
            }
          };
          if (state.mode !== "vertical") {
            return loadVertical(state).then(run);
          }
          run();
          return null;
        }

        if (clearAt != null && fragmentIndex >= clearAt) {
          clearScan(host);
          return null;
        }

        const ensurePrimary = function () {
          if (state.mode === "primary" && state.axis === state.primaryAxis) {
            return Promise.resolve(state);
          }
          return loadPrimary(state);
        };

        return ensurePrimary().then(function () {
          if (abortIfLeftSlide()) return;

          if (failAt != null && fragmentIndex >= failAt) {
            finishFail(host);
            return;
          }

          if (invertAt != null && fragmentIndex >= invertAt) {
            if (fragmentIndex === invertAt && opts.animate) {
              animateInvert(host, true);
            } else {
              finishInvert(host);
            }
            return;
          }

          if (fragmentIndex === scanAt && opts.animate) {
            animateScan(host);
            return;
          }

          finishScan(host);
        });
      })
      .catch(function (err) {
        console.error("[pcbd-scan]", err);
      });
  };

  const syncHostsOnSlide = function (slide, opts) {
    if (!slide) return;
    const f = currentFragmentIndex();
    slide.querySelectorAll(".pcbd-scan-host[data-pcbd-scan-fragment]").forEach(function (host) {
      syncHostToFragment(host, f, opts);
    });
  };

  const syncAll = function (opts) {
    syncHostsOnSlide(
      typeof Reveal !== "undefined" ? Reveal.getCurrentSlide() : null,
      opts
    );
  };

  const triggerIndices = function (host) {
    return [
      parseFragmentAttr(host, "data-pcbd-scan-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-invert-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-fail-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-clear-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-v-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-arrows-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-clear2-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-s-fragment"),
      parseFragmentAttr(host, "data-pcbd-scan-clear3-fragment")
    ].filter(function (n) { return n != null; });
  };

  window.addEventListener("load", function () {
    if (typeof Reveal === "undefined") return;

    // Defer ensureReady (JSON + ~700 SVG rects/host) until the PCBD slide
    // is entered. syncHostsOnSlide → syncHostToFragment calls ensureReady.
    Reveal.on("ready", function () {
      const slide = Reveal.getCurrentSlide();
      if (slide && slide.querySelector(".pcbd-scan-host")) {
        syncHostsOnSlide(slide, { animate: false });
      }
    });

    Reveal.on("slidechanged", function (event) {
      const slide = event.currentSlide;
      // Tear down hosts not on the new slide (drops ~700 SVG rects/host).
      hosts().forEach(function (host) {
        if (!slide || !slide.contains(host)) destroyHost(host);
      });
      if (slide && slide.querySelector(".pcbd-scan-host")) {
        syncHostsOnSlide(slide, { animate: false });
      }
    });

    Reveal.on("fragmentshown", function (event) {
      const idx = fragmentIndexOf(event.fragment);
      if (idx == null) return;
      // Fragment indices are per-slide; never drive hosts on other slides.
      hostsOnSlide(Reveal.getCurrentSlide()).forEach(function (host) {
        const scanAt = parseFragmentAttr(host, "data-pcbd-scan-fragment");
        if (scanAt == null) return;
        const triggers = triggerIndices(host);
        if (triggers.indexOf(idx) !== -1) {
          syncHostToFragment(host, idx, { animate: true });
        } else if (idx > scanAt) {
          syncHostToFragment(host, idx, { animate: false });
        }
      });
    });

    Reveal.on("fragmenthidden", function (event) {
      const idx = fragmentIndexOf(event.fragment);
      if (idx == null) return;
      const current = currentFragmentIndex();
      hostsOnSlide(Reveal.getCurrentSlide()).forEach(function (host) {
        const scanAt = parseFragmentAttr(host, "data-pcbd-scan-fragment");
        if (scanAt == null) return;
        const triggers = triggerIndices(host);
        if (triggers.indexOf(idx) === -1 && idx !== scanAt) return;
        const animateAt = [
          scanAt,
          parseFragmentAttr(host, "data-pcbd-scan-v-fragment"),
          parseFragmentAttr(host, "data-pcbd-scan-s-fragment")
        ];
        syncHostToFragment(host, current, {
          animate: animateAt.indexOf(current) !== -1
        });
      });
    });
  });

  window.PcbdScan = {
    mapOpacity: mapOpacity,
    play: function (host) {
      return ensureReady(host).then(function () {
        animateScan(host);
      });
    },
    invert: function (host) {
      return ensureReady(host).then(function () {
        animateInvert(host, true);
      });
    },
    finish: finishScan,
    finishInvert: finishInvert,
    finishFail: finishFail,
    finishSectional: finishSectional,
    clear: clearScan,
    destroy: destroyHost,
    sync: syncAll
  };
})();
