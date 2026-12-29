import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('digital protection guides are Spanish, link to meaningful pages, and offer no intake', async ({ page }) => {
  await page.goto('/guias/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-DO');
  await expect(page.getByRole('heading', { level: 1, name: 'Guías de protección digital', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Prevención básica', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Si sospechas que tu cuenta fue comprometida', exact: true })).toBeVisible();

  const main = page.getByRole('main');
  const expectedLinks = [
    ['Alertas documentadas', '/alertas/'],
    ['Metodología de verificación', '/metodologia/'],
    ['Información sobre reportes', '/reportar/'],
    ['Privacidad', '/privacidad/'],
  ];
  for (const [name, href] of expectedLinks) {
    const link = main.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', href);
  }

  const links = await main.getByRole('link').evaluateAll(els =>
    els.map(el => ({ text: el.textContent?.trim() ?? '', href: el.getAttribute('href') ?? '' })),
  );
  expect(links.length).toBeGreaterThanOrEqual(expectedLinks.length);
  expect(links.every(link => link.text.length > 0 && (link.href.startsWith('/') || link.href.startsWith('mailto:')))).toBe(true);

  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('input, textarea, select')).toHaveCount(0);
  await expect(main.getByRole('textbox')).toHaveCount(0);
  await expect(main.getByRole('button')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
});

test('alerts link to guides and offer email subscriptions but no incident intake', async ({ page }) => {
  await page.goto('/alertas/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-DO');
  await expect(page.getByRole('heading', { level: 1, name: 'Alertas', exact: true })).toBeVisible();

  const main = page.getByRole('main');
  await expect(main.getByText('No hay avisos destacados en esta página.', { exact: true })).toBeVisible();

  const navigation = page.getByRole('navigation', { name: 'Principal' });
  await expect(navigation.getByRole('link', { name: /guías/i })).toHaveCount(0);

  const links = await main.getByRole('link').evaluateAll(els =>
    els.map(el => ({ text: el.textContent?.trim() ?? '', href: el.getAttribute('href') ?? '' })),
  );
  expect(links).toEqual([
    { text: 'Follow.it', href: 'https://follow.it/' },
    { text: 'RSS', href: '/rss.xml' },
    { text: 'guías de protección digital', href: '/guias/' },
  ]);

  const subscription = main.getByRole('form', { name: 'Alertas por correo', exact: true });
  await expect(subscription).toHaveAttribute('method', 'post');
  await expect(subscription.getByLabel('Correo electrónico', { exact: true })).toHaveAttribute('type', 'email');
  await expect(subscription.getByRole('button', { name: 'Suscribirme', exact: true })).toHaveAttribute('type', 'submit');
  await expect(page.locator('form')).toHaveCount(1);
  await expect(page.locator('input, textarea, select')).toHaveCount(1);
  await expect(main.getByRole('textbox')).toHaveCount(1);
  await expect(main.getByRole('button')).toHaveCount(1);

  await main.getByRole('link', { name: 'guías de protección digital', exact: true }).click();
  await expect(page).toHaveURL(/\/guias\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Guías de protección digital', exact: true })).toBeVisible();

  const guidesMain = page.getByRole('main');
  const guideLinks = await guidesMain.getByRole('link').evaluateAll(els =>
    els.map(el => ({ text: el.textContent?.trim() ?? '', href: el.getAttribute('href') ?? '' })),
  );
  expect(guideLinks.every(link => link.text.length > 0 && (link.href.startsWith('/') || link.href.startsWith('mailto:')))).toBe(true);
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('input, textarea, select')).toHaveCount(0);
  await expect(guidesMain.getByRole('textbox')).toHaveCount(0);
  await expect(guidesMain.getByRole('button')).toHaveCount(0);
});
