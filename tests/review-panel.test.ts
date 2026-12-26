import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createReviewPanelServer } from "../scripts/review-panel.ts";
import { parseLeads } from "../src/lib/discovery.ts";
import { parseIncidents } from "../src/lib/incidents.ts";
import { parseApprovals, SELF_CHECK_ITEMS } from "../src/lib/ingestion.ts";

const SOURCE_ID = "fuente-oficial";
const EXTERNAL_ID = "aviso-001";
const LEAD_URL = "https://example.org/aviso-001";

function validSource(): Record<string, unknown> {
  return {
    id: SOURCE_ID,
    name: "Fuente Oficial Ficticia",
    owner: "Entidad Ficticia",
    endpoint: "https://example.org/feed",
    license: "Licencia abierta ficticia",
    terms: "Términos ficticios revisados",
    approvedFields: ["organization", "organizationKind", "incidentDate", "sourceUrls"],
    maxRequestsPerDay: 4,
    reviewedAt: "2024-01-01",
    reReviewAt: "2099-12-31",
  };
}

function validLead(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sourceId: SOURCE_ID,
    externalId: EXTERNAL_ID,
    title: "Incidente ficticio en la cola",
    url: LEAD_URL,
    publishedDate: "2024-03-11",
    ...overrides,
  };
}

function validExistingIncident(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: "ficticio-anterior",
    organization: "Otra Organización Ficticia",
    title: "Incidente ficticio anterior",
    incidentDate: "2024-01-05",
    publishedDate: "2024-01-06",
    summary: "Resumen ficticio anterior.",
    sector: "Salud",
    type: "Phishing",
    status: "verificado",
    compromisedData: ["correos"],
    sources: [{ label: "Fuente previa ficticia", url: "https://example.org/previa" }],
    ...overrides,
  };
}

function validForm(overrides: Record<string, string | string[]> = {}): Record<string, string | string[]> {
  return {
    sourceId: SOURCE_ID,
    externalId: EXTERNAL_ID,
    slug: "ficticio-ejemplo",
    organization: "Organización Ficticia Ejemplo",
    title: "Incidente ficticio de prueba",
    incidentDate: "2024-03-10",
    publishedDate: "2024-03-12",
    summary: "Resumen ficticio de prueba.",
    sector: "Salud",
    type: "Phishing",
    organizationKind: "empresa",
    risk: "medio",
    affectedPeople: "25",
    compromisedData: "correos, teléfonos",
    sourceLabel: "Aviso ficticio",
    sourceUrl: LEAD_URL,
    editor: "Editora Ficticia",
    evidence: "Evidencia ficticia corroborada y derecho de respuesta documentado.",
    selfCheck: [...SELF_CHECK_ITEMS],
    ...overrides,
  };
}

function encodeForm(data: Record<string, string | string[]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else {
      params.append(key, value);
    }
  }
  return params.toString();
}

