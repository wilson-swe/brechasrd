import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { incidents, STATUS_LABELS } from '../src/lib/incidents.ts';

const signals = incidents.filter(({ status }) => status !== 'verificado');

test('cada señal identifica su estado y su fecha de referencia sin alterar sus fuentes', async ({ page }) => {
  await page.goto('/en-verificacion/');
  const section = page.getByRole('region', { name: 'Señales no confirmadas' });
  const cards = section.getByRole('article');
  await expect(cards).toHaveCount(signals.length);

  for (const [index, signal] of signals.entries()) {
    const card = cards.nth(index);
    await expect(card.getByRole('heading', { name: signal.title, exact: true })).toBeVisible();
    await expect(card.getByText('Estado de la señal:', { exact: true })).toBeVisible();
    await expect(card.getByText(STATUS_LABELS[signal.status], { exact: true })).toBeVisible();
    await expect(card.getByText('Fecha de referencia:', { exact: true })).toBeVisible();
    await expect(card.locator('time')).toHaveAttribute('datetime', signal.incidentDate);
    await expect(card.getByText(signal.organization, { exact: true })).toBeVisible();
    await expect(card.getByText(`${signal.sector} · ${signal.type}`, { exact: true })).toBeVisible();
    await expect(card.getByText(signal.summary, { exact: true })).toBeVisible();
    await expect(card.getByText(`Datos señalados: ${signal.compromisedData.join(', ')}`, { exact: true })).toBeVisible();
    await expect(card.getByText(/^Riesgo:/)).toHaveCount(0);

    const sources = card.getByRole('list', { name: 'Fuentes públicas:' }).getByRole('link');
    await expect(sources).toHaveText(signal.sources.map(({ label }) => label));
    expect(await sources.evaluateAll(links => links.map(link => link.getAttribute('href'))))
      .toEqual(signal.sources.map(({ url }) => url));
  }
});

test('las fuentes caben en móvil y tienen foco visible sin animación con movimiento reducido', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Señales no confirmadas' });
  const lastCard = section.getByRole('article').last();
  const sources = lastCard.getByRole('list', { name: 'Fuentes públicas:' }).getByRole('link');
  await expect(sources.first()).toBeVisible();
  expect((await sources.first().boundingBox())?.height).toBeGreaterThanOrEqual(24);
  await sources.last().focus();
  await expect(sources.last()).toBeFocused();
  await expect(sources.last()).toHaveCSS('outline-style', 'solid');
  await expect(sources.last()).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Tab');
  const more = section.getByRole('link', { name: 'Ver más de En verificación' });
  await expect(more).toBeFocused();
  await expect(more).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/en-verificacion/');

  for (const theme of ['dark', 'light']) {
    if (theme === 'light') {
      await page.evaluate(() => localStorage.setItem('brechasrd-theme', 'light'));
      await page.reload();
    }
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    expect(await section.evaluate(region => region.scrollWidth <= region.clientWidth)).toBe(true);
    const report = await new AxeBuilder({ page }).include('#en-verificacion')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  }
});
