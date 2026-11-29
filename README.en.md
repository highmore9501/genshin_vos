[中文](README.md) | **English**

# Genshin VOS · Genshin-style rhythm-game UI overlay

Turns a performance video into something that looks like a real Genshin Impact rhythm-game run: seven lanes of falling notes, a full combo, a "Perfect" on every note, combo counter and score.

Another project by the same author, **MusicDoll**, turns MIDI into instrument performance animation (its output is what this tool usually takes as input): <https://musicdoll.online>

## Input and output

- Input: a performance video (1920×1080 / 60 fps recommended) plus the matching MIDI file.
- Output: an H.264 mp4 at 1920×1080 / 60 fps that keeps the original audio track untouched.
- Notes, combo, score and the progress bar are all driven by the MIDI timeline, so the video and the MIDI have to share the same timeline (the bundled sample pair does).

## Quick start

1. Edit these lines in `config.json`:

```json
"performanceVideo": "D:\\Videos\\performance.mp4",
"midiFile": "D:\\Music\\song.mid",
"midiTracks": [2],
```

`midiTracks` lists the track numbers to use (0-based). A file usually carries several tracks (lead, accompaniment, drums); only the notes from the selected tracks end up in the chart. An empty `[]` means all tracks.

2. Double-click `render.bat`.

The first run installs the dependencies with `pnpm install`. A 2:44 film renders in roughly 4 minutes on an RTX 3060 + i7 with libx264 at veryfast.

The font is optional: no font ships with the repository, and `fontFile` points at `assets/fonts/HYWenHei-Extended.ttf` by default. Without that file the render still works, using the system font.

You can also run the steps yourself:

```powershell
node src/build-chart.mjs      # parse the MIDI, build the chart, write build/chart.json
node src/render.mjs           # render the whole film
node src/preview.mjs --times 45,60,130   # dump a few preview frames into build/preview
```

Swap inputs from the command line without touching `config.json`:

```powershell
node src/render.mjs --video "D:\Videos\performance.mp4" --midi "D:\Music\song.mid" --tracks 2 --output "out\song.mp4" --title "Song/Legend"
```

`--tracks` also accepts a comma-separated list (e.g. `--tracks 2,3`).

The one-click scripts are Windows `.bat` files; on other platforms run the node commands directly.

## Options

| Field | Meaning |
| --- | --- |
| `title` | Song name in the top-left corner; empty means "guess it from the MIDI file name" (drops a leading `Artist - ` and a trailing parenthesised part) |
| `midiTracks` | MIDI track numbers to use (0-based), empty means all; the CLI flag is `--tracks` |
| `fontFile` | UI font file, relative to `config.json` or absolute; empty or missing falls back to the system sans-serif font (Microsoft YaHei on Windows); the CLI flag is `--font` |
| `difficulty` | Difficulty suffix appended to the title, default `传说` ("Legend") |
| `uid` | UID in the bottom-right corner; empty hides it |
| `fps` | Output frame rate, default 60 |
| `longNoteThreshold` | Long-note threshold in seconds, default 1.0 |
| `fallSpeed` | Note fall speed in pixels per second, default 1980, which matches the reference recording at 1080p |
| `syncOffset` | Global MIDI offset against the video, in seconds, default 0 |
| `fadeInSeconds` / `fadeOutSeconds` | UI fade-in / fade-out duration; default 0 (always on, fades are left to your editor) |
| `uiEnd` | When the UI ends, in seconds; default 0 = as long as the video |
| `encoder` | `libx264` or `nvenc` |
| `crf` / `preset` | Encoding quality and speed |

## Chart rules

- Only the tracks listed in `midiTracks` are used. Notes are paired per track, so the same pitch on the same channel in two different tracks never eats the other one's note-off.
- The seven lanes are the note names in order, left to right: **A B C D E F G**. Every note lands in the lane of its own pitch class, so the melody reads as a line walking across the lanes — close to what a real score looks like.
- Accidentals snap down to the nearest natural note below (`C♯ → C`, `B♭ → A`); different octaves of the same note share one lane.
- When two notes of the same name sound at the same moment (octave doubling), only one lane is available; the extra note moves to the nearest empty lane and the build log counts these.
- Notes at least `longNoteThreshold` seconds long become blue hold bars; everything shorter is a round yellow note.
- Full combo, all Perfect: every hit adds +1 combo, shows "Perfect" and scores. The percentage is current score over the chart maximum.

## UI

Coordinates, font sizes and colours live in `src/ui/layout.mjs`; the per-frame drawing is in `src/ui/draw.mjs`; pre-rendered sprites (notes, hold heads, hit rings, keycaps) are in `src/ui/assets.mjs`.

- At 1080p the seven lanes are centred on 310 / 526.5 / 743 / 959.5 / 1176 / 1392.5 / 1609 (216.5 px apart, the middle lane on the screen centre). The keycaps read S D F Space J K L, with a solid square on the space cap. The judgement line sits at y = 921.
- Font: taken from `fontFile` in `config.json`, which points at `assets/fonts/HYWenHei-Extended.ttf` by default (the Hanyi 文黑 face the game UI uses). No font ships with the repository — drop your own file there, point `fontFile` at any `.ttf` / `.otf` / `.ttc`, or leave it empty to use the system font. See [`assets/fonts/README.md`](assets/fonts/README.md).
- Pipeline: canvas draws a transparent UI for each frame → raw RGBA pixels go to ffmpeg's stdin → overlaid on the performance video → H.264.
- Every animation is a deterministic function of time rather than of playback, so each note reaches the judgement line exactly at its MIDI onset.

## Repository layout

```
config.json          inputs, output and options
render.bat           one-click render
preview.bat          preview frames
src/midi.mjs         MIDI parser (format 0/1, running status, tempo map, track filter)
src/chart.mjs        chart builder (pitch-class lanes, short/long, score)
src/build-chart.mjs  writes build/chart.json
src/ui/              layout, sprites, per-frame drawing
src/render.mjs       full-film render
src/preview.mjs      preview frames
assets/fonts/        font folder (ships no font, see its README)
build/               chart.json and previews
out/                 rendered films
```

## Sample

`out\玛薇卡solo_原神UI_七列.mp4`: 1920×1080 / 60 fps / 2:44, 1443 notes (all from MIDI track 2, "lead"), full combo, all Perfect, 70635 points (100.0 %), with the seven lanes placed by note name A–G.

The earlier six-lane cut is kept at `out\玛薇卡solo_原神UI.mp4` for comparison.

## Notes

- The font is not in the repository. `fontFile` in `config.json` points at `assets/fonts/HYWenHei-Extended.ttf` by default — Hanyi 文黑, mirrored from [cawa-93/HYWenHei-Extended-Font](https://github.com/cawa-93/HYWenHei-Extended-Font); the typeface itself belongs to Hanyi Fonts and is meant for personal, non-commercial fan videos. Put your own copy there, or point `fontFile` at any `.ttf` / `.otf` / `.ttc` you own; leave it empty to fall back to the system font. You never have to know the family name inside the file — it is registered under an internal alias.
- The performance video has to be at least as long as the chart: notes past the end are dropped and note tails are clipped, and the build log reports how many notes actually made it in.
- Videos that are not 1920×1080 are scaled and letterboxed at render time (`scale` + `pad`).
- `nvenc` is faster, but quality differs slightly between GPUs; the default `libx264` is the safe choice.
