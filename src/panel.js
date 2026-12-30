/** From this gradient on, the line has this colour. */
export const COLORS = [[-Infinity, '#f2c230'], [4, '#f28c1e'], [7, '#e2520f'], [10, '#b51d24'], [13, '#6d1230']];

export const LABELS = {
	title: 'Climbs',
	climb: 'Climb {n}',
	count: n => (n === 1 ? '1 climb' : `${n} climbs`),
	none: 'No climbs on this route.',
	noHeights: 'This track has no heights, so its climbs cannot be measured.',
	from: 'starts at {at}',
	length: 'Length',
	gain: 'Gain',
	average: 'Average',
	steepest: 'Steepest',
	top: 'Top',
	category: 'Cat {c}',
	toTop: '{distance} to the top, {gain} still to climb',
	here: '{grade} here, {ele}',
	atTop: 'The top, {ele}',
	back: 'All climbs',
	previous: 'Previous climb',
	next: 'Next climb',
	collapse: 'Hide the climbs',
	expand: 'Show the climbs',
	profile: 'Profile of the climb, move with the arrow keys'
};

export const colorOf = (grade, colors = COLORS) => colors.reduce((c, [from, color]) => (grade >= from ? color : c), colors[0][1]);

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);

/** Numbers as text, in metres and kilometres or in feet and miles. */
export function formats(units = 'metric', locale) {
	const n = (v, d) => v.toLocaleString(locale, {minimumFractionDigits: d, maximumFractionDigits: d});
	const us = units === 'imperial';
	return {
		km: (v, d = 1) => (us ? `${n(v / 1.609344, d)} mi` : `${n(v, d)} km`),
		m: v => (us ? `${n(v / 0.3048, 0)} ft` : `${n(v, 0)} m`),
		grade: (v, d = 1) => `${n(v, d)}%`
	};
}

export function nameOf(climb, options) {
	return options.name?.(climb) || fill(options.labels.climb, {n: climb.index + 1});
}

/** What a screen reader and a tooltip say about a climb. */
export function describe(climb, options) {
	const f = formats(options.units, options.locale);
	return `${nameOf(climb, options)}: ${f.km(climb.lengthKm)}, ${f.grade(climb.avgGrade)}, ${f.m(climb.gainM)}`;
}

