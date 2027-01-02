export type SoundPackId = 'tetrio' | 'yotipo' | 'prism' | 'marimba' | 'techmino';

export type TetrisSfxKind =
  | 'move'
  | 'rotate'
  | 'rotateKick'
  | 'spin'
  | 'hold'
  | 'hardDrop'
  | 'lock'
  | 'clear'
  | 'specialClear'
  | 'allClear'
  | 'b2bBreak'
  | 'tierUp'
  | 'gameover';

export interface SoundPackDefinition {
  id: SoundPackId;
  name: string;
  sourceLabel: string;
  tagline: string;
}

export const SOUND_PACKS: readonly SoundPackDefinition[] = [
  {
    id: 'tetrio',
    name: '竞技脉冲 · Pulse',
    sourceLabel: '现代电竞合成 · 0ms',
    tagline: '干净低频冲击、玻璃钟音与五声音阶连击阶梯，默认旗舰',
  },
  {
    id: 'yotipo',
    name: '极干机械 · Ice',
    sourceLabel: '速刷清脆风 · 0ms',
    tagline: '6ms 级超短机械触发音，零混响拖尾，高速堆叠不糊',
  },
  {
    id: 'prism',
    name: '玻璃水晶 · Glass',
    sourceLabel: '晶振玻璃合成 · 0ms',
    tagline: '非谐波玻璃泛音与宽立体声混响，消行如风铃扫过',
  },
  {
    id: 'marimba',
    name: '暖调方波 · Chip',
    sourceLabel: '8-bit 芯片合成 · 0ms',
    tagline: '方波与三角波复古街机音色，厚实、怀旧、手感偏软',
  },
  {
    id: 'techmino',
    name: 'Techmino 原声',
    sourceLabel: '26F-Studio · LGPL-3.0',
    tagline: '经典竞技方块 29 条原声母带（含 12 档 REN 与踢墙音）',
  },
];

const TECHMINO_CLIPS: readonly string[] = [
  'move',
  'rotate',
  'rotatekick',
  'hold',
  'harddrop',
  'lock',
  'clear_1',
  'clear_2',
  'clear_3',
  'clear_4',
  'spin_0',
  'spin_1',
  'spin_2',
  'spin_3',
  'ren_1',
  'ren_2',
  'ren_3',
  'ren_4',
  'ren_5',
  'ren_6',
  'ren_7',
  'ren_8',
  'ren_9',
  'ren_10',
  'ren_11',
  'ren_mega',
  'b2b',
  'pc',
  'gameover',
];

interface AudioBus {
  ctx: AudioContext;
  dryBus: GainNode;
  reverbInput: GainNode;
  compressor: DynamicsCompressorNode;
  noiseBuffer: AudioBuffer;
  softClipCurve: Float32Array<ArrayBuffer>;
  heavyClipCurve: Float32Array<ArrayBuffer>;
}

let sharedBus: AudioBus | null = null;
const decodedCache = new Map<string, AudioBuffer>();
const inflightLoads = new Map<string, Promise<AudioBuffer | null>>();
const lastFireAt = new Map<string, number>();

/** Velvet stereo plate reverb IR (~0.46s, crisp diffusion + airy tail). */
function createPlateIR(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.46);
  const ir = ctx.createBuffer(2, len, sr);

  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    let seed = ch === 0 ? 1337 : 7919;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };
    const preDelay = Math.floor(sr * 0.008);
    for (let i = preDelay; i < len; i++) {
      const t = (i - preDelay) / (len - preDelay);
      const env = Math.pow(1 - t, 3.0) * (1 - Math.exp(-t * 46));
      const white = nextRand();
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env * 0.58;
    }
  }
  return ir;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 48271;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return buf;
}

function createSoftClipCurve(drive = 1.9): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

function getBus(): AudioBus | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!sharedBus) {
    try {
      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -11;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.1;
      compressor.connect(ctx.destination);

      const dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;
      dryBus.connect(compressor);

      const reverbInput = ctx.createGain();
      reverbInput.gain.value = 1.0;
      const convolver = ctx.createConvolver();
      convolver.buffer = createPlateIR(ctx);
      const reverbWet = ctx.createGain();
      reverbWet.gain.value = 0.6;
      reverbInput.connect(convolver);
      convolver.connect(reverbWet);
      reverbWet.connect(compressor);

      sharedBus = {
        ctx,
        dryBus,
        reverbInput,
        compressor,
        noiseBuffer: createNoiseBuffer(ctx),
        softClipCurve: createSoftClipCurve(1.9),
        heavyClipCurve: createSoftClipCurve(5.8),
      };
    } catch {
      return null;
    }
  }

  if (sharedBus.ctx.state === 'suspended') {
    void sharedBus.ctx.resume().catch(() => {});
  }
  return sharedBus;
}

