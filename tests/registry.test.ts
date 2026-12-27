import test from "node:test";
import assert from "node:assert/strict";
import { incidents } from "../src/lib/incidents.ts";
import type { Incident } from "../src/lib/incidents.ts";
import {
  filterRegistryIncidents,
  formatIncidentDate,
  getOrganizationKind,
  getRisk,
  organizationKindLabel,
  recentSevereIncidents,
  riskLabel,
  toClientRecords,
  toPublicIncidents,
  toRegistryIncident,
} from "../src/components/RegistryModel.ts";
import { publicIncidents } from "../src/components/RegistryData.ts";

function registryFixture(
  overrides: Record<string, unknown> = {},
): Incident {
  return {
    slug: "ficticio-registro",
    organization: "Organización Ficticia Ejemplo",
    title: "Incidente ficticio de prueba",
    incidentDate: "2026-12-20",
    publishedDate: "2026-12-21",
    summary: "Resumen ficticio para pruebas del registro.",
    sector: "Finanzas",
    type: "Phishing",
    status: "verificado",
    compromisedData: ["correos"],
    sources: [{ label: "Fuente ficticia", url: "https://example.org/nota" }],
    ...overrides,
  } as unknown as Incident;
}

test("production registry exposes exactly the verified catalog records (S3)", () => {
  const verified = incidents.filter((incident) => incident.status === "verificado");
  assert.deepEqual(publicIncidents, verified);
  assert.deepEqual(toPublicIncidents(incidents), verified);
  assert.deepEqual(toClientRecords(publicIncidents).map((record) => record.slug), verified.map((record) => record.slug));
});

test("los riesgos editoriales evaluados se publican sin inferir los casos inciertos", () => {
  for (const [slug, expected] of [
    ["mescyt-correo-comprometido-2024", "bajo"],
    ["bankingly-exposicion-datos-2024", "alto"],
    ["altice-exposicion-parcial-2026", undefined],
    ["edesur-ransomware-2025", undefined],
    ["salud-publica-filtracion-vacunacion-2024", undefined],
  ] as const) {
    const incident = publicIncidents.find((item) => item.slug === slug);
    assert.ok(incident, `Falta ${slug} en el registro público`);
    assert.equal(getRisk(incident), expected);
  }
});

test("metadatos: no infiere organización ni riesgo y muestra No evaluado (S3)", () => {
  const banco = registryFixture({
    organization: "Banco Ficticio Nacional",
    title: "Aviso del Ministerio Ficticio",
  });
  assert.equal(getOrganizationKind(banco), undefined);
  assert.equal(getRisk(banco), undefined);
  assert.equal(organizationKindLabel(getOrganizationKind(banco)), "No evaluado");
  assert.equal(riskLabel(getRisk(banco)), "No evaluado");

  for (const [risk, expected] of [
    ["bajo", "Bajo"],
    ["medio", "Medio"],
    ["alto", "Alto"],
    ["muy-alto", "Muy alto"],
  ] as const) {
    assert.equal(riskLabel(risk), expected);
  }
  assert.equal(organizationKindLabel("empresa"), "Empresa");
  assert.equal(organizationKindLabel("institucion"), "Institución");
});

test("toRegistryIncident conserva metadatos válidos y descarta valores inválidos", () => {
  const valid = toRegistryIncident(
    registryFixture({ organizationKind: "empresa", risk: "muy-alto" }),
  );
  assert.equal(valid.organizationKind, "empresa");
  assert.equal(valid.risk, "muy-alto");

  const invalid = toRegistryIncident(
    registryFixture({ organizationKind: "gobierno", risk: "critico" }),
  );
  assert.equal(invalid.organizationKind, undefined);
  assert.equal(invalid.risk, undefined);
  assert.equal("organizationKind" in invalid, false);
  assert.equal("risk" in invalid, false);
});

test("solo registros verificados son públicos y nunca se embeben borradores", () => {
  const all = [
    registryFixture({ slug: "ficticio-verificado" }),
    registryFixture({
      slug: "ficticio-en-verificacion",
      status: "en-verificacion",
      organization: "Borrador En Verificación Ficticio",
    }),
    registryFixture({
      slug: "ficticio-no-verificado",
      status: "no-verificado",
      organization: "Borrador No Verificado Ficticio",
    }),
  ];

  const publicOnes = toPublicIncidents(all);
  assert.deepEqual(
    publicOnes.map((incident) => incident.slug),
    ["ficticio-verificado"],
  );

  const client = toClientRecords(all);
  assert.deepEqual(
    client.map((incident) => incident.slug),
    ["ficticio-verificado"],
  );
  const serialized = JSON.stringify(client);
  assert.equal(serialized.includes("Borrador En Verificación Ficticio"), false);
  assert.equal(serialized.includes("Borrador No Verificado Ficticio"), false);
  assert.equal("sources" in client[0], false);
});

