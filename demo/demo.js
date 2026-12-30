import OlMap from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import OSM from 'ol/source/OSM.js';
import {Climbs, parseTrack} from 'ol-climbs';

const map = new OlMap({target: 'map', layers: [new TileLayer({source: new OSM()})], view: new View({center: [1315800, 5863000], zoom: 11, maxZoom: 19})});
let climbs;

function show(text, name) {
	if (climbs) { map.removeControl(climbs); }
	climbs = new Climbs(text, {name});
	map.addControl(climbs);
	climbs.fit();
}

const passes = {'sella-ronda': ['Passo Gardena', 'Passo Sella', 'Passo Pordoi', 'Passo Campolongo'], 'mont-ventoux': ['Mont Ventoux from Bédoin'], 'alpe-dhuez': ["Alpe d'Huez"]};
const note = document.getElementById('note'), routes = [...document.querySelectorAll('[data-route]')];

async function open(route) {
	const text = await (await fetch(`demo/tracks/${route}.gpx`)).text();
	routes.forEach(b => b.setAttribute('aria-pressed', b.dataset.route === route));
	note.textContent = '';
	show(text, climb => passes[route][climb.index]);
}

async function openFile(file) {
	if (!file) { return; }
	const text = await file.text(), points = parseTrack(text);
	if (points.length < 2) { note.textContent = `There is no track in ${file.name}. Choose a GPX or TCX file.`; return; }
	routes.forEach(b => b.setAttribute('aria-pressed', false));
	note.textContent = '';
	show(text);
}

routes.forEach(b => b.addEventListener('click', () => open(b.dataset.route)));
document.getElementById('file').addEventListener('change', e => { openFile(e.target.files[0]); e.target.value = ''; });
const box = document.getElementById('map');
for (const type of ['dragover', 'dragleave', 'drop']) {
	addEventListener(type, e => {
		e.preventDefault();
		box.classList.toggle('drop', type === 'dragover');
		if (type === 'drop') { openFile(e.dataTransfer.files[0]); }
	});
}

open('sella-ronda');
