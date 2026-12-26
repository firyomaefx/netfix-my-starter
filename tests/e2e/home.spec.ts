import { expect, test } from '@playwright/test';

test.describe('Home page', () => {
  test('shows honest product prices, status and bilingual copy', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('slowing your internet');
    await expect(page.getByText('Free diagnosis first')).toBeVisible();

    // Prices: mobile RM9.90, both router products RM19.90 (tax-inclusive, not on sale yet).
    await expect(page.locator('main').getByText('RM9.90')).toHaveCount(1);
    await expect(page.locator('main').getByText('RM19.90')).toHaveCount(2);
    await expect(page.locator('main').getByText('Not on sale yet').first()).toBeVisible();
    await expect(page.locator('main').getByText('6 calendar months per licensed device').first()).toBeVisible();

    // Anchor to the "how" section from the hero button.
    await page.locator('#main-content').getByRole('link', { name: 'See what we check' }).click();
    await expect(page.getByRole('heading', { name: 'From symptom to next safe step' })).toBeVisible();

    // Language toggle to Bahasa Melayu, persisted across reload.
    await page.getByRole('button', { name: 'BM' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
    await expect(page.getByRole('heading', { level: 1 })).not.toContainText('slowing your internet');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
    await page.getByRole('button', { name: 'EN' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    expect(consoleErrors).toEqual([]);
  });

  test('homepage has no horizontal overflow at this viewport', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
