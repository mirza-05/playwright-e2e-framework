import { buildCase, isoDate } from '../support/case-data';
import { expect, test } from '../support/fixtures';

test.describe('Registering a case', () => {
  test('a valid case is saved and appears in the list', { tag: '@smoke' }, async ({ registryPage, casesApi }) => {
    const newCase = buildCase({ facility: 'Northfield Medical Center', mechanism: 'Burn', age: 31, severityScore: 16 });
    casesApi.track(newCase.recordNumber);

    await registryPage.createCase(newCase);
    await registryPage.search(newCase.recordNumber);

    const row = registryPage.rowFor(newCase.recordNumber);
    await expect(row).toBeVisible();
    await expect(row.getByRole('cell', { name: 'Northfield Medical Center' })).toBeVisible();
    await expect(row.getByRole('cell', { name: 'Burn' })).toBeVisible();
    await expect(row.getByRole('cell', { name: 'Open', exact: true })).toBeVisible();
    await expect(registryPage.resultCount).toHaveText('Showing 1 case');
  });

  test('the form is cleared after a successful save', async ({ registryPage, casesApi }) => {
    const newCase = buildCase();
    casesApi.track(newCase.recordNumber);

    await registryPage.createCase(newCase);

    await expect(registryPage.recordNumber).toBeEmpty();
    await expect(registryPage.facility).toBeEmpty();
    await expect(registryPage.formHeading).toHaveText('New case');
  });

  test('every required field is reported when the form is submitted empty', async ({ registryPage }) => {
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText('The case was not saved. Fix the highlighted fields.');
    await expect(registryPage.fieldError('recordNumber')).toHaveText('Record number is required');
    await expect(registryPage.fieldError('facility')).toHaveText('Facility is required');
    await expect(registryPage.fieldError('mechanism')).toHaveText('Select a mechanism of injury');
    await expect(registryPage.fieldError('arrivalDate')).toHaveText('Arrival date is required');
    await expect(registryPage.fieldError('age')).toHaveText('Age must be a whole number from 0 to 120');
    await expect(registryPage.fieldError('severityScore')).toHaveText(
      'Severity score must be a whole number from 1 to 75',
    );
    await expect(registryPage.recordNumber).toHaveAttribute('aria-invalid', 'true');
  });

  for (const severityScore of [0, 76]) {
    test(`a severity score of ${severityScore} is rejected and nothing is stored`, async ({
      registryPage,
      casesApi,
    }) => {
      const newCase = buildCase({ severityScore });
      casesApi.track(newCase.recordNumber);

      await registryPage.fillForm(newCase);
      await registryPage.save();

      await expect(registryPage.fieldError('severityScore')).toHaveText(
        'Severity score must be a whole number from 1 to 75',
      );
      expect(await casesApi.findByRecordNumber(newCase.recordNumber)).toBeUndefined();
    });
  }

  test('an arrival date in the future is rejected', async ({ registryPage, casesApi }) => {
    const newCase = buildCase({ arrivalDate: isoDate(2) });
    casesApi.track(newCase.recordNumber);

    await registryPage.fillForm(newCase);
    await registryPage.save();

    await expect(registryPage.fieldError('arrivalDate')).toHaveText('Arrival date cannot be in the future');
  });

  test('a duplicate record number is rejected', async ({ registryPage, seededCase }) => {
    await registryPage.fillForm(buildCase({ recordNumber: seededCase.recordNumber }));
    await registryPage.save();

    await expect(registryPage.fieldError('recordNumber')).toHaveText('Record number already exists');
  });

  test('entered values are kept when the save is rejected, and the corrected form saves', async ({
    registryPage,
    casesApi,
  }) => {
    const newCase = buildCase({ age: 121 });
    casesApi.track(newCase.recordNumber);

    await registryPage.fillForm(newCase);
    await registryPage.save();
    await expect(registryPage.fieldError('age')).toHaveText('Age must be a whole number from 0 to 120');
    await expect(registryPage.facility).toHaveValue(newCase.facility);

    await registryPage.fillForm({ age: 12 });
    await registryPage.save();

    await expect(registryPage.formStatus).toHaveText(`Case ${newCase.recordNumber} saved.`);
    await expect(registryPage.fieldError('age')).toBeEmpty();
  });
});
