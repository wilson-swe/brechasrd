import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public registry is responsive, dark by default, and supports reduced motion', async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'brechasrd.com', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Incidentes verificados de mayor riesgo', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /organización/i })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /riesgo/i })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('registro.png'), fullPage: true });
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
});

async function expectRegistryRowsToFit(region: Locator, isMobile: boolean) {
  const table = region.getByRole('table', { name: 'Incidentes publicados' });
  const labels = ['Fecha', 'Organización', 'Datos afectados', 'Estado', 'Riesgo'];
  const headers = table.getByRole('columnheader');
  await expect(headers).toHaveCount(labels.length);
  for (const [index, label] of labels.entries()) {
    await expect(headers.nth(index)).toHaveAccessibleName(label);
  }
  await expect(headers.first()).toHaveAttribute('aria-sort', 'descending');
  const firstRow = table.getByRole('row').nth(1);
  await expect(firstRow.getByRole('cell')).toHaveCount(labels.length);

  const layoutProblems = await region.evaluate((el, mobile) => {
    const bounds = el.getBoundingClientRect();
    const problems: string[] = [];
    if (el.scrollWidth > el.clientWidth) problems.push(`registry scrolls (${el.scrollWidth}px > ${el.clientWidth}px)`);
    for (const row of el.querySelectorAll<HTMLTableRowElement>('tbody tr')) {
      const cells = [...row.cells];
      const tops = cells.map(cell => cell.getBoundingClientRect().top);
      if (!tops.every((top, index) => !index || (mobile ? top > tops[index - 1] : top === tops[0]))) {
        problems.push(`incident cells are not ${mobile ? 'stacked' : 'aligned'}: ${row.dataset.slug}`);
      }
      for (const cell of cells) {
        const text = document.createRange();
        text.selectNodeContents(cell);
        const cellBox = cell.getBoundingClientRect();
        for (const { left, right } of text.getClientRects()) {
          if (left < Math.max(bounds.left, cellBox.left, 0) - 1 ||
              right > Math.min(bounds.right, cellBox.right, document.documentElement.clientWidth) + 1) {
            problems.push(`clipped incident content: ${row.dataset.slug}, column ${cell.cellIndex + 1}`);
            break;
          }
        }
      }
    }
    return problems;
  }, isMobile);
  expect(layoutProblems).toEqual([]);

  const rowLabels = firstRow.locator('.registry-cell-label');
  await expect(rowLabels).toHaveText(labels);
  for (const label of await rowLabels.all()) {
    await expect(label).toHaveAttribute('aria-hidden', 'true');
    if (isMobile) await expect(label).toBeVisible();
    else await expect(label).toBeHidden();
  }
}

test('registry incident text fits without horizontal clipping and keeps keyboard access', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const region = page.getByRole('region', { name: 'Tabla del registro' });
  const filters = page.getByRole('button', { name: 'Filtros', exact: true });
  await expect(filters).toBeVisible();
  await expectRegistryRowsToFit(region, isMobile);

  await filters.press('Tab');
  await expect(region).toBeFocused();
  await page.keyboard.press('Tab');
  const incident = region.getByRole('link').first();
  await expect(incident).toBeFocused();
  await expect(incident).toHaveCSS('outline-style', 'solid');
});

test('returning to the registry keeps keyboard navigation without outlining the section', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('table').getByRole('link').first().click();
  await page.getByRole('link', { name: /volver al registro/i }).click();
  await expect(page).toHaveURL(/\/#registro$/);

  const registry = page.getByRole('region', { name: 'Registro de incidentes' });
  await expect(registry).toBeFocused();
  await expect(registry).toHaveCSS('outline-style', 'none');

  await page.keyboard.press('Tab');
  const firstView = page.getByRole('navigation', { name: 'Vista del registro' }).getByRole('link').first();
  await expect(firstView).toBeFocused();
  await expect(firstView).toHaveCSS('outline-style', 'solid');

  await page.getByRole('button', { name: 'Filtros', exact: true }).press('Tab');
  const scrollRegion = page.getByRole('region', { name: 'Tabla del registro' });
  await expect(scrollRegion).toBeFocused();
  await expect(scrollRegion).toHaveCSS('outline-style', 'solid');
});

test('registry search submits with Enter and reveals filters from the toolbar', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Buscar en el registro' });
  const icon = page.getByRole('button', { name: 'Enfocar el buscador' });
  const filters = page.getByRole('button', { name: 'Filtros', exact: true });
  await expect(search).toHaveAttribute('data-slot', 'input');
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0);
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await filters.click();
  await expect(filters).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Sector')).toBeVisible();
  await filters.click();
  await expect(page.getByLabel('Sector')).toBeHidden();
  await icon.click();
  await expect(search).toBeFocused();
  await expect(icon).toHaveCSS('color', 'rgb(206, 17, 38)');
  await expect(search).toHaveCSS('border-top-width', '0px');
  await expect(search).toHaveCSS('border-bottom-color', 'rgb(206, 17, 38)');
  await expect(search).toHaveCSS('outline-style', 'none');
  await search.fill('no existe en el registro');
  await search.press('Enter');
  const empty = page.getByRole('table').getByRole('cell', { name: /^Sin resultados/ });
  await expect(empty).toBeVisible();
  const columns = await page.getByRole('table').getByRole('columnheader').count();
  await expect(empty).toHaveAttribute('colspan', String(columns));
});

test('search icon focuses the registry search input on click', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Buscar en el registro' });
  await expect(page.getByRole('button', { name: 'Enfocar el buscador' }).locator('svg')).toHaveCount(1);
  await page.getByRole('button', { name: 'Enfocar el buscador' }).click();
  await expect(search).toBeFocused();
  await page.keyboard.type('phishing');
  await expect(search).toHaveValue('phishing');
});

test('registry tabs show catalog totals and rows show risk bars', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Vista del registro' });
  for (const name of ['Brechas', 'Empresas', 'Instituciones']) {
    await expect(tabs.getByRole('link', { name: new RegExp(`^${name} \\d+$`) })).toBeVisible();
  }
  const risk = page.locator('tbody .registry-risk').first();
  await expect(risk.locator('.risk-bars')).toHaveAttribute('aria-hidden', 'true');
  await expect(risk.locator('.risk-bars i')).toHaveCount(4);
});

