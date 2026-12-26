import { expect, test } from '@playwright/test';
import { formatIncidentDate } from '../src/components/RegistryModel.ts';
import { incidents } from '../src/lib/incidents.ts';
import { summarizeStatistics } from '../src/lib/statistics.ts';

const stats = summarizeStatistics(incidents);

test('la mesa publica solo datos del catálogo y ofrece un equivalente textual de cada barra', async ({ page }) => {
  const response = await page.goto('/estadisticas/');
  expect(response?.status()).toBe(200);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Estadísticas' })).toBeVisible();
  await expect(main.getByText(/No es una estimación nacional/)).toBeVisible();

  if (!stats.latestPublication) {
    await expect(main.getByText('No hay registros verificados publicados para calcular estadísticas.')).toBeVisible();
    await expect(main.getByRole('region', { name: 'Fichas por año' })).toHaveCount(0);
    await expect(main.getByRole('link', { name: 'Años' })).toHaveCount(0);
    return;
  }

  const metrics = main.locator('dl');
  await expect(metrics.locator('dt')).toHaveText(['Fichas verificadas', 'Sectores documentados', 'Tipos de incidente']);
  await expect(metrics.locator('dd')).toHaveText([stats.total, stats.bySector.length, stats.byType.length].map(String));
  for (const [title, rows] of [
    ['Fichas por año', stats.byYear],
    ['Por sector', stats.bySector],
    ['Por tipo de incidente', stats.byType],
  ] as const) {
    const region = main.getByRole('region', { name: title, exact: true });
    const items = region.getByRole('list').getByRole('listitem');
    await expect(items).toHaveCount(rows.length);
    const maxCount = Math.max(...rows.map(([, count]) => count));
    for (const [index, [label, count]] of rows.entries()) {
      const item = items.nth(index);
      await expect(item.getByText(label, { exact: true })).toBeVisible();
      await expect(item).toContainText(`${count} ${count === 1 ? 'ficha' : 'fichas'}`);
      const bar = item.locator('[aria-hidden="true"]');
      const relativeWidth = await bar.evaluate(el =>
        el.firstElementChild!.getBoundingClientRect().width / el.getBoundingClientRect().width,
      );
      expect(relativeWidth).toBeCloseTo(count / maxCount);
    }
  }
  await expect(main.locator('time')).toHaveAttribute('datetime', stats.latestPublication);
  await expect(main.locator('time')).toHaveText(formatIncidentDate(stats.latestPublication));
  await expect(main.getByText('Ubicación por provincia · No disponible')).toBeVisible();
  await expect(main.getByText('Notificaciones oficiales · No disponible')).toBeVisible();
  await expect(main.getByText('Personas afectadas · Total no disponible')).toBeVisible();
  if (!stats.withAffectedPeople) {
    await expect(main.getByText(/Ausencia de dato no significa cero/)).toBeVisible();
  }
});

test('el alcance y la metodología funcionan con teclado y movimiento reducido, sin desbordar en ambos temas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/estadisticas/');
  const main = page.getByRole('main');
  const jump = main.getByRole('navigation', { name: 'Secciones de estadísticas' });
  for (const [name, anchor] of (stats.total ? [['Años', 'anios'], ['Desgloses', 'sectores'], ['Alcance', 'alcance']] : [['Alcance', 'alcance']])) {
    await jump.getByRole('link', { name, exact: true }).press('Enter');
    await expect(page).toHaveURL(new RegExp(`#${anchor}$`));
    await expect(main.locator(`#${anchor}`)).toBeFocused();
  }

  const summary = main.getByText('Cómo se hizo el recuento', { exact: true });
  const method = main.getByText(/El año se toma de la fecha del incidente/);
  await expect(method).toBeHidden();
  await summary.press('Enter');
  await expect(method).toBeVisible();
  expect(await method.evaluate(el => getComputedStyle(el.parentElement!, '::details-content').transitionDuration)).toBe('0s');
  await summary.press('Space');
  await expect(method).toBeHidden();

  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fits()).toBe(true);
  await page.evaluate(() => localStorage.setItem('brechasrd-theme', 'light'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await fits()).toBe(true);
});
