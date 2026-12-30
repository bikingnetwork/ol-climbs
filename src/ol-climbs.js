import Feature from 'ol/Feature.js';
import Overlay from 'ol/Overlay.js';
import Control from 'ol/control/Control.js';
import {boundingExtent} from 'ol/extent.js';
import LineString from 'ol/geom/LineString.js';
import VectorLayer from 'ol/layer/Vector.js';
import {fromLonLat, toLonLat} from 'ol/proj.js';
import VectorSource from 'ol/source/Vector.js';
import Stroke from 'ol/style/Stroke.js';
import Style from 'ol/style/Style.js';
import {Track} from './track.js';
import {COLORS, LABELS, Panel, colorOf, describe, paddingFor, withDefaults} from './panel.js';

export {findClimbs, parseTrack} from './find.js';

/** A control that finds the climbs of a track, colours them by gradient and shows their profiles in a panel. */
export class Climbs extends Control {
	static COLORS = COLORS;
	static LABELS = LABELS;

	constructor(track, options) {
		const all = withDefaults(options), element = document.createElement('div');
		element.className = `ol-climbs ol-climbs-${all.position}`;
		super({element});
		this.options = all;
		this._selected = null;
		this._badges = [];
		this._source = new VectorSource();
		this._layer = new VectorLayer({source: this._source, zIndex: all.zIndex ?? 10, style: f => this._style(f), updateWhileAnimating: true, updateWhileInteracting: true});
		if (all.panel) {
			this._panel = new Panel(all, {onSelect: i => this.select(i), onMove: km => this._move(km, true)});
			element.append(this._panel.element);
		}
		this._over = this._over.bind(this);
		this._click = this._click.bind(this);
		this.setTrack(track);
	}

	/** Called by OpenLayers when the control is added to a map or removed from it. */
	setMap(map) {
		const old = this.getMap();
		if (old) {
			this._move(null);
			this._removeBadges();
			old.un('pointermove', this._over);
			old.un('click', this._click);
			old.removeLayer(this._layer);
		}
		super.setMap(map);
		if (map) {
			map.addLayer(this._layer);
			map.on('pointermove', this._over);
			map.on('click', this._click);
			this._draw();
		}
	}

	/** Replaces the track. */
	setTrack(track) {
		this._move(null);
		this._track = new Track(track, this.options, true);
		this._selected = null;
		this._panel?.setTrack(this._track);
		this._draw();
		this.dispatchEvent({type: 'climbsfound', climbs: this.getClimbs()});
		return this;
	}

	getClimbs() {
		return this._track.climbs;
	}

	/** Extent of the whole route in the projection of the view. */
	getExtent(points = this._track.points) {
		return boundingExtent(this._line(points));
	}

	/** Chooses a climb by its number from 0 and moves the map to it; `null` goes back to the whole route. */
	select(index) {
		const climb = index === null ? null : this._track.climbs[index];
		if (climb === undefined) { return this; }
		this._move(null);
		this._selected = index;
		this._layer.changed();
		this._badges.forEach((b, i) => {
			b.getElement().classList.toggle('climbs-chosen', i === index);
			b.getElement().parentElement.style.zIndex = i === index ? 2 : 1;
		});
		this._panel?.show(index);
		if (this.options.fit) { this.fit(); }
		this.dispatchEvent({type: 'climbselect', climb});
		return this;
	}

	/** Moves the map to the chosen climb, or to the whole route, clear of the panel. */
	fit() {
		const map = this.getMap(), climb = this._track.climbs[this._selected];
		if (!map || !this._track.points.length) { return this; }
		const {top, right, bottom, left} = paddingFor(map.getTargetElement(), this._panel?.element);
		map.getView().fit(this.getExtent(climb ? this._track.slice(climb.startKm, climb.endKm) : undefined), {
			padding: [top, right, bottom, left], duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500
		});
		return this;
	}

	_line(points) {
		const projection = this.getMap()?.getView().getProjection() ?? 'EPSG:3857';
		return points.map(p => fromLonLat([p.lon, p.lat], projection));
	}

	_draw() {
		const map = this.getMap(), {points, climbs} = this._track;
		this._source.clear();
		this._removeBadges();
		if (!map || points.length < 2) { return; }
		this._source.addFeature(new Feature({geometry: new LineString(this._line(points)), kind: 'track'}));
		for (const climb of climbs) {
			for (const s of climb.sections) {
				this._source.addFeature(new Feature({geometry: new LineString(this._line(this._track.slice(s.startKm, s.endKm))), kind: 'climb', climb: climb.index, color: colorOf(s.grade, this.options.colors)}));
			}
			const element = document.createElement('button');
			element.type = 'button';
			element.className = 'climbs-badge';
			element.textContent = climb.index + 1;
			element.title = describe(climb, this.options);
			element.setAttribute('aria-label', element.title);
			element.addEventListener('click', () => this.select(climb.index));
			const badge = new Overlay({element, position: this._line([this._track.pointAt(climb.endKm)])[0], positioning: 'center-center', insertFirst: false});
			map.addOverlay(badge);
			this._badges.push(badge);
		}
	}

	_style(feature) {
		const {trackColor, weight} = this.options;
		if (feature.get('kind') === 'track') {
			return [new Style({stroke: new Stroke({color: 'rgba(255,255,255,.9)', width: weight + 3})}), new Style({stroke: new Stroke({color: trackColor, width: weight})})];
		}
		const chosen = feature.get('climb') === this._selected;
		return new Style({stroke: new Stroke({color: feature.get('color'), width: weight + (chosen ? 3 : 1), lineCap: 'butt'}), zIndex: chosen ? 2 : 1});
	}

	_removeBadges() {
		for (const badge of this._badges) { this.getMap()?.removeOverlay(badge); }
		this._badges = [];
	}

	_climbAt(pixel) {
		const found = [];
		this.getMap().forEachFeatureAtPixel(pixel, f => { if (f.get('kind') === 'climb') { found.push(f.get('climb')); } }, {layerFilter: l => l === this._layer, hitTolerance: 6});
		return found.includes(this._selected) ? this._selected : found[0];
	}

	_over(e) {
		if (e.dragging) { return; }
		const map = this.getMap(), climb = this._climbAt(e.pixel), on = climb !== undefined;
		if (on !== this._pointing) { map.getTargetElement().style.cursor = on ? 'pointer' : ''; }
		this._pointing = on;
		if (on && climb === this._selected) {
			const [lng, lat] = toLonLat(e.coordinate, map.getView().getProjection());
			this._move(this._track.nearestKm(this._track.climbs[climb], {lat, lng}), true);
			this._fromMap = true;
		} else if (this._fromMap) {
			this._fromMap = false;
			this._move(null, true);
		}
	}

	_click(e) {
		const climb = this._climbAt(e.pixel);
		if (climb !== undefined && climb !== this._selected) { this.select(climb); }
	}

	/** Shows the same place on the map and on the profile. */
	_move(km, tell) {
		const map = this.getMap();
		if (km === null) {
			if (this._here) { map?.removeOverlay(this._here); }
			this._here = null;
		} else if (map) {
			if (!this._here) {
				const element = document.createElement('div');
				element.className = 'climbs-here';
				this._here = new Overlay({element, positioning: 'center-center', stopEvent: false});
				map.addOverlay(this._here);
			}
			this._here.setPosition(this._line([this._track.pointAt(km)])[0]);
		}
		if (!tell) { return; }
		this._panel?.move(km);
		this.dispatchEvent({type: 'climbmove', km, climb: this._track.climbs[this._selected] ?? null});
	}
}
