import { readFileSync } from "node:fs";
import path from "node:path";
import { projectRoot } from "./paths.mjs";

export function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      args._.push(token);
      continue;
    }
    const name = token.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      args[name] = true;
    } else {
      args[name] = next;
      index += 1;
    }
  }
  return args;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

/**
 * 轨道号：接受 `2`、`"2"`、`"2,3"`、`[2,3]`；空值表示「全部轨道」。
 * 允许重复，去重与排序交给解析器，这里只做格式归一。
 */
export function parseTrackList(value) {
  if (value === undefined || value === null || value === "" || value === true) return null;
  const entries = Array.isArray(value) ? value : String(value).split(/[,，\s]+/);
  const indexes = [];
  for (const entry of entries) {
    if (String(entry).trim() === "") continue;
    const index = Number(entry);
    if (!Number.isInteger(index) || index < 0) {
      throw new Error(`midi 轨道号必须是非负整数：${JSON.stringify(entry)}`);
    }
    indexes.push(index);
  }
  return indexes.length > 0 ? indexes : null;
}

export function loadConfig(args = {}) {
  const configPath = path.resolve(args.config || path.join(projectRoot, "config.json"));
  const raw = readJson(configPath);
  const config = {
    performanceVideo: args.video || raw.performanceVideo,
    midiFile: args.midi || raw.midiFile,
    midiTracks: parseTrackList(args.tracks ?? args.track ?? raw.midiTracks),
    output: args.output || raw.output || "out/film.mp4",
    title: args.title ?? raw.title ?? "",
    difficulty: raw.difficulty ?? "传说",
    uid: String(args.uid ?? raw.uid ?? ""),
    fps: Number(args.fps ?? raw.fps ?? 60),
    width: Number(raw.width ?? 1920),
    height: Number(raw.height ?? 1080),
    longNoteThreshold: Number(args.long ?? raw.longNoteThreshold ?? 1.0),
    fallSpeed: Number(args.speed ?? raw.fallSpeed ?? 1980),
    syncOffset: Number(args.sync ?? raw.syncOffset ?? 0),
    fadeInSeconds: Number(raw.fadeInSeconds ?? 0.35),
    fadeOutSeconds: Number(raw.fadeOutSeconds ?? 0.6),
    uiEnd: Number(raw.uiEnd ?? 0),
    encoder: raw.encoder ?? "libx264",
    crf: Number(raw.crf ?? 18),
    preset: raw.preset ?? "veryfast",
    fontFile: args.font === true ? "" : (args.font ?? raw.fontFile ?? ""),
    configPath,
  };

  if (!config.performanceVideo) throw new Error("config.json 里没有 performanceVideo");
  if (!config.midiFile) throw new Error("config.json 里没有 midiFile");

  const baseDir = path.dirname(configPath);
  config.performanceVideo = path.resolve(baseDir, config.performanceVideo);
  config.midiFile = path.resolve(baseDir, config.midiFile);
  config.output = path.resolve(baseDir, config.output);
  config.fontFile = config.fontFile ? path.resolve(baseDir, String(config.fontFile)) : "";
  config.buildDir = path.join(path.dirname(configPath), "build");
  config.chartPath = path.join(config.buildDir, "chart.json");
  return config;
}

/** 从 midi 文件名猜歌名：去掉「艺术家 - 」前缀和末尾括号说明。 */
export function deriveSongTitle(midiPath) {
  const baseName = path.basename(midiPath, path.extname(midiPath));
  const withoutArtist = baseName.includes(" - ") ? baseName.split(" - ").slice(1).join(" - ") : baseName;
  return withoutArtist.replace(/\s*[（(][^（）()]*[)）]\s*$/, "").trim();
}

export function resolveTitle(config) {
  if (config.title && config.title.trim()) return config.title.trim();
  return `${deriveSongTitle(config.midiFile)}/${config.difficulty}`;
}
