// Run with Node.js, @napi-rs/canvas 1.2.1, Menlo, avifenc and webpmux.
// npm install --no-save --package-lock=false @napi-rs/canvas@1.2.1
// node scripts/render.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, Path2D } from "@napi-rs/canvas";

const frameMs = 50,
  duration = 24;
const canvas = createCanvas(2160, 740);
const c = canvas.getContext("2d");
const { sin, cos, sqrt, hypot, pow, abs, exp, atan2, max, min, PI, floor } = Math,
  TAU = PI * 2,
  CX = 796,
  CY = 185,
  R = 139,
  CS = cos(0.352),
  SN = sin(0.352),
  tilt = 0.273,
  ct = sqrt(1 - tilt * tilt);
c.scale(2, 2);
const clamp = (x) => min(1, max(0, x)),
  lerp = (x, y, t) => x + (y - x) * t,
  smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
  sq = (x) => x * x,
  wrap = (x) => atan2(sin(x), cos(x));
let seed = 678;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
function radial(x, y, r, rgb, alpha) {
  if (alpha <= 0.001) return;
  let g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(" + rgb + "," + alpha + ")");
  g.addColorStop(0.38, "rgba(" + rgb + "," + alpha * 0.46 + ")");
  g.addColorStop(1, "rgba(" + rgb + ",0)");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function circle(x, y, r, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function star(x, y, r, a) {
  radial(x, y, r * 2.6, "179,130,255", 0.35 * a);
  c.fillStyle = "rgba(245,228,255," + a + ")";
  c.beginPath();
  c.moveTo(x - r, y);
  for (let [u, v] of [
    [0, -1.36],
    [1, 0],
    [0, 1.36],
    [-1, 0],
  ])
    c.quadraticCurveTo(x, y, x + u * r, y + v * r);
  c.fill();
}
const stars = Array.from({ length: 640 }, () => [
  random() * 1080,
  random() * 370,
  0.36 + random() ** 4 * 1.09,
  random() * TAU,
  1 + floor(random() * 4),
]);
const bright = [
  [50, 59, 5],
  [279, 36, 3],
  [440, 68, 8],
  [540, 114, 4],
  [87, 319, 5],
  [403, 325, 6],
  [607, 59, 7],
  [960, 321, 8],
  [1032, 214, 5],
  [532, 336, 4],
  [974, 44, 3],
];
const commands = ["ls -la", "pwd", "whoami", "cd ..", "ps aux", "uname", "df -h", "0xstad"];
const font = " .:-=+*ox%#@0";
const palettes = [
  [
    "#34205d",
    "#4e2d90",
    "#6941c0",
    "#8248f4",
    "#9862ff",
    "#ac79ff",
    "#c18cff",
    "#cfa2ff",
    "#dfbbff",
    "#f2d8ff",
    "#faedff",
    "#fffaff",
  ],
  [
    "#481754",
    "#722077",
    "#a4348f",
    "#c44799",
    "#e767a3",
    "#ff80aa",
    "#ff9cae",
    "#ffb4be",
    "#ffcbbf",
    "#ffd6bd",
    "#ffe7d1",
    "#fff8e8",
  ],
  [
    "#252465",
    "#513d9f",
    "#644fd7",
    "#7558f0",
    "#806bff",
    "#958eff",
    "#a5a4ff",
    "#a8bdff",
    "#b7d6ff",
    "#cae9ff",
    "#ddfaff",
    "#ffffff",
  ],
];
for (let i = 1; i < 16; i++) {
  palettes.push(
    palettes[0].map((hex, k) => {
      let cold = parseInt(hex.slice(1), 16),
        hot = parseInt(palettes[1][k].slice(1), 16);
      return (
        "rgb(" +
        [16, 8, 0]
          .map((b) => Math.round(lerp((cold >> b) & 255, (hot >> b) & 255, i / 16)))
          .join(",") +
        ")"
      );
    }),
  );
}
const tint = (e) => (e < 0.03125 ? 0 : e >= 0.96875 ? 1 : 2 + Math.round(e * 16));
const atlas = createCanvas(font.length * 24, palettes.length * 12 * 26);
const pen = atlas.getContext("2d");
pen.font = "bold 17px Menlo,monospace";
pen.textBaseline = "middle";
pen.textAlign = "center";
for (let p = 0; p < palettes.length; p++)
  for (let b = 0; b < 12; b++)
    for (let i = 0; i < font.length; i++) {
      pen.fillStyle = palettes[p][b];
      pen.fillText(font[i], i * 24 + 12, (p * 12 + b) * 26 + 13);
    }
function glyph(ch, x, y, b, p = 0, k = 1) {
  c.drawImage(
    atlas,
    24 * font.indexOf(ch),
    26 * (p * 12 + min(11, max(0, b | 0))),
    24,
    26,
    x - 6 * k,
    y - 6.5 * k,
    12 * k,
    13 * k,
  );
}
// Cache latitude and longitude for each visible ASCII cell on the sphere.
const grid = [];
for (let j = -24; j <= 24; j++)
  for (let i = -35; i <= 35; i++) {
    let dx = i * 4.12,
      dy = j * 5.94,
      x = (CS * dx - SN * dy) / R,
      y = (SN * dx + CS * dy) / R,
      r2 = x * x + y * y;
    if (r2 > 1) continue;
    let z = sqrt(1 - r2),
      lon = atan2(x, z * ct + y * tilt),
      lat = y * ct - z * tilt;
    grid.push({
      X: CX + dx,
      Y: CY + dy,
      x,
      y,
      lat,
      lon,
      z,
      edge: r2 ** 18,
      theta: atan2(dy, dx),
      n: random(),
    });
  }
// Each ring advances a whole number of particle spacings per loop.
const dust = [];
for (let [r1, r2, n, b] of [
  [154, 171, 156, 2.9],
  [176, 195, 345, 6.8],
  [196, 202, 130, 4.1],
  [211, 215, 125, 4.8],
  [222, 232, 222, 6],
  [244, 249, 136, 5],
  [256, 261, 70, 2.9],
]) {
  for (let j = 0; j < Math.round(n / 23); j++) {
    let r = lerp(r1, r2, (j + random()) / Math.round(n / 23)),
      num = 20 + floor(random() * 7);
    let rate = Math.round(num * 1.55 * pow(220 / r, 1.5)) / num,
      base = random() * TAU;
    for (let i = 0; i < num; i++)
      dust.push({
        r,
        a: (i * TAU) / num + base,
        rate,
        brightness: b + 1.9 * sin(9 * r),
        h: 1.6 * cos(37 * r),
      });
  }
}
const project = (x, y) => [CX + x * CS + y * SN, CY - x * SN + y * CS];
function background(u, e) {
  c.fillStyle = "#0d0819";
  c.fillRect(0, 0, 1080, 370);
  radial(790, 184, 593, "68,22,140", 0.51);
  radial(800, 177, 248, "120,45,255", 0.7);
  radial(787, 165, 365, "137,23,92", e * 0.61);
  for (let [x, y, r, a, f] of stars) {
    let b = (0.46 + 0.29 * sin(f * u + a)) * (x > 45 && x < 490 && y > 58 && y < 302 ? 0.17 : 1);
    c.fillStyle = "rgba(209,185,255," + b + ")";
    c.fillRect(x, y, r * 1.5, r * 1.5);
  }
  for (let [x, y, r] of bright) star(x, y, r, 0.64 + 0.35 * sin(u * 4 + y * 0.7));
}

function solar(t, u, e) {
  if (e < 0.001) return;
  let a = -1.56 + 1.72 * Math.tanh((t - 17) * 0.35),
    x = CX + cos(a) * (R + 1),
    y = CY + sin(a) * (R + 1);
  radial(CX, CY, 262, "255,79,133", e * 0.8);
  radial(x, y, 186, "255,110,93", e * 0.86);
  radial(x, y, 67, "255,193,148", e * 0.93);
  for (let j = 0; j < 437; j++) {
    let w = (j * TAU) / 437,
      pulse = 0.5 + 0.5 * sin(18 * w + u * 5 + 2 * sin(8 * w - u * 3)),
      f = 0.5 + 0.5 * sin(w * 149 - u * 6),
      radius = R + 1 + e * f * (8 + pulse ** 4 * 20),
      b = 7 - 5 * f + 2 * cos(w - a);
    c.globalAlpha = e;
    glyph(
      j % 4 === 0 ? "+" : f > 0.62 ? "." : "*",
      CX + cos(w) * radius,
      CY + sin(w) * radius,
      b,
      1,
      0.8 + e * 0.24,
    );
  }
  c.globalAlpha = 1;
}
function planet(t, u, e) {
  let g = c.createRadialGradient(CX - 74, CY - 86, 4, CX - 52, CY - 56, 202);
  g.addColorStop(0, "#6325ad");
  g.addColorStop(0.52, "#34136b");
  g.addColorStop(0.85, "#170a31");
  g.addColorStop(1, "#100720");
  circle(CX, CY, R - 0.5, g);
  if (e > 0.001) circle(CX, CY, R - 0.5, "rgba(9,4,24," + e + ")");
  let rotation = u * 2,
    theta = -1.56 + 1.72 * Math.tanh((t - 17) * 0.35);
  for (let q of grid) {
    let { X, Y, x, y, z, lat, lon, edge, n } = q;
    let a = lon - rotation - 0.08 * sin(9 * lat + 3 * u),
      v = lat;
    let b =
      v +
      0.027 * sin(5 * a + v * 11 + u) +
      0.014 * sin(11 * a - v * 34) +
      0.007 * sin(23 * a + v * 12 - u * 2);
    let value =
      0.68 +
      0.15 * sin(b * 24 + 0.7 * sin(v * 13)) +
      0.105 * sin(b * 63 + sin(a * 5) * 0.63) +
      0.075 * sin(b * 107 + sin(6 * a)) +
      0.074 * cos(13 * a + b * 35) +
      0.052 * sin(22 * a - 19 * v);
    let sunlight = clamp(-x * 0.39 - y * 0.82 + z * 0.42),
      shadow = lat > 0.055 && lat < 0.165 && y > 0.16 ? 0.76 : 1;
    let L = (0.135 + 0.95 * sunlight) * value * shadow + edge * 0.46;
    let hot = clamp(1.1 * edge + max(0, cos(q.theta - theta)) ** 4 * (edge * 0.3 + 0.09));
    L = clamp(lerp(L, 0.022 + 0.028 * value + hot * 0.84, e) + (n - 0.5) * 0.118);
    if (L < 0.067 && n < 0.68) continue;
    let ch = "..::+*ox0%##@@"[min(13, floor(L * 14))],
      p = tint(e);
    glyph(ch, X, Y, 12 * L, p, 0.96);
  }
  if (e > 0.02) {
    let x = CX + cos(theta) * (R + 1),
      y = CY + sin(theta) * (R + 1);
    radial(x, y, 33, "255,181,143", 0.95 * e);
    star(x, y, 12 * e, e);
  }
}
// Use projected distance to keep the letters equally spaced around the ellipse.
const path = [];
function addPoint(x, y, a) {
  const last = path[path.length - 1];
  path.push({ x, y, a, d: last ? last.d + hypot(x - last.x, y - last.y) : 0 });
}
const startAngle = PI - 0.15;
const onRing = (a) => project(246 * cos(a), tilt * 246 * sin(a));
const [endX, endY] = onRing(startAngle);
for (let i = 0; i < 100; i++) {
  const v = i / 100,
    w = 1 - v;
  addPoint(
    458 * w ** 3 + 3 * 522 * v * w * w + 3 * 489 * w * v * v + endX * v ** 3,
    164 * w ** 3 + 3 * 166 * v * w * w + 3 * 296 * w * v * v + endY * v ** 3,
    null,
  );
}
let turn;
for (let i = 0; i <= 960; i++) {
  const a = startAngle - (TAU * i) / 960;
  addPoint(...onRing(a), a);
  if (a >= 0) turn = path.at(-1).d;
}
const lengthPx = path.at(-1).d;
function pointAt(d) {
  let lo = 0,
    hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].d < d) lo = mid;
    else hi = mid;
  }
  const p = path[lo],
    q = path[hi],
    f = (d - p.d) / (q.d - p.d);
  return { x: lerp(p.x, q.x, f), y: lerp(p.y, q.y, f), a: p.a === null ? null : lerp(p.a, q.a, f) };
}
function stream(t) {
  const out = [];
  commands.forEach((cmd, index) => {
    const age = (t + duration - (index * duration) / commands.length + 1.32) % duration,
      center = (age * lengthPx) / 12 - 50;
    if (center > lengthPx + 55) return;
    for (let i = 0; i < cmd.length; i++) {
      const d = center + (i - (cmd.length - 1) / 2) * 14.4;
      if (d <= 0 || d >= lengthPx) continue;
      const { x, y, a } = pointAt(d),
        front = d <= turn,
        corner = smooth((abs(d - turn) - 4) / 40);
      const alpha = smooth(d / 25) * smooth((lengthPx - d) / 64) * (front ? 1 : 0.68);
      const ch = front ? cmd[i] : cmd[cmd.length - 1 - i];
      out.push({
        x,
        y,
        alpha,
        k: front ? 2.07 : 1.78,
        ch,
        a,
        front,
        corner,
        wave: i === floor(cmd.length / 2),
      });
    }
  });
  return out;
}
function rings(u, e, front, letters) {
  const waves = letters.filter((v) => v.wave && v.a !== null);
  for (const q of dust) {
    let a = q.a - u * q.rate,
      dx = cos(a),
      dz = sin(a);
    if (front !== dz > 0) continue;
    let { r, h } = q,
      pulse = 0;
    if (r > 202)
      for (let s of waves) {
        let d = wrap(a - s.a);
        if (d > -0.24 && d < 1.2) {
          let amp =
            s.alpha * exp(-sq((r - 241) / 23)) * exp(-max(0, d) * 2.7) * smooth((d + 0.24) / 0.22);
          pulse += amp;
          h += amp * 7 * sin(13 * d + 0.38 * r);
        }
      }
    let n = sin(13 * a + r * 0.52 + 3 * u) * 0.6 + cos(11 * a - 2 * u + r * 4) * 0.4;
    let [x, y] = project(r * dx, r * dz * tilt + h + 1.4 * n),
      brightness = (q.brightness + 1.46 * n + 0.6) * (front ? 1 : dx > 0 ? 0.74 : 0.92) + pulse * 4;
    if (brightness < 0.57) continue;
    let k = 0.89 + pulse * 0.3 + 0.07 * n;
    glyph(
      ".::-=+*ox%#@"[min(11, floor(brightness))],
      x,
      y,
      brightness + (front ? 0.6 : 0),
      pulse > 0.16 ? 2 : tint(e),
      k,
    );
  }
  for (let l of letters) {
    if (front !== l.front || l.ch === " ") continue;
    c.globalAlpha = l.alpha;
    radial(l.x, l.y, 16, "122,140,255", 0.76);
    if (l.corner < 1) star(l.x, l.y, 6, 1 - l.corner);
    if (l.corner > 0) {
      c.globalAlpha = l.alpha * l.corner;
      c.font = "bold " + l.k * 8.5 + "px Menlo,monospace";
      c.textBaseline = "middle";
      c.textAlign = "center";
      c.lineWidth = 3;
      c.strokeStyle = "rgba(16,6,53,.85)";
      c.strokeText(l.ch, l.x, l.y);
      c.fillStyle = front ? "#ffffff" : "#d1c2ff";
      c.fillText(l.ch, l.x, l.y);
    }
    c.globalAlpha = 1;
  }
}
function lettering() {
  c.save();
  c.translate(-18, 21);
  c.scale(0.965, 0.965);
  c.save();
  c.translate(80, 68);
  c.scale(0.86, 0.86);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = 8.5;
  c.strokeStyle = c.fillStyle = "#b38aff";
  c.beginPath();
  c.roundRect(4, 4, 56, 91, 28);
  c.stroke();
  circle(32, 49.5, 5.6, "#b38aff");
  c.stroke(new Path2D("M81 31L131 94M131 31L81 94"));
  c.strokeStyle = "#f8f3ff";
  c.stroke(new Path2D("M203 36C192 27 155 25 155 45 155 67 205 53 205 78 205 100 166 98 153 88"));
  c.stroke(new Path2D("M244 10V75Q244 100 275 93M225 31H273"));
  c.stroke(
    new Path2D("M297 37C316 25 345 27 345 48V94M345 58H321Q293 58 293 77C293 102 331 100 345 79"),
  );
  c.stroke(new Path2D("M419 2V94M419 47C408 20 366 22 366 63 366 103 406 104 419 79"));
  c.strokeStyle = "#aa76ff";
  c.lineCap = "butt";
  c.stroke(new Path2D("M439 94H481"));
  c.restore();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font = "28px Menlo,monospace";
  c.fillStyle = "#c29aff";
  c.fillText("> whoami", 81, 194);
  c.fillStyle = "#f3eaff";
  c.fillText("I build trading systems", 81, 232);
  c.fillText("and put ASCII in orbit.", 81, 269);
  c.restore();
}
function draw(t) {
  let u = (t * TAU) / duration,
    e = smooth(1 - abs(t - 17) / 4.9),
    letters = stream(t);
  background(u, e);
  solar(t, u, e);
  rings(u, e, false, letters);
  planet(t, u, e);
  rings(u, e, true, letters);
  radial(455, 164, 20, "169,119,255", 0.5 + 0.25 * cos(6 * u));
}

