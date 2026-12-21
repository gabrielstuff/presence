import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, parseConfig } from '../src/composables/config.ts';
import { MAX_POINTS, polygonError, validPolygon } from '../src/composables/geometry.ts';
import { anchors, MAX_VISITORS } from '../src/composables/presence-policy.ts';
import { openSettings } from '../src/composables/settings-storage.ts';

const decode = (value: unknown) => parseConfig(JSON.stringify(value));

await test('settings round-trip with custom zones, zero delay, ordered stems and disabled switches', () => {
  const config = defaults('installation');
  config.crowd = 7;
  config.wait = [
    [0, 0],
    [0.25, 0],
    [0, 1],
  ];
  config.settings = { ...config.settings, pause: 0, speed: 20, restart: false, loop: false, mix: 'both' };
  config.settings.fit = 'contain';
  config.media = { film: ['Marche.mp4'], voice: ['Mélodie.wav'], bass: ['B.wav', 'A.wav'] };
  assert.deepEqual(decode(config), config);
  assert.deepEqual(decode(defaults('facing')), defaults('facing'));
});

await test('new settings and version 1 files without a framing choice fill the screen', () => {
  const config = defaults('both');
  assert.equal(config.settings.fit, 'cover');
  assert.equal(decode({ ...config, settings: { ...config.settings, fit: undefined } }).settings.fit, 'cover');
});

await test('version 1 files keep feet by default and round-trip every detection point', () => {
  const config = defaults('installation');
  assert.equal(config.settings.anchor, 'feet');
  assert.deepEqual(decode({ ...config, settings: { ...config.settings, anchor: undefined } }), config);
  for (const [anchor] of anchors) {
    config.settings.anchor = anchor;
    assert.deepEqual(decode(config), config);
  }
});

await test('zone stability defaults to one second in new and legacy configurations', () => {
  const config = defaults('installation');
  assert.equal(config.settings.stability, 1);
  assert.deepEqual(decode({ ...config, settings: { ...config.settings, stability: undefined } }), config);
  for (const seconds of [0, 0.1, 1.5, 5]) {
    config.settings.stability = seconds;
    assert.deepEqual(decode(config), config);
  }
});

await test('the atelier mockup exported French labels and omitted mode, angle and loop', () => {
  const workshop = {
    version: 1,
    crowd: 3,
    wait: [
      [0.17, 0.465],
      [0.313, 0.465],
      [0.235, 0.79],
      [0.062, 0.79],
    ],
    play: [
      [0.374, 0.48],
      [0.78, 0.48],
      [0.938, 0.91],
      [0.205, 0.91],
    ],
    settings: {
      solo: 18,
      group: 6,
      speed: 10,
      pause: 0.8,
      mix: 'Alterner à chaque entrée',
      restart: 'Depuis le début',
    },
    media: { film: [], voice: [], bass: [] },
  };
  const expected = { ...defaults('installation'), wait: workshop.wait, play: workshop.play };
  assert.deepEqual(decode(workshop), expected);
  workshop.settings.restart = 'Au dernier instant';
  Object.assign(workshop.settings, { solo: 180, group: 180, pause: 10 });
  for (const [label, mix] of [
    ['Superposer', 'both'],
    ['Voix seule', 'voice'],
    ['Contrebasses seules', 'bass'],
  ]) {
    workshop.settings.mix = label;
    const config = decode(workshop);
    assert.equal(config.settings.mix, mix);
    assert.equal(config.settings.restart, false);
    assert.deepEqual(decode(config), config);
  }
});

await test('invalid imports are rejected without converting strings, arrays or names into settings', () => {
  const config = defaults('installation');
  assert.throws(() => parseConfig('{"version":'));
  for (const value of [null, 1, [], 'invalid']) assert.throws(() => decode(value));
  for (const patch of [
    { version: 99 },
    { mode: 'toString' },
    { mode: ['installation'] },
    { crowd: 1 },
    { crowd: MAX_VISITORS + 1 },
    { crowd: 2.5 },
    { crowd: '3' },
    { settings: null },
    { settings: [] },
    { media: null },
    { media: [] },
    { media: { ...config.media, film: ['one.mp4', 'two.mp4'] } },
    { media: { ...config.media, bass: [42] } },
  ]) {
    assert.throws(() => decode({ ...config, ...patch }), JSON.stringify(patch));
  }
  for (const patch of [
    { solo: 6, group: 12 },
    { speed: 200 },
    { speed: null },
    { speed: '10' },
    { pause: 0.15 },
    { pause: -1 },
    { stability: -1 },
    { stability: 5.1 },
    { stability: 0.15 },
    { stability: '1' },
    { stability: null },
    { angle: '25' },
    { restart: 'false' },
    { loop: 1 },
    { fit: 'stretch' },
    { fit: null },
    { fit: ['contain'] },
    { anchor: 'toString' },
    { anchor: 'Pieds' },
    { anchor: null },
    { anchor: ['head'] },
    { mix: 'unknown' },
  ]) {
    assert.throws(
      () => decode({ ...config, settings: { ...config.settings, ...patch } }),
      JSON.stringify(patch),
    );
  }
});

await test('a concave room with a recess can be drawn in either direction', () => {
  const room = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0.7, 1],
    [0.7, 0.6],
    [0.3, 0.6],
    [0.3, 1],
    [0, 1],
  ];
  assert.ok(validPolygon(room));
  assert.ok(validPolygon([...room].reverse()));
});

await test('both imported zones reject out-of-frame, degenerate, self-touching and crossing contours', () => {
  const config = defaults('installation');
  // prettier-ignore
  const errors: [NonNullable<ReturnType<typeof polygonError>>, unknown][] = [
    ['count', [[0, 0], [1, 1]]],
    ['count', Array(MAX_POINTS + 1).fill([0, 0])],
    ['bounds', Array(3)],
    ['bounds', [[0, 0], [1.01, 0], [0, 1]]],
    ['bounds', [[0, 0], [1, null], [0, 1]]],
    ['bounds', [[0, 0], [1, 0, 2], [0, 1]]],
    ['duplicate', [[0, 0], [0, 0], [1, 0], [0, 1]]],
    ['area', [[0, 0], [0.5, 0.5], [1, 1]]],
    ['area', [[0, 0], [0.01, 0], [0.01, 0.01]]],
    ['crossing', [[0, 0], [1, 1], [1, 0], [0, 1]]],
    ['crossing', [[0, 0], [1, 0], [1, 1], [0.4, 0], [0, 1]]],
  ];
  for (const [reason, points] of errors) {
    assert.equal(polygonError(points), reason);
    for (const zone of ['play', 'wait']) {
      assert.throws(() => decode({ ...config, [zone]: points }));
    }
  }
});

await test('an outdated tab cannot replace changes saved by another tab', () => {
  let text: string | null = null;
  const store = {
    getItem: () => text,
    setItem(_key: string, value: string) {
      text = value;
    },
  };
  const editor = () => openSettings(defaults('installation'), () => store);
  const a = editor();
  const b = editor();
  a.config.crowd = 7;
  assert.equal(a.save(a.config), null);
  b.config.crowd = 9;
  assert.match(b.save(b.config) ?? '', /ailleurs/);
  assert.equal(editor().config.crowd, 7);
  a.config.crowd = 8;
  assert.equal(a.save(a.config), null);
  assert.equal(editor().config.crowd, 8);
});
