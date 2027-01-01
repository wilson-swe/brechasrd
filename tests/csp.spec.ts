import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const csp = readFileSync('public/_headers', 'utf8')
  .split(/^\/\*\s*$/m)[1]?.split(/^\S/m)[0]
  .match(/^[ \t]+Content-Security-Policy:[ \t]*(.+)$/m)?.[1];

test('los hashes CSP coinciden con los bloques inline de todo el build', async ({ page }) => {
  const paths = globSync('**/*.html', { cwd: 'dist' });
  expect(paths, 'Ejecuta npm run build antes de verificar la CSP').not.toHaveLength(0);
  expect(readFileSync('dist/_headers', 'utf8')).toBe(readFileSync('public/_headers', 'utf8'));
  const sources = paths.map(path => readFileSync(`dist/${path}`, 'utf8'));
  const blocks = await page.evaluate(pages => {
    const scripts = new Set<string>();
    const styles = new Set<string>();
    for (const html of pages) {
      const document = new DOMParser().parseFromString(html, 'text/html');
      for (const script of document.querySelectorAll('script:not([src])')) {
        if (script.closest('noscript') || (script instanceof SVGScriptElement && script.href.baseVal)) continue;
        const type = script.getAttribute('type')?.trim().toLowerCase() ?? '';
        // Import maps and speculation rules are also subject to script-src.
        if (!type || ['module', 'importmap', 'speculationrules'].includes(type) ||
            /^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/.test(type)) {
          if (script.textContent) scripts.add(script.textContent);
        }
      }
      for (const style of document.querySelectorAll('style')) {
        if (!style.closest('noscript') && style.textContent) styles.add(style.textContent);
      }
    }
    return { 'script-src': [...scripts], 'style-src': [...styles] };
  }, sources);

  const directives = csp?.split(';').map(directive => directive.trim().split(/\s+/));
  for (const name of ['script-src', 'style-src'] as const) {
    const declared = directives?.find(([directive]) => directive === name)?.slice(1)
      .filter(source => /^'sha(?:256|384|512)-/.test(source));
    const emitted = blocks[name].map(body => `'sha256-${createHash('sha256').update(body).digest('base64')}'`);
    expect.soft(emitted.sort(), `${name}: hashes emitidos en dist frente a public/_headers`).toEqual(declared?.sort());
  }
});

async function serveWithCsp(page: Page, injectedScript = '') {
  // Astro preview does not apply the Cloudflare Pages _headers file.
  await page.route('**/*', async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    const headers = response.headers();
    if (csp) headers['content-security-policy'] = csp;
    if (!injectedScript) return route.fulfill({ response, headers });
    const body = (await response.text()).replace('</body>', `${injectedScript}</body>`);
    await route.fulfill({ response, headers, body });
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      const root = document.documentElement;
      root.setAttribute('data-csp-violation', `${event.disposition}:${event.effectiveDirective}:${event.blockedURI}`);
    });
  });
}

test('la CSP permite cargar las hojas de estilo de todas las páginas generadas', async ({ page }) => {
  const paths = globSync('**/*.html', { cwd: 'dist' });
  expect(paths, 'Ejecuta npm run build antes de verificar la CSP').not.toHaveLength(0);
  expect(csp).toBeTruthy();
  await serveWithCsp(page);

  const routes = paths.filter(path => path !== '404.html').sort().map(path => ({
    url: `/${path.replace(/(^|\/)index\.html$/, '$1')}`,
    status: 200,
  }));
  const hasCustom404 = paths.includes('404.html');
  routes.push({ url: '/__csp-ruta-inexistente__/', status: 404 });

  for (const { url, status } of routes) {
    await test.step(url, async () => {
      const response = await page.goto(url);
      expect(response?.status()).toBe(status);
      expect(response?.headers()['content-security-policy']).toBe(csp);
      if (status === 404) {
        // El 404 por defecto de Astro Preview no se incluye en el artefacto.
        if (!hasCustom404) return;
        expect(await response?.text()).toBe(readFileSync('dist/404.html', 'utf8'));
      }

      const sheets = await page.locator('link[rel~="stylesheet"], style').evaluateAll(elements =>
        elements.map(element => {
          const sheet = element as HTMLLinkElement | HTMLStyleElement;
          return {
            source: sheet instanceof HTMLLinkElement ? sheet.href : '<style>',
            loaded: sheet.sheet !== null,
          };
        }),
      );
      if (status === 200) expect(sheets, 'Hojas de estilo declaradas').not.toHaveLength(0);
      expect(sheets.filter(sheet => !sheet.loaded), 'Hojas de estilo que no cargaron').toEqual([]);
      expect(await page.locator('html').getAttribute('data-csp-violation')).toBeNull();
    });
  }
});

