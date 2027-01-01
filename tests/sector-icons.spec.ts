import { expect, test, type Locator, type Page } from '@playwright/test';
import { incidents } from '../src/lib/incidents.ts';

const verified = incidents.filter(({ status }) => status === 'verificado');
const signals = incidents.filter(({ status }) => status !== 'verificado');
const registryTable = (page: Page) =>
  page.getByRole('table', { name: 'Incidentes publicados' });

async function sectorDrawing(organization: Locator) {
  const icon = organization.locator('svg');
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute('aria-hidden', 'true');
  await expect(icon).toHaveAttribute('focusable', 'false');
  await expect(organization.locator('img, svg image, svg use')).toHaveCount(0);
  const drawing = await icon.locator('path').getAttribute('d');
  expect(drawing).toBeTruthy();
  return drawing;
}

test('cada organización del registro tiene el icono decorativo de su sector', async ({ page }) => {
  await page.goto('/');
  const table = registryTable(page);
  await expect(table.getByRole('link')).toHaveCount(verified.length);
  const drawings = new Map<string, string | null>();
  for (const incident of verified) {
    const href = `/brechas/${incident.slug}/`;
    const link = page.getByRole('link', { name: incident.organization, exact: true }).and(page.locator(`[href="${href}"]`));
    const cell = table.getByRole('cell').filter({ has: link });
    await expect(cell.getByRole('link', { name: incident.organization, exact: true })).toHaveAttribute('href', href);
    const drawing = await sectorDrawing(cell);
    if (drawings.has(incident.sector)) expect(drawing).toBe(drawings.get(incident.sector));
    drawings.set(incident.sector, drawing);
  }

  const featured = page.getByRole('region', { name: /^(Incidentes verificados de mayor riesgo|Últimos incidentes verificados)$/ });
  for (const card of await featured.getByRole('article').all()) {
    const href = await card.getByRole('link').getAttribute('href');
    const sector = verified.find(({ slug }) => `/brechas/${slug}/` === href)!.sector;
    expect(await sectorDrawing(card)).toBe(drawings.get(sector));
  }
});

test('cada ficha conserva el icono de su organización', async ({ page }) => {
  const drawings = new Map<string, string | null>();
  for (const incident of verified) {
    await page.goto(`/brechas/${incident.slug}/`);
    const organization = page.locator('.incident-org');
    await expect(organization).toHaveText(incident.organization);
    const drawing = await sectorDrawing(organization);
    if (drawings.has(incident.sector)) expect(drawing).toBe(drawings.get(incident.sector));
    drawings.set(incident.sector, drawing);
  }
});

test('filtrar y restablecer el sector conserva los iconos del registro', async ({ page }) => {
  await page.goto('/');
  const table = registryTable(page);
  const sector = verified[0].sector;
  const expected = verified.filter(incident => incident.sector === sector);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  const filter = page.getByRole('combobox', { name: 'Sector', exact: true });
  await filter.selectOption(sector);
  await expect(table.getByRole('link')).toHaveText(expected.map(({ organization }) => organization));
  await expect(table.locator('tbody svg[aria-hidden="true"]')).toHaveCount(expected.length);
  await filter.selectOption('');
  await expect(table.getByRole('link')).toHaveCount(verified.length);
  await expect(table.locator('tbody svg[aria-hidden="true"]')).toHaveCount(verified.length);
});

test('las señales muestran el mismo icono decorativo por sector en la portada y el listado', async ({ page }) => {
  await page.goto('/');
  const drawings = new Map<string, string | null>();
  const section = page.getByRole('region', { name: 'Señales no confirmadas' });

  for (const [route, entries] of [['/', signals.slice(0, 3)], ['/en-verificacion/', signals]] as const) {
    if (route !== '/') await page.goto(route);
    await expect(section.getByRole('article')).toHaveCount(entries.length);
    for (const [index, signal] of entries.entries()) {
      const card = section.getByRole('article').nth(index);
      const organization = card.locator('.pending-org');
      await expect(organization).toHaveText(signal.organization);
      await expect(card.getByText(`${signal.sector} · ${signal.type}`, { exact: true })).toBeVisible();
      const drawing = await sectorDrawing(organization);
      if (drawings.has(signal.sector)) expect(drawing).toBe(drawings.get(signal.sector));
      drawings.set(signal.sector, drawing);
    }
    expect(await section.evaluate(region => region.scrollWidth <= region.clientWidth)).toBe(true);
  }
});
