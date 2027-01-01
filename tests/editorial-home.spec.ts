import { expect, test } from '@playwright/test';
import { incidents, STATUS_LABELS } from '../src/lib/incidents.ts';

const verified = incidents.filter(({ status }) => status === 'verificado');
const signals = incidents.filter(({ status }) => status !== 'verificado');
const verifiedPaths = verified.map(({ slug }) => `/brechas/${slug}/`);

test('la portada destaca hasta cuatro fichas verificadas con iconos de sector y enlaces accesibles (S1, S2, S5)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /últimos 30 días/i })).toHaveCount(0);
  const severe = (['muy-alto', 'alto'] as const).flatMap(risk => verified
    .filter(incident => incident.risk === risk)
    .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate) || a.slug.localeCompare(b.slug)));
  const expected = (severe.length ? severe : verified).slice(0, 4);
  const recent = page.getByRole('region', { name: /^(Incidentes verificados de mayor riesgo|Últimos incidentes verificados)$/ });
  if (!expected.length) {
    await expect(recent).toHaveCount(0);
    return;
  }

  await expect(recent).toHaveAccessibleName(severe.length ? 'Incidentes verificados de mayor riesgo' : 'Últimos incidentes verificados');
  const cards = recent.getByRole('list').getByRole('article');
  await expect(cards).toHaveCount(expected.length);
  const icons = new Map<string, string>();
  for (const [index, incident] of expected.entries()) {
    const card = cards.nth(index);
    const link = card.getByRole('heading', { level: 3 }).getByRole('link', { name: incident.organization, exact: true });
    await expect(card.getByText(incident.title, { exact: true })).toHaveCount(0);
    await expect(link).toHaveAttribute('href', `/brechas/${incident.slug}/`);
    await expect(card.getByText(incident.sector, { exact: true })).toBeVisible();
    await expect(card.getByText('Verificado', { exact: true })).toBeVisible();
    const riskLabels = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto', 'muy-alto': 'Muy alto' };
    await expect(card.getByText(`Riesgo: ${incident.risk ? riskLabels[incident.risk] : 'No evaluado'}`, { exact: true })).toBeVisible();
    await expect(card.locator('time')).toHaveAttribute('datetime', incident.incidentDate);
    if (incident.compromisedData.length) {
      const [first, second, ...rest] = incident.compromisedData;
      const summary = [first, second].filter(Boolean).join(', ') + (rest.length ? ` y ${rest.length} más` : '');
      await expect(card.getByText(summary, { exact: true })).toBeVisible();
    } else {
      await expect(card.getByText(/^Datos afectados:/)).toHaveCount(0);
    }
    const icon = card.locator('svg');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(icon.locator('image, use')).toHaveCount(0);
    if (['Gobierno', 'Telecomunicaciones'].includes(incident.sector)) {
      const drawing = await icon.innerHTML();
      if (icons.has(incident.sector)) expect(drawing).toBe(icons.get(incident.sector));
      icons.set(incident.sector, drawing);
    }
  }
  expect(new Set(icons.values()).size).toBe(icons.size);
  expect(await recent.evaluate(region => region.scrollWidth <= region.clientWidth)).toBe(true);
  const alignment = await cards.evaluateAll(items => items.map(card => {
    const { top, bottom } = card.getBoundingClientRect();
    return { top, bottom, footer: card.querySelector('footer')!.getBoundingClientRect().bottom };
  }));
  if (page.viewportSize()!.width >= 1100) {
    expect(new Set(alignment.map(card => card.top)).size).toBe(1);
    expect(new Set(alignment.map(card => card.bottom)).size).toBe(1);
    expect(new Set(alignment.map(card => card.footer)).size).toBe(1);
  } else {
    expect(new Set(alignment.map(card => card.top)).size).toBe(expected.length);
  }
  const firstLink = cards.first().getByRole('link');
  await page.keyboard.press('Tab');
  await firstLink.focus();
  await expect(firstLink).toBeFocused();
  await expect(firstLink).toHaveCSS('outline-style', 'solid');
  await expect(cards.first()).toHaveCSS('transition-property', 'none');
});

test('el registro principal conserva todas las fichas verificadas en orden', async ({ page }) => {
  await page.goto('/');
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
