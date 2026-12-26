import { expect, test, type Page } from '@playwright/test';

async function completeWizard(page: Page, options: { product?: 'Mobile' | 'Home Wi-Fi' | 'Mobile broadband'; symptom?: string; providerQuery?: string; plan?: string; device?: string } = {}) {
  await page.goto('/diagnose');
  await expect(page.getByRole('heading', { name: 'What kind of connection is having trouble?' })).toBeVisible();

  // Step 1: connection type and main symptom.
  const productLabel = page.locator('label').filter({ has: page.getByText(options.product ?? 'Home Wi-Fi', { exact: true }) });
  await productLabel.click();
  await expect(productLabel.locator('input[type="radio"]')).toBeChecked();
  await page.getByRole('radio', { name: new RegExp(options.symptom ?? 'Slow speeds') }).check();
  const continueButton = page.getByRole('button', { name: 'Continue', exact: true });
  await continueButton.click();

  // Step 2: provider & plan. The estimate is never auto-confirmed.
  await expect(page.getByRole('heading', { name: 'Who is your provider?' })).toBeVisible();
  const provider = page.getByLabel('Provider name');
  await expect(provider).toBeVisible();
  // Wait for the provider catalog to load, then pick a provider from the list.
  const providerButton = page.getByRole('button', { name: /Maxis/i });
  if (await providerButton.count()) {
    await providerButton.first().click();
  } else {
    await provider.fill('Maxis');
  }
  // Typing or picking never confirms: continuing without ticking must show an error.
  await continueButton.click();
  await expect(page.getByRole('alert')).toContainText('confirm');
  // Auto-confirm suggestion must not have happened before the user acts.
  await page.getByRole('checkbox', { name: 'I confirm this is my provider.' }).check();
  await page.getByLabel('Plan speed in Mbps').fill(options.plan ?? '100');
  await continueButton.click();

  // Step 3: device. Catalog listings are unverified; manual entry always works.
  await expect(page.getByRole('heading', { name: 'Which device are you testing?' })).toBeVisible();
  await page.getByLabel(/(Router|Phone) brand and model/).fill(options.device ?? 'Demo Router AX3000');
  await page.getByLabel(/Firmware/).fill('1.0.0-demo');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Step 4: consent.
  await expect(page.getByRole('heading', { name: 'Your data and consent' })).toBeVisible();
  const submit = page.getByRole('button', { name: 'Create anonymous session and continue' });
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox', { name: /I have read and agree to this data notice/ }).check();
  await expect(submit).toBeEnabled();
  await submit.click();

  await expect(page).toHaveURL(/\/diagnose\/test$/);
  await expect(page.getByRole('heading', { name: 'Measure, or continue with guidance' })).toBeVisible();
}

test.describe('Free diagnostic flow', () => {
  test('wizard to honest guidance without any measurement (no payment)', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));

    await completeWizard(page);

    // No real internet measurement is offered.
    await expect(page.getByText('Internet measurement is not available yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run local development probe' })).toBeVisible();

    // Skip the local-only probe and continue with guidance based on answers.
    await page.getByRole('button', { name: 'Skip test and get guidance' }).click();
    await expect(page).toHaveURL(/\/diagnose\/results$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guidance based on your answers');
    await expect(page.getByRole('heading', { name: 'What the evidence suggests' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Try these next' })).toBeVisible();

    // Checkout is closed and no payment call-to-action is rendered.
    await expect(page.getByRole('heading', { name: 'Payment', exact: true })).toBeVisible();
    await expect(page.getByText('Checkout is closed').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /pay now/i })).toHaveCount(0);
    await expect(page.getByText('Why payment is not requested')).toBeVisible();

    // Refreshing restores the same anonymous report from sessionStorage.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guidance based on your answers');

    // No unexpected console or runtime errors should occur.
    expect(consoleErrors.filter((text) => !/favicon/i.test(text))).toEqual([]);
  });

  test('local development probe runs only against loopback and is labelled as not internet performance', async ({ page }) => {
    await completeWizard(page, { product: 'Mobile', symptom: 'Slow speeds', plan: '50', device: 'Demo Phone 5G' });

    const runButton = page.getByRole('button', { name: 'Run local development probe' });
    await expect(runButton).toBeVisible();
    await runButton.click();

    // Wait for submit + analysis + navigation to the report.
    await expect(page).toHaveURL(/\/diagnose\/results$/, { timeout: 45_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Local development probe only');

    // The measurement card is present and explicitly labelled local-only.
    await expect(page.getByRole('heading', { name: 'Measurements' })).toBeVisible();
    await expect(page.getByText(/^Local loopback .* not internet performance$/).first()).toBeVisible();
    await expect(page.getByText(/Loopback figures can be very high or low/)).toBeVisible();
    await expect(page.getByText('Download', { exact: true })).toBeVisible();
    await expect(page.getByText('Upload', { exact: true })).toBeVisible();

    // Payment still must not be requested for local development evidence.
    await expect(page.getByText('Checkout is closed').first()).toBeVisible();
  });

  test('device photo flow is local, privacy-safe and has manual fallback', async ({ page }) => {
    await page.goto('/diagnose');
    await page.locator('label').filter({ has: page.getByText('Home Wi-Fi', { exact: true }) }).click();
    await page.getByRole('radio', { name: /Slow speeds/ }).check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await page.getByLabel('Provider name').fill('Maxis');
    await page.getByRole('checkbox', { name: 'I confirm this is my provider.' }).check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Which device are you testing?' })).toBeVisible();
    await expect(page.getByText(/The image is redrawn locally|redrawn locally|Process a photo only/).first()).toBeVisible();
    await expect(page.getByLabel(/Add a router or phone label photo/)).toBeVisible();
    await page.getByLabel(/(Router|Phone) brand and model/).fill('Demo Router AX3000');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your data and consent' })).toBeVisible();
  });

  test('invalid and expired session shows an honest recoverable state', async ({ page }) => {
    await page.goto('/diagnose/results');
    await expect(page.getByText(/expired|no longer available|not available/i).first()).toBeVisible();

    await page.goto('/diagnose/test');
    await expect(page.getByRole('heading', { name: 'No active check yet' })).toBeVisible();
    await page.locator('#main-content').getByRole('link', { name: 'Start free check' }).click();
    await expect(page).toHaveURL(/\/diagnose$/);
  });
});
