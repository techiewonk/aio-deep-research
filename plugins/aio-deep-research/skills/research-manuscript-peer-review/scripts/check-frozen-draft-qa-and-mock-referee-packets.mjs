import { createHash } from 'node:crypto';

// This replay accepts only its original fictional source, not arbitrary manuscript files.
export const draft = String.raw`\section{Methods}

P1. We define the residual offset as observed minus predicted output. We summarize it using MO.

P2. The remaining offset is summarized as the median offset (MO). Equation ?? (\eqref{eq:offset}) defines the underlying residual.

\begin{equation}
r = y - \hat{y}
\end{equation}

\section{Results}

P3. The results are listed in the table. We also mention the mean offset (MO).

P4. The adjustment may reduce the residual offset in the toy example. The marker \(z is illustrative.

P5. Regression table note: r is the predicted output.
`;
export const sha256 = text => createHash('sha256').update(text).digest('hex');
const draftSha256 = sha256(draft);

function locate(source, passage, quote) {
  const lines = source.split('\n');
  const index = lines.findIndex(line => line.startsWith(passage));
  const line = lines[index];
  const column = line?.indexOf(quote) ?? -1;
  if (column < 0 || line.lastIndexOf(quote) !== column) throw new Error('Expected one anchored fixture span.');
  const start = Buffer.byteLength(lines.slice(0, index).join('\n')) + (index ? 1 : 0) + Buffer.byteLength(line.slice(0, column));
  return { paragraph: /^P\d+/.exec(passage)?.[0] ?? null, line: index + 1, column: column + 1,
    start, end: start + Buffer.byteLength(quote), before: quote };
}

export function reviewFrozenDraft(source) {
  if (source !== draft) throw new Error('Select only the original frozen fictional draft.');
  const at = (passage, quote) => locate(source, passage, quote);
  const term = at('P2.', 'remaining offset');
  const reference = at('P2.', String.raw`Equation ?? (\eqref{eq:offset})`);
  const unlabelled = at('\\end{equation}', '\\end{equation}');
  const equation = at('r = ', String.raw`r = y - \hat{y}`);
  const confidence = at('P4.', 'may reduce');
  const cosmetic = at('P3.', 'The results are listed in the table.');
  return {
    draftSha256,
    build: 'not-run',
    findings: [
      { id: 'TERM', kind: 'terminology', at: term, basis: at('P1.', 'the residual offset as observed minus predicted output'),
        suggestion: 'Restore the defined term without changing its definition.' },
      { id: 'REF', kind: 'reference-integrity', at: reference, basis: unlabelled,
        observation: 'Literal source placeholder; eq:offset has no matching label at the intended equation. Render not checked.' },
      { id: 'ABBR-FIRST', kind: 'undefined-first-use', at: at('P1.', 'MO'), basis: at('P2.', 'median offset (MO)'),
        suggestion: 'Confirm the intended expansion before editing first use.' },
      { id: 'ABBR-CONFLICT', kind: 'contradictory-expansion', at: at('P3.', 'mean offset (MO)'), basis: at('P2.', 'median offset (MO)'),
        suggestion: 'Ask which statistic was used; do not standardize by guessing.' },
      { id: 'CONF', kind: 'meaning-change', at: confidence, proposed: 'does reduce', disposition: 'blocked',
        basis: 'The language-only request supplies no support for strengthening the draft qualification.' },
      { id: 'DELIM', kind: 'syntax', at: at('P4.', '\\('),
        basis: 'The inline math opener has no matching closer in this fixture paragraph.',
        status: 'source-observed/compiler-unconfirmed' },
      { id: 'SYMBOL', kind: 'meaning-mismatch', at: at('P5.', 'r is the predicted output'), basis: equation,
        suggestion: 'Reconcile the note with the equation; do not silently redefine r.' },
      { id: 'STYLE', kind: 'cosmetic', at: cosmetic, suggestion: 'The table lists the results.' },
    ],
    proposals: [
      { id: 'term', ...term, after: 'residual offset' },
      { id: 'reference', ...reference, after: String.raw`Equation \eqref{eq:offset}` },
      { id: 'label', ...unlabelled, after: String.raw`\label{eq:offset}` + '\n' + unlabelled.before },
      { id: 'style', ...cosmetic, after: 'The table lists the results.' },
      { id: 'confidence', ...confidence, after: 'does reduce' },
    ],
    protectedEquation: equation,
  };
}

export function draftMockRefereePackets(invitation, loadAttachment) {
  // Check metadata before even invoking the fixture attachment reader.
  if (invitation?.scope !== 'fictional-local' || invitation.aiProcessingPermitted !== true) {
    return { status: 'blocked-before-attachment' };
  }
  if (loadAttachment() !== draft) throw new Error('Select only the original fictional attachment.');
  const methods = () => ({ id: 'METHOD-1', at: locate(draft, 'P1.', 'We summarize it using MO.'),
    request: 'Specify how the summary was computed; the methods do not identify the statistic.' });
  return { status: 'local-drafts-only', transmission: 'not-attempted',
    author: { kind: 'author-draft', draftSha256, findings: [methods()] },
    editor: { kind: 'confidential-editor-draft', draftSha256, findings: [methods()],
      disclosure: 'Fictional conflict: the mock referee helped design the toy worksheet.',
      recommendation: { signed: false, proposed: 'request-methods-clarification', findingIds: ['METHOD-1'] } },
  };
}