test('registry tabs fit and work at 320px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The 320px viewport is tested in the mobile project');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Vista del registro' });
  const breaches = tabs.getByRole('link', { name: /^Brechas \d+$/ });
  const companies = tabs.getByRole('link', { name: /^Empresas \d+$/ });
  const institutions = tabs.getByRole('link', { name: /^Instituciones \d+$/ });
  await expect(breaches).toHaveAttribute('aria-current', 'true');
  for (const tab of [breaches, companies, institutions]) await expect(tab).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for (const tab of [breaches, companies, institutions]) {
    expect(await tab.evaluate(link => {
      const { left, right } = link.getBoundingClientRect();
      return left >= 0 && right <= document.documentElement.clientWidth;
    })).toBe(true);
  }

  await breaches.focus();
  await page.keyboard.press('Tab');
  await expect(companies).toBeFocused();
  await expect(companies).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(companies).toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveURL(/\?vista=empresas#registro$/);
  await page.keyboard.press('Tab');
  await expect(institutions).toBeFocused();
  await institutions.tap();
  await expect(institutions).toHaveAttribute('aria-current', 'true');
  await expect(companies).not.toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveURL(/\?vista=instituciones#registro$/);
});

test('registry keeps verification separate from risk when filtered', async ({ page }) => {
  await page.goto('/');
  const table = page.getByRole('table', { name: 'Incidentes publicados' });
  const search = page.getByRole('searchbox', { name: 'Buscar en el registro' });
  await expect(table.getByRole('columnheader', { name: 'Estado', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Riesgo', exact: true })).toBeVisible();

  for (const [org, risk] of [['Altice Dominicana', 'No evaluado'], ['Bankingly', 'Alto']]) {
    await search.fill(org);
    const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: org, exact: true }) });
    await expect(table.getByRole('row')).toHaveCount(2);
    await expect(row.getByRole('cell', { name: 'Verificado', exact: true })).toBeVisible();
    await expect(row.getByRole('cell', { name: risk, exact: true })).toBeVisible();
    await expect(row.getByText('Alcance por confirmar', { exact: true })).toHaveCount(0);
  }
});

test('incident detail keeps verification separate from risk and preserves evidence', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [slug, risk] of [
    ['altice-exposicion-parcial-2026', 'No evaluado'],
    ['bankingly-exposicion-datos-2024', 'Alto'],
  ]) {
    await page.goto(`/brechas/${slug}/`);
    const article = page.getByRole('article');
    const header = article.locator('header');
    await expect(header.getByText('Estado de verificación', { exact: true }).locator('..').getByText('Verificado', { exact: true })).toBeVisible();
    await expect(header.getByText('Nivel de riesgo', { exact: true }).locator('..').getByText(risk, { exact: true })).toBeVisible();
    await expect(article.getByText('Alcance por confirmar', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  await page.goto('/brechas/altice-exposicion-parcial-2026/');
  const data = page.getByRole('region', { name: 'Datos afectados', exact: true });
  await expect(data.getByRole('listitem')).toHaveText('datos parciales de clientes (no detallados)');
  const sources = page.getByRole('region', { name: 'Fuentes', exact: true });
  await expect(sources.getByRole('link', { name: 'El Nuevo Diario (19 dic 2026)', exact: true })).toHaveAttribute(
    'href', 'https://elnuevodiario.com.do/altice-anuncia-un-reforzamiento-de-la-seguridad-de-sus-sistemas-tras-exposicion-parcial-de-datos/',
  );
});

test('theme control shows sun and moon and switches themes', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('#theme');
  if (await page.locator('#menu').isVisible()) await page.locator('#menu').click();
  await expect(toggle.locator('.theme-sun')).toBeVisible();
  await expect(toggle.locator('.theme-moon')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

async function watchTransitions(target: Locator) {
  return target.evaluateHandle(el => {
    const properties: string[] = [];
    el.addEventListener('transitionrun', event => {
      if (event instanceof TransitionEvent && event.target === el) properties.push(event.propertyName);
    });
    return properties;
  });
}

test('sidebar shows the published counts and marks the current route', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const verified = await page.getByRole('table', { name: 'Incidentes publicados' })
    .getByRole('row').filter({ has: page.getByRole('cell', { name: 'Verificado', exact: true }) }).count();
  expect(verified).toBeGreaterThan(0);
  const sidebar = page.getByRole('navigation', { name: 'Principal' });
  const menu = page.getByRole('button', { name: 'Menú' });
  if (isMobile) await menu.press('Enter');
  const breaches = sidebar.getByRole('link', { name: 'Brechas', exact: true });
  const pending = sidebar.getByRole('link', { name: 'En verificación', exact: true });
  await expect(breaches).toHaveAttribute('href', '/');
  await expect(breaches.getByText(String(verified), { exact: true })).toBeVisible();
  await expect(breaches).toHaveAttribute('aria-current', 'page');
  await expect(breaches).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(pending).toHaveAttribute('href', '/en-verificacion/');
  if (!isMobile) {
    const panel = page.getByRole('complementary').filter({ has: sidebar });
    const bounds = await panel.boundingBox();
    expect(bounds!.x).toBeGreaterThan(0);
    expect(bounds!.y).toBeGreaterThan(0);
    await expect(panel).not.toHaveCSS('border-radius', '0px');
  }
  await pending.press('Enter');
  await expect(page).toHaveURL(/\/en-verificacion\/$/);
  const pendingTotal = await page.getByRole('main').getByRole('article').count();
  expect(pendingTotal).toBeGreaterThan(0);
  if (isMobile) await menu.press('Enter');
  await expect(pending.getByText(String(pendingTotal), { exact: true })).toBeVisible();
  await expect(pending).toHaveAttribute('aria-current', 'page');
  await expect(breaches).not.toHaveAttribute('aria-current');
});

test('sidebar links to the RSS feed and source code', async ({ page, isMobile, request }) => {
  await page.goto('/');
  if (isMobile) await page.getByRole('button', { name: 'Menú' }).press('Enter');
  const sidebar = page.getByRole('navigation', { name: 'Principal' });
  const rss = sidebar.getByRole('link', { name: 'Canal RSS', exact: true });
  const source = sidebar.getByRole('link', { name: 'Código fuente', exact: true });
  await expect(rss).toBeVisible();
  await expect(rss).toHaveAttribute('href', '/rss.xml');
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', 'https://github.com/wilson-swe/brechasrd');
  const feed = await request.get('/rss.xml');
  expect(feed.ok()).toBe(true);
  expect(feed.headers()['content-type']).toMatch(/(?:rss|xml)/);
  expect(await feed.text()).toContain('<rss');
});

test('sidebar disclosures are keyboard operable and respect motion preferences', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  if (isMobile) await page.getByRole('button', { name: 'Menú' }).press('Enter');
  const sidebar = page.getByRole('navigation', { name: 'Principal' });
  const registry = sidebar.locator('summary').filter({ hasText: /^Registro$/ });
  const active = sidebar.getByRole('link', { name: 'Brechas', exact: true });
  const project = sidebar.locator('summary').filter({ hasText: /^Proyecto$/ });
  const projectLink = sidebar.getByRole('link', { name: 'Metodología', exact: true });
  await expect(active).toBeVisible();
  await expect(projectLink).toBeVisible();
  await expect(sidebar.locator('summary')).toHaveText(['Registro', 'Seguridad digital', 'Proyecto']);
  if (isMobile) {
    for (const target of [registry, active, project]) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const disclosure = project.locator('..');
  const duration = () => disclosure.evaluate(el => getComputedStyle(el, '::details-content').transitionDuration);
  expect(await duration()).not.toBe('0s');
  await project.press('Enter');
  await expect(projectLink).toBeHidden();
  await expect(project).toBeFocused();
  await expect(active).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await duration()).toBe('0s');
  await project.press('Space');
  await page.keyboard.press('Tab');
  await expect(projectLink).toBeFocused();
});

test('desktop sidebar collapses and expands with motion, keeping rail links usable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop sidebar control');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const panel = page.getByRole('complementary').filter({ has: page.getByRole('navigation', { name: 'Principal' }) });
  const main = page.getByRole('main');
  const toggle = panel.getByRole('button', { name: 'Plegar panel' });
  const expand = panel.getByRole('button', { name: 'Expandir panel' });
  const nav = panel.getByRole('navigation', { name: 'Principal' });
  const methodology = nav.getByRole('link', { name: 'Metodología', exact: true });
  const search = nav.getByRole('link', { name: 'Buscar', exact: true });
  const searchLabel = search.getByText('Buscar', { exact: true });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveAttribute('aria-controls', 'navigation');
  await expect(page.getByRole('button', { name: 'Menú' })).toHaveCount(0);
  await nav.locator('summary').filter({ hasText: /^Proyecto$/ }).press('Enter');
  await expect(methodology).toHaveCount(0);
  const expandedPanel = (await panel.boundingBox())!;
  const expandedMain = (await main.boundingBox())!;
  const transitions = await watchTransitions(panel);

  await toggle.press('Enter');
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(expand).toBeFocused();
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'width').length)).toBe(1);
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeLessThan(expandedPanel.width / 2);
  await expect.poll(async () => (await main.boundingBox())!.x).toBeLessThan(expandedMain.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(main.getByRole('table')).toBeVisible();
  await expect(methodology).toBeVisible();
  await expect(search.locator('svg')).toBeVisible();
  await expect(searchLabel).toHaveCSS('opacity', '0');
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('link', { name: 'BrechasRD, inicio' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  const labelOnScreen = (label: Locator) => label.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2) === el;
  });
  await expect.poll(() => labelOnScreen(searchLabel)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(searchLabel).toHaveCSS('opacity', '0');
  await expect(search).toBeFocused();
  await methodology.hover();
  const methodologyLabel = methodology.getByText('Metodología', { exact: true });
  await expect.poll(() => labelOnScreen(methodologyLabel)).toBe(true);
  await search.click();
  await expect(page).toHaveURL(/#registro$/);

  await expand.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toBeFocused();
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'width').length)).toBe(2);
  await expect.poll(async () => (await panel.boundingBox())!.width).toBe(expandedPanel.width);
  await expect.poll(async () => (await main.boundingBox())!.x).toBe(expandedMain.x);
  await expect(methodology).toHaveCount(0);
  await expect(searchLabel).toBeVisible();
});

