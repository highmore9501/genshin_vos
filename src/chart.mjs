/**
 * 把 midi 音符表排成六轨谱面。
 *
 * 规则：
 *  - 同一时刻发声的音符（和弦）分配到互不相同的轨道；
 *  - 任何两个相邻音符（按时间顺序）不落在同一轨道；
 *  - 优先避开正在长按的轨道，避不开时允许穿过，并在 summary 里计数。
 *  - 轨道选择使用固定种子，重跑结果一致。
 */

function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom(items, random) {
  return items[Math.floor(random() * items.length)];
}

export function buildChart(parsedMidi, options) {
  const laneCount = options.laneCount ?? 6;
  const longNoteThreshold = options.longNoteThreshold ?? 1.0;
  const syncOffset = options.syncOffset ?? 0;
  const duration = options.duration;
  const random = mulberry32(options.randomSeed ?? 20261108);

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
  let previousLane = -1;
  let longOverlapCount = 0;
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
      const forbidden = new Set(usedInGroup);
      if (previousLane >= 0) forbidden.add(previousLane);
      let pool = [];
      for (let lane = 0; lane < laneCount; lane += 1) {
        if (!forbidden.has(lane)) pool.push(lane);
      }
      if (pool.length === 0) {
        // 和弦数量接近轨道数时，先保证同组不重复，允许和上一个音符同轨。
        pool = [];
        for (let lane = 0; lane < laneCount; lane += 1) {
          if (!usedInGroup.has(lane)) pool.push(lane);
        }
      }
      if (pool.length === 0) pool = Array.from({ length: laneCount }, (unused, lane) => lane);

      const freePool = pool.filter((lane) => !busyLanes.has(lane));
      const candidates = freePool.length > 0 ? freePool : pool;
      const lane = pickRandom(candidates, random);

      const isLong = item.duration >= longNoteThreshold;
      const comboBefore = combo;
      const value = 20 + Math.min(comboBefore, 100) * 0.3;
      combo += 1;
      score += value;

      if (isLong && busyLanes.has(lane)) longOverlapCount += 1;
      if (isLong) activeLongs.push({ lane, end: item.end });

      laneUse[lane] += 1;
      usedInGroup.add(lane);
      previousLane = lane;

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

    const groupNoteIndexes = chartNotes.slice(chartNotes.length - orderedItems.length).map((note) => note.index);
    groups[groups.indexOf(group)].noteIndexes = groupNoteIndexes;
    groups[groups.indexOf(group)].laneIndexes = groupNoteIndexes.map((noteIndex) => chartNotes[noteIndex].lane);
  }

  const finalScore = score;
  const lastNote = chartNotes[chartNotes.length - 1];
  const firstNote = chartNotes[0];

  return {
    meta: {
      duration,
      fps: options.fps ?? 60,
      laneCount,
      longNoteThreshold,
      randomSeed: options.randomSeed ?? 20261108,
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
      laneUse,
    },
  };
}
