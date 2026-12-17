//sounds
export const SOUNDS = {
  holidayBells: '/sounds/holiday-bells.wav',
  cardPull: '/sounds/card-pull.mp3',
  deal: '/sounds/deal.mp3',
  timeOver: '/sounds/time-over.wav',
  uno: '/sounds/uno.mp3',
  red: '/sounds/red.mp3',
  yellow: '/sounds/yellow.mp3',
  green: '/sounds/green.mp3',
  blue: '/sounds/blue.mp3',
  nice: '/sounds/nice.mp3',
  notBad: '/sounds/notbad.mp3',
  ohNo: '/sounds/ohno.mp3',
  hurryUp: '/sounds/hurryup.mp3',
  skip: '/sounds/skip.mp3',
  drawTwo: '/sounds/brought2.mp3',
  drawFour: '/sounds/brought4.mp3',
  bgMusic: '/sounds/bgmusic.mp3',
} as const;

export type SoundName = keyof typeof SOUNDS;

export const playSound = (name: SoundName, volume = 1): void => {
  if (typeof window === 'undefined') return;
  const audio = new Audio(SOUNDS[name]);
  audio.volume = volume;
  void audio.play().catch(() => {});
};

export const loopSound = (name: SoundName, volume = 1): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const audio = new Audio(SOUNDS[name]);
  audio.loop = true;
  audio.volume = volume;
  void audio.play().catch(() => {});
  return () => {
    audio.pause();
    audio.currentTime = 0;
  };
};

let audioCtx: AudioContext | null = null;

/**
 * Clock "tick", synthesized with Web Audio (no file): a short, bright noise
 * click over a tiny wooden knock. `accent` gives a higher "tock" for the
 * last second.
 */
export const playTick = (volume = 1, accent = false): void => {
  if (typeof window === 'undefined') return;
  audioCtx ??= new AudioContext();
  const ctx = audioCtx;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  const t = ctx.currentTime;

  // Click: 30 ms of noise through a band-pass, fast decay.
  const len = Math.floor(ctx.sampleRate * 0.03);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = accent ? 4200 : 3200;
  band.Q.value = 4;
  const clickGain = ctx.createGain();
  clickGain.gain.value = 0.9 * volume;
  noise.connect(band).connect(clickGain).connect(ctx.destination);
  noise.start(t);

  // Body: short sine knock under the click.
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(accent ? 1400 : 1000, t);
  osc.frequency.exponentialRampToValueAtTime(accent ? 900 : 600, t + 0.05);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.35 * volume, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  osc.connect(bodyGain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.07);
};