test('desktop sidebar changes layout without motion when reduced motion is requested', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop sidebar control');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const panel = page.getByRole('complementary').filter({ has: page.getByRole('navigation', { name: 'Principal' }) });
  const main = page.getByRole('main');
  const toggle = panel.getByRole('button', { name: 'Plegar panel' });
  const expand = panel.getByRole('button', { name: 'Expandir panel' });
  await expect(toggle).toBeVisible();
  const initial = (await panel.boundingBox())!.width;
  await toggle.click();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(expand).toBeFocused();
  await expect(panel).toHaveCSS('transition-duration', '0s');
  await expect(main).toHaveCSS('transition-duration', '0s');
  expect((await panel.boundingBox())!.width).toBeLessThan(initial / 2);
  await expand.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toBeFocused();
  expect((await panel.boundingBox())!.width).toBe(initial);
});

test('sidebar Buscar uses the existing registry search', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?q=Altice');
  const registry = page.getByRole('region', { name: 'Registro de incidentes' });
  const sidebar = page.getByRole('navigation', { name: 'Principal' });
  const menu = page.getByRole('button', { name: 'Menú' });
  if (isMobile) await menu.press('Enter');
  const link = sidebar.getByRole('link', { name: 'Buscar', exact: true });
  const search = page.getByRole('searchbox', { name: 'Buscar en el registro' });
  await expect(link).toHaveAttribute('href', '#registro');
  if (isMobile) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.press('Enter');
  await expect(page).toHaveURL(/\/\?q=Altice#registro$/);
  await expect(registry).toBeFocused();
  await expect(search).toHaveValue('Altice');
  await expect(page.getByRole('searchbox')).toHaveCount(1);
  if (isMobile) await expect(menu).toHaveAttribute('aria-expanded', 'false');

  await page.goto('/alertas/');
  if (isMobile) await menu.press('Enter');
  await expect(link).toHaveAttribute('href', '/#registro');
  await link.press('Enter');
  await expect(page).toHaveURL(/\/#registro$/);
  await expect(registry).toBeFocused();
  await expect(search).toBeVisible();
});

test('mobile menu animates opening and closing and Escape restores focus', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The desktop navigation is always visible');
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menú' });
  const panel = page.locator('#navigation');
  const firstLink = panel.getByRole('link', { name: 'Brechas', exact: true });
  const transitions = await watchTransitions(panel);
  await expect(firstLink).toHaveCount(0);
  await menu.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('link', { name: 'Buscar', exact: true })).toBeFocused();
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'opacity').length), { timeout: 1500 }).toBe(1);
  await panel.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
  await expect(firstLink).toHaveCount(0);
  expect(await panel.evaluate(el => {
    el.querySelector<HTMLElement>('nav a')?.focus();
    return el.contains(document.activeElement);
  })).toBe(false);
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'opacity').length), { timeout: 1500 }).toBe(2);
  await expect(panel).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(firstLink).toBeVisible();
  await firstLink.focus();
  await expect(firstLink).toBeFocused();
});

