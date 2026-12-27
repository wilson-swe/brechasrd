import assert from 'node:assert/strict';
import test from 'node:test';
import { incidents } from '../src/lib/incidents.ts';
import { pendingIncidents, publicIncidents } from '../src/components/RegistryData.ts';
import { summarizeStatistics } from '../src/lib/statistics.ts';

test('las señales en verificación quedan fuera del registro verificado y de las estadísticas', () => {
  assert.ok(pendingIncidents.length > 0);
  assert.ok(pendingIncidents.every((incident) => incident.status !== 'verificado'));
  assert.ok(publicIncidents.every((incident) => incident.status === 'verificado'));

  const pendingSlugs = new Set(pendingIncidents.map((incident) => incident.slug));
  assert.ok(publicIncidents.every((incident) => !pendingSlugs.has(incident.slug)));
  assert.equal(summarizeStatistics(incidents).total, publicIncidents.length);
  assert.equal(summarizeStatistics(incidents).total, 12);
});
