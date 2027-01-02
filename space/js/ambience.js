/* ==========================================================================
   CHI — In Space · room tone (Zumthor: "the sound of a space")
   One filtered noise bed whose colour follows the room you stand in.
   Off until the visitor turns it on; created only on that click.
   ========================================================================== */

const ROOMS = {
  corridor: { f: 165, g: 0.055 },
  court: { f: 430, g: 0.050 },
  r01: { f: 255, g: 0.040 },
  l12: { f: 185, g: 0.030 },
  r02: { f: 1050, g: 0.046, breath: true },
  l23: { f: 185, g: 0.030 },
  r03: { f: 360, g: 0.038 },
  l34: { f: 150, g: 0.024 },
  r04: { f: 110, g: 0.018 },
  l45: { f: 160, g: 0.026 },
  r05: { f: 520, g: 0.036 },
  r06: { f: 255, g: 0.030 },
  r07: { f: 300, g: 0.033 },
  r08: { f: 340, g: 0.029 },
  r09: { f: 470, g: 0.030 },
  r10: { f: 300, g: 0.027 },
  r11: { f: 860, g: 0.022 },
  r12: { f: 520, g: 0.026 },
  r13: { f: 390, g: 0.024 },
  r14: { f: 262, g: 0.021 },
  r15: { f: 246, g: 0.019 },
  r16: { f: 232, g: 0.018 },
  r17: { f: 220, g: 0.017 },
  r18: { f: 208, g: 0.016 },
  r19: { f: 196, g: 0.015 },
  r20: { f: 174, g: 0.013 },
  r21: { f: 158, g: 0.011 },
  r22: { f: 146, g: 0.010 },
  r23: { f: 138, g: 0.009 },
  r24: { f: 132, g: 0.008 },
  r25: { f: 120, g: 0.0075 },
  r26: { f: 108, g: 0.007 },
  r27: { f: 96, g: 0.0065 },
  r28: { f: 84, g: 0.006 },
  r29: { f: 76, g: 0.0055 },
  r30: { f: 64, g: 0.005 },
  r31: { f: 56, g: 0.0045 },
  r32: { f: 60, g: 0.0048 },
  r33: { f: 48, g: 0.0044 },
  r34: { f: 68, g: 0.0052 },
  r35: { f: 52, g: 0.0046 },
  r36: { f: 46, g: 0.0042 },
  r37: { f: 96, g: 0.0056 },
  r38: { f: 58, g: 0.0048 },
  r39: { f: 72, g: 0.0054 },
  r40: { f: 64, g: 0.0050 },
  r41: { f: 50, g: 0.0044 },
  r42: { f: 104, g: 0.0060 },
  r43: { f: 54, g: 0.0046 },
  r44: { f: 42, g: 0.0040 },
  r45: { f: 58, g: 0.0046 },
  r46: { f: 64, g: 0.0048 },
  r47: { f: 60, g: 0.0046 },
  r48: { f: 52, g: 0.0042 },
  r49: { f: 66, g: 0.0048 },
  r50: { f: 58, g: 0.0044 },
  r51: { f: 54, g: 0.0044 },
  r52: { f: 57, g: 0.0044 },
  r53: { f: 52, g: 0.0043 },
  r54: { f: 46, g: 0.0040 },
  r55: { f: 41, g: 0.0042 },
  r56: { f: 39, g: 0.0046 },
  r57: { f: 44, g: 0.0044 },
  r58: { f: 47, g: 0.0043 },
  r59: { f: 49, g: 0.0045 },
  r60: { f: 45, g: 0.0042 },
  r61: { f: 46, g: 0.0040 },
  r62: { f: 47, g: 0.0038 },
  r63: { f: 48, g: 0.0036 },
  r64: { f: 49, g: 0.0035 },
  r65: { f: 50, g: 0.0034 },
  r66: { f: 51, g: 0.0033 },
  r67: { f: 52, g: 0.0033 },
  r68: { f: 53, g: 0.0033 },
  r69: { f: 54, g: 0.0033 },
  r70: { f: 55, g: 0.0033 },
  r71: { f: 56, g: 0.0033 },
  r72: { f: 57, g: 0.0033 },
  r73: { f: 58, g: 0.0033 },
  r74: { f: 59, g: 0.0033 },
  r75: { f: 60, g: 0.0033 },
  r76: { f: 61, g: 0.0033 },
  r77: { f: 62, g: 0.0033 },
  r78: { f: 63, g: 0.0033 },
  r79: { f: 64, g: 0.0033 },
  r80: { f: 65, g: 0.0033 },
  r81: { f: 66, g: 0.0033 },
  r82: { f: 67, g: 0.0033 },
  r83: { f: 68, g: 0.0033 },
  r84: { f: 69, g: 0.0033 },
  r85: { f: 70, g: 0.0033 },
  r86: { f: 71, g: 0.0033 },
  r87: { f: 72, g: 0.0033 },
  r88: { f: 73, g: 0.0033 },
  r89: { f: 74, g: 0.0033 },
  r90: { f: 75, g: 0.0033 },
  r91: { f: 76, g: 0.0033 },
  r92: { f: 77, g: 0.0033 },
  r93: { f: 78, g: 0.0033 },
  r94: { f: 79, g: 0.0033 },
  r95: { f: 80, g: 0.0033 },
  r96: { f: 81, g: 0.0033 },
  r97: { f: 82, g: 0.0033 },
  r98: { f: 83, g: 0.0033 },
  r99: { f: 84, g: 0.0033 },
  r100: { f: 85, g: 0.0033 },
  r101: { f: 86, g: 0.0033 },
  r102: { f: 87, g: 0.0033 },
  r103: { f: 88, g: 0.0033 },
  r104: { f: 89, g: 0.0033 },
  r105: { f: 90, g: 0.0033 },
  r106: { f: 91, g: 0.0033 },
  r107: { f: 92, g: 0.0032 },
  r108: { f: 93, g: 0.0033 },
  r109: { f: 94, g: 0.0034 },
  r110: { f: 95, g: 0.0035 },
  r111: { f: 96, g: 0.0036 },
  r112: { f: 97, g: 0.0037 },
  r113: { f: 98, g: 0.0038 },
  r114: { f: 99, g: 0.0039 },
  r115: { f: 100, g: 0.0040 },
};

