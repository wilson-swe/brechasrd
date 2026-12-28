import { expect, test } from '@playwright/test';
import { incidents } from '../src/lib/incidents.ts';

test.use({ javaScriptEnabled: false });

test('el HTML de portada identifica el sitio y separa las alegaciones del resumen de búsqueda', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Brechas de datos en República Dominicana | brechasrd.com');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /verificadas.*no confirmadas/);
  const site = page.locator('[itemscope][itemtype="https://schema.org/WebSite"]');
  await expect(site.locator('[itemprop="name"]')).toHaveText('BrechasRD');
  await expect(site.locator('[itemprop="url"]')).toHaveAttribute('href', 'https://brechasrd.com/');
  await expect(site.locator('[itemprop="description"]')).toContainText('República Dominicana');
  for (const path of ['/', '/en-verificacion/']) {
    if (path !== '/') await page.goto(path);
    await expect(page.locator('[data-nosnippet] article').first()).toBeVisible();
    await expect(page.locator('[data-nosnippet] [itemtype="https://schema.org/Article"]')).toHaveCount(0);
  }
});

test('cada ficha verificada ofrece título, resumen, responsable y citas sin depender de JavaScript', async ({ page }) => {
  for (const record of incidents.filter(i => i.status === 'verificado')) {
    const path = `/brechas/${record.slug}/`;
    await page.goto(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://brechasrd.com${path}`);
    const article = page.locator('article[itemscope][itemtype="https://schema.org/Article"]');
    await expect(article.locator('[itemprop="headline"]')).toHaveText(record.title);
    await expect(article.locator('[itemprop="description"]')).toHaveText(record.summary);
    await expect(article.locator('[itemprop="publisher"] [itemprop="name"]')).toHaveText('BrechasRD');
    await expect(article.getByText('Fecha del reporte público')).toBeVisible();
    const citations = article.locator('a[itemprop="citation"]');
    await expect(citations).toHaveText(record.sources.map(s => s.label));
    expect(await citations.evaluateAll(links => links.map(a => a.getAttribute('href')))).toEqual(record.sources.map(s => s.url));
  }
});

test('privacidad distingue los canales y explica cómo solicitar una corrección', async ({ page }) => {
  await page.goto('/privacidad/');
  const main = page.getByRole('main');
  const notices = main.getByRole('region', { name: 'Avisos de incidentes' });
  const corrections = main.getByRole('region', { name: 'Correcciones y derechos' });
  await expect(main).toContainText('Para funcionar y recordar tus preferencias, el sitio utiliza almacenamiento local y servicios de Cloudflare.');
  await expect(notices.getByRole('link', { name: 'aviso@brechasrd.com' })).toHaveAttribute('href', 'mailto:aviso@brechasrd.com');
  await expect(corrections.getByRole('link', { name: 'contacto@brechasrd.com' })).toHaveAttribute('href', 'mailto:contacto@brechasrd.com');
  await expect(corrections.getByRole('link', { name: 'reporte privado de GitHub' })).toHaveAttribute('href', 'https://github.com/wilson-swe/brechasrd/security/advisories/new');
  await expect(corrections).toContainText('enlace de la ficha');
  await expect(corrections).toContainText('credenciales');
  await expect(corrections).toContainText('datos personales filtrados');
});

test('la metodología explica la diferencia y ofrece una vía de rectificación', async ({ page }) => {
  await page.goto('/metodologia/');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /fuentes públicas.*rectificación/);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: '¿Cómo verificamos un incidente?' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'En verificación' })).toHaveAttribute('href', '/en-verificacion/');
  await expect(main.getByRole('link', { name: 'contacto@brechasrd.com' })).toHaveAttribute('href', 'mailto:contacto@brechasrd.com');
});
