import { RegistryPage } from '../pages/registry-page';
import { buildCase } from '../support/case-data';
import { expect, test } from '../support/fixtures';

const CASES_URL = /\/api\/cases(\?.*)?$/;

/**
 * How the screen behaves when the server is slow, failing or unreachable.
 * Network interception makes these conditions repeatable without touching the server.
 */
test.describe('When the server misbehaves', () => {
  test('a failed list request shows a clear message instead of an empty table', async ({ page }) => {
    await page.route(CASES_URL, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 500, json: { message: 'Internal server error' } })
        : route.fallback(),
    );
    const registryPage = new RegistryPage(page);

    await registryPage.goto();

    await expect(registryPage.resultCount).toHaveText('The case list could not be loaded.');
    await expect(registryPage.caseRows).toHaveCount(0);
  });

  test('a server error on save keeps what the user typed and says to try again', async ({
    page,
    registryPage,
    casesApi,
  }) => {
    const newCase = buildCase();
    casesApi.track(newCase.recordNumber);
    await page.route(CASES_URL, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { message: 'Internal server error' } })
        : route.fallback(),
    );

    await registryPage.fillForm(newCase);
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText('The case could not be saved. Please try again.');
    await expect(registryPage.recordNumber).toHaveValue(newCase.recordNumber);
    await expect(registryPage.facility).toHaveValue(newCase.facility);
    await expect(registryPage.fieldError('recordNumber')).toBeEmpty();

    // Once the server recovers, the same form saves without retyping.
    await page.unroute(CASES_URL);
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText(`Case ${newCase.recordNumber} saved.`);
    expect(await casesApi.findByRecordNumber(newCase.recordNumber)).toBeDefined();
  });

  test('a dropped connection on save is reported, not silently ignored', async ({ page, registryPage, casesApi }) => {
    const newCase = buildCase();
    casesApi.track(newCase.recordNumber);
    await page.route(CASES_URL, (route) =>
      route.request().method() === 'POST' ? route.abort('connectionfailed') : route.fallback(),
    );

    await registryPage.fillForm(newCase);
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText('The case could not be saved. Please try again.');
    expect(await casesApi.findByRecordNumber(newCase.recordNumber)).toBeUndefined();
  });

  test('a slow response to an old search never overwrites the newer result', async ({
    page,
    registryPage,
    casesApi,
  }) => {
    const slowCase = await casesApi.create();
    const fastCase = await casesApi.create();
    const isSearchFor = (url: string, recordNumber: string) => new URL(url).searchParams.get('q') === recordNumber;

    // Hold back only the first search, so its response arrives after the second one.
    await page.route(CASES_URL, async (route) => {
      if (isSearchFor(route.request().url(), slowCase.recordNumber)) {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
      await route.fallback();
    });

    const slowRequest = page.waitForRequest((request) => isSearchFor(request.url(), slowCase.recordNumber));
    const slowResponse = page.waitForResponse((response) => isSearchFor(response.url(), slowCase.recordNumber));
    await registryPage.search(slowCase.recordNumber);
    await slowRequest;

    await registryPage.search(fastCase.recordNumber);
    await expect(registryPage.rowFor(fastCase.recordNumber)).toBeVisible();

    await slowResponse;
    await expect(registryPage.rowFor(fastCase.recordNumber)).toBeVisible();
    await expect(registryPage.rowFor(slowCase.recordNumber)).toHaveCount(0);
    await expect(registryPage.resultCount).toHaveText('Showing 1 case');
  });
});
