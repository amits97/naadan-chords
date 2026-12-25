import {
  MIN_BPM,
  MAX_BPM,
  DEFAULT_BPM,
  clampBpm,
  parseTempo,
  parseTimeSignature,
  isCompoundMeter,
  getBeatType,
  computeTapTempo,
  getBeatIntervalSeconds,
  MetronomeEngine,
} from "../metronome";

function createMockAudioContext() {
  const oscillators = [];
  const gains = [];

  const ctx = {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resume: jest.fn(() => {
      ctx.state = "running";
      return Promise.resolve();
    }),
    close: jest.fn(() => {
      ctx.state = "closed";
      return Promise.resolve();
    }),
    createOscillator: jest.fn(() => {
      const osc = {
        type: "",
        frequency: {
          setValueAtTime: jest.fn(),
          exponentialRampToValueAtTime: jest.fn(),
        },
        connect: jest.fn(),
        start: jest.fn(),
        stop: jest.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: jest.fn(() => {
      const gain = {
        gain: {
          setValueAtTime: jest.fn(),
          linearRampToValueAtTime: jest.fn(),
          exponentialRampToValueAtTime: jest.fn(),
        },
        connect: jest.fn(),
      };
      gains.push(gain);
      return gain;
    }),
    oscillators,
    gains,
  };

  return ctx;
}

describe("metronome helpers", () => {
  describe("clampBpm", () => {
    it("clamps values below MIN_BPM and above MAX_BPM", () => {
      expect(clampBpm(10)).toBe(MIN_BPM);
      expect(clampBpm(500)).toBe(MAX_BPM);
    });

    it("rounds finite values and falls back to DEFAULT_BPM for non-finite", () => {
      expect(clampBpm(95.6)).toBe(96);
      expect(clampBpm(NaN)).toBe(DEFAULT_BPM);
      expect(clampBpm(Infinity)).toBe(DEFAULT_BPM);
    });
  });

  describe("parseTempo", () => {
    it("parses valid integers, floats, and strings with bpm suffix", () => {
      expect(parseTempo(120)).toBe(120);
      expect(parseTempo("96")).toBe(96);
      expect(parseTempo("96 bpm")).toBe(96);
      expect(parseTempo("  108.4 BPM  ")).toBe(108);
    });

    it("returns null for empty, invalid, or out-of-range partial inputs", () => {
      expect(parseTempo("")).toBeNull();
      expect(parseTempo(null)).toBeNull();
      expect(parseTempo(undefined)).toBeNull();
      expect(parseTempo("1")).toBeNull();
      expect(parseTempo("12")).toBeNull();
      expect(parseTempo("301")).toBeNull();
      expect(parseTempo("fast")).toBeNull();
    });
  });

  describe("parseTimeSignature", () => {
    it("parses standard, compound, and odd meters with whitespace", () => {
      expect(parseTimeSignature("4/4")).toEqual({
        beats: 4,
        noteValue: 4,
        label: "4/4",
      });
      expect(parseTimeSignature(" 6 / 8 ")).toEqual({
        beats: 6,
        noteValue: 8,
        label: "6/8",
      });
      expect(parseTimeSignature("7/8")).toEqual({
        beats: 7,
        noteValue: 8,
        label: "7/8",
      });
      expect(parseTimeSignature("12/16")).toEqual({
        beats: 12,
        noteValue: 16,
        label: "12/16",
      });
    });

    it("rejects partial or invalid time signatures", () => {
      expect(parseTimeSignature("")).toBeNull();
      expect(parseTimeSignature("6/")).toBeNull();
      expect(parseTimeSignature("0/4")).toBeNull();
      expect(parseTimeSignature("17/4")).toBeNull();
      expect(parseTimeSignature("4/5")).toBeNull();
      expect(parseTimeSignature("waltz")).toBeNull();
    });
  });

  describe("isCompoundMeter", () => {
    it("identifies compound eighth-note meters", () => {
      expect(isCompoundMeter(6, 8)).toBe(true);
      expect(isCompoundMeter(9, 8)).toBe(true);
      expect(isCompoundMeter(12, 8)).toBe(true);
      expect(isCompoundMeter(3, 8)).toBe(false);
      expect(isCompoundMeter(7, 8)).toBe(false);
      expect(isCompoundMeter(6, 4)).toBe(false);
    });
  });

  describe("getBeatType", () => {
    it("marks downbeat on beat 0", () => {
      expect(getBeatType(0, 4, 4)).toBe("downbeat");
      expect(getBeatType(0, 6, 8)).toBe("downbeat");
    });

    it("marks compound meter group accents in 6/8, 9/8, and 12/8", () => {
      expect(getBeatType(3, 6, 8)).toBe("group");
      expect(getBeatType(1, 6, 8)).toBe("beat");
      expect(getBeatType(3, 9, 8)).toBe("group");
      expect(getBeatType(6, 9, 8)).toBe("group");
      expect(getBeatType(3, 12, 8)).toBe("group");
      expect(getBeatType(6, 12, 8)).toBe("group");
      expect(getBeatType(9, 12, 8)).toBe("group");
    });

    it("does not apply group accents to non-compound meters", () => {
      expect(getBeatType(2, 4, 4)).toBe("beat");
      expect(getBeatType(2, 3, 4)).toBe("beat");
      expect(getBeatType(3, 7, 8)).toBe("beat");
    });
  });

  describe("computeTapTempo", () => {
    it("starts a sequence on the first tap without returning a bpm", () => {
      expect(computeTapTempo([], 1000)).toEqual({ taps: [1000], bpm: null });
    });

    it("computes accurate bpm across steady taps", () => {
      let state = computeTapTempo([], 0);
      state = computeTapTempo(state.taps, 500);
      expect(state.bpm).toBe(120);
      state = computeTapTempo(state.taps, 1000);
      expect(state.bpm).toBe(120);
      state = computeTapTempo(state.taps, 1500);
      expect(state.bpm).toBe(120);
    });

    it("keeps only the most recent maxTaps entries", () => {
      let taps = [];
      for (let i = 0; i < 10; i++) {
        const res = computeTapTempo(taps, i * 600, { maxTaps: 4 });
        taps = res.taps;
      }
      expect(taps).toHaveLength(4);
      expect(taps[0]).toBe(3600);
      expect(taps[3]).toBe(5400);
    });

    it("resets sequence after gap exceeds resetGapMs", () => {
      expect(computeTapTempo([0, 500], 3000, { resetGapMs: 2000 })).toEqual({
        taps: [3000],
        bpm: null,
      });
    });

    it("clamps extreme tap tempos and ignores non-increasing timestamps", () => {
      expect(computeTapTempo([1000], 1050).bpm).toBe(MAX_BPM);
      expect(computeTapTempo([1000], 1000)).toEqual({ taps: [1000], bpm: null });
      expect(computeTapTempo([1000], 900)).toEqual({ taps: [1000], bpm: null });
    });
  });

  describe("getBeatIntervalSeconds", () => {
    it("returns seconds per beat", () => {
      expect(getBeatIntervalSeconds(120)).toBeCloseTo(0.5);
      expect(getBeatIntervalSeconds(60)).toBeCloseTo(1);
    });
  });
});

describe("MetronomeEngine", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns false when AudioContext is unavailable", () => {
    const engine = new MetronomeEngine({ audioContextFactory: () => null });
    expect(engine.start()).toBe(false);
    expect(engine.isPlaying).toBe(false);
  });

  it("schedules downbeat click on start and fires onBeat callback", () => {
    const mockCtx = createMockAudioContext();
    const onBeat = jest.fn();
    const engine = new MetronomeEngine({
      bpm: 120,
      beats: 4,
      noteValue: 4,
      volume: 0.8,
      onBeat,
      audioContextFactory: () => mockCtx,
    });

    expect(engine.start()).toBe(true);
    expect(mockCtx.resume).toHaveBeenCalledTimes(1);
    expect(mockCtx.oscillators.length).toBeGreaterThanOrEqual(1);
    expect(mockCtx.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
      1500,
      0.03
    );

    jest.advanceTimersByTime(40);
    expect(onBeat).toHaveBeenCalledWith({
      beat: 0,
      type: "downbeat",
    });

    engine.dispose();
  });

  it("skips oscillator creation when muted but still triggers onBeat", () => {
    const mockCtx = createMockAudioContext();
    const onBeat = jest.fn();
    const engine = new MetronomeEngine({
      bpm: 120,
      volume: 0,
      onBeat,
      audioContextFactory: () => mockCtx,
    });

    engine.start();
    expect(mockCtx.createOscillator).not.toHaveBeenCalled();

    jest.advanceTimersByTime(40);
    expect(onBeat).toHaveBeenCalledWith({
      beat: 0,
      type: "downbeat",
    });

    engine.dispose();
  });

  it("applies live BPM and time signature updates and wraps currentBeat", () => {
    const mockCtx = createMockAudioContext();
    const onBeat = jest.fn();
    const engine = new MetronomeEngine({
      bpm: 120,
      beats: 4,
      noteValue: 4,
      onBeat,
      audioContextFactory: () => mockCtx,
    });

    engine.start();
    engine.currentBeat = 3;
    engine.setTimeSignature(3, 4);
    expect(engine.currentBeat).toBe(0);

    engine.setBpm(180);
    expect(engine.bpm).toBe(180);

    engine.dispose();
  });

  it("cancels pending visual timers on stop and closes context on dispose", () => {
    const mockCtx = createMockAudioContext();
    const onBeat = jest.fn();
    const engine = new MetronomeEngine({
      bpm: 120,
      onBeat,
      audioContextFactory: () => mockCtx,
    });

    engine.start();
    engine.stop();
    expect(engine.isPlaying).toBe(false);
    expect(engine.currentBeat).toBe(0);

    jest.advanceTimersByTime(100);
    expect(onBeat).not.toHaveBeenCalled();

    engine.dispose();
    expect(mockCtx.close).toHaveBeenCalledTimes(1);
  });
});
