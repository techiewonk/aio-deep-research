import { pathToFileURL } from 'node:url';
import { survivalReplay, twoStepPHReplay, fixtures as survivalFixtures } from './check-survival-risk-sets.mjs';
import { groupedReplay, fixtures as groupedFixtures } from './check-grouped-denominators.mjs';
import { panelReplay, fixtures as panelFixtures } from './check-within-entity-panel.mjs';

export { survivalReplay, twoStepPHReplay, groupedReplay, panelReplay };

export const fixtures = {
  tied: survivalFixtures.tied,
  multiTie: survivalFixtures.multiTie,
  ph: survivalFixtures.ph,
  delayed: survivalFixtures.delayed,
  competing: survivalFixtures.competing,
  grouped: groupedFixtures.grouped,
  panel: panelFixtures.panel,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({
    tied: survivalReplay(fixtures.tied),
    competing: survivalReplay(fixtures.competing, 'cumulative-incidence'),
    grouped: groupedReplay(fixtures.grouped),
    panel: panelReplay(fixtures.panel),
    multiTie: survivalReplay(fixtures.multiTie),
    ph: twoStepPHReplay(fixtures.ph, [1, 2]),
    delayed: twoStepPHReplay(fixtures.delayed, [1, 2]),
  }, null, 2));
}
