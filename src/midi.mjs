/**
 * 标准 midi 文件（SMF）解析。
 *
 * 只做这件事需要的部分：读出所有 note on/off，按 tempo map 换成秒。
 * 支持 format 0/1，running status，SMPTE 时间基准；不支持 format 2 的多序列。
 *
 * 轨道选择：一个文件里常有「主旋律 / 伴奏 / 打击」多条轨道，本工具只为选中的轨道出谱面。
 * 速度（tempo）始终取自全文件（format 1 通常把它放在单独的指挥轨里），与选哪几条轨道无关。
 */

const textDecoder = new TextDecoder("utf-8", { fatal: false });

class ByteReader {
  constructor(bytes) {
    this.bytes = bytes;
    this.offset = 0;
  }

  ensure(count) {
    if (this.offset + count > this.bytes.length) {
      throw new Error(`midi 文件在偏移 ${this.offset} 处被截断（还需要 ${count} 字节）`);
    }
  }

  u8() {
    this.ensure(1);
    return this.bytes[this.offset++];
  }

  peekU8() {
    this.ensure(1);
    return this.bytes[this.offset];
  }

  u16() {
    this.ensure(2);
    const value = (this.bytes[this.offset] << 8) | this.bytes[this.offset + 1];
    this.offset += 2;
    return value;
  }

  i16() {
    const value = this.u16();
    return value >= 0x8000 ? value - 0x10000 : value;
  }

  u32() {
    this.ensure(4);
    const value =
      this.bytes[this.offset] * 0x1000000 +
      ((this.bytes[this.offset + 1] << 16) | (this.bytes[this.offset + 2] << 8) | this.bytes[this.offset + 3]);
    this.offset += 4;
    return value >>> 0;
  }

  ascii(length) {
    this.ensure(length);
    let text = "";
    for (let index = 0; index < length; index += 1) {
      text += String.fromCharCode(this.bytes[this.offset + index]);
    }
    this.offset += length;
    return text;
  }

  skip(length) {
    this.ensure(length);
    this.offset += length;
  }

