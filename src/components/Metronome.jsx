import React, { useEffect, useRef, useState } from "react";
import styled, { css } from "styled-components";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlay,
  faStop,
  faPlus,
  faMinus,
  faVolumeUp,
  faVolumeMute,
} from "@fortawesome/free-solid-svg-icons";
import {
  DEFAULT_BPM,
  DEFAULT_TIME_SIGNATURE,
  MIN_BPM,
  MAX_BPM,
  TIME_SIGNATURE_PRESETS,
  clampBpm,
  parseTempo,
  parseTimeSignature,
  isCompoundMeter,
  computeTapTempo,
  MetronomeEngine,
} from "../libs/metronome";

const VOLUME_STORAGE_KEY = "metronomeVolume";
const DEFAULT_VOLUME = 0.75;
const DEFAULT_SIG = parseTimeSignature(DEFAULT_TIME_SIGNATURE);

function readStoredVolume() {
  try {
    if (typeof localStorage === "undefined") {
      return DEFAULT_VOLUME;
    }
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_VOLUME;
    }
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed)) {
      return DEFAULT_VOLUME;
    }
    return Math.min(1, Math.max(0, parsed));
  } catch (e) {
    return DEFAULT_VOLUME;
  }
}

function storeVolume(value) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(value));
    }
  } catch (e) {}
}

const rangeThumbStyles = css`
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: ${({ theme }) => theme.secondaryText};
  border: none;
  cursor: pointer;
  transition: background-color 0.12s ease;
`;

const Container = styled.div`
  border-top: 1px solid ${({ theme }) => theme.border};
  padding-top: 12px;
  margin-top: 4px;
  font-family: "Poppins", "Helvetica Neue", sans-serif;
  font-size: 14px;

  button {
    margin-top: 0;
    min-height: 0;
    font-family: inherit;
  }

  .metro-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .metro-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid ${({ theme }) => theme.border};
    background: ${({ theme }) => theme.body};
    color: ${({ theme }) => theme.text};
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    line-height: 1;
    transition: background-color 0.12s ease, border-color 0.12s ease,
      color 0.12s ease;

    &:hover:not(:disabled) {
      background: ${({ theme }) => theme.backgroundLight};
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }

  .metro-play-btn {
    padding: 0 13px;
    background: ${({ theme }) => theme.backgroundLight};

    .metro-play-icon {
      font-size: 12px;
      color: ${({ theme }) => theme.linkPrimary};
    }

    &:hover:not(:disabled) {
      background: ${({ theme }) => theme.backgroundHighlight};
    }

    &.playing {
      background: rgba(255, 151, 0, 0.12);
      border-color: #ff9700;
      color: ${({ theme }) => theme.text};

      .metro-play-icon {
        color: #ff9700;
      }

      &:hover:not(:disabled) {
        background: rgba(255, 151, 0, 0.18);
      }
    }
  }

  .metro-tap-btn {
    padding: 0 12px;

    &.tapping {
      border-color: #ff9700;
    }
  }

  .metro-group {
    display: inline-flex;
    align-items: stretch;
    height: 36px;
    border: 1px solid ${({ theme }) => theme.border};
    border-radius: 8px;
    overflow: hidden;
    background: ${({ theme }) => theme.body};
  }

  .metro-group-btn {
    border: none;
    background: transparent;
    color: ${({ theme }) => theme.text};
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    transition: background-color 0.12s ease;

    &:not(:first-child) {
      border-left: 1px solid ${({ theme }) => theme.border};
    }

    &:hover:not(:disabled) {
      background: ${({ theme }) => theme.backgroundLight};
    }

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
  }

  .metro-step-btn {
    width: 34px;
    font-size: 11px;
  }

  .metro-scale-btn {
    padding: 0 9px;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .metro-right {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .metro-bpm-hint {
    border: none;
    background: transparent;
    padding: 2px 4px;
    font-size: 13px;
    color: ${({ theme }) => theme.textMuted};
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: color 0.12s ease;

    &:hover {
      color: ${({ theme }) => theme.linkPrimary};
    }
  }

  .metro-beats {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .metro-beat {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ theme }) => theme.border};
    transition: transform 0.06s ease-out, background-color 0.06s ease-out,
      border-color 0.06s ease-out;
  }

  .metro-beat.downbeat {
    width: 9px;
    height: 9px;
    background: transparent;
    border: 1.5px solid #ff9700;
  }

  .metro-beat.active {
    transform: scale(1.15);
    background: ${({ theme }) => theme.linkPrimary};
  }

  .metro-beat.active.group {
    background: rgba(255, 151, 0, 0.65);
  }

  .metro-beat.active.downbeat {
    transform: scale(1.2);
    background: #ff9700;
    border-color: #ff9700;
  }

  .metro-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 10px;
  }

  .metro-sigs {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }

  .metro-sig-btn {
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: transparent;
    color: ${({ theme }) => theme.secondaryText};
    padding: 3px 5px;
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    line-height: 1.3;
    transition: color 0.12s ease, border-color 0.12s ease;

    &:hover {
      color: ${({ theme }) => theme.text};
    }

    &.active {
      color: ${({ theme }) => theme.text};
      font-weight: 700;
      border-bottom-color: #ff9700;
    }
  }

  .metro-volume {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .metro-mute-btn {
    border: none;
    background: transparent;
    color: ${({ theme }) => theme.secondaryText};
    padding: 2px 4px;
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
    transition: color 0.12s ease;

    &:hover {
      color: ${({ theme }) => theme.text};
    }
  }

  .metro-volume-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 60px;
    height: 3px;
    border-radius: 2px;
    background: ${({ theme }) => theme.border};
    cursor: pointer;
    padding: 0;

    &::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      ${rangeThumbStyles}
    }

    &::-moz-range-thumb {
      ${rangeThumbStyles}
    }

    &:hover::-webkit-slider-thumb,
    &:focus::-webkit-slider-thumb {
      background: ${({ theme }) => theme.linkPrimary};
    }

    &:hover::-moz-range-thumb,
    &:focus::-moz-range-thumb {
      background: ${({ theme }) => theme.linkPrimary};
    }
  }

  .metro-error {
    margin-top: 8px;
    font-size: 12px;
    color: #dc3545;
  }
`;

