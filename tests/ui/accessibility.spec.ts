import { buildCase } from '../support/case-data';
import { expect, test } from '../support/fixtures';

/**
 * Structural accessibility checks: names, roles, error announcements and focus.
 * They use Playwright's built-in accessibility assertions, so they need no extra dependency.
 */
test.describe('Accessibility', () => {
  test('the form exposes the expected roles and names', async ({ registryPage }) => {
    await expect(registryPage.page.getByRole('form')).toMatchAriaSnapshot(`
      - form "New case":
        - textbox "Record number"
        - textbox "Facility"
        - combobox "Mechanism of injury"
        - textbox "Arrival date"
        - spinbutton "Age"
        - spinbutton "Severity score"
        - combobox "Status" [disabled]
        - button "Save case"
    `);
  });

  test('every visible control has an accessible name', async ({ registryPage }) => {
    const controls = registryPage.page.locator('main').locator('input:visible, select:visible, form button:visible');

    expect(await controls.count()).toBe(10);
    for (const control of await controls.all()) {
      await expect(control).toHaveAccessibleName(/\S/);
    }
  });

  test('the case table has a name and labelled columns', async ({ registryPage }) => {
    const table = registryPage.page.getByRole('table', { name: 'Registered cases' });

    await expect(table.getByRole('columnheader')).toHaveText([
      'Record number',
      'Facility',
      'Mechanism',
      'Arrival date',
      'Age',
      'Severity',
      'Status',
      'Actions',
    ]);
  });

  test('a validation error is tied to its field so a screen reader announces it', async ({
    registryPage,
    casesApi,
  }) => {
    const newCase = buildCase({ severityScore: 76 });
    casesApi.track(newCase.recordNumber);

    await registryPage.fillForm(newCase);
    await registryPage.save();

    await expect(registryPage.severityScore).toHaveAttribute('aria-invalid', 'true');
    await expect(registryPage.severityScore).toHaveAccessibleDescription(
      'Severity score must be a whole number from 1 to 75',
    );
    await expect(registryPage.facility).not.toHaveAttribute('aria-invalid', 'true');
    await expect(registryPage.facility).toHaveAccessibleDescription('');
  });

  test('the form can be submitted with the Enter key', async ({ registryPage, casesApi }) => {
    const newCase = buildCase();
    casesApi.track(newCase.recordNumber);

    await registryPage.fillForm(newCase);
    await registryPage.facility.press('Enter');

    await expect(registryPage.formStatus).toHaveText(`Case ${newCase.recordNumber} saved.`);
  });

  test('focus moves into the form when a case is opened for editing', async ({ registryPage, seededCase }) => {
    await registryPage.openForEdit(seededCase.recordNumber);

    await expect(registryPage.facility).toBeFocused();
  });

  test('focus moves to the Confirm button when a delete is requested', async ({ registryPage, seededCase }) => {
    await registryPage.requestDelete(seededCase.recordNumber);

    await expect(
      registryPage
        .rowFor(seededCase.recordNumber)
        .getByRole('button', { name: `Confirm delete ${seededCase.recordNumber}` }),
    ).toBeFocused();
  });
});
