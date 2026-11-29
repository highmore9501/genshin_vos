import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import path from "node:path";
import { COLORS, FONT_FAMILY, KEYCAP_HEIGHT, KEYCAP_WIDTH, LANE_KEYS } from "./layout.mjs";

const SPRITE_SCALE = 2;

export function registerFonts(fontDir) {
  const fontPath = path.join(fontDir, "HYWenHei-Extended.ttf");
  GlobalFonts.registerFromPath(fontPath, FONT_FAMILY);
  return GlobalFonts.families.some((family) => family.family === FONT_FAMILY);
}

export function makeSprite(designWidth, designHeight, draw) {
  const canvas = createCanvas(designWidth * SPRITE_SCALE, designHeight * SPRITE_SCALE);
  const ctx = canvas.getContext("2d");
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  draw(ctx, designWidth, designHeight);
  return { canvas, width: designWidth, height: designHeight };
}

export function fourPointStar(ctx, centerX, centerY, radius, pinch = 0.16) {
  const control = radius * pinch;
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - radius);
  ctx.quadraticCurveTo(centerX + control, centerY - control, centerX + radius, centerY);
  ctx.quadraticCurveTo(centerX + control, centerY + control, centerX, centerY + radius);
  ctx.quadraticCurveTo(centerX - control, centerY + control, centerX - radius, centerY);
  ctx.quadraticCurveTo(centerX - control, centerY - control, centerX, centerY - radius);
  ctx.closePath();
}

function roundedRectPath(ctx, x, y, width, height, radius) {
  const clamped = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + clamped, y);
  ctx.lineTo(x + width - clamped, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + clamped);
  ctx.lineTo(x + width, y + height - clamped);
  ctx.quadraticCurveTo(x + width, y + height, x + width - clamped, y + height);
  ctx.lineTo(x + clamped, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - clamped);
  ctx.lineTo(x, y + clamped);
  ctx.quadraticCurveTo(x, y, x + clamped, y);
  ctx.closePath();
}

function createShortNote() {
  return makeSprite(140, 140, (ctx) => {
    const centerX = 70;
    const centerY = 70;

    const glow = ctx.createRadialGradient(centerX, centerY, 36, centerX, centerY, 68);
    glow.addColorStop(0, "rgba(255,246,214,0.55)");
    glow.addColorStop(0.55, "rgba(255,226,150,0.22)");
    glow.addColorStop(1, "rgba(255,226,150,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.42)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 44, 0, Math.PI * 2);
    ctx.strokeStyle = "#EFEAE0";
    ctx.lineWidth = 6.5;
    ctx.stroke();
    ctx.restore();

    const face = ctx.createRadialGradient(centerX - 6, centerY - 12, 4, centerX, centerY, 40);
    face.addColorStop(0, "#FFF3CE");
    face.addColorStop(0.42, "#FFD06A");
    face.addColorStop(0.82, "#FFB93C");
    face.addColorStop(1, "#F0A11C");
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 36.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(216,150,28,0.95)";
    ctx.lineWidth = 3.4;
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = "rgba(255,240,180,0.95)";
    ctx.shadowBlur = 7;
    ctx.fillStyle = "#FFFDF4";
    fourPointStar(ctx, centerX, centerY, 20.5, 0.17);
    ctx.fill();
    ctx.restore();
  });
}

function createLongHead() {
  return makeSprite(360, 360, (ctx) => {
    const centerX = 180;
    const centerY = 180;

    const outer = ctx.createRadialGradient(centerX, centerY, 30, centerX, centerY, 176);
    outer.addColorStop(0, "rgba(255,236,255,0.85)");
    outer.addColorStop(0.18, "rgba(246,186,255,0.66)");
    outer.addColorStop(0.44, "rgba(176,146,255,0.42)");
    outer.addColorStop(1, "rgba(150,120,255,0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 176, 0, Math.PI * 2);
    ctx.fill();

    const cyan = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, 92);
    cyan.addColorStop(0, "rgba(210,252,255,0.95)");
    cyan.addColorStop(0.6, "rgba(150,238,255,0.45)");
    cyan.addColorStop(1, "rgba(150,238,255,0)");
    ctx.fillStyle = cyan;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 92, 0, Math.PI * 2);
    ctx.fill();

    // 水平镜头光斑
    const flare = ctx.createLinearGradient(0, 0, 360, 0);
    flare.addColorStop(0, "rgba(255,220,255,0)");
    flare.addColorStop(0.28, "rgba(255,235,255,0.35)");
    flare.addColorStop(0.5, "rgba(255,255,255,0.95)");
    flare.addColorStop(0.72, "rgba(255,235,255,0.35)");
    flare.addColorStop(1, "rgba(255,220,255,0)");
    ctx.fillStyle = flare;
    ctx.fillRect(0, centerY - 1.4, 360, 2.8);
    ctx.globalAlpha = 0.3;
    ctx.fillRect(0, centerY - 6, 360, 12);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.shadowColor = "rgba(255,186,246,0.95)";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 62, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,196,250,0.92)";
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 52, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    const core = ctx.createRadialGradient(centerX - 4, centerY - 6, 3, centerX, centerY, 42);
    core.addColorStop(0, "#E8FEFF");
    core.addColorStop(0.55, "#A9EFFB");
    core.addColorStop(1, "#6FD3E8");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 41, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 41, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(238,255,255,0.9)";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.95)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#FFFFFF";
    fourPointStar(ctx, centerX, centerY, 15, 0.18);
    ctx.fill();
    ctx.restore();

    // 光斑两端的紫色小菱形
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.translate(centerX + direction * 124, centerY);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "rgba(214,160,255,0.9)";
      ctx.shadowColor = "rgba(230,170,255,0.9)";
      ctx.shadowBlur = 8;
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
  });
}

