import { expect, test } from '@playwright/test';

test('footer links to the international sister projects', async ({ page }) => {
  await page.goto('/');
  const countries = page.getByRole('region', { name: 'En otros países' });
  const projects = [
    ['Brechas España', 'https://brechas.es/'],
    ['Brechas Argentina', 'https://brechasar.com/'],
    ['Brechas México', 'https://brechasmexico.com/'],
    ['Brechas Uruguay', 'https://brechasuy.com/'],
    ['Datenlecks Schweiz', 'https://datenlecks.ch/'],
    ['Brechas Colombia', 'https://brechas.co/'],
    ['Données exposées', 'https://donneesexposees.fr/'],
    ['Filtraciones EC', 'https://filtraciones.ec/'],
    ['Breaches.co.uk', 'https://breaches.co.uk/'],
    ['Brechas Guatemala', 'https://brechasgt.com/'],
    ['Esclusas', 'https://esclusas.org/'],
    ['fugadedados.pt', 'https://fugadedados.pt/'],
    ['Brechas Honduras', 'https://brechashn.com/'],
    ['Brecce', 'https://brecce.org/'],
    ['Datenlecks Österreich', 'https://datenlecks.at/'],
    ['Brechas Chile', 'https://brechascl.com/'],
    ['Datenrisse', 'https://datenrisse.de/'],
  ];
  for (const [name, url] of projects) {
    const link = countries.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', url);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await expect(countries.getByRole('link')).toHaveCount(projects.length);
});

test('footer credits the creator and inspiration with links to their repositories', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByText(/código abierto/i)).toBeVisible();
  await expect(footer.getByText(/inspirado en/i)).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Wilson', exact: true })).toHaveAttribute('href', 'https://github.com/wilson-swe/brechasrd');
  await expect(footer.getByRole('link', { name: 'midudev' })).toHaveAttribute('href', 'https://github.com/midudev/brechas.es');
});
