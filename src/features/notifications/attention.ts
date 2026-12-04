import { useEffect } from "react";

/**
 * Getting the user's attention when an alert arrives: a short sound (stronger when a position needs action now) and,
 * while the tab is in the background, a flashing tab title. Both stay inside the browser. Sound can be switched off
 * per device.
 */

const SOUND_KEY = "tradebuddy.actionSound";

export function actionSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setActionSound(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Storage blocked - the default (on) applies.
  }
}

export type AlertSoundKind = "urgent" | "notice";

let audio: AudioContext | null = null;
let lastPlayed = 0;
/** A burst of alerts (one scan raising several) plays one sound, not a pile-up. */
const MIN_GAP_MS = 2_500;

function context(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  audio ??= new Ctx();
  if (audio.state === "suspended") void audio.resume?.().catch(() => undefined);
  return audio;
}

/**
 * Browsers keep audio muted until the person interacts with the page. The first click or key press unlocks it, so a
 * later alert - even one arriving while the tab is in the background - can be heard. Returns the cleanup.
 */
export function unlockAlertSoundOnInteraction(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const unlock = () => {
    try {
      context();
    } catch {
      // No audio available.
    }
    remove();
  };
  const remove = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  return remove;
}

export type AlertVolume = "normal" | "loud" | "max";
const VOLUME_KEY = "tradebuddy.alertVolume";
/** Output level per setting, after the limiter - "loud" (the default) is clearly heard over music or a call. */
export const VOLUME_GAIN: Record<AlertVolume, number> = { normal: 0.3, loud: 0.6, max: 0.95 };

export function alertVolume(): AlertVolume {
  try {
    const saved = localStorage.getItem(VOLUME_KEY);
    return saved === "normal" || saved === "max" ? saved : "loud";
  } catch {
    return "loud";
  }
}

export function setAlertVolume(volume: AlertVolume): void {
  try {
    localStorage.setItem(VOLUME_KEY, volume);
  } catch {
    // Storage blocked - the default (loud) applies.
  }
}

/** One note: pitch, start offset and length (seconds); `to` glides the pitch there (a siren). */
interface Note { f: number; at: number; len: number; to?: number }

interface Tune {
  label: string;
  wave: OscillatorType;
  notes: Note[];
  /** "beep": held then cut; "bell": struck, then rings away. */
  shape: "beep" | "bell";
  /** A bell's inharmonic overtone (ratio to the note) - what makes it ring rather than beep. */
  overtone?: number;
}

/** A recorded sound shipped with the app (public/sounds), played at the same volume through the same limiter. */
interface FileTune {
  label: string;
  file: string;
}

const rounds = (times: number, every: number, notes: Note[]) => Array.from({ length: times }, (_, i) => notes.map((note) => ({ ...note, at: note.at + i * every }))).flat();

/** The tunes to choose from - any can be used for either kind of alert. */
export const ALERT_TUNES = {
  tithuh: { label: "Tithuh warning", file: "/sounds/tithuh-warning.mp3" },
  alarm: { label: "Alarm", wave: "square", shape: "beep", notes: rounds(3, 0.44, [{ f: 1046.5, at: 0, len: 0.16 }, { f: 784, at: 0.2, len: 0.16 }]) },
  siren: { label: "Siren", wave: "sawtooth", shape: "beep", notes: rounds(2, 0.7, [{ f: 650, to: 1300, at: 0, len: 0.34 }, { f: 1300, to: 650, at: 0.34, len: 0.34 }]) },
  digital: { label: "Digital", wave: "square", shape: "beep", notes: rounds(2, 0.62, rounds(4, 0.1, [{ f: 2093, at: 0, len: 0.06 }])) },
  bell: { label: "Bell", wave: "sine", shape: "bell", overtone: 2.76, notes: rounds(3, 0.5, [{ f: 1318.5, at: 0, len: 1.1 }]) },
  chime: { label: "Chime", wave: "triangle", shape: "beep", notes: [{ f: 784, at: 0, len: 0.22 }, { f: 1174.7, at: 0.24, len: 0.34 }] },
  dingDong: { label: "Ding-dong", wave: "sine", shape: "bell", overtone: 2, notes: [{ f: 987.8, at: 0, len: 0.9 }, { f: 784, at: 0.45, len: 1.2 }] },
  marimba: { label: "Marimba", wave: "triangle", shape: "bell", notes: [{ f: 523.3, at: 0, len: 0.3 }, { f: 659.3, at: 0.12, len: 0.3 }, { f: 784, at: 0.24, len: 0.45 }] },
} satisfies Record<string, Tune | FileTune>;
export type AlertTune = keyof typeof ALERT_TUNES;

/** What plays out of the box: the recorded warning for what needs action now, digital beeps for the rest. */
export const DEFAULT_TUNE: Record<AlertSoundKind, AlertTune> = { urgent: "tithuh", notice: "digital" };