function createKeyGlow() {
  return makeSprite(120, 120, (ctx) => {
    const gradient = ctx.createRadialGradient(60, 60, 2, 60, 60, 58);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.28, "rgba(255,255,255,0.65)");
    gradient.addColorStop(0.6, "rgba(255,246,224,0.18)");
    gradient.addColorStop(1, "rgba(255,246,224,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(60, 60, 58, 0, Math.PI * 2);
    ctx.fill();
  });
}

function createHitRing() {
  return makeSprite(320, 320, (ctx) => {
    const centerX = 160;
    const centerY = 160;
    ctx.save();
    ctx.shadowColor = "rgba(255,206,100,0.95)";
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 128, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,214,112,0.95)";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 112, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

function createKeycap(keyLabel) {
  return makeSprite(KEYCAP_WIDTH, KEYCAP_HEIGHT, (ctx) => {
    const inset = 1.5;
    const faceWidth = KEYCAP_WIDTH - inset * 2;
    const faceHeight = KEYCAP_HEIGHT - inset * 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    roundedRectPath(ctx, inset, inset, faceWidth, faceHeight, 6);
    ctx.fillStyle = COLORS.keyFace;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, inset, inset, faceWidth, faceHeight, 6);
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    if (keyLabel === "space") {
      // 空格键没有字母，用一块实心方块代替。
      const squareSize = 13;
      roundedRectPath(
        ctx,
        (KEYCAP_WIDTH - squareSize) / 2,
        (KEYCAP_HEIGHT - squareSize) / 2,
        squareSize,
        squareSize,
        2.5,
      );
      ctx.fillStyle = COLORS.keyInk;
      ctx.fill();
      return;
    }

    ctx.fillStyle = COLORS.keyInk;
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(keyLabel, KEYCAP_WIDTH / 2, KEYCAP_HEIGHT / 2 + 0.5);
  });
}

function createGoldStar() {
  return makeSprite(64, 64, (ctx) => {
    ctx.save();
    ctx.shadowColor = "rgba(255,206,90,0.95)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgba(255,216,74,0.96)";
    fourPointStar(ctx, 32, 32, 22, 0.16);
    ctx.fill();
    ctx.restore();
  });
}

export function createAssets() {
  return {
    shortNote: createShortNote(),
    longHead: createLongHead(),
    keyGlow: createKeyGlow(),
    hitRing: createHitRing(),
    keycaps: LANE_KEYS.map((keyLabel) => createKeycap(keyLabel)),
    goldStar: createGoldStar(),
  };
}