test("pestañas: filtra por tipo de organización sin inferirlo", () => {
  const all = toPublicIncidents([
    registryFixture({
      slug: "ficticio-empresa",
      organization: "Empresa Ficticia",
      organizationKind: "empresa",
    }),
    registryFixture({
      slug: "ficticio-institucion",
      organization: "Institución Ficticia",
      organizationKind: "institucion",
    }),
    registryFixture({
      slug: "ficticio-sin-clase",
      organization: "Banco Ficticio Sin Clasificar",
    }),
  ]);

  const brechas = filterRegistryIncidents(all, { view: "brechas" });
  assert.deepEqual(
    brechas.map((incident) => incident.slug),
    ["ficticio-empresa", "ficticio-institucion", "ficticio-sin-clase"],
  );

  const empresas = filterRegistryIncidents(all, { view: "empresas" });
  assert.deepEqual(
    empresas.map((incident) => incident.slug),
    ["ficticio-empresa"],
  );

  const instituciones = filterRegistryIncidents(all, {
    view: "instituciones",
  });
  assert.deepEqual(
    instituciones.map((incident) => incident.slug),
    ["ficticio-institucion"],
  );
});

test("buscador y filtros de fecha, sector, tipo y verificación (S4)", () => {
  const all = toPublicIncidents([
    registryFixture({
      slug: "ficticio-clinica",
      organization: "Clínica Ficticia Norte",
      title: "Fuga de credenciales ficticia",
      summary: "Phishing simulado con verificación documental.",
      sector: "Salud",
      type: "Phishing",
      incidentDate: "2026-11-15",
      publishedDate: "2026-11-16",
      compromisedData: ["correos electrónicos"],
    }),
    registryFixture({
      slug: "ficticio-escuela",
      organization: "Escuela Ficticia Sur",
      title: "Incidente de ransomware ficticio",
      summary: "Caso de prueba sin personas reales.",
      sector: "Educación",
      type: "Ransomware",
      incidentDate: "2026-12-01",
      publishedDate: "2026-12-02",
      compromisedData: ["documentos"],
    }),
  ]);

  assert.deepEqual(
    filterRegistryIncidents(all, { query: "CLINICA" }).map((i) => i.slug),
    ["ficticio-clinica"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, { query: "verificacion" }).map((i) => i.slug),
    ["ficticio-clinica"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, { sector: "Educación" }).map((i) => i.slug),
    ["ficticio-escuela"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, { type: "Phishing" }).map((i) => i.slug),
    ["ficticio-clinica"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, { status: "verificado" }).map((i) => i.slug),
    ["ficticio-clinica", "ficticio-escuela"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, { status: "no-verificado" }),
    [],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, {
      from: "2026-12-01",
      to: "2026-12-31",
    }).map((i) => i.slug),
    ["ficticio-escuela"],
  );
  assert.deepEqual(
    filterRegistryIncidents(all, {
      view: "empresas",
      query: "clinica",
    }),
    [],
  );
  assert.throws(
    () => filterRegistryIncidents(all, { from: "2026-02-30" }),
    /Invalid filter date: /,
  );
});

test("sección de graves recientes: solo verificados alto/muy alto de últimos 30 días", () => {
  const now = new Date("2026-12-24T12:00:00.000Z");
  const all = toPublicIncidents([
    registryFixture({
      slug: "ficticio-muy-alto-reciente",
      incidentDate: "2026-12-20",
      publishedDate: "2026-12-21",
      risk: "muy-alto",
    }),
    registryFixture({
      slug: "ficticio-alto-reciente",
      incidentDate: "2026-12-21",
      publishedDate: "2026-12-22",
      risk: "alto",
    }),
    registryFixture({
      slug: "ficticio-alto-limite",
      incidentDate: "2026-11-24",
      publishedDate: "2026-11-25",
      risk: "alto",
    }),
    registryFixture({
      slug: "ficticio-alto-expirado",
      incidentDate: "2026-11-23",
      publishedDate: "2026-11-24",
      risk: "alto",
    }),
    registryFixture({
      slug: "ficticio-medio-reciente",
      incidentDate: "2026-12-23",
      publishedDate: "2026-12-23",
      risk: "medio",
    }),
    registryFixture({
      slug: "ficticio-sin-riesgo",
      incidentDate: "2026-12-23",
      publishedDate: "2026-12-23",
    }),
    registryFixture({
      slug: "ficticio-alto-borrador",
      incidentDate: "2026-12-22",
      publishedDate: "2026-12-22",
      risk: "alto",
      status: "en-verificacion",
    }),
    registryFixture({
      slug: "ficticio-alto-futuro",
      incidentDate: "2026-12-25",
      publishedDate: "2026-12-25",
      risk: "alto",
    }),
  ]);

  const severe = recentSevereIncidents(all, now);
  assert.deepEqual(
    severe.map((incident) => incident.slug),
    [
      "ficticio-muy-alto-reciente",
      "ficticio-alto-reciente",
      "ficticio-alto-limite",
    ],
  );
  assert.equal(
    severe.some((incident) => incident.status !== "verificado"),
    false,
  );
});

test("formato de fecha en español y helper puro no muta la lista", () => {
  assert.equal(formatIncidentDate("2026-12-05"), "5 dic 2026");
  assert.equal(formatIncidentDate("2026-03-10"), "10 mar 2026");

  const all = toPublicIncidents([registryFixture()]);
  const snapshot = structuredClone(all);
  const filtered = filterRegistryIncidents(all, { query: "ficticio" });
  assert.deepEqual(all, snapshot);
  assert.notEqual(filtered, all);
});
