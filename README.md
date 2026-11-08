# Genshin VOS · 原神演奏 UI 叠加

把一段演奏动画视频，做成「原神·五味交响」实机演奏画面的样子：六轨下落音符、全连全完美、连击与分数。

## 输入与输出

- 输入：一段演奏视频（建议 1920×1080 / 60fps）+ 对应的 midi 文件。
- 输出：1920×1080 / 60fps / H.264 的 mp4，保留原视频音轨。
- 音符、连击、分数、进度全部由 midi 时间轴驱动；演奏视频与 midi 必须同一条时间轴（本项目的默认素材就是一致的）。

## 快速开始

1. 改 `config.json` 里的两行路径：

```json
"performanceVideo": "H:\\音乐人偶教程\\作品\\高山流水CN.mp4",
"midiFile": "C:\\Users\\BigHippo78\\Music\\ncm-out\\midi\\华夏民族乐团 - 高山流水 (古筝独奏).mid"
```

2. 双击 `render.bat`。

第一次运行会自动 `pnpm install`。整片 3 分 40 秒大约 5 分钟出片（本机 RTX 3060 + i7，libx264 veryfast）。

也可以分步跑：

```powershell
node src/build-chart.mjs      # 解析 midi、排谱面，写 build/chart.json
node src/render.mjs           # 整片渲染
node src/preview.mjs --times 45,60,130   # 抽几帧预览，写到 build/preview
```

命令行临时换素材（不改 config.json）：

```powershell
node src/render.mjs --video "D:\某演奏.mp4" --midi "D:\某曲.mid" --output "out\某曲.mp4" --title "某曲/传说"
```

## 参数

| 字段 | 说明 |
| --- | --- |
| `title` | 左上角歌名；留空则从 midi 文件名猜（去掉「艺术家 - 」和末尾括号） |
| `difficulty` | 拼在歌名后的难度，默认「传说」 |
| `uid` | 右下角 UID；留空则不显示 |
| `fps` | 输出帧率，默认 60 |
| `laneCount` | 轨道数，默认 6 |
| `longNoteThreshold` | 长音符阈值（秒），默认 1.0 |
| `fallSpeed` | 音符下落速度（像素/秒），默认 1980，1080p 下与参考录屏一致 |
| `randomSeed` | 轨道分配随机种子；换一个数会得到不同排布 |
| `syncOffset` | midi 整体相对视频的时间偏移（秒），默认 0 |
| `fadeInSeconds` / `fadeOutSeconds` | UI 整体淡入/淡出时长；默认 0（常显，交给后期剪辑处理） |
| `uiEnd` | UI 结束时间（秒）；默认 0 = 跟视频一样长 |
| `encoder` | `libx264` 或 `nvenc` |
| `crf` / `preset` | 编码质量与速度 |

## 谱面规则

- 每个 midi 音符对应一个下落音符；同一时刻的和弦分配不同轨道。
- 相邻两个音符不会落在同一轨道（优先避开正在长按的轨道，避不开时构建日志会报数）。
- 时长 ≥ `longNoteThreshold` 显示为蓝色长条，否则为黄色圆形音符。
- 模拟全连全完美：每个音符命中都给连击 +1、判定「完美」、加分；分数百分比 = 当前分 / 全曲满分。

## UI 说明

UI 的坐标、字号、颜色在 `src/ui/layout.mjs`，绘制在 `src/ui/draw.mjs`，预渲染精灵（音符、长条头、光环、键帽）在 `src/ui/assets.mjs`。

- 1080p 下六轨中心：418.5 / 635 / 851.5 / 1068 / 1284.5 / 1501；判定线 y=921。
- 字体：`assets/fonts/HYWenHei-Extended.ttf`（原神 UI 同款文黑），中文和数字都用它。
- 渲染管线：canvas 逐帧画透明 UI → RGBA 原始像素写入 ffmpeg stdin → 与演奏视频 overlay → H.264。
- 所有动画都是时间的确定函数，不依赖实时播放，音符在 midi onset 时刻正好到判定线。

## 目录

```
config.json          输入输出与参数
render.bat           一键出片
preview.bat          抽帧预览
src/midi.mjs         midi 解析（format 0/1、running status、tempo map）
src/chart.mjs        谱面生成（轨道分配、长/短、分数）
src/build-chart.mjs  生成 build/chart.json
src/ui/              UI 布局、精灵、逐帧绘制
src/render.mjs       整片渲染
src/preview.mjs      抽帧预览
assets/fonts/        HYWenHei 字体
build/               chart.json 与预览图
out/                 成片
```

## 本次样片

`out\高山流水_原神UI.mp4`：1920×1080 / 60fps / 3:40，521 个音符全连全完美，24535 分（100.0%）。

源视频自带的片尾卡仍然存在；按「UI 不做 fade」的要求，最后几秒 UI 会压在片尾卡上。换成干净的演奏视频（或后期剪掉片尾）即可，片头片尾由作者单独渲染、单独剪辑。

## 注意

- 字体 `HYWenHei-Extended.ttf` 来自 [cawa-93/HYWenHei-Extended-Font](https://github.com/cawa-93/HYWenHei-Extended-Font)（仓库 MIT）；汉仪文黑的字体版权归汉仪字库所有，这里仅用于个人非商业的粉丝向视频，不要随成片再分发字体文件。
- 默认素材的演奏视频是 3:40，midi 是 3:40.67；视频末尾会截断最后一个音的尾巴，这是正常的。
- 如果换的视频不是 1920×1080，渲染时会按比例缩放并补黑边（`scale` + `pad`）。
- `nvenc` 更快，但不同显卡画质略有差异；追求稳定用默认 `libx264`。