test('the mobile skip link remains visible above the sticky header when focused', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile sticky header is only available in the mobile layout');
  await page.goto('/');
  const skip = page.getByRole('link', { name: 'Saltar al contenido' });
  await skip.focus();
  await expect(skip).toBeFocused();
  expect(await skip.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top === element || element.contains(top);
  })).toBe(true);
});

test('mobile menu uses a three-line trigger and closes when tapping outside', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile navigation trigger is only available in the mobile layout');
  await page.goto('/');
  const menu = page.locator('#menu');
  const panel = page.locator('#navigation');
  await expect(menu.locator('.menu-icon > span')).toHaveCount(3);
  await expect(menu.locator('.menu-icon')).toHaveAttribute('aria-hidden', 'true');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/menu-open/);
  await expect(page.locator('.menu-scrim')).toHaveCSS('visibility', 'visible');
  await page.mouse.click(360, 500);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/menu-open/);
  await expect(page.locator('.menu-scrim')).toHaveCSS('visibility', 'hidden');
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(menu).toBeInViewport();
  expect(await page.locator('.mobile-bar').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => ({
    barTop: document.querySelector<HTMLElement>('.mobile-bar')!.getBoundingClientRect().top,
    panelTop: document.querySelector<HTMLElement>('#navigation')!.getBoundingClientRect().top,
  }))).toEqual({ barTop: 0, panelTop: 62 });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('html')).toHaveClass(/menu-open/);
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('html')).not.toHaveClass(/menu-open/);
  await expect(panel).toBeVisible();
});

test('mobile menu closes when keyboard focus moves outside it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile menu is only available in the mobile layout');
  await page.goto('/');
  const menu = page.locator('#menu');
  await menu.press('Enter');
  await page.locator('main').focus();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('main')).toBeFocused();
});

test('navigation boundary and focus reset', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile');
  await page.setViewportSize({ width: 780, height: 844 });
  await page.goto('/');
  const menu = page.locator('#menu');
  const panel = page.locator('#navigation');
  const desktopControls = page.getByRole('button', { name: /^(Plegar|Expandir) panel$/ });
  await expect(menu).toBeVisible();
  await menu.press('Enter');
  await expect(desktopControls).toHaveCount(0);
  await page.locator('#theme').press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#theme').focus();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('html')).not.toHaveClass(/menu-open/);
  await menu.press('Enter');
  await page.setViewportSize({ width: 781, height: 844 });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).not.toHaveAttribute('data-open', '');
  await expect(page.locator('html')).not.toHaveClass(/menu-open/);
  await expect(panel).toBeVisible();
  await expect(menu).toBeHidden();
  await expect(desktopControls).toHaveCount(1);
  await expect(desktopControls).toHaveAccessibleName('Plegar panel');
  await expect(desktopControls).toBeVisible();
});

test('navigation accepts focus as soon as its viewport becomes desktop', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The resize starts with a mobile menu');
  await page.goto('/');
  const frame = await page.evaluateHandle(async () => {
    const iframe = document.createElement('iframe');
    iframe.width = '390';
    iframe.height = '800';
    iframe.src = '/';
    const loaded = new Promise<void>(resolve => iframe.addEventListener('load', () => resolve(), { once: true }));
    document.body.append(iframe);
    await loaded;
    return iframe;
  });
  expect(await frame.evaluate(iframe => {
    const doc = iframe.contentDocument!;
    const panel = doc.querySelector<HTMLElement>('#navigation')!;
    const link = panel.querySelector<HTMLElement>('nav a')!;
    const view = iframe.contentWindow!;
    const mobileDisplay = view.getComputedStyle(panel).display;
    iframe.width = '1024';
    // Flush the parent layout; test focus before any queued media-query change event.
    iframe.getBoundingClientRect();
    const desktopDisplay = view.getComputedStyle(panel).display;
    link.focus();
    return { mobileDisplay, desktopDisplay, focused: doc.activeElement === link };
  })).toEqual({ mobileDisplay: 'none', desktopDisplay: 'flex', focused: true });
});

test('registry filters animate both ways and keep URL values and keyboard access', async ({ page }) => {
  await page.goto('/?desde=2025-01-02&estado=verificado#registro');
  const toggle = page.getByRole('button', { name: 'Filtros', exact: true });
  const panel = page.locator('#registry-filters');
  const from = page.getByLabel('Desde');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(from).toHaveValue('2025-01-02');
  await expect(page.getByLabel('Verificación')).toHaveValue('verificado');
  const transitions = await watchTransitions(panel);
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await from.evaluate(el => {
    el.focus();
    return el === document.activeElement;
  })).toBe(false);
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'opacity').length), { timeout: 1500 }).toBe(1);
  await expect(panel).toBeHidden();
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(from).toBeFocused();
  await expect(from).toHaveValue('2025-01-02');
  await expect(page).toHaveURL(/\?desde=2025-01-02&estado=verificado#registro$/);
  await expect.poll(() => transitions.evaluate(properties => properties.filter(p => p === 'opacity').length), { timeout: 1500 }).toBe(2);
});

test('theme animates on interaction, not when applying the saved preference', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('brechasrd-theme', 'light'));
  await page.goto('/');
  const body = page.locator('body');
  const toggle = page.getByRole('button', { name: 'Modo oscuro' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await body.evaluate(el => ({
    background: getComputedStyle(el).backgroundColor,
    animations: el.getAnimations().length,
  }))).toEqual({ background: 'rgb(252, 250, 247)', animations: 0 });
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Menú' }).press('Enter');
  const surface = await watchTransitions(body);
  const moon = await watchTransitions(toggle.locator('.theme-moon'));
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => surface.evaluate(properties => properties.includes('background-color')), { timeout: 1500 }).toBe(true);
  await expect.poll(() => moon.evaluate(properties => properties.includes('background-color')), { timeout: 1500 }).toBe(true);
  await expect(body).toHaveCSS('background-color', 'rgb(16, 18, 21)');
});

