import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const asset = new URL('../../../skills/research-deck-assembly/assets/evidence-linked-talk-decisions.md', import.meta.url);
// Pins cover the exact UTF-8 JSON block (no fences or final newline, LF on all platforms).
const pins = {
  measurement: '82d03ffff11d333585d0e8c3bc30be606f26187e5f4a8b4ac57abb81dc2ecc33',
  paper: '8b74fc78b0b3f15be92c79dcfb254613de692bd8e19d5a355037fc1855487c07',
  resources: 'b8ea8f11829384f314698cdb54d60cc62fe46f195aba748215b079a46d3baee6',
  conference: '7b5869b15f79c09cc6a86450c4f6b854e0ce2cf0c26db9a32451120adc5cffda',
};
const bytes = readFileSync(asset);
assert.ok(bytes.length <= 16 * 1024);
const markdown = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
const blocks = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)].map(([, body]) => body);
assert.equal(blocks.length, Object.keys(pins).length);

function requirePin(body, pin) {
  assert.equal(createHash('sha256').update(body).digest('hex'), pin, 'stale talk packet');
  return JSON.parse(body);
}

const packets = Object.fromEntries(Object.entries(pins).map(([id, pin], i) => {
  const packet = requirePin(blocks[i], pin);
  assert.equal(packet.id, id);
  return [id, packet];
}));

function resolve(packet, loc) {
  const [ , revision, field] = /^([a-z-]+-v[1-9]\d*)#\/([a-z]+)$/.exec(loc) ?? [];
  assert.ok(Object.hasOwn(packet.records, revision), `unresolved record: ${loc}`);
  assert.ok(Object.hasOwn(packet.records[revision], field), `unresolved field: ${loc}`);
  const passage = packet.records[revision][field];
  assert.ok(typeof passage === 'string' && passage.length > 0);
  return passage;
}

function assemble(packet) {
  const { main, notes, backup = [], cuts = [] } = packet;
  const ids = main.map(slide => slide.id);
  const allIds = [...ids, ...backup.map(slide => slide.id)];
  assert.equal(new Set(allIds).size, allIds.length, 'duplicate slide ID');
  assert.deepEqual(notes.map(note => note.slideId).sort(), ids.toSorted(), 'one note per slide ID');
  const byId = new Map(notes.map(note => [note.slideId, note]));
  const slides = main.map(slide => {
    const note = byId.get(slide.id);
    assert.ok(slide.title && slide.show.length && note.cue);
    assert.ok(slide.show.every(loc => note.refs.includes(loc)), `note misses on-slide source: ${slide.id}`);
    return { ...slide, displayed: slide.show.map(loc => resolve(packet, loc)),
      spoken: note.refs.map(loc => resolve(packet, loc)), cue: note.cue };
  });
  return { slides, backup: backup.map(slide => {
    assert.ok(slide.title && slide.question.endsWith('?') && slide.refs.length);
    return { ...slide, answer: slide.refs.map(loc => resolve(packet, loc)) };
  }), cuts: cuts.map(cut => {
    assert.ok(ids.includes(cut.slideId) && cut.remove && cut.reason);
    return cut;
  }) };
}

function timing(slides, budget) {
  assert.ok(Number.isSafeInteger(budget) && budget > 0);
  let total = 0;
  const endpoints = slides.map(({ seconds }) => {
    assert.ok(Number.isSafeInteger(seconds) && seconds > 0);
    return total += seconds;
  });
  return { endpoints, total, excess: Math.max(0, total - budget) };
}

test('82606143a95c original: explain the reading and end with an evidence-backed decision', () => {
  const packet = packets.measurement;
  assert.match(packet.audience, /no instrument background/);
  // Note order must not define slide order.
  const { slides } = assemble({ ...packet, notes: packet.notes.toReversed() });
  const [unit, reading, choice] = slides;
  assert.deepEqual(slides.map(row => row.id), ['unit', 'reading', 'choice']);
  assert.deepEqual(unit.displayed, ['Offset is the gap from the target mark, in millimetres.']);
  assert.match(unit.cue, /target mark before naming the unit/);
  assert.deepEqual(reading.show, ['readout-v1#/reading', 'repeat-rule-v2#/threshold']);
  assert.equal(choice.title, 'Should we repeat before proceeding?');
  assert.deepEqual(choice.displayed, ['Repeat once now, or proceed with the first reading.']);
  const [readingText, ruleText] = reading.displayed;
  const actual = Number(/(\d+) mm/.exec(readingText)?.[1]);
  const threshold = Number(/above (\d+) mm/.exec(ruleText)?.[1]);
  assert.ok(actual > threshold);
  assert.equal(choice.recommendation, `Repeat once now: ${actual} mm exceeds the ${threshold} mm repeat threshold.`);
  assert.deepEqual(choice.spoken, [...choice.displayed, readingText, ruleText]);
  assert.match(choice.cue, /pause for a decision/);
});

