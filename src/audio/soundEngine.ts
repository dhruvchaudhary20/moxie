import { Platform } from "react-native";
import type { MoodTrack, NoiseId } from "../../shared/music.mjs";

type AudioNodeLike = {
  connect: (dest: AudioNodeLike) => void;
  disconnect: () => void;
};

type WebAudioContext = {
  state: string;
  sampleRate: number;
  currentTime: number;
  destination: AudioNodeLike;
  resume: () => Promise<void>;
  createBuffer: (channels: number, length: number, rate: number) => {
    getChannelData: (ch: number) => Float32Array;
  };
  createBufferSource: () => {
    buffer: unknown;
    loop: boolean;
    connect: (dest: AudioNodeLike) => void;
    disconnect: () => void;
    start: () => void;
    stop: () => void;
  };
  createBiquadFilter: () => {
    type: string;
    frequency: { value: number };
    Q: { value: number };
    connect: (dest: AudioNodeLike) => void;
    disconnect: () => void;
  };
  createGain: () => {
    gain: {
      value: number;
      setTargetAtTime: (value: number, start: number, tc: number) => void;
    };
    connect: (dest: AudioNodeLike) => void;
    disconnect: () => void;
  };
  createOscillator: () => {
    type: string;
    frequency: { value: number };
    connect: (dest: AudioNodeLike) => void;
    disconnect: () => void;
    start: (when?: number) => void;
    stop: (when?: number) => void;
  };
};

export type AudioCommand =
  | { type: "startNoise"; id: NoiseId; volume: number }
  | { type: "setNoiseVolume"; volume: number }
  | { type: "stopNoise" }
  | { type: "startTrack"; track: MoodTrack; volume: number }
  | { type: "setMusicVolume"; volume: number }
  | { type: "stopTrack" };

class SoundEngine {
  private ctx: WebAudioContext | null = null;
  private noiseGain: ReturnType<WebAudioContext["createGain"]> | null = null;
  private noiseSource: ReturnType<WebAudioContext["createBufferSource"]> | null = null;
  private noiseFilter: ReturnType<WebAudioContext["createBiquadFilter"]> | null = null;
  private currentNoise: NoiseId | null = null;

  private musicGain: ReturnType<WebAudioContext["createGain"]> | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private chordStep = 0;

  private volume = 0.45;
  private noiseVolume = 0.35;
  private nativeSend: ((cmd: AudioCommand) => void) | null = null;

  readonly isWeb = Platform.OS === "web" && typeof window !== "undefined";
  readonly supported =
    Platform.OS === "web"
      ? typeof window !== "undefined"
      : Platform.OS === "ios" || Platform.OS === "android";

  attachNativeBridge(send: (cmd: AudioCommand) => void) {
    this.nativeSend = send;
  }

  detachNativeBridge() {
    this.nativeSend = null;
  }

