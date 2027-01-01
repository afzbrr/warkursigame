// Audio engine for WAR KURSI GAME
// Removed crossOrigin='anonymous' (which caused iTunes preview CDN to fail/mute playback).
// Unlocks both HTML5 <audio> and Web Audio API on user gesture, with automatic synth groove fallback.

class GameAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private currentUrl = '';
  private isUnlocked = false;
  private fallbackInterval: number | null = null;
  private fallbackBeatIdx = 0;
  private isMusicPlaying = false;
  private previewStopTimer: number | null = null;
  private stallTimer: number | null = null;
  private pendingMetaHandler: (() => void) | null = null;

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = true;
      el.volume = 1;
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.addEventListener('error', () => {
        if (this.isMusicPlaying) {
          this.startFallbackBeat();
        }
      });
      el.addEventListener('playing', () => {
        // Real track is audible; cancel fallback synth if running
        this.clearStallTimer();
        if (this.fallbackInterval !== null) {
          this.stopFallbackBeat();
        }
      });
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(previewUrl?: string): void {
    const ctx = this.ensureCtx();
    const el = this.ensureAudioEl();

    if (ctx && !this.isUnlocked) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    }

    if (previewUrl) {
      this.preload(previewUrl);
    }

    // Unlock HTML5 <audio> element inside direct user gesture so later server-triggered play() works.
    // CRITICAL: Never pause inside .then() if music playback has already started (fixes silent guest phones!).
    if (!this.isUnlocked && el.src && !this.isMusicPlaying) {
      const prevVol = el.volume;
      el.muted = true;
      el.play()
        .then(() => {
          el.muted = false;
          el.volume = prevVol || 1;
          if (!this.isMusicPlaying) {
            el.pause();
          }
        })
        .catch(() => {
          el.muted = false;
          el.volume = prevVol || 1;
        });
    }

    this.isUnlocked = true;
  }

  public hasUnlocked(): boolean {
    return this.isUnlocked;
  }

  public preload(url: string): void {
    if (!url) return;
    const el = this.ensureAudioEl();
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      el.src = url;
      el.load();
    }
  }

  /** Plays the selected track in a continuous loop (never auto-cuts off in lobby before START) */
  public playContinuousLoop(url: string): void {
    if (this.previewStopTimer !== null) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.isMusicPlaying = true;
    this.ensureCtx();
    this.clearStallTimer();

    if (!url) {
      this.startFallbackBeat();
      return;
    }

    if (this.fallbackInterval !== null && this.currentUrl === url) {
      return;
    }

    const el = this.ensureAudioEl();
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      el.src = url;
      el.load();
    }
    el.loop = true;
    el.muted = false;
    el.volume = 1;

    // If already playing this exact track, keep it going seamlessly without restart!
    if (!el.paused && el.currentSrc) {
      return;
    }

    const promise = el.play();
    if (promise !== undefined) {
      promise.catch(() => {
        if (this.isMusicPlaying) {
          this.startFallbackBeat();
        }
      });
    }

    this.stallTimer = window.setTimeout(() => {
      if (this.isMusicPlaying && (el.paused || el.readyState < 2)) {
        this.startFallbackBeat();
      }
    }, 1600);
  }

  /** Plays a short audible preview snippet (only used if explicitly requested) */
  public testSnippet(url: string, durationMs = 3000): void {
    this.unlock(url);
    if (durationMs <= 0) {
      this.playContinuousLoop(url);
      return;
    }
    if (this.previewStopTimer !== null) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (!url) {
      this.sfxReady();
      return;
    }
    const el = this.ensureAudioEl();
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      el.src = url;
      el.load();
    }
    el.muted = false;
    el.volume = 0.95;
    try {
      el.currentTime = 0;
    } catch {
      // ignore if metadata still loading
    }
    el.play().catch(() => {
      this.sfxReady();
    });
    this.previewStopTimer = window.setTimeout(() => {
      this.previewStopTimer = null;
      if (!this.isMusicPlaying) {
        el.pause();
      }
    }, durationMs);
  }

  public isPlaying(): boolean {
    if (this.fallbackInterval !== null) return true;
    return Boolean(this.audioEl && !this.audioEl.paused);
  }

  public playFromOffset(url: string, offsetSec: number): void {
    if (this.previewStopTimer !== null) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.isMusicPlaying = true;
    this.ensureCtx();
    this.stopFallbackBeat();
    this.clearStallTimer();

    if (!url) {
      this.startFallbackBeat();
      return;
    }

    const el = this.ensureAudioEl();
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      el.src = url;
      el.load();
    }

    el.muted = false;
    el.volume = 1;
    const safeOffset = Math.max(0, offsetSec);

    const startPlayback = () => {
      if (!this.isMusicPlaying) return;
      const dur = Number.isFinite(el.duration) && el.duration > 1 ? el.duration : 29.8;
      // Only wrap back to 0 after reaching the actual end of the clip (never mid-clip!)
      const targetTime = safeOffset < dur - 0.15 ? safeOffset : safeOffset % dur;
      try {
        if (Math.abs(el.currentTime - targetTime) > 0.35) {
          el.currentTime = targetTime;
        }
      } catch {
        // ignore seek before ready
      }

      const promise = el.play();
      if (promise !== undefined) {
        promise.catch(() => {
          if (this.isMusicPlaying) {
            this.startFallbackBeat();
          }
        });
      }

      this.clearStallTimer();
      this.stallTimer = window.setTimeout(() => {
        if (this.isMusicPlaying && (el.paused || el.readyState < 2)) {
          this.startFallbackBeat();
        }
      }, 1500);
    };

    this.clearPendingMeta();
    if (el.readyState >= 1) {
      startPlayback();
    } else {
      const onMeta = () => {
        this.clearPendingMeta();
        startPlayback();
      };
      this.pendingMetaHandler = onMeta;
      el.addEventListener('loadedmetadata', onMeta);
      // Only play immediately when starting at 0:00; when resuming mid-clip wait for metadata so it never restarts from beginning
      if (safeOffset < 0.25) {
        el.play().catch(() => {});
      }
      this.clearStallTimer();
      this.stallTimer = window.setTimeout(() => {
        if (this.isMusicPlaying && el.paused) {
          this.startFallbackBeat();
        }
      }, 2200);
    }
  }

  private clearPendingMeta(): void {
    if (this.pendingMetaHandler && this.audioEl) {
      this.audioEl.removeEventListener('loadedmetadata', this.pendingMetaHandler);
      this.pendingMetaHandler = null;
    }
  }

  public pause(): void {
    this.isMusicPlaying = false;
    this.clearPendingMeta();
    this.clearStallTimer();
    if (this.previewStopTimer !== null) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.stopFallbackBeat();
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private clearStallTimer(): void {
    if (this.stallTimer !== null) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
  }

  private startFallbackBeat(): void {
    if (this.fallbackInterval !== null) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    this.fallbackInterval = window.setInterval(() => {
      if (!this.isMusicPlaying || !this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      const freq = notes[this.fallbackBeatIdx % notes.length];
      this.fallbackBeatIdx++;

      if (this.fallbackBeatIdx % 2 === 1) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(150, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kGain.gain.setValueAtTime(0.32, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kGain);
        kGain.connect(this.ctx.destination);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }, 220);
  }

  private stopFallbackBeat(): void {
    if (this.fallbackInterval !== null) {
      clearInterval(this.fallbackInterval);
      this.fallbackInterval = null;
    }
  }

  public sfxReady(): void {
    this.ensureCtx();
    this.tone(523.25, 0.08, 'triangle', 0.22, 0);
    this.tone(659.25, 0.08, 'triangle', 0.22, 0.08);
    this.tone(783.99, 0.18, 'triangle', 0.24, 0.16);
  }

  public sfxStopBuzzer(): void {
    this.ensureCtx();
    this.tone(880, 0.12, 'sawtooth', 0.22, 0);
    this.tone(587.33, 0.24, 'sawtooth', 0.22, 0.09);
  }

  public sfxChairGrab(): void {
    this.ensureCtx();
    this.tone(587.33, 0.07, 'square', 0.16, 0);
    this.tone(880, 0.16, 'triangle', 0.24, 0.06);
  }

  public sfxEarlyTap(): void {
    this.ensureCtx();
    this.tone(180, 0.12, 'sawtooth', 0.24, 0);
    this.tone(140, 0.18, 'sawtooth', 0.24, 0.09);
  }

  public sfxEliminated(): void {
    this.ensureCtx();
    this.tone(330, 0.16, 'sawtooth', 0.2, 0);
    this.tone(261.63, 0.18, 'sawtooth', 0.2, 0.14);
    this.tone(196, 0.34, 'sawtooth', 0.22, 0.28);
  }

  public sfxWinnerFanfare(): void {
    this.ensureCtx();
    // Bright game-show trumpet fanfare
    this.tone(523.25, 0.14, 'sawtooth', 0.14, 0.0);
    this.tone(659.25, 0.14, 'sawtooth', 0.14, 0.11);
    this.tone(783.99, 0.16, 'sawtooth', 0.16, 0.22);
    this.tone(1046.5, 0.62, 'sawtooth', 0.18, 0.36);
    // Warm brass octave reinforcement
    this.tone(523.25, 0.62, 'triangle', 0.2, 0.36);
    this.tone(783.99, 0.62, 'triangle', 0.18, 0.36);

    // Crowd cheer / applause filtered noise burst
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const sampleRate = this.ctx.sampleRate;
    const duration = 1.15;
    const buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.75;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime + 0.34;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay: number
  ): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}

export const gameAudio = new GameAudioEngine();
