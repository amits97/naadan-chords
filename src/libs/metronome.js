export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const DEFAULT_BPM = 120;
export const DEFAULT_TIME_SIGNATURE = "4/4";
export const TIME_SIGNATURE_PRESETS = [
  "2/4",
  "3/4",
  "4/4",
  "6/8",
  "5/4",
  "7/8",
  "12/8",
];
export const VALID_NOTE_VALUES = [2, 4, 8, 16];

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.1;

const CLICK_PROFILES = {
  downbeat: {
    startFreq: 1500,
    endFreq: 1180,
    pitchTime: 0.012,
    gainMultiplier: 0.9,
    decay: 0.042,
  },
  group: {
    startFreq: 1080,
    endFreq: 880,
    pitchTime: 0.012,
    gainMultiplier: 0.65,
    decay: 0.034,
  },
  beat: {
    startFreq: 880,
    endFreq: 720,
    pitchTime: 0.012,
    gainMultiplier: 0.55,
    decay: 0.032,
  },
};

export function clampBpm(bpm) {
  if (!Number.isFinite(bpm)) {
    return DEFAULT_BPM;
  }
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

export function parseTempo(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const str = String(value).trim();
  if (!str) {
    return null;
  }
  const match = str.match(/^(\d+(?:\.\d+)?)\s*(?:bpm)?$/i);
  if (!match) {
    return null;
  }
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed < MIN_BPM || parsed > MAX_BPM) {
    return null;
  }
  return Math.round(parsed);
}

export function parseTimeSignature(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const match = String(value).match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  if (!match) {
    return null;
  }
  const beats = parseInt(match[1], 10);
  const noteValue = parseInt(match[2], 10);
  if (beats < 1 || beats > 16 || !VALID_NOTE_VALUES.includes(noteValue)) {
    return null;
  }
  return {
    beats,
    noteValue,
    label: `${beats}/${noteValue}`,
  };
}

export function isCompoundMeter(beats, noteValue) {
  return noteValue === 8 && beats > 3 && beats % 3 === 0;
}

export function getBeatType(beatIndex, beats, noteValue) {
  if (beatIndex === 0) {
    return "downbeat";
  }
  if (isCompoundMeter(beats, noteValue) && beatIndex % 3 === 0) {
    return "group";
  }
  return "beat";
}

export function computeTapTempo(
  taps,
  now,
  { resetGapMs = 2000, maxTaps = 8 } = {}
) {
  if (
    !Array.isArray(taps) ||
    taps.length === 0 ||
    now - taps[taps.length - 1] > resetGapMs
  ) {
    return { taps: [now], bpm: null };
  }
  if (now <= taps[taps.length - 1]) {
    return { taps, bpm: null };
  }
  const nextTaps = [...taps, now].slice(-maxTaps);
  const totalSpan = nextTaps[nextTaps.length - 1] - nextTaps[0];
  const avgInterval = totalSpan / (nextTaps.length - 1);
  return {
    taps: nextTaps,
    bpm: clampBpm(60000 / avgInterval),
  };
}

export function getBeatIntervalSeconds(bpm) {
  return 60 / clampBpm(bpm);
}

export class MetronomeEngine {
  constructor({
    bpm = DEFAULT_BPM,
    beats = 4,
    noteValue = 4,
    volume = 0.75,
    onBeat = null,
    audioContextFactory = null,
  } = {}) {
    this.bpm = clampBpm(bpm);
    this.beats = beats;
    this.noteValue = noteValue;
    this.volume = Math.min(1, Math.max(0, volume));
    this.onBeat = onBeat;
    this.audioContextFactory = audioContextFactory;

    this.audioContext = null;
    this.timerId = null;
    this.visualTimers = new Set();
    this.isPlaying = false;
    this.currentBeat = 0;
    this.nextNoteTime = 0;
  }

  _ensureAudioContext() {
    if (this.audioContext && this.audioContext.state !== "closed") {
      return this.audioContext;
    }
    if (this.audioContextFactory) {
      this.audioContext = this.audioContextFactory();
      return this.audioContext;
    }
    if (typeof window === "undefined") {
      return null;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    this.audioContext = new AudioCtx();
    return this.audioContext;
  }

  setBpm(bpm) {
    this.bpm = clampBpm(bpm);
  }

  setTimeSignature(beats, noteValue) {
    this.beats = beats;
    this.noteValue = noteValue;
    if (this.currentBeat >= beats) {
      this.currentBeat = 0;
    }
  }

  setVolume(volume) {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  _scheduleClick(time, type) {
    if (this.volume <= 0 || !this.audioContext) {
      return;
    }
    const profile = CLICK_PROFILES[type] || CLICK_PROFILES.beat;
    const ctx = this.audioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(profile.startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(
      profile.endFreq,
      time + profile.pitchTime
    );

    const peak = Math.max(0.0001, this.volume * profile.gainMultiplier);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + profile.decay);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + profile.decay + 0.01);
  }

  _scheduleNote(beat, time) {
    const type = getBeatType(beat, this.beats, this.noteValue);
    this._scheduleClick(time, type);

    if (typeof this.onBeat === "function" && this.audioContext) {
      const delayMs = Math.max(0, (time - this.audioContext.currentTime) * 1000);
      const timerId = setTimeout(() => {
        this.visualTimers.delete(timerId);
        if (this.isPlaying) {
          this.onBeat({ beat, type });
        }
      }, delayMs);
      this.visualTimers.add(timerId);
    }
  }

  _advanceNote() {
    this.nextNoteTime += getBeatIntervalSeconds(this.bpm);
    this.currentBeat = (this.currentBeat + 1) % this.beats;
  }

  _scheduler() {
    if (!this.isPlaying || !this.audioContext) {
      return;
    }
    const now = this.audioContext.currentTime;
    if (this.nextNoteTime < now - 0.25) {
      this.nextNoteTime = now + 0.05;
    }
    while (this.nextNoteTime < now + SCHEDULE_AHEAD_SECONDS) {
      this._scheduleNote(this.currentBeat, this.nextNoteTime);
      this._advanceNote();
    }
  }

  start() {
    const ctx = this._ensureAudioContext();
    if (!ctx) {
      return false;
    }
    if (this.isPlaying) {
      return true;
    }
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      Promise.resolve(ctx.resume()).catch(() => {});
    }
    this.isPlaying = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.03;
    this._scheduler();
    this.timerId = setInterval(() => this._scheduler(), LOOKAHEAD_MS);
    return true;
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.visualTimers.forEach((id) => clearTimeout(id));
    this.visualTimers.clear();
    this.currentBeat = 0;
  }

  dispose() {
    this.stop();
    if (this.audioContext && this.audioContext.state !== "closed") {
      if (typeof this.audioContext.close === "function") {
        Promise.resolve(this.audioContext.close()).catch(() => {});
      }
      this.audioContext = null;
    }
  }
}
