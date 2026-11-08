import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { loadConfig, parseArgs } from "./config.mjs";
import { fontDir } from "./paths.mjs";
import { UiRenderer } from "./ui/draw.mjs";
import { run, resolveFfmpegTools } from "./media.mjs";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig(args);
  const chart = JSON.parse(readFileSync(config.chartPath, "utf8"));
  const duration = chart.meta.duration;
  const renderer = new UiRenderer({
    chart,
    config,
    fontDir,
  });

  const times = (args.times ? String(args.times) : "10,30,45,60,105,130,215")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= duration);

  const previewDir = path.join(config.buildDir, "preview");
  mkdirSync(previewDir, { recursive: true });
  const { ffmpeg } = resolveFfmpegTools();

  for (const time of times) {
    const tag = time.toFixed(2).replace(".", "_");
    const basePath = path.join(previewDir, `base_${tag}.png`);
    const compositePath = path.join(previewDir, `frame_${tag}.png`);
    const uiPath = path.join(previewDir, `ui_${tag}.png`);

    run(ffmpeg, ["-v", "error", "-y", "-ss", time.toFixed(3), "-i", config.performanceVideo, "-frames:v", "1", basePath]);

    renderer.draw(renderer.ctx, time);
    writeFileSync(uiPath, renderer.canvas.encodeSync("png"));

    const baseImage = await loadImage(basePath);
    const output = createCanvas(config.width, config.height);
    const outputContext = output.getContext("2d");
    outputContext.drawImage(baseImage, 0, 0, config.width, config.height);
    outputContext.globalAlpha = renderer.fadeAt(time);
    outputContext.drawImage(renderer.canvas, 0, 0);
    outputContext.globalAlpha = 1;
    writeFileSync(compositePath, output.encodeSync("png"));
    console.log(`预览 ${time.toFixed(2)}s -> ${compositePath}`);
  }
}

main();
