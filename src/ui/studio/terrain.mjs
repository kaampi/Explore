/* global Path2D */
/* Each renderer owns one tile at a time. Every sample and sprite is anchored in
   world coordinates. No input depends on tile order or on the worker count. */
export function terrainRenderer(canvas) {
  const tau = Math.PI * 2,
    clamp = (t) => Math.max(0, Math.min(1, t));
  function ramp(t) {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  }
  function hash(x, y) {
    let h = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x51633e2d);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function randomSource(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function noise(x, y, size) {
    x /= size;
    y /= size;
    const i = Math.floor(x),
      j = Math.floor(y),
      u = ramp(x - i),
      v = ramp(y - j);
    return (
      ((1 - u) * hash(i, j) + u * hash(i + 1, j)) * (1 - v) +
      ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j + 1)) * v -
      0.5
    );
  }
  function oval(x, y, a, b, w, h, k = 0) {
    const u = (x - a) / w,
      v = (y - b + (x - a) * k) / h;
    return u * u + v * v;
  }
  function hill(d) {
    return d >= 1 ? 0 : (1 - d) ** 2;
  }
  function line(c, d, stroke, w, fill) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke(p);
    }
    return p;
  }
  function disk(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  // Adapted from Explore's woodlandArt. Stamp once per species and variation.
  function crown(index, shrub, climate) {
    const rand = randomSource(6793 + index * 149);
    const sprite = canvas(192, 192);
    sprite.width = sprite.height = 192;
    const ctx = sprite.getContext("2d");
    ctx.scale(3, 3);
    ctx.translate(28, 28);
    ctx.lineJoin = ctx.lineCap = "round";
    const hue = shrub ? 90 + rand() * 26 : 55 + rand() * 29;
    const tint = rand() * 12;
    const winter = climate === "snow",
      dry = climate === "sand";
    const ink = winter ? "#2d4245" : "#343825";
    const wash = (light) =>
      winter
        ? `hsl(${170 + index} 17% ${light + tint - 9}%)`
        : dry
          ? `hsl(${hue - 8} 28% ${light + tint}%)`
          : `hsl(${hue} 34% ${light + tint}%)`;
    function tuft(x, y, r, lobes) {
      const path = new Path2D();
      const phase = rand() * 6;
      const step = (Math.PI * 2) / lobes;
      for (let i = 0; i < lobes; i++) {
        const t = phase + i * step;
        const radius = r * (1 + 0.09 * Math.sin(t * 3) + 0.06 * Math.sin(t * 5));
        const px = x + Math.cos(t) * radius,
          py = y + Math.sin(t) * radius;
        if (i === 0) path.moveTo(px, py);
        const mid = t + step / 2;
        const crest = radius + r * step * (0.46 + rand() * 0.43);
        const end = t + step;
        const next = r * (1 + 0.09 * Math.sin(end * 3) + 0.06 * Math.sin(end * 5));
        path.quadraticCurveTo(
          x + Math.cos(mid) * crest,
          y + Math.sin(mid) * crest,
          x + Math.cos(end) * next,
          y + Math.sin(end) * next,
        );
      }
      path.closePath();
      return path;
    }
    if (shrub) {
      ctx.rotate((rand() - 0.5) * 1.6);
      ctx.scale(1, 0.82);
    }
    const silhouette = tuft(0, 0, 20, shrub ? 14 : 26);
    ctx.save();
    ctx.translate(shrub ? 4 : 9, shrub ? 5 : 11);
    ctx.fillStyle = winter ? "#526a8d58" : "rgba(62,51,28,.32)";
    ctx.fill(silhouette);
    ctx.restore();
    ctx.fillStyle = wash(25);
    ctx.fill(silhouette);
    ctx.strokeStyle = ink;
    ctx.lineWidth = shrub ? 2 : 1.35;
    ctx.stroke(silhouette);
    ctx.clip(silhouette);
    // Clusters on the north-west side catch the light. Leave broken hatching in the shade.
    for (let i = 0; i < (shrub ? 6 : 12); i++) {
      const angle = i * 2.4 + index;
      const distance = shrub ? (i < 5 ? 12 : 1) : i < 8 ? 15 : i < 11 ? 7 : 2;
      const x = Math.cos(angle) * distance - 1.6,
        y = Math.sin(angle) * distance - 2;
      const r = (shrub ? 9 : 6) + rand() * 3.5;
      const cluster = tuft(x, y, r, shrub ? 7 : 12);
      ctx.fillStyle = wash(39 + (i >= 8 ? 6 : 0) - (x + y) * 0.43);
      ctx.fill(cluster);
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = "rgba(35,42,24,.87)";
      ctx.stroke(cluster);
      ctx.save();
      ctx.clip(cluster);
      for (let k = 0; k < 16; k++) {
        const u = (rand() - 0.5) * 2 * r,
          v = (rand() - 0.5) * 2 * r;
        ctx.strokeStyle = u + v > 1 ? "rgba(45,48,20,.62)" : "rgba(244,230,151,.55)";
        ctx.lineWidth = rand() + 0.42;
        ctx.beginPath();
        ctx.moveTo(x + u, y + v);
        ctx.quadraticCurveTo(x + u - 0.6, y + v - 1.7, x + u + 1.6, y + v - 1.9);
        ctx.stroke();
      }
      if (winter) {
        // Keep the same crown outline, with the snow lying on top of each bough.
        ctx.translate(-0.17 * r, -0.33 * r);
        ctx.fillStyle = "#a3bdcc";
        ctx.fill(cluster);
        ctx.translate(-0.12 * r, -0.22 * r);
        ctx.fillStyle = (i + index) % 3 ? "#f6fcff" : "#e4f2f8";
        ctx.fill(cluster);
        ctx.lineWidth = 0.5;
        ctx.strokeStyle = "#566e8299";
        ctx.stroke(cluster);
      }
      ctx.restore();
    }
    if (shrub && !dry && index % 3 !== 0 && (!winter || index % 3 === 2)) {
      ctx.fillStyle = index % 3 === 1 ? "#ffedbc" : "#c75d37";
      ctx.strokeStyle = "#533b21";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc((rand() - 0.5) * 32, (rand() - 0.5) * 29, 1.6 + rand(), 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }
    return sprite;
  }

  // The cursor uses just the entrance drawing, without allocating terrain sprites.
  const demoCave = { x: 864, y: 403, type: "cave", size: 0.6 };
  if (!canvas) return Object.assign(entrance, { demoCave });
  // Only keep sprites for the active foliage palette in each renderer.
  let foliage;
  function sprite(index, bush, climate) {
    if (foliage?.climate !== climate) foliage = { climate, trees: [], bushes: [] };
    const bank = bush ? foliage.bushes : foliage.trees;
    return (bank[index] ??= crown(index, bush, climate));
  }
  const styles = {
    grass: {
      stone: [207, 190, 155],
      trail: ["#977345", "#f5d399", "#dca96c", "#eed09a"],
      face: ["#958060da", "#c3ad89d9", "#eedbb2"],
    },
    sand: {
      stone: [213, 158, 103],
      trail: ["#965026ba", "#e9ac66", "#cd854a", "#edb976"],
      face: ["#ad603cdd", "#d98b52e6", "#ffcf8a"],
    },
    snow: {
      stone: [189, 199, 210],
      trail: ["#657e9a98", "#d7e5ed", "#98afc4", "#bcced9"],
      face: ["#758899dd", "#a1b0bbe6", "#f8fbff"],
    },
  };
  const palettes = {
    grass: [208, 195, 124],
    sand: [225, 188, 126],
    snow: [227, 234, 237],
    marsh: [139, 161, 124],
    rock: [177, 164, 136],
    paper: [229, 213, 175],
  };
  // The last step meets the valley floor at y ≈ 419.
  const cottage = { x: 327, y: 414, type: "home", size: 0.6 };
  const tracks = [
    `M438 1010 C442 867 632 770 572 624 C525 511 354 558 ${cottage.x} ${cottage.y}`,
    "M572 624 C566 522 809 571 864 403",
    "M-290 718 C-76 633 228 824 433 719 Q511 682 578 674",
  ];
  const fields = [
    ["M-80 511 Q43 490 142 530 L103 701 Q4 674 -103 678 Z", 0.22, 0],
    ["M158 537 L287 569 L317 704 Q212 720 119 700 Z", 1.82, 1],
    ["M-24 750 Q145 747 268 785 L200 914 L-28 905 Z", 0.24, 2],
  ];
  const roads = new Path2D(tracks.join(" ")),
    plots = fields.map(([d]) => new Path2D(d));
  const check = canvas(1, 1).getContext("2d");
  check.lineJoin = check.lineCap = "round";
  function crop(c, p, angle, kind, cx, cy, r, climate, local = false, detail = true) {
    c.save();
    c.clip(p);
    c.translate(cx, cy);
    c.rotate(angle);
    const winter = climate === "snow";
    const colors = winter
      ? [
          ["#99a5af", "#e0e9ed", "#fff"],
          ["#8b9497", "#bbc8c6", "#f0f8ff"],
          ["#9c8b7b", "#c7ccd0", "#f3f5f4"],
        ][kind]
      : climate === "sand"
        ? [
            ["#965c32", "#ca8e50", "#ffce7f"],
            ["#785633", "#a09e55", "#d0ca81"],
            ["#834c34", "#c57241", "#ebab66"],
          ][kind]
        : [
            ["#a07137", "#e8bd60", "#fde498"],
            ["#785935", "#849348", "#cbd17b"],
            ["#884f32", "#b87743", "#dfa879"],
          ][kind];
    c.fillStyle = colors[0];
    c.fillRect(-r, -r, r * 2, r * 2);
    const gap = kind === 1 ? 10 : 8;
    const originX = Math.round(cx * Math.cos(angle) + cy * Math.sin(angle));
    const originY = Math.round((cy * Math.cos(angle) - cx * Math.sin(angle)) / gap);
    for (let i = -Math.ceil(r / gap); i <= Math.ceil(r / gap); i++) {
      const y = i * gap;
      c.fillStyle = colors[1];
      c.fillRect(-r, y, r * 2, gap - 1.6);
      c.fillStyle = colors[2];
      c.fillRect(-r, y, r * 2, 1.3);
      if (!detail) continue;
      c.beginPath();
      for (let x = -r; x <= r; x += kind === 1 ? 6 : 4) {
        const t = y + gap * 0.5 + hash(x + originX, i + originY) * 2 - 1;
        if (kind === 1) {
          c.moveTo(x + 2, t);
          c.arc(x, t, 2.4, 0, tau);
        } else {
          c.moveTo(x - 1.6, t - 1.6);
          c.lineTo(x, t + 1.4);
          c.lineTo(x + 1.4, t - 1.7);
        }
      }
      c.strokeStyle = winter ? "#68758479" : kind === 1 ? "#354829" : "#745022aa";
      c.lineWidth = 0.85;
      c.stroke();
      if (kind === 1) {
        c.fillStyle = colors[2];
        c.fill();
      }
    }
    c.restore();
    if (local) return;
    c.strokeStyle = winter ? "#66737d" : "#493622";
    c.lineWidth = 4;
    c.stroke(p);
    c.strokeStyle = winter ? "#fbfdff" : "#d5bc85";
    c.lineWidth = 2.6;
    c.stroke(p);
  }
  function entrance(c, x, y, type, size, base, groundSnow, gate = "open") {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    const home = type === "home",
      ink = "#392c1c";
    const green = base === "grass" || base === "marsh";
    const snow = base === "snow",
      sand = base === "sand";
    const rng = randomSource(18904 + Math.floor(hash(Math.floor(x), Math.floor(y)) * 10000));
    function path(d, f, w = 1, s = ink) {
      line(c, d, s, w, f);
    }
    function haze(a, b, w, h, color, angle = 0) {
      c.save();
      c.translate(a, b);
      c.rotate(angle);
      c.scale(w, h);
      const wash = c.createRadialGradient(0, 0, 0.06, 0, 0, 1);
      wash.addColorStop(0, color);
      wash.addColorStop(1, color.slice(0, 7) + "00");
      c.fillStyle = wash;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    function rock(a, b, r, lit) {
      c.save();
      c.translate(a, b);
      c.scale(r, r * 0.8);
      c.rotate(rng() * 0.7 - 0.35);
      path(
        "M-1 .25L-.8 -.58 -.2 -.94 .61 -.73 1 -.05 .67 .5 -.51 .64Z",
        lit ? "#ad9772" : "#7f6d54",
        0.13,
        "#463a2bc2",
      );
      path(
        "M-.98 .2L-.79 -.58 -.2 -.94 .61 -.73 .31 -.21 -.31 -.32Z",
        snow ? (home ? "#d6e2ee" : "#fffcef") : lit ? "#e8d5ac" : "#c3ab84",
        0.075,
        "#695537",
      );
      line(c, "M.31 -.21l.21 .61 M.06 -.22l.17 .47", "#433824a6", 0.08);
      c.restore();
    }
    function tuft(a, b, r) {
      c.save();
      c.translate(a, b);
      c.scale(r, r);
      if (green) {
        for (let i = 0; i < 8; i++) {
          const u = rng() * 10 - 5;
          line(
            c,
            "M" + u + " 0q1 -3 " + (u * 0.5 + rng() * 3 - 1.5) + " " + (-2 - rng() * 7),
            i % 3 ? "#434729cf" : "#c9bf69",
            1.14,
          );
        }
      } else if (snow) haze(0, 0, 8, 4, "#fffdf4dc");
      else rock(0, 0, 1 + rng() * 2, true);
      c.restore();
    }
    // Surface details are drawn in local coordinates relative to the same threshold.
    // Match the snow on a home to the underlying slope, even after translating,
    // scaling or crossing a tile edge. The palette preview has no terrain to sample.
    function snowSurface(d, left, top, right, bottom) {
      if (!home) {
        path(d, "#fffefa", 0, null);
        return;
      }
      const shape = new Path2D(d);
      if (groundSnow) groundSnow.setTransform(c.getTransform().inverse());
      c.fillStyle = groundSnow || "#c6d5e5";
      c.fill(shape);
      const light = c.createLinearGradient(left, top, right, bottom);
      light.addColorStop(0, "#f5f9ff87");
      light.addColorStop(0.42, "#e1ecf748");
      light.addColorStop(1, "#6f8fb144");
      c.fillStyle = light;
      c.fill(shape);
    }
    function drift(a, b, w, h) {
      c.save();
      c.translate(a, b);
      c.scale(w / 20, h / 8);
      path(
        "M-20 1Q-16 -5 -11 -4 Q-4 -11 4 -7 Q13 -7 20 1 Q15 4 6 3 Q-4 5 -20 1Z",
        home ? "#93adc7" : "#b3c9d8",
        0.54,
        home ? "#566f8899" : "#4d637e",
      );
      snowSurface(
        "M-20 1Q-16 -5 -11 -4Q-4 -11 4 -7 Q13 -7 19 0Q11 -2 5 0Q-4 2 -20 1Z",
        -6,
        -8,
        0,
        3,
      );
      c.restore();
    }
    function ice(a, b, len) {
      c.save();
      c.translate(a, b);
      path("M-1.6 0 L0 " + len + " 1.65 -.6Z", "#baddf3", 0.46, "#506681");
      line(c, "M-.92 .2L0 " + len * 0.78, "#ffffff", 0.65);
      c.restore();
    }
    function agave(a, b, k) {
      c.save();
      c.translate(a, b);
      c.scale(k, k);
      haze(6, 1, 16, 5, "#6e371aae", 0.17);
      for (const deg of [-63, 63, -29, 27, -46, 50, 5, -12]) {
        c.save();
        c.rotate(deg * 0.01745);
        const length = 11 + 4 * Math.cos(deg);
        path(
          "M0 0 Q-3 -4 -1 " + -length + " Q3 -6 0 0Z",
          deg < 0 ? "#939552" : "#637842",
          0.76,
          "#473c21",
        );
        line(c, "M-.25 -2L-1 " + -length * 0.87, "#ece0a2", 0.72);
        c.restore();
      }
      c.restore();
    }
    function sandstone(a, b, k) {
      c.save();
      c.translate(a, b);
      c.scale(k, k);
      haze(4, 1, 18, 4, "#9f50238d");
      path("M-13 0L-10 -6 -3 -9 6 -8 12 -5 14 0 6 2 -2 1Z", "#b3673c", 0.7, "#754021");
      path("M-12 -2L-9 -6 -3 -9 6 -8 12 -5 2 -4 -4 -5Z", "#f8cc88", 0.65, "#8b4e2e");
      line(c, "M-8 -2l6 -1 5 1 7 -1 M-2 0L8 0", "#e69b5d", 0.87);
      c.restore();
    }
    // Build the door inside the rock silhouette. Use a separate stream for
    // weathering so changing the door never rearranges the surrounding stones.
    function caveDoor() {
      const grain = randomSource(8231);
      const iron = "#22241f";
      const timber = sand ? "#95502a" : snow ? "#734631" : "#85491f";
      const slab = sand ? "#b47a4e" : snow ? "#748794" : "#7f806b";
      const rim = sand ? "#edbd80" : snow ? "#c3d6df" : "#c4b998";
      const arch = "M-21 1L-21 -12Q-20 -31 -1 -32Q18 -32 20 -13L20 1Z";
      path("M-26 1L-24 -17L-18 -26L-7 -34L6 -34L20 -24L24 -14L26 1Z", "#2b2018", 1.3);
      if (gate === "wood") {
        path(arch, "#492812", 1.5);
        c.save();
        c.clip(new Path2D(arch));
        for (let i = 0; i < 8; i++) {
          const a = -21 + i * 5.2;
          c.fillStyle = i % 2 ? timber : sand ? "#bb743c" : snow ? "#915a36" : "#aa612c";
          c.fillRect(a, -33, 5.2, 34);
          line(c, "M" + a + " 0v-34", "#361d10", 0.94);
          line(c, "M" + (a + 0.97) + " -2v-28", "#ffcb75aa", 0.53);
          for (let j = 0; j < 4; j++) {
            const start = a + 1.4 + grain() * 3;
            line(c, "M" + start + " " + -grain() * 26 + "q-1 -3 .2 -7", "#522711a0", 0.42);
          }
        }
        // A little light behind the iron grille hints at a room beyond the rock.
        path("M-8 -17v-6Q-1 -29 7 -23v6Z", "#ffcb63", 1.6, iron);
        line(c, "M-5 -24v7 M-1 -25v8 M3 -24v7 M-8 -21h15", iron, 1.14);
        for (const y of [-20, -6]) {
          c.save();
          c.translate(-21, y);
          path("M0 -2L7 -1.6 12 0 7 1.6 0 2Z", "#494739", 0.9, iron);
          line(c, "M.5 -1.3L7 -.9", "#b1a382", 0.6);
          for (const a of [2.4, 6.8]) disk(c, a, 0, 0.72, "#c6af7c");
          c.restore();
        }
        const shade = c.createLinearGradient(-7, -27, 4, -3);
        shade.addColorStop(0, "#1f101077");
        shade.addColorStop(0.52, "#1f101000");
        shade.addColorStop(1, "#1f101037");
        c.fillStyle = shade;
        c.fillRect(-21, -33, 42, 34);
        c.restore();
        line(c, arch, iron, 1.6);
        line(c, "M-19 -13Q-18 -29 -1 -30Q15 -30 18 -13", "#efaa52", 0.93);
        path("M9 -16l4 4 -4 5 -4 -5Z", "#373127", 0.8);
        disk(c, 9, -12, 1.35, "#efbe62");
        line(c, "M9 -11a3.1 3.1 0 1 1 -.05 0", iron, 2.4);
        line(c, "M9 -11a3.1 3.1 0 1 1 -.05 0", "#d59843", 1.15);
        line(c, "M6.3 -8q0 -2 2 -2.6", "#ffec98", 0.8);
      } else {
        // Paired stone leaves and an incised sun, split by the centre seam.
        path("M-24 0L-23 -20 -15 -30 0 -35 15 -30 23 -20 24 0Z", slab, 1.55, iron);
        path(
          "M-20 0L-20 -19 -13 -27 0 -31 13 -27 20 -19 20 0Z",
          snow ? "#485c6b" : sand ? "#87502c" : "#4e554e",
          1.05,
          rim,
        );
        for (const side of [-1, 1]) {
          c.save();
          c.scale(side, 1);
          path("M1 0V-29L12 -25 18 -18 18 0Z", slab, 0.86, iron);
          line(c, "M3 -2V-26L11 -23 15 -17V-3H9L7 -5", rim, 1);
          line(c, "M18 -6L14 -10 15 -12 12 -14 M15 -10L12 -10 M6 -25L8 -21", iron, 0.61);
          for (let i = 0; i < 16; i++)
            disk(c, 2 + grain() * 13, -2 - grain() * 17, 0.2 + grain() * 0.39, "#302a2266");
          c.restore();
        }
        disk(c, 0, -15, 8.5, iron);
        disk(c, 0, -15, 7.4, rim);
        disk(c, 0, -15, 6.5, "#344944");
        path("M0 -22L1.7 -17 6 -15 2 -13 0 -8 -2 -13 -6 -15 -1.6 -17Z", "#e8bc69", 0.6, iron);
        line(c, "M0 -32V0", iron, 1.15);
      }
      path("M-24 1L21 0 24 3 -26 4Z", rim, 0.86);
      line(c, "M-24 4L24 3", "#453626", 1.4);
      if (gate === "wood") {
        haze(-1, -20, 11, 7, "#ffaf3d4c");
        line(c, "M-17 1L16 .16", "#ffd57a", 1.1);
      }
    }
    // A hollow under the brow, a contact shadow and a worn apron that feather
    // out over the texture, the end of the trail and the neighbouring stones.
    haze(3, -10, 79, 43, snow ? "#253954c9" : sand ? "#773611d8" : "#30271dcf");
    haze(13, 1, 61, 19, snow ? "#314761ae" : "#342814bc", 0.14);
    haze(
      home ? 3 : -5,
      8,
      33,
      23,
      snow ? "#9aa9b9f4" : sand ? "#d19555f5" : "#b29667f7",
      home ? -0.2 : 0.3,
    );
    haze(
      home ? 2 : -4,
      12,
      17,
      26,
      snow ? "#e2edf8b0" : sand ? "#ffdb96ba" : "#d4b37bba",
      home ? -0.25 : 0.32,
    );
    if (home) {
      // No enclosing roof outline. The existing hillside is the roof.
      haze(
        0,
        -29,
        67,
        38,
        green ? "#85873fa3" : snow ? "#d3e1f048" : sand ? "#e7a861bd" : "#b396709e",
      );
      // Set the chimney back into the hillside, keeping its footing and shadow together.
      c.save();
      c.translate(0, -32);
      haze(19, -42, 14, 5, snow ? "#314761a0" : "#312515ae");
      haze(26, -35, 16, 5, snow ? "#46658c91" : "#30241eb0", 0.86);
      if (sand) {
        path("M11 -41L14 -62 22 -63 26 -41Z", "#ba6433", 1, "#703a21");
        path("M11 -41L14 -62 19 -62 18 -42Z", "#edab63", 0.7, "#8c491d");
        path("M11 -60l-.4 -4 13 -1 1 4Z", "#ffda94", 0.82);
        line(c, "M13 -63l8 -1 2 .8 -8 1 M13 -49l6 -1 4 1 M19 -55l3 -1", "#77411e", 1);
        sandstone(14, -41, 0.34);
        sandstone(25, -40, 0.26);
      } else {
        path("M14 -43l-1 -21 10 -1 1 21 -5 3Z", "#977455");
        path("M14 -43l-1 -21 6 -1 .7 22Z", "#c0a57b", 0.45);
        path("M11 -61l-.5 -5 14 -1 .6 5Z", "#cdb28a");
        line(c, "M12 -65l9 -1 2 1 -10 1 M14 -57l9 -1 M14 -51l9 -1 M17 -57v5 M21 -52v5", ink, 0.85);
        if (snow) {
          drift(18, -66, 8.6, 3.8);
          drift(17, -41, 12, 4.4);
          drift(25, -40, 6, 3);
          ice(24, -64, 4);
        } else for (let i = 0; i < 9; i++) tuft(12 + rng() * 14, -40 + rng() * 3, 0.72);
      }
      c.restore();
      // Tuck the timber and stone behind the irregular lip of the bank.
      path("M-48 1L-42 -14 -31 -23 -12 -32 13 -31 36 -20 48 0 15 -2 -5 1Z", "#523b24", 1.45);
      for (let j = 0; j < 4; j++)
        for (let i = -5; i < 5; i++) {
          const a = i * 10 + (j % 2) * 4,
            b = -j * 6 - 2 + rng() * 1.5;
          if (Math.abs(a + 5) > 42 - j * 6) continue;
          path(
            "M" + a + " " + b + "l.5 -6 9 -1 .7 6Z",
            snow
              ? i < 0
                ? "#8f7970"
                : "#605156"
              : sand
                ? i < 0
                  ? "#e5a060"
                  : "#bf6637"
                : i < 0
                  ? "#ae895e"
                  : "#896644",
            0.72,
          );
          line(c, "M" + (a + 1) + " " + (b - 5) + "l6 -.7", "#efce88ac", 0.73);
        }
      if (sand) {
        // A cut-stone arch set into sun-dried clay, with cracked plaster on the sides.
        path(
          "M-51 1L-38 -19 -21 -29 -7 -34 21 -30 42 -14 48 0 26 -1 19 -14 16 -1 -16 -2 -32 0Z",
          "#e6a764",
          0.97,
          "#804324",
        );
        path("M-20 0L-20 -17Q-19 -34 0 -35 Q19 -33 20 -17L20 0Z", "#ffce82", 1.3, "#844527");
        line(
          c,
          "M-20 -13L-14 -14 M-20 -21L-13 -19 M-16 -28L-10 -23 M-8 -33L-6 -26 M0 -35V-27 M9 -32L6 -25 M16 -28L11 -22 M19 -21L12 -18 M19 -13L13 -12 M-19 -6L-14 -6 M14 -6L19 -5",
          "#9a5732",
          0.85,
        );
        line(
          c,
          "M29 -22l-2 6 3 2 -4 5 M27 -16l-4 2 M-39 -11l-2 4 3 2 M38 -12l-3 3 1 2",
          "#975330",
          0.84,
        );
      }
      path("M-15 1L-15 -16Q-15 -31 0 -31Q15 -30 15 -16L15 0Z", "#291e13", 1.8);
      const wood = line(
        c,
        "M-11 0L-11 -16Q-11 -27 -1 -27Q10 -27 10 -15L10 0Z",
        ink,
        1.3,
        sand ? "#296365" : "#90522c",
      );
      c.save();
      c.clip(wood);
      for (let i = -9; i <= 9; i += 4) {
        line(c, "M" + i + " 0l-.4 -29", sand ? "#192f32" : "#502d19", 1);
        line(c, "M" + (i + 1) + " -3l-.2 -18", sand ? "#83b0a1" : "#d29859", 0.64);
      }
      c.restore();
      line(c, "M-11 -5h6 M-11 -17h5", ink, 1.8);
      disk(c, 6, -11, 2, ink);
      disk(c, 5.6, -11.4, 1.17, "#ffd983");
      path("M-34 -7v-11l13 -.6V-7Z", "#ffda78", 1.9);
      line(c, "M-28 -7v-12 M-34 -13h13 M-36 -6h17", ink, 1.55);
      if (snow) {
        haze(-27, -13, 23, 20, "#ffaf3e7e");
        drift(-28, -20, 8.5, 3.6);
      } else if (sand) {
        path("M-36 -18v-3h17v3Z", "#704028");
        line(c, "M-33 -5h11", "#ffda91", 1.5);
      } else haze(-27, -13, 15, 12, "#ffca531e");
      path("M-15 0L12 -1 15 3 -14 5Z", "#c5a57a", 0.9);
      path("M-14 5L15 4 17 7 -11 9Z", "#a88b67", 0.85);
      line(c, "M-12 1L10 0 M-11 6L14 5", "#f3dfb1", 0.9);
      if (snow) {
        // The blue underside anchors the overhang and casts a shadow over the lintel.
        for (const [a, b, len] of [
          [-21, -28, 6],
          [-15, -30, 10],
          [-11, -30, 5],
          [9, -31, 6],
          [14, -30, 11],
          [18, -29, 6],
          [31, -19, 8],
        ])
          ice(a, b, len);
        path(
          "M-56 -2Q-53 -17 -37 -24Q-30 -36 -13 -36Q-5 -43 4 -39Q17 -41 24 -34Q43 -30 53 -4L39 -12Q37 -20 21 -24Q15 -30 6 -29Q3 -27 -4 -30Q-12 -33 -20 -27Q-29 -24 -34 -22Q-42 -12 -56 -2Z",
          "#94aec8",
          0.8,
          "#5068879c",
        );
        snowSurface(
          "M-56 -3Q-53 -17 -37 -24Q-30 -36 -13 -36Q-5 -43 4 -39Q17 -41 24 -34Q43 -30 53 -4Q43 -20 24 -27Q13 -34 2 -31Q-8 -36 -21 -30Q-34 -28 -40 -18Z",
          -14,
          -41,
          6,
          -14,
        );
        drift(-42, -9, 12, 6);
        drift(39, -7, 14, 9);
        haze(-28, 0, 20, 7, "#ffbd5466");
      } else if (sand) {
        sandstone(-36, -20, 0.72);
        sandstone(-20, -30, 0.72);
        sandstone(-5, -35, 0.94);
        sandstone(12, -34, 0.84);
        sandstone(25, -29, 0.73);
        sandstone(39, -19, 0.72);
        line(
          c,
          "M-51 -19Q-28 -49 5 -44 M24 -38Q38 -34 48 -22 M-40 -35L-30 -40 M26 -41L33 -38",
          "#8b491fc7",
          0.9,
        );
        line(c, "M-45 -27Q-18 -51 6 -45 M24 -39Q39 -35 47 -25", "#ffdd94", 1.58);
        agave(33, -22, 0.68);
      } else {
        // Broken banks of sod. Tufts spill over the masonry and trail off laterally.
        for (let i = -58; i <= 58; i += 2) {
          const b = -33 + 0.0102 * i * i + noise(i, 9, 10) * 6;
          if (i % 4 === 0) haze(i, b - 3, 10, 9, green ? "#727438ae" : "#bda577ad");
          line(c, "M" + i + " " + b + "l-1 " + (3 + rng() * 4), "#342819a8", 1.66);
          const accent = green ? (i < 3 ? "#b9ba61" : "#8e9346") : "#a69172";
          line(c, "M" + i + " " + (b - 3) + "l-1 " + (4 + rng() * 4), accent, 2.4);
          if (i % 4 === 0) tuft(i, b + 0.5, 0.55 + rng() * 0.44);
        }
        for (let i = 0; i < 31; i++) {
          const a = rng() * 104 - 52,
            b = -32 + 0.009 * a * a - rng() * 14;
          if (green && i % 3 === 0) disk(c, a, b, 1.12, i % 2 ? "#fae097" : "#eee1ac");
          else tuft(a, b, 0.36 + rng() * 0.54);
        }
      }
    } else {
      // The fissure recedes behind a fractured cap of the same stone as the cliff.
      path(
        "M-43 1L-36 -23 -17 -41 7 -45 31 -37 45 -9 36 4 20 1 -8 -2Z",
        snow ? "#414857" : sand ? "#7c4629" : "#554532",
        1.4,
      );
      const mouth = c.createLinearGradient(0, -28, 1, 6);
      mouth.addColorStop(0, "#171711");
      mouth.addColorStop(0.63, "#211d15");
      mouth.addColorStop(1, snow ? "#596776" : sand ? "#804b2b" : "#68533b");
      path("M-33 2L-29 -15 -23 -18 -16 -30 0 -36 14 -31 23 -21 31 1 14 0 1 2 -12 0Z", mouth, 1.2);
      path("M-25 -5L-14 -27 3 -33 15 -27 20 -16 11 -23 2 -26 -12 -22Z", "#16150f", 0, null);
      if (gate !== "open") caveDoor();
      path(
        "M-53 2L-47 -19 -38 -26 -35 -38 -14 -42 -10 -32 -23 -22 -31 -1Z",
        snow ? "#8896a5" : sand ? "#bc7046" : "#99835f",
        1.1,
      );
      path(
        "M-37 -29L-29 -45 -13 -48 -5 -54 14 -48 19 -38 4 -33 -14 -31Z",
        snow ? "#87919f" : sand ? "#b96b3d" : "#937957",
        1.05,
      );
      path(
        "M13 -39L35 -43 43 -28 38 -22 52 -7 42 3 28 1 23 -19Z",
        snow ? "#6f7989" : sand ? "#975230" : "#79654c",
      );
      path(
        "M-48 -16L-37 -34 -19 -37 -30 -30Z M-34 -34L-28 -45 -13 -48 -5 -54 11 -48 1 -47 -9 -41 -22 -40Z M14 -39L35 -43 41 -31 32 -35 20 -29Z",
        snow ? "#f2faff" : sand ? "#ffc584" : "#dbc69c",
        0.7,
      );
      line(
        c,
        "M-43 -6l6 -10 -1 -5 9 -4 M-19 -32l8 -5 3 -6 9 -4 M12 -46l-4 9 -8 3 M24 -27l8 -5 1 -5 M37 -1l-1 -8 5 -10 M-48 -3l3 -9 -1 -4",
        ink,
        1.2,
      );
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 31;
        c.save();
        c.translate(Math.cos(a) * 37, -Math.sin(a) * 39);
        c.rotate(-a);
        line(c, "M-5 -2l5 -1 M-4 0l8 -1 M-4 2l6 -1", "#413728a8", 0.73);
        c.restore();
      }
      for (let i = 0; i < 17; i++) {
        const a = rng() * Math.PI;
        rock(Math.cos(a) * 49, -Math.sin(a) * 47 + 2, 3 + rng() * 7, a > 1.5);
      }
      if (snow) {
        ice(-17, -34, 11);
        ice(-12, -34, 7);
        ice(12, -34, 14);
        ice(17, -33, 6);
        drift(-29, -40, 17, 7);
        drift(-9, -47, 21, 10);
        drift(11, -43, 18, 7);
        drift(30, -39, 14, 7);
      } else if (sand) {
        sandstone(-29, -39, 1.1);
        sandstone(-6, -45, 1.55);
        sandstone(19, -40, 1.04);
        sandstone(34, -35, 0.69);
      }
      if (gate === "open") haze(-2, 1, 32, 8, "#3e301ebb");
      else haze(-2, 6, 25, 4, "#3e301e99");
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const a = side * (21 + rng() * 42),
          b = 4 + rng() * 12 - Math.abs(a) * 0.22;
        rock(a, b, 1.3 + rng() * (home ? 4 : 6.5), side < 0);
      }
      if (snow) {
        drift(side * 49, 0, 18, 10);
        drift(side * 33, 3, 14, 7);
        drift(side * 57, 4, 10, 5);
        drift(side * (home ? 18 : 26), 8, 8, 4);
        line(
          c,
          "M" + side * 55 + " -6l-2 -12 3 5 4 -4 M" + side * 52 + " -11l-4 -4",
          "#654c3b",
          0.95,
        );
      } else if (sand) {
        sandstone(side * 45, 2, 1.06);
        sandstone(side * 57, 5, 0.64);
        agave(side * 50, 0, side > 0 ? 1.34 : 0.98);
        agave(side * 31, 7, 0.64);
      } else
        for (let i = 0; i < (home ? 24 : 10); i++) {
          const a = side * (28 + rng() * 40),
            b = 7 + rng() * 15 - Math.abs(a) * 0.29;
          tuft(a, b, 0.45 + rng() * (home ? 1.26 : 0.7));
          if (green && i % 3 === 0) disk(c, a, b - 5, 1.37, i % 2 ? "#fae6ab" : "#b2653c");
        }
    }
    for (let i = 0; i < 52; i++) {
      const a = rng() * 50 - 25,
        b = rng() * 23 + 2;
      if ((home && Math.abs(a) < 16 && b < 10) || (!home && gate !== "open" && b < 5)) continue;
      line(
        c,
        "M" + a + " " + b + "l" + (rng() * 3 + 0.6) + " -.3",
        snow ? (i % 2 ? "#63779793" : "#ffffffe6") : i % 2 ? "#593d2594" : "#ffe6b7b9",
        rng() + 0.38,
      );
    }
    c.restore();
  }
  function render(job) {
    const { x: X, y: Y, z, px, base, demo, strokes } = job;
    const winter = base === "snow",
      dry = base === "sand";
    const climate = winter || dry ? base : "grass";
    const { stone, trail, face } = styles[climate];
    const surface = canvas(px, px),
      c = surface.getContext("2d", { alpha: false });
    const unit = 1 / z,
      range = px * unit;
    const edit = strokes.map((s) => {
      const p = new Path2D();
      p.moveTo(...s.points[0]);
      for (const pt of s.points) p.lineTo(...pt);
      if (s.points.length === 1) p.lineTo(s.points[0][0] + 0.01, s.points[0][1]);
      return { ...s, p };
    });
    const deviation = (x, y) => noise(x, y, 54) * 24 + noise(x, y, 16) * 12 + noise(x, y, 6) * 6;
    // Sample a halo so neighbouring tiles have identical central differences.
    const spacing = Math.max(2, unit * 2),
      step = spacing * z,
      halo = Math.ceil(48 / spacing) + 2,
      n = Math.ceil(px / step) + 2 * halo + 2;
    const h = new Float32Array(n * n),
      rock = new Float32Array(n * n);
    const cell = (x, y) =>
      Math.floor((x - X) / spacing + halo) + Math.floor((y - Y) / spacing + halo) * n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = X + (i - halo) * spacing,
          y = Y + (j - halo) * spacing,
          idx = j * n + i;
        const d = deviation(x, y);
        let val = demo ? noise(x, y, 310) * 58 + noise(x, y, 137) * 18 : 0;
        if (demo) {
          val += 108 * hill(oval(x + d * 0.34, y + d * 0.4, 274, 230, 324, 202, 0.28));
          val += 57 * hill(oval(x, y + d * 0.26, 370, 298, 180, 120, 0.2));
          val += 74 * hill(oval(x, y, 1110, 819, 300, 196, 0.43));
          const edge = (1 - oval(x, y, 972, 145, 282, 236, 0.36)) * 106 + d + noise(x, y, 99) * 60;
          const t = ramp((edge + 18) / 44);
          val += 91 * t;
          rock[idx] = 4 * t * (1 - t);
        }
        h[idx] = val;
      }
    // A stroke contributes its maximum falloff once, independent of pointer event rate.
    const strength = new Float32Array(n * n);
    for (const s of edit) {
      if (!["raise", "lower", "cliff"].includes(s.kind)) continue;
      strength.fill(0);
      for (const [a, b] of s.points) {
        const r = s.radius;
        for (
          let j = Math.max(0, Math.floor((b - r - Y) / spacing) + halo);
          j <= Math.min(n - 1, Math.ceil((b + r - Y) / spacing) + halo);
          j++
        )
          for (
            let i = Math.max(0, Math.floor((a - r - X) / spacing) + halo);
            i <= Math.min(n - 1, Math.ceil((a + r - X) / spacing) + halo);
            i++
          ) {
            const v =
              1 -
              (((i - halo) * spacing + X - a) ** 2 + ((j - halo) * spacing + Y - b) ** 2) / (r * r);
            strength[j * n + i] = Math.max(strength[j * n + i], v);
          }
      }
      for (let k = 0; k < h.length; k++)
        if (strength[k]) {
          let t = strength[k];
          if (s.kind === "cliff") {
            t = ramp(
              (t - 0.18) * 3.1 +
                deviation(
                  X + ((k % n) - halo) * spacing,
                  Y + (Math.floor(k / n) - halo) * spacing,
                ) *
                  0.025,
            );
            rock[k] = Math.max(rock[k], 4 * t * (1 - t));
            h[k] += s.radius * 0.78 * t;
          } else h[k] += (s.kind === "raise" ? 1 : -1) * t * t * s.radius * 0.55;
        }
    }
    // Entrances sculpt the underlying height field as well as the illustration.
    // The lip is uphill from the door. Its two cheeks extend into the existing bank.
    const sites = demo ? [cottage, { ...demoCave, gate: job.demoGate }] : [];
    for (const s of edit)
      if (s.kind === "home" || s.kind === "cave")
        sites.push({
          x: s.points[0][0],
          y: s.points[0][1],
          type: s.kind,
          size: s.radius / 100,
          gate: s.gate,
        });
    for (const site of sites) {
      const { x, y, size, type } = site;
      const cave = type === "cave";
      const r = 110 * size;
      if (!near(x, y, r + 64)) continue;
      for (
        let j = Math.max(0, halo + Math.floor((y - r - Y) / spacing));
        j <= Math.min(n - 1, halo + Math.ceil((y + r - Y) / spacing));
        j++
      ) {
        for (
          let i = Math.max(0, halo + Math.floor((x - r - X) / spacing));
          i <= Math.min(n - 1, halo + Math.ceil((x + r - X) / spacing));
          i++
        ) {
          const u = (X + (i - halo) * spacing - x) / size,
            v = (Y + (j - halo) * spacing - y) / size;
          const k = j * n + i;
          const lip = hill(oval(u, v, 0, -38, 88, 67, 0.12));
          const hollow = hill(oval(u, v, 0, 1, 44, 37));
          // End the bank at the threshold, leaving the level approach intact.
          const bank = site === cottage ? ramp(-v / 22) : 1;
          h[k] += size * ((cave ? 22 : 30) * lip - 13 * hollow) * bank;
          if (cave) {
            const ridge = hill(oval(u, v, 0, -21, 94, 58));
            rock[k] = Math.max(rock[k], ridge * 0.9);
          }
        }
      }
    }
    const rgb = palettes[base],
      img = c.createImageData(px, px),
      data = img.data;
    const light = new Float32Array(h.length);
    // North-west sun. Mix local relief with the broader hillside so that rock
    // texture does not break up the large shapes. Sample the horizon diagonally
    // across the halo for a short, soft cast shadow below high ridges.
    const reach = Math.max(1, Math.round(10 / spacing)),
      ray = Math.max(1, Math.floor(10 / spacing));
    const northWest = ray * (n + 1),
      far = reach * n;
    for (let row = halo; row < n - halo; row++)
      for (let col = halo; col < n - halo; col++) {
        const i = row * n + col;
        const dx =
          (0.38 * (h[i + 1] - h[i - 1]) + (0.62 * (h[i + reach] - h[i - reach])) / reach) /
          (2 * spacing);
        const dy =
          (0.38 * (h[i + n] - h[i - n]) + (0.62 * (h[i + far] - h[i - far])) / reach) /
          (2 * spacing);
        const slope2 = dx * dx + dy * dy;
        const sun = (0.63 * dx + 0.777 * dy) / Math.sqrt(1 + slope2);
        let occlusion = 0;
        for (let t = 1; t <= 4; t++) {
          const rise = h[i - t * northWest] - h[i] - t * ray * spacing * 1.12;
          occlusion = Math.max(
            occlusion,
            clamp(rise / (6 + t * ray * spacing * 0.64)) * (1 - t * 0.16),
          );
        }
        light[i] = sun * (sun > 0 ? 62 : 75) - (12 * slope2) / (1 + slope2) - occlusion * 34;
      }
    for (let j = 0, k = 0; j < px; j++) {
      const y = Y + j * unit;
      for (let i = 0; i < px; i++, k += 4) {
        const x = X + i * unit,
          idx = cell(x, y),
          u = (i / step) % 1,
          v = (j / step) % 1;
        const shading =
          (1 - v) * ((1 - u) * light[idx] + u * light[idx + 1]) +
          v * ((1 - u) * light[idx + n] + u * light[idx + n + 1]);
        const l = noise(x, y, 112),
          m = noise(x, y, 31),
          f = noise(x, y, 5),
          grain = hash(Math.floor(x * z), Math.floor(y * z)) - 0.5;
        let tint = l * 25 + m * 18 + f * 10 + grain * 21;
        if (base === "paper") tint *= 0.45;
        if (winter) tint *= 0.68;
        if (dry) {
          const wave = Math.sin(0.4 * y + 0.09 * x + 2 * m + 6 * l);
          tint += (4 + 4 * l) * wave + 6 * Math.max(0, wave - 0.55);
        }
        if (base === "marsh" && l + m * 0.46 > 0.2) tint -= 19;
        const r = clamp(rock[idx] * 1.8),
          wet = base === "marsh" && l + m * 0.46 > 0.2;
        data[k + 3] = 255;
        data[k] =
          rgb[0] +
          shading * (1 - r * 0.2) +
          tint +
          r * (stone[0] - rgb[0]) +
          (base === "grass" ? m * 16 : 0) -
          (wet ? 24 : 0);
        data[k + 1] = rgb[1] + shading * (0.91 - r * 0.19) + tint + r * (stone[1] - rgb[1]);
        data[k + 2] =
          rgb[2] +
          shading * ((shading > 0 ? 0.83 : 0.53) - r * 0.09) +
          tint * 0.8 +
          r * (stone[2] - rgb[2]) +
          (wet ? 56 : 0);
      }
    }
    c.putImageData(img, 0, 0);
    // Only copy the bare ground on winter tiles that actually contain a home.
    const groundSnow =
      winter && sites.some((s) => s.type === "home" && near(s.x, s.y, s.size * 110))
        ? c.createPattern(surface, "no-repeat")
        : null;
    c.setTransform(z, 0, 0, z, -X * z, -Y * z);
    c.lineCap = c.lineJoin = "round";
    function lattice(g, pad, fn) {
      for (let j = Math.floor((Y - pad) / g); j * g < Y + range + pad; j++)
        for (let i = Math.floor((X - pad) / g); i * g < X + range + pad; i++) {
          const x = (i + hash(i, j) * 0.97) * g,
            y = (j + hash(j + 62, i) * 0.97) * g;
          fn(x, y, hash(i + 89, j + 819), i, j);
        }
    }
    if (z >= 0.5) {
      const size = z >= 2 ? 5 : z >= 1 ? 7 : 11;
      lattice(size, 32, (x, y, r, i, j) => {
        const id = cell(x, y);
        const dx = (h[id - 1] - h[id + 1]) / (spacing * 2),
          dy = (h[id - n] - h[id + n]) / (spacing * 2);
        const slope = Math.sqrt(dx * dx + dy * dy);
        // Hatching follows the fall line. A halo includes strokes originating outside the tile.
        if (rock[id] > 0.22 && slope > 0.9 && r < 0.31) {
          c.save();
          c.translate(x, y);
          c.rotate(Math.atan2(dy, dx) - Math.PI / 2);
          const k = 0.48 + hash(i + 34, j) * 0.56;
          c.scale(k, k);
          const edge = hash(i, j + 13) * 7;
          line(
            c,
            "M-9 -5 L-3 -8 6 -6 10 -2 6 " + (7 + edge) + " 1 11 -7 8Z",
            "#55432cbf",
            1,
            dx + dy > 0 ? face[0] : face[1],
          );
          line(
            c,
            "M-9 -5L-3 -8 6 -6 10 -2 3 -3 -2 0Z",
            winter ? "#52657c8f" : "#5d4e3b9c",
            0.75,
            face[2],
          );
          line(c, "M-2 0L-1 4 -3 9 M1 0L0 6 M4 -1L4 5 2 9 M7 0L5 6", "#433728bb", 0.85);
          c.restore();
        } else if (
          slope > 0.29 &&
          r < Math.min(rock[id] > 0.1 ? 0.71 : 0.43, (slope - 0.24) * 0.63)
        ) {
          const a = Math.atan2(dy, dx),
            cs = Math.cos(a),
            sn = Math.sin(a);
          const length = (4 + 9 * hash(i, 7 + j)) * (slope > 1 ? 1.05 : 1);
          c.lineWidth = slope > 1 ? 0.9 : 0.62;
          c.strokeStyle = winter
            ? dx + dy < 0
              ? "#ffffffa6"
              : "#526f925f"
            : dry
              ? dx + dy < 0
                ? "#ffeac08f"
                : "#813d1e65"
              : dx + dy < 0
                ? "#fff6cb85"
                : slope > 1 && rock[id] > 0.1
                  ? "#463826a0"
                  : "#56472677";
          c.beginPath();
          for (let t = -2; t <= 2; t++) {
            const b = x + sn * t * 1.95,
              d = y - cs * t * 1.95,
              L = length * (0.45 + hash(i + t, j + 2) * 0.7);
            c.moveTo(b, d);
            c.quadraticCurveTo(b + cs * L * 0.4 + 1, d + sn * L * 0.4, b + cs * L, d + sn * L);
          }
          c.stroke();
          if (slope > 1) {
            c.strokeStyle = winter ? "#f8ffff9b" : "#fff0c47a";
            c.lineWidth = 0.6;
            c.beginPath();
            c.moveTo(x + 1, y);
            c.lineTo(x + cs * length + 1, y + sn * length);
            c.stroke();
          }
        } else if (r < 0.19 && base !== "paper") {
          c.lineWidth = 0.7;
          c.strokeStyle = base === "snow" ? "#67686366" : "#60512b80";
          c.beginPath();
          if (dry) {
            c.strokeStyle = "#a4643177";
            c.moveTo(x - 3, y + 0.6);
            c.quadraticCurveTo(x, y + 0.9, x + 5, y - 1.6);
            if (r < 0.07) {
              c.moveTo(x - 2, y + 2.6);
              c.quadraticCurveTo(x, y + 3, x + 3, y + 1.4);
            }
          } else if (winter || base === "rock") {
            if (winter) c.strokeStyle = "#6b8bae59";
            c.moveTo(x - 2, y);
            c.lineTo(x + 2, y - 0.5);
          } else
            for (let t = -1; t <= 1; t++) {
              c.moveTo(x + t, y);
              c.lineTo(x + t * 2, y - 1.5 - hash(i + t, j) * 2);
            }
          c.stroke();
          if (r < 0.035) disk(c, x - 1, y - 3, 1.15, winter ? "#ffffff" : "#f9e3a8");
        }
      });
    }
    function near(x, y, r) {
      return x + r >= X && x - r < X + range && y + r >= Y && y - r < Y + range;
    }
    if (dry && demo && z >= 0.5) {
      // Small, wind-swept outcrops and scrub replace the demo's woodland.
      lattice(48, 22, (x, y, r, i, j) => {
        if (r > 0.29 || reserved(x, y) || rock[cell(x, y)] > 0.18) return;
        if (
          edit.some((s) => {
            check.lineWidth = 2 * s.radius + 20;
            return check.isPointInStroke(s.p, x, y);
          })
        )
          return;
        const k = 0.48 + hash(j + 3, i) * 0.65;
        c.save();
        c.translate(x, y);
        c.scale(k, k);
        line(c, "M-5 0Q4 -2 12 3L0 2Z", null, 0, "#91501b55");
        if (r < 0.17) {
          line(c, "M-8 0L-4 -5 1 -6 6 -4 7 0 2 1Z", "#824123", 0.66, "#c57b43");
          line(c, "M-8 0L-4 -5 1 -6 6 -4 -2 -2Z", "#824123", 0.52, "#f7c581");
          disk(c, 9, 1, 1.3, "#a76640");
        } else {
          line(
            c,
            "M0 0Q-5 -3 -9 -5Q-4 -6 -2 -3L-2 -10L1 -3Q2 -6 6 -8L3 -2 8 -4 3 0Z",
            "#654122",
            0.63,
            "#9f944e",
          );
          line(c, "M-2 -5L0 -1 M3 -4L2 -1", "#ffd894", 0.8);
        }
        c.restore();
      });
    }
    if (demo) {
      fields.forEach((f, i) => {
        if (near(126, 696, 338)) crop(c, plots[i], f[1], f[2], 115, 679, 356, climate);
      });
      trail.forEach((color, i) => drawStroke({ p: roads }, [12, 10, 6, 4][i], color));
    }
    function onRoute(x, y, margin) {
      if (!demo || x < -320 || x > 910 || y < 300 || y > 1040) return false;
      check.lineWidth = margin * 2 + 10;
      return check.isPointInStroke(roads, x, y);
    }
    function reserved(x, y) {
      return (
        demo &&
        (oval(x, y, cottage.x, cottage.y - 13, 54, 46) < 1 ||
          oval(x, y, 864, 391, 51, 41) < 1 ||
          onRoute(x, y, 13) ||
          (x < 340 && y > 463 && plots.some((p) => check.isPointInPath(p, x, y))))
      );
    }
    function drawStroke(s, w, color) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke(s.p);
    }
    for (const s of edit) {
      if (s.kind === "field") {
        // Snap the crop origin to its rotated grid to bound work for very long strokes.
        const co = Math.cos(0.44),
          si = Math.sin(0.44);
        const u = Math.round(((X + range / 2) * co + (Y + range / 2) * si) / 8) * 8;
        const v = Math.round(((Y + range / 2) * co - (X + range / 2) * si) / 8) * 8;
        const cx = u * co - v * si,
          cy = u * si + v * co,
          radius = Math.ceil((range * 0.71 + 12) / 8) * 8;
        // A stroke mask keeps the rows anchored as it crosses tile borders.
        const layer = canvas(px, px),
          ctx = layer.getContext("2d");
        ctx.setTransform(z, 0, 0, z, -X * z, -Y * z);
        const box = new Path2D();
        box.rect(X - 5, Y - 5, range + 10, range + 10);
        crop(ctx, box, 0.44, 0, cx, cy, radius, climate, true, z >= 0.5);
        ctx.globalCompositeOperation = "destination-in";
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.lineWidth = s.radius * 2;
        ctx.stroke(s.p);
        drawStroke(s, s.radius * 2 + 5, winter ? "#66737d" : "#7c5e36");
        drawStroke(s, s.radius * 2 + 3, winter ? "#fbfdff" : "#e5c688");
        c.drawImage(layer, X, Y, range, range);
      }
      if (s.kind === "road" && (winter || dry))
        trail.forEach((color, i) => drawStroke(s, [12, 10, 6, 4][i], color));
      else if (s.kind === "road") {
        drawStroke(s, 12, "#946839");
        drawStroke(s, 10, "#f3d09a");
        drawStroke(s, 5, "#deb67e");
      }
    }
    if (winter && z >= 0.5) {
      // Alternating tracks in the packed snow. Keep the pattern anchored to the path.
      c.save();
      c.lineCap = "round";
      for (const path of [
        ...(demo ? [roads] : []),
        ...edit.filter((s) => s.kind === "road").map((s) => s.p),
      ]) {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(side * 0.89, 0);
          c.setLineDash([0.86, 8.34]);
          c.lineDashOffset = side * 2.3;
          c.strokeStyle = "#587291aa";
          c.lineWidth = 1.28;
          c.stroke(path);
          c.translate(-0.15, 0.84);
          c.strokeStyle = "#ffffffeb";
          c.lineWidth = 0.52;
          c.stroke(path);
          c.restore();
        }
      }
      c.restore();
    }
    const vegetation = edit.filter((s) =>
      ["forest", "shrubs", "clear", "field", "road", "home", "cave"].includes(s.kind),
    );
    function planted(x, y, kind) {
      for (let j = vegetation.length - 1; j >= 0; j--) {
        const s = vegetation[j];
        const [left, top, right, bottom] = s.box;
        if (x < left + 100 || x > right - 100 || y < top + 100 || y > bottom - 100) continue;
        check.lineWidth =
          s.kind === "road"
            ? 36
            : ["home", "cave"].includes(s.kind)
              ? s.radius * 1.25 + 23
              : s.radius * 2;
        if (check.isPointInStroke(s.p, x, y)) return s.kind === kind;
      }
      return null;
    }
    function stamp(x, y, r, index, bush = false) {
      const size = r * 1.52;
      if (z < 0.5) {
        disk(c, x + 3, y + 4, r * 0.53, "#54492b77");
        disk(c, x, y, r * 0.54, winter ? "#46545d" : "#464822");
        disk(c, x - 1, y - 2, r * 0.46, winter ? "#ddeaf1" : bush ? "#658045" : "#858939");
        return;
      }
      c.drawImage(sprite(index, bush, climate), x - size * 0.4375, y - size * 0.4375, size, size);
    }
    const wild = demo && !["sand", "paper"].includes(base);
    if (wild || vegetation.some((s) => s.kind === "forest"))
      lattice(20, 60, (x, y, r, i, j) => {
        const added = planted(x, y, "forest");
        if (!added) {
          if (added === false || !wild) return;
          const cover = noise(x, y, 105) * 0.55 + noise(x, y, 47) * 0.33;
          const region = Math.min(
            oval(x, y, 569, 86, 154, 257, -0.4),
            oval(x, y, 88, 154, 126, 290, -0.26),
            oval(x, y, 1038, 554, 171, 126, 0.64),
            oval(x, y, 828, 820, 170, 155, 0.53),
          );
          const woodland = region < 0.89 + cover * 2 || noise(x, y, 248) + cover > 0.38;
          if (r > (woodland ? 0.82 : cover > 0.13 ? 0.083 : 0.012) || reserved(x, y)) return;
        }
        stamp(x, y, 23 + hash(i + 8, j) * 20, Math.floor(hash(j + 13, i) * 16));
      });
    if ((z >= 0.5 && wild) || vegetation.some((s) => s.kind === "shrubs"))
      lattice(9, 29, (x, y, r, i, j) => {
        const added = planted(x, y, "shrubs");
        if (added === false) return;
        if (added === null) {
          if (!wild || r > 0.45 || z < 0.5) return;
          const hedge =
            x > 100 && x < 160 && Math.abs(x - 151 + (y - 533) * 0.24) < 8 && y > 524 && y < 715;
          if (!hedge && (noise(x, y, 42) + noise(x, y, 16) * 0.46 < 0.41 || reserved(x, y))) return;
        } else if (r > 0.76) return;
        stamp(x, y, 10 + hash(i + 44, j) * 10, Math.floor(hash(i, j + 13) * 12), true);
      });
    for (const { x, y, type, size, gate } of sites) {
      if (near(x, y, size * 110)) entrance(c, x, y, type, size, base, groundSnow, gate);
    }
    return surface;
  }
  return render;
}
