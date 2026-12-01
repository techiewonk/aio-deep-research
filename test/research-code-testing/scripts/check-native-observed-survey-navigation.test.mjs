import { test } from 'node:test';
import { optIn, runNativeSurvey } from '../../../skills/research-code-testing/scripts/check-native-observed-survey-navigation.mjs';

const [chromium, scratch] = optIn.map(name => process.env[name]);

test('native research browser journey: session isolation, survey Skip, archive navigation, and suite audit', {
  skip: !(chromium || scratch) && `Set ${optIn.join(' and ')} to opt in`,
  timeout: 90000,
}, async t => {
  t.diagnostic(JSON.stringify(await runNativeSurvey(chromium, scratch)));
});
