import {distanceKm, findClimbs, parseTrack, profile} from './find.js';

const isPair = v => Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number';

function fromGeoJSON(g) {
	if (!g) { return []; }
	if (g.type === 'FeatureCollection') { return g.features.flatMap(fromGeoJSON); }
	if (g.type === 'Feature') { return fromGeoJSON(g.geometry); }
	if (g.type === 'GeometryCollection') { return g.geometries.flatMap(fromGeoJSON); }
	if (g.type === 'LineString') { return g.coordinates; }
	if (g.type === 'MultiLineString') { return g.coordinates.flat(); }
	return [];
}

/**
 * Any kind of track to `[{lat, lon, ele, km}]`: the text of a GPX or TCX file, GeoJSON, an array of
 * `{lat, lng | lon, alt | ele}` objects, or an array of number arrays in the order given by `lngFirst`.
 */
export function toPoints(track, lngFirst = true) {
	if (typeof track === 'string') { return parseTrack(track); }
	const geo = track && !Array.isArray(track) && typeof track.type === 'string';
	const raw = geo ? fromGeoJSON(track) : [...(track ?? [])], points = [];
	for (const p of raw) {
		const pair = isPair(p), swap = geo || lngFirst;
		const lat = pair ? p[swap ? 1 : 0] : p?.lat, lon = pair ? p[swap ? 0 : 1] : p?.lng ?? p?.lon;
		if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { continue; }
		const ele = pair ? p[2] : p.alt ?? p.ele, last = points.at(-1);
		const point = {lat, lon, ele: Number.isFinite(ele) ? ele : NaN, km: 0};
		if (last) { point.km = last.km + distanceKm(last, point); }
		points.push(point);
	}
	return points;
}

// whole kilometres are the easiest to read, so they are kept for climbs of up to 22 km
const STEPS = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10];

/** A track, its smoothed heights and its climbs, each cut into sections of even length. */
export class Track {
	constructor(track, options = {}, lngFirst = true) {
		this.points = toPoints(track, lngFirst);
		this.profile = profile(this.points, options);
		this.lengthKm = this.points.at(-1)?.km ?? 0;
		this.climbs = findClimbs(this.points, options).map((c, i) => ({...c, index: i, sections: this._sections(c)}));
	}

	_sections({startKm, endKm}) {
		const length = endKm - startKm, step = STEPS.find(s => length / s <= (s === 1 ? 22 : 14)) ?? length / 14;
		const count = Math.max(1, Math.round(length / step)), out = [];
		for (let i = 0; i < count; i++) {
			const a = startKm + i * step, b = i === count - 1 ? endKm : a + step;
			out.push({startKm: a, endKm: b, grade: Math.round((this.eleAt(b) - this.eleAt(a)) / (b - a) / 10)});
		}
		return out;
	}

	eleAt(km) {
		const p = this.profile;
		if (p.length < 2) { return NaN; }
		const x = Math.min(p.length - 1, Math.max(0, (km - p[0].km) / (p[1].km - p[0].km))), i = Math.min(p.length - 2, Math.floor(x));
		return p[i].ele + (p[i + 1].ele - p[i].ele) * (x - i);
	}

	/** Index of the last point at or before `km`. */
	_before(km) {
		let a = 0, b = this.points.length - 1;
		while (a < b) {
			const m = (a + b + 1) >> 1;
			if (this.points[m].km <= km) { a = m; } else { b = m - 1; }
		}
		return a;
	}

	pointAt(km) {
		const i = this._before(km), a = this.points[i], b = this.points[i + 1];
		if (!b || b.km === a.km) { return {lat: a.lat, lon: a.lon}; }
		const t = Math.min(1, Math.max(0, (km - a.km) / (b.km - a.km)));
		return {lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t};
	}

	/** The line between two distances, with its ends cut exactly. */
	slice(fromKm, toKm) {
		return [this.pointAt(fromKm), ...this.points.filter(p => p.km > fromKm && p.km < toKm), this.pointAt(toKm)];
	}

	/** The place on a climb that is nearest to a position on the map. */
	nearestKm(climb, {lat, lng}) {
		const k = Math.cos(lat * Math.PI / 180), line = [climb.startKm, ...this.points.filter(p => p.km > climb.startKm && p.km < climb.endKm).map(p => p.km), climb.endKm];
		let best = climb.startKm, min = Infinity;
		for (let i = 1; i < line.length; i++) {
			const a = this.pointAt(line[i - 1]), b = this.pointAt(line[i]);
			const dx = (b.lon - a.lon) * k, dy = b.lat - a.lat, px = (lng - a.lon) * k, py = lat - a.lat;
			const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
			const d = (px - dx * t) ** 2 + (py - dy * t) ** 2;
			if (d < min) { min = d; best = line[i - 1] + (line[i] - line[i - 1]) * t; }
		}
		return best;
	}
}
