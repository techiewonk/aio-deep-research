import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMIT = 16 * 1024;
const arms = ['invitation', 'comparison'];
const instrument = {
  revision: 'household-invitation-survey-v1',
  window: 'days 28-35 after assignment',
  item: 'Did your household use the fictional reading kit in the last seven days?',
};
const need = (condition, message) => { if (!condition) throw new Error(message); };
const keysAre = (value, keys) => value && !Array.isArray(value) && typeof value === 'object' &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const rowOf = (value, size) => Array.isArray(value) && value.length === size;
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);

export function checkClusteredSurveyProof(bytes, expectedSha256) {
  need(Buffer.isBuffer(bytes) && bytes.length <= LIMIT, 'Expected up to 16 KiB of fixture bytes');
  need(matches(expectedSha256, /^[a-f0-9]{64}$/), 'Expected a lowercase SHA-256 pin');
  need(createHash('sha256').update(bytes).digest('hex') === expectedSha256, 'Fixture SHA-256 mismatch');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const starts = text.match(/^```clustered-survey-spillover-v1\r?$/gm) ?? [];
  const block = /^```clustered-survey-spillover-v1\r?\n([\s\S]*?)\r?\n```\r?$/m.exec(text);
  need(starts.length === 1 && block, 'Expected exactly one complete fixture block');
  const data = JSON.parse(block[1]);
  need(keysAre(data, ['datasetRevision', 'survey', 'assignment', 'roster', 'invitationContacts']) &&
    matches(data.datasetRevision, /^village-followup-demo(?:-[a-z]+)*-v[1-9][0-9]*$/), 'Invalid fixture metadata');
  need(keysAre(data.survey, Object.keys(instrument)) &&
    Object.entries(instrument).every(([key, value]) => data.survey[key] === value), 'Unknown survey instrument');

  need(rowOf(data.assignment, 6), 'Expected six assigned villages');
  const villages = new Map();
  for (const row of data.assignment) {
    need(rowOf(row, 2), 'Invalid assignment row');
    const [village, arm] = row;
    need(matches(village, /^V0[1-6]$/) && !villages.has(village) && arms.includes(arm), 'Invalid or duplicate village assignment');
    villages.set(village, { village, arm, rostered: 0, observed: 0, yes: 0 });
  }
  need(rowOf(data.roster, 18), 'Expected the 18-household baseline roster');
  const households = new Map();
  for (const row of data.roster) {
    need(rowOf(row, 3), 'Invalid household row');
    const [household, village, response] = row;
    const cluster = villages.get(village);
    need(matches(household, /^H(?:0[1-9]|1[0-8])$/) && !households.has(household) &&
      cluster && [null, 0, 1].includes(response), 'Invalid or duplicate household or response');
    households.set(household, cluster);
    cluster.rostered++;
    if (response !== null) {
      cluster.observed++;
      cluster.yes += response;
    }
  }
  const clusters = [...villages.values()].sort((a, b) => a.village.localeCompare(b.village)).map(cluster => {
    const { yes, observed, rostered } = cluster;
    need(rostered === 3 && observed > 0, 'Each village needs three rostered households and an observed outcome');
    return { ...cluster, missing: rostered - observed, observedYesProportion: yes / observed };
  });
  const byArm = Object.fromEntries(arms.map(arm => {
    const members = clusters.filter(cluster => cluster.arm === arm);
    need(members.length === 3, 'Expected three villages in each assigned arm');
    const sum = field => members.reduce((total, member) => total + member[field], 0);
    return [arm, {
      villages: members.map(({ village }) => village),
      rostered: sum('rostered'), observed: sum('observed'), missing: sum('missing'),
      attritionRate: sum('missing') / sum('rostered'),
      observedClusterMean: sum('observedYesProportion') / members.length,
    }];
  }));

  need(Array.isArray(data.invitationContacts) && data.invitationContacts.length <= 18, 'Invalid invitation contact log');
  const seen = new Set();
  const crossArmSpillover = [];
  for (const row of data.invitationContacts) {
    need(rowOf(row, 2), 'Invalid invitation contact');
    const [fromVillage, household] = row;
    const from = villages.get(fromVillage);
    const to = households.get(household);
    const key = JSON.stringify(row);
    need(from?.arm === 'invitation' && to && !seen.has(key), 'Unknown or duplicate invitation contact');
    seen.add(key);
    if (fromVillage !== to.village && from.arm !== to.arm) {
      crossArmSpillover.push({ fromVillage, toVillage: to.village, household });
    }
  }
  return {
    inputSha256: expectedSha256,
    datasetRevision: data.datasetRevision,
    survey: data.survey,
    assignmentUnit: 'village',
    analysisUnit: 'village',
    observationUnit: 'household',
    clusters,
    byArm,
    contrast: {
      type: 'descriptive-observed-only', weighting: 'equal-village',
      invitationMinusComparison: byArm.invitation.observedClusterMean - byArm.comparison.observedClusterMean,
    },
    crossArmSpillover,
    spilloverStatus: crossArmSpillover.length ? 'detected' : 'not-recorded-not-ruled-out',
    differentialAttrition: byArm.invitation.attritionRate !== byArm.comparison.attritionRate,
    naiveIndividualInference: 'withheld',
    causalClaim: 'not-identified',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    need(process.argv.length === 3, 'Usage: node check-clustered-survey-spillover-proof.mjs <reviewed-sha256>');
    const chunks = [];
    let size = 0;
    for await (const chunk of createReadStream(new URL('../assets/clustered-survey-spillover-proof.md', import.meta.url), { highWaterMark: LIMIT })) {
      size += chunk.length;
      need(size <= LIMIT, 'Fixture exceeds 16 KiB');
      chunks.push(chunk);
    }
    console.log(JSON.stringify(checkClusteredSurveyProof(Buffer.concat(chunks), process.argv[2])));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
