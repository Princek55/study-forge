/**
 * Local 45Hz Gamma Binaural Beat Audio Synthesizer (Web Audio API)
 * - Zero external APIs or network calls
 * - Left ear: 200Hz sine wave, Right ear: 245Hz sine wave => 45Hz binaural beat
 * - Strictly OFF by default until explicitly started by the user
 */
export class Binaural45HzEngine {
  private ctx: AudioContext | null = null;
  private leftOsc: OscillatorNode | null = null;
  private rightOsc: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private isPlayingState = false;
  private isMutedState = false;
  private volumeValue = 0.25;

  get isPlaying(): boolean {
    return this.isPlayingState;
  }

  get isMuted(): boolean {
    return this.isMutedState;
  }

  get volume(): number {
    return this.volumeValue;
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
  }

  start(): void {
    if (this.isPlayingState) return;
    this.ensureContext();
    const ctx = this.ctx!;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const merger = ctx.createChannelMerger(2);
    const leftGain = ctx.createGain();
    const rightGain = ctx.createGain();
    const masterGain = ctx.createGain();

    const leftOsc = ctx.createOscillator();
    leftOsc.type = 'sine';
    leftOsc.frequency.setValueAtTime(200, ctx.currentTime);

    const rightOsc = ctx.createOscillator();
    rightOsc.type = 'sine';
    rightOsc.frequency.setValueAtTime(245, ctx.currentTime);

    leftGain.gain.setValueAtTime(0.5, ctx.currentTime);
    rightGain.gain.setValueAtTime(0.5, ctx.currentTime);

    const targetGain = this.isMutedState ? 0 : this.volumeValue * 0.28;
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.35);

    leftOsc.connect(leftGain);
    rightOsc.connect(rightGain);
    leftGain.connect(merger, 0, 0);
    rightGain.connect(merger, 0, 1);
    merger.connect(masterGain);
    masterGain.connect(ctx.destination);

    leftOsc.start();
    rightOsc.start();

    this.leftOsc = leftOsc;
    this.rightOsc = rightOsc;
    this.masterGain = masterGain;
    this.isPlayingState = true;
  }

  pause(): void {
    if (!this.isPlayingState || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const left = this.leftOsc;
    const right = this.rightOsc;
    const gain = this.masterGain;

    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.18);

    setTimeout(() => {
      try {
        left?.stop();
        right?.stop();
        left?.disconnect();
        right?.disconnect();
        gain.disconnect();
      } catch {
        // already stopped
      }
    }, 200);

    this.leftOsc = null;
    this.rightOsc = null;
    this.masterGain = null;
    this.isPlayingState = false;
  }

  setMuted(muted: boolean): void {
    this.isMutedState = muted;
    this.applyVolume();
  }

  setVolume(vol: number): void {
    this.volumeValue = Math.max(0, Math.min(1, vol));
    if (this.volumeValue > 0 && this.isMutedState) {
      this.isMutedState = false;
    }
    this.applyVolume();
  }

  private applyVolume(): void {
    if (!this.ctx || !this.masterGain || !this.isPlayingState) return;
    const target = this.isMutedState ? 0 : this.volumeValue * 0.28;
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  dispose(): void {
    this.pause();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const sharedBinauralEngine = new Binaural45HzEngine();