function setupFixture(
  t: TestContext,
  options: {
    leads?: Record<string, unknown>[];
    incidents?: Record<string, unknown>[] | null;
    withIncidentsDir?: boolean;
  } = {},
): {
  root: string;
  leadsPath: string;
  approvalsPath: string;
  incidentsPath: string;
} {
  const root = mkdtempSync(join(tmpdir(), "brechasrd-review-panel-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const privateDir = join(root, ".ingest");
  mkdirSync(privateDir, { recursive: true });
  writeFileSync(join(privateDir, "sources.json"), `${JSON.stringify([validSource()], null, 2)}\n`);
  writeFileSync(
    join(privateDir, "leads.json"),
    `${JSON.stringify(options.leads ?? [validLead()], null, 2)}\n`,
  );
  writeFileSync(join(privateDir, "approvals.json"), "[]\n");
  if (options.withIncidentsDir !== false) {
    const dataDir = join(root, "src", "data");
    mkdirSync(dataDir, { recursive: true });
    if (options.incidents !== null) {
      writeFileSync(
        join(dataDir, "incidents.json"),
        `${JSON.stringify(options.incidents ?? [], null, 2)}\n`,
      );
    }
  }
  return {
    root,
    leadsPath: join(privateDir, "leads.json"),
    approvalsPath: join(privateDir, "approvals.json"),
    incidentsPath: join(root, "src", "data", "incidents.json"),
  };
}

async function startPanel(
  t: TestContext,
  root: string,
): Promise<{ port: number; token: string; baseUrl: string }> {
  const { server, token } = createReviewPanelServer({ rootDir: root });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  t.after(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  );
  const { port } = server.address() as AddressInfo;
  return { port, token, baseUrl: `http://127.0.0.1:${port}` };
}

interface HttpResponse {
  status: number;
  body: string;
}

function request(
  port: number,
  options: {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        method: options.method ?? "GET",
        path: options.path,
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

function postHeaders(
  port: number,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    Host: `127.0.0.1:${port}`,
    Origin: `http://127.0.0.1:${port}`,
    "Content-Type": "application/x-www-form-urlencoded",
    ...extra,
  };
}

function readText(path: string): string | null {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

function tempFiles(directory: string): string[] {
  return readdirSync(directory).filter((name) => name.endsWith(".tmp"));
}

test("el panel exige token válido y rechaza Host u Origin ajenos en GET", async (t) => {
  const { root } = setupFixture(t);
  const { port, token, baseUrl } = await startPanel(t, root);

  const noToken = await request(port, { path: "/" });
  assert.equal(noToken.status, 403);
  const badToken = await request(port, { path: "/?token=incorrecto" });
  assert.equal(badToken.status, 403);
  const ok = await request(port, { path: `/?token=${token}` });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /Incidente ficticio en la cola/);
  assert.ok(ok.body.includes(`/approve?token=${token}`));

  const badHost = await request(port, {
    path: `/?token=${token}`,
    headers: { Host: `evil.example:${port}` },
  });
  assert.equal(badHost.status, 403);
  const badOrigin = await request(port, {
    path: `/?token=${token}`,
    headers: { Origin: "http://evil.example" },
  });
  assert.equal(badOrigin.status, 403);
  assert.equal(baseUrl, `http://127.0.0.1:${port}`);
});

test("POST autentica el token de la URL antes de leer el cuerpo", async (t) => {
  const { root } = setupFixture(t);
  const { port, token } = await startPanel(t, root);

  const bodyTokenOnly = encodeForm(validForm({ token }));
  const bodyOnly = await request(port, {
    method: "POST",
    path: "/approve",
    headers: postHeaders(port),
    body: bodyTokenOnly,
  });
  assert.equal(bodyOnly.status, 403);

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        method: "POST",
        path: "/approve?token=token-incorrecto",
        headers: postHeaders(port, { "Content-Length": "100000" }),
      },
      (res) => {
        res.resume();
        res.on("end", () => {
          try {
            assert.equal(res.statusCode, 403);
            req.destroy();
            finish();
          } catch (error) {
            finish(error);
          }
        });
      },
    );
    req.on("error", () => {
      // La petición se destruye tras recibir la respuesta; el error es esperado.
    });
    const timer = setTimeout(
      () => finish(new Error("El panel esperó al cuerpo antes de autenticar")),
      1000,
    );
    req.write("sourceId=fuente-oficial&partial=1");
  });
});

test("POST exige Content-Type de formulario y tamaño acotado", async (t) => {
  const { root, incidentsPath, approvalsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);
  const before = {
    incidents: readText(incidentsPath),
    approvals: readText(approvalsPath),
    leads: readText(leadsPath),
  };

  const wrongType = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port, { "Content-Type": "application/json" }),
    body: encodeForm(validForm()),
  });
  assert.equal(wrongType.status, 415);

  const missingType = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: {
      Host: `127.0.0.1:${port}`,
      Origin: `http://127.0.0.1:${port}`,
    },
    body: encodeForm(validForm()),
  });
  assert.equal(missingType.status, 415);

  const tooLarge = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: `summary=${"a".repeat(70_000)}`,
  });
  assert.equal(tooLarge.status, 413);

  assert.equal(readText(incidentsPath), before.incidents);
  assert.equal(readText(approvalsPath), before.approvals);
  assert.equal(readText(leadsPath), before.leads);
});

test("POST rechaza origen cruzado, Host ajeno y métodos no permitidos", async (t) => {
  const { root, incidentsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);
  const before = readText(incidentsPath);
  const body = encodeForm(validForm());

  const crossOrigin = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port, { Origin: "http://evil.example" }),
    body,
  });
  assert.equal(crossOrigin.status, 403);

  const missingOriginHeaders = postHeaders(port);
  delete missingOriginHeaders.Origin;
  const missingOrigin = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: missingOriginHeaders,
    body,
  });
  assert.equal(missingOrigin.status, 403);

  const badHost = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port, { Host: `evil.example:${port}` }),
    body,
  });
  assert.equal(badHost.status, 403);

  const wrongMethod = await request(port, {
    method: "PUT",
    path: `/?token=${token}`,
    headers: { Host: `127.0.0.1:${port}` },
  });
  assert.equal(wrongMethod.status, 405);
  assert.equal(readText(incidentsPath), before);
});

