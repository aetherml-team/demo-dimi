const { test, expect } = require('@playwright/test');
const { CONTRACT_URLS } = require('./fixtures/contract-urls');

const FULL_TERMS =
  'Coverage, deliverables, cancellation terms, and usage rights are governed by the Eternus standard terms';

test.describe('Documents contract URLs', () => {
  for (const scenario of CONTRACT_URLS) {
    test(scenario.name, async ({ page }) => {
      await page.goto(scenario.path);
      const sheet = page.locator('#eternus-doc-sheet');
      await expect(sheet).toBeVisible({ timeout: 30000 });

      const title = sheet.locator('h2');
      for (const text of scenario.expect.titleContains || []) {
        await expect(title).toContainText(text);
      }

      if (scenario.expect.metaContains) {
        const meta = sheet.locator('h2').locator('xpath=following-sibling::div[1]');
        for (const text of scenario.expect.metaContains) {
          await expect(meta).toContainText(text);
        }
      }

      if (scenario.expect.ref) {
        await expect(sheet.getByText(`Ref · ${scenario.expect.ref}`)).toBeVisible();
      }

      if (scenario.expect.refSuffix) {
        await expect(sheet.getByText(new RegExp(`Ref · F5${scenario.expect.refSuffix}`))).toBeVisible();
      }

      if (scenario.expect.hasPaymentSchedule) {
        await expect(sheet.getByText('Payment schedule')).toBeVisible();
        await expect(sheet.getByText(/\$\d/)).toBeVisible();
      }

      const terms = sheet.getByText(FULL_TERMS);
      if (scenario.expect.hasFullTerms) {
        await expect(terms).toBeVisible();
      } else {
        await expect(terms).toHaveCount(0);
      }
    });
  }
});
