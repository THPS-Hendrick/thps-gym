// Shared Web Audio Metronome & Web Speech Voice Engine
// Used by both the Periodized Strength Plan and Fun Workouts (e.g. Sydney)

export class AudioMetronome {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  beep(freq = 660, duration = 0.08, type = "sine", volume = 0.35) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPrepTick() { this.beep(440, 0.07, "triangle", 0.3); }
  playGoChime() { this.beep(880, 0.16, "sine", 0.45); }
  playSubBeat() { this.beep(520, 0.05, "triangle", 0.2); }
  playRepComplete() { this.beep(784, 0.12, "sine", 0.42); }

  playSetComplete() {
    this.beep(660, 0.1, "sine", 0.35);
    setTimeout(() => this.beep(990, 0.18, "sine", 0.4), 120);
  }

  playWorkoutComplete() {
    this.beep(523.25, 0.12, "sine", 0.35);
    setTimeout(() => this.beep(659.25, 0.12, "sine", 0.35), 130);
    setTimeout(() => this.beep(783.99, 0.22, "sine", 0.45), 260);
  }

  cancelSpeech() {
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  speak(text, rate = 1.08, pitch = 1.0) {
    if (!this.enabled) return;
    if (!("speechSynthesis" in window)) {
      this.playRepComplete();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = "en-AU";
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      this.playRepComplete();
    }
  }

  speakRep(currentRep, totalReps, isLastSet = false) {
    if (isLastSet) {
      const remaining = totalReps - currentRep + 1;
      if (remaining === 4) {
        this.speak("4 more, you've got this", 1.15, 1.05);
        return;
      }
      if (remaining === 3) {
        this.speak("3 more", 1.12, 1.05);
        return;
      }
      if (remaining === 2) {
        this.speak("2 more", 1.12, 1.08);
        return;
      }
      if (remaining === 1) {
        this.speak("Last one", 1.1, 1.12);
        return;
      }
    }
    this.speak(String(currentRep), 1.12, 1.0);
  }
}

export const audio = new AudioMetronome();
