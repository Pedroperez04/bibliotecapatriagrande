import * as THREE from "three";
import type { BookItem } from "../types/library";

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

export interface WoodTextures {
  oakMap: THREE.CanvasTexture;
  oakBump: THREE.CanvasTexture;
  planksMap: THREE.CanvasTexture;
  planksBump: THREE.CanvasTexture;
  darkTrimMap: THREE.CanvasTexture;
  pagesMap: THREE.CanvasTexture;
}

export function createWoodTextures(maxAnisotropy: number): WoodTextures {
  const [oakCanvas, oakCtx] = createCanvas(512, 512);
  const [bumpCanvas, bumpCtx] = createCanvas(512, 512);

  oakCtx.fillStyle = "#8f653e";
  oakCtx.fillRect(0, 0, 512, 512);
  bumpCtx.fillStyle = "#808080";
  bumpCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.032) * 0.5 + Math.sin(y * 0.11 + 1.4) * 0.35 + (hash2d(y, 3.1) - 0.5) * 0.3;
    const tone = Math.round(wave * 18);
    const r = Math.min(255, Math.max(0, 146 + tone));
    const g = Math.min(255, Math.max(0, 102 + Math.round(tone * 0.78)));
    const b = Math.min(255, Math.max(0, 62 + Math.round(tone * 0.55)));
    oakCtx.fillStyle = `rgb(${r},${g},${b})`;
    oakCtx.fillRect(0, y, 512, 2);

    const bv = Math.min(255, Math.max(0, 128 + tone * 2));
    bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bumpCtx.fillRect(0, y, 512, 2);
  }

  for (let i = 0; i < 140; i++) {
    const x = hash2d(i, 1.7) * 512;
    const y = hash2d(i, 9.3) * 512;
    const len = 40 + hash2d(i, 5.1) * 180;
    oakCtx.strokeStyle = i % 2 === 0 ? "rgba(72, 44, 22, 0.14)" : "rgba(196, 152, 102, 0.11)";
    oakCtx.lineWidth = 1 + hash2d(i, 2.2) * 1.6;
    oakCtx.beginPath();
    oakCtx.moveTo(x, y);
    oakCtx.bezierCurveTo(x + len * 0.33, y + 1.8, x + len * 0.66, y - 1.8, x + len, y + 0.6);
    oakCtx.stroke();
  }

  const oakMap = new THREE.CanvasTexture(oakCanvas);
  oakMap.colorSpace = THREE.SRGBColorSpace;
  oakMap.wrapS = THREE.RepeatWrapping;
  oakMap.wrapT = THREE.RepeatWrapping;
  oakMap.anisotropy = maxAnisotropy;

  const oakBump = new THREE.CanvasTexture(bumpCanvas);
  oakBump.wrapS = THREE.RepeatWrapping;
  oakBump.wrapT = THREE.RepeatWrapping;
  oakBump.anisotropy = maxAnisotropy;

  const [planksCanvas, pCtx] = createCanvas(1024, 512);
  const [pBumpCanvas, pBCtx] = createCanvas(1024, 512);
  const plankCount = 12;
  const pw = 1024 / plankCount;

  pBCtx.fillStyle = "#848484";
  pBCtx.fillRect(0, 0, 1024, 512);

  for (let p = 0; p < plankCount; p++) {
    const x0 = Math.floor(p * pw);
    const w = Math.ceil(pw);
    const shift = (hash2d(p, 7.3) - 0.5) * 18;
    const baseR = Math.round(118 + shift);
    const baseG = Math.round(81 + shift * 0.75);
    const baseB = Math.round(49 + shift * 0.5);
    pCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    pCtx.fillRect(x0, 0, w, 512);

    for (let x = 0; x < w; x += 2) {
      const grain = Math.sin((x + p * 19) * 0.24) * 7 + (hash2d(x + x0, p * 4.2) - 0.5) * 9;
      pCtx.fillStyle = grain > 0 ? `rgba(195,148,96,${Math.abs(grain) * 0.011})` : `rgba(52,30,14,${Math.abs(grain) * 0.014})`;
      pCtx.fillRect(x0 + x, 0, 2, 512);
    }

    pCtx.fillStyle = "rgba(38, 22, 10, 0.52)";
    pCtx.fillRect(x0, 0, 3, 512);
    pCtx.fillStyle = "rgba(186, 142, 92, 0.14)";
    pCtx.fillRect(x0 + 3, 0, 2, 512);

    pBCtx.fillStyle = "#222222";
    pBCtx.fillRect(x0, 0, 3, 512);
  }

  const topAO = pCtx.createLinearGradient(0, 0, 0, 140);
  topAO.addColorStop(0, "rgba(22, 13, 6, 0.58)");
  topAO.addColorStop(1, "rgba(22, 13, 6, 0)");
  pCtx.fillStyle = topAO;
  pCtx.fillRect(0, 0, 1024, 140);

  const botAO = pCtx.createLinearGradient(0, 410, 0, 512);
  botAO.addColorStop(0, "rgba(22, 13, 6, 0)");
  botAO.addColorStop(1, "rgba(22, 13, 6, 0.42)");
  pCtx.fillStyle = botAO;
  pCtx.fillRect(0, 410, 1024, 102);

  const sideL = pCtx.createLinearGradient(0, 0, 96, 0);
  sideL.addColorStop(0, "rgba(20, 12, 6, 0.5)");
  sideL.addColorStop(1, "rgba(20, 12, 6, 0)");
  pCtx.fillStyle = sideL;
  pCtx.fillRect(0, 0, 96, 512);

  const sideR = pCtx.createLinearGradient(928, 0, 1024, 0);
  sideR.addColorStop(0, "rgba(20, 12, 6, 0)");
  sideR.addColorStop(1, "rgba(20, 12, 6, 0.5)");
  pCtx.fillStyle = sideR;
  pCtx.fillRect(928, 0, 96, 512);

  const planksMap = new THREE.CanvasTexture(planksCanvas);
  planksMap.colorSpace = THREE.SRGBColorSpace;
  planksMap.anisotropy = maxAnisotropy;

  const planksBump = new THREE.CanvasTexture(pBumpCanvas);
  planksBump.anisotropy = maxAnisotropy;

  const [darkCanvas, dCtx] = createCanvas(256, 512);
  dCtx.fillStyle = "#2f2c27";
  dCtx.fillRect(0, 0, 256, 512);
  for (let x = 0; x < 256; x += 2) {
    const g = (hash2d(x, 12.1) - 0.5) * 14;
    const c = Math.round(47 + g);
    dCtx.fillStyle = `rgb(${c},${Math.max(0, c - 3)},${Math.max(0, c - 7)})`;
    dCtx.fillRect(x, 0, 2, 512);
  }
  const darkTrimMap = new THREE.CanvasTexture(darkCanvas);
  darkTrimMap.colorSpace = THREE.SRGBColorSpace;
  darkTrimMap.anisotropy = maxAnisotropy;

  const [pagesCanvas, pgCtx] = createCanvas(128, 256);
  pgCtx.fillStyle = "#efe7d3";
  pgCtx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 3) {
    const alpha = 0.06 + hash2d(x, 4.4) * 0.1;
    pgCtx.fillStyle = `rgba(92, 74, 52, ${alpha})`;
    pgCtx.fillRect(x, 0, 1, 256);
  }
  const pagesMap = new THREE.CanvasTexture(pagesCanvas);
  pagesMap.colorSpace = THREE.SRGBColorSpace;
  pagesMap.anisotropy = maxAnisotropy;

  return { oakMap, oakBump, planksMap, planksBump, darkTrimMap, pagesMap };
}