/** An element. Text always goes in as text, so names from a file cannot carry markup. */
function el(tag, props = {}, ...children) {
	const node = document.createElement(tag);
	for (const [k, v] of Object.entries(props)) {
		if (k.startsWith('on')) { node.addEventListener(k.slice(2), v); } else if (v !== null && v !== undefined && v !== false) { node.setAttribute(k, v === true ? '' : v); }
	}
	node.append(...children.filter(c => c !== null));
	return node;
}

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, props, ...children) {
	const node = document.createElementNS(NS, tag);
	for (const [k, v] of Object.entries(props)) { node.setAttribute(k, v); }
	node.append(...children);
	return node;
}
const icon = d => svg('svg', {viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true'}, svg('path', {d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}));
const LEFT = 'M10 3.5 5.5 8l4.5 4.5', RIGHT = 'M6 3.5 10.5 8 6 12.5', DOWN = 'M3.5 6 8 10.5 12.5 6', UP = 'M3.5 10 8 5.5 12.5 10';

/** The card with the list of climbs and the profile of the chosen one. It knows nothing about the map library. */
export class Panel {
	constructor(options, {onSelect, onMove}) {
		this.options = options;
		this.onSelect = onSelect;
		this.onMove = onMove;
		this.collapsed = !!options.collapsed;
		this.selected = null;
		this.element = el('section', {class: 'climbs-panel', 'aria-label': options.labels.title});
	}

	setTrack(track) {
		this.track = track;
		this.show(null);
	}

	/** Shows one climb, or the list when `index` is null. */
	show(index) {
		const hadFocus = this.element.contains(document.activeElement), last = this.selected;
		this.selected = index;
		this.render();
		if (hadFocus) {
			(index === null ? this.element.querySelector(`[data-climb="${last}"]`) : this.element.querySelector('.climbs-profile'))?.focus({preventScroll: true});
		}
	}

	_button(label, path, onclick, disabled) {
		return el('button', {type: 'button', class: 'climbs-button', 'aria-label': label, title: label, disabled, onclick}, icon(path));
	}

	render() {
		const {labels} = this.options, climbs = this.track?.climbs ?? [], climb = climbs[this.selected];
		const toggle = this._button(this.collapsed ? labels.expand : labels.collapse, this.collapsed ? UP : DOWN, () => {
			this.collapsed = !this.collapsed;
			this.render();
			this.element.querySelector('.climbs-toggle').focus();
		});
		toggle.classList.add('climbs-toggle');
		toggle.setAttribute('aria-expanded', String(!this.collapsed));
		const title = climb ? nameOf(climb, this.options) : climbs.length ? labels.count(climbs.length) : labels.title;
		const head = el('div', {class: 'climbs-head'},
			climb ? this._button(labels.back, LEFT, () => this.onSelect(null)) : null,
			el('strong', {class: 'climbs-title', title}, title),
			toggle);
		this.element.classList.toggle('climbs-collapsed', this.collapsed);
		this.element.replaceChildren(head);
		this.readout = null;
		if (this.collapsed) { return; }
		if (climb) { this._detail(climb, climbs.length); } else { this._list(climbs); }
	}

	_list(climbs) {
		const {labels, colors} = this.options, f = formats(this.options.units, this.options.locale);
		if (!climbs.length) {
			this.element.append(el('p', {class: 'climbs-note'}, this.track?.profile.length || !this.track?.points.length ? labels.none : labels.noHeights));
			return;
		}
		this.element.append(this._overview(climbs), el('ol', {class: 'climbs-list'}, ...climbs.map(c => el('li', {},
			el('button', {type: 'button', 'data-climb': c.index, onclick: () => this.onSelect(c.index)},
				el('span', {class: 'climbs-number', 'aria-hidden': 'true'}, String(c.index + 1)),
				el('span', {class: 'climbs-name'}, nameOf(c, this.options), el('small', {}, fill(labels.from, {at: f.km(c.startKm)}))),
				el('span', {class: 'climbs-value'}, f.km(c.lengthKm), el('small', {}, f.m(c.gainM))),
				el('span', {class: 'climbs-grade'}, el('i', {style: `background:${colorOf(c.avgGrade, colors)}`}), f.grade(c.avgGrade))
			)))));
	}

	/** The whole ride in one strip: where in the day the climbs are. */
	_overview(climbs) {
		const p = this.track.profile, from = p[0].km, length = p.at(-1).km - from;
		const {low, high} = this._range(p), W = 300, H = 44, every = Math.max(1, Math.floor(p.length / 600));
		const X = km => (km - from) / length * W, Y = e => H - 3 - (e - low) / Math.max(80, high - low) * (H - 6);
		const area = (a, b) => {
			const part = p.filter((q, i) => q.km >= a && q.km <= b && i % every === 0);
			return part.length > 1 ? `M${X(part[0].km)} ${H}${part.map(q => `L${X(q.km).toFixed(2)} ${Y(q.ele).toFixed(2)}`).join('')}L${X(part.at(-1).km)} ${H}Z` : '';
		};
		return svg('svg', {class: 'climbs-overview', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true'},
			svg('path', {d: area(-1, Infinity), class: 'climbs-ground'}),
			...climbs.flatMap(c => c.sections.map(s => svg('path', {d: area(s.startKm - length / 600, s.endKm + length / 600), fill: colorOf(s.grade, this.options.colors)}))));
	}

	_range(p) {
		let low = Infinity, high = -Infinity;
		for (const {ele} of p) { low = Math.min(low, ele); high = Math.max(high, ele); }
		return {low, high};
	}

	_detail(climb, count) {
		const {labels, colors} = this.options, f = formats(this.options.units, this.options.locale);
		const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value));
		const facts = el('dl', {class: 'climbs-facts'},
			fact(labels.length, f.km(climb.lengthKm)), fact(labels.gain, f.m(climb.gainM)),
			fact(labels.average, f.grade(climb.avgGrade)), fact(labels.steepest, f.grade(climb.maxGrade)));

		const W = 300, H = 96, FLOOR = 26, length = climb.endKm - climb.startKm;
		const part = this.track.profile.filter(q => q.km > climb.startKm && q.km < climb.endKm);
		const line = [{km: climb.startKm, ele: this.track.eleAt(climb.startKm)}, ...part, {km: climb.endKm, ele: this.track.eleAt(climb.endKm)}];
		const {low, high} = this._range(line);
		const X = km => (km - climb.startKm) / length * W, Y = e => H - FLOOR - (e - low) / Math.max(40, high - low) * (H - FLOOR - 8);
		this._y = km => Y(this.track.eleAt(km)) / H;
		const areas = climb.sections.map(s => {
			const cut = [{km: s.startKm, ele: this.track.eleAt(s.startKm)}, ...line.filter(q => q.km > s.startKm && q.km < s.endKm), {km: s.endKm, ele: this.track.eleAt(s.endKm)}];
			return svg('path', {fill: colorOf(s.grade, colors), d: `M${X(s.startKm)} ${H}${cut.map(q => `L${X(q.km).toFixed(2)} ${Y(q.ele).toFixed(2)}`).join('')}L${X(s.endKm)} ${H}Z`});
		});
		const gaps = climb.sections.slice(1).map(s => svg('line', {x1: X(s.startKm), x2: X(s.startKm), y1: 0, y2: H, class: 'climbs-gap', 'vector-effect': 'non-scaling-stroke'}));
		const grades = climb.sections.map(s => {
			const color = colorOf(s.grade, colors), width = (s.endKm - s.startKm) / length * 100;
			return el('span', {style: `left:${(s.startKm - climb.startKm) / length * 100}%;width:${width}%;color:${dark(color) ? '#fff' : '#14171c'}`}, formats(undefined, this.options.locale).grade(s.grade, 0).replace('%', ''));
		});
		this.dot = el('i', {class: 'climbs-dot', hidden: true});
		this.plot = el('div', {class: 'climbs-profile', role: 'slider', tabindex: 0, 'aria-label': labels.profile, 'aria-valuemin': 0, 'aria-valuemax': length.toFixed(2),
			onpointermove: e => this._point(e), onpointerdown: e => this._point(e),
			onpointerleave: e => { if (e.pointerType === 'mouse' && document.activeElement !== this.plot) { this.move(null, true); } },
			onfocus: () => { if (this.km === null) { this.move(climb.startKm, true); } },
			onblur: () => this.move(null, true),
			onkeydown: e => this._key(e, climb)
		},
			svg('svg', {viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true'}, ...areas, ...gaps),
			el('div', {class: `climbs-grades${climb.sections.length > 14 ? ' climbs-many' : ''}`, 'aria-hidden': 'true'}, ...grades), this.dot);
		this.readout = el('p', {class: 'climbs-readout'});
		const step = d => () => this.onSelect(climb.index + d);
		const badge = climb.category ? el('span', {class: 'climbs-category'}, climb.category === 'HC' ? 'HC' : fill(labels.category, {c: climb.category})) : null;
		this.element.append(facts, this.plot, this.readout,
			el('div', {class: 'climbs-foot'}, badge, el('span', {class: 'climbs-where'}, fill(labels.from, {at: f.km(climb.startKm)})),
				this._button(labels.previous, LEFT, step(-1), climb.index === 0), this._button(labels.next, RIGHT, step(1), climb.index === count - 1)));
		this.climb = climb;
		this.move(null);
	}

	_point(e) {
		const box = this.plot.getBoundingClientRect(), t = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
		this.move(this.climb.startKm + t * (this.climb.endKm - this.climb.startKm), true);
	}

	_key(e, {startKm, endKm}) {
		const small = (endKm - startKm) / 50, km = this.km ?? startKm;
		const to = {ArrowRight: km + small, ArrowUp: km + small, ArrowLeft: km - small, ArrowDown: km - small, PageUp: km + small * 5, PageDown: km - small * 5, Home: startKm, End: endKm}[e.key];
		if (to === undefined) { return; }
		e.preventDefault();
		e.stopPropagation();
		this.move(Math.min(endKm, Math.max(startKm, to)), true);
	}

	/** Puts the mark at a distance from the start of the track; `null` takes it off. */
	move(km, tell = false) {
		this.km = km;
		if (tell) { this.onMove(km); }
		if (!this.readout) { return; }
		const {climb, options: {labels}} = this, f = formats(this.options.units, this.options.locale);
		this.dot.hidden = km === null;
		if (km === null) {
			this.readout.replaceChildren(el('span', {}, `${labels.top} ${f.m(climb.topEleM)}`));
			this.plot.setAttribute('aria-valuenow', '0');
			this.plot.setAttribute('aria-valuetext', describe(climb, this.options));
			return;
		}
		const ele = this.track.eleAt(km), left = climb.endKm - km, section = climb.sections.find(s => km <= s.endKm) ?? climb.sections.at(-1);
		const lines = left < 0.01 ? [fill(labels.atTop, {ele: f.m(climb.topEleM)})] : [
			fill(labels.toTop, {distance: f.km(left), gain: f.m(Math.max(0, this.track.eleAt(climb.endKm) - ele))}),
			fill(labels.here, {grade: f.grade(section.grade, 0), ele: f.m(ele)})];
		this.readout.replaceChildren(...lines.map(t => el('span', {}, t)));
		this.dot.style.left = `${(km - climb.startKm) / (climb.endKm - climb.startKm) * 100}%`;
		this.dot.style.top = `${this._y(km) * 100}%`;
		this.plot.setAttribute('aria-valuenow', (km - climb.startKm).toFixed(2));
		this.plot.setAttribute('aria-valuetext', lines.join(', '));
	}
}

/** Is white text easier to read on this colour than dark text? */
function dark(hex) {
	const [r, g, b] = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
}

/** Room to leave free when the map moves to a climb, so that the panel does not cover it. */
export function paddingFor(map, panel, base = 40) {
	const pad = {top: base, right: base, bottom: base, left: base};
	if (!panel?.isConnected) { return pad; }
	const m = map.getBoundingClientRect(), p = panel.getBoundingClientRect();
	const gaps = {left: p.right - m.left, right: m.right - p.left, top: p.bottom - m.top, bottom: m.bottom - p.top};
	const share = {left: gaps.left / m.width, right: gaps.right / m.width, top: gaps.top / m.height, bottom: gaps.bottom / m.height};
	const side = Object.keys(gaps).reduce((a, b) => (share[b] < share[a] ? b : a));
	if (share[side] < 0.75) { pad[side] = gaps[side] + base / 2; }
	return pad;
}

export function withDefaults(options = {}) {
	return {position: 'bottomleft', panel: true, collapsed: false, fit: true, units: 'metric', colors: COLORS, trackColor: '#3b6fd8', weight: 5, ...options, labels: {...LABELS, ...options.labels}};
}