test('la suscripción por teclado envía solo el correo a Follow.it con la CSP aplicada', async ({ page, baseURL }) => {
  await serveWithCsp(page);
  const localOrigin = new URL(baseURL!).origin;
  let submissions = 0;
  await page.route(url => url.origin !== localOrigin, async route => {
    const request = route.request();
    if (new URL(request.url()).origin !== 'https://api.follow.it') return route.abort();
    submissions++;
    expect(request.method()).toBe('POST');
    expect([...new URLSearchParams(request.postData() ?? '')]).toEqual([['email', 'prueba@example.invalid']]);
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<h1>Envío simulado</h1>' });
  });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Recibir alertas por correo' }).press('Enter');

  const form = page.getByRole('form', { name: 'Alertas por correo' });
  const email = form.getByLabel('Correo electrónico');
  const submit = form.getByRole('button', { name: 'Suscribirme' });
  await expect(email).toBeVisible();
  await expect(email).toHaveAttribute('autocomplete', 'email');
  await expect(email).toHaveAccessibleDescription(/Follow\.it/);
  await expect(page.getByRole('link', { name: 'RSS', exact: true })).toHaveAttribute('href', '/rss.xml');
  await expect(page.getByRole('link', { name: 'Follow.it' })).toHaveAttribute('href', 'https://follow.it/');
  await expect(submit).toHaveCSS('transition-duration', '0s');
  await submit.press('Enter');
  await expect(email).toBeFocused();
  await expect(email).toHaveCSS('outline-style', 'solid');
  expect(submissions).toBe(0);

  await email.fill('correo-inválido');
  await email.press('Enter');
  await expect(email).toBeFocused();
  expect(submissions).toBe(0);
  await email.fill('prueba@example.invalid');
  await page.keyboard.press('Tab');
  await expect(submit).toBeFocused();
  await expect(submit).toHaveCSS('outline-style', 'solid');
  await submit.press('Enter');
  await expect(page.getByRole('heading', { name: 'Envío simulado' })).toBeVisible();
  expect(submissions).toBe(1);
});

test('bloquea un script inline no autorizado en la respuesta HTML', async ({ page }) => {
  await serveWithCsp(page, '<script id="csp-probe">document.body.dataset.cspProbe = "executed"</script>');
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('#csp-probe')).toHaveCount(1);
  expect(await page.locator('body').getAttribute('data-csp-probe')).toBeNull();
  await expect(page.locator('html')).toHaveAttribute('data-csp-violation', 'enforce:script-src-elem:inline');
  expect(csp).toBeTruthy();
  expect(response?.headers()['content-security-policy']).toBe(csp);
});

test('con la CSP aplicada siguen funcionando el menú, el tema, la instalación y el registro', async ({ page, isMobile }) => {
  await serveWithCsp(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone)' });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);

  const root = page.locator('html');
  expect(await page.evaluate(() => sessionStorage.getItem('brechasrd-fingerprint-intro'))).toBe('seen');
  const menu = page.getByRole('button', { name: 'Menú' });
  if (isMobile) {
    await menu.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
  }
  const theme = page.getByRole('button', { name: 'Modo oscuro' });
  await theme.press('Enter');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveCSS('color-scheme', 'light');

  const install = page.getByRole('button', { name: 'Instalar la app' });
  await install.press('Enter');
  await expect(install).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#install-instructions')).toBeVisible();
  await install.press('Escape');
  await expect(page.locator('#install-instructions')).toBeHidden();
  if (isMobile) {
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  }

  const search = page.getByRole('searchbox', { name: 'Buscar en el registro' });
  await search.fill('no existe en el registro');
  await search.press('Enter');
  await expect(page.getByText('Sin resultados', { exact: true }).first()).toBeVisible();
  expect(await root.getAttribute('data-csp-violation')).toBeNull();

  const stats = await page.goto('/estadisticas/');
  expect(stats?.status()).toBe(200);
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('heading', { level: 1, name: 'Estadísticas' })).toBeVisible();
  expect(await root.getAttribute('data-csp-violation')).toBeNull();
  expect(csp).toBeTruthy();
  for (const document of [response, stats]) {
    expect(document?.headers()['content-security-policy']).toBe(csp);
  }
});