test('reduced motion keeps menu, filters, and theme changes immediate', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  if (info.project.name === 'mobile') {
    const menu = page.getByRole('button', { name: 'Menú' });
    const panel = page.locator('#navigation');
    await menu.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(await panel.evaluate(el => el.getAnimations().length)).toBe(0);
  }
  const theme = page.getByRole('button', { name: 'Modo oscuro' });
  await theme.press('Enter');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  expect(await theme.locator('.theme-sun').evaluate(el => el.getAnimations().length)).toBe(0);
  expect(await page.locator('body').evaluate(el => ({
    background: getComputedStyle(el).backgroundColor,
    animations: el.getAnimations().length,
  }))).toEqual({ background: 'rgb(252, 250, 247)', animations: 0 });
  if (info.project.name === 'mobile') {
    await page.keyboard.press('Escape');
    expect(await page.locator('#navigation').evaluate(el => getComputedStyle(el).display)).toBe('none');
    await expect(page.getByRole('button', { name: 'Menú' })).toBeFocused();
  }
  const filters = page.getByRole('button', { name: 'Filtros', exact: true });
  const panel = page.locator('#registry-filters');
  await filters.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Desde')).toBeFocused();
  expect(await panel.evaluate(el => el.getAnimations().length)).toBe(0);
  await filters.press('Space');
  expect(await panel.evaluate(el => getComputedStyle(el).display)).toBe('none');
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
});

test('reporting page offers an unencrypted email channel with warning and no form', async ({ page }) => {
  await page.goto('/reportar/');
  await expect(page.getByRole('heading', { level: 1, name: 'Avisar de una brecha de seguridad', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'El correo no es anónimo ni cifrado', exact: true })).toBeVisible();
  const links = page.locator('a[href^="mailto:aviso@brechasrd.com"]');
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) await expect(link).toHaveAttribute('href', /^mailto:aviso@brechasrd\.com/);
  await expect(page.locator('form')).toHaveCount(0);
});

test('shared fingerprint stays transparent in light and dark across pages', async ({ page }) => {
  await page.goto('/');
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => localStorage.setItem('brechasrd-theme', value), theme);
    for (const path of ['/', '/metodologia/']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute('href', '/icon-192.png');
      for (const logo of await page.locator('.brand img').all()) {
        await expect(logo).toHaveAttribute('src', '/huella.svg');
        expect(await logo.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      }
      if (path === '/') await expect(page.locator('.registry .mark svg')).toBeVisible();
      await expect(page.locator('.site-header .brand img')).toHaveCount(1);
    }
  }
});

test('the homepage advertises a square favicon and serves the conventional fallback', async ({ page, request }) => {
  await page.goto('/');
  const favicon = page.locator('head link[rel="icon"][type="image/png"]');
  await expect(favicon).toHaveAttribute('sizes', '192x192');
  const browserIcon = page.locator('head link[rel="icon"]').last();
  await expect(browserIcon).toHaveAttribute('type', 'image/svg+xml');
  await expect(browserIcon).toHaveAttribute('href', '/favicon.svg');
  const svg = await request.get('/favicon.svg');
  expect(svg.ok()).toBe(true);
  expect(await svg.text()).not.toMatch(/<rect\b/);
  const png = await request.get('/icon-192.png');
  expect(png.ok()).toBe(true);
  expect(png.headers()['content-type']).toContain('image/png');
  const image = await png.body();
  expect(image.readUInt32BE(16)).toBe(192);
  expect(image.readUInt32BE(20)).toBe(192);
  const fallback = await request.get('/favicon.ico');
  expect(fallback.ok()).toBe(true);
  expect(fallback.headers()['content-type']).toMatch(/^image\//);
  expect((await fallback.body()).subarray(0, 6)).toEqual(Buffer.from([0, 0, 1, 0, 1, 0]));
});

const fingerprintIntro = '#fingerprint-intro';

async function pauseFingerprintIntro(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(selector => {
    document.addEventListener('animationstart', event => {
      if (!(event.target instanceof HTMLElement) || !event.target.matches(selector)) return;
      for (const animation of event.target.getAnimations()) {
        animation.pause();
        animation.currentTime = 0;
      }
    });
  }, fingerprintIntro);
}

test('fingerprint intro expands and clears on the first visit, without replaying in the same session', async ({ page }) => {
  await pauseFingerprintIntro(page);
  await page.goto('/');
  const intro = page.locator(fingerprintIntro);
  await expect(intro).toBeVisible();
  await expect(intro).toHaveCSS('mask-image', /\/huella\.svg/);
  await expect.poll(() => intro.evaluate(el => el.getAnimations()[0]?.playState)).toBe('paused');
  const reveal = await intro.evaluate(el => {
    const [animation] = el.getAnimations();
    const duration = Number(animation.effect!.getComputedTiming().activeDuration);
    const initialWidth = el.getBoundingClientRect().width;
    animation.currentTime = duration / 2;
    const expandedWidth = el.getBoundingClientRect().width;
    animation.finish();
    return { duration, initialWidth, expandedWidth };
  });
  expect(reveal.duration).toBeGreaterThan(0);
  expect(reveal.duration).toBeLessThan(1000);
  expect(reveal.initialWidth).toBeGreaterThan(Math.min(page.viewportSize()!.width, page.viewportSize()!.height) / 4);
  expect(reveal.expandedWidth).toBeGreaterThan(reveal.initialWidth);
  await expect(intro).toBeHidden();
  await expect(page.getByRole('table')).toBeVisible();

  await page.reload();
  await expect(intro).toBeHidden();
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page.getByRole('link', { name: /volver al registro/i })).toBeVisible();
  await expect(intro).toBeHidden();
  await page.getByRole('link', { name: /volver al registro/i }).click();
  await expect(page).toHaveURL(/\/#registro$/);
  await expect(intro).toBeHidden();
});

test('fingerprint intro does not intercept pointer hits, keyboard navigation, or accessible content', async ({ page }) => {
  await pauseFingerprintIntro(page);
  await page.goto('/');
  const intro = page.locator(fingerprintIntro);
  await expect(intro).toBeVisible();
  await expect.poll(() => intro.evaluate(el => el.getAnimations()[0]?.playState)).toBe('paused');
  await expect(intro).toHaveAttribute('aria-hidden', 'true');
  await expect(intro).toHaveCSS('pointer-events', 'none');
  expect(await intro.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return target !== null && !el.contains(target);
  })).toBe(true);

  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'brechasrd.com', exact: true })).toBeVisible();
  await expect(main.getByRole('table')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
});

