import assert from 'node:assert/strict';
import test from 'node:test';
import type { Incident } from '../src/lib/incidents.ts';
import { summarizeHomeStatistics, summarizeStatistics } from '../src/lib/statistics.ts';

function record(fields: Partial<Incident> = {}): Incident {
  return {
    slug: 'ficha-de-prueba',
    organization: 'Organización de prueba',
    title: 'Incidente de prueba',
    summary: 'Ficha para probar el recuento.',
    incidentDate: '2025-01-01',
    publishedDate: '2025-02-01',
    sector: 'Salud',
    type: 'Exposición de datos',
    status: 'verificado',
    compromisedData: ['Sin determinar'],
    sources: [{ label: 'Fuente de prueba', url: 'https://example.org' }],
    ...fields,
  };
}

test('la mesa cuenta fichas verificadas, no años sin fichas ni fechas de publicación como incidentes', () => {
  const catalog = [
    record({ incidentDate: '2025-02-01', publishedDate: '2025-02-10' }),
    record({ incidentDate: '2022-12-31', publishedDate: '2026-01-01', sector: 'Gobierno', type: 'Ransomware' }),
    record({ sector: 'Energía', type: 'Ransomware', affectedPeople: 0 }),
    record({ affectedPeople: 12 }),
    record({ status: 'en-verificacion', incidentDate: '2027-01-01', publishedDate: '2027-02-01', sector: 'Educación', affectedPeople: 99 }),
    record({ status: 'no-verificado', incidentDate: '2023-01-01', publishedDate: '2028-01-01', type: 'Filtración de datos', affectedPeople: 99 }),
  ];
  const snapshot = structuredClone(catalog);

  assert.deepEqual(summarizeStatistics(catalog), {
    total: 4,
    latestPublication: '2026-01-01',
    byYear: [['2022', 1], ['2025', 3]],
    bySector: [['Salud', 2], ['Energía', 1], ['Gobierno', 1]],
    byType: [['Exposición de datos', 2], ['Ransomware', 2]],
    withAffectedPeople: 2,
  });
  assert.deepEqual(catalog, snapshot);
});

test('las gráficas del inicio separan verificadas y señales en verificación por año y tipo', () => {
  const catalog = [
    record({ incidentDate: '2026-02-01', type: 'Ransomware' }),
    record({ incidentDate: '2025-03-01', type: 'Filtración de datos', status: 'en-verificacion' }),
    record({ incidentDate: '2025-04-01', type: 'Ransomware', status: 'no-verificado' }),
  ];
  const snapshot = structuredClone(catalog);
  assert.deepEqual(summarizeHomeStatistics(catalog), {
    verified: 1,
    pending: 2,
    total: 3,
    byYear: [
      { label: '2026', verified: 1, pending: 0, total: 1 },
      { label: '2025', verified: 0, pending: 2, total: 2 },
    ],
    maxYearTotal: 2,
    byType: [
      { label: 'Ransomware', verified: 1, pending: 1, total: 2 },
      { label: 'Filtración de datos', verified: 0, pending: 1, total: 1 },
    ],
  });
  assert.deepEqual(catalog, snapshot);
});

test('el máximo anual incluye todos los empates sin cambiar el orden cronológico inverso', () => {
  const { byYear, maxYearTotal } = summarizeHomeStatistics([
    record({ incidentDate: '2024-01-01', status: 'en-verificacion' }),
    record({ incidentDate: '2026-01-01' }),
    record({ incidentDate: '2024-02-01', status: 'no-verificado' }),
    record(),
    record({ status: 'en-verificacion' }),
  ]);

  assert.deepEqual(byYear.map(({ label, total }) => [label, total]), [
    ['2026', 1], ['2025', 2], ['2024', 2],
  ]);
  assert.equal(maxYearTotal, 2);
});

test('sin fichas verificadas no hay series, clasificación ni fecha de publicación', () => {
  const empty = {
    total: 0,
    latestPublication: null,
    byYear: [],
    bySector: [],
    byType: [],
    withAffectedPeople: 0,
  };

  assert.deepEqual(summarizeStatistics([]), empty);
  assert.deepEqual(summarizeStatistics([record({ status: 'en-verificacion' })]), empty);
});