function getClipUrl(folder: 'techmino', clip: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}sfx/${folder}/${clip}.mp3`;
}

async function loadClip(ctx: AudioContext, clip: string): Promise<AudioBuffer | null> {
  const key = `techmino/${clip}`;
  const cached = decodedCache.get(key);
  if (cached) return cached;

  const existing = inflightLoads.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const resp = await fetch(getClipUrl('techmino', clip));
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      const buffer = await ctx.decodeAudioData(arr);
      decodedCache.set(key, buffer);
      return buffer;
    } catch {
      return null;
    } finally {
      inflightLoads.delete(key);
    }
  })();

  inflightLoads.set(key, promise);
  return promise;
}

export function preloadSoundPack(pack: SoundPackId): void {
  if (pack !== 'techmino') return;
  const bus = getBus();
  if (!bus) return;
  for (const clip of TECHMINO_CLIPS) {
    void loadClip(bus.ctx, clip);
  }
}

function computePan(pieceX?: number): number {
  if (typeof pieceX !== 'number' || !Number.isFinite(pieceX)) return 0;
  return Math.max(-0.32, Math.min(0.32, ((pieceX - 4.5) / 5) * 0.28));
}

function jitter(base: number, pct = 0.02): number {
  return base * (1 + (Math.random() - 0.5) * 2 * pct);
}

function routeOut(bus: AudioBus, node: AudioNode, pan = 0, reverb = 0): void {
  let out = node;
  if (Math.abs(pan) > 0.005 && typeof bus.ctx.createStereoPanner === 'function') {
    const panner = bus.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    node.connect(panner);
    out = panner;
  }
  out.connect(bus.dryBus);
  if (reverb > 0.005) {
    const send = bus.ctx.createGain();
    send.gain.value = Math.min(0.8, reverb);
    out.connect(send);
    send.connect(bus.reverbInput);
  }
}

// ============================================================================
// DSP primitives — every voice is a short-lived graph, zero shadow-style haze
// ============================================================================

interface NoiseOpts {
  vol: number;
  dur: number;
  type?: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  pan?: number;
  reverb?: number;
  delay?: number;
  attack?: number;
}

/** Filtered white-noise transient with random sample offset so repeats never phase-align. */
function playNoise(bus: AudioBus, o: NoiseOpts): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + (o.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = bus.noiseBuffer;
  const maxOffset = Math.max(0, bus.noiseBuffer.duration - o.dur - 0.02);
  const offset = Math.random() * maxOffset;

  const filter = ctx.createBiquadFilter();
  filter.type = o.type ?? 'bandpass';
  filter.Q.value = o.q ?? 1.2;
  filter.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) {
    filter.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur);
  }

  const gain = ctx.createGain();
  const attack = Math.min(o.attack ?? 0.0015, o.dur * 0.25);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(o.vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);

  src.connect(filter);
  filter.connect(gain);
  routeOut(bus, gain, o.pan ?? 0, o.reverb ?? 0);

  src.start(t0, offset, o.dur + 0.02);
}

interface OscOpts {
  wave: OscillatorType;
  f0: number;
  f1?: number;
  dur: number;
  vol: number;
  attack?: number;
  glide?: number;
  pan?: number;
  reverb?: number;
  delay?: number;
  lp?: number;
  lpEnd?: number;
  detune?: number;
  saturate?: boolean | 'heavy';
}

/** Single oscillator blip with optional lowpass, overdrive, and exponential glide. */
function playOsc(bus: AudioBus, o: OscOpts): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + (o.delay ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.wave;
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 !== undefined && o.f1 !== o.f0) {
    const glideDur = Math.max(0.004, o.dur * (o.glide ?? 1));
    osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + glideDur);
  }
  if (o.detune) osc.detune.value = o.detune;

  const gain = ctx.createGain();
  const attack = Math.min(o.attack ?? 0.002, o.dur * 0.3);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(o.vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);

  let out: AudioNode = osc;
  if (o.lp) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(o.lp, t0);
    if (o.lpEnd && o.lpEnd !== o.lp) {
      lp.frequency.exponentialRampToValueAtTime(o.lpEnd, t0 + o.dur);
    }
    osc.connect(lp);
    out = lp;
  }
  out.connect(gain);
  if (o.saturate) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = o.saturate === 'heavy' ? bus.heavyClipCurve : bus.softClipCurve;
    gain.connect(shaper);
    routeOut(bus, shaper, o.pan ?? 0, o.reverb ?? 0);
  } else {
    routeOut(bus, gain, o.pan ?? 0, o.reverb ?? 0);
  }

  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

interface KickOpts {
  vol: number;
  f0: number;
  f1: number;
  dur: number;
  pan?: number;
  reverb?: number;
  delay?: number;
  saturate?: boolean | 'heavy';
}

/** Tight soft-clipped sub punch — the physical weight behind hard drops and clears. */
function playKick(bus: AudioBus, o: KickOpts): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + (o.delay ?? 0);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur * 0.9);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(o.vol, t0 + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);

  osc.connect(gain);
  if (o.saturate) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = o.saturate === 'heavy' ? bus.heavyClipCurve : bus.softClipCurve;
    gain.connect(shaper);
    routeOut(bus, shaper, o.pan ?? 0, o.reverb ?? 0);
  } else {
    routeOut(bus, gain, o.pan ?? 0, o.reverb ?? 0);
  }

  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

type BellPartial = readonly [ratio: number, amp: number, decayMul: number];

const BELL_CLEAN: readonly BellPartial[] = [
  [1, 1, 1],
  [2.0, 0.34, 0.56],
  [3.0, 0.15, 0.42],
  [4.02, 0.07, 0.32],
];

const BELL_GLASS: readonly BellPartial[] = [
  [1, 1, 1],
  [2.76, 0.32, 0.5],
  [5.4, 0.11, 0.3],
];

const BELL_SPIN: readonly BellPartial[] = [
  [1, 1, 1],
  [2.0, 0.42, 0.62],
  [3.0, 0.2, 0.48],
  [5.04, 0.1, 0.32],
];

interface BellOpts {
  hz: number;
  dur: number;
  vol: number;
  partials?: readonly BellPartial[];
  pan?: number;
  reverb?: number;
  delay?: number;
  chiff?: number;
}

/** Additive crystalline bell — partials decay faster the higher they sit. */
function playBell(bus: AudioBus, o: BellOpts): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + (o.delay ?? 0);
  const partials = o.partials ?? BELL_CLEAN;
  const attack = Math.min(0.004, o.dur * 0.15);

  for (const [ratio, amp, decayMul] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(o.hz * ratio, t0);

    const pDur = Math.max(0.03, o.dur * decayMul);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(o.vol * amp, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + pDur);

    osc.connect(gain);
    routeOut(bus, gain, o.pan ?? 0, o.reverb ?? 0);
    osc.start(t0);
    osc.stop(t0 + pDur + 0.02);
  }

  if (o.chiff && o.chiff > 0) {
    playNoise(bus, {
      vol: o.chiff,
      dur: 0.018,
      type: 'highpass',
      f0: Math.min(9000, o.hz * 4),
      pan: o.pan,
      reverb: o.reverb,
      delay: o.delay,
    });
  }
}

function playClip(
  bus: AudioBus,
  clip: string,
  opts: { volume: number; rate?: number; delaySec?: number; reverb?: number; pan?: number },
): void {
  const { ctx } = bus;
  const buf = decodedCache.get(`techmino/${clip}`);
  if (!buf) {
    void loadClip(ctx, clip);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  if (opts.rate && opts.rate !== 1) src.playbackRate.value = opts.rate;

  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1.6, opts.volume));
  src.connect(gain);
  routeOut(bus, gain, opts.pan ?? 0, opts.reverb ?? 0);
  src.start(ctx.currentTime + (opts.delaySec ?? 0));
}

// ============================================================================
// Musical pitch tables
// ============================================================================

// Major pentatonic from C5, 16 steps — combo chains climb without ever sounding sour.
const COMBO_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];

function semitoneRate(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

function comboHz(combo: number, b2b = 0, baseHz = 523.25): number {
  const idx = Math.max(0, Math.min(COMBO_SEMITONES.length - 1, combo));
  const lift = b2b >= 1 ? Math.min(3, b2b) * 0.5 : 0;
  return baseHz * semitoneRate(COMBO_SEMITONES[idx] + lift);
}

export interface PlaySfxOptions {
  pack?: SoundPackId;
  volume?: number;
  combo?: number;
  b2b?: number;
  lines?: number;
  isSpin?: boolean;
  pieceX?: number;
  tier?: number;
  /** Super-charge level at the moment of a B2B break (1+ scales the crack-up) */
  charge?: number;
}

// Per-kind minimum spacing so ARR-0 bursts stay crisp instead of machine-gunning.
const THROTTLE_MS: Partial<Record<TetrisSfxKind, number>> = {
  move: 20,
  rotate: 16,
  rotateKick: 16,
  lock: 22,
};

export function playTetrisSfx(kind: TetrisSfxKind, opts?: PlaySfxOptions): void {
  const bus = getBus();
  if (!bus) return;

  const pack: SoundPackId = opts?.pack ?? 'tetrio';
  const vol = Math.max(0, Math.min(1, opts?.volume ?? 0.8));
  if (vol <= 0.001) return;

  // Rate-limit high-frequency tactile kinds
  const minGap = THROTTLE_MS[kind];
  if (minGap !== undefined) {
    const key = `${pack}:${kind}`;
    const now = bus.ctx.currentTime * 1000;
    const prev = lastFireAt.get(key) ?? -1e9;
    if (now - prev < minGap) return;
    lastFireAt.set(key, now);
  }

  const combo = Math.max(0, opts?.combo ?? 0);
  const b2b = Math.max(0, opts?.b2b ?? 0);
  const lines = Math.max(0, Math.min(4, opts?.lines ?? 0));
  const isSpin = Boolean(opts?.isSpin);
  const pan = computePan(opts?.pieceX);

  // ---- Shared system cues: SuperCharge Surge Discharge & Flow tier ascension ----
  if (kind === 'b2bBreak') {
    // Uplifting, triumphant, skyward power-discharge detonation:
    // massive punch + soaring major power-chord afterburner + radiant ascending crystal fanfare
    // (feels like unleashing an ultimate attack / breaking the sound barrier, never a collapse).

    // Stage 0 (0ms): Clean super-punch impact + crisp skyward sonic-boom crack
    playKick(bus, {
      vol: 0.88 * vol,
      f0: 250,
      f1: 52,
      dur: 0.28,
      saturate: 'heavy',
      reverb: 0.16,
    });
    playNoise(bus, {
      vol: 0.48 * vol,
      dur: 0.036,
      type: 'highpass',
      f0: 2600,
      f1: 12200,
      reverb: 0.26,
    });

    // Stage 1 (14ms): Soaring overdriven heroic power-chord afterburner (sweeping UP an octave!)
    playOsc(bus, {
      wave: 'sawtooth',
      f0: 130.81, // C3 -> C4
      f1: 261.63,
      glide: 0.42,
      dur: 0.72,
      vol: 0.34 * vol,
      attack: 0.008,
      lp: 760,
      lpEnd: 5800,
      pan: -0.38,
      detune: -10,
      saturate: 'heavy',
      reverb: 0.36,
      delay: 0.014,
    });
    playOsc(bus, {
      wave: 'sawtooth',
      f0: 196.0, // G3 -> G4 (bright power 5th)
      f1: 392.0,
      glide: 0.42,
      dur: 0.72,
      vol: 0.32 * vol,
      attack: 0.008,
      lp: 840,
      lpEnd: 6400,
      pan: 0.38,
      detune: 10,
      saturate: 'heavy',
      reverb: 0.36,
      delay: 0.018,
    });
    playOsc(bus, {
      wave: 'sawtooth',
      f0: 261.63, // C4 -> C5
      f1: 523.25,
      glide: 0.38,
      dur: 0.62,
      vol: 0.24 * vol,
      attack: 0.01,
      lp: 1100,
      lpEnd: 7400,
      saturate: true,
      reverb: 0.42,
      delay: 0.022,
    });
    // Solid heroic bass anchor (stays warm & strong, never sags downward)
    playOsc(bus, {
      wave: 'triangle',
      f0: 130.81,
      f1: 130.81,
      dur: 0.78,
      vol: 0.36 * vol,
      attack: 0.006,
      lp: 620,
      lpEnd: 260,
      saturate: true,
      reverb: 0.24,
      delay: 0.02,
    });

    // Stage 2 (42ms): Secondary thruster punch + wide stereo ascending energy rush
    playKick(bus, {
      vol: 0.72 * vol,
      f0: 175,
      f1: 58,
      dur: 0.34,
      saturate: 'heavy',
      reverb: 0.22,
      delay: 0.042,
    });
    playNoise(bus, {
      vol: 0.32 * vol,
      dur: 0.46,
      type: 'bandpass',
      f0: 1100,
      f1: 9400,
      q: 0.72,
      pan: -0.48,
      reverb: 0.46,
      delay: 0.025,
    });
    playNoise(bus, {
      vol: 0.32 * vol,
      dur: 0.48,
      type: 'bandpass',
      f0: 1350,
      f1: 10800,
      q: 0.72,
      pan: 0.48,
      reverb: 0.46,
      delay: 0.04,
    });

    // Stage 3 (40ms..240ms): Radiant ascending major-9th crystal bell fanfare soaring skyward
    const fanfareHz = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    for (let i = 0; i < fanfareHz.length; i++) {
      playBell(bus, {
        hz: fanfareHz[i],
        dur: 0.68 + i * 0.07,
        vol: (0.28 - i * 0.018) * vol,
        partials: i >= 3 ? BELL_CLEAN : BELL_SPIN,
        reverb: 0.52,
        chiff: i === 0 || i === 5 ? 0.1 : 0.04,
        delay: 0.036 + i * 0.034,
        pan: (i % 2 === 0 ? -1 : 1) * (0.22 + i * 0.07),
      });
    }
    return;
  }
  if (kind === 'tierUp') {
    const tier = Math.max(1, Math.min(9, opts?.tier ?? 1));
    const base = 523.25 * semitoneRate([0, 2, 4, 7, 9, 12, 14, 16, 19][tier - 1]);
    playBell(bus, { hz: base, dur: 0.24, vol: 0.18 * vol, partials: BELL_SPIN, reverb: 0.26, chiff: 0.03 });
    playBell(bus, { hz: base * 1.5, dur: 0.28, vol: 0.13 * vol, partials: BELL_CLEAN, reverb: 0.28, delay: 0.06 });
    if (tier >= 7) {
      playBell(bus, { hz: base * 2, dur: 0.36, vol: 0.1 * vol, partials: BELL_GLASS, reverb: 0.34, delay: 0.11 });
    }
    playNoise(bus, { vol: 0.05 * vol, dur: 0.12, type: 'highpass', f0: 3600, f1: 8200, reverb: 0.2 });
    return;
  }

  // ---- Sampled legacy pack (Techmino original masters) ----
  if (pack === 'techmino') {
    playTechminoPack(bus, kind, { vol, combo, b2b, lines, isSpin, pan });
    return;
  }

  switch (pack) {
    case 'tetrio':
      playPulsePack(bus, kind, { vol, combo, b2b, lines, isSpin, pan });
      return;
    case 'yotipo':
      playIcePack(bus, kind, { vol, combo, b2b, lines, isSpin, pan });
      return;
    case 'prism':
      playGlassPack(bus, kind, { vol, combo, b2b, lines, isSpin, pan });
      return;
    case 'marimba':
      playChipPack(bus, kind, { vol, combo, b2b, lines, isSpin, pan });
      return;
  }
}

interface VoiceCtx {
  vol: number;
  combo: number;
  b2b: number;
  lines: number;
  isSpin: boolean;
  pan: number;
}

// ============================================================================
// PACK 1 · PULSE — modern esports synth (default flagship)
// clean sub weight + additive crystalline bells + pentatonic combo ladder
// ============================================================================
function playPulsePack(bus: AudioBus, kind: TetrisSfxKind, c: VoiceCtx): void {
  const { vol, combo, b2b, lines, isSpin, pan } = c;
  switch (kind) {
    case 'move':
      playNoise(bus, { vol: 0.2 * vol, dur: 0.011, type: 'bandpass', f0: jitter(3100, 0.05), q: 2.6, pan });
      playOsc(bus, { wave: 'sine', f0: jitter(1500, 0.04), f1: 1050, dur: 0.013, vol: 0.09 * vol, pan });
      break;

    case 'rotate':
      playOsc(bus, { wave: 'sine', f0: jitter(700, 0.03), f1: 1080, dur: 0.03, vol: 0.17 * vol, pan });
      playNoise(bus, { vol: 0.11 * vol, dur: 0.009, type: 'bandpass', f0: 4400, q: 2.4, pan });
      break;

    case 'rotateKick':
      playOsc(bus, { wave: 'triangle', f0: 900, f1: 1480, dur: 0.042, vol: 0.18 * vol, pan, reverb: 0.06 });
      playNoise(bus, { vol: 0.14 * vol, dur: 0.012, type: 'bandpass', f0: 5200, q: 2.2, pan });
      break;

    case 'spin':
      playBell(bus, { hz: 1046.5, dur: 0.24, vol: 0.24 * vol, partials: BELL_SPIN, pan, reverb: 0.22, chiff: 0.07 });
      playOsc(bus, { wave: 'sine', f0: 1568, f1: 2093, dur: 0.055, vol: 0.1 * vol, pan, delay: 0.012, reverb: 0.14 });
      playNoise(bus, { vol: 0.1 * vol, dur: 0.035, type: 'highpass', f0: 5200, f1: 9200, pan, reverb: 0.14 });
      break;

    case 'hold':
      playOsc(bus, { wave: 'sine', f0: 560, f1: 390, dur: 0.05, vol: 0.2 * vol, pan: pan - 0.18, reverb: 0.06 });
      playOsc(bus, { wave: 'sine', f0: 390, f1: 585, dur: 0.06, vol: 0.14 * vol, pan: pan + 0.12, delay: 0.038, reverb: 0.08 });
      playNoise(bus, { vol: 0.06 * vol, dur: 0.02, type: 'bandpass', f0: 2400, q: 2, pan });
      break;

    case 'hardDrop':
      playKick(bus, { vol: 0.42 * vol, f0: jitter(176, 0.03), f1: 44, dur: 0.07, pan, reverb: 0.04, saturate: true });
      playNoise(bus, { vol: 0.23 * vol, dur: 0.012, type: 'bandpass', f0: jitter(2700, 0.04), q: 1.6, pan });
      playOsc(bus, { wave: 'triangle', f0: 520, f1: 140, dur: 0.022, vol: 0.12 * vol, pan });
      break;

    case 'lock':
      playKick(bus, { vol: 0.18 * vol, f0: 122, f1: 62, dur: 0.036, pan });
      playNoise(bus, { vol: 0.11 * vol, dur: 0.014, type: 'bandpass', f0: 1100, q: 1.3, pan });
      break;

    case 'clear': {
      const root = comboHz(combo, b2b, 523.25);
      playKick(bus, { vol: (0.16 + lines * 0.03) * vol, f0: 150, f1: 50, dur: 0.06, pan, saturate: true });
      playNoise(bus, {
        vol: (0.09 + lines * 0.025) * vol,
        dur: 0.075 + lines * 0.015,
        type: 'highpass',
        f0: 2600,
        f1: 7600,
        pan,
        reverb: 0.16,
      });
      playBell(bus, { hz: root, dur: 0.3, vol: 0.25 * vol, pan, reverb: 0.2, chiff: 0.05 });
      if (lines >= 2) playBell(bus, { hz: root * 1.5, dur: 0.3, vol: 0.16 * vol, pan: pan + 0.08, reverb: 0.22, delay: 0.012 });
      if (lines >= 3) playBell(bus, { hz: root * 2, dur: 0.32, vol: 0.14 * vol, pan: pan - 0.08, reverb: 0.24, delay: 0.022 });
      if (lines >= 4) playBell(bus, { hz: root * 2.52, dur: 0.3, vol: 0.1 * vol, pan, reverb: 0.26, delay: 0.032 });
      break;
    }

    case 'specialClear': {
      const root = comboHz(Math.min(10, combo), b2b, 523.25);
      if (lines === 4 && !isSpin) {
        // QUAD: deep sub impact + wide four-voice bell power chord
        playKick(bus, { vol: 0.46 * vol, f0: 182, f1: 36, dur: 0.12, reverb: 0.06, saturate: true });
        playOsc(bus, { wave: 'sine', f0: 66, f1: 44, dur: 0.22, vol: 0.16 * vol, reverb: 0.04 });
        playNoise(bus, { vol: 0.2 * vol, dur: 0.16, type: 'highpass', f0: 2200, f1: 8200, reverb: 0.24 });
        playBell(bus, { hz: root * 0.5, dur: 0.4, vol: 0.22 * vol, pan: -0.2, reverb: 0.26, chiff: 0.05 });
        playBell(bus, { hz: root, dur: 0.42, vol: 0.24 * vol, pan: 0.16, reverb: 0.28, delay: 0.01 });
        playBell(bus, { hz: root * 1.5, dur: 0.42, vol: 0.19 * vol, pan: -0.14, reverb: 0.3, delay: 0.02 });
        playBell(bus, { hz: root * 2, dur: 0.38, vol: 0.14 * vol, pan: 0.2, reverb: 0.32, delay: 0.03 });
      } else {
        // T-SPIN / ALL-SPIN: glassy slice + major-7 shimmer
        playKick(bus, { vol: 0.4 * vol, f0: 200, f1: 42, dur: 0.09, pan, reverb: 0.05, saturate: true });
        playNoise(bus, { vol: 0.19 * vol, dur: 0.12, type: 'highpass', f0: 3600, f1: 9600, pan, reverb: 0.22 });
        playOsc(bus, { wave: 'sine', f0: 1180, f1: 2360, dur: 0.05, vol: 0.09 * vol, pan, reverb: 0.16 });
        playBell(bus, { hz: root, dur: 0.38, vol: 0.24 * vol, partials: BELL_SPIN, pan: -0.14, reverb: 0.26, chiff: 0.08 });
        playBell(bus, { hz: root * 1.5, dur: 0.38, vol: 0.18 * vol, partials: BELL_GLASS, pan: 0.14, reverb: 0.28, delay: 0.012 });
        playBell(bus, { hz: root * 1.875, dur: 0.34, vol: 0.12 * vol, pan, reverb: 0.32, delay: 0.024 });
      }
      if (b2b >= 1) {
        const pingHz = 1046.5 * semitoneRate(Math.min(12, b2b * 2));
        playBell(bus, {
          hz: pingHz,
          dur: 0.32,
          vol: (0.08 + Math.min(0.06, b2b * 0.012)) * vol,
          pan: -pan * 0.5,
          reverb: 0.36,
          delay: 0.045,
        });
      }
      break;
    }

    case 'allClear': {
      playKick(bus, { vol: 0.4 * vol, f0: 168, f1: 38, dur: 0.13, reverb: 0.1, saturate: true });
      playNoise(bus, { vol: 0.18 * vol, dur: 0.24, type: 'highpass', f0: 2800, f1: 10000, reverb: 0.34 });
      const chord = [523.25, 659.25, 783.99, 1174.66, 1318.51];
      chord.forEach((hz, i) => {
        playBell(bus, {
          hz,
          dur: 0.62,
          vol: (0.2 - i * 0.022) * vol,
          pan: (i - 2) * 0.14,
          reverb: 0.38,
          delay: i * 0.014,
        });
      });
      break;
    }

    case 'gameover':
      playOsc(bus, { wave: 'triangle', f0: 330, f1: 165, dur: 0.5, vol: 0.22 * vol, lp: 1000, lpEnd: 320, reverb: 0.26 });
      playBell(bus, { hz: 261.63, dur: 0.6, vol: 0.16 * vol, reverb: 0.3, delay: 0.14 });
      break;
  }
}

// ============================================================================
// PACK 2 · ICE — ultra-dry speedrunner clicks
// ============================================================================
function playIcePack(bus: AudioBus, kind: TetrisSfxKind, c: VoiceCtx): void {
  const { vol, combo, b2b, lines, isSpin, pan } = c;
  switch (kind) {
    case 'move':
      playNoise(bus, { vol: 0.2 * vol, dur: 0.007, type: 'bandpass', f0: jitter(5300, 0.04), q: 2.8, pan });
      break;

    case 'rotate':
      playNoise(bus, { vol: 0.17 * vol, dur: 0.006, type: 'bandpass', f0: 6500, q: 2.4, pan });
      playOsc(bus, { wave: 'sine', f0: 1900, f1: 2450, dur: 0.012, vol: 0.09 * vol, pan, delay: 0.004 });
      break;

    case 'rotateKick':
      playOsc(bus, { wave: 'sine', f0: 2300, f1: 3150, dur: 0.016, vol: 0.12 * vol, pan });
      playNoise(bus, { vol: 0.15 * vol, dur: 0.006, type: 'bandpass', f0: 7200, q: 2.2, pan });
      break;

    case 'spin':
      playBell(bus, { hz: 1568, dur: 0.1, vol: 0.22 * vol, partials: BELL_CLEAN, pan, reverb: 0.06, chiff: 0.06 });
      playNoise(bus, { vol: 0.12 * vol, dur: 0.008, type: 'bandpass', f0: 6800, q: 2, pan });
      break;

    case 'hold':
      playOsc(bus, { wave: 'sine', f0: 880, f1: 620, dur: 0.028, vol: 0.15 * vol, pan: pan - 0.18 });
      playNoise(bus, { vol: 0.1 * vol, dur: 0.008, type: 'bandpass', f0: 2100, q: 2, pan });
      break;

    case 'hardDrop':
      playKick(bus, { vol: 0.36 * vol, f0: 200, f1: 58, dur: 0.038, pan, saturate: true });
      playNoise(bus, { vol: 0.23 * vol, dur: 0.008, type: 'bandpass', f0: 3600, q: 1.8, pan });
      playOsc(bus, { wave: 'sine', f0: 900, f1: 300, dur: 0.012, vol: 0.09 * vol, pan });
      break;

    case 'lock':
      playNoise(bus, { vol: 0.11 * vol, dur: 0.008, type: 'bandpass', f0: 1100, q: 1.5, pan });
      playOsc(bus, { wave: 'sine', f0: 260, f1: 180, dur: 0.014, vol: 0.09 * vol, pan });
      break;

    case 'clear': {
      const hz = comboHz(combo, b2b, 659.25);
      playKick(bus, { vol: 0.14 * vol, f0: 150, f1: 58, dur: 0.03, pan });
      playBell(bus, { hz, dur: 0.12, vol: 0.24 * vol, partials: [[1, 1, 1], [2, 0.3, 0.5]], pan, reverb: 0.05 });
      if (lines >= 2) playBell(bus, { hz: hz * 1.5, dur: 0.12, vol: 0.15 * vol, partials: [[1, 1, 1], [2, 0.3, 0.5]], pan, delay: 0.008 });
      if (lines >= 3) playBell(bus, { hz: hz * 2, dur: 0.14, vol: 0.12 * vol, partials: [[1, 1, 1], [2, 0.3, 0.5]], pan, delay: 0.014 });
      break;
    }

    case 'specialClear': {
      const hz = comboHz(Math.min(10, combo), b2b, 659.25);
      playKick(bus, { vol: 0.32 * vol, f0: 190, f1: 48, dur: 0.06, pan, saturate: true });
      playBell(bus, { hz, dur: 0.18, vol: 0.25 * vol, partials: BELL_SPIN, pan, reverb: 0.08, chiff: 0.07 });
      playBell(bus, { hz: hz * (isSpin ? 1.875 : 1.5), dur: 0.18, vol: 0.17 * vol, pan, reverb: 0.08, delay: 0.01 });
      if (lines >= 3) playBell(bus, { hz: hz * 2, dur: 0.2, vol: 0.14 * vol, pan, reverb: 0.1, delay: 0.02 });
      break;
    }

    case 'allClear': {
      const notes = [783.99, 1046.5, 1318.51, 1567.98];
      notes.forEach((hz, i) => {
        playBell(bus, { hz, dur: 0.22, vol: (0.22 - i * 0.02) * vol, pan: (i - 1.5) * 0.18, reverb: 0.14, delay: i * 0.028 });
      });
      playKick(bus, { vol: 0.2 * vol, f0: 160, f1: 55, dur: 0.05, saturate: true });
      break;
    }

    case 'gameover':
      playOsc(bus, { wave: 'sine', f0: 440, f1: 220, dur: 0.22, vol: 0.2 * vol, reverb: 0.08 });
      break;
  }
}

// ============================================================================
// PACK 3 · GLASS — inharmonic crystal / wide stereo shimmer
// ============================================================================
function playGlassPack(bus: AudioBus, kind: TetrisSfxKind, c: VoiceCtx): void {
  const { vol, combo, b2b, lines, isSpin, pan } = c;
  switch (kind) {
    case 'move':
      playOsc(bus, { wave: 'sine', f0: jitter(2600, 0.04), f1: 2200, dur: 0.012, vol: 0.09 * vol, pan, reverb: 0.04 });
      playNoise(bus, { vol: 0.07 * vol, dur: 0.006, type: 'highpass', f0: 6000, pan, reverb: 0.04 });
      break;

    case 'rotate':
      playBell(bus, { hz: 987.77, dur: 0.1, vol: 0.17 * vol, partials: BELL_GLASS, pan: pan - 0.12, reverb: 0.14, chiff: 0.05 });
      break;

    case 'rotateKick':
      playBell(bus, { hz: 1318.51, dur: 0.12, vol: 0.19 * vol, partials: BELL_GLASS, pan: pan + 0.12, reverb: 0.16, chiff: 0.05 });
      playNoise(bus, { vol: 0.08 * vol, dur: 0.01, type: 'highpass', f0: 6200, pan, reverb: 0.12 });
      break;

    case 'spin':
      playBell(bus, { hz: 1174.66, dur: 0.36, vol: 0.2 * vol, partials: BELL_GLASS, pan: -0.14, reverb: 0.3, chiff: 0.07 });
      playBell(bus, { hz: 1760, dur: 0.36, vol: 0.13 * vol, partials: BELL_GLASS, pan: 0.16, reverb: 0.32, delay: 0.016 });
      playNoise(bus, { vol: 0.08 * vol, dur: 0.06, type: 'highpass', f0: 4200, f1: 9800, reverb: 0.24 });
      break;

    case 'hold':
      playNoise(bus, { vol: 0.07 * vol, dur: 0.09, type: 'bandpass', f0: 700, f1: 2400, q: 1.6, pan: -0.2, reverb: 0.1 });
      playOsc(bus, { wave: 'sine', f0: 523.25, f1: 783.99, dur: 0.07, vol: 0.13 * vol, pan: 0.1, delay: 0.02, reverb: 0.14 });
      break;

    case 'hardDrop':
      playKick(bus, { vol: 0.32 * vol, f0: 150, f1: 42, dur: 0.07, pan, saturate: true });
      playNoise(bus, { vol: 0.12 * vol, dur: 0.016, type: 'bandpass', f0: 1900, q: 1.4, pan, reverb: 0.06 });
      playBell(bus, { hz: 196, dur: 0.14, vol: 0.1 * vol, partials: [[1, 1, 0.6], [2.4, 0.36, 0.4]], pan, reverb: 0.12 });
      break;

    case 'lock':
      playBell(bus, { hz: 392, dur: 0.07, vol: 0.09 * vol, partials: [[1, 1, 0.5], [2.4, 0.28, 0.32]], pan, reverb: 0.08 });
      playNoise(bus, { vol: 0.06 * vol, dur: 0.012, type: 'bandpass', f0: 1400, q: 1.4, pan, reverb: 0.06 });
      break;

    case 'clear': {
      const root = comboHz(combo, b2b, 523.25);
      playKick(bus, { vol: 0.14 * vol, f0: 140, f1: 52, dur: 0.06, pan });
      playNoise(bus, { vol: 0.08 * vol, dur: 0.09, type: 'highpass', f0: 3400, f1: 8600, pan, reverb: 0.24 });
      playBell(bus, { hz: root, dur: 0.42, vol: 0.2 * vol, partials: BELL_GLASS, pan: pan - 0.1, reverb: 0.3, chiff: 0.06 });
      playBell(bus, { hz: root * 1.006, dur: 0.42, vol: 0.1 * vol, partials: BELL_GLASS, pan: pan + 0.14, reverb: 0.32 });
      if (lines >= 2) playBell(bus, { hz: root * 1.5, dur: 0.42, vol: 0.14 * vol, partials: BELL_GLASS, pan: pan + 0.1, reverb: 0.32, delay: 0.016 });
      if (lines >= 3) playBell(bus, { hz: root * 2, dur: 0.44, vol: 0.12 * vol, partials: BELL_GLASS, pan: pan - 0.08, reverb: 0.34, delay: 0.03 });
      break;
    }

    case 'specialClear': {
      const root = comboHz(Math.min(10, combo), b2b, 523.25);
      playKick(bus, { vol: 0.36 * vol, f0: 172, f1: 40, dur: 0.1, pan, saturate: true });
      playNoise(bus, { vol: 0.14 * vol, dur: 0.16, type: 'highpass', f0: 3200, f1: 9600, pan, reverb: 0.3 });
      playBell(bus, { hz: root, dur: 0.54, vol: 0.21 * vol, partials: BELL_GLASS, pan: -0.18, reverb: 0.34, chiff: 0.07 });
      playBell(bus, { hz: root * 1.5, dur: 0.54, vol: 0.16 * vol, partials: BELL_GLASS, pan: 0.18, reverb: 0.34, delay: 0.016 });
      if (isSpin || lines === 4) {
        playBell(bus, { hz: root * 1.414, dur: 0.5, vol: 0.1 * vol, partials: BELL_GLASS, pan: 0.08, reverb: 0.36, delay: 0.03 });
      }
      playBell(bus, { hz: root * 2, dur: 0.5, vol: 0.11 * vol, partials: BELL_GLASS, pan: -0.06, reverb: 0.36, delay: 0.03 });
      if (b2b >= 1) {
        playBell(bus, {
          hz: 1568 * semitoneRate(Math.min(10, b2b * 2)),
          dur: 0.36,
          vol: 0.08 * vol,
          partials: BELL_GLASS,
          reverb: 0.4,
          delay: 0.05,
        });
      }
      break;
    }

    case 'allClear': {
      playKick(bus, { vol: 0.3 * vol, f0: 158, f1: 40, dur: 0.12, reverb: 0.14, saturate: true });
      playNoise(bus, { vol: 0.12 * vol, dur: 0.3, type: 'highpass', f0: 3200, f1: 10000, reverb: 0.38 });
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      chord.forEach((hz, i) => {
        playBell(bus, {
          hz,
          dur: 0.8,
          vol: (0.15 - i * 0.014) * vol,
          partials: BELL_GLASS,
          pan: (i - 2.5) * 0.15,
          reverb: 0.42,
          delay: i * 0.022,
        });
      });
      break;
    }

    case 'gameover':
      playBell(bus, { hz: 329.63, dur: 0.7, vol: 0.17 * vol, partials: BELL_GLASS, reverb: 0.34 });
      playBell(bus, { hz: 246.94, dur: 0.8, vol: 0.15 * vol, partials: BELL_GLASS, reverb: 0.36, delay: 0.16 });
      break;
  }
}

// ============================================================================
// PACK 4 · CHIP — warm 8-bit square / triangle arcade character
// ============================================================================
function playChipPack(bus: AudioBus, kind: TetrisSfxKind, c: VoiceCtx): void {
  const { vol, combo, b2b, lines, isSpin, pan } = c;
  switch (kind) {
    case 'move':
      playOsc(bus, { wave: 'square', f0: jitter(880, 0.03), dur: 0.012, vol: 0.07 * vol, lp: 2800, pan });
      playNoise(bus, { vol: 0.07 * vol, dur: 0.006, type: 'bandpass', f0: 2500, q: 1.8, pan });
      break;

    case 'rotate':
      playOsc(bus, { wave: 'square', f0: 620, f1: 800, dur: 0.03, vol: 0.09 * vol, lp: 3200, pan });
      playNoise(bus, { vol: 0.05 * vol, dur: 0.006, type: 'bandpass', f0: 3200, pan });
      break;

    case 'rotateKick':
      playOsc(bus, { wave: 'square', f0: 760, f1: 1020, dur: 0.036, vol: 0.1 * vol, lp: 3600, pan });
      break;

    case 'spin':
      [783.99, 987.77, 1174.66].forEach((hz, i) => {
        playOsc(bus, { wave: 'square', f0: hz, dur: 0.075, vol: 0.085 * vol, lp: 3800, pan, delay: i * 0.028, reverb: 0.1 });
      });
      break;

    case 'hold':
      playOsc(bus, { wave: 'triangle', f0: 440, f1: 330, dur: 0.05, vol: 0.2 * vol, pan: pan - 0.15 });
      playNoise(bus, { vol: 0.07 * vol, dur: 0.008, type: 'bandpass', f0: 1900, pan });
      break;

    case 'hardDrop':
      playKick(bus, { vol: 0.34 * vol, f0: 150, f1: 48, dur: 0.05, pan, saturate: true });
      playNoise(bus, { vol: 0.15 * vol, dur: 0.05, type: 'lowpass', f0: 1400, f1: 320, q: 0.8, pan });
      playOsc(bus, { wave: 'square', f0: 260, f1: 95, dur: 0.05, vol: 0.08 * vol, lp: 1500, pan });
      break;

    case 'lock':
      playNoise(bus, { vol: 0.13 * vol, dur: 0.026, type: 'lowpass', f0: 850, f1: 320, q: 0.8, pan });
      playOsc(bus, { wave: 'triangle', f0: 185, f1: 110, dur: 0.03, vol: 0.12 * vol, pan });
      break;

    case 'clear': {
      const root = comboHz(combo, b2b, 523.25);
      playKick(bus, { vol: 0.16 * vol, f0: 140, f1: 52, dur: 0.05, pan });
      playOsc(bus, { wave: 'square', f0: root, dur: 0.13, vol: 0.1 * vol, lp: 3200, pan, reverb: 0.08 });
      playOsc(bus, { wave: 'triangle', f0: root * 0.5, dur: 0.16, vol: 0.13 * vol, pan, reverb: 0.06 });
      if (lines >= 2) playOsc(bus, { wave: 'square', f0: root * 1.5, dur: 0.13, vol: 0.07 * vol, lp: 3400, pan, delay: 0.016 });
      if (lines >= 3) playOsc(bus, { wave: 'square', f0: root * 2, dur: 0.14, vol: 0.06 * vol, lp: 3600, pan, delay: 0.032 });
      break;
    }

    case 'specialClear': {
      const root = comboHz(Math.min(8, combo), b2b, 523.25);
      playKick(bus, { vol: 0.36 * vol, f0: 165, f1: 42, dur: 0.08, pan, saturate: true });
      playNoise(bus, { vol: 0.1 * vol, dur: 0.12, type: 'highpass', f0: 2200, f1: 6800, pan, reverb: 0.14 });
      const arp = isSpin ? [root, root * 1.26, root * 1.5, root * 2] : [root, root * 1.5, root * 2, root * 2.52];
      arp.forEach((hz, i) => {
        playOsc(bus, { wave: 'square', f0: hz, dur: 0.1, vol: (0.1 - i * 0.012) * vol, lp: 3800, pan, delay: i * 0.028, reverb: 0.14 });
      });
      playOsc(bus, { wave: 'triangle', f0: root * 0.5, dur: 0.22, vol: 0.15 * vol, reverb: 0.1 });
      if (b2b >= 1) {
        playOsc(bus, { wave: 'square', f0: 1046.5 * semitoneRate(Math.min(12, b2b * 2)), dur: 0.14, vol: 0.055 * vol, lp: 4200, delay: 0.14, reverb: 0.2 });
      }
      break;
    }

    case 'allClear': {
      const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      playKick(bus, { vol: 0.3 * vol, f0: 150, f1: 42, dur: 0.1, saturate: true });
      arp.forEach((hz, i) => {
        playOsc(bus, { wave: 'square', f0: hz, dur: 0.16, vol: (0.085 - i * 0.008) * vol, lp: 3600, pan: (i - 2.5) * 0.12, delay: i * 0.042, reverb: 0.24 });
      });
      break;
    }

    case 'gameover':
      [392, 349.23, 329.63, 261.63].forEach((hz, i) => {
        playOsc(bus, { wave: 'square', f0: hz, dur: 0.18, vol: 0.085 * vol, lp: 2000, delay: i * 0.13, reverb: 0.14 });
      });
      break;
  }
}

// ============================================================================
// PACK 5 · TECHMINO — original 26F-Studio sample library
// ============================================================================
function playTechminoPack(bus: AudioBus, kind: TetrisSfxKind, c: VoiceCtx): void {
  const { vol, combo, b2b, lines, isSpin, pan } = c;
  switch (kind) {
    case 'move':
      playClip(bus, 'move', { volume: 0.44 * vol, pan });
      break;
    case 'rotate':
      playClip(bus, 'rotate', { volume: 0.56 * vol, pan });
      break;
    case 'rotateKick':
      playClip(bus, 'rotatekick', { volume: 0.66 * vol, pan });
      break;
    case 'spin':
      playClip(bus, 'spin_0', { volume: 0.78 * vol, reverb: 0.12, pan });
      break;
    case 'hold':
      playClip(bus, 'hold', { volume: 0.64 * vol, pan: -0.2 });
      break;
    case 'hardDrop':
      playClip(bus, 'harddrop', { volume: 0.8 * vol, pan });
      break;
    case 'lock':
      playClip(bus, 'lock', { volume: 0.66 * vol, pan });
      break;
    case 'clear':
    case 'specialClear': {
      const primaryClip = isSpin
        ? (`spin_${Math.min(3, lines)}` as const)
        : (`clear_${Math.max(1, Math.min(4, lines))}` as const);
      playClip(bus, primaryClip, { volume: 0.84 * vol, reverb: 0.14, pan });
      if (combo >= 1) {
        const renClip = combo >= 12 ? 'ren_mega' : `ren_${combo}`;
        playClip(bus, renClip, { volume: 0.72 * vol, delaySec: 0.025, reverb: 0.14 });
      }
      if (b2b >= 1) {
        playClip(bus, 'b2b', {
          volume: 0.62 * vol,
          rate: 1 + Math.min(0.28, (b2b - 1) * 0.04),
          delaySec: 0.035,
          reverb: 0.16,
        });
      }
      break;
    }
    case 'allClear': {
      const baseClip = isSpin
        ? (`spin_${Math.min(3, lines)}` as const)
        : (`clear_${Math.max(1, Math.min(4, lines))}` as const);
      playClip(bus, baseClip, { volume: 0.76 * vol, reverb: 0.16 });
      playClip(bus, 'pc', { volume: 0.88 * vol, delaySec: 0.03, reverb: 0.24 });
      break;
    }
    case 'gameover':
      playClip(bus, 'gameover', { volume: 0.8 * vol, reverb: 0.2 });
      break;
  }
}

export function previewSoundPack(pack: SoundPackId, volume: number): void {
  preloadSoundPack(pack);
  const bus = getBus();
  if (!bus) return;

  const fire = () => {
    playTetrisSfx('rotate', { pack, volume, pieceX: 3.5 });
    playTetrisSfx('hardDrop', { pack, volume, pieceX: 4.5 });
    window.setTimeout(() => {
      playTetrisSfx('clear', { pack, volume, lines: 2, combo: 1, pieceX: 4.5 });
    }, 130);
    window.setTimeout(() => {
      playTetrisSfx('specialClear', {
        pack,
        volume,
        lines: 2,
        isSpin: true,
        combo: 2,
        b2b: 2,
        pieceX: 5,
      });
    }, 320);
  };

  if (pack !== 'techmino') {
    fire();
    return;
  }

  const needed = ['rotate', 'harddrop', 'clear_2', 'spin_2', 'b2b'];
  void Promise.all(needed.map((clip) => loadClip(bus.ctx, clip))).then(fire);
}
