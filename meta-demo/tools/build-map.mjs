// Generates assets/map.js (SVG paths) from Natural Earth data (world-atlas 110m, public domain).
// Usage: npm i world-atlas topojson-client d3-geo && node tools/build-map.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const topo = JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-110m.json'), 'utf8'));
const { feature, mesh } = await import('topojson-client');
const { geoNaturalEarth1, geoPath } = await import('d3-geo');
const W = 1000, H = 500;
const land = feature(topo, topo.objects.land);
const proj = geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], land);
const path = geoPath(proj).digits ? geoPath(proj).digits(1) : geoPath(proj);
const ids = { TR: '792', DE: '276', JP: '392', BR: '076' };
const countries = feature(topo, topo.objects.countries).features;
const out = { vb: [W, H], land: path(land), borders: path(mesh(topo, topo.objects.countries, (a, b) => a !== b)), c: {}, p: {} };
for (const [k, id] of Object.entries(ids)) {
  const f = countries.find((x) => String(x.id).padStart(3, '0') === id);
  out.c[k] = path(f);
  // marker position: largest-polygon centroid is more faithful than the multipolygon centroid (Japan, Brazil)
  let best = f, area = 0;
  if (f.geometry.type === 'MultiPolygon') for (const poly of f.geometry.coordinates) { const g = { type: 'Polygon', coordinates: poly }; const a = geoPath(proj).area(g); if (a > area) { area = a; best = { type: 'Feature', geometry: g }; } }
  out.p[k] = geoPath(proj).centroid(best).map((v) => Math.round(v * 10) / 10);
}
fs.writeFileSync(new URL('../assets/map.js', import.meta.url), 'window.OQ_MAP=' + JSON.stringify(out) + ';\n');
console.log('ok', Object.keys(out.c), out.p, (fs.statSync(new URL('../assets/map.js', import.meta.url)).size / 1024).toFixed(1) + ' KB');
