import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadConfig, parseArgs, resolveTitle } from "./config.mjs";
import { parseMidi } from "./midi.mjs";
import { buildChart, LANE_NOTE_NAMES } from "./chart.mjs";
import { probeVideo } from "./media.mjs";

function describeTracks(parsed) {
  return parsed.tracks
    .map((track) => {
      const label = track.name ? `${track.index}（${track.name}）` : `${track.index}`;
      return track.selected ? `${label} 取用 ${track.noteCount}` : `${label} 忽略 ${track.noteCount}`;
    })
    .join(" · ");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig(args);
  const video = probeVideo(config.performanceVideo);
  const midiBytes = new Uint8Array(readFileSync(config.midiFile));
  const parsed = parseMidi(midiBytes, { trackIndexes: config.midiTracks });

  if (parsed.notes.length === 0) {
    throw new Error(`选中的 midi 轨道 ${parsed.selectedTrackIndexes.join(", ")} 里没有音符`);
  }

  console.log(`视频   : ${config.performanceVideo}`);
  console.log(`        ${video.width}×${video.height} / ${video.duration.toFixed(3)}s / ${video.frameRate}fps`);
  console.log(`midi   : ${config.midiFile}`);
  console.log(`        文件 ${parsed.trackCount} 轨（format ${parsed.format}）`);
  console.log(`        取用轨道 ${parsed.selectedTrackIndexes.join(", ")}：${describeTracks(parsed)}`);
  console.log(
    `        音符 ${parsed.notes.length} 个，${parsed.notes[0].onset.toFixed(3)}s .. ${parsed.lastNoteEnd.toFixed(3)}s`,
  );

  const chart = buildChart(parsed, {
    duration: video.duration,
    fps: config.fps,
    longNoteThreshold: config.longNoteThreshold,
    syncOffset: config.syncOffset,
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
    notesEnd: parsed.lastNoteEnd,
    tracks: parsed.selectedTrackIndexes,
    trackNames: parsed.tracks.map((track) => ({ index: track.index, name: track.name, noteCount: track.noteCount })),
  };

  mkdirSync(config.buildDir, { recursive: true });
  writeFileSync(config.chartPath, `${JSON.stringify(chart, null, 2)}\n`, "utf8");

  const summary = chart.summary;
  console.log("");
  console.log(`谱面   : ${summary.noteCount} 个音符（长 ${summary.longCount} / 短 ${summary.shortCount}）`);
  console.log(`        首音 ${summary.firstNoteOnset?.toFixed(3)}s，末音结束 ${summary.lastNoteEnd?.toFixed(3)}s`);
  console.log(`        最高同时长按 ${summary.maxConcurrentLongs} 个，长按撞轨 ${summary.longOverlapCount} 次`);
  console.log(`        八度同音名 ${summary.octaveCollisionCount} 个（已挪到最近空列）`);
  console.log(
    `        列分布 ${summary.laneUse.map((count, lane) => `${LANE_NOTE_NAMES[lane]} ${count}`).join(" / ")}`,
  );
  console.log(`        满分 ${summary.finalScore}`);
  console.log(`输出   : ${config.chartPath}`);
}

main();
