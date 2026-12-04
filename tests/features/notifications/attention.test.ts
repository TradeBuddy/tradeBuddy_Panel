import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A recording Web Audio stand-in: which notes play, how loud, through what. */
class FakeParam {
  value = 0;
  ramps: number[] = [];
  setValueAtTime = vi.fn((value: number) => {
    if (this.value === 0) this.value = value;
  });
  exponentialRampToValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn((value: number) => this.ramps.push(value));
}
const created = { oscillators: [] as Array<{ type: string; frequency: FakeParam }>, gains: [] as FakeParam[], compressors: 0, sources: [] as Array<{ buffer: unknown; start: ReturnType<typeof vi.fn> }> };
class FakeNode {
  connect(next: unknown) {
    return next;
  }
}
class FakeContext {
  state = "running";
  currentTime = 0;
  destination = new FakeNode();
  resume = vi.fn(async () => undefined);
  createOscillator() {
    const osc = Object.assign(new FakeNode(), { type: "sine", frequency: new FakeParam(), start: vi.fn(), stop: vi.fn() });
    created.oscillators.push(osc);
    return osc;
  }
  createGain() {
    const gain = Object.assign(new FakeNode(), { gain: new FakeParam() });
    created.gains.push(gain.gain);
    return gain;
  }
  createDynamicsCompressor() {
    created.compressors++;
    return Object.assign(new FakeNode(), { threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam() });
  }
  decodeAudioData = vi.fn(async () => ({ duration: 5.4 }));
  createBufferSource() {
    const source = Object.assign(new FakeNode(), { buffer: null as unknown, start: vi.fn() });
    created.sources.push(source);
    return source;
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: "", frequency: new FakeParam() });
  }
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", FakeContext);
  localStorage.clear();
  created.oscillators.length = 0;
  created.gains.length = 0;
  created.compressors = 0;
  created.sources.length = 0;
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

describe("alert tunes", () => {
  it("urgent is an alarm: three rounds of a high-low beep, played loud through a limiter", async () => {
    const { playAlertSound, VOLUME_GAIN } = await import("../../../src/features/notifications/attention");
    playAlertSound("urgent", { force: true, tune: "alarm" });
    expect(created.oscillators.map((osc) => osc.frequency.value)).toEqual([1046.5, 784, 1046.5, 784, 1046.5, 784]);
    expect(created.oscillators.every((osc) => osc.type === "square")).toBe(true);
    // The first gain created is the master volume: "loud" by default - several times the old 0.12 peak.
    expect(created.gains[0].value).toBe(VOLUME_GAIN.loud);
    expect(VOLUME_GAIN.loud).toBeGreaterThanOrEqual(0.5);
    expect(created.compressors).toBe(1);
  });

  it("notice is a two-note rising chime; the volume setting applies", async () => {
    const { playAlertSound, setAlertVolume, VOLUME_GAIN } = await import("../../../src/features/notifications/attention");
    setAlertVolume("max");
    playAlertSound("notice", { force: true, tune: "chime" });
    expect(created.oscillators.map((osc) => osc.frequency.value)).toEqual([784, 1174.7]);
    expect(created.gains[0].value).toBe(VOLUME_GAIN.max);
  });

  it("other tunes: a siren glides its pitch; a bell rings with an overtone; the chosen tune is remembered per kind", async () => {
    const { playAlertSound, setAlertTune, alertTune } = await import("../../../src/features/notifications/attention");
    playAlertSound("urgent", { force: true, tune: "siren" });
    expect(created.oscillators.map((osc) => osc.frequency.ramps[0])).toEqual([1300, 650, 1300, 650]);
    created.oscillators.length = 0;
    setAlertTune("notice", "bell");
    expect(alertTune("notice")).toBe("bell");
    expect(alertTune("urgent")).toBe("tithuh");
    playAlertSound("notice", { force: true });
    // Three strikes, each a note plus its 2.76x overtone.
    expect(created.oscillators.map((osc) => Math.round(osc.frequency.value))).toEqual([1319, 3639, 1319, 3639, 1319, 3639]);
  });

  it("out of the box: urgent plays the recorded warning (MP3), regular alerts the digital beeps", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    vi.stubGlobal("fetch", fetchMock);
    const { playAlertSound, VOLUME_GAIN } = await import("../../../src/features/notifications/attention");
    playAlertSound("urgent", { force: true });
    await vi.waitFor(() => expect(created.sources).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledWith("/sounds/tithuh-warning.mp3");
    expect(created.sources[0].start).toHaveBeenCalled();
    expect(created.gains[0].value).toBe(VOLUME_GAIN.loud);
    // Decoded once - the next alert plays at once.
    playAlertSound("urgent", { force: true });
    await vi.waitFor(() => expect(created.sources).toHaveLength(2));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    playAlertSound("notice", { force: true });
    expect(created.oscillators.map((osc) => osc.frequency.value)).toEqual(Array(8).fill(2093));
  });

  it("if the recording can't load, the alarm plays instead - an urgent alert is never silent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 })));
    const { playAlertSound } = await import("../../../src/features/notifications/attention");
    playAlertSound("urgent", { force: true });
    await vi.waitFor(() => expect(created.oscillators.length).toBeGreaterThan(0));
    expect(created.oscillators.map((osc) => osc.frequency.value)).toEqual([1046.5, 784, 1046.5, 784, 1046.5, 784]);
    expect(created.sources).toHaveLength(0);
  });

  it("stays silent when switched off on this device", async () => {
    const { playAlertSound, setActionSound } = await import("../../../src/features/notifications/attention");
    setActionSound(false);
    playAlertSound("urgent");
    expect(created.oscillators).toHaveLength(0);
  });
});