  /** midi 的可变长度整数：每字节 7 位，最高位表示还有后续。 */
  vlq() {
    let value = 0;
    for (let count = 0; count < 5; count += 1) {
      const byte = this.u8();
      value = (value << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error(`midi 可变长度整数过长（偏移 ${this.offset}）`);
  }
}

function parseTrack(reader, trackIndex, trackEnd) {
  const events = [];
  let absoluteTick = 0;
  let runningStatus = 0;
  let name = "";
  const channels = new Set();
  const programs = new Set();

  // 只在本轨道的数据范围内解析：midi 的块长度是唯一的边界依据，
  // 结束标记（FF 2F）后面也可能还有填充字节。
  while (reader.offset < trackEnd) {
    const delta = reader.vlq();
    absoluteTick += delta;
    if (reader.offset >= trackEnd) break;
    let status = reader.peekU8();

    if (status === 0xff) {
      // meta 事件：不参与 running status
      reader.u8();
      const metaType = reader.u8();
      const length = reader.vlq();
      if (metaType === 0x51 && length === 3) {
        const microsecondsPerQuarter = (reader.u8() << 16) | (reader.u8() << 8) | reader.u8();
        events.push({ tick: absoluteTick, type: "tempo", microsecondsPerQuarter, trackIndex });
      } else if (metaType === 0x03) {
        name = textDecoder.decode(reader.bytes.subarray(reader.offset, reader.offset + length)).replace(/\0.*$/, "").trim();
        reader.skip(length);
      } else {
        reader.skip(length);
      }
      if (metaType === 0x2f) break;
      continue;
    }

    if (status === 0xf0 || status === 0xf7) {
      reader.u8();
      const length = reader.vlq();
      reader.skip(length);
      continue;
    }

    if (status >= 0x80) {
      reader.u8();
      runningStatus = status;
    } else {
      status = runningStatus;
      if (!status) throw new Error(`midi 轨道 ${trackIndex} 在偏移 ${reader.offset} 处缺少 running status`);
    }

    const command = status & 0xf0;
    const channel = status & 0x0f;
    channels.add(channel);

    if (command === 0x80 || command === 0x90) {
      const note = reader.u8();
      const velocity = reader.u8();
      const isNoteOn = command === 0x90 && velocity > 0;
      events.push({
        tick: absoluteTick,
        type: isNoteOn ? "noteOn" : "noteOff",
        channel,
        note,
        velocity,
        trackIndex,
      });
    } else if (command === 0xa0 || command === 0xb0 || command === 0xe0) {
      reader.skip(2);
    } else if (command === 0xc0) {
      programs.add(reader.u8());
    } else if (command === 0xd0) {
      reader.skip(1);
    } else {
      throw new Error(`midi 轨道 ${trackIndex} 在偏移 ${reader.offset} 处遇到未知状态字节 0x${status.toString(16)}`);
    }
  }

  return { events, endTick: absoluteTick, name, channels: [...channels], programs: [...programs] };
}

function buildTempoMap(tempoEvents, ticksPerBeat, division) {
  if (division < 0) {
    const framesPerSecond = -(division >> 8);
    const ticksPerFrame = division & 0xff;
    const secondsPerTick = 1 / (framesPerSecond * ticksPerFrame);
    return {
      tickToSeconds: (tick) => tick * secondsPerTick,
      secondsPerTick,
    };
  }

  const sorted = [{ tick: 0, microsecondsPerQuarter: 500000 }, ...tempoEvents]
    .slice()
    .sort((left, right) => left.tick - right.tick);

  // 同一 tick 上多个 tempo 时，以最后一个为准。
  const segments = [];
  for (const event of sorted) {
    const previous = segments[segments.length - 1];
    if (previous && previous.tick === event.tick) {
      previous.microsecondsPerQuarter = event.microsecondsPerQuarter;
      previous.secondsPerTick = event.microsecondsPerQuarter / 1_000_000 / ticksPerBeat;
      continue;
    }
    segments.push({
      tick: event.tick,
      microsecondsPerQuarter: event.microsecondsPerQuarter,
      secondsPerTick: event.microsecondsPerQuarter / 1_000_000 / ticksPerBeat,
      secondsAtTick: 0,
    });
  }

  for (let index = 1; index < segments.length; index += 1) {
    const previous = segments[index - 1];
    const current = segments[index];
    current.secondsAtTick =
      previous.secondsAtTick + (current.tick - previous.tick) * previous.secondsPerTick;
  }

  const tickToSeconds = (tick) => {
    if (tick <= 0) return 0;
    let low = 0;
    let high = segments.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (segments[middle].tick <= tick) low = middle;
      else high = middle - 1;
    }
    const segment = segments[low];
    return segment.secondsAtTick + (tick - segment.tick) * segment.secondsPerTick;
  };

  return {
    tickToSeconds,
    secondsPerTick: segments[0].secondsPerTick,
  };
}

/**
 * @param {Uint8Array} bytes
 * @param {{ trackIndexes?: number[] | null }} [options] 只取这些轨道的音符；不传或传空数组表示全部轨道。
 * @returns {{
 *   notes: Array<{onset:number,end:number,duration:number,pitch:number,velocity:number,channel:number,trackIndex:number}>,
 *   durationSeconds:number,
 *   lastNoteEnd:number,
 *   trackCount:number,
 *   ticksPerBeat:number,
 *   format:number,
 *   tracks: Array<{index:number,name:string,noteCount:number,channels:number[],programs:number[],selected:boolean}>,
 *   selectedTrackIndexes:number[],
 * }}
 */
export function parseMidi(bytes, options = {}) {
  const reader = new ByteReader(bytes);
  const headerChunkType = reader.ascii(4);
  if (headerChunkType !== "MThd") throw new Error(`不是 midi 文件：文件头为 ${JSON.stringify(headerChunkType)}`);
  const headerLength = reader.u32();
  const format = reader.u16();
  const trackCount = reader.u16();
  const division = reader.i16();
  reader.skip(headerLength - 6);

  const tracks = [];
  for (let trackIndex = 0; trackIndex < trackCount; trackIndex += 1) {
    const chunkType = reader.ascii(4);
    const length = reader.u32();
    if (chunkType !== "MTrk") throw new Error(`轨道 ${trackIndex} 不是 MTrk，而是 ${JSON.stringify(chunkType)}`);
    const trackStart = reader.offset;
    tracks.push({ index: trackIndex, ...parseTrack(reader, trackIndex, trackStart + length) });
    reader.offset = trackStart + length;
  }

  const selectedTrackIndexes = resolveTrackIndexes(options.trackIndexes, trackCount);
  const selected = new Set(selectedTrackIndexes);

  // 速度表取自全文件：format 1 的 tempo 通常单独放在第一条轨道里，与选哪几条轨道无关。
  const allEvents = tracks.flatMap((track) => track.events);
  const tempoEvents = allEvents.filter((event) => event.type === "tempo");
  const ticksPerBeat = division > 0 ? division : 0;
  const { tickToSeconds } = buildTempoMap(tempoEvents, ticksPerBeat || 480, division);

  const active = new Map();
  const rawNotes = [];
  const endTick = Math.max(0, ...tracks.map((track) => track.endTick));

  const closeNote = (key, offTick) => {
    const queue = active.get(key);
    if (!queue || queue.length === 0) return;
    const start = queue.shift();
    if (offTick <= start.tick) return;
    rawNotes.push({
      startTick: start.tick,
      endTick: offTick,
      pitch: start.note,
      velocity: start.velocity,
      channel: start.channel,
      trackIndex: start.trackIndex,
    });
  };

  // 同一音高在不同轨道上同时发声是常事（主旋律与伴奏重叠），配对键必须带上轨道号。
  for (const track of tracks) {
    if (!selected.has(track.index)) continue;
    for (const event of track.events) {
      const key = `${track.index}:${event.channel}:${event.note}`;
      if (event.type === "noteOn") {
        if (!active.has(key)) active.set(key, []);
        active.get(key).push(event);
      } else if (event.type === "noteOff") {
        closeNote(key, event.tick);
      }
    }
  }

  for (const [key, queue] of active) {
    while (queue.length > 0) closeNote(key, endTick);
  }

  const notes = rawNotes
    .map((note) => {
      const onset = tickToSeconds(note.startTick);
      const end = tickToSeconds(note.endTick);
      return {
        onset,
        end,
        duration: end - onset,
        pitch: note.pitch,
        velocity: note.velocity,
        channel: note.channel,
        trackIndex: note.trackIndex,
      };
    })
    .sort((left, right) => left.onset - right.onset || right.pitch - left.pitch);

  const trackSummaries = tracks.map((track) => ({
    index: track.index,
    name: track.name,
    noteCount: track.events.filter((event) => event.type === "noteOn").length,
    channels: track.channels,
    programs: track.programs,
    selected: selected.has(track.index),
  }));

  return {
    notes,
    durationSeconds: tickToSeconds(endTick),
    lastNoteEnd: notes.length > 0 ? notes[notes.length - 1].end : 0,
    trackCount,
    ticksPerBeat,
    format,
    tracks: trackSummaries,
    selectedTrackIndexes,
  };
}

/** 把配置里的轨道号规整成升序、去重、落在合法范围内的整数列表；空列表表示全部轨道。 */
function resolveTrackIndexes(requested, trackCount) {
  const allTrackIndexes = Array.from({ length: trackCount }, (unused, trackIndex) => trackIndex);
  if (requested === undefined || requested === null) return allTrackIndexes;
  const list = Array.isArray(requested) ? requested : [requested];
  if (list.length === 0) return allTrackIndexes;
  const indexes = list
    .map((entry) => Number(entry))
    .filter((entry) => Number.isInteger(entry) && entry >= 0 && entry < trackCount);
  if (indexes.length === 0) {
    throw new Error(`指定的 midi 轨道不在文件里：${JSON.stringify(requested)}（文件共 ${trackCount} 轨，编号 0-${trackCount - 1}）`);
  }
  return [...new Set(indexes)].sort((left, right) => left - right);
}