test('7ebde8f3a29d original: timed assertions, two distinct checks, mapped notes and cuts', () => {
  const packet = packets.paper;
  const { slides, backup, cuts } = assemble(packet);
  assert.equal(packet.budget, 360);
  assert.deepEqual(timing(slides, packet.budget), { endpoints: [50, 180, 245, 310, 360], total: 360, excess: 0 });
  const [, primary, practice, median, boundary] = slides;
  assert.deepEqual([primary, practice, median].map(slide => slide.title), [
    'Sorting took less time with the divider', 'The direction held without practice rounds', 'The direction held with medians',
  ]);
  assert.deepEqual([primary, practice, median, boundary].map(slide => slide.spoken), [
    ['The divider run took 8 seconds less on average.'],
    ['After excluding practice rounds, the difference was 6 seconds less.'],
    ['Using medians instead of means, the difference was 5 seconds less.'],
    ['These were bench tasks, not field trials.'],
  ]);
  assert.deepEqual(backup.map(slide => slide.answer), [practice.displayed, [...primary.displayed, ...median.displayed]]);
  assert.deepEqual(cuts.map(({ slideId, remove }) => [slideId, remove]), [
    ['setup', 'Second verbal walkthrough of the sorting task'], ['median', 'Verbal refresher on computing a median'],
  ]);
});

test('dc2c061aec7c original: milestone and deviation resolve to exact records before the allocation ask', () => {
  const { slides } = assemble(packets.resources);
  assert.deepEqual(slides.map(slide => slide.show), [
    ['plan-v3#/milestone'], ['run-log-v4#/observed', 'run-log-v4#/deviation'],
    ['allocation-v1#/request', 'allocation-v1#/tradeoff', 'allocation-v1#/review'],
  ]);
  const [plan, deviation, decision] = slides;
  assert.match(plan.displayed[0], /20 labels by day 5/);
  assert.deepEqual(deviation.spoken, [plan.displayed[0], 'At day 5, 14 labels passed validation.',
    'Six labels remain in the manual-check queue.']);
  assert.equal(decision.title, 'Can the project lead approve the two-hour move today?');
  assert.deepEqual(decision.displayed, ['Move two analyst hours from template cleanup to the manual checks tomorrow.',
    'Template cleanup would move to the following day.', "At tomorrow's check-in, report how many of the six cleared validation."]);
  assert.match(decision.cue, /approve or defer today/);
});

test('7892523098a3 original: seven-minute slot flags excess without losing pilot uncertainty', () => {
  const packet = packets.conference;
  const { slides, backup, cuts } = assemble(packet);
  assert.equal(packet.budget, 420);
  assert.deepEqual(timing(slides, packet.budget), { endpoints: [110, 355, 440], total: 440, excess: 20 });
  const qualifier = 'The small pilot leaves the size of the improvement uncertain.';
  assert.deepEqual(slides[1].displayed, ['With the guide, participants found two more cards on average.', qualifier]);
  assert.deepEqual(slides[1].spoken, slides[1].displayed);
  assert.deepEqual(slides[2].spoken, [qualifier]);
  assert.deepEqual(backup.map(({ question, answer }) => [question, answer]), [
    ['Was the guide tried at another site?', ['The pilot used volunteers from one lab; no second site was tested.']],
  ]);
  const [{ slideId, seconds }] = cuts;
  assert.equal(slideId, 'setup');
  const revised = slides.map(slide => slide.id === slideId ? { ...slide, seconds: slide.seconds - seconds } : slide);
  assert.deepEqual(timing(revised, packet.budget), { endpoints: [90, 335, 420], total: 420, excess: 0 });
  assert.deepEqual(revised.slice(1), slides.slice(1), 'keep result and qualifiers unchanged');
});

test('changed passage bytes, wrong record revision, missing note source and note mismatch fail', () => {
  assert.throws(() => requirePin(blocks[3].replace('small pilot', 'large study'), pins.conference), /stale talk packet/);
  const stale = structuredClone(packets.resources);
  stale.records['run-log-v5'] = stale.records['run-log-v4'];
  delete stale.records['run-log-v4'];
  assert.throws(() => assemble(stale), /unresolved record: run-log-v4/);
  const droppedQualifier = structuredClone(packets.conference);
  droppedQualifier.notes[1].refs.pop();
  assert.throws(() => assemble(droppedQualifier), /note misses on-slide source: result/);
  const wrongNote = structuredClone(packets.paper);
  wrongNote.notes[1].slideId = 'setup';
  assert.throws(() => assemble(wrongNote), /one note per slide ID/);
});
