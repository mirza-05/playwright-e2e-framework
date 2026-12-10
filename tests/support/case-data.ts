export const MECHANISMS = ['Fall', 'Motor vehicle collision', 'Penetrating injury', 'Burn', 'Other'] as const;
export const STATUSES = ['Open', 'Validated', 'Closed'] as const;

export type Mechanism = (typeof MECHANISMS)[number];
export type Status = (typeof STATUSES)[number];

/** Fields a user supplies when registering a case. */
export interface CaseInput {
  recordNumber: string;
  facility: string;
  mechanism: Mechanism;
  arrivalDate: string;
  age: number;
  severityScore: number;
}

/** A case as the API returns it. */
export interface CaseRecord extends CaseInput {
  id: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
}

let sequence = 0;

/**
 * Returns a record number that is unique across tests, workers and runs.
 * Unique data is what lets every test run in parallel against one shared app.
 */
export function uniqueRecordNumber(prefix = 'TR'): string {
  sequence += 1;
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.floor(Math.random() * 1296)
    .toString(36)
    .toUpperCase()
    .padStart(2, '0');
  return `${prefix}-${stamp}${random}${sequence}`;
}

/** Local calendar date as YYYY-MM-DD, shifted by the given number of days. */
export function isoDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Builds a valid case. Pass overrides for the fields a test cares about. */
export function buildCase(overrides: Partial<CaseInput> = {}): CaseInput {
  return {
    recordNumber: uniqueRecordNumber(),
    facility: 'Lakeside General Hospital',
    mechanism: 'Fall',
    arrivalDate: isoDate(-1),
    age: 42,
    severityScore: 9,
    ...overrides,
  };
}

/** A random record number of exactly the given length, for boundary tests. */
export function recordNumberOfLength(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return value;
}
