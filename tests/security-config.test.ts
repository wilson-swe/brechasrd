import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

test('CI actions are pinned to immutable commit SHAs', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const actions = [...workflow.matchAll(/^\s*uses:\s*([^\s#]+)/gm)].map(match => match[1]);
  assert.ok(actions.length > 0);
  for (const action of actions) assert.match(action, /@[a-f0-9]{40}$/);
});

test('CSP permits form submissions only to self and the public Follow.it endpoint', () => {
  const component = readFileSync('src/components/SubscribeAlerts.astro', 'utf8');
  const action = component.match(/<form\b[^>]*\baction="([^"]+)"/)?.[1];
  assert.equal(action, 'https://api.follow.it/subscription-form/j1.eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIiwia2lkIjoiazEifQ..yInxUAJz-GNvtlvO.i3PhIf659fU7AonOaRi6q0HprOWjdVP2P8i4s0VTqMRLCH8CRlm26CJFUqsSCwrNrdL3GXxscmC-TtWZ.yfRJNZMNrmyHX5582uEr6Q/8');
  const headers = readFileSync('public/_headers', 'utf8');
  const directives = [...headers.matchAll(/\bform-action ([^;\r\n]+)/g)];
  assert.deepEqual(directives.map(([, sources]) => sources.split(/\s+/)), [["'self'", action]]);
});
