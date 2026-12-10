import { buildCase } from '../support/case-data';
import { expect, test } from '../support/fixtures';

/**
 * Cross-layer checks: what the user sees must match what the server stores.
 * Each test acts in one layer and verifies in the other.
 */
test.describe('UI and API stay consistent', () => {
  test(
    'a case entered in the UI is stored exactly as entered',
    { tag: '@smoke' },
    async ({ registryPage, casesApi }) => {
      const newCase = buildCase({
        facility: '  Riverside Trauma Center  ',
        mechanism: 'Motor vehicle collision',
        age: 0,
        severityScore: 75,
      });
      casesApi.track(newCase.recordNumber);

      await registryPage.createCase(newCase);

      const stored = await casesApi.findByRecordNumber(newCase.recordNumber);
      expect(stored).toMatchObject({
        recordNumber: newCase.recordNumber,
        facility: 'Riverside Trauma Center', // surrounding spaces are trimmed on save
        mechanism: 'Motor vehicle collision',
        arrivalDate: newCase.arrivalDate,
        age: 0,
        severityScore: 75,
        status: 'Open',
      });
    },
  );

  test('a case changed through the API shows the new values in the UI', async ({
    registryPage,
    casesApi,
    seededCase,
  }) => {
    await casesApi.update(seededCase.id, { facility: 'Harbor View Hospital', severityScore: 41, status: 'Validated' });

    await registryPage.page.reload();
    await registryPage.search(seededCase.recordNumber);

    const row = registryPage.rowFor(seededCase.recordNumber);
    await expect(row.getByRole('cell', { name: 'Harbor View Hospital' })).toBeVisible();
    await expect(row.getByRole('cell', { name: '41', exact: true })).toBeVisible();
    await expect(row.getByRole('cell', { name: 'Validated', exact: true })).toBeVisible();
  });

  test('an edit made in the UI updates the stored record and its timestamp', async ({
    registryPage,
    casesApi,
    seededCase,
  }) => {
    await registryPage.openForEdit(seededCase.recordNumber);
    await registryPage.fillForm({ severityScore: 30 });
    await registryPage.save();
    await expect(registryPage.formStatus).toHaveText(`Case ${seededCase.recordNumber} saved.`);

    const stored = await casesApi.get(seededCase.id);
    expect(stored.severityScore).toBe(30);
    expect(stored.createdAt).toBe(seededCase.createdAt);
    expect(Date.parse(stored.updatedAt)).toBeGreaterThan(Date.parse(seededCase.updatedAt));
  });

  test('the full workflow from Open to Closed works through the UI', async ({ registryPage, casesApi, seededCase }) => {
    for (const status of ['Validated', 'Closed'] as const) {
      await registryPage.openForEdit(seededCase.recordNumber);
      await registryPage.setStatus(status);
      await registryPage.save();
      await expect(registryPage.formStatus).toHaveText(`Case ${seededCase.recordNumber} saved.`);
    }

    expect((await casesApi.get(seededCase.id)).status).toBe('Closed');
  });
});