test('fingerprint intro is skipped with reduced motion', async ({ page }) => {
  await pauseFingerprintIntro(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator(fingerprintIntro)).toBeHidden();
  await expect(page.getByRole('main').getByRole('table')).toBeVisible();
});

for (const failure of ['access', 'write'] as const) {
  test(`fingerprint intro stays skipped when session storage ${failure} throws`, async ({ page }) => {
    await pauseFingerprintIntro(page);
    await page.addInitScript(mode => {
      if (mode === 'access') {
        Object.defineProperty(window, 'sessionStorage', {
          get() { throw new DOMException('Storage denied', 'SecurityError'); },
        });
      } else {
        const setItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (this === sessionStorage) throw new DOMException('Storage full', 'QuotaExceededError');
          return setItem.call(this, key, value);
        };
      }
    }, failure);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator(fingerprintIntro)).toBeHidden();
    await expect(page.getByRole('main').getByRole('table')).toBeVisible();
    await page.reload();
    await expect(page.locator(fingerprintIntro)).toBeHidden();
    await expect(page.getByRole('main').getByRole('table')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, reducedMotion: 'no-preference' });
  test('static registry incident text fits without horizontal clipping', async ({ page, isMobile }) => {
    await page.goto('/');
    await expectRegistryRowsToFit(page.getByRole('region', { name: 'Tabla del registro' }), isMobile);
  });

  test('fingerprint intro leaves the static page uncovered', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(fingerprintIntro)).toBeHidden();
    await expect(page.getByRole('main').getByRole('heading', { name: 'brechasrd.com', exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('table')).toBeVisible();
  });
});

test('footer leads with the complete brand and keeps the site links accessible', async ({ page }) => {
  await page.goto('/metodologia/');
  const footer = page.getByRole('contentinfo');
  const brand = footer.getByRole('link', { name: 'brechasrd.com', exact: true });
  await expect(footer.getByRole('link').first()).toHaveAccessibleName('brechasrd.com');
  await expect(brand).toHaveAttribute('href', '/');
  await expect(brand.locator('img')).toHaveAttribute('src', '/huella.svg');
  expect(await brand.evaluate(el => {
    const logo = el.querySelector('img')!.getBoundingClientRect();
    const label = document.createRange();
    label.selectNodeContents(el.querySelector('span')!);
    const text = label.getBoundingClientRect();
    const footer = el.closest('footer')!.getBoundingClientRect();
    return logo.right < text.left && text.right < footer.right && text.bottom < footer.bottom;
  })).toBe(true);
  await expect(footer.getByText('Registro independiente · República Dominicana')).toBeVisible();

  const directory = footer.getByRole('navigation', { name: 'Navegación de BrechasRD' });
  for (const [name, href] of Object.entries({ Brechas: '/', Estadísticas: '/estadisticas/', Alertas: '/alertas/', 'Cómo verificamos': '/metodologia/', Reportar: '/reportar/' })) {
    await expect(directory.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
  }
  const legal = footer.getByRole('navigation', { name: 'Información legal' });
  await expect(legal.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', '/privacidad/');
  await expect(legal.getByRole('link', { name: 'Aviso legal' })).toHaveAttribute('href', '/aviso-legal/');
  await brand.press('Tab');
  await expect(directory.getByRole('link', { name: 'Brechas', exact: true })).toBeFocused();
});

test('footer country links follow the site directory in a horizontal row that wraps on mobile', async ({ page }, info) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  const countries = footer.getByRole('region', { name: 'En otros países' });
  const names = ['España', 'Argentina', 'México', 'Uruguay'];
  const urls = ['https://brechas.es/', 'https://brechasar.com/', 'https://brechasmexico.com/', 'https://brechasuy.com/'];
  const links = countries.getByRole('link');
  await expect(links).toHaveCount(17);
  for (const [i, name] of names.entries()) {
    const link = links.nth(i);
    await expect(link).toHaveAccessibleName(`Brechas ${name} (se abre en una pestaña nueva)`);
    await expect(link).toHaveAttribute('href', urls[i]);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link.locator('svg[aria-hidden=true]')).toBeVisible();
  }
  for (const flag of await countries.locator('span.flag').all()) {
    await expect(flag).toHaveCSS('display', 'flex');
    await expect(flag).toHaveCSS('outline-style', 'none');
    const flagBox = await flag.boundingBox();
    const linkBox = await flag.locator('..').boundingBox();
    expect(Math.abs(flagBox!.y + flagBox!.height / 2 - linkBox!.y - linkBox!.height / 2)).toBeLessThan(1);
  }
  const directory = await footer.getByRole('navigation', { name: 'Información legal' }).boundingBox();
  const countrySection = await countries.boundingBox();
  expect(countrySection!.y).toBeGreaterThanOrEqual(directory!.y + directory!.height);
  const boxes = await Promise.all((await links.all()).map(link => link.boundingBox()));
  expect(boxes[0]!.y).toBe(boxes[1]!.y);
  expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x);
  if (info.project.name === 'mobile') expect(boxes[3]!.y).toBeGreaterThan(boxes[0]!.y);
  else expect(boxes[3]!.y).toBe(boxes[0]!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('footer fingerprint fits inside the footer even at peak radiance', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const imprint = page.getByRole('contentinfo').locator('.footer-imprint');
  const clearances = await imprint.evaluate(async el => {
    const [radiance] = el.getAnimations();
    radiance.pause();
    await radiance.ready;
    const duration = radiance.effect!.getComputedTiming().activeDuration;
    if (typeof duration !== 'number') throw new Error('Expected a finite radiance duration');
    const art = el.parentElement!.getBoundingClientRect();
    return [0, 0.5].map(progress => {
      radiance.currentTime = duration * progress;
      const mark = el.getBoundingClientRect();
      return {
        progress,
        left: mark.left - art.left,
        right: art.right - mark.right,
        top: mark.top - art.top,
        bottom: art.bottom - mark.bottom,
      };
    });
  });
  const touchingOrClipped = clearances.filter(({ left, right, top, bottom }) =>
    Math.min(left, right, top, bottom) <= 0,
  );
  expect(touchingOrClipped, 'the painted mark should have room on every side at rest and at peak radiance').toEqual([]);
});

test('footer fingerprint stays behind the content in both themes and stops moving with reduced motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  const imprint = footer.locator('.footer-imprint');
  await expect(imprint).toHaveAttribute('aria-hidden', 'true');
  await expect(imprint).toHaveCSS('mask-image', /\/huella\.svg/);
  await expect(imprint).toHaveCSS('pointer-events', 'none');
  expect(await imprint.evaluate(el => getComputedStyle(el).animationName)).not.toBe('none');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(imprint).toHaveCSS('animation-name', 'none');
  const darkOpacity = Number(await imprint.evaluate(el => getComputedStyle(el).opacity));
  expect(darkOpacity).toBeGreaterThan(0);
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Menú' }).press('Enter');
  await page.getByRole('button', { name: 'Modo oscuro' }).press('Enter');
  if (info.project.name === 'mobile') await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(imprint).toHaveCSS('mask-image', /\/huella\.svg/);
  const lightOpacity = Number(await imprint.evaluate(el => getComputedStyle(el).opacity));
  expect(lightOpacity).toBeGreaterThan(0);
  expect(lightOpacity).toBeLessThan(darkOpacity);
  const report = await new AxeBuilder({ page }).include('footer').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
});