test("POST rechaza campos desconocidos, duplicados y opcionales inválidos sin publicar", async (t) => {
  const { root, incidentsPath, approvalsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);
  const before = {
    incidents: readText(incidentsPath),
    approvals: readText(approvalsPath),
    leads: readText(leadsPath),
  };

  const missingSelfCheck = validForm();
  delete missingSelfCheck.selfCheck;
  const cases: Array<{ name: string; form: Record<string, string | string[]> }> = [
    { name: "campo desconocido", form: { ...validForm(), extra: "1" } },
    {
      name: "campo duplicado",
      form: {
        ...validForm(),
        slug: ["ficticio-ejemplo", "ficticio-otro"],
      },
    },
    {
      name: "tipo de organización inválido",
      form: validForm({ organizationKind: "otra" }),
    },
    { name: "riesgo inválido", form: validForm({ risk: "critico" }) },
    { name: "afectados no numérico", form: validForm({ affectedPeople: "muchas" }) },
    { name: "afectados negativo", form: validForm({ affectedPeople: "-1" }) },
    { name: "afectados con espacios", form: validForm({ affectedPeople: " 25 " }) },
    {
      name: "afectados fuera de rango seguro",
      form: validForm({ affectedPeople: "9007199254740993" }),
    },
    {
      name: "comprobación desconocida",
      form: validForm({ selfCheck: [...SELF_CHECK_ITEMS, "item-inventado"] }),
    },
    {
      name: "comprobación duplicada",
      form: validForm({ selfCheck: [...SELF_CHECK_ITEMS, SELF_CHECK_ITEMS[0]] }),
    },
    {
      name: "comprobación ausente",
      form: missingSelfCheck,
    },
    {
      name: "comprobaciones incompletas",
      form: validForm({ selfCheck: SELF_CHECK_ITEMS.slice(0, 4) }),
    },
    {
      name: "resumen demasiado largo",
      form: validForm({ summary: "a".repeat(5001) }),
    },
    {
      name: "datos comprometidos con elemento vacío",
      form: validForm({ compromisedData: "correos, " }),
    },
  ];

  for (const entry of cases) {
    const response = await request(port, {
      method: "POST",
      path: `/approve?token=${token}`,
      headers: postHeaders(port),
      body: encodeForm(entry.form),
    });
    assert.equal(response.status, 400, entry.name);
    assert.equal(readText(incidentsPath), before.incidents, entry.name);
    assert.equal(readText(approvalsPath), before.approvals, entry.name);
    assert.equal(readText(leadsPath), before.leads, entry.name);
  }
});

test("POST rechaza aprobar una pista ausente o con URL ajena a la cola", async (t) => {
  const { root, incidentsPath, approvalsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);
  const before = {
    incidents: readText(incidentsPath),
    approvals: readText(approvalsPath),
    leads: readText(leadsPath),
  };

  const missingLead = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm({ externalId: "no-existe" })),
  });
  assert.equal(missingLead.status, 400);

  const changedUrl = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm({ sourceUrl: "https://example.org/otra-url" })),
  });
  assert.equal(changedUrl.status, 400);

  assert.equal(readText(incidentsPath), before.incidents);
  assert.equal(readText(approvalsPath), before.approvals);
  assert.equal(readText(leadsPath), before.leads);
});

test("POST no deja escrituras parciales cuando falla el guardado", async (t) => {
  const { root, approvalsPath, leadsPath } = setupFixture(t, {
    withIncidentsDir: false,
  });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src", "data"), "no es un directorio\n");
  const { port, token } = await startPanel(t, root);
  const before = {
    approvals: readText(approvalsPath),
    leads: readText(leadsPath),
  };

  const response = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm()),
  });
  assert.equal(response.status, 500);
  assert.equal(readText(approvalsPath), before.approvals);
  assert.equal(readText(leadsPath), before.leads);
  assert.equal(readFileSync(join(root, "src", "data"), "utf8"), "no es un directorio\n");
  assert.deepEqual(tempFiles(join(root, ".ingest")), []);
});

