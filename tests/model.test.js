'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const VoiceMotion = require('../web/model');
const settings = { threshold: .025, gain: 2.5 };
test('無音・環境音は待機、発声で反応し、停止後に待機へ戻る', () => {
  const model = new VoiceMotion();
  for (let i = 0; i < 60; i++) assert.equal(model.update(.01, settings).open, false);
  for (let i = 0; i < 15; i++) model.update(.1, settings);
  assert.equal(model.speaking, true);
  assert.ok(model.envelope > .5);
  for (let i = 0; i < 120; i++) model.update(0, settings);
  assert.equal(model.speaking, false);
  assert.ok(model.envelope < .001);
});
test('短い発話の切れ目を保持し、不正値でも壊れない', () => {
  const model = new VoiceMotion();
  for (let i = 0; i < 10; i++) model.update(.15, settings);
  assert.equal(model.update(0, settings).open, true);
  for (const level of [NaN, Infinity, -1, undefined, 50]) {
    const pose = model.update(level, settings);
    assert.ok(Number.isFinite(pose.amount));
    assert.ok(pose.amount >= 0 && pose.amount <= 1);
  }
});
