/** 全本地 WebAudio 音效与雨声/午后电台氛围，不依赖音频文件。 */

export type SfxName =
  | 'click' | 'open' | 'flip' | 'scan' | 'coin' | 'success' | 'upgrade' | 'error'
  | 'step' | 'mop' | 'bell' | 'dayend' | 'live' | 'ad';

export interface SoundService {
  init(): void;
  resume(): void;
  applyMute(enabled: boolean): void;
  sfx(name: SfxName): void;
  tone(freq: number, dur?: number, type?: OscillatorType, vol?: number, delay?: number, slide?: number): void;
  noise(dur?: number, vol?: number, freq?: number): void;
}

export function createSoundService(soundEnabled: () => boolean): SoundService {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let rainGain: GainNode | null = null;
  let padTimer: number | null = null;
  let tried = false;

  function resume(): void {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq: number, dur = 0.12, type: OscillatorType = 'triangle', vol = 0.045, delay = 0, slide = 0): void {
    if (!ctx || !soundEnabled()) return;
    try {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master!);
      o.start(t); o.stop(t + dur + 0.03);
    } catch { /* 音频节点失败不影响游戏 */ }
  }

  function noise(dur = 0.1, vol = 0.035, freq = 1200): void {
    if (!ctx || !soundEnabled()) return;
    try {
      const t = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * Math.max(0.05, dur));
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = ctx.createBufferSource(); s.buffer = b;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master!);
      s.start(t);
    } catch { /* ignore */ }
  }

  function init(): void {
    if (ctx) { resume(); return; }
    if (tried) return;
    tried = true;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = soundEnabled() ? 0.85 : 0; master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1500; filt.Q.value = 0.35;
      rainGain = ctx.createGain(); rainGain.gain.value = 0.055;
      src.connect(filt).connect(rainGain).connect(master); src.start();
      const chords = [
        [130.81, 196.0, 246.94, 329.63], [110.0, 164.81, 220.0, 261.63],
        [87.31, 130.81, 174.61, 220.0], [98.0, 146.83, 196.0, 246.94],
      ];
      let chordIndex = 0;
      const playChord = () => {
        if (!ctx || !soundEnabled()) return;
        const t = ctx.currentTime + 0.05;
        const chord = chords[chordIndex++ % chords.length];
        chord.forEach((f, n) => {
          const o = ctx.createOscillator(); const g = ctx.createGain();
          o.type = n === 0 ? 'sine' : 'triangle'; o.frequency.value = f;
          const peak = n === 3 ? 0.011 : 0.018;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.9);
          g.gain.setValueAtTime(peak, t + 3.0); g.gain.linearRampToValueAtTime(0, t + 4.6);
          o.connect(g).connect(master!); o.start(t); o.stop(t + 4.8);
        });
      };
      padTimer = window.setInterval(playChord, 4600);
      window.setTimeout(playChord, 700);
      resume();
    } catch { ctx = null; }
  }

  function applyMute(enabled: boolean): void {
    if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.85 : 0, ctx.currentTime, 0.04);
    if (enabled) resume();
  }

  function sfx(name: SfxName): void {
    if (!ctx) return;
    switch (name) {
      case 'click': tone(520, 0.045, 'triangle', 0.022); break;
      case 'open': noise(0.07, 0.03, 1000); tone(392, 0.08, 'triangle', 0.025, 0.01); break;
      case 'flip': noise(0.05, 0.025, 2100); break;
      case 'scan': tone(1000, 0.065, 'square', 0.018); tone(1480, 0.1, 'sine', 0.03, 0.055); break;
      case 'coin': tone(1150, 0.085, 'triangle', 0.04); tone(1540, 0.16, 'triangle', 0.03, 0.07); break;
      case 'success': [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.22, 'triangle', 0.04, i * 0.085)); break;
      case 'upgrade': [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.3, 'triangle', 0.04, i * 0.1)); noise(0.4, 0.025, 2600); break;
      case 'error': tone(185, 0.13, 'sine', 0.035, 0, 135); break;
      case 'step': noise(0.42, 0.022, 1000); tone(440, 0.1, 'sine', 0.02, 0.02); break;
      case 'mop': noise(0.2, 0.035, 550); break;
      case 'bell': tone(1320, 0.5, 'sine', 0.035); tone(1760, 0.55, 'sine', 0.025, 0.04); break;
      case 'dayend': [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.45, 'sine', 0.035, i * 0.13)); break;
      case 'live': tone(660, 0.14, 'triangle', 0.035); tone(990, 0.18, 'triangle', 0.035, 0.12); break;
      case 'ad': tone(523, 0.12, 'triangle', 0.03); tone(659, 0.12, 'triangle', 0.03, 0.1); tone(784, 0.22, 'triangle', 0.035, 0.2); break;
      default: tone(520, 0.05, 'triangle', 0.02);
    }
  }

  return { init, resume, applyMute, sfx, tone, noise };
}
