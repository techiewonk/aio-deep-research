import { structuralAudit } from './check-constrained-equation-and-derivative-narrowing.mjs';

const labels = ['worksheet', 'quiz'];

// The mutant omits consecutive duplicates in the input, not just duplicates in the output.
function aggregateTrace(input, omitConsecutiveDuplicates = false) {
  const output = [];
  const prefixLengths = [0];
  for (const [i, label] of input.entries()) {
    if (!omitConsecutiveDuplicates || i === 0 || input[i - 1] !== label) output.push(label);
    prefixLengths.push(output.length);
  }
  return prefixLengths;
}

export function listLengthReceipt() {
  const alphabet = [...labels];
  const maxLength = 3;
  const rows = [];
  let layer = [[]];
  for (let length = 0; length <= maxLength; length++) {
    for (const input of layer) {
      rows.push({ input, expected: Array.from({ length: input.length + 1 }, (_, i) => i),
        baseline: aggregateTrace(input), mutant: aggregateTrace(input, true) });
    }
    if (length < maxLength) layer = layer.flatMap(input => alphabet.map(label => [...input, label]));
  }
  const witness = rows.find(row => row.expected.some((n, i) => row.mutant[i] !== n));
  return { alphabet, maxLength, rows, witness };
}

export function structuralReceipt() {
  const baseline = structuralAudit();
  // The audited source and target are chains of size three and two, respectively.
  // Check an additional unary operation, chain reversal, on every source element.
  const image = x => Math.floor(x / 2);
  const reversal = [0, 1, 2].map(input => ({ input, mappedSourceResult: image(2 - input),
    targetResult: 1 - image(input) }));
  const reversalWitness = reversal.find(row => row.mappedSourceResult !== row.targetResult) ?? null;
  return {
    pairsChecked: baseline.pairsChecked,
    order: baseline.orderPreserved ? 'preserved' : 'not-preserved',
    maxToNaturalJoin: baseline.operations[0].candidates.includes('naturalJoin') ? 'preserved' : 'not-preserved',
    equality: baseline.equality,
    reversal,
    reversalStatus: reversalWitness ? 'not-preserved' : 'preserved',
    reversalWitness,
    cyclicSuccessor: baseline.operations[1].status,
    equivalence: baseline.equality.status === 'not-reflected' || reversalWitness ? 'rejected' : 'unknown',
    retained: [baseline.orderPreserved && 'order-preserving',
      baseline.operations[0].candidates.includes('naturalJoin') && 'max-preserving for natural join'].filter(Boolean),
  };
}
