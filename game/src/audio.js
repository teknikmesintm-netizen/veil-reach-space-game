window.Veil = window.Veil || {};

(function (Veil) {
  'use strict';

  Veil.Audio = {
    ctx: null,
    muted: false,

    ensure: function () {
      if (this.muted) return null;
      try {
        if (!this.ctx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return null;
          this.ctx = new Ctx();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return this.ctx;
      } catch (e) {
        return null;
      }
    },

    tone: function (freq, dur, type, vol, delay) {
      if (this.muted || !this.ctx) return;
      try {
        const ctx = this.ctx;
        const start = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, start);

        const peak = vol !== undefined ? vol : 0.08;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.05);
      } catch (e) {}
    },

    scan: function () {
      this.ensure();
      this.tone(520, 0.12, 'sine', 0.08, 0);
      this.tone(780, 0.15, 'sine', 0.08, 0.09);
    },

    dock: function () {
      this.ensure();
      this.tone(330, 0.12, 'triangle', 0.08, 0);
      this.tone(495, 0.18, 'triangle', 0.08, 0.1);
    },

    surveyDone: function () {
      this.ensure();
      this.tone(440, 0.12, 'sine', 0.08, 0);
      this.tone(554, 0.12, 'sine', 0.08, 0.09);
      this.tone(659, 0.12, 'sine', 0.08, 0.18);
    },

    alarm: function () {
      this.ensure();
      this.tone(180, 0.15, 'square', 0.05, 0);
      this.tone(180, 0.15, 'square', 0.05, 0.12);
    },

    click: function () {
      this.ensure();
      this.tone(880, 0.05, 'sine', 0.05, 0);
    },

    setMuted: function (m) {
      this.muted = !!m;
      try {
        if (!this.ctx) return;
        if (this.muted) {
          this.ctx.suspend();
        } else {
          this.ctx.resume();
        }
      } catch (e) {}
    }
  };
})(window.Veil);
