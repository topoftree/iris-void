const test = require('node:test');
const assert = require('node:assert/strict');
const { Round, notes, duration, MAX_LIFE } = require('../js/score.js');

test('the full chart is playable, including reverse rings', () => {
  const r = new Round();
  assert.equal(notes.length, 60);
  assert.ok(notes.some(n => n.reverse));
  assert.equal(notes.at(-1).at, duration);
  for (const note of notes) {
    assert.equal(r.note, note);
    assert.equal(r.tap(note.at).type, 'perfect');
    assert.equal(r.tap(note.at + .02), null);
  }
  assert.equal(r.life, MAX_LIFE);
  assert.equal(r.maxCombo, 60);
  assert.equal(r.score, 109500);
  assert.equal(r.end, 'clear');
});

test('empty input loses once, even after a frame stall', () => {
  const r = new Round();
  r.advance(duration + 5);
  assert.equal(r.next, MAX_LIFE);
  assert.equal(r.life, 0);
  assert.equal(r.end, 'lost');
  assert.equal(r.tap(duration + 6), null);
});

test('timing windows, recovery, and misses', () => {
  const r = new Round();
  assert.equal(r.tap(.1), null);
  assert.equal(r.tap(notes[0].at - .5).type, 'miss');
  for (let i = 1; i <= 8; i++) assert.equal(r.tap(notes[i].at + .14).type, 'good');
  assert.ok(r.last.restore);
  assert.equal(r.life, MAX_LIFE);
  assert.equal(r.advance(notes[9].at + .27).type, 'miss');
  assert.equal(r.combo, 0);
  assert.equal(r.maxCombo, 8);
});
