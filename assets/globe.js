"use strict";

class CelestialGlobe {
  constructor(stageEl, features, callbacks) {
    this.stage = stageEl;
    this.features = features;
    this.cb = callbacks || {};
    this.sky = stageEl.querySelector("#sky");
    this.earth = stageEl.querySelector("#earth");
    this.overlay = stageEl.querySelector("#overlay");
    this.ctx = this.overlay.getContext("2d");
    this.gl = this.earth.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false });

    this.rotate = [48, -22, 0];
    this.scale = 1.0;
    this.mode = "satellite";
    this.spinning = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.layers = { arcs: true, countries: true, homes: true };

    this.state = {
      visitedSet: new Set(),
      newSet: new Set(),
      flights: [],
      airports: {},
      activeAirports: [],
      homeMarkers: [],
      overland: [],
      highlightRoute: null,
      selectedCountryId: null,
      playHeadMs: null, // Chronological date playhead for animated flight entry
    };

    this.projection = d3.geoOrthographic().rotate(this.rotate).precision(0.45);
    this.path = d3.geoPath(this.projection, this.ctx);
    this.grid = d3.geoGraticule10();

    this.pointers = new Map();
    this.anim = null;
    this.request = 0;
    this.visible = true;
    this.lastFrame = 0;
    this.pulsePhase = 0;
    this.palette = {
      sky0: "#162433", sky1: "#0d1620", sky2: "#070c12",
      intlRgb: "205, 138, 68", domRgb: "132, 174, 212",
      visSatFill: "rgba(74, 152, 132, 0.24)", visSatStroke: "rgba(126, 194, 176, 0.50)",
      mapVis: "#2a6456", mapOcean0: "#203347", mapOcean1: "#101c29",
    };

    if (this.gl) this.initWebGL();
    this.paint = this.paint.bind(this);
    new ResizeObserver(() => this.resize()).observe(stageEl);
    this.bindEvents();
  }

  schedule() {
    if (this.visible && !this.request) {
      this.request = requestAnimationFrame(this.paint);
    }
  }

  setPalette(pal) {
    if (!pal) return;
    this.palette = { ...this.palette, ...pal };
    if (this.width && this.height) this.drawSky();
    this.schedule();
  }

  drawSky() {
    const p = this.palette;
    const ctx = this.sky.getContext("2d");
    ctx.setTransform(this.sky.width / this.width, 0, 0, this.sky.height / this.height, 0, 0);
    const space = ctx.createRadialGradient(
      this.width * 0.5, this.height * 0.46, 0,
      this.width * 0.5, this.height * 0.46, Math.max(this.width, this.height) * 0.62
    );
    space.addColorStop(0, p.sky0);
    space.addColorStop(0.6, p.sky1);
    space.addColorStop(1, p.sky2);
    ctx.fillStyle = space;
    ctx.fillRect(0, 0, this.width, this.height);

    let seed = 561;
    const rnd = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    const count = Math.min(Math.round((this.width * this.height) / 1350), 480);
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.arc(rnd() * this.width, rnd() * this.height, rnd() * 0.82 + 0.16, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(209,231,255,${rnd() * 0.48 + 0.08})`;
      ctx.fill();
    }
  }

  resize() {
    const rect = this.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (const c of [this.sky, this.overlay]) {
      c.width = Math.round(this.width * this.dpr);
      c.height = Math.round(this.height * this.dpr);
    }
    this.earthDpr = Math.min(this.dpr, 1.4);
    this.earth.width = Math.round(this.width * this.earthDpr);
    this.earth.height = Math.round(this.height * this.earthDpr);

    this.drawSky();
    this.schedule();
  }

  initWebGL() {
    const gl = this.gl;
    const vs = `attribute vec2 pos; void main() { gl_Position = vec4(pos, 0., 1.); }`;
    const fs = `precision highp float;
      uniform vec2 size;
      uniform vec2 radius;
      uniform vec3 east, north, middle;
      uniform sampler2D world;
      void main() {
        vec2 p = (gl_FragCoord.xy - size * 0.5) / radius;
        float r = length(p);
        if (r > 1.060) discard;
        if (r > 1.0) {
          float air = pow(max(0.0, 1.0 - (r - 1.0) / 0.060), 3.0);
          gl_FragColor = vec4(0.20, 0.50, 0.96, 0.48 * air);
          return;
        }
        float z = sqrt(max(0.0, 1.0 - dot(p, p)));
        vec3 n = east * p.x + north * p.y + middle * z;
        float lon = atan(n.y, n.x);
        float lat = asin(clamp(n.z, -1.0, 1.0));
        vec3 tex = texture2D(world, vec2(lon / 6.283185307 + 0.5, 0.5 - lat / 3.141592654)).rgb;
        float lit = smoothstep(-0.3, 0.8, dot(vec3(p, z), normalize(vec3(-0.5, 0.72, 0.6))));
        vec3 rgb = tex * (0.62 + 0.47 * lit) + vec3(0.022, 0.035, 0.06);
        float edge = pow(1.0 - z, 4.0);
        rgb = mix(rgb, vec3(0.26, 0.55, 1.0), edge * 0.48);
        gl_FragColor = vec4(rgb, 1.0);
      }`;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };

    try {
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "pos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.uniforms = Object.fromEntries(
        ["size", "radius", "east", "north", "middle"].map(k => [k, gl.getUniformLocation(prog, k)])
      );

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const img = new Image();
      img.onload = () => {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.texReady = true;
        this.schedule();
      };
      img.src = "assets/satellite.jpg";
    } catch (err) {
      console.error("WebGL init error:", err);
    }
  }

  setState(next) {
    const flightsChanged = next.flights && next.flights !== this.state.flights;
    Object.assign(this.state, next);
    if (flightsChanged || !this.arcCache) this.buildArcCache();
    this.schedule();
  }

  setMode(mode) { this.mode = mode; this.schedule(); }
  setLayer(key, val) { this.layers[key] = val; this.schedule(); }
  setSpinning(val) { this.spinning = val; this.lastFrame = 0; if (val) this.schedule(); }
  zoom(mult) { this.scale = Math.min(4.2, Math.max(0.75, this.scale * mult)); this.schedule(); }

  flyTo(lon, lat, targetScale) {
    const startRot = [...this.rotate];
    let targetLon = -lon;
    let deltaLon = ((targetLon - startRot[0] + 540) % 360) - 180;
    const endRot = [startRot[0] + deltaLon, Math.max(-75, Math.min(75, -lat)), 0];
    const startScale = this.scale;
    const endScale = targetScale || this.scale;
    this.spinning = false;
    if (this.cb.onSpinChange) this.cb.onSpinChange(false);
    this.anim = { start: performance.now(), dur: 820, startRot, endRot, startScale, endScale };
    this.schedule();
  }

  buildArcCache() {
    const aps = this.state.airports || {};
    const corridors = new Map();
    for (const fl of this.state.flights || []) {
      const [dtStr, yr, fCode, tCode, mi, intl, booked] = fl;
      if (fCode === tCode || mi === 0) continue;
      const a1 = aps[fCode];
      const a2 = aps[tCode];
      if (!a1 || !a2) continue;
      const ms = Date.parse(dtStr + "T12:00:00Z");
      const key = fCode < tCode ? `${fCode}_${tCode}` : `${tCode}_${fCode}`;
      const existing = corridors.get(key);
      if (existing) {
        existing.count += 1;
        if (ms > existing.lastMs) existing.lastMs = ms;
        if (ms < existing.firstMs) existing.firstMs = ms;
        if (booked) existing.booked = true;
      } else {
        const interp = d3.geoInterpolate([a1.lon, a1.lat], [a2.lon, a2.lat]);
        const steps = Math.max(16, Math.min(40, Math.round(mi / 250)));
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const [lo, la] = interp(t);
          const lift = Math.sin(Math.PI * t) * Math.min(0.16, 0.02 + (mi / 9200) * 0.13);
          pts.push([lo, la, lift]);
        }
        corridors.set(key, {
          key, from: fCode, to: tCode, count: 1, miles: mi,
          intl: !!intl, booked: !!booked, pts,
          firstMs: ms, lastMs: ms,
          phaseOffset: (corridors.size * 0.173) % 1,
        });
      }
    }
    this.arcCache = [...corridors.values()];

    this.overlandCache = (this.state.overland || []).map(route => {
      const dense = [];
      for (let i = 0; i < route.coords.length - 1; i++) {
        const interp = d3.geoInterpolate(route.coords[i], route.coords[i + 1]);
        for (let s = 0; s < 8; s++) dense.push(interp(s / 8));
      }
      dense.push(route.coords[route.coords.length - 1]);
      return { ...route, dense };
    });
  }

  project3D(lon, lat, lift, center, radius) {
    const lam = (lon + this.rotate[0]) * Math.PI / 180;
    const phi = lat * Math.PI / 180;
    const phi0 = -this.rotate[1] * Math.PI / 180;
    const cosPhi = Math.cos(phi), sinPhi = Math.sin(phi);
    const cosPhi0 = Math.cos(phi0), sinPhi0 = Math.sin(phi0);
    const cosLam = Math.cos(lam), sinLam = Math.sin(lam);
    const z = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosLam;
    const minZ = lift > 0 ? -Math.sqrt(Math.max(0, 1 - 1 / ((1 + lift) * (1 + lift)))) : 0.0;
    if (z < minZ - 0.015) return null;
    const r = radius * (1 + lift);
    const x = center[0] + r * cosPhi * sinLam;
    const y = center[1] - r * (cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosLam);
    return [x, y, z];
  }

  drawEarthGL(radius) {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return false;
    gl.viewport(0, 0, this.earth.width, this.earth.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.texReady || this.mode !== "satellite") return false;

    const p = -this.rotate[1] * Math.PI / 180;
    const t = -this.rotate[0] * Math.PI / 180;
    const s = Math.sin(t), c = Math.cos(t), sp = Math.sin(p), cp = Math.cos(p);
    const u = this.uniforms;
    const cx = this.center[0] * (this.earth.width / this.width);
    const cy = (this.height - this.center[1]) * (this.earth.height / this.height);
    gl.uniform2f(u.size, cx * 2, cy * 2);
    gl.uniform2f(u.radius, radius * this.earth.width / this.width, radius * this.earth.height / this.height);
    gl.uniform3f(u.east, -s, c, 0);
    gl.uniform3f(u.north, -sp * c, -sp * s, cp);
    gl.uniform3f(u.middle, cp * c, cp * s, sp);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  paint(now) {
    this.request = 0;
    if (!this.visible || !this.width) return;

    const dt = this.lastFrame ? Math.min(now - this.lastFrame, 50) : 16;
    this.lastFrame = now;
    this.pulsePhase = (this.pulsePhase + dt * 0.00012) % 1;

    let keepAnimating = false;
    if (this.anim) {
      const t = Math.min(1, (now - this.anim.start) / this.anim.dur);
      const ease = 1 - Math.pow(1 - t, 3);
      this.rotate[0] = this.anim.startRot[0] + (this.anim.endRot[0] - this.anim.startRot[0]) * ease;
      this.rotate[1] = this.anim.startRot[1] + (this.anim.endRot[1] - this.anim.startRot[1]) * ease;
      this.scale = this.anim.startScale + (this.anim.endScale - this.anim.startScale) * ease;
      if (t >= 1) this.anim = null;
      else keepAnimating = true;
    } else if (this.spinning && !this.pointers.size) {
      // Calm, slower rotation
      this.rotate[0] = (this.rotate[0] + dt * 0.0020) % 360;
      keepAnimating = true;
    }

    if (this.state.playHeadMs) keepAnimating = true;

    const topOffset = this.width < 640 ? 82 : 0;
    const availH = this.height - topOffset;
    const baseR = Math.min(this.width * 0.43, availH * 0.43);
    const radius = baseR * this.scale;
    const center = [this.width / 2, topOffset + availH / 2];
    this.radius = radius;
    this.center = center;

    this.projection.translate(center).scale(radius).rotate(this.rotate);

    const isSat = this.drawEarthGL(radius);
    const ctx = this.ctx;
    ctx.setTransform(this.overlay.width / this.width, 0, 0, this.overlay.height / this.height, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Atlas Map ocean sphere (Awayward archival navy)
    if (!isSat) {
      const water = ctx.createRadialGradient(
        center[0] - radius * 0.27, center[1] - radius * 0.37, radius * 0.08,
        center[0], center[1], radius
      );
      water.addColorStop(0, this.palette.mapOcean0);
      water.addColorStop(1, this.palette.mapOcean1);
      ctx.beginPath();
      ctx.arc(center[0], center[1], radius, 0, Math.PI * 2);
      ctx.fillStyle = water;
      ctx.fill();
      ctx.strokeStyle = "#4870a4";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      this.path(this.grid);
      ctx.strokeStyle = "rgba(116, 150, 192, 0.18)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // Countries layer (restrained Awayward tones)
    const visited = this.state.visitedSet;
    const newSet = this.state.newSet;
    const selId = this.state.selectedCountryId;

    if (!isSat || this.layers.countries) {
      for (const feat of this.features) {
        const id = feat.properties.id;
        const isVis = visited && visited.has(id);
        const isNew = newSet && newSet.has(id);
        const isSel = selId === id;

        if (isSat && !isVis && !isSel) {
          ctx.beginPath();
          this.path(feat);
          ctx.fillStyle = "rgba(6, 12, 22, 0.34)";
          ctx.fill();
          ctx.strokeStyle = "rgba(164, 186, 212, 0.14)";
          ctx.lineWidth = 0.45;
          ctx.stroke();
          continue;
        }

        ctx.beginPath();
        this.path(feat);
        if (isSat) {
          ctx.fillStyle = isSel
            ? "rgba(224, 178, 99, 0.56)"
            : isNew
            ? "rgba(217, 110, 70, 0.38)"
            : this.palette.visSatFill;
          ctx.fill();
          ctx.strokeStyle = isSel
            ? "#f2cf88"
            : isNew
            ? "rgba(235, 142, 102, 0.85)"
            : this.palette.visSatStroke;
          ctx.lineWidth = isSel ? 1.4 : 0.65;
          ctx.stroke();
        } else {
          ctx.fillStyle = isSel
            ? "#d9a24c"
            : isNew
            ? "#c45835"
            : isVis
            ? this.palette.mapVis
            : "#162336";
          ctx.fill();
          ctx.strokeStyle = isSel
            ? "#faeccd"
            : isVis
            ? "rgba(154, 214, 196, 0.45)"
            : "rgba(96, 118, 148, 0.24)";
          ctx.lineWidth = isSel ? 1.3 : 0.55;
          ctx.stroke();
        }
      }
    }

    // Overland line (e.g. 2026 London to Tbilisi)
    if (this.layers.arcs && this.overlandCache && this.overlandCache.length) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "#d9b478";
      for (const route of this.overlandCache) {
        ctx.beginPath();
        let started = false;
        for (const [lo, la] of route.dense) {
          const p = this.project3D(lo, la, 0.007, center, radius);
          if (!p) { started = false; continue; }
          if (!started) { ctx.moveTo(p[0], p[1]); started = true; }
          else ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3D Elevated Great-Circle Flight Arcs (with progressive playback reveal)
    if (this.layers.arcs && this.arcCache && this.arcCache.length) {
      const hl = this.state.highlightRoute;
      const playMs = this.state.playHeadMs;
      const many = this.arcCache.length > 90;

      ctx.save();
      ctx.lineCap = "round";

      for (const arc of this.arcCache) {
        const isHL = hl && ((hl.from === arc.from && hl.to === arc.to) || (hl.from === arc.to && hl.to === arc.from));
        // During chronological playback, smoothly draw newly arrived legs over a 28-day simulated window
        let drawFrac = 1;
        let isFresh = false;
        if (playMs !== null) {
          const ageDays = (playMs - arc.lastMs) / 86400000;
          if (ageDays < 0 && (playMs - arc.firstMs) < 0) continue;
          if (ageDays >= 0 && ageDays < 28) {
            isFresh = true;
            drawFrac = Math.min(1, Math.max(0.08, ageDays / 14));
          }
        }

        const limitIdx = Math.max(1, Math.floor((arc.pts.length - 1) * drawFrac));
        const baseAlpha = isHL
          ? 0.96
          : isFresh
          ? 0.95
          : many
          ? Math.min(0.65, 0.22 + Math.log2(arc.count + 1) * 0.13)
          : Math.min(0.84, 0.46 + Math.log2(arc.count + 1) * 0.15);

        ctx.beginPath();
        let started = false;
        let lastVisible = null;
        let countVis = 0;
        for (let i = 0; i <= limitIdx; i++) {
          const [lo, la, lift] = arc.pts[i];
          const p = this.project3D(lo, la, lift, center, radius);
          if (!p) { started = false; continue; }
          lastVisible = p;
          countVis++;
          if (!started) { ctx.moveTo(p[0], p[1]); started = true; }
          else ctx.lineTo(p[0], p[1]);
        }
        if (countVis < 2) continue;

        if (arc.booked) {
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = `rgba(207, 160, 94, ${baseAlpha})`;
          ctx.lineWidth = isHL ? 2.8 : 1.5;
        } else if (isHL || isFresh) {
          ctx.setLineDash([]);
          ctx.strokeStyle = isHL ? "#e8c284" : "#f0a97e";
          ctx.lineWidth = isHL ? 2.8 : 2.2;
        } else if (arc.intl) {
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(${this.palette.intlRgb}, ${baseAlpha})`;
          ctx.lineWidth = Math.min(2.2, 0.8 + Math.log2(arc.count + 1) * 0.36);
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(${this.palette.domRgb}, ${baseAlpha * 0.9})`;
          ctx.lineWidth = Math.min(2.1, 0.8 + Math.log2(arc.count + 1) * 0.34);
        }
        ctx.stroke();

        // Active flight head dot during chronological playback
        if (isFresh && lastVisible && lastVisible[2] > 0.02) {
          ctx.beginPath();
          ctx.arc(lastVisible[0], lastVisible[1], 3.0, 0, Math.PI * 2);
          ctx.fillStyle = "#fff1e6";
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Airport nodes & Home Base Beacons
    this.hitMarkers = [];
    const origin = this.projection.invert(center);

    if (this.layers.arcs && this.state.activeAirports) {
      for (const ap of this.state.activeAirports) {
        if (d3.geoDistance(origin, [ap.lon, ap.lat]) >= Math.PI / 2 - 0.02) continue;
        const xy = this.projection([ap.lon, ap.lat]);
        if (!xy) continue;
        const r = Math.min(5.2, 1.8 + Math.log2(ap.yearCount + 1) * 0.72);
        ctx.beginPath();
        ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
        ctx.fillStyle = ap.yearCount >= 12 ? "#d9b478" : "#dce6f2";
        ctx.fill();
        ctx.strokeStyle = "rgba(5, 11, 22, 0.85)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        this.hitMarkers.push({ kind: "airport", x: xy[0], y: xy[1], r: Math.max(9, r + 4), data: ap });
      }
    }

    if (this.layers.homes && this.state.homeMarkers) {
      for (const hm of this.state.homeMarkers) {
        if (d3.geoDistance(origin, [hm.lon, hm.lat]) >= Math.PI / 2 - 0.03) continue;
        const xy = this.projection([hm.lon, hm.lat]);
        if (!xy) continue;

        ctx.beginPath();
        ctx.arc(xy[0], xy[1], 4.4, 0, Math.PI * 2);
        ctx.fillStyle = "#e0b263";
        ctx.fill();
        ctx.strokeStyle = "#080f1c";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        if (hm.hideWhenWide && this.scale < 1.55) {
          this.hitMarkers.push({ kind: "home", x: xy[0], y: xy[1], r: 14, data: hm });
          continue;
        }
        const rawLabel = (this.width < 520 && hm.label === "SF / Stanford") ? "SF" : (hm.label || hm.short);
        let dx = hm.dx !== undefined ? hm.dx : 9;
        let dy = hm.dy !== undefined ? hm.dy : 0;
        let align = hm.align || "left";
        if (align === "right" && xy[0] < 72) {
          align = "left"; dx = 9; dy = 11;
        }
        ctx.font = "500 11px Poppins, sans-serif";
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(5, 10, 19, 0.92)";
        ctx.strokeText(rawLabel, xy[0] + dx, xy[1] + dy);
        ctx.fillStyle = "#e6eef8";
        ctx.fillText(rawLabel, xy[0] + dx, xy[1] + dy);

        this.hitMarkers.push({ kind: "home", x: xy[0], y: xy[1], r: 14, data: hm });
      }
    }

    if (keepAnimating) this.schedule();
  }

  pickAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const m of this.hitMarkers || []) {
      const d = Math.hypot(x - m.x, y - m.y);
      if (d <= m.r && d < bestDist) { best = m; bestDist = d; }
    }
    if (best) return best;
    if (!this.center || Math.hypot(x - this.center[0], y - this.center[1]) > this.radius) return null;
    const pt = this.projection.invert([x, y]);
    if (!pt) return null;
    const feat = this.features.find(f => d3.geoContains(f, pt));
    if (feat) return { kind: "country", data: feat.properties };
    return null;
  }

  bindEvents() {
    const el = this.overlay;
    el.addEventListener("pointerdown", e => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      this.anim = null;
      if (this.pointers.size === 1) this.downPos = [e.offsetX, e.offsetY];
      else this.downPos = null;
    });

    el.addEventListener("pointermove", e => {
      const prev = this.pointers.get(e.pointerId);
      if (prev) {
        const next = [e.offsetX, e.offsetY];
        if (this.pointers.size === 2) {
          const other = [...this.pointers].find(([id]) => id !== e.pointerId)[1];
          const b = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
          const a = Math.hypot(next[0] - other[0], next[1] - other[1]);
          if (b > 6) this.zoom(a / b);
        } else if (!this.downPos || Math.hypot(next[0] - this.downPos[0], next[1] - this.downPos[1]) > 4) {
          const sens = 56 / (this.radius || 200);
          this.rotate[0] += (next[0] - prev[0]) * sens;
          this.rotate[1] = Math.max(-84, Math.min(84, this.rotate[1] - (next[1] - prev[1]) * sens));
          this.downPos = null;
          if (this.spinning) {
            this.spinning = false;
            if (this.cb.onSpinChange) this.cb.onSpinChange(false);
          }
        }
        this.pointers.set(e.pointerId, next);
        this.schedule();
      } else if (e.pointerType === "mouse") {
        const hit = this.pickAt(e.offsetX, e.offsetY);
        if (this.cb.onHover) this.cb.onHover(hit, e.offsetX, e.offsetY);
      }
    });

    const release = e => {
      this.pointers.delete(e.pointerId);
      if (!this.pointers.size && this.downPos && e.type === "pointerup") {
        const hit = this.pickAt(e.offsetX, e.offsetY);
        if (this.cb.onSelect) this.cb.onSelect(hit);
      }
      this.downPos = null;
      this.schedule();
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("pointerleave", () => {
      if (this.cb.onHover) this.cb.onHover(null, 0, 0);
    });
    el.addEventListener("wheel", e => {
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) < 40) {
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
      }
    }, { passive: false });
  }
}