test('static registry remains readable without exposing inactive controls', async ({ browser, viewport, isMobile }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport, isMobile });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:46182/');
    const table = page.getByRole('table', { name: 'Incidentes publicados' });
    await expect(table).toBeVisible();
    const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: 'Altice Dominicana', exact: true }) });
    await expect(row.getByRole('cell', { name: 'Verificado', exact: true })).toBeVisible();
    await expect(row.getByRole('cell', { name: 'No evaluado', exact: true })).toBeVisible();
    await expect(page.getByText('Activa JavaScript para buscar y filtrar.')).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveCount(0);
  } finally { await context.close(); }
});

test('modified registry view click does not replace the current view', async ({ page }) => {
  await page.goto('/');
  const view = page.getByRole('navigation', { name: 'Vista del registro' }).getByRole('link', { name: /^Empresas\b/ });
  await expect(view).toBeVisible();
  expect(await view.dispatchEvent('click', { ctrlKey: true }).then(() => new URL(page.url()).searchParams.get('vista'))).toBeNull();
});

test('keyboard theme control updates aria-pressed, applies the color scheme, and persists across reloads', async ({ page }) => {
  await page.goto('/');
  const root = page.locator('html');
  const theme = page.locator('#theme');
  const menu = page.locator('#menu');
  await expect(theme).not.toHaveAttribute('hidden', '');

  let openedMenu = false;
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press('Tab');
    const activeId = await page.evaluate(() => document.activeElement?.id ?? '');
    if (activeId === 'menu' && !openedMenu) {
      await page.keyboard.press('Enter');
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
      openedMenu = true;
    }
    if (activeId === 'theme') break;
  }
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('theme');

  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');

  await page.keyboard.press('Enter');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('brechasrd-theme'))).toBe('light');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light');

  await page.keyboard.press('Space');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('brechasrd-theme'))).toBe('dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');

  await page.keyboard.press('Enter');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(theme).not.toHaveAttribute('hidden', '');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('brechasrd-theme'))).toBe('light');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light');
});

test('registry mark and featured cards respect reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const path = page.locator('.registry .mark svg g path').first();
  const card = page.locator('.registry .featured-card').first();
  await expect(path).toHaveCSS('animation-name', 'registry-draw');
  await expect(path).toHaveCSS('animation-duration', '0.85s');
  await expect(card).toHaveCSS('transition-property', 'border-color');
  await expect(card).toHaveCSS('transition-duration', '0.16s');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(path).toHaveCSS('animation-name', 'none');
  await expect(path).toHaveCSS('animation-duration', '0s');
  await expect(card).toHaveCSS('transition-property', 'none');
  await expect(card.getByRole('link')).toBeVisible();
});


const publicHtmlRoutes = [
  { path: '/alertas/', title: 'Alertas | brechasrd.com', heading: 'Alertas' },
  { path: '/aviso-legal/', title: 'Aviso legal | brechasrd.com', heading: 'Aviso legal' },
  { path: '/en-verificacion/', title: 'En verificación | brechasrd.com', heading: 'En verificación' },
  { path: '/estadisticas/', title: 'Estadísticas | brechasrd.com', heading: 'Estadísticas' },
  { path: '/metodologia/', title: 'Metodología | brechasrd.com', heading: 'Metodología' },
  { path: '/privacidad/', title: 'Privacidad | brechasrd.com', heading: 'Privacidad' },
  { path: '/reportar/', title: 'Avisar de una brecha de seguridad | brechasrd.com', heading: 'Avisar de una brecha de seguridad' },
];

for (const route of publicHtmlRoutes) {
  test(`${route.path} has a meaningful title, main content, and no axe violations`, async ({ page }) => {
    await page.goto(route.path);
    await expect(page).toHaveTitle(route.title);
    const main = page.getByRole('main');
    await expect(main).toBeVisible();
    await expect(main.getByRole('heading', { level: 1, name: route.heading, exact: true })).toBeVisible();

    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  });
}

test('shared skip link activates with keyboard and moves focus to the main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Saltar al contenido', exact: true });
  const main = page.getByRole('main');
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await expect(main).not.toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#contenido$/);
  await expect(main).toBeFocused();
});

test('mobile menu Escape closes the navigation and returns focus to its trigger', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile navigation trigger is only available in the mobile layout');
  await page.goto('/');
  const menu = page.locator('#menu');
  const navigation = page.getByRole('navigation', { name: 'Principal' });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');

  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(navigation).toBeVisible();

  const navLink = navigation.getByRole('link', { name: 'Alertas', exact: true });
  await navLink.focus();
  await expect(navLink).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation).toBeHidden();
  await expect(menu).toBeFocused();
});