  private ensureContext(): WebAudioContext | null {
    if (!this.isWeb) return null;
    if (!this.ctx) {
      const win = window as unknown as {
        AudioContext?: new () => WebAudioContext;
        webkitAudioContext?: new () => WebAudioContext;
      };
      const Ctor = win.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // ---- Colored Noise Synthesis ----
  startNoise(id: NoiseId, volume = this.noiseVolume): boolean {
    if (!this.isWeb) {
      if (!this.nativeSend) return false;
      this.noiseVolume = volume;
      this.currentNoise = id;
      this.nativeSend({ type: "stopTrack" });
      this.nativeSend({ type: "startNoise", id, volume });
      return true;
    }
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.stopNoise();
    this.noiseVolume = volume;
    this.currentNoise = id;

    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (id === "white") {
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.28;
    } else if (id === "pink") {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.065;
        b6 = w * 0.115926;
      }
    } else if (id === "brown" || id === "black") {
      let lastOut = 0;
      const coeff = id === "black" ? 0.012 : 0.025;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (lastOut + coeff * w) / (1 + coeff);
        lastOut = data[i];
        data[i] *= id === "black" ? 2.4 : 3.2;
      }
    } else if (id === "green") {
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
    } else if (id === "blue") {
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (w - prev) * 0.18;
        prev = w;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === "green") {
      filter.type = "bandpass";
      filter.frequency.value = 500;
      filter.Q.value = 0.7;
    } else if (id === "black") {
      filter.type = "lowpass";
      filter.frequency.value = 110;
      filter.Q.value = 0.6;
    } else if (id === "blue") {
      filter.type = "lowpass";
      filter.frequency.value = 3400;
      filter.Q.value = 0.5;
    } else if (id === "white") {
      filter.type = "lowpass";
      filter.frequency.value = 5200;
      filter.Q.value = 0.4;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = id === "brown" ? 650 : 2800;
      filter.Q.value = 0.5;
    }

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(Math.max(0.01, volume), ctx.currentTime, 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.noiseSource = src;
    this.noiseFilter = filter;
    this.noiseGain = gain;
    return true;
  }

  setNoiseVolume(volume: number) {
    this.noiseVolume = volume;
    if (!this.isWeb) {
      this.nativeSend?.({ type: "setNoiseVolume", volume });
      return;
    }
    if (this.ctx && this.noiseGain) {
      this.noiseGain.gain.setTargetAtTime(
        Math.max(0.0001, volume),
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  stopNoise() {
    this.currentNoise = null;
    if (!this.isWeb) {
      this.nativeSend?.({ type: "stopNoise" });
      return;
    }
    try {
      this.noiseSource?.stop();
    } catch {
      // Ignore already stopped source
    }
    this.noiseSource?.disconnect();
    this.noiseFilter?.disconnect();
    this.noiseGain?.disconnect();
    this.noiseSource = null;
    this.noiseFilter = null;
    this.noiseGain = null;
  }

  activeNoise(): NoiseId | null {
    return this.currentNoise;
  }

  // ---- Mood Instrumental Track Synthesis ----
  startTrack(track: MoodTrack, volume = this.volume): boolean {
    if (!this.isWeb) {
      if (!this.nativeSend) return false;
      this.volume = volume;
      this.currentNoise = null;
      this.nativeSend({ type: "stopNoise" });
      this.nativeSend({ type: "startTrack", track, volume });
      return true;
    }
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.stopTrack();
    this.volume = volume;
    this.chordStep = 0;

    const master = ctx.createGain();
    master.gain.value = Math.max(0.0001, volume * 0.34);
    master.connect(ctx.destination);
    this.musicGain = master;

    const progressions = [
      [1, 1.25, 1.5], // Major triad
      [0.89, 1.12, 1.33], // Warm vi/IV feel
      [0.75, 0.94, 1.12], // IV add feel
      [0.89, 1.19, 1.49], // Resolved gentle lift
    ];

    const playChord = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const chord = progressions[this.chordStep % progressions.length];
      this.chordStep++;
      const dur =
        track.style === "ambient"
          ? 3.8
          : track.style === "soft"
            ? 2.8
            : track.style === "warm"
              ? 2.0
              : 1.4;

      chord.forEach((ratio, idx) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type =
          track.style === "bright" && idx === 2
            ? "triangle"
            : track.style === "warm"
              ? "triangle"
              : "sine";
        osc.frequency.value = track.rootHz * ratio;

        const peak = idx === 0 ? 0.28 : 0.16;
        env.gain.value = 0.0001;
        env.gain.setTargetAtTime(peak, now, track.style === "ambient" ? 0.45 : 0.09);
        env.gain.setTargetAtTime(0.0001, now + dur * 0.48, dur * 0.3);

        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + dur + 0.6);
      });
    };

    const beatMs = Math.max(
      1400,
      Math.min(
        4000,
        Math.round(
          (60000 / Math.max(46, track.bpm)) *
            (track.style === "ambient" ? 3 : track.style === "soft" ? 2.5 : 2),
        ),
      ),
    );
    playChord();
    this.musicTimer = setInterval(playChord, beatMs);
    return true;
  }

  setMusicVolume(volume: number) {
    this.volume = volume;
    if (!this.isWeb) {
      this.nativeSend?.({ type: "setMusicVolume", volume });
      return;
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        Math.max(0.0001, volume * 0.34),
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  stopTrack() {
    if (!this.isWeb) {
      this.nativeSend?.({ type: "stopTrack" });
      return;
    }
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicGain?.disconnect();
    this.musicGain = null;
  }
}

export const soundEngine = new SoundEngine();
