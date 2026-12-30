const EARTH_KM = 6371;
const rad = (deg) => (deg * Math.PI) / 180;
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

/** Distance between two points, km. */
export function distanceKm(a, b) {
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Text of a GPX or TCX file to points. Points without a height keep `ele: NaN`. */
export function parseTrack(text) {
  const number = (s) => (s === undefined ? NaN : Number(s));
  const points = [];
  const add = (lat, lon, ele) => {
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return;
    const point = { lat, lon, ele, km: 0 }, last = points[points.length - 1];
    if (last) point.km = last.km + distanceKm(last, point);
    points.push(point);
  };
  // a file may hold both a planned route and the recorded track: the track wins
  const tag = /<trkpt\b/i.test(text) ? 'trkpt' : 'rtept';
  for (const m of text.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'gi')))
    add(number(m[1].match(/\blat\s*=\s*["']([^"']+)/i)?.[1]), number(m[1].match(/\blon\s*=\s*["']([^"']+)/i)?.[1]), number(m[2]?.match(/<ele>\s*([^<\s]+)/i)?.[1]));
  if (!points.length)
    for (const [m] of text.matchAll(/<Trackpoint\b[\s\S]*?<\/Trackpoint>/gi))
      add(number(m.match(/<LatitudeDegrees>\s*([^<\s]+)/i)?.[1]), number(m.match(/<LongitudeDegrees>\s*([^<\s]+)/i)?.[1]), number(m.match(/<AltitudeMeters>\s*([^<\s]+)/i)?.[1]));
  return points;
}

/** Heights on an even grid with the noise averaged out: `[{ km, ele }]`. */
export function profile(points, { stepKm = 0.05, smoothKm = 0.3 } = {}) {
  if (!(stepKm > 0)) throw new RangeError('stepKm must be above 0');
  const known = points.filter((p) => Number.isFinite(p.ele));
  if (known.length < 2) return [];
  const from = known[0].km, count = Math.floor((known[known.length - 1].km - from) / stepKm + 1e-9), grid = [];
  for (let i = 0, j = 0; i <= count; i++) {
    const km = from + i * stepKm;
    while (j < known.length - 2 && known[j + 1].km < km) j++;
    const a = known[j], b = known[j + 1], t = b.km > a.km ? Math.min(1, Math.max(0, (km - a.km) / (b.km - a.km))) : 0;
    grid.push({ km, ele: a.ele + (b.ele - a.ele) * t });
  }
  const sum = [0];
  for (const p of grid) sum.push(sum[sum.length - 1] + p.ele);
  // the window shrinks near the ends, so the first and the last height stay as they are
  const half = Math.round(smoothKm / stepKm / 2);
  return grid.map((p, i) => {
    const w = Math.min(half, i, grid.length - 1 - i);
    return { km: p.km, ele: (sum[i + w + 1] - sum[i - w]) / (2 * w + 1) };
  });
}

/** Length in metres times average gradient in percent: the usual way to rank climbs. */
export const climbScore = (lengthKm, avgGrade) => Math.round(lengthKm * 1000 * avgGrade);

/** `HC`, `1`, `2`, `3`, `4` or `null` when the climb is too small for a category. */
export function climbCategory(score) {
  return score >= 80000 ? 'HC' : score >= 64000 ? '1' : score >= 32000 ? '2' : score >= 16000 ? '3' : score >= 8000 ? '4' : null;
}

export function findClimbs(points, options = {}) {
  const { minGainM = 50, minLengthKm = 0.5, minGrade = 3, baseGrade = 2, toleranceM = 30, steepKm = 0.5, stepKm = 0.05, smoothKm = 0.3 } = options;
  const p = profile(points, { stepKm, smoothKm }), climbs = [];
  if (p.length < 2) return climbs;
  // Height above a slope of baseGrade: it grows where the road is steeper than that and falls elsewhere,
  // so the lowest and the highest point of each rise are the real foot and the real top.
  const h = p.map((q) => q.ele - (q.km - p[0].km) * baseGrade * 10);
  let foot = 0, top = 0;
  const close = () => {
    const a = p[foot], b = p[top], lengthKm = b.km - a.km, gain = b.ele - a.ele;
    if (top <= foot || gain < minGainM || lengthKm < minLengthKm) return;
    const avg = gain / lengthKm / 10;
    if (avg < minGrade) return;
    const w = Math.max(1, Math.round(steepKm / stepKm));
    let steepest = { grade: avg, km: a.km };
    for (let i = foot; i + w <= top; i++) {
      const grade = (p[i + w].ele - p[i].ele) / (w * stepKm) / 10;
      if (grade > steepest.grade) steepest = { grade, km: p[i].km };
    }
    const score = climbScore(lengthKm, avg);
    climbs.push({
      startKm: round(a.km, 2), endKm: round(b.km, 2), lengthKm: round(lengthKm, 2),
      gainM: Math.round(gain), startEleM: Math.round(a.ele), topEleM: Math.round(b.ele),
      avgGrade: round(avg, 1), maxGrade: round(steepest.grade, 1), steepestAtKm: round(steepest.km, 2),
      score, category: climbCategory(score),
    });
  };
  for (let i = 1; i < p.length; i++) {
    if (h[i] < h[foot] && top === foot) foot = top = i;
    else if (h[i] > h[top]) top = i;
    else if (h[top] - h[i] > toleranceM || h[i] < h[foot]) {
      close();
      foot = top = i;
    }
  }
  close();
  return climbs;
}
