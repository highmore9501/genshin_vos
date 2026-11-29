**中文** | [English](README.en.md)

# Genshin VOS · 原神演奏 UI 叠加

把一段演奏动画视频，做成原神音游风格的实机演奏画面：七轨下落音符、全连全完美、连击与分数。

同作者的另一个项目 **MusicDoll**，用 MIDI 直接生成乐器演奏动画（本项目常拿它的成片当素材）：<https://musicdoll.online>

## 输入与输出

- 输入：一段演奏视频（建议 1920×1080 / 60fps）+ 对应的 midi 文件。
- 输出：1920×1080 / 60fps / H.264 的 mp4，保留原视频音轨。
- 音符、连击、分数、进度全部由 midi 时间轴驱动；演奏视频与 midi 必须同一条时间轴（本项目的默认素材就是一致的）。

## 快速开始

1. 改 `config.json` 里的这几行：

```json
"performanceVideo": "H:\\音乐人偶教程\\作品\\玛薇卡solo.mp4",
"midiFile": "C:\\Users\\BigHippo78\\Music\\FullThrottle.mid",
"midiTracks": [2],
```

`midiTracks` 是要取用的轨道号（0 起）；一个文件里常有多轨（主旋律 / 伴奏 / 打击），这里填哪几条，谱面就只用哪几条的音符。留空 `[]` 表示全部轨道。

2. 双击 `render.bat`。

第一次运行会自动 `pnpm install`。整片 2 分 44 秒大约 4 分钟出片（本机 RTX 3060 + i7，libx264 veryfast）。

字体是可选的：仓库不带字体文件，`fontFile` 默认指向 `assets/fonts/HYWenHei-Extended.ttf`，没放这个文件也能出片，只是会退回系统字体。

也可以分步跑：

```powershell
node src/build-chart.mjs      # 解析 midi、排谱面，写 build/chart.json
node src/render.mjs           # 整片渲染
node src/preview.mjs --times 45,60,130   # 抽几帧预览，写到 build/preview
```

命令行临时换素材（不改 config.json）：

```powershell
node src/render.mjs --video "D:\某演奏.mp4" --midi "D:\某曲.mid" --tracks 2 --output "out\某曲.mp4" --title "某曲/传说"
```

`--tracks` 也接受逗号分隔的多条轨道（如 `--tracks 2,3`）。

## 参数

| 字段 | 说明 |
| --- | --- |
| `title` | 左上角歌名；留空则从 midi 文件名猜（去掉「艺术家 - 」和末尾括号） |
| `midiTracks` | 取用的 midi 轨道号数组（0 起），留空表示全部；命令行用 `--tracks` |
| `fontFile` | UI 字体文件（相对 `config.json` 或绝对路径）；留空、或指向不存在的文件时退回系统无衬线字体（Windows 上是微软雅黑）；命令行用 `--font` |
| `difficulty` | 拼在歌名后的难度，默认「传说」 |
| `uid` | 右下角 UID；留空则不显示 |
| `fps` | 输出帧率，默认 60 |
| `longNoteThreshold` | 长音符阈值（秒），默认 1.0 |
| `fallSpeed` | 音符下落速度（像素/秒），默认 1980，1080p 下与参考录屏一致 |
| `syncOffset` | midi 整体相对视频的时间偏移（秒），默认 0 |
| `fadeInSeconds` / `fadeOutSeconds` | UI 整体淡入/淡出时长；默认 0（常显，交给后期剪辑处理） |
| `uiEnd` | UI 结束时间（秒）；默认 0 = 跟视频一样长 |
| `encoder` | `libx264` 或 `nvenc` |
| `crf` / `preset` | 编码质量与速度 |

## 谱面规则

- 只处理 `midiTracks` 选中的轨道；轨道之间的音符即使音高、通道相同也各自配对（不会被误认成同一个音的开始/结束）。
- 七列按音名从左到右排：A B C D E F G，每个音符落在自己音名对应的那一列，旋律走向就是一条会在各列之间移动的线，看起来接近真实乐谱。
- 带升降号的音吸附到下方最近的天然音名（C♯ 落 C、B♭ 落 A），同音名的不同八度共用一个列。
- 同一时刻同一音名、八度不同的音符只有一列能画，多出来的挪到最近的空列（构建日志会报数）。
- 时长 ≥ `longNoteThreshold` 显示为蓝色长条，否则为黄色圆形音符。
- 模拟全连全完美：每个音符命中都给连击 +1、判定「完美」、加分；分数百分比 = 当前分 / 全曲满分。

## UI 说明

UI 的坐标、字号、颜色在 `src/ui/layout.mjs`，绘制在 `src/ui/draw.mjs`，预渲染精灵（音符、长条头、光环、键帽）在 `src/ui/assets.mjs`。

- 1080p 下七轨中心：310 / 526.5 / 743 / 959.5 / 1176 / 1392.5 / 1609（间距 216.5，正中一列在屏幕中心）；键帽 S D F 空格 J K L，空格键帽里画一个实心方块。判定线 y=921。
- 字体：由 `config.json` 的 `fontFile` 决定，默认指向 `assets/fonts/HYWenHei-Extended.ttf`（原神 UI 同款的汉仪文黑）。仓库里不附带任何字体文件，换字体只改这一行，细节见 [`assets/fonts/README.md`](assets/fonts/README.md)。
- 渲染管线：canvas 逐帧画透明 UI → RGBA 原始像素写入 ffmpeg stdin → 与演奏视频 overlay → H.264。
- 所有动画都是时间的确定函数，不依赖实时播放，音符在 midi onset 时刻正好到判定线。

## 目录

```
config.json          输入输出与参数
render.bat           一键出片
preview.bat          抽帧预览
src/midi.mjs         midi 解析（format 0/1、running status、tempo map、按轨道筛选音符）
src/chart.mjs        谱面生成（按音名落列、长/短、分数）
src/build-chart.mjs  生成 build/chart.json
src/ui/              UI 布局、精灵、逐帧绘制
src/render.mjs       整片渲染
src/preview.mjs      抽帧预览
assets/fonts/        字体目录（不附带字体，见其中的 README）
build/               chart.json 与预览图
out/                 成片
```

## 本次样片

`out\玛薇卡solo_原神UI_七列.mp4`：1920×1080 / 60fps / 2:44，1443 个音符（全部来自 midi 第 2 轨 lead）全连全完美，70635 分（100.0%），七列按音名 A–G 落位。

改七列之前的六列版留在 `out\玛薇卡solo_原神UI.mp4`，可用来对照。

## 注意

- 字体不在仓库里：`config.json` 的 `fontFile` 默认指向 `assets/fonts/HYWenHei-Extended.ttf`（汉仪文黑，来自 [cawa-93/HYWenHei-Extended-Font](https://github.com/cawa-93/HYWenHei-Extended-Font)，字体版权归汉仪字库，只用于个人非商业的粉丝向视频），你自己放一份到那个位置、或者把 `fontFile` 改成任意 `.ttf` / `.otf` / `.ttc` 就行；不想用汉仪的话留空即可，程序会退回系统字体。字体族名不用管，程序会用内部别名注册它。
- 演奏视频要比谱面长（或至少对齐）：超出的音符会被丢掉，超出视频的音符尾也会被截断，构建日志里报的是实际进谱的数目。
- 如果换的视频不是 1920×1080，渲染时会按比例缩放并补黑边（`scale` + `pad`）。
- `nvenc` 更快，但不同显卡画质略有差异；追求稳定用默认 `libx264`。
