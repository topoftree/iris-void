// The score is shared by the renderer, the synthesizer, and the input judge.
// All times are in seconds on the transport. A frame drop cannot move a beat.
(function (root) {
  'use strict';
  const straight = Array(12).fill(2);
  const syncopated = [2, 2, 1.5, 1.5, 1, 2, 2, 1.5, 1.5, 1, 2, 2];
  const scenes = [
    { name: '初醒', bpm: 96, gaps: straight, hue: 186, window: .235, perfect: .095 },
    { name: '棱镜', bpm: 108, gaps: straight, hue: 305, window: .212, perfect: .088 },
    { name: '逆流', bpm: 114, gaps: straight, hue: 34, window: .204, perfect: .083 },
    { name: '裂变', bpm: 120, gaps: syncopated, hue: 155, window: .185, perfect: .079 },
    { name: '归一', bpm: 132, gaps: syncopated, hue: 254, window: .172, perfect: .075 }
  ];
  const notes = [];
  let time = 0;
  for (const [s, scene] of scenes.entries()) {
    scene.start = time;
    scene.beat = 60 / scene.bpm;
    let count = 0;
    // Two extra beats in the opening give the player a count-in.
    if (!s) count += 2;
    scene.gaps.forEach((gap, i) => {
      count += gap;
      const at = scene.start + count * scene.beat;
      const reverse = s === 2 || (s === 4 && i >= 4 && i < 8);
      notes.push({ at, gap: gap * scene.beat, scene: s, index: i, reverse });
    });
    scene.end = time = scene.start + count * scene.beat;
  }

  const MAX_LIFE = 5;
  class Round {
    constructor() {
      this.next = this.score = this.combo = this.maxCombo = this.perfect = this.good = 0;
      this.life = MAX_LIFE;
      this.end = null;
      this.last = null;
    }
    get note() { return notes[this.next]; }
    get scene() { return scenes[this.note?.scene ?? scenes.length - 1]; }
    judge(type, now) {
      const note = this.note;
      const diff = now - note.at;
      let bonus = 0;
      let restore = false;
      if (type === 'miss') {
        this.combo = 0;
        this.life--;
      } else {
        this[type]++;
        this.combo++;
        this.maxCombo = Math.max(this.combo, this.maxCombo);
        bonus = (type === 'perfect' ? 1000 : 500) + 50 * Math.min(this.combo - 1, 20);
        this.score += bonus;
        if (this.combo % 8 === 0 && this.life < MAX_LIFE) {
          this.life++;
          restore = true;
        }
      }
      this.next++;
      if (!this.life || !this.note) this.end = this.life ? 'clear' : 'lost';
      return this.last = { type, note, diff, time: now, bonus, restore };
    }
    advance(now) {
      let result = null;
      while (!this.end && now > this.note.at + this.scene.window) {
        result = this.judge('miss', this.note.at + this.scene.window);
      }
      return result;
    }
    tap(now) {
      if (this.end) return null;
      const late = this.advance(now);
      if (late || this.end) return late;
      const offset = this.note.at - now;
      // Ignore taps before the first ring arrives and accidental double taps.
      if (offset > this.note.gap * .78 || now - (this.last?.time ?? -1) < .13) return null;
      if (offset > this.scene.window) return this.judge('miss', now);
      return this.judge(Math.abs(offset) <= this.scene.perfect ? 'perfect' : 'good', now);
    }
  }
  const score = { scenes, notes, duration: time, Round, MAX_LIFE };
  if (typeof module !== 'undefined') module.exports = score;
  else root.IrisScore = score;
})(globalThis);
