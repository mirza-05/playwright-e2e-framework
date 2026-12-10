import { expect, type Locator, type Page } from '@playwright/test';
import type { CaseInput, Status } from '../support/case-data';

type FieldName = keyof CaseInput | 'status';

/**
 * Page object for the Case Registry screen.
 *
 * Locators use roles and labels, the way a user or a screen reader finds controls,
 * so the tests stay stable when markup or styling changes.
 */
export class RegistryPage {
  readonly formHeading: Locator;
  readonly recordNumber: Locator;
  readonly facility: Locator;
  readonly mechanism: Locator;
  readonly arrivalDate: Locator;
  readonly age: Locator;
  readonly severityScore: Locator;
  readonly status: Locator;
  readonly saveButton: Locator;
  readonly cancelEditButton: Locator;
  readonly formStatus: Locator;
  readonly searchBox: Locator;
  readonly statusFilter: Locator;
  readonly resultCount: Locator;
  readonly caseRows: Locator;

  constructor(readonly page: Page) {
    const form = page.getByRole('form');
    this.formHeading = page.getByRole('heading', { level: 2 }).first();
    this.recordNumber = form.getByLabel('Record number');
    this.facility = form.getByLabel('Facility');
    this.mechanism = form.getByLabel('Mechanism of injury');
    this.arrivalDate = form.getByLabel('Arrival date');
    this.age = form.getByLabel('Age');
    this.severityScore = form.getByLabel('Severity score');
    this.status = form.getByLabel('Status');
    this.saveButton = form.getByRole('button', { name: 'Save case' });
    this.cancelEditButton = form.getByRole('button', { name: 'Cancel edit' });
    this.formStatus = page.getByRole('status');
    this.searchBox = page.getByLabel('Search cases');
    this.statusFilter = page.getByLabel('Filter by status');
    this.resultCount = page.locator('#result-count');
    this.caseRows = page.locator('tbody').getByRole('row');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await expect(this.page.getByRole('heading', { level: 1, name: 'Case Registry' })).toBeVisible();
    // The list loads asynchronously; wait for it so later actions start from a settled page.
    await expect(this.resultCount).not.toBeEmpty();
  }

  /** Fills only the fields that are passed, so a test can leave fields blank on purpose. */
  async fillForm(data: Partial<CaseInput>): Promise<void> {
    if (data.recordNumber !== undefined) await this.recordNumber.fill(data.recordNumber);
    if (data.facility !== undefined) await this.facility.fill(data.facility);
    if (data.mechanism !== undefined) await this.mechanism.selectOption({ label: data.mechanism });
    if (data.arrivalDate !== undefined) await this.arrivalDate.fill(data.arrivalDate);
    if (data.age !== undefined) await this.age.fill(String(data.age));
    if (data.severityScore !== undefined) await this.severityScore.fill(String(data.severityScore));
  }

  async save(): Promise<void> {
    await this.saveButton.click();
  }

  /** Registers a case through the form and waits for the confirmation message. */
  async createCase(data: CaseInput): Promise<void> {
    await this.fillForm(data);
    await this.save();
    await expect(this.formStatus).toHaveText(`Case ${data.recordNumber} saved.`);
  }

  async search(text: string): Promise<void> {
    await this.searchBox.fill(text);
  }

  async filterByStatus(status: Status | 'All'): Promise<void> {
    await this.statusFilter.selectOption({ label: status });
  }

  rowFor(recordNumber: string): Locator {
    return this.caseRows.filter({
      has: this.page.getByRole('rowheader', { name: recordNumber, exact: true }),
    });
  }

  /** Finds the case in the list and opens it in the form for editing. */
  async openForEdit(recordNumber: string): Promise<void> {
    await this.search(recordNumber);
    await this.rowFor(recordNumber)
      .getByRole('button', { name: `Edit ${recordNumber}` })
      .click();
    await expect(this.formHeading).toHaveText(`Edit case ${recordNumber}`);
  }

  async setStatus(status: Status): Promise<void> {
    await this.status.selectOption({ label: status });
  }

  async requestDelete(recordNumber: string): Promise<void> {
    await this.search(recordNumber);
    await this.rowFor(recordNumber)
      .getByRole('button', { name: `Delete ${recordNumber}`, exact: true })
      .click();
  }

  async confirmDelete(recordNumber: string): Promise<void> {
    await this.rowFor(recordNumber)
      .getByRole('button', { name: `Confirm delete ${recordNumber}` })
      .click();
  }

  async keepCase(recordNumber: string): Promise<void> {
    await this.rowFor(recordNumber)
      .getByRole('button', { name: `Keep ${recordNumber}` })
      .click();
  }

  /** The validation message shown under a form field. */
  fieldError(field: FieldName): Locator {
    return this.page.locator(`#${field}-error`);
  }
}
