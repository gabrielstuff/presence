import assert from 'node:assert/strict';
import test from 'node:test';
import { createScore } from '../src/composables/score.ts';

const settings = { solo: 18, group: 6, crowd: 3, speed: 10, mix: 'alternate', restart: true } as const;

await test('solo and group reach the same speed at different times, capped at the crowd threshold', () => {
  for (const [count, duration] of [
    [1, 18000],
    [2, 9000],
    [3, 6000],
    [12, 6000],
  ]) {
    const score = createScore(assert.fail);
    assert.equal(score.tick(0, true, count, settings), 0.1);
    assert.equal(score.tick(duration / 2, true, count, settings), 0.55);
    assert.equal(score.tick(duration, true, count, settings), 1);
    assert.equal(score.tick(duration * 2, true, count, settings), 1);
  }
});

await test('joining, brief misses and leaving preserve continuity, a new visit starts slowly', () => {
  const score = createScore(assert.fail);
  score.tick(0, true, 1, settings);
  assert.equal(score.tick(9000, true, 3, settings), 0.55);
  const before = score.tick(10000, true, 0, settings);
  assert.ok(before > 0.55 && before < 1);
  assert.equal(score.tick(10500, true, 3, settings), before);
  assert.equal(score.tick(13000, true, 3, settings), 1);
  assert.equal(score.tick(14000, false, 0, settings), 1);
  assert.equal(score.tick(20000, true, 3, settings), 0.1);
  score.stop();
  assert.equal(score.tick(40000, true, 1, settings), 0.1);
});

await test('voice alternates with layered bass, resumes independently and respects mute and stop', async t => {
  const media: Audio[] = [];
  class Audio {
    src: string;
    paused = true;
    currentTime = 0;
    level = { value: 0 };
    constructor(url: string) {
      this.src = url;
      media.push(this);
    }
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    removeAttribute() {}
    load() {}
  }
  class AudioContext {
    resume() {
      return Promise.resolve();
    }
    createGain() {
      const gain = {
        value: 0,
        setTargetAtTime(v: number) {
          this.value = v;
        },
        cancelScheduledValues() {},
      };
      return { gain, connect() {}, disconnect() {} };
    }
    createMediaElementSource(track: Audio) {
      return {
        connect(node: { gain: { value: number } }) {
          track.level = node.gain;
        },
        disconnect() {},
      };
    }
  }
  const original = { Audio: globalThis.Audio, AudioContext: globalThis.AudioContext };
  Object.assign(globalThis, { Audio, AudioContext });
  t.after(() => Object.assign(globalThis, original));
  const errors: string[] = [];
  const score = createScore(message => errors.push(message));
  score.setFiles('voice', [new File([], 'voice.wav')]);
  score.setFiles('bass', [new File([], 'first.wav'), new File([], 'second.wav')]);
  const [voice, first, second] = media;
  score.tick(0, true, 1, settings);
  assert.ok(media.every(m => m.paused));
  score.unlock();
  assert.ok(media.every(m => m.paused));
  score.tick(100, true, 1, settings);
  assert.equal(voice.paused, false);
  assert.equal(first.paused, true);
  voice.currentTime = 3;
  score.tick(3000, false, 0, settings);
  assert.equal(voice.paused, true);
  score.tick(4000, true, 1, settings);
  assert.ok(first.level.value > 0);
  assert.equal(second.level.value, 0);
  score.tick(13000, true, 1, settings);
  assert.ok(second.level.value > 0);
  score.mute(true);
  assert.ok(media.every(m => m.paused));
  score.mute(false);
  assert.equal(first.paused, false);
  score.stop();
  assert.ok(media.every(m => m.paused));
  score.tick(14000, true, 1, { ...settings, restart: false });
  assert.equal(voice.currentTime, 3);
  score.stop();
  score.tick(15000, true, 1, { ...settings, mix: 'voice' });
  assert.equal(voice.currentTime, 0);
  assert.deepEqual(errors, []);
  score.stop();
  voice.play = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  score.tick(16000, true, 1, { ...settings, mix: 'voice' });
  await Promise.resolve();
  assert.match(errors[0], /Son bloqué/);
  score.setFiles('voice', []);
  score.setFiles('bass', []);
});