test("POST revierte el primer renombrado si falla el paso posterior de guardado", async (t) => {
  const { root, incidentsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const approvalsPath = join(root, ".ingest", "approvals.json");
  rmSync(approvalsPath);
  mkdirSync(approvalsPath);
  const { port, token } = await startPanel(t, root);
  const before = {
    incidents: readText(incidentsPath),
    leads: readText(leadsPath),
  };

  const response = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm()),
  });
  assert.equal(response.status, 500);
  assert.match(response.body, /No se modificó el registro/);
  assert.equal(readText(incidentsPath), before.incidents);
  assert.equal(readText(leadsPath), before.leads);
  assert.deepEqual(readdirSync(approvalsPath), []);
  assert.deepEqual(tempFiles(join(root, ".ingest")), []);
});

test("aplica Sec-Fetch-Site: acepta same-origin/none/ausente y rechaza cross-site o same-site", async (t) => {
  const { root, incidentsPath, approvalsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);
  const before = {
    incidents: readText(incidentsPath),
    approvals: readText(approvalsPath),
    leads: readText(leadsPath),
  };
  const body = encodeForm(validForm());

  for (const site of ["cross-site", "same-site"]) {
    const rejectedGet = await request(port, {
      path: `/?token=${token}`,
      headers: {
        Host: `127.0.0.1:${port}`,
        "Sec-Fetch-Site": site,
      },
    });
    assert.equal(rejectedGet.status, 403, `GET ${site}`);

    const rejectedPost = await request(port, {
      method: "POST",
      path: `/approve?token=${token}`,
      headers: postHeaders(port, { "Sec-Fetch-Site": site }),
      body,
    });
    assert.equal(rejectedPost.status, 403, `POST ${site}`);
  }

  for (const site of ["same-origin", "none"]) {
    const acceptedGet = await request(port, {
      path: `/?token=${token}`,
      headers: {
        Host: `127.0.0.1:${port}`,
        "Sec-Fetch-Site": site,
      },
    });
    assert.equal(acceptedGet.status, 200, `GET ${site}`);

    const acceptedPost = await request(port, {
      method: "POST",
      path: `/approve?token=${token}`,
      headers: postHeaders(port, { "Sec-Fetch-Site": site }),
      body: encodeForm(validForm({ risk: "critico" })),
    });
    assert.equal(acceptedPost.status, 400, `POST ${site}`);
  }

  const absentPost = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm({ risk: "critico" })),
  });
  assert.equal(absentPost.status, 400);

  assert.equal(readText(incidentsPath), before.incidents);
  assert.equal(readText(approvalsPath), before.approvals);
  assert.equal(readText(leadsPath), before.leads);
});

test("POST válido publica el caso, registra la aprobación y vacía la pista", async (t) => {
  const { root, incidentsPath, approvalsPath, leadsPath } = setupFixture(t, {
    incidents: [validExistingIncident()],
  });
  const { port, token } = await startPanel(t, root);

  const response = await request(port, {
    method: "POST",
    path: `/approve?token=${token}`,
    headers: postHeaders(port),
    body: encodeForm(validForm()),
  });
  assert.equal(response.status, 200);
  assert.match(response.body, /Caso publicado/);

  const incidents = parseIncidents(JSON.parse(readFileSync(incidentsPath, "utf8")));
  assert.deepEqual(
    incidents.map((incident) => incident.slug),
    ["ficticio-ejemplo", "ficticio-anterior"],
  );
  const published = incidents.find((incident) => incident.slug === "ficticio-ejemplo");
  assert.ok(published);
  assert.equal(published.organizationKind, "empresa");
  assert.equal(published.risk, "medio");
  assert.equal(published.affectedPeople, 25);
  assert.deepEqual(published.compromisedData, ["correos", "teléfonos"]);
  assert.deepEqual(published.sources, [{ label: "Aviso ficticio", url: LEAD_URL }]);

  const approvals = parseApprovals(JSON.parse(readFileSync(approvalsPath, "utf8")));
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].candidateKey, `${SOURCE_ID}:${EXTERNAL_ID}`);
  assert.equal(approvals[0].reviewMode, "solo");
  assert.deepEqual(approvals[0].selfCheck, [...SELF_CHECK_ITEMS]);

  const leads = parseLeads(JSON.parse(readFileSync(leadsPath, "utf8")));
  assert.deepEqual(leads, []);
  assert.deepEqual(tempFiles(join(root, ".ingest")), []);
  assert.deepEqual(tempFiles(join(root, "src", "data")), []);
});

test("el formulario publicado envía el token en la URL de acción", async (t) => {
  const { root } = setupFixture(t);
  const { port, token } = await startPanel(t, root);
  const page = await request(port, { path: `/?token=${token}` });
  assert.equal(page.status, 200);
  assert.ok(page.body.includes(`action="/approve?token=${token}"`));
});
