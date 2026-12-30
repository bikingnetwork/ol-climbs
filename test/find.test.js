import assert from 'node:assert/strict';
import { test } from 'node:test';
import { climbCategory, findClimbs, parseTrack, profile } from '../src/find.js';

/** Legs of [km, percent] going north, one point every 20 m, with optional height noise. */
function road(legs, start = 500, noise = 0) {
  const points = [];
  let km = 0, ele = start, seed = 7;
  const push = () => {
    seed = (seed * 16807) % 2147483647;
    points.push({ lat: 45 + km / 111.195, lon: 7, ele: ele + (seed / 2147483647 - 0.5) * 2 * noise, km });
  };
  push();
  for (const [length, grade] of legs)
    for (let i = 0; i < Math.round(length / 0.02); i++) { km += 0.02; ele += 0.2 * grade; push(); }
  return points;
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b} within ${by}`);

test('foot and top are found without the flat road around them', () => {
  const [c, ...rest] = findClimbs(road([[5, 0], [8, 7], [4, 0]]));
  assert.equal(rest.length, 0);
  near(c.startKm, 5, 0.2, 'start');
  near(c.lengthKm, 8, 0.3, 'length');
  near(c.gainM, 560, 8, 'gain');
  near(c.avgGrade, 7, 0.3, 'average');
  assert.equal(c.category, '2');
});

test('a gentle run-in is not part of the climb', () => {
  const [c] = findClimbs(road([[6, 1], [5, 8], [3, -5]]));
  near(c.startKm, 6, 0.2, 'start');
  near(c.avgGrade, 8, 0.3, 'average');
});

test('a short dip does not cut a climb, a long descent does', () => {
  assert.equal(findClimbs(road([[4, 7], [0.4, -3], [4, 7]])).length, 1);
  assert.equal(findClimbs(road([[4, 7], [2, -6], [4, 7]])).length, 2);
});

test('noise of a GPS recorder makes no climbs on the flat', () => {
  assert.deepEqual(findClimbs(road([[40, 0]], 200, 4)), []);
  const [c] = findClimbs(road([[5, 0], [8, 7], [4, 0]], 500, 4));
  near(c.gainM, 560, 15, 'gain');
});

test('the steepest part is measured over half a kilometre', () => {
  const [c] = findClimbs(road([[2, 5], [1, 12], [2, 5]]));
  near(c.maxGrade, 12, 0.3, 'steepest');
  near(c.steepestAtKm, 2.25, 0.3, 'place');
});

test('options move the limits', () => {
  const bump = road([[1, 0], [0.6, 6], [1, 0]]);
  assert.equal(findClimbs(bump).length, 0);
  assert.equal(findClimbs(bump, { minGainM: 25 }).length, 1);
});

test('categories', () => {
  assert.deepEqual([90000, 70000, 40000, 20000, 9000, 100].map(climbCategory), ['HC', '1', '2', '3', '4', null]);
});

test('GPX track, GPX route and TCX are read', () => {
  const gpx = '<gpx><rte><rtept lat="1" lon="1"/></rte><trk><trkseg><trkpt lon="7.0" lat="45.0"><ele>500</ele></trkpt><trkpt lat=\'45.01\' lon=\'7.0\'><ele> 560.5 </ele><time>x</time></trkpt></trkseg></trk></gpx>';
  const points = parseTrack(gpx);
  assert.deepEqual(points.map((p) => p.ele), [500, 560.5]);
  near(points[1].km, 1.112, 0.002, 'distance');
  assert.equal(parseTrack('<gpx><rte><rtept lat="1" lon="1"/><rtept lat="2" lon="1"/></rte></gpx>').length, 2);
  assert.equal(parseTrack('<Trackpoint><Position><LatitudeDegrees>45</LatitudeDegrees><LongitudeDegrees>7</LongitudeDegrees></Position><AltitudeMeters>12</AltitudeMeters></Trackpoint>')[0].ele, 12);
});

test('empty, broken and heightless files give no climbs', () => {
  for (const text of ['', 'hello', '<gpx><trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1.1" lon="1"/></trkseg></trk></gpx>', '<trkpt lat="x" lon="1"></trkpt>']) assert.deepEqual(findClimbs(parseTrack(text)), []);
  assert.deepEqual(profile([]), []);
});
