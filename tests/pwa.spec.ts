import { expect, test, type Page } from '@playwright/test';

const instalar = (page: Page) => page.getByRole('complementary').getByRole('button', { name: 'Instalar la app' });

async function abrirMenu(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  await page.getByRole('button', { name: 'Menú' }).press('Enter');
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
}

async function ofrecerInstalacion(page: Page) {
  return page.evaluate(() => {
    let confirmar!: (choice: { outcome: 'accepted' }) => void;
    const prompt = new Event('beforeinstallprompt', { cancelable: true });
    const userChoice = new Promise(resolve => { confirmar = resolve; });
    Object.assign(prompt, {
      prompt: () => {
        window.dispatchEvent(new Event('prueba:solicitud-de-instalacion'));
        return Promise.resolve();
      },
      userChoice,
    });
    window.addEventListener('prueba:solicitud-de-instalacion', () => {
      document.documentElement.setAttribute('data-prueba-solicitud', 'abierta');
    }, { once: true });
    window.addEventListener('prueba:confirmar-instalacion', () => confirmar({ outcome: 'accepted' }), { once: true });
    window.dispatchEvent(prompt);
    return prompt.defaultPrevented;
  });
}

test('las páginas publican el manifiesto y sus iconos de instalación', async ({ page, request }) => {
  for (const ruta of ['/', '/alertas/']) {
    await page.goto(ruta);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/site.webmanifest');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
  }
  const response = await request.get('/site.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'BrechasRD', start_url: '/', scope: '/', display: 'standalone' });
  expect(manifest.icons).toEqual(expect.arrayContaining([192, 512].map(size => expect.objectContaining({
    src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png',
  }))));
  for (const [path, size] of [['/icon-192.png', 192], ['/icon-512.png', 512], ['/apple-touch-icon.png', 180]] as const) {
    const dimensions = await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, path);
    expect(dimensions).toEqual([size, size]);
  }
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test('el control llama al instalador nativo por teclado y desaparece al aceptar', async ({ page, isMobile }) => {
  await page.goto('/');
  await abrirMenu(page, isMobile);
  const boton = instalar(page);
  await expect(boton).toBeHidden();
  expect(await ofrecerInstalacion(page)).toBe(true);
  await expect(boton).toBeVisible();
  await page.getByRole('button', { name: 'Modo oscuro' }).press('Shift+Tab');
  await expect(boton).toBeFocused();
  await boton.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-prueba-solicitud', 'abierta');
  await page.evaluate(() => window.dispatchEvent(new Event('prueba:confirmar-instalacion')));
  await expect(boton).toBeHidden();
  await expect(page.getByRole('button', { name: 'Modo oscuro' })).toBeFocused();
});

test('la instalación aparece como botón ancho con icono antes del selector de tema', async ({ page, isMobile }) => {
  await page.goto('/');
  await abrirMenu(page, isMobile);
  await ofrecerInstalacion(page);
  const boton = instalar(page);
  await expect(boton.locator('svg')).toBeVisible();
  const dimensions = await boton.evaluate(element => {
    const theme = document.querySelector('#theme')!;
    const buttonRect = element.getBoundingClientRect();
    const parentRect = element.parentElement!.getBoundingClientRect();
    return { beforeTheme: Boolean(element.compareDocumentPosition(theme) & Node.DOCUMENT_POSITION_FOLLOWING), width: buttonRect.width, parentWidth: parentRect.width };
  });
  expect(dimensions.beforeTheme).toBe(true);
  expect(dimensions.width).toBeGreaterThanOrEqual(dimensions.parentWidth - 1);
});

test('appinstalled elimina la oferta aunque se instale desde el navegador', async ({ page, isMobile }) => {
  await page.goto('/');
  await abrirMenu(page, isMobile);
  await ofrecerInstalacion(page);
  const boton = instalar(page);
  await expect(boton).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(boton).toBeHidden();
});

for (const device of ['iPhone', 'iPad'] as const) {
  test(`${device} ofrece instrucciones accesibles en lugar de un instalador nativo`, async ({ page, isMobile }) => {
    await page.addInitScript(dispositivo => {
      Object.defineProperty(navigator, 'userAgent', { value: dispositivo === 'iPhone' ? 'Mozilla/5.0 (iPhone)' : 'Mozilla/5.0 (Macintosh)' });
      if (dispositivo === 'iPad') {
        Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
        Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      }
    }, device);
    const reducir = device === 'iPad';
    await page.emulateMedia({ reducedMotion: reducir ? 'reduce' : 'no-preference' });
    await page.goto('/');
    await abrirMenu(page, isMobile);
    const boton = instalar(page);
    await expect(boton).toBeVisible();
    await expect(boton).toHaveAttribute('aria-expanded', 'false');
    await boton.press('Enter');
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
    const instrucciones = page.getByText(/Compartir.*Agregar a pantalla de inicio/);
    await expect(instrucciones).toBeVisible();
    await expect(instrucciones).toHaveCSS('transition-duration', reducir ? '0s' : /0\.16s/);
    await boton.press('Escape');
    await expect(boton).toHaveAttribute('aria-expanded', 'false');
    await expect(instrucciones).toBeHidden();
    await expect(boton).toBeFocused();
  });
}

for (const mode of ['standalone', 'iOS'] as const) {
  test(`la app abierta en modo ${mode} no ofrece volver a instalarse`, async ({ page, isMobile }) => {
    await page.addInitScript(modo => {
      if (modo === 'iOS') {
        Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone)' });
        Object.defineProperty(navigator, 'standalone', { value: true });
      } else {
        const matchMedia = window.matchMedia.bind(window);
        window.matchMedia = query => {
          const media = matchMedia(query);
          if (query === '(display-mode: standalone)') Object.defineProperty(media, 'matches', { value: true });
          return media;
        };
      }
    }, mode);
    await page.goto('/');
    await abrirMenu(page, isMobile);
    await ofrecerInstalacion(page);
    await expect(instalar(page)).toBeHidden();
  });
}