test('home includes a mixed verified and pending statistics chart', async ({ page }) => {
  await page.goto('/');
  const stats = page.locator('.home-stats');
  await expect(stats.getByRole('heading', { name: 'Estadísticas del registro' })).toBeVisible();
  await expect(stats.getByRole('heading', { name: 'Fichas por año' })).toBeVisible();
  await expect(stats.getByRole('heading', { name: 'Por tipo de incidente' })).toBeVisible();
  await expect(stats.locator('.home-bars')).toHaveCount(2);
  await expect(stats.locator('.home-bars-segment--verified').first()).toBeVisible();
  await expect(stats.locator('.home-bars-segment--pending').first()).toBeVisible();
  await expect(stats.getByRole('list', { name: 'Leyenda de las gráficas' })).toBeVisible();
  await expect(stats.getByRole('link', { name: /Ver estadísticas completas/ })).toHaveAttribute('href', '/estadisticas/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('la portada ordena los años de más reciente a más antiguo y etiqueta los de mayor total', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const panel = page.getByRole('region', { name: 'Fichas por año' });
  const rows = panel.getByRole('listitem');
  const years = (await rows.locator('.home-bars-label').allTextContents()).map(
    (label) => label.trim().slice(0, 4),
  );
  expect(years.length).toBeGreaterThan(1);
  expect(years).toEqual([...years].sort().reverse());

  const totals = (await rows.locator('.home-bars-total').allTextContents()).map(Number);
  const max = Math.max(...totals);
  for (const [index, total] of totals.entries()) {
    const row = rows.nth(index);
    const badge = row.getByText('Mayor total', { exact: true });
    if (total === max) {
      await expect(badge).toBeVisible();
      expect(await row.ariaSnapshot()).toContain('Mayor total');
    } else {
      await expect(badge).toHaveCount(0);
    }
  }
  await expect(page.getByRole('region', { name: 'Por tipo de incidente' })
    .getByText('Mayor total', { exact: true })).toHaveCount(0);
  await expect(page.locator('.home-stats-kicker')).toContainText(`${years.at(-1)}–${years[0]}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('home atmosphere keeps the decorative map visible without a clipped right edge on mobile', async ({ page, isMobile }) => {
  await page.goto('/');
  const atmosphere = page.locator('[data-home-atmosphere]');
  await expect(atmosphere).toHaveAttribute('aria-hidden', 'true');
  await expect(atmosphere).toHaveCSS('pointer-events', 'none');
  const stage = atmosphere.locator('[data-atmos-map]');
  await expect(stage.locator('svg')).toBeInViewport();
  expect(await stage.evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);
  if (isMobile) {
    const rightGutter = await stage.evaluate(el =>
      Math.min(el.parentElement!.getBoundingClientRect().right, innerWidth) - el.getBoundingClientRect().right,
    );
    expect(rightGutter).toBeGreaterThan(0);
  }
  await expect(atmosphere.locator('[data-atmos-network] .atmos-node')).toHaveCount(18);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('home atmosphere tilts the map on scroll and restores its resting pose with reduced motion', async ({ page }) => {
  await page.goto('/');
  const atmosphere = page.locator('[data-home-atmosphere]');
  const map = atmosphere.locator('[data-atmos-map]');
  await expect.poll(() => atmosphere.evaluate(el => el.style.getPropertyValue('--atmos-scroll'))).toBe('0.000');
  const restingTransform = await map.evaluate(el => getComputedStyle(el).transform);
  expect(restingTransform).toMatch(/^matrix3d\(/);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => atmosphere.evaluate(el => Number(el.style.getPropertyValue('--atmos-scroll')))).toBeGreaterThan(0.5);
  await expect(map).not.toHaveCSS('transform', restingTransform);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.atmos-link').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.atmos-map-pulse').first()).toHaveCSS('animation-name', 'none');
  await expect.poll(() => atmosphere.evaluate(el => el.style.getPropertyValue('--atmos-scroll'))).toBe('');
  await expect(map).toHaveCSS('transform', restingTransform);
});

test('la portada muestra tres señales y enlaza con el listado completo por teclado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const pending = page.getByRole('region', { name: 'Señales no confirmadas', exact: true });
  await expect(pending.getByRole('heading', { name: 'En verificación', level: 2, exact: true })).toBeVisible();
  await expect(pending.getByText('No están confirmadas', { exact: false })).toBeVisible();
  const cards = pending.getByRole('article');
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({ has: page.getByRole('heading', { name: /VIVA Dominicana/ }) })).toBeVisible();
  await expect(page.getByRole('table').getByText(/VIVA Dominicana|Alcaldía de Santiago|ITLA investiga presunto incidente/)).toHaveCount(0);
  const previewTitles = await cards.getByRole('heading', { level: 3 }).allTextContents();

  const more = pending.getByRole('link', { name: 'Ver más de En verificación', exact: true });
  await expect(more).toHaveAttribute('href', '/en-verificacion/');
  await expect(more).toHaveCSS('transition-duration', '0s');
  await cards.last().getByRole('link').last().press('Tab');
  await expect(more).toBeFocused();
  await expect(more).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/en-verificacion\/$/);

  const archive = page.getByRole('main');
  const allCards = archive.getByRole('article');
  await expect(allCards).toHaveCount(24);
  const archiveTitles = await allCards.getByRole('heading', { level: 2 }).allTextContents();
  expect(archiveTitles.slice(0, 3)).toEqual(previewTitles);
  const itla = archive.getByRole('article', { name: /ITLA investiga presunto incidente/ });
  await expect(itla.getByText('No verificado', { exact: true })).toBeVisible();
  await expect(itla.getByRole('link', { name: 'Listín Diario (9 nov 2026)' })).toBeVisible();
  const viva = archive.getByRole('article', { name: /VIVA Dominicana/ });
  await expect(viva.getByText('En verificación', { exact: true })).toBeVisible();
  await expect(viva.getByRole('link', { name: 'En Evidencia (21 dic 2026)' })).toHaveAttribute('href', 'https://enevidencia.com/noticia/viva-investiga-posible-exposicion-de-datos-de-sus-clientes-ea4bdca5');
  const santiago = archive.getByRole('article', { name: /Alcaldía de Santiago/ });
  await expect(santiago.getByText('En verificación', { exact: true })).toBeVisible();
  await expect(santiago.getByText(/no se vieron afectados los sistemas internos ni los datos/)).toBeVisible();
  const jce = archive.getByRole('article', { name: 'La JCE niega que sus bases de datos hayan sido vulneradas', exact: true });
  await expect(jce.getByText('No verificado', { exact: true })).toBeVisible();
  await expect(jce.getByText(/fecha del reporte público, no la de un incidente confirmado/)).toBeVisible();
  const senasa = archive.getByRole('article', { name: /Reclamación de diciembre.*SeNaSa/ });
  await expect(senasa.getByText('En verificación', { exact: true })).toBeVisible();
  await expect(senasa.getByText(/fecha del reporte público, no la de un incidente confirmado/)).toBeVisible();
  await expect(archive.getByRole('link', { name: 'Ver más de En verificación', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
