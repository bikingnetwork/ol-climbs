import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Track, toPoints} from '../src/track.js';

const gpx = await readFile(new URL('../demo/tracks/sella-ronda.gpx', import.meta.url), 'utf8');
const line = [[7, 45, 500], [7, 45.01, 580], [7, 45.02, 660]];

test('every kind of track gives the same points', () => {
	const want = toPoints(line);
	assert.equal(want.length, 3);
	assert.ok(Math.abs(want[2].km - 2.224) < 0.01);
	for (const same of [
		toPoints(line.map(([x, y, z]) => [y, x, z]), false),
		toPoints(line.map(([lng, lat, alt]) => ({lat, lng, alt})), false),
		toPoints(line.map(([lon, lat, ele]) => ({lat, lon, ele}))),
		toPoints({type: 'LineString', coordinates: line}, false),
		toPoints({type: 'FeatureCollection', features: [{type: 'Feature', geometry: {type: 'MultiLineString', coordinates: [line.slice(0, 2), line.slice(2)]}}]}, false)
	]) { assert.deepEqual(same, want); }
});

test('a track that is empty or has no heights has no climbs', () => {
	for (const track of [undefined, null, [], '', 'not a file', {type: 'Point', coordinates: [7, 45]}, line.map(p => p.slice(0, 2))]) { assert.deepEqual(new Track(track).climbs, []); }
});

test('the Sella Ronda has its four passes', () => {
	const {climbs} = new Track(gpx);
	assert.deepEqual(climbs.map(c => c.category), ['2', '2', '2', '3']);
});

test('the sections of a climb cover it without gaps and add up to its gain', () => {
	const track = new Track(gpx);
	for (const c of track.climbs) {
		assert.equal(c.sections[0].startKm, c.startKm);
		assert.equal(c.sections.at(-1).endKm, c.endKm);
		assert.ok(c.sections.length <= 22);
		c.sections.slice(1).forEach((s, i) => assert.ok(Math.abs(s.startKm - c.sections[i].endKm) < 1e-9));
		const gain = c.sections.reduce((sum, s) => sum + s.grade * (s.endKm - s.startKm) * 10, 0);
		assert.ok(Math.abs(gain - c.gainM) < c.gainM * 0.08, `${gain} and ${c.gainM}`);
	}
});

test('a place on the map finds its place on the climb', () => {
	const track = new Track(gpx), [c] = track.climbs, km = c.startKm + 3.21, {lat, lon} = track.pointAt(km);
	assert.ok(Math.abs(track.nearestKm(c, {lat, lng: lon}) - km) < 0.02);
});
