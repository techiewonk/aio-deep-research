import { equal } from './toy-round-trip-comparison-helpers.mjs';

export function cellReceipt(cell, { supportsOccupancy, supportsFractional }) {
  // Format A: named sites. Format B: tagged tuples; unsupported fields are omitted.
  const wire = JSON.stringify(['cell-tuples/v1', cell.id, cell.sites.map(site => [site.id,
    supportsFractional ? site.fractional : null, supportsOccupancy ? site.occupancy : null])]);
  const [, id, tuples] = JSON.parse(wire);
  const recovered = { id, sites: tuples.map(([site, fractional, occupancy]) => ({ id: site, fractional, occupancy })) };
  const losses = cell.sites.flatMap((site, i) => ['fractional', 'occupancy'].flatMap(field =>
    equal(site[field], recovered.sites[i][field]) ? [] : [{ site: site.id, field }]));
  return { status: losses.length ? 'lossy' : 'preserved', recovered, losses };
}
