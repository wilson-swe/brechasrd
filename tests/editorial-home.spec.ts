import { expect, test } from '@playwright/test';
import { incidents, STATUS_LABELS } from '../src/lib/incidents.ts';

const verified = incidents.filter(({ status }) => status === 'verificado');
const signals = incidents.filter(({ status }) => status !== 'verificado');
const verifiedPaths = verified.map(({ slug }) => `/brechas/${slug}/`);

test('la portada destaca solo fichas verificadas, incluso cuando no hay casos graves recientes', async ({ page }) => {
  await page.goto('/');
  const recent = page.getByRole('region', { name: /verificados.*últimos 30 días/i });
  await expect(recent.getByRole('heading', { level: 2 })).toBeVisible();
  const links = await recent.getByRole('article').getByRole('link').all();
  for (const link of links) expect(verifiedPaths).toContain(await link.getAttribute('href'));
  if (!links.length && verified.length) {
    await expect(recent.getByText('Sin casos graves verificados')).toBeVisible();
    await expect(recent.getByRole('link', { name: verified[0].title })).toHaveAttribute('href', verifiedPaths[0]);
    await expect(recent.locator('time')).toHaveAttribute('datetime', verified[0].incidentDate);
  }

  const registry = page.getByRole('region', { name: 'Registro de incidentes', exact: true });
  await expect(registry.getByRole('heading', { name: 'Registro de incidentes verificados' })).toBeVisible();
  const entries = registry.getByRole('table').getByRole('link');
  await expect(entries).toHaveCount(verified.length);
  expect(await entries.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(verifiedPaths);
});

test('la portada anticipa las señales más recientes y el listado conserva sus estados y fuentes', async ({ page }) => {
  await page.goto('/');
  const preview = page.getByRole('region', { name: 'Señales no confirmadas' });
  await expect(preview.getByRole('article').getByRole('heading')).toHaveText(signals.slice(0, 3).map(s => s.title));
  await page.goto('/en-verificacion/');
  const cards = page.getByRole('main').getByRole('article');
  await expect(cards).toHaveCount(signals.length);
  for (const [index, signal] of signals.entries()) {
    const card = cards.nth(index);
    await expect(card.getByRole('heading')).toHaveText(signal.title);
    await expect(card.getByText(STATUS_LABELS[signal.status], { exact: true })).toBeVisible();
    expect(await card.getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href'))))
      .toEqual(signal.sources.map(source => source.url));
  }
});
