import type Map from 'ol/Map.js';
import Control from 'ol/control/Control.js';
import type { Extent } from 'ol/extent.js';

export interface TrackPoint { lat: number; lon: number; /** metres, NaN when unknown */ ele: number; /** km from the start */ km: number }
export interface FindOptions {
	/** Smallest height gain, m. Default 50 */
	minGainM?: number;
	/** Shortest climb, km. Default 0.5 */
	minLengthKm?: number;
	/** Lowest average gradient, percent. Default 3 */
	minGrade?: number;
	/** Road flatter than this is trimmed from the ends of a climb, percent. Default 2 */
	baseGrade?: number;
	/** Metres lost against baseGrade before a dip splits a climb. Default 30 */
	toleranceM?: number;
	/** The steepest part is measured over this distance, km. Default 0.5 */
	steepKm?: number;
	stepKm?: number;
	smoothKm?: number;
}
export interface FoundClimb {
	startKm: number; endKm: number; lengthKm: number; gainM: number; startEleM: number; topEleM: number;
	avgGrade: number; maxGrade: number; steepestAtKm: number; score: number;
	category: 'HC' | '1' | '2' | '3' | '4' | null;
}
export interface Climb extends FoundClimb {
	/** From 0, in the order of the ride */
	index: number;
	sections: { startKm: number; endKm: number; /** whole percent */ grade: number }[];
}
export type Colors = [fromGrade: number, color: string][];
export interface Labels {
	title: string; climb: string; count: (n: number) => string; none: string; noHeights: string; from: string;
	length: string; gain: string; average: string; steepest: string; top: string; category: string;
	toTop: string; here: string; atTop: string; back: string; previous: string; next: string;
	collapse: string; expand: string; profile: string;
}
export interface ClimbsOptions extends FindOptions {
	name?: (climb: Climb) => string | undefined;
	panel?: boolean;
	position?: 'topleft' | 'topright' | 'bottomleft' | 'bottomright';
	collapsed?: boolean;
	fit?: boolean;
	units?: 'metric' | 'imperial';
	locale?: string;
	labels?: Partial<Labels>;
	colors?: Colors;
	trackColor?: string;
	weight?: number;
	/** Order of the lines among the layers. Default 10 */
	zIndex?: number;
}
type Point = readonly number[] | { lat: number; lng?: number; lon?: number; alt?: number; ele?: number };
/** Text of a GPX or TCX file, GeoJSON, or points */
export type TrackInput = string | readonly Point[] | { type: string; coordinates?: unknown; geometry?: unknown; features?: unknown; geometries?: unknown };
export function parseTrack(text: string): TrackPoint[];
export function findClimbs(points: TrackPoint[], options?: FindOptions): FoundClimb[];

export class Climbs extends Control {
	static COLORS: Colors;
	static LABELS: Labels;
	constructor(track: TrackInput, options?: ClimbsOptions);
	setTrack(track: TrackInput): this;
	getClimbs(): Climb[];
	getExtent(): Extent;
	select(index: number | null): this;
	fit(): this;
	setMap(map: Map | null): void;
}