const assets = fileURLToPath(new URL("../assets/", import.meta.url));
const hd = createCanvas(1728, 592);
const full = createCanvas(864, 296);
// The first WebP frame includes the bio. Only the right side changes after that.
const right = createCanvas(full.width - 336, full.height);

function resizeFrame(target, width) {
  const ctx = target.getContext("2d");
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.translate(target.width - width, 0);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, target.height, (14 * width) / full.width);
  ctx.clip();
  ctx.drawImage(canvas, 0, 0, width, target.height);
  ctx.restore();
}

const scratch = mkdtempSync(join(tmpdir(), "orbit-"));
const avifFrames = [];
const webpArgs = [];
try {
  for (let i = 0; i < (duration * 1000) / frameMs; i++) {
    draw((i * frameMs) / 1000);
    lettering();

    resizeFrame(hd, hd.width);
    const png = join(scratch, i + ".png");
    writeFileSync(png, hd.toBuffer("image/png"));
    avifFrames.push(png);

    const target = i === 0 ? full : right;
    resizeFrame(target, full.width);
    const frame = join(scratch, i + ".webp");
    writeFileSync(frame, target.toBuffer("image/webp", i === 0 ? 95 : 70));
    webpArgs.push("-frame", frame, "+" + frameMs + "+" + (full.width - target.width) + "+0+0-b");
  }

  execFileSync(
    "avifenc",
    [
      "--fps", String(1000 / frameMs), "--repetition-count", "infinite",
      "-s", "6", "-q", "52", "--qalpha", "95", "-y", "420",
      ...avifFrames, join(assets, "orbit.avif"),
    ],
    { stdio: "inherit" },
  );
  execFileSync(
    "webpmux",
    [...webpArgs, "-loop", "0", "-bgcolor", "0,0,0,0", "-o", join(assets, "orbit.webp")],
    { stdio: "inherit" },
  );
  copyFileSync(avifFrames[0], join(assets, "orbit.png"));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