export function createPlaqueTexture(label: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 96);
  const grad = ctx.createLinearGradient(0, 0, 512, 96);
  grad.addColorStop(0, "#9d7e42");
  grad.addColorStop(0.45, "#d2b46d");
  grad.addColorStop(0.65, "#b89652");
  grad.addColorStop(1, "#8c6d34");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 96);

  ctx.strokeStyle = "rgba(44, 30, 10, 0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 80);

  ctx.fillStyle = "#261b0b";
  ctx.font = '600 34px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label.toUpperCase(), 256, 51, 460);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0.2;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function darkenHex(hex: string, factor: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#244340";
  const r = Math.round(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) * factor);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function wrapSpineLines(title: string, maxCharsPerLine: number): string[] {
  const cleaned = title.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxCharsPerLine) return [cleaned];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === 1) break;
    }
  }
  if (current) {
    if (lines.length === 1) {
      const restIndex = cleaned.indexOf(current, lines[0].length);
      const rest = restIndex >= 0 ? cleaned.slice(restIndex).trim() : current;
      lines.push(rest.length > maxCharsPerLine + 4 ? rest.slice(0, maxCharsPerLine + 2).trim() + "…" : rest);
    } else {
      lines.push(current.length > maxCharsPerLine + 4 ? current.slice(0, maxCharsPerLine + 2).trim() + "…" : current);
    }
  }
  return lines.slice(0, 2);
}

