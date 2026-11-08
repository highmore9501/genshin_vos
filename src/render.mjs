import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { loadConfig, parseArgs, resolveTitle } from "./config.mjs";
import { probeVideo, resolveFfmpegTools } from "./media.mjs";
import { fontDir } from "./paths.mjs";
import { UiRenderer } from "./ui/draw.mjs";

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

async function writeFrame(stream, buffer) {
  if (!stream.write(buffer)) {
    await new Promise((resolve) => stream.once("drain", resolve));
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig(args);
  const video = probeVideo(config.performanceVideo);
  const chart = JSON.parse(readFileSync(config.chartPath, "utf8"));
  chart.meta.title = resolveTitle(config);
  chart.meta.uid = config.uid;

  const startSeconds = Number(args.start ?? 0);
  const endSeconds = args.end !== undefined ? Number(args.end) : video.duration;
  const duration = Math.max(0, Math.min(video.duration, endSeconds) - startSeconds);
  const totalFrames = Math.max(1, Math.round(duration * config.fps));

  const renderer = new UiRenderer({ chart, config, fontDir });
  renderer.duration = Math.min(renderer.duration, video.duration);

  mkdirSync(path.dirname(config.output), { recursive: true });
  const { ffmpeg } = resolveFfmpegTools();

  const filterGraph = [
    `[0:v]fps=${config.fps},scale=${config.width}:${config.height}:force_original_aspect_ratio=decrease,pad=${config.width}:${config.height}:(ow-iw)/2:(oh-ih)/2[base]`,
    `[1:v]format=rgba[ui]`,
    `[base][ui]overlay=0:0:format=auto:shortest=1,format=yuv420p[v]`,
  ].join(";");

  const encoderArgs =
    config.encoder === "nvenc"
      ? ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", String(config.crf), "-b:v", "0"]
      : ["-c:v", "libx264", "-preset", config.preset, "-crf", String(config.crf)];

  const ffmpegArgs = [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-y",
    "-ss",
    startSeconds.toFixed(3),
    "-i",
    config.performanceVideo,
    "-f",
    "rawvideo",
    "-pixel_format",
    "rgba",
    "-video_size",
    `${config.width}x${config.height}`,
    "-framerate",
    String(config.fps),
    "-i",
    "pipe:0",
    "-filter_complex",
    filterGraph,
    "-map",
    "[v]",
    ...(video.hasAudio ? ["-map", "0:a:0", "-c:a", "copy"] : []),
    ...encoderArgs,
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-shortest",
    "-t",
    duration.toFixed(3),
    config.output,
  ];

  console.log(`输入   : ${config.performanceVideo}`);
  console.log(`        从 ${startSeconds.toFixed(2)}s 到 ${(startSeconds + duration).toFixed(2)}s，共 ${totalFrames} 帧`);
  console.log(`输出   : ${config.output}`);
  console.log(`编码   : ${config.encoder === "nvenc" ? "NVENC" : `libx264 ${config.preset} crf ${config.crf}`}`);

  const ffmpegProcess = spawn(ffmpeg, ffmpegArgs, { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  let stderrTail = "";
  ffmpegProcess.stderr.on("data", (chunk) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-6000);
  });
  const ffmpegExit = new Promise((resolve) => ffmpegProcess.on("close", resolve));

  const startedAt = Date.now();
  for (let frame = 0; frame < totalFrames; frame += 1) {
    const time = startSeconds + frame / config.fps;
    renderer.draw(renderer.ctx, time);
    const pixels = renderer.ctx.getImageData(0, 0, config.width, config.height).data;
    await writeFrame(ffmpegProcess.stdin, pixels);

    if (frame % 120 === 0 || frame === totalFrames - 1) {
      const elapsed = (Date.now() - startedAt) / 1000;
      const speed = (frame + 1) / Math.max(0.001, elapsed);
      const remaining = (totalFrames - frame - 1) / Math.max(0.001, speed);
      process.stdout.write(
        `\r渲染 ${String(frame + 1).padStart(6)} / ${totalFrames}  ` +
          `${speed.toFixed(1)} fps  剩余 ${formatDuration(remaining)}   `,
      );
    }
  }
  process.stdout.write("\n");

  ffmpegProcess.stdin.end();
  const exitCode = await ffmpegExit;
  if (exitCode !== 0) {
    console.error(`ffmpeg 退出码 ${exitCode}`);
    if (stderrTail.trim()) console.error(stderrTail.trim());
    process.exitCode = 1;
    return;
  }

  const stat = statSync(config.output);
  console.log(`完成   : ${config.output}（${(stat.size / 1024 / 1024).toFixed(1)} MB）`);
}

main();
