(function (root) {
  class VoiceMotion {
    constructor() { this.envelope = 0; this.speaking = false; this.hold = 0; }
    update(rms, settings, dt = 1 / 60) {
      dt = Math.max(0, Math.min(0.1, dt));
      const level = Math.max(0, Math.min(1, Number.isFinite(rms) ? rms : 0));
      const target = Math.max(0, Math.min(1, (level - settings.threshold) * settings.gain * 5));
      const speed = target > this.envelope ? 25 : 10;
      this.envelope += (target - this.envelope) * (1 - Math.exp(-dt * speed));
      if (level > settings.threshold) this.hold = 0.12;
      else this.hold = Math.max(0, this.hold - dt);
      this.speaking = this.hold > 0 && this.envelope > 0.015;
      return { open: this.speaking, amount: this.envelope };
    }
  }
  if (typeof module !== 'undefined') module.exports = VoiceMotion;
  else root.VoiceMotion = VoiceMotion;
})(globalThis);
