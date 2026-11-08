import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadConfig, parseArgs, resolveTitle } from "./config.mjs";
import { parseMidi } from "./midi.mjs";
import { buildChart } from "./chart.mjs";
import { probeVideo } from "./media.mjs";

function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig(args);
  const video = probeVideo(config.performanceVideo);
  const midiBytes = new Uint8Array(readFileSync(config.midiFile));
  const parsed = parseMidi(midiBytes);

  console.log(`视频   : ${config.performanceVideo}`);
  console.log(`        ${video.width}×${video.height} / ${video.duration.toFixed(3)}s / ${video.frameRate}fps`);
  console.log(`midi   : ${config.midiFile}`);
  console.log(`        解析到 ${parsed.notes.length} 个音符，midi 长度 ${parsed.durationSeconds.toFixed(3)}s`);

  const chart = buildChart(parsed, {
    duration: video.duration,
    fps: config.fps,
    laneCount: config.laneCount,
    longNoteThreshold: config.longNoteThreshold,
    syncOffset: config.syncOffset,
    randomSeed: config.randomSeed,
  });

  chart.meta.title = resolveTitle(config);
  chart.meta.uid = config.uid;
  chart.meta.video = {
    path: config.performanceVideo,
    width: video.width,
    height: video.height,
    duration: video.duration,
  };
  chart.meta.midi = {
    path: config.midiFile,
    parsedDuration: parsed.durationSeconds,
  };

  mkdirSync(config.buildDir, { recursive: true });
  writeFileSync(config.chartPath, `${JSON.stringify(chart, null, 2)}\n`, "utf8");

  const summary = chart.summary;
  console.log("");
  console.log(`谱面   : ${summary.noteCount} 个音符（长 ${summary.longCount} / 短 ${summary.shortCount}）`);
  console.log(`        首音 ${summary.firstNoteOnset?.toFixed(3)}s，末音结束 ${summary.lastNoteEnd?.toFixed(3)}s`);
  console.log(`        最高同时长按 ${summary.maxConcurrentLongs} 个，长按撞轨 ${summary.longOverlapCount} 次`);
  console.log(`        轨道分布 ${summary.laneUse.join(" / ")}`);
  console.log(`        满分 ${summary.finalScore}`);
  console.log(`输出   : ${config.chartPath}`);
}

main();
