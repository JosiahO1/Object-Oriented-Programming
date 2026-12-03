"use strict";

const SOUND_WAVE = 2 * Math.PI;
const BOIL_BUBBLES = [[0, 175], [.08, 235], [.20, 145], [.27, 208], [.41, 255], [.53, 190]];

function soundTone(time, frequency, duration, volume, sweep = 0) {
  if (time < 0 || time >= duration) return 0;
  const envelope = Math.min(time / .008, 1) * (1 - time / duration) ** 2;
  const phase = SOUND_WAVE * time * (frequency + sweep * time / 2);
  return Math.sin(phase) * envelope * volume;
}

const KITCHEN_SOUNDS = {
  boil: [.72, (time, noise) => {
    let sample = .11 * noise * Math.sin(Math.PI * time / .72);
    for (const [start, pitch] of BOIL_BUBBLES) {
      sample += soundTone(time - start, pitch, .15, .34, 660);
    }
    return sample;
  }],
  sizzle: [.77, (time, noise, lastNoise) => {
    const envelope = Math.min(time / .022, 1) * (1 - time / .77) ** 1.3;
    const crackle = Math.abs(noise) > .90 ? noise * .38 : 0;
    return ((noise - lastNoise * .85) * .19 + crackle) * envelope;
  }],
  chop: [.16, (time, noise) => {
    const impact = noise * .45 * Math.exp(-time * 54);
    return impact + soundTone(time, 188, .13, .52, -410) + soundTone(time, 830, .062, .15);
  }],
  plate: [.28, (time, noise) => {
    const splash = noise * .21 * Math.exp(-time * 25);
    return splash + soundTone(time, 275, .12, .33, -560) + soundTone(time - .018, 1175, .19, .27);
  }],
  accept: [.59, (time) =>
    soundTone(time, 523.25, .27, .40) +
    soundTone(time - .11, 659.25, .32, .38) +
    soundTone(time - .22, 783.99, .37, .39)
  ],
  reject: [.45, (time) =>
    soundTone(time, 329.63, .21, .39) +
    soundTone(time - .14, 207.65, .31, .46, -94)
  ],
};

class KitchenAudio {
  constructor() {
    this.muted = false;
    this.buffers = new Map();
    this.active = new Set();
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.context) return;
    this.master.gain.setValueAtTime(muted ? 0 : .50, this.context.currentTime);
    if (muted) {
      for (const source of this.active) source.stop();
      this.active.clear();
    }
  }

  play(name) {
    if (this.muted) return;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;

    if (!this.context) {
      try {
        this.context = new Audio();
      } catch {
        return;
      }
      this.master = this.context.createGain();
      this.master.gain.value = .50;
      this.master.connect(this.context.destination);
    }

    if (this.context.state === "suspended") this.context.resume().catch(() => {});
    const source = this.context.createBufferSource();
    source.buffer = this.buffers.get(name) ?? this.createBuffer(name);
    source.connect(this.master);
    this.active.add(source);
    source.onended = () => {
      this.active.delete(source);
      source.disconnect();
    };
    source.start();
  }

  createBuffer(name) {
    const [duration, synthesize] = KITCHEN_SOUNDS[name];
    const rate = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    let seed = 23;
    let lastNoise = 0;

    for (let index = 0; index < samples.length; index++) {
      const time = index / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 0x80000000 - 1;
      const fade = Math.min(time / .003, (duration - time) / .012, 1);
      samples[index] = fade * synthesize(time, noise, lastNoise);
      lastNoise = noise;
    }

    this.buffers.set(name, buffer);
    return buffer;
  }
}