/** Recorded sounds, fetched and decoded once per page. */
const decoded = new Map<string, Promise<AudioBuffer>>();
function loadSound(ctx: AudioContext, file: string): Promise<AudioBuffer> {
  let pending = decoded.get(file);
  if (!pending) {
    pending = fetch(file)
      .then((response) => {
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data));
    // A failed load is retried next time rather than remembered.
    pending.catch(() => decoded.delete(file));
    decoded.set(file, pending);
  }
  return pending;
}
const TUNE_KEY: Record<AlertSoundKind, string> = { urgent: "tradebuddy.alertTune.urgent", notice: "tradebuddy.alertTune.notice" };

export function alertTune(kind: AlertSoundKind): AlertTune {
  try {
    const saved = localStorage.getItem(TUNE_KEY[kind]);
    return saved && saved in ALERT_TUNES ? (saved as AlertTune) : DEFAULT_TUNE[kind];
  } catch {
    return DEFAULT_TUNE[kind];
  }
}

export function setAlertTune(kind: AlertSoundKind, tune: AlertTune): void {
  try {
    localStorage.setItem(TUNE_KEY[kind], tune);
  } catch {
    // Storage blocked - the default tune plays.
  }
}

/**
 * Plays the tune chosen for this kind of alert (or `tune`, for a preview) at the chosen volume. Silent when switched
 * off on this device, or while the browser still blocks audio (until the first click). A limiter keeps "max" loud
 * without distorting.
 */
export function playAlertSound(kind: AlertSoundKind, { force = false, volume, tune }: { force?: boolean; volume?: AlertVolume; tune?: AlertTune } = {}): void {
  if (!force && !actionSoundOn()) return;
  const now = Date.now();
  if (!force && now - lastPlayed < MIN_GAP_MS) return;
  try {
    const ctx = context();
    if (!ctx) return;
    lastPlayed = now;
    const picked: Tune | FileTune = ALERT_TUNES[tune ?? alertTune(kind)];
    const start = ctx.currentTime + 0.02;
    // Tone filter -> volume -> limiter -> speakers; the low-pass takes the harsh edge off square and saw waves.
    const master = ctx.createGain();
    master.gain.value = VOLUME_GAIN[volume ?? alertVolume()];
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 4200;
    master.connect(limiter).connect(ctx.destination);
    if ("file" in picked) {
      // A recording plays as recorded (no tone filter); if it can't load, the alarm plays instead.
      loadSound(ctx, picked.file)
        .then((buffer) => {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(master);
          source.start();
        })
        .catch(() => playSynth(ctx, ALERT_TUNES.alarm, filter, master, ctx.currentTime + 0.02));
      return;
    }
    playSynth(ctx, picked, filter, master, start);
  } catch {
    // No audio available - the popup, badge and title still show.
  }
}

/** A generated tune's notes, through the tone filter into the volume stage. */
function playSynth(ctx: AudioContext, chosen: Tune, filter: BiquadFilterNode, master: GainNode, start: number): void {
  try {
    filter.connect(master);
    for (const note of chosen.notes) {
      const at = start + note.at;
      const partials = chosen.overtone ? [{ ratio: 1, level: 1 }, { ratio: chosen.overtone, level: 0.35 }] : [{ ratio: 1, level: 1 }];
      for (const { ratio, level } of partials) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = chosen.wave;
        osc.frequency.setValueAtTime(note.f * ratio, at);
        if (note.to) osc.frequency.linearRampToValueAtTime(note.to * ratio, at + note.len);
        env.gain.setValueAtTime(0.0001, at);
        env.gain.exponentialRampToValueAtTime(level, at + (chosen.shape === "bell" ? 0.005 : 0.012));
        if (chosen.shape === "beep") env.gain.setValueAtTime(level, at + note.len * 0.6);
        env.gain.exponentialRampToValueAtTime(0.0001, at + note.len);
        osc.connect(env).connect(filter);
        osc.start(at);
        osc.stop(at + note.len + 0.02);
      }
    }
  } catch {
    // No audio available - the popup, badge and title still show.
  }
}

/** Kept for older callers: the urgent sound. */
export const playActionChime = () => playAlertSound("urgent");

/** While `message` is set and the tab is hidden, the tab title alternates with it; restored when seen or cleared. */
export function useTitleFlash(message: string | null): void {
  useEffect(() => {
    if (!message || typeof document === "undefined") return;
    const original = document.title;
    let on = false;
    const tick = () => {
      if (!document.hidden) {
        document.title = original;
        return;
      }
      on = !on;
      document.title = on ? `⚠ ${message}` : original;
    };
    const timer = setInterval(tick, 1_000);
    const onVisible = () => {
      if (!document.hidden) document.title = original;
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      document.title = original;
    };
  }, [message]);
}