export function createSpineTexture(book: BookItem, maxAnisotropy: number, compact = false): THREE.CanvasTexture {
  const w = compact ? 128 : 224;
  const h = compact ? 512 : 896;
  const scale = w / 256;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.scale(scale, scale);
  let base = book.spineColor || "#244340";
  let lum = relativeLuminance(base);

  if (lum > 0.20 && lum < 0.36) {
    base = darkenHex(base, 0.72);
    lum = relativeLuminance(base);
  }

  const isLightSpine = lum >= 0.32;
  const fg = isLightSpine ? "#171512" : "#f7f1e1";
  const ruleColor = isLightSpine ? "rgba(23, 21, 18, 0.42)" : "rgba(238, 212, 152, 0.52)";

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 1024);

  const shade = ctx.createLinearGradient(0, 0, 256, 0);
  shade.addColorStop(0, "rgba(0,0,0,0.28)");
  shade.addColorStop(0.12, "rgba(255,255,255,0.08)");
  shade.addColorStop(0.5, "rgba(255,255,255,0.0)");
  shade.addColorStop(0.88, "rgba(0,0,0,0.08)");
  shade.addColorStop(1, "rgba(0,0,0,0.32)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 1024);

  for (let y = 0; y < 1024; y += 4) {
    const n = hash2d(y, book.id % 97);
    ctx.fillStyle = n > 0.5 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.022)";
    ctx.fillRect(0, y, 256, 2);
  }

  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(28, 62);
  ctx.lineTo(228, 62);
  ctx.moveTo(28, 76);
  ctx.lineTo(228, 76);
  ctx.moveTo(28, 948);
  ctx.lineTo(228, 948);
  ctx.moveTo(28, 962);
  ctx.lineTo(228, 962);
  ctx.stroke();

  const titleLines = wrapSpineLines(book.title, 26);

  ctx.save();
  ctx.translate(128, 492);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (titleLines.length === 1) {
    ctx.font = '600 46px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(titleLines[0], 0, book.author ? -18 : 0, 740);
    if (book.author) {
      ctx.globalAlpha = 0.86;
      ctx.font = '600 22px "Instrument Sans", sans-serif';
      const shortAuthor = book.author.length > 30 ? book.author.slice(0, 28).trim() + "…" : book.author;
      ctx.fillText(shortAuthor.toUpperCase(), 0, 32, 680);
    }
  } else {
    ctx.font = '600 38px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(titleLines[0], 0, -34, 740);
    ctx.fillText(titleLines[1], 0, 8, 740);
    if (book.author) {
      ctx.globalAlpha = 0.84;
      ctx.font = '600 20px "Instrument Sans", sans-serif';
      const shortAuthor = book.author.length > 30 ? book.author.slice(0, 28).trim() + "…" : book.author;
      ctx.fillText(shortAuthor.toUpperCase(), 0, 50, 680);
    }
  }
  ctx.restore();

  if (book.publisher) {
    ctx.fillStyle = fg;
    ctx.globalAlpha = 0.78;
    ctx.font = '600 20px "Instrument Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const pub = book.publisher.slice(0, 10).toUpperCase();
    ctx.fillText(pub, 128, 912, 192);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFallbackCoverTexture(book: BookItem, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(384, 576);
  ctx.fillStyle = book.spineColor || "#244340";
  ctx.fillRect(0, 0, 384, 576);

  ctx.strokeStyle = "rgba(244, 236, 216, 0.42)";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 336, 528);
  ctx.strokeRect(32, 32, 320, 512);

  ctx.fillStyle = book.spineText || "#f4ecd8";
  ctx.textAlign = "center";
  ctx.font = '600 34px "Cormorant Garamond", Georgia, serif';
  const words = book.title.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (test.length > 18 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 4).forEach((l, i) => {
    ctx.fillText(l, 192, 170 + i * 44, 290);
  });

  if (book.author) {
    ctx.font = '500 20px "Instrument Sans", sans-serif';
    ctx.fillText(book.author, 192, 460, 290);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
