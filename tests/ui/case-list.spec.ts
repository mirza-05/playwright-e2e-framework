import { buildCase, uniqueRecordNumber } from '../support/case-data';
import { expect, test } from '../support/fixtures';

test.describe('Finding cases', () => {
  test('searching by record number shows only that case', async ({ registryPage, casesApi, seededCase }) => {
    const other = await casesApi.create();

    await registryPage.search(seededCase.recordNumber);

    await expect(registryPage.resultCount).toHaveText('Showing 1 case');
    await expect(registryPage.rowFor(seededCase.recordNumber)).toBeVisible();
    await expect(registryPage.rowFor(other.recordNumber)).toHaveCount(0);
  });

  test('the status filter narrows a search', async ({ registryPage, casesApi }) => {
    const facility = `Filter Clinic ${uniqueRecordNumber('F')}`;
    const openCase = await casesApi.create(buildCase({ facility }));
    const validatedCase = await casesApi.create(buildCase({ facility }));
    await casesApi.update(validatedCase.id, { status: 'Validated' });

    await registryPage.search(facility);
    await expect(registryPage.resultCount).toHaveText('Showing 2 cases');

    await registryPage.filterByStatus('Validated');

    await expect(registryPage.resultCount).toHaveText('Showing 1 case');
    await expect(registryPage.rowFor(validatedCase.recordNumber)).toBeVisible();
    await expect(registryPage.rowFor(openCase.recordNumber)).toHaveCount(0);
  });

  test('the newest case is listed first', async ({ registryPage, casesApi }) => {
    const facility = `Order Clinic ${uniqueRecordNumber('O')}`;
    const older = await casesApi.create(buildCase({ facility }));
    const newer = await casesApi.create(buildCase({ facility }));

    await registryPage.search(facility);

    await expect(registryPage.caseRows).toHaveCount(2);
    await expect(registryPage.caseRows.nth(0).getByRole('rowheader')).toHaveText(newer.recordNumber);
    await expect(registryPage.caseRows.nth(1).getByRole('rowheader')).toHaveText(older.recordNumber);
  });

  test('a search with no matches says so', async ({ registryPage }) => {
    await registryPage.search(uniqueRecordNumber('NONE'));

    await expect(registryPage.resultCount).toHaveText('No cases match your search.');
    await expect(registryPage.caseRows).toHaveCount(0);
  });

  test('text entered by a user is shown as text, not rendered as HTML', async ({ registryPage, casesApi }) => {
    const facility = '<b>Bold Clinic</b>';
    const created = await casesApi.create(buildCase({ facility }));

    await registryPage.search(created.recordNumber);

    await expect(registryPage.rowFor(created.recordNumber).getByRole('cell', { name: facility })).toBeVisible();
    await expect(registryPage.rowFor(created.recordNumber).locator('b')).toHaveCount(0);
  });
});

test.describe('Changing a case', () => {
  test('an open case can be validated', { tag: '@smoke' }, async ({ registryPage, seededCase }) => {
    await registryPage.openForEdit(seededCase.recordNumber);
    await expect(registryPage.recordNumber).not.toBeEditable();

    await registryPage.setStatus('Validated');
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText(`Case ${seededCase.recordNumber} saved.`);
    await expect(
      registryPage.rowFor(seededCase.recordNumber).getByRole('cell', { name: 'Validated', exact: true }),
    ).toBeVisible();
  });

  test('an open case cannot be closed before it is validated', async ({ registryPage, casesApi, seededCase }) => {
    await registryPage.openForEdit(seededCase.recordNumber);
    await registryPage.setStatus('Closed');
    await registryPage.save();

    await expect(registryPage.fieldError('status')).toHaveText('A case must be validated before it can be closed');
    expect((await casesApi.get(seededCase.id)).status).toBe('Open');
  });

  test('cancelling an edit leaves the case unchanged', async ({ registryPage, casesApi, seededCase }) => {
    await registryPage.openForEdit(seededCase.recordNumber);
    await registryPage.fillForm({ facility: 'Changed but not saved' });
    await registryPage.cancelEditButton.click();

    await expect(registryPage.formHeading).toHaveText('New case');
    expect((await casesApi.get(seededCase.id)).facility).toBe(seededCase.facility);
  });
});

test.describe('Deleting a case', () => {
  test('a case is removed only after the delete is confirmed', async ({ registryPage, casesApi, seededCase }) => {
    await registryPage.requestDelete(seededCase.recordNumber);
    await registryPage.confirmDelete(seededCase.recordNumber);

    await expect(registryPage.formStatus).toHaveText(`Case ${seededCase.recordNumber} deleted.`);
    await expect(registryPage.rowFor(seededCase.recordNumber)).toHaveCount(0);
    expect((await casesApi.getRaw(seededCase.id)).status()).toBe(404);
  });

  test('choosing Keep leaves the case in place', async ({ registryPage, casesApi, seededCase }) => {
    await registryPage.requestDelete(seededCase.recordNumber);
    await registryPage.keepCase(seededCase.recordNumber);

    await expect(registryPage.rowFor(seededCase.recordNumber)).toBeVisible();
    expect((await casesApi.getRaw(seededCase.id)).status()).toBe(200);
  });
});
