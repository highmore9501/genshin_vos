import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

export function resolveFfmpegTools() {
  const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
  const ffprobe = process.env.FFPROBE_PATH || "ffprobe";
  return { ffmpeg, ffprobe };
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: options.encoding ?? "utf8",
    maxBuffer: options.maxBuffer ?? 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = result.stderr ? String(result.stderr).trim() : "";
    throw new Error(`${command} 退出码 ${result.status}${stderr ? `：${stderr}` : ""}`);
  }
  return result;
}

export function probeVideo(videoPath) {
  if (!existsSync(videoPath)) throw new Error(`找不到视频：${videoPath}`);
  const { ffprobe } = resolveFfmpegTools();
  const result = run(ffprobe, [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-show_entries",
    "stream=index,codec_type,width,height,avg_frame_rate,r_frame_rate,duration",
    "-of",
    "json",
    videoPath,
  ]);
  const data = JSON.parse(result.stdout);
  const videoStream = (data.streams || []).find((stream) => stream.codec_type === "video");
  if (!videoStream) throw new Error(`视频里没有画面轨道：${videoPath}`);
  const duration = Number(data.format?.duration ?? videoStream.duration);
  return {
    duration,
    width: Number(videoStream.width),
    height: Number(videoStream.height),
    frameRate: videoStream.avg_frame_rate || videoStream.r_frame_rate,
    hasAudio: (data.streams || []).some((stream) => stream.codec_type === "audio"),
  };
}
