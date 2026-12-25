import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public registry is responsive, dark by default, and supports reduced motion', async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'brechasrd.com', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /últimos 30 días/i })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /organización/i })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /riesgo/i })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('registro.png'), fullPage: true });
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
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

test('normal motion animates present registry elements and reduced motion removes those animations', async ({ page }) => {
  const readMotion = () => page.evaluate(() => {
    const path = document.querySelector('.registry .mark svg g path');
    const redact = document.querySelector('.registry .empty-highlight .redact');
    if (!(path instanceof SVGPathElement)) throw new Error('Registry mark path is missing');
    if (!(redact instanceof HTMLElement)) throw new Error('Empty-state redact element is missing');
    const pathStyle = getComputedStyle(path);
    const redactAfter = getComputedStyle(redact, '::after');
    return {
      pathAnimationName: pathStyle.animationName,
      pathAnimationDuration: pathStyle.animationDuration,
      redactAnimationName: redactAfter.animationName,
      redactAnimationDuration: redactAfter.animationDuration,
      redactDisplay: redactAfter.display,
    };
  });

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.getByText('Sin casos graves verificados', { exact: true })).toBeVisible();
  expect(await readMotion()).toEqual({
    pathAnimationName: 'registry-draw',
    pathAnimationDuration: '0.85s',
    redactAnimationName: 'registry-reveal',
    redactAnimationDuration: '0.6s',
    redactDisplay: 'block',
  });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await readMotion()).toEqual({
    pathAnimationName: 'none',
    pathAnimationDuration: '0s',
    redactAnimationName: 'none',
    redactAnimationDuration: '0s',
    redactDisplay: 'none',
  });
});

test('reporting page is informative and has no active intake', async ({ page }) => {
  await page.goto('/reportar/');
  await expect(page.getByText('Canal de recepción aún no disponible.', { exact: false })).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
});

test('shared fingerprint stays transparent in light and dark across pages', async ({ page }) => {
  await page.goto('/');
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => localStorage.setItem('brechasrd-theme', value), theme);
    for (const path of ['/', '/metodologia/']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/huella.svg');
      for (const logo of await page.locator('.brand img').all()) {
        await expect(logo).toHaveAttribute('src', '/huella.svg');
        expect(await logo.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      }
      if (path === '/') await expect(page.locator('.registry .mark svg')).toBeVisible();
      await expect(page.locator('.site-header .brand img')).toHaveCount(1);
    }
  }
});

test('static registry remains readable without exposing inactive controls', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:46182/');
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByText('Activa JavaScript para buscar y filtrar.')).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveCount(0);
  } finally { await context.close(); }
});

test('modified registry view click does not replace the current view', async ({ page }) => {
  await page.goto('/');
  const view = page.getByRole('link', { name: 'Empresas', exact: true });
  await expect(view).toBeVisible();
  expect(await view.dispatchEvent('click', { ctrlKey: true }).then(() => new URL(page.url()).searchParams.get('vista'))).toBeNull();
});
