import { expect, test } from '@playwright/test';

test('footer credits the creator and inspiration with links to their repositories', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByText(/código abierto/i)).toBeVisible();
  await expect(footer.getByText(/inspirado en/i)).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Wilson', exact: true })).toHaveAttribute('href', 'https://github.com/wilson-swe/brechasrd');
  await expect(footer.getByRole('link', { name: 'midudev' })).toHaveAttribute('href', 'https://github.com/midudev/brechas.es');
});
