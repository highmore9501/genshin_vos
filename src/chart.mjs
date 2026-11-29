/**
 * 把 midi 音符表排成七轨谱面。
 *
 * 规则：
 *  - 列按音名排：从左到右 A B C D E F G，每个音符落在自己音名的那一列，整体看起来接近一份乐谱；
 *  - 带升降号的音吸附到它下方最近的天然音名（C♯ 落 C、B♭ 落 A）；
 *  - 同一时刻同一音名、只是八度不同的音符只有一列可用，多出来的挪到最近的空列，并在 summary 里计数；
 *  - 每个音符命中都给连击 +1、判定「完美」、加分，模拟全连全完美。
 */

/** 列号从左到右对应的音名。 */
export const LANE_NOTE_NAMES = ["A", "B", "C", "D", "E", "F", "G"];

/** 12 个半音各自归属的天然音名：升号、降号都往下靠到前一个天然音。 */
const NATURAL_PITCH_CLASS = [0, 0, 2, 2, 4, 5, 5, 7, 7, 9, 9, 11];

const LANE_BY_NATURAL_PITCH_CLASS = new Map([
  [9, 0], // A
  [11, 1], // B
  [0, 2], // C
  [2, 3], // D
  [4, 4], // E
  [5, 5], // F
  [7, 6], // G
]);

/** 音高（midi 号）→ 列号：取音名，升降号往下吸附到天然音。 */
export function laneForPitch(pitch) {
  const pitchClass = ((pitch % 12) + 12) % 12;
  return LANE_BY_NATURAL_PITCH_CLASS.get(NATURAL_PITCH_CLASS[pitchClass]);
}

/** 从 preferredLane 往两边找最近的空列；全占满时返回 -1。 */
function nearestFreeLane(preferredLane, usedLanes, laneCount) {
  for (let distance = 1; distance < laneCount; distance += 1) {
    for (const direction of [-1, 1]) {
      const candidate = preferredLane + direction * distance;
      if (candidate >= 0 && candidate < laneCount && !usedLanes.has(candidate)) return candidate;
    }
  }
  return -1;
}

export function buildChart(parsedMidi, options) {
  const laneCount = LANE_NOTE_NAMES.length;
  const longNoteThreshold = options.longNoteThreshold ?? 1.0;
  const syncOffset = options.syncOffset ?? 0;
  const duration = options.duration;

  const notes = [];
  for (const source of parsedMidi.notes) {
    const onset = source.onset + syncOffset;
    const end = source.end + syncOffset;
    if (onset < -0.05) continue;
    if (onset >= duration - 0.02) continue;
    const clippedEnd = Math.min(end, duration);
    if (clippedEnd - onset < 0.02) continue;
    notes.push({
      onset,
      end: clippedEnd,
      duration: clippedEnd - onset,
      pitch: source.pitch,
      velocity: source.velocity,
      channel: source.channel,
      trackIndex: source.trackIndex,
    });
  }
  notes.sort((left, right) => left.onset - right.onset || right.pitch - left.pitch);

  // 同一时刻（1ms 容差）的音符合成一组。
  const groups = [];
  for (const note of notes) {
    const key = Math.round(note.onset * 1000);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.key === key) {
      lastGroup.items.push(note);
    } else {
      groups.push({ key, onset: key / 1000, items: [note] });
    }
  }

  const activeLongs = [];
  let longOverlapCount = 0;
  let octaveCollisionCount = 0;
  let maxConcurrentLongs = 0;
  const laneUse = new Array(laneCount).fill(0);
  const chartNotes = [];
  let combo = 0;
  let score = 0;

  for (const group of groups) {
    for (let index = activeLongs.length - 1; index >= 0; index -= 1) {
      if (activeLongs[index].end <= group.onset + 0.001) activeLongs.splice(index, 1);
    }
    maxConcurrentLongs = Math.max(maxConcurrentLongs, activeLongs.length);
    const busyLanes = new Set(activeLongs.map((entry) => entry.lane));
    const usedInGroup = new Set();
    const orderedItems = group.items.slice().sort((left, right) => right.pitch - left.pitch);

    for (const item of orderedItems) {
      const preferredLane = laneForPitch(item.pitch);
      let lane = preferredLane;
      if (usedInGroup.has(lane)) {
        // 同一时刻八度重复的同一个音名：只有一列能画，挪到最近的空列。
        const shiftedLane = nearestFreeLane(preferredLane, usedInGroup, laneCount);
        if (shiftedLane >= 0) {
          lane = shiftedLane;
          octaveCollisionCount += 1;
        }
      }

      const isLong = item.duration >= longNoteThreshold;
      const comboBefore = combo;
      const value = 20 + Math.min(comboBefore, 100) * 0.3;
      combo += 1;
      score += value;

      if (isLong && busyLanes.has(lane)) longOverlapCount += 1;
      if (isLong) activeLongs.push({ lane, end: item.end });

      laneUse[lane] += 1;
      usedInGroup.add(lane);

      chartNotes.push({
        index: chartNotes.length,
        onset: Number(item.onset.toFixed(4)),
        end: Number(item.end.toFixed(4)),
        duration: Number(item.duration.toFixed(4)),
        pitch: item.pitch,
        velocity: item.velocity,
        trackIndex: item.trackIndex,
        lane,
        type: isLong ? "long" : "short",
        comboBefore,
        scoreBefore: Number(score.toFixed(2)) - value,
        value: Number(value.toFixed(2)),
      });
    }

    const groupNotes = chartNotes.slice(chartNotes.length - orderedItems.length);
    group.noteIndexes = groupNotes.map((note) => note.index);
    group.laneIndexes = groupNotes.map((note) => note.lane);
  }

  const finalScore = score;
  const lastNote = chartNotes[chartNotes.length - 1];
  const firstNote = chartNotes[0];

  return {
    meta: {
      duration,
      fps: options.fps ?? 60,
      laneCount,
      laneNoteNames: LANE_NOTE_NAMES,
      longNoteThreshold,
      syncOffset,
    },
    notes: chartNotes,
    groups: groups.map((group) => ({
      onset: group.onset,
      noteIndexes: group.noteIndexes,
      laneIndexes: group.laneIndexes,
    })),
    summary: {
      noteCount: chartNotes.length,
      longCount: chartNotes.filter((note) => note.type === "long").length,
      shortCount: chartNotes.filter((note) => note.type === "short").length,
      firstNoteOnset: firstNote ? firstNote.onset : null,
      lastNoteEnd: lastNote ? lastNote.end : null,
      finalScore: Number(finalScore.toFixed(2)),
      maxConcurrentLongs,
      longOverlapCount,
      octaveCollisionCount,
      laneUse,
    },
  };
}
