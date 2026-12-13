// Draw small ink-and-wash crowns once. All distances are in the sprite's local units.
function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function crown(index: number) {
  const rand = randomSource(6793 + index * 149);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(3, 3);
  ctx.translate(28, 28);
  ctx.lineJoin = ctx.lineCap = "round";
  const hue = 66 + rand() * 26;
  const tint = rand() * 12;
  const ink = "#343825";
  const wash = (light: number) => `hsl(${hue} 24% ${light + tint}%)`;
  function tuft(x: number, y: number, r: number, lobes: number) {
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
  const silhouette = tuft(0, 0, 20, 26);
  ctx.save();
  ctx.translate(6, 7);
  ctx.fillStyle = "rgba(44,55,61,.28)";
  ctx.fill(silhouette);
  ctx.restore();
  ctx.fillStyle = wash(25);
  ctx.fill(silhouette);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.35;
  ctx.stroke(silhouette);
  ctx.clip(silhouette);
  // Clusters on the north-west side catch the light. Leave broken hatching in the shade.
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4 + index;
    const distance = i < 8 ? 15 : i < 11 ? 7 : 2;
    const x = Math.cos(angle) * distance - 1.6,
      y = Math.sin(angle) * distance - 2;
    const r = 6 + rand() * 3.5;
    const cluster = tuft(x, y, r, 12);
    ctx.fillStyle = wash(38 + (i >= 8 ? 6 : 0) - (x + y) * 0.43);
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
    ctx.restore();
  }
  return canvas;
}

let crowns: HTMLCanvasElement[] | undefined;
export function woodlandCrowns() {
  return (crowns ??= Array.from({ length: 12 }, (_, i) => crown(i)));
}

let paper: string | undefined;
export function paperTexture() {
  if (paper) return paper;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const rand = randomSource(617);
  for (let i = 0; i < 53000; i++) {
    ctx.fillStyle = rand() < 0.52 ? "rgba(102,75,43,.12)" : "rgba(255,249,217,.25)";
    ctx.fillRect(rand() * 512, rand() * 512, rand() * 1.8, rand() * 1.8);
  }
  for (let i = 0; i < 120; i++) {
    const x = rand() * 512,
      y = rand() * 512;
    ctx.fillStyle = "rgba(102,75,43,.23)";
    for (let j = 0; j < 20; j++) {
      ctx.fillRect(x + (rand() - rand()) * 16, y + (rand() - rand()) * 12, rand() * 2, rand() * 2);
    }
  }
  paper = "url(" + canvas.toDataURL() + ")";
  return paper;
}
