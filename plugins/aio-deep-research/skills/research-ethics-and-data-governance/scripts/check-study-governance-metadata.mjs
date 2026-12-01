import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../assets/study-governance-metadata.md', import.meta.url);
const fixtureSha256 = '970650a46c92a6757627fdd8bd98c67205ef90c95976dd14e8170d88871712fa';

function triageAI({ scenarios, provisions }) {
  const rules = new Map(provisions.map(provision => [provision.id, provision]));
  return scenarios.map(({ provisionIds, ...scenario }) => {
    const missingFacts = ['operator', 'actorRole', 'users'].filter(field => !scenario[field]);
    const suppliedProvisions = provisionIds.map(id => rules.get(id));
    if (suppliedProvisions.some(rule => !rule)) throw new Error('Unknown provision reference');
    const reviewRequired = missingFacts.length > 0 || scenario.classification === 'unresolved';
    return {
      ...scenario, missingFacts, suppliedProvisions,
      obligationsDisposition: reviewRequired ? 'unresolved' : 'not-determined',
      reviewOwner: reviewRequired ? 'counsel' : null,
    };
  });
}

function observationProvenance({ export: exportRef, filters, reportingEffort, records }) {
  return {
    export: exportRef, filters, reportingEffort, speciesAbsence: 'not-inferred',
    records: records.map(({ id, quality, license, location, photo }) => ({
      id, quality, license, selected: quality === filters.quality,
      // No coordinates are needed for the frozen region-level provenance report.
      location: { visibility: location.visibility, region: location.region },
      photo: photo && (photo.redistributable
        ? { disposition: 'reference-only', license: photo.license, ref: photo.ref }
        : { disposition: 'omitted', license: photo.license }),
    })),
  };
}

function welfareAddendum(record) {
  return {
    ...record, findings: ['alternativesRationale', 'welfareReviewer']
      .filter(field => !record[field]).map(field => ({ field, status: 'open' })),
    approval: 'not-issued',
  };
}

function datasetImpact({ sources, controls, runs }) {
  const samePin = (a, b) => a.id === b.id && a.revision === b.revision;
  const forSource = (control, source) => control.datasetId === source.id && control.revision === source.revision;
  const dispositions = runs.map(({ inputs, ...run }) => {
    const inputReviews = inputs.map(input => {
      const source = sources.find(record => samePin(record, input));
      if (!source) throw new Error('Unknown dataset pin');
      const scoped = controls.filter(control => forSource(control, source) && control.project === run.project);
      const highFindings = scoped.filter(control => control.severity === 'high' &&
        (control.status !== 'recorded' || !control.evidence)).map(control => control.id);
      return { ...source, controlIds: scoped.map(control => control.id), highFindings,
        disposition: !scoped.length || highFindings.length ? 'blocked' : 'control-evidence-recorded' };
    });
    return { ...run, inputs: inputReviews, disposition: inputReviews.some(input => input.disposition === 'blocked')
      ? 'blocked' : 'control-evidence-recorded' };
  });
  return {
    runs: dispositions,
    findings: controls.filter(control => control.severity === 'high' &&
      (control.status !== 'recorded' || !control.evidence)).map(control => {
      const source = sources.find(record => forSource(control, record));
      if (!source) throw new Error('Unknown control dataset pin');
      return { ...control, owner: source.owner, status: 'open', dependentRuns: dispositions
        .filter(run => run.inputs.some(input => samePin(input, source)))
        .map(run => ({ id: run.id, project: run.project, disposition: run.disposition })) };
    }),
  };
}

function riskRegister(risks) {
  return risks.map(risk => ({ ...risk, residualRisk: 'open', mitigation: 'not-disposed', reviewOwner: risk.owner }));
}

export function checkGovernanceFixture(markdown) {
  if (!Buffer.isBuffer(markdown) || markdown.length > 16 * 1024) throw new Error('Expected bundled fixture bytes');
  const blocks = [...markdown.toString('utf8').replace(/\r\n/g, '\n').matchAll(/\n```json\n([\s\S]*?)\n```(?=\n|$)/g)];
  if (blocks.length !== 1) throw new Error('Expected one JSON fixture');
  const sha256 = createHash('sha256').update(blocks[0][1]).digest('hex');
  if (sha256 !== fixtureSha256) throw new Error('Fixture SHA-256 mismatch');
  const { fixtureId, ai, observations, welfare, datasets, risks } = JSON.parse(blocks[0][1]);
  return {
    fixtureId, fixtureSha256: sha256, status: 'open-review-findings', authority: 'none-conferred',
    ai: triageAI(ai), observations: observationProvenance(observations), welfare: welfareAddendum(welfare),
    datasetImpact: datasetImpact(datasets), risks: riskRegister(risks),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 2) throw new Error('Expected no arguments');
    console.log(JSON.stringify(checkGovernanceFixture(readFileSync(fixture)), null, 2));
    process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
