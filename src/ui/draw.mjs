import { createCanvas } from "@napi-rs/canvas";
import path from "node:path";
import {
  COLORS,
  JUDGE_LINE_LEFT,
  JUDGE_LINE_RIGHT,
  JUDGE_Y,
  KEYCAP_HEIGHT,
  KEYCAP_TOP,
  KEYCAP_WIDTH,
  LANE_BOTTOM,
  LANE_COUNT,
  LANE_TOP,
  SIZES,
  laneX,
} from "./layout.mjs";
import { createAssets, fourPointStar } from "./assets.mjs";
import { resolveFontStack } from "./fonts.mjs";

const HIT_EFFECT_SECONDS = 0.6;
const LONG_RELEASE_SECONDS = 0.45;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function easeOutCubic(value) {
  const inverted = 1 - clamp(value, 0, 1);
  return 1 - inverted * inverted * inverted;
}

function hash01(first, second) {
  let value = (Math.imul(first + 1, 374761393) + Math.imul(second + 1, 668265263)) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function upperBoundByOnset(notes, time) {
  let low = 0;
  let high = notes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (notes[middle].onset <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}

export class UiRenderer {
  constructor({ chart, config }) {
    this.chart = chart;
    this.config = config;
    this.width = config.width;
    this.height = config.height;
    this.speed = config.fallSpeed;
    this.duration = videoDurationFallback(chart, config);
    this.notes = chart.notes;
    this.groups = chart.groups;
    this.finalScore = Math.max(1, chart.summary.finalScore);
    this.title = chart.meta.title;
    this.uid = chart.meta.uid;
    this.fadeIn = config.fadeInSeconds;
    this.fadeOut = config.fadeOutSeconds;
    this.uiEnd = config.uiEnd > 0 ? Math.min(config.uiEnd, this.duration) : this.duration;

    const font = resolveFontStack(config.fontFile);
    this.fontStack = font.stack;
    if (font.source === "custom") {
      console.log(`字体   : ${path.basename(font.fontFile)}`);
    } else if (font.source === "missing") {
      console.log(`字体   : 找不到 ${config.fontFile}，改用系统字体（微软雅黑 / Noto Sans）`);
    } else {
      console.log("字体   : 未指定 fontFile，改用系统字体（微软雅黑 / Noto Sans）");
    }
    this.assets = createAssets(this.fontStack);

    this.scorePrefix = [0];
    for (const note of this.notes) {
      this.scorePrefix.push(this.scorePrefix[this.scorePrefix.length - 1] + note.value);
    }
    this.groupOnsets = this.groups.map((group) => group.onset);

    this.canvas = createCanvas(this.width, this.height);
    this.ctx = this.canvas.getContext("2d");
    this.staticCanvas = createCanvas(this.width, this.height);
    this.buildStaticLayer();
  }

  fadeAt(time) {
    const fadeIn = this.fadeIn > 0 ? clamp(time / this.fadeIn, 0, 1) : 1;
    const remaining = this.uiEnd - time;
    const fadeOut = this.fadeOut > 0 ? clamp(remaining / this.fadeOut, 0, 1) : 1;
    return Math.min(fadeIn, fadeOut);
  }

  buildStaticLayer() {
    const ctx = this.staticCanvas.getContext("2d");
    ctx.clearRect(0, 0, this.width, this.height);

    // 左上角压暗，保证标题和分数可读
    const shade = ctx.createRadialGradient(70, -40, 20, 70, -40, 560);
    shade.addColorStop(0, "rgba(0,0,0,0.52)");
    shade.addColorStop(0.55, "rgba(0,0,0,0.24)");
    shade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 760, 300);

    // 顶部中央压暗，让连击数字在亮背景上也清楚
    const topShade = ctx.createRadialGradient(960, -60, 30, 960, -60, 380);
    topShade.addColorStop(0, "rgba(0,0,0,0.14)");
    topShade.addColorStop(0.55, "rgba(0,0,0,0.06)");
    topShade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topShade;
    ctx.fillRect(560, 0, 800, 220);

    // 轨道光柱
    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      const x = laneX(lane);
      const column = ctx.createLinearGradient(x - 100, 0, x + 100, 0);
      column.addColorStop(0, "rgba(255,255,255,0)");
      column.addColorStop(0.5, "rgba(255,255,255,0.05)");
      column.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = column;
      ctx.fillRect(x - 100, LANE_TOP, 200, LANE_BOTTOM - LANE_TOP);

      ctx.fillStyle = "rgba(255,255,255,0.19)";
      ctx.fillRect(x - 0.75, LANE_TOP, 1.5, LANE_BOTTOM - LANE_TOP);
    }

    // 判定线
    const lineGradient = ctx.createLinearGradient(JUDGE_LINE_LEFT - 20, 0, JUDGE_LINE_RIGHT + 20, 0);
    lineGradient.addColorStop(0, "rgba(255,255,255,0)");
    lineGradient.addColorStop(0.08, "rgba(255,255,255,0.55)");
    lineGradient.addColorStop(0.5, "rgba(255,255,255,0.95)");
    lineGradient.addColorStop(0.92, "rgba(255,255,255,0.55)");
    lineGradient.addColorStop(1, "rgba(255,255,255,0)");
    const lineWidth = JUDGE_LINE_RIGHT - JUDGE_LINE_LEFT;

    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.85)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = lineGradient;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(JUDGE_LINE_LEFT, JUDGE_Y - 5, lineWidth, 10);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(JUDGE_LINE_LEFT, JUDGE_Y - 1.6, lineWidth, 3.2);
    ctx.restore();

    ctx.fillStyle = lineGradient;
    ctx.fillRect(JUDGE_LINE_LEFT, JUDGE_Y - 1.1, lineWidth, 2.2);

    // 键位圆点与键帽
    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      const x = laneX(lane);
      const glow = this.assets.keyGlow;
      ctx.drawImage(glow.canvas, x - 75, JUDGE_Y - 75, 150, 150);
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.beginPath();
      ctx.arc(x, JUDGE_Y, 15.5, 0, Math.PI * 2);
      ctx.fill();

      const keycap = this.assets.keycaps[lane];
      ctx.drawImage(keycap.canvas, x - KEYCAP_WIDTH / 2, KEYCAP_TOP, KEYCAP_WIDTH, KEYCAP_HEIGHT);
    }

    this.drawPauseButton(ctx);
    this.drawUid(ctx);
    this.drawTitle(ctx);
  }

  drawPauseButton(ctx) {
    const centerX = 1842;
    const centerY = 48;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 23, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(244,239,227,0.96)";
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 23, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(200,187,160,0.95)";
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.fillStyle = COLORS.keyInk;
    for (const offset of [-7, 7]) {
      ctx.beginPath();
      ctx.roundRect(centerX + offset - 3, centerY - 8.5, 6, 17, 2);
      ctx.fill();
    }
  }

  drawUid(ctx) {
    if (!this.uid) return;
    ctx.save();
    ctx.font = `600 ${SIZES.uid}px ${this.fontStack}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 5;
    ctx.fillText(`UID: ${this.uid}`, 1888, 1068);
    ctx.restore();
  }

  drawTitle(ctx) {
    ctx.save();
    ctx.font = `600 ${SIZES.title}px ${this.fontStack}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(243,236,220,0.94)";
    ctx.shadowColor = "rgba(0,0,0,0.72)";
    ctx.shadowBlur = 5;
    ctx.fillText(this.title, 52, 39);
    ctx.restore();
  }

  draw(ctx, time) {
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.drawImage(this.staticCanvas, 0, 0);

    this.drawProgress(ctx, time);
    this.drawAmbient(ctx, time);
    this.drawLongBeams(ctx, time);
    this.drawNotes(ctx, time);
    this.drawLongHolds(ctx, time);
    this.drawHitEffects(ctx, time);
    this.drawPerfect(ctx, time);
    this.drawCombo(ctx, time);
    this.drawScore(ctx, time);
    this.drawKeyFlashes(ctx, time);
  }

  drawProgress(ctx, time) {
    const progress = clamp(time / this.duration, 0, 1);
    const barY = 0;
    const barHeight = SIZES.progressBarHeight;

    ctx.fillStyle = "rgba(24,14,6,0.45)";
    ctx.fillRect(0, barY, this.width, barHeight);

    const endX = 6 + progress * (this.width - 12);
    const fill = ctx.createLinearGradient(0, 0, this.width, 0);
    fill.addColorStop(0, "rgba(255,214,110,0.95)");
    fill.addColorStop(0.5, "rgba(246,196,75,0.95)");
    fill.addColorStop(1, "rgba(232,150,46,0.95)");
    ctx.fillStyle = fill;
    ctx.fillRect(6, barY, Math.max(0, endX - 6), barHeight);

    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(6, barY + 1, Math.max(0, endX - 6), 1);

    ctx.save();
    ctx.shadowColor = "rgba(255,224,150,0.95)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgba(255,252,238,0.98)";
    ctx.beginPath();
    ctx.arc(endX, barY + barHeight / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawAmbient(ctx, time) {
    for (let index = 0; index < 26; index += 1) {
      const baseX = hash01(index, 1) * this.width;
      const baseY = hash01(index, 2) * this.height;
      const drift = 6 + hash01(index, 3) * 12;
      const y = ((baseY - time * drift) % this.height + this.height) % this.height;
      const twinkle = 0.5 + 0.5 * Math.sin(time * 1.7 + index * 1.3);
      const alpha = (0.08 + hash01(index, 4) * 0.16) * (0.45 + 0.55 * twinkle);
      const radius = 0.8 + hash01(index, 5) * 1.8;
      ctx.fillStyle = `rgba(255,248,225,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(baseX, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  noteY(onset, time) {
    return JUDGE_Y - (onset - time) * this.speed;
  }

  drawLongBeams(ctx, time) {
    for (const note of this.notes) {
      if (note.type !== "long") continue;
      if (time > note.end + 0.1) continue;
      const headY = Math.min(JUDGE_Y, this.noteY(note.onset, time));
      const tailY = this.noteY(note.end, time);
      if (headY < -200 || tailY > JUDGE_Y + 10) continue;
      const top = Math.max(-40, tailY);
      const bottom = Math.min(JUDGE_Y, headY);
      if (bottom <= top) continue;
      this.drawBeam(ctx, note, top, bottom, time);
    }
  }

  drawBeam(ctx, note, top, bottom, time) {
    const x = laneX(note.lane);
    const halfWidth = SIZES.longBeamWidth / 2;
    const gradient = ctx.createLinearGradient(x - halfWidth, 0, x + halfWidth, 0);
    gradient.addColorStop(0, "rgba(196,178,255,0.34)");
    gradient.addColorStop(0.09, "rgba(226,214,255,0.55)");
    gradient.addColorStop(0.35, "rgba(130,112,225,0.30)");
    gradient.addColorStop(0.5, "rgba(186,172,255,0.44)");
    gradient.addColorStop(0.65, "rgba(130,112,225,0.30)");
    gradient.addColorStop(0.91, "rgba(226,214,255,0.55)");
    gradient.addColorStop(1, "rgba(196,178,255,0.34)");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - halfWidth, top, SIZES.longBeamWidth, bottom - top);

    ctx.fillStyle = "rgba(242,236,255,0.55)";
    ctx.fillRect(x - 0.9, top, 1.8, bottom - top);
    ctx.fillStyle = "rgba(236,228,255,0.75)";
    ctx.fillRect(x - halfWidth + 0.5, top, 1, bottom - top);
    ctx.fillRect(x + halfWidth - 0.5, top, 1, bottom - top);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - halfWidth, top, SIZES.longBeamWidth, bottom - top);
    ctx.clip();
    const sparkleCount = 11;
    for (let index = 0; index < sparkleCount; index += 1) {
      const offsetX = (hash01(note.index, index) - 0.5) * (SIZES.longBeamWidth - 14);
      const base = hash01(note.index, index + 37);
      const phase = (base + time * 0.11 + index * 0.137) % 1;
      const sparkleY = top + phase * (bottom - top);
      const alpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 2.2 + index * 1.7));
      const radius = 0.9 + hash01(note.index, index + 71) * 1.5;
      ctx.fillStyle = `rgba(255,246,255,${(alpha * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x + offsetX, sparkleY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawNotes(ctx, time) {
    for (const note of this.notes) {
      const x = laneX(note.lane);
      if (note.type === "short") {
        if (time > note.onset + 0.055) continue;
        const y = this.noteY(note.onset, time);
        if (y < -80) continue;
        const sprite = this.assets.shortNote;
        ctx.drawImage(sprite.canvas, x - 70, y - 70, 140, 140);
      } else {
        if (time > note.end + 0.08) continue;
        const headY = Math.min(JUDGE_Y, this.noteY(note.onset, time));
        if (headY < -180) continue;
        const held = time >= note.onset;
        const pulse = held ? 1 + 0.035 * Math.sin(time * 6.5 + note.index) : 1;
        const size = 280 * pulse;
        const sprite = this.assets.longHead;
        ctx.drawImage(sprite.canvas, x - size / 2, headY - size / 2, size, size);
      }
    }
  }

  drawLongHolds(ctx, time) {
    for (const note of this.notes) {
      if (note.type !== "long") continue;
      if (time < note.onset || time > note.end) continue;
      const x = laneX(note.lane);
      const remaining = note.end - time;
      const fade = clamp(remaining / 0.25, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(time * 7 + note.index * 0.8);

      const glow = ctx.createRadialGradient(x, JUDGE_Y, 10, x, JUDGE_Y, 150);
      glow.addColorStop(0, `rgba(190,250,255,${0.22 + 0.1 * pulse})`);
      glow.addColorStop(0.5, `rgba(214,150,255,${0.10 + 0.06 * pulse})`);
      glow.addColorStop(1, "rgba(214,150,255,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, JUDGE_Y, 150, 0, Math.PI * 2);
      ctx.fill();

      for (let index = 0; index < 5; index += 1) {
        const phase = (time * 0.8 + hash01(note.index, index) * 4) % 1;
        const particleY = JUDGE_Y - phase * 90;
        const particleX = x + (hash01(note.index, index + 13) - 0.5) * 46;
        ctx.fillStyle = `rgba(230,252,255,${(0.5 * (1 - phase) * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(particleX, particleY, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawHitEffects(ctx, time) {
    for (const note of this.notes) {
      const age = time - note.onset;
      if (age < 0 || age > HIT_EFFECT_SECONDS) continue;
      const x = laneX(note.lane);
      const progress = age / HIT_EFFECT_SECONDS;

      if (age < 0.18) {
        const flashAge = age / 0.18;
        const flash = ctx.createRadialGradient(x, JUDGE_Y, 2, x, JUDGE_Y, 100);
        flash.addColorStop(0, `rgba(255,255,255,${(1 - flashAge).toFixed(3)})`);
        flash.addColorStop(0.4, `rgba(255,248,220,${(0.6 * (1 - flashAge)).toFixed(3)})`);
        flash.addColorStop(1, "rgba(255,240,190,0)");
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(x, JUDGE_Y, 100, 0, Math.PI * 2);
        ctx.fill();
      }

      // 命中处的一团暖光，参考录屏里比圆环本身更明显
      const splashAlpha = (1 - clamp(age / 0.5, 0, 1)) * 0.52;
      if (splashAlpha > 0.01) {
        const splash = ctx.createRadialGradient(x, JUDGE_Y, 4, x, JUDGE_Y, 98);
        splash.addColorStop(0, `rgba(255,240,196,${splashAlpha.toFixed(3)})`);
        splash.addColorStop(0.45, `rgba(255,206,110,${(splashAlpha * 0.6).toFixed(3)})`);
        splash.addColorStop(1, "rgba(255,200,100,0)");
        ctx.fillStyle = splash;
        ctx.beginPath();
        ctx.arc(x, JUDGE_Y, 98, 0, Math.PI * 2);
        ctx.fill();
      }

      const ringProgress = clamp(age / 0.42, 0, 1);
      const ringRadius = 36 + 86 * easeOutCubic(ringProgress);
      const ringAlpha = (1 - ringProgress) * 0.9;
      if (ringAlpha > 0.01) {
        const sprite = this.assets.hitRing;
        const size = (ringRadius / 128) * 320;
        ctx.save();
        ctx.globalAlpha = ringAlpha;
        ctx.drawImage(sprite.canvas, x - size / 2, JUDGE_Y - size / 2, size, size);
        ctx.restore();
      }

      const sparkProgress = clamp(age / 0.42, 0, 1);
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2 + hash01(note.index, index) * 0.6;
        const distance = 24 + 82 * easeOutCubic(sparkProgress);
        const length = 7 + hash01(note.index, index + 9) * 9;
        const alpha = (1 - sparkProgress) * 0.9;
        const startX = x + Math.cos(angle) * distance;
        const startY = JUDGE_Y + Math.sin(angle) * distance * 0.8;
        ctx.strokeStyle = `rgba(255,214,110,${alpha.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + Math.cos(angle) * length, startY + Math.sin(angle) * length * 0.8);
        ctx.stroke();
      }

      if (age < 0.5) {
        const glyphAlpha = clamp((0.5 - age) / 0.2, 0, 1) * 0.9;
        ctx.save();
        ctx.font = `600 22px ${this.fontStack}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(255,222,130,${glyphAlpha.toFixed(3)})`;
        ctx.shadowColor = "rgba(255,196,80,0.9)";
        ctx.shadowBlur = 8;
        ctx.fillText("♪", x - 24 - age * 40, JUDGE_Y - 46 - age * 40);
        ctx.fillText("♫", x + 26 + age * 30, JUDGE_Y - 58 - age * 55);
        ctx.restore();
      }
    }
  }

  drawKeyFlashes(ctx, time) {
    for (const note of this.notes) {
      const age = time - note.onset;
      if (age < 0 || age > 0.22) continue;
      const x = laneX(note.lane);
      const alpha = 1 - age / 0.22;
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - KEYCAP_WIDTH / 2, KEYCAP_TOP, KEYCAP_WIDTH, KEYCAP_HEIGHT, 7);
      ctx.stroke();

      const glow = ctx.createRadialGradient(x, 978, 6, x, 978, 44);
      glow.addColorStop(0, "rgba(255,246,210,0.55)");
      glow.addColorStop(1, "rgba(255,246,210,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, 978, 44, 0, Math.PI * 2);
      ctx.fill();

      const dotGlow = ctx.createRadialGradient(x, JUDGE_Y, 4, x, JUDGE_Y, 70);
      dotGlow.addColorStop(0, `rgba(255,252,230,${(0.85 * alpha).toFixed(3)})`);
      dotGlow.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = dotGlow;
      ctx.beginPath();
      ctx.arc(x, JUDGE_Y, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPerfect(ctx, time) {
    let groupIndex = -1;
    for (let index = this.groupOnsets.length - 1; index >= 0; index -= 1) {
      if (this.groupOnsets[index] <= time) {
        groupIndex = index;
        break;
      }
    }
    if (groupIndex < 0) return;
    const age = time - this.groupOnsets[groupIndex];
    if (age > 0.85) return;

    const alpha = age < 0.55 ? 1 : clamp(1 - (age - 0.55) / 0.3, 0, 1);
    const scale =
      age < 0.1 ? 0.72 + 0.36 * easeOutCubic(age / 0.1) : age < 0.24 ? 1.08 - 0.08 * ((age - 0.1) / 0.14) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(960, 700 - Math.min(age, 0.4) * 18);
    ctx.scale(scale, scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 54px ${this.fontStack}`;

    ctx.shadowColor = "rgba(255,190,80,0.9)";
    ctx.shadowBlur = 24;
    ctx.fillStyle = "rgba(255,252,246,0.98)";
    ctx.fillText("完美", 0, 0);

    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(255,198,96,0.6)";
    ctx.strokeText("完美", 0, 0);

    const textWidth = ctx.measureText("完美").width;
    ctx.shadowBlur = 8;
    ctx.fillStyle = "rgba(255,216,126,0.95)";
    ctx.font = `600 27px ${this.fontStack}`;
    ctx.fillText("♪", -textWidth / 2 - 32, 8);
    ctx.fillText("♫", textWidth / 2 + 32, 5);
    ctx.restore();
  }

  drawCombo(ctx, time) {
    const hitCount = upperBoundByOnset(this.notes, time);
    let lastGroupIndex = -1;
    for (let index = this.groupOnsets.length - 1; index >= 0; index -= 1) {
      if (this.groupOnsets[index] <= time) {
        lastGroupIndex = index;
        break;
      }
    }
    const age = lastGroupIndex >= 0 ? time - this.groupOnsets[lastGroupIndex] : 99;
    const pulse = age < 0.5 ? 1 + 0.2 * Math.exp(-age / 0.07) : 1;
    const flash = age < 0.35 ? Math.exp(-age / 0.12) : 0;

    // 数字后的金色横向光带
    const streak = ctx.createLinearGradient(700, 0, 1220, 0);
    streak.addColorStop(0, "rgba(255,196,80,0)");
    streak.addColorStop(0.5, `rgba(255,214,120,${(0.14 + flash * 0.3).toFixed(3)})`);
    streak.addColorStop(1, "rgba(255,196,80,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(700, 34, 520, 66);

    ctx.save();
    ctx.translate(960, 48);
    ctx.scale(pulse, pulse);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${SIZES.comboNumber}px ${this.fontStack}`;

    const text = String(hitCount);
    const textWidth = ctx.measureText(text).width;

    ctx.shadowColor = "rgba(255,196,90,0.8)";
    ctx.shadowBlur = 26;
    ctx.filter = "blur(0.5px)";
    ctx.fillStyle = "rgba(232,224,206,0.8)";
    ctx.fillText(text, 0, -2);

    ctx.filter = "none";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgba(246,240,226,0.78)";
    ctx.fillText(text, 0, -2);
    ctx.restore();

    // 左侧金色星
    const starX = 960 - (textWidth * pulse) / 2 - 28;
    const star = this.assets.goldStar;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.drawImage(star.canvas, starX - 17, 30, 34, 34);
    ctx.restore();

    // 「连击」
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 19px ${this.fontStack}`;
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 4;
    ctx.fillText("连击", 960, 97);
    ctx.restore();
  }

  drawScore(ctx, time) {
    const hitCount = upperBoundByOnset(this.notes, time);
    const score = Math.round(this.scorePrefix[hitCount]);
    const percent = clamp((this.scorePrefix[hitCount] / this.finalScore) * 100, 0, 100);

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 ${SIZES.score}px ${this.fontStack}`;
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 6;
    const gradient = ctx.createLinearGradient(50, 0, 330, 0);
    gradient.addColorStop(0, "#FFDA77");
    gradient.addColorStop(1, "#F3B234");
    ctx.fillStyle = gradient;
    ctx.fillText(`${score} (${percent.toFixed(1)}%)`, 50, 82);
    ctx.restore();
  }
}

function videoDurationFallback(chart, config) {
  const duration = chart.meta?.duration;
  if (duration && Number.isFinite(duration)) return duration;
  return chart.notes.length > 0 ? chart.notes[chart.notes.length - 1].end + 0.5 : 1;
}

