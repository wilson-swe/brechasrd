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

test('VIVA Dominicana figura solo como señal con una investigación atribuida a su fuente', () => {
  const viva = pendingIncidents.find(({ organization }) => organization === 'VIVA Dominicana');
  assert.ok(viva, 'falta la señal de VIVA Dominicana');
  assert.equal(viva.status, 'en-verificacion');
  assert.equal(viva.incidentDate, '2026-12-21');
  assert.match(viva.summary, /VIVA Dominicana.*investiga una posible exposición/);
  assert.match(viva.summary, /No se ha confirmado.*qué información/);
  assert.match(viva.summary, /no precisó cuántos clientes/);
  assert.deepEqual(viva.compromisedData, ['sin confirmar']);
  assert.equal(viva.affectedPeople, undefined);
  assert.equal(viva.risk, undefined);
  assert.deepEqual(viva.sources, [{
    label: 'En Evidencia (21 dic 2026)',
    url: 'https://enevidencia.com/noticia/viva-investiga-posible-exposicion-de-datos-de-sus-clientes-ea4bdca5',
  }, {
    label: 'El Testigo — reporte original (21 dic 2026)',
    url: 'https://eltestigo.com/viva-investiga-posible-exposicion-de-datos-de-sus-clientes',
  }]);
});

test('ITLA atribuye sus conclusiones a la investigación con el CNCS sin confirmar una filtración', () => {
  const itla = pendingIncidents.find(({ slug }) => slug === 'itla-presunto-incidente-2026');
  assert.ok(itla);
  assert.equal(itla.status, 'no-verificado');
  assert.match(itla.summary, /Centro Nacional de Ciberseguridad/);
  assert.match(itla.summary, /no evidenciaban extracción/);
  assert.equal(publicIncidents.some(({ slug }) => slug === itla.slug), false);
});

test('Santiago figura como señal de acceso al portal público, no como filtración de datos', () => {
  const slug = 'alcaldia-santiago-acceso-portal-2026';
  const santiago = pendingIncidents.find((incident) => incident.slug === slug);
  assert.ok(santiago, 'falta la señal de la Alcaldía de Santiago');
  assert.equal(santiago.status, 'en-verificacion');
  assert.equal(santiago.incidentDate, '2026-12-21');
  assert.equal(santiago.type, 'Acceso no autorizado');
  assert.match(santiago.summary, /mensaje no autorizado en el portal público/);
  assert.match(santiago.summary, /Según la Alcaldía, no se vieron afectados los sistemas internos ni los datos/);
  assert.deepEqual(santiago.compromisedData, ['sin datos comprometidos, según la Alcaldía']);
  assert.equal(santiago.affectedPeople, undefined);
  assert.equal(santiago.risk, undefined);
  assert.deepEqual(santiago.sources.map(({ url }) => url), [
    'https://elnuevodiario.com.do/alcaldia-de-santiago-informa-sobre-acceso-no-autorizado-a-su-portal-web/',
    'https://cdn.com.do/nacionales/alcaldia-de-santiago-corrige-acceso-no-autorizado-a-su-portal-web/',
  ]);
  assert.equal(publicIncidents.some((incident) => incident.slug === slug), false);
});

for (const { slug, date, status, source, claim, previousDates } of [
  {
    slug: 'jce-negativa-reporte-diciembre-2026',
    date: '2026-12-14',
    status: 'no-verificado',
    source: {
      label: 'Acento — comunicado de la JCE (14 dic 2026)',
      url: 'https://acento.com.do/actualidad/jce-reitera-que-sus-bases-de-datos-no-han-sido-vulneradas-ante-informaciones-difundidas-en-redes-sociales-9808268.html',
    },
    claim: /la JCE negó que sus bases de datos hubieran sido vulneradas.*No se ha confirmado ninguna exposición vinculada a esta afirmación/,
    previousDates: ['2026-07-22', '2026-08-25'],
  },
  {
    slug: 'senasa-reclamacion-diciembre-2026',
    date: '2026-12-12',
    status: 'en-verificacion',
    source: {
      label: 'En Evidencia — reporte de la reclamación (12 dic 2026)',
      url: 'https://enevidencia.com/noticia/hacker-jarol1488-reaparece-y-asegura-haber-extraido-4-2-millones-de-registros-de-7bf6e0fd',
    },
    claim: /jarol1488 afirmó haber extraído 4,2 millones de registros vinculados al SeNaSa.*La extracción y la cifra no están confirmadas/,
    previousDates: ['2026-06-07'],
  },
]) {
  test(`${slug}: la fecha corresponde al reporte y no prueba un incidente distinto`, () => {
    const report = pendingIncidents.find((incident) => incident.slug === slug);
    assert.ok(report, `falta la señal ${slug}`);
    assert.equal(report.status, status);
    assert.equal(report.incidentDate, date);
    assert.equal(report.publishedDate, date);
    assert.match(report.summary, claim);
    assert.match(report.summary, /fecha del reporte público, no la de un incidente confirmado/);
    assert.match(report.summary, /podría estar relacionada con reportes anteriores o reutilizar datos ya mencionados; no se ha establecido un incidente distinto/);
    assert.deepEqual(report.compromisedData, ['sin confirmar']);
    assert.equal(report.affectedPeople, undefined);
    assert.equal(report.risk, undefined);
    assert.deepEqual(report.sources, [source]);
    assert.equal(publicIncidents.some((incident) => incident.slug === slug), false);
    const organizationDates = pendingIncidents
      .filter((incident) => incident.organization === report.organization)
      .map((incident) => incident.incidentDate);
    assert.ok(previousDates.every((previousDate) => organizationDates.includes(previousDate)));
  });
}