export class Ambience {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.zone = "corridor";
    this.nodes = null;
  }

  async enable() {
    try {
      if (!this.ctx) this._build();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.on = true;
      this._applyCurrent(0.4);
      return true;
    } catch (e) {
      this.on = false;
      return false;
    }
  }

  disable() {
    this.on = false;
    if (this.nodes) {
      try {
        this.nodes.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
        this.ctx.suspend();
      } catch (e) {}
    }
  }

  setZone(zone) {
    if (zone === this.zone) return;
    this.zone = zone;
    if (this.on) this._applyCurrent(0.5);
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    this.ctx = ctx;

    // 4 s of brown-ish noise, looped
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    // fade the loop seam a little
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] *= k;
      d[len - 1 - i] *= k;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 170;
    lp.Q.value = 0.4;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 45;

    const master = ctx.createGain();
    master.gain.value = 0;

    src.connect(hp); hp.connect(lp); lp.connect(master); master.connect(ctx.destination);
    src.start();

    this.nodes = { src, lp, hp, master };
  }

  _applyCurrent(tc = 0.5) {
    const r = ROOMS[this.zone] || ROOMS.corridor;
    const t = this.ctx.currentTime;
    this.nodes.lp.frequency.setTargetAtTime(r.f, t, tc * 0.5);
    this.nodes.master.gain.setTargetAtTime(r.g, t, tc * 0.4);
  }

  // called each frame so room 02 can breathe very slowly
  tick(time) {
    if (!this.on || !this.nodes) return;
    const r = ROOMS[this.zone] || ROOMS.corridor;
    const g = r.breath ? r.g * (0.72 + 0.28 * Math.sin(time * 0.55)) : r.g;
    this.nodes.master.gain.value += (g - this.nodes.master.gain.value) * 0.05;
  }
}
