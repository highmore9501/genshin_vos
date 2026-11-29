/** 1080p 下从参考录屏实测出的 UI 坐标；所有绘制都从这里取值。 */

export const WIDTH = 1920;
export const HEIGHT = 1080;

export const LANE_COUNT = 7;
export const LANE_CENTER_X = 959.5;
export const LANE_SPACING = 216.5;
export const JUDGE_Y = 921;

export const LANE_TOP = 64;
export const LANE_BOTTOM = 921;

export const KEYCAP_WIDTH = 40;
export const KEYCAP_HEIGHT = 33;
export const KEYCAP_TOP = 962;

export const COLORS = {
  cream: "#F3ECDC",
  creamDim: "rgba(243,236,220,0.86)",
  gold: "#F6C64B",
  goldBright: "#FFD76E",
  goldDeep: "#E8A62E",
  noteCore: "#FFF6DA",
  noteLight: "#FFDFA0",
  noteMid: "#FFC24E",
  noteEdge: "#F0A51F",
  noteRim: "#D8961C",
  keyInk: "#2C3547",
  keyFace: "#F6F1E4",
  keyRing: "#C8BBA0",
  uiShadow: "rgba(0,0,0,0.62)",
  longEdge: "rgba(208,190,255,0.72)",
  longBody: "rgba(126,108,222,0.44)",
  longCenter: "rgba(196,182,255,0.72)",
  longCore: "#A8EDFA",
  longRing: "rgba(255,182,246,0.92)",
};

export const FONT_FAMILY = "HYWenHei";

export const SIZES = {
  comboNumber: 72,
  comboLabel: 22,
  perfect: 58,
  title: 22,
  score: 40,
  uid: 22,
  keyLetter: 30,
  keycap: 42,
  keyDotRadius: 17,
  shortNoteRadius: 48,
  longBeamWidth: 78,
  progressBarHeight: 6,
};

export function laneX(laneIndex) {
  return LANE_CENTER_X + (laneIndex - (LANE_COUNT - 1) / 2) * LANE_SPACING;
}

/** 判定线左右端点：轨道区两侧各留一点余量。 */
export const JUDGE_LINE_LEFT = laneX(0) - 38;
export const JUDGE_LINE_RIGHT = laneX(LANE_COUNT - 1) + 38;

/** 每列下方的键帽；中间是空格键。 */
export const LANE_KEYS = ["S", "D", "F", "space", "J", "K", "L"];
