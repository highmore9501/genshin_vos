/**
 * UI 字体：默认用系统里已有的中文字体，也可以由 config.json 的 fontFile 指向任意字体文件。
 *
 * 指到的字体用一个内部族名注册，用户不需要知道字体自己的家族名；文件不存在或读不出来时
 * 安静地退回系统字体栈，保证一张谱面永远画得出来。
 */

import { existsSync } from "node:fs";
import { GlobalFonts } from "@napi-rs/canvas";

const CUSTOM_FAMILY = "GenshinVosUi";

/** 没有指定字体文件时，按顺序找系统里装了的字体。 */
export const FALLBACK_FONT_STACK =
  '"Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif';

/**
 * @param {string} fontFile config.json 里 fontFile 解析后的绝对路径，空串表示没指定
 * @returns {{ stack: string, source: "custom" | "missing" | "default", fontFile: string }}
 */
export function resolveFontStack(fontFile) {
  if (fontFile && existsSync(fontFile)) {
    try {
      if (GlobalFonts.registerFromPath(fontFile, CUSTOM_FAMILY)) {
        return { stack: `"${CUSTOM_FAMILY}", ${FALLBACK_FONT_STACK}`, source: "custom", fontFile };
      }
    } catch {
      // 文件损坏或格式不认识，按没提供字体处理
    }
  }
  return { stack: FALLBACK_FONT_STACK, source: fontFile ? "missing" : "default", fontFile };
}
