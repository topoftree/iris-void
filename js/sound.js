// A small, sample-free stereo synth. Schedule on the Web Audio clock, including
// little reverse swells that end exactly on the playable notes.
(function () {
  'use strict';
  const { scenes, notes } = IrisScore;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const roots = [38, 34, 41, 36, 38, 34, 36, 33];
  const harmony = [
    [0, 7, 12, 15, 19, 26], [0, 7, 12, 16, 19, 26],
    [0, 7, 12, 16, 19, 26], [0, 7, 12, 16, 19, 26]
  ];
  const phrases = [
    [0, 7, 10, 12, 7, 5, 3, 0, 2, 3, 7, 10],
    [12, 10, 7, 3, 5, 7, 12, 17, 15, 12, 10, 7],
    [17, 15, 12, 10, 7, 5, 3, 0, -2, 0, 5, 7],
    [0, 7, 12, 15, 17, 10, 7, 12, 19, 17, 12, 7],
    [12, 17, 19, 22, 24, 19, 17, 12, 10, 7, 3, 0]
  ];
  const events = [];
  scenes.forEach((scene, phase) => {
    const step = scene.beat / 4;
    const length = Math.round((scene.end - scene.start) / step);
    for (let i = 0; i < length; i++) {
      events.push({ at: scene.start + i * step, phase, i, step });
    }
  });
  notes.forEach(note => events.push({ at: note.at - .23, note }));
  events.sort((a, b) => a.at - b.at);

  class Soundtrack {
    constructor() {
      this.ctx = null;
      this.volume = .58;
      this.frozen = 0;
      this.playing = false;
      this.index = 0;
    }
    unlock() {
      if (!this.ctx) {
        try {
          const Context = window.AudioContext || window.webkitAudioContext;
          const c = this.ctx = new Context({latencyHint: 'interactive'});
          this.master = c.createGain();
          this.master.gain.value = this.volume;
          const limit = c.createDynamicsCompressor();
          limit.threshold.value = -12;
          limit.knee.value = 8;
          limit.ratio.value = 5;
          limit.attack.value = .004;
          limit.release.value = .16;
          this.master.connect(limit).connect(c.destination);
          this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
          const data = this.noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        } catch {
          this.ctx = null;
          return;
        }
      }
      this.ctx.resume().catch(() => {});
    }
    setVolume(value) {
      this.volume = value;
      if (this.ctx) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, .018);
    }
    get clock() { return this.ctx ? this.ctx.currentTime : performance.now() / 1000; }
    get time() { return this.playing ? this.clock - this.origin : this.frozen; }

    // Disconnect the entire previous mix on restart, including delayed notes.
    mix() {
      const c = this.ctx;
      if (!c) return;
      const old = this.bus;
      const oldEcho = this.echo;
      if (old) {
        old.gain.setTargetAtTime(0, c.currentTime, .012);
        setTimeout(() => { old.disconnect(); oldEcho.disconnect(); }, 100);
      }
      this.bus = c.createGain();
      this.bus.connect(this.master);
      const delay = this.echo = c.createDelay();
      delay.delayTime.value = .321;
      const decay = c.createGain();
      decay.gain.value = .28;
      const low = c.createBiquadFilter();
      low.frequency.value = 2400;
      delay.connect(low).connect(decay);
      decay.connect(delay);
      decay.connect(this.bus);
    }
    start() {
      this.unlock();
      this.mix();
      this.index = 0;
      this.origin = this.clock + .05;
      this.playing = true;
      this.pump();
      clearInterval(this.timer);
      this.timer = setInterval(() => this.pump(), 35);
    }
    pause() {
      if (!this.playing) return;
      this.frozen = this.time;
      this.playing = false;
      this.ctx?.suspend().catch(() => {});
    }
    resume() {
      this.origin = this.clock - this.frozen;
      this.playing = true;
      this.ctx?.resume().catch(() => {});
    }
    stop() {
      clearInterval(this.timer);
      this.frozen = this.time;
      this.playing = false;
      this.mix();
    }
    pump() {
      if (!this.playing || !this.ctx) return;
      const now = this.time;
      while (this.index < events.length && events[this.index].at <= now + .22) {
        const e = events[this.index++];
        if (e.at < now - .08) continue;
        const t = Math.max(this.ctx.currentTime, this.origin + e.at);
        if (e.note) {
          this.hiss(t, .23, .045, 2800, .21);
          this.tone(t, 'sine', 330, .24, .049, {slide:660, attack:.2});
        } else this.tick(t, e);
      }
    }
    tone(t, type, freq, len, gain, { slide, pan = 0, attack = .006, echo = false, filter = 0 } = {}) {
      const c = this.ctx;
      if (!c || !this.bus) return;
      const osc = c.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + len * .76);
      const env = c.createGain();
      env.gain.setValueAtTime(.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + attack);
      env.gain.exponentialRampToValueAtTime(.0001, t + len);
      let source = osc;
      if (filter) {
        const lp = c.createBiquadFilter();
        lp.frequency.setValueAtTime(filter, t);
        lp.frequency.exponentialRampToValueAtTime(filter * .22, t + len * .75);
        lp.Q.value = 2;
        source = source.connect(lp);
      }
      source.connect(env);
      let out = env;
      if (pan && c.createStereoPanner) {
        out = env.connect(c.createStereoPanner());
        out.pan.value = pan;
      }
      out.connect(this.bus);
      if (echo) out.connect(this.echo);
      osc.start(t);
      osc.stop(t + len + .01);
    }
    hiss(t, len, gain, freq, attack = .003) {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      const env = c.createGain();
      env.gain.setValueAtTime(.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + attack);
      env.gain.exponentialRampToValueAtTime(.0001, t + len);
      src.connect(bp).connect(env).connect(this.bus);
      src.start(t);
      src.stop(t + len);
    }
    tick(t, {phase:s, i, step}) {
      const bar = Math.floor(i / 16);
      const root = roots[bar % 8];
      const chord = harmony[bar % 4];
      const b = i % 16;
      if (b === 0) {
        for (const j of [1, 2, 3, 5]) {
          const freq = hz(root + chord[j] + 12);
          this.tone(t, 'triangle', freq, step * 20, .046, {attack:.36, slide:freq * .995, pan:j % 2 ? .55 : -.55, echo:true});
        }
        this.hiss(t, 1.1, .04, 6000, .09);
      }
      if (i % 4 === 0) {
        this.tone(t, 'sine', 146, .13, .48, {slide:47, attack:.002});
        this.tone(t + .045, 'sine', 58, .32, .37, {slide:39, attack:.033});
        this.hiss(t, .038, .09, 4500);
      }
      if (i % 8 === 4 && (s || bar > 1)) {
        this.hiss(t, .21, .14, 1700);
        this.tone(t, 'sine', 198, .135, .127, {slide:131});
      }
      if (i % 4 === 2 || (s >= 3 && i % 4 === 3)) {
        this.hiss(t, i % 2 ? .05 : .13, i % 2 ? .046 : .085, 8900);
      }
      if (i % 4 === 2 || (s && i % 4 === 3) || (s >= 3 && i % 4 === 1)) {
        const f = hz(root - (b === 15 ? 0 : 12));
        this.tone(t, 'sawtooth', f, step * 1.3, .155, {filter:320 + s * 80, attack:.009});
        this.tone(t, 'sine', f * 2, step * 1.6, .1);
      }
      if (i % 4 === 0 || (s && i % 2 === 0) || (s >= 3 && b >= 10)) {
        const scale = [2, 4, 5, 3, 4, 2, 3, 5];
        const pos = s === 2 ? 7 - (i >> 1) % 8 : (i >> 1) % 8;
        const f = hz(root + 12 + chord[scale[pos]]);
        this.tone(t, 'triangle', f, step * 2.5, .068, {echo:true, pan:.65 * Math.sin(i * 1.7)});
        if (s === 4) this.tone(t, 'sawtooth', f * .5, .29, .047, {filter:1250, pan:-.3});
      }
    }
    hit(event) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (event.type === 'miss') {
        this.tone(t, 'triangle', 158, .33, .19, {slide:61});
        return;
      }
      const {scene, index} = event.note;
      const f = hz(62 + phrases[scene][index]);
      this.tone(t, 'sine', f, 1.1, .245, {echo:true, pan:.23 * ((index % 2) * 2 - 1)});
      this.tone(t, 'triangle', f * 1.005, .42, .118);
      if (event.type === 'perfect') this.tone(t, 'sine', f * 2.002, .53, .065, {echo:true});
      if (event.restore) this.tone(t + .09, 'sine', f * 1.5, .65, .1, {echo:true});
    }
    end(clear) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (clear) {
        [38, 50, 57, 65, 69, 74, 81, 86].forEach((m, i) => {
          this.tone(t + i * .086, 'triangle', hz(m), 2.8, .14, {attack:.03, echo:true});
        });
      } else {
        this.tone(t, 'sine', 147, 1.55, .26, {slide:36});
        this.tone(t, 'triangle', 220, 1.6, .11, {slide:55, echo:true});
      }
    }
  }
  window.Soundtrack = Soundtrack;
})();
