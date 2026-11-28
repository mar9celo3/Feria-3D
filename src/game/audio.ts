export class FeriaAudio {
  private ctx: AudioContext | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private sfxVolume = 0.75;
  private musicTimer: number | null = null;
  private musicStep = 0;

  public configure(soundEnabled: boolean, musicEnabled: boolean, sfxVolume: number) {
    this.soundEnabled = soundEnabled;
    this.musicEnabled = musicEnabled;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (!this.musicEnabled) {
      this.stopMusic();
    } else if (this.ctx && this.ctx.state === 'running' && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public unlock(fromUserGesture = false) {
    if (typeof window === 'undefined') return;
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (!fromUserGesture && activation && !activation.hasBeenActive) {
      return;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && this.musicTimer === null && this.ctx && this.ctx.state === 'running') {
      this.startMusicLoop();
    }
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose() {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.2,
    slideTo?: number,
    delay = 0,
  ) {
    if (!this.soundEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    const peak = Math.max(0.001, volume * this.sfxVolume);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPickup() {
    const jitter = 0.94 + Math.random() * 0.14;
    this.playTone(440 * jitter, 0.09, 'triangle', 0.22, 660 * jitter);
  }

  public playRestock() {
    const jitter = 0.94 + Math.random() * 0.14;
    this.playTone(320 * jitter, 0.08, 'sine', 0.22, 480 * jitter);
    this.playTone(540 * jitter, 0.07, 'triangle', 0.15, 620 * jitter, 0.04);
  }

  public playCashRegister() {
    this.playTone(880, 0.08, 'square', 0.12, 1046);
    this.playTone(1318.5, 0.22, 'triangle', 0.22, 1568, 0.06);
    this.playTone(1760, 0.26, 'sine', 0.18, 2093, 0.11);
  }

  public playUpgrade() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.2, undefined, idx * 0.065);
    });
  }

  public playLevelUp() {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.22, undefined, idx * 0.07);
    });
  }

  public playCustomerAngry() {
    this.playTone(310, 0.16, 'sawtooth', 0.12, 185);
    this.playTone(230, 0.22, 'sawtooth', 0.1, 130, 0.12);
  }

  public playError() {
    this.playTone(220, 0.12, 'sawtooth', 0.12, 165);
  }

  public playClick() {
    this.playTone(520, 0.05, 'sine', 0.12, 620);
  }

  // Cheerful light coastal marimba/guitar arpeggio inspired by sunny Chilean street markets
  private startMusicLoop() {
    if (this.musicTimer !== null) return;
    // C major / G major / A minor / F major sunny folk cadence
    const melody = [
      523.25, 659.25, 783.99, 659.25,
      587.33, 783.99, 880.0, 783.99,
      659.25, 783.99, 1046.5, 880.0,
      698.46, 880.0, 783.99, 587.33,
    ];
    const bass = [
      261.63, 0, 196.0, 0,
      196.0, 0, 293.66, 0,
      220.0, 0, 261.63, 0,
      174.61, 0, 196.0, 0,
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.musicStep % melody.length;
      this.musicStep += 1;

      const vol = 0.045 * this.sfxVolume;
      if (vol <= 0.001) return;

      const note = melody[idx];
      if (note > 0) {
        this.playMusicNote(note, 0.16, 'triangle', vol);
      }
      const bNote = bass[idx];
      if (bNote > 0) {
        this.playMusicNote(bNote, 0.24, 'sine', vol * 0.9);
      }
    }, 310);
  }

  private playMusicNote(freq: number, duration: number, type: OscillatorType, volume: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
