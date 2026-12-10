import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { buildCase, type CaseInput, type CaseRecord } from './case-data';

export interface CaseList {
  items: CaseRecord[];
  total: number;
}

/**
 * Thin client for the cases API.
 *
 * Tests use it to arrange data, to check what the server stored, and to clean up.
 * Every case it creates (or is told about with `track`) is removed after the test.
 */
export class CasesApi {
  private readonly createdIds = new Set<string>();
  private readonly trackedRecordNumbers = new Set<string>();

  constructor(private readonly request: APIRequestContext) {}

  // ----- raw calls: return the response so a test can assert on status and body -----

  createRaw(data: unknown): Promise<APIResponse> {
    return this.request.post('/api/cases', { data });
  }

  getRaw(id: string): Promise<APIResponse> {
    return this.request.get(`/api/cases/${id}`);
  }

  updateRaw(id: string, data: unknown): Promise<APIResponse> {
    return this.request.patch(`/api/cases/${id}`, { data });
  }

  deleteRaw(id: string): Promise<APIResponse> {
    return this.request.delete(`/api/cases/${id}`);
  }

  // ----- typed helpers: assert success and return the parsed record -----

  async create(input: CaseInput = buildCase()): Promise<CaseRecord> {
    const response = await this.createRaw(input);
    expect(response.status(), await response.text()).toBe(201);
    const record = (await response.json()) as CaseRecord;
    this.createdIds.add(record.id);
    return record;
  }

  async get(id: string): Promise<CaseRecord> {
    const response = await this.getRaw(id);
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as CaseRecord;
  }

  async update(id: string, changes: Partial<Omit<CaseRecord, 'id' | 'recordNumber'>>): Promise<CaseRecord> {
    const response = await this.updateRaw(id, changes);
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as CaseRecord;
  }

  async list(params: { q?: string; status?: string } = {}): Promise<CaseList> {
    const response = await this.request.get('/api/cases', { params });
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as CaseList;
  }

  async findByRecordNumber(recordNumber: string): Promise<CaseRecord | undefined> {
    const { items } = await this.list({ q: recordNumber });
    return items.find((item) => item.recordNumber === recordNumber);
  }

  /** Registers a case created outside this client (for example through the UI) for cleanup. */
  track(recordNumber: string): void {
    this.trackedRecordNumbers.add(recordNumber);
  }

  async cleanup(): Promise<void> {
    for (const recordNumber of this.trackedRecordNumbers) {
      const found = await this.findByRecordNumber(recordNumber);
      if (found) this.createdIds.add(found.id);
    }
    for (const id of this.createdIds) {
      const response = await this.deleteRaw(id);
      expect([204, 404], `cleanup of case ${id}`).toContain(response.status());
    }
    this.createdIds.clear();
    this.trackedRecordNumbers.clear();
  }
}