export default function Metronome({
  tempo,
  timeSignature,
  readOnly = false,
  onTempoChange,
  onTimeSignatureChange,
  onPlayingChange,
  stopSignal = 0,
}) {
  const initialTempo = parseTempo(tempo);
  const initialSig = parseTimeSignature(timeSignature) || DEFAULT_SIG;

  const [bpm, setBpm] = useState(
    initialTempo !== null ? initialTempo : DEFAULT_BPM
  );
  const [sigLabel, setSigLabel] = useState(initialSig.label);
  const [volume, setVolume] = useState(readStoredVolume);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [tapCount, setTapCount] = useState(0);
  const [audioUnavailable, setAudioUnavailable] = useState(false);

  const engineRef = useRef(null);
  const tapsRef = useRef([]);
  const tapResetTimerRef = useRef(null);
  const lastNonZeroVolumeRef = useRef(volume > 0 ? volume : DEFAULT_VOLUME);
  const prevStopSignalRef = useRef(stopSignal);
  const wasPlayingRef = useRef(false);
  const onPlayingChangeRef = useRef(onPlayingChange);
  onPlayingChangeRef.current = onPlayingChange;

  const parsedSig = parseTimeSignature(sigLabel) || DEFAULT_SIG;

  useEffect(() => {
    const engine = new MetronomeEngine({
      bpm,
      beats: parsedSig.beats,
      noteValue: parsedSig.noteValue,
      volume,
      onBeat: ({ beat }) => setActiveBeat(beat),
    });
    engineRef.current = engine;

    return () => {
      if (tapResetTimerRef.current) {
        clearTimeout(tapResetTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const parsed = parseTempo(tempo);
    if (parsed !== null) {
      setBpm((prev) => (prev === parsed ? prev : parsed));
    }
  }, [tempo]);

  useEffect(() => {
    const parsed = parseTimeSignature(timeSignature);
    if (parsed !== null) {
      setSigLabel((prev) => (prev === parsed.label ? prev : parsed.label));
    }
  }, [timeSignature]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setBpm(bpm);
    }
  }, [bpm]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setTimeSignature(parsedSig.beats, parsedSig.noteValue);
    }
  }, [parsedSig.beats, parsedSig.noteValue]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setVolume(volume);
    }
    storeVolume(volume);
    if (volume > 0) {
      lastNonZeroVolumeRef.current = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (typeof onPlayingChangeRef.current !== "function") {
      return;
    }
    if (isPlaying) {
      wasPlayingRef.current = true;
      onPlayingChangeRef.current({ bpm, timeSignature: parsedSig.label });
    } else if (wasPlayingRef.current) {
      wasPlayingRef.current = false;
      onPlayingChangeRef.current(null);
    }
  }, [isPlaying, bpm, parsedSig.label]);

  useEffect(() => {
    if (stopSignal > 0 && stopSignal !== prevStopSignalRef.current) {
      prevStopSignalRef.current = stopSignal;
      if (engineRef.current) {
        engineRef.current.stop();
      }
      setIsPlaying(false);
      setActiveBeat(-1);
    }
  }, [stopSignal]);

  const applyBpm = (nextValue) => {
    const clamped = clampBpm(nextValue);
    setBpm(clamped);
    if (!readOnly && typeof onTempoChange === "function") {
      onTempoChange(String(clamped));
    }
  };

  const applyTimeSignature = (nextLabel) => {
    const parsed = parseTimeSignature(nextLabel);
    if (!parsed) {
      return;
    }
    setSigLabel(parsed.label);
    if (!readOnly && typeof onTimeSignatureChange === "function") {
      onTimeSignatureChange(parsed.label);
    }
  };

  const handleTogglePlay = () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
      setActiveBeat(-1);
    } else {
      const started = engine.start();
      if (!started) {
        setAudioUnavailable(true);
        return;
      }
      setAudioUnavailable(false);
      setIsPlaying(true);
    }
  };

  const handleTap = () => {
    const now =
      typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
    const { taps, bpm: tappedBpm } = computeTapTempo(tapsRef.current, now);
    tapsRef.current = taps;
    setTapCount(taps.length);

    if (tapResetTimerRef.current) {
      clearTimeout(tapResetTimerRef.current);
    }
    tapResetTimerRef.current = setTimeout(() => {
      tapsRef.current = [];
      setTapCount(0);
    }, 2000);

    if (tappedBpm !== null) {
      applyBpm(tappedBpm);
    }
  };

  const handleStepBpm = (delta, event) => {
    const step = event && event.shiftKey ? delta * 5 : delta;
    applyBpm(bpm + step);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      setVolume(0);
    } else {
      setVolume(lastNonZeroVolumeRef.current || DEFAULT_VOLUME);
    }
  };

  const showBpmHint = !readOnly && parseTempo(tempo) === null;
  const isCompound = isCompoundMeter(parsedSig.beats, parsedSig.noteValue);
  const sigOptions = TIME_SIGNATURE_PRESETS.includes(parsedSig.label)
    ? TIME_SIGNATURE_PRESETS
    : [...TIME_SIGNATURE_PRESETS, parsedSig.label];

  const halfDisabled = bpm / 2 < MIN_BPM;
  const doubleDisabled = bpm * 2 > MAX_BPM;

  return (
    <Container className="Metronome" role="group" aria-label="Metronome">
      <div className="metro-row">
        <button
          type="button"
          className={`metro-btn metro-play-btn ${isPlaying ? "playing" : ""}`}
          onClick={handleTogglePlay}
          aria-pressed={isPlaying}
          aria-label={isPlaying ? "Stop metronome" : "Start metronome"}
        >
          <FontAwesomeIcon
            className="metro-play-icon"
            icon={isPlaying ? faStop : faPlay}
          />
          <span>{isPlaying ? "Stop" : "Metronome"}</span>
        </button>

        <button
          type="button"
          className={`metro-btn metro-tap-btn ${tapCount === 1 ? "tapping" : ""}`}
          onClick={handleTap}
          aria-label="Tap tempo"
          title="Tap repeatedly to detect tempo"
        >
          {tapCount === 1 ? "Tap…" : "Tap"}
        </button>

        <div className="metro-group" role="group" aria-label="Adjust tempo">
          <button
            type="button"
            className="metro-group-btn metro-step-btn"
            onClick={(e) => handleStepBpm(-1, e)}
            disabled={bpm <= MIN_BPM}
            aria-label="Decrease tempo"
            title="Decrease BPM (Shift+click for -5)"
          >
            <FontAwesomeIcon icon={faMinus} />
          </button>
          <button
            type="button"
            className="metro-group-btn metro-step-btn"
            onClick={(e) => handleStepBpm(1, e)}
            disabled={bpm >= MAX_BPM}
            aria-label="Increase tempo"
            title="Increase BPM (Shift+click for +5)"
          >
            <FontAwesomeIcon icon={faPlus} />
          </button>
        </div>

        <div
          className="metro-group"
          role="group"
          aria-label="Half or double tempo"
        >
          <button
            type="button"
            className="metro-group-btn metro-scale-btn"
            onClick={() => applyBpm(bpm / 2)}
            disabled={halfDisabled}
            aria-label="Half tempo"
            title="Half tempo"
          >
            ÷2
          </button>
          <button
            type="button"
            className="metro-group-btn metro-scale-btn"
            onClick={() => applyBpm(bpm * 2)}
            disabled={doubleDisabled}
            aria-label="Double tempo"
            title="Double tempo"
          >
            ×2
          </button>
        </div>

        <div className="metro-right">
          {showBpmHint && (
            <button
              type="button"
              className="metro-bpm-hint"
              onClick={() => applyBpm(bpm)}
              title="Fill Tempo field"
            >
              {bpm} bpm
            </button>
          )}
          <div className="metro-beats" aria-hidden="true">
            {Array.from({ length: parsedSig.beats }, (_, index) => {
              const isDownbeat = index === 0;
              const isGroup = isCompound && index > 0 && index % 3 === 0;
              const isActive = isPlaying && activeBeat === index;
              const classes = [
                "metro-beat",
                isDownbeat ? "downbeat" : "",
                isGroup ? "group" : "",
                isActive ? "active" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return <span key={index} className={classes} />;
            })}
          </div>
        </div>
      </div>

      <div className="metro-footer">
        <div
          className="metro-sigs"
          role="group"
          aria-label="Time signature presets"
        >
          {sigOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={`metro-sig-btn ${
                parsedSig.label === option ? "active" : ""
              }`}
              onClick={() => applyTimeSignature(option)}
              aria-pressed={parsedSig.label === option}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="metro-volume">
          <button
            type="button"
            className="metro-mute-btn"
            onClick={handleToggleMute}
            aria-label={volume > 0 ? "Mute metronome" : "Unmute metronome"}
            title={volume > 0 ? "Mute" : "Unmute"}
          >
            <FontAwesomeIcon icon={volume > 0 ? faVolumeUp : faVolumeMute} />
          </button>
          <input
            type="range"
            className="metro-volume-slider"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Metronome volume"
          />
        </div>
      </div>

      {audioUnavailable && (
        <div className="metro-error" role="alert">
          Web Audio is not supported in this browser.
        </div>
      )}
    </Container>
  );
}
