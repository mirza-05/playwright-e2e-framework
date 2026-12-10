import { buildCase, isoDate, recordNumberOfLength, uniqueRecordNumber } from '../support/case-data';
import { expect, test } from '../support/fixtures';

test.describe('Cases API', () => {
  test('health endpoint reports ok', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.get('/api/health');

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok' });
  });

  test.describe('creating a case', () => {
    test('returns 201 with the stored record and a Location header', { tag: '@smoke' }, async ({ casesApi }) => {
      const input = buildCase();

      const response = await casesApi.createRaw(input);
      const body = await response.json();
      casesApi.track(input.recordNumber);

      expect(response.status()).toBe(201);
      expect(response.headers()['location']).toBe(`/api/cases/${body.id}`);
      expect(body).toMatchObject({ ...input, status: 'Open' });
      expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(Date.parse(body.createdAt)).not.toBeNaN();
      expect(body.updatedAt).toBe(body.createdAt);
    });

    test('a new case always starts as Open, whatever status is sent', async ({ casesApi }) => {
      const input = buildCase();
      casesApi.track(input.recordNumber);

      const response = await casesApi.createRaw({ ...input, status: 'Closed' });

      expect(response.status()).toBe(201);
      expect((await response.json()).status).toBe('Open');
    });

    const invalidInputs: Array<{ name: string; change: Record<string, unknown>; field: string; message: string }> = [
      {
        name: 'a missing record number',
        change: { recordNumber: '' },
        field: 'recordNumber',
        message: 'Record number is required',
      },
      {
        name: 'a record number with invalid characters',
        change: { recordNumber: 'TR 1/2' },
        field: 'recordNumber',
        message: 'Record number must be 3 to 20 letters, digits or dashes',
      },
      { name: 'a blank facility', change: { facility: '   ' }, field: 'facility', message: 'Facility is required' },
      {
        name: 'a facility longer than 80 characters',
        change: { facility: 'x'.repeat(81) },
        field: 'facility',
        message: 'Facility must be 80 characters or fewer',
      },
      {
        name: 'an unknown mechanism',
        change: { mechanism: 'Unknown' },
        field: 'mechanism',
        message: 'Select a mechanism of injury',
      },
      {
        name: 'a missing arrival date',
        change: { arrivalDate: undefined },
        field: 'arrivalDate',
        message: 'Arrival date is required',
      },
      {
        name: 'an impossible arrival date',
        change: { arrivalDate: '2025-02-30' },
        field: 'arrivalDate',
        message: 'Arrival date must be a valid date',
      },
      {
        name: 'a future arrival date',
        change: { arrivalDate: isoDate(2) },
        field: 'arrivalDate',
        message: 'Arrival date cannot be in the future',
      },
      {
        name: 'a negative age',
        change: { age: -1 },
        field: 'age',
        message: 'Age must be a whole number from 0 to 120',
      },
      {
        name: 'a fractional age',
        change: { age: 4.5 },
        field: 'age',
        message: 'Age must be a whole number from 0 to 120',
      },
      {
        name: 'an age sent as text',
        change: { age: '42' },
        field: 'age',
        message: 'Age must be a whole number from 0 to 120',
      },
      {
        name: 'a severity score of 0',
        change: { severityScore: 0 },
        field: 'severityScore',
        message: 'Severity score must be a whole number from 1 to 75',
      },
      {
        name: 'a severity score of 76',
        change: { severityScore: 76 },
        field: 'severityScore',
        message: 'Severity score must be a whole number from 1 to 75',
      },
    ];

    for (const { name, change, field, message } of invalidInputs) {
      test(`rejects ${name} with 422`, async ({ casesApi }) => {
        const input = { ...buildCase(), ...change };
        if (typeof input.recordNumber === 'string' && input.recordNumber) casesApi.track(input.recordNumber);

        const response = await casesApi.createRaw(input);

        expect(response.status()).toBe(422);
        expect(await response.json()).toEqual({ message: 'Validation failed', errors: { [field]: message } });
      });
    }

    // Values that sit exactly on a limit must be accepted. Testing only the invalid side
    // of a boundary would miss an off-by-one error in the rule itself.
    const boundaryInputs: Array<{ name: string; change: () => Record<string, unknown> }> = [
      { name: 'the lowest severity score, 1', change: () => ({ severityScore: 1 }) },
      { name: 'the highest severity score, 75', change: () => ({ severityScore: 75 }) },
      { name: 'an age of 0', change: () => ({ age: 0 }) },
      { name: 'an age of 120', change: () => ({ age: 120 }) },
      { name: 'an arrival date of today', change: () => ({ arrivalDate: isoDate(0) }) },
      { name: 'a facility of exactly 80 characters', change: () => ({ facility: 'x'.repeat(80) }) },
      { name: 'a record number of exactly 3 characters', change: () => ({ recordNumber: recordNumberOfLength(3) }) },
      { name: 'a record number of exactly 20 characters', change: () => ({ recordNumber: recordNumberOfLength(20) }) },
    ];

    for (const { name, change } of boundaryInputs) {
      test(`accepts ${name}`, async ({ casesApi }) => {
        const input = { ...buildCase(), ...change() };
        casesApi.track(String(input.recordNumber));

        const response = await casesApi.createRaw(input);

        expect(response.status(), await response.text()).toBe(201);
        expect(await response.json()).toMatchObject(input);
      });
    }

    for (const length of [2, 21]) {
      test(`rejects a record number of ${length} characters with 422`, async ({ casesApi }) => {
        const recordNumber = recordNumberOfLength(length);
        casesApi.track(recordNumber);

        const response = await casesApi.createRaw(buildCase({ recordNumber }));

        expect(response.status()).toBe(422);
        expect((await response.json()).errors).toEqual({
          recordNumber: 'Record number must be 3 to 20 letters, digits or dashes',
        });
      });
    }

    test('reports every invalid field in one response', async ({ casesApi }) => {
      const response = await casesApi.createRaw({});

      expect(response.status()).toBe(422);
      const { errors } = await response.json();
      expect(Object.keys(errors).sort()).toEqual(
        ['age', 'arrivalDate', 'facility', 'mechanism', 'recordNumber', 'severityScore'].sort(),
      );
    });

    test('rejects a duplicate record number with 409, ignoring letter case', async ({ casesApi, seededCase }) => {
      const response = await casesApi.createRaw(buildCase({ recordNumber: seededCase.recordNumber.toLowerCase() }));

      expect(response.status()).toBe(409);
      expect((await response.json()).errors).toEqual({ recordNumber: 'Record number already exists' });
    });

    test('rejects a body that is not valid JSON with 400', async ({ request }) => {
      const response = await request.post('/api/cases', {
        headers: { 'Content-Type': 'application/json' },
        data: Buffer.from('{"recordNumber": '),
      });

      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({ message: 'Request body is not valid JSON' });
    });
  });

  test.describe('reading cases', () => {
    test('returns a case by id', async ({ casesApi, seededCase }) => {
      expect(await casesApi.get(seededCase.id)).toEqual(seededCase);
    });

    test('returns 404 for an unknown id', async ({ casesApi }) => {
      const response = await casesApi.getRaw('00000000-0000-0000-0000-000000000000');

      expect(response.status()).toBe(404);
      expect(await response.json()).toEqual({ message: 'Case not found' });
    });

    test('search matches record number and facility, ignoring letter case', async ({ casesApi }) => {
      const facility = `Search Clinic ${uniqueRecordNumber('S')}`;
      const first = await casesApi.create(buildCase({ facility }));
      const second = await casesApi.create(buildCase({ facility }));

      const byFacility = await casesApi.list({ q: facility.toUpperCase() });
      const byRecordNumber = await casesApi.list({ q: first.recordNumber.toLowerCase() });

      expect(byFacility.total).toBe(2);
      expect(byFacility.items.map((item) => item.id).sort()).toEqual([first.id, second.id].sort());
      expect(byRecordNumber.items.map((item) => item.id)).toEqual([first.id]);
    });

    test('lists the newest case first', async ({ casesApi }) => {
      const facility = `Order Clinic ${uniqueRecordNumber('O')}`;
      const first = await casesApi.create(buildCase({ facility }));
      const second = await casesApi.create(buildCase({ facility }));
      const third = await casesApi.create(buildCase({ facility }));

      const { items } = await casesApi.list({ q: facility });

      expect(items.map((item) => item.id)).toEqual([third.id, second.id, first.id]);
    });

    test('status filter returns only cases in that status', async ({ casesApi }) => {
      const facility = `Status Clinic ${uniqueRecordNumber('S')}`;
      const openCase = await casesApi.create(buildCase({ facility }));
      const validatedCase = await casesApi.create(buildCase({ facility }));
      await casesApi.update(validatedCase.id, { status: 'Validated' });

      const open = await casesApi.list({ q: facility, status: 'Open' });
      const validated = await casesApi.list({ q: facility, status: 'Validated' });

      expect(open.items.map((item) => item.id)).toEqual([openCase.id]);
      expect(validated.items.map((item) => item.id)).toEqual([validatedCase.id]);
    });
  });

  test.describe('updating a case', () => {
    test('changes only the fields that are sent', async ({ casesApi, seededCase }) => {
      const updated = await casesApi.update(seededCase.id, { severityScore: 50 });

      expect(updated).toMatchObject({ ...seededCase, severityScore: 50, updatedAt: updated.updatedAt });
    });

    test('moves updatedAt forward on every change and never touches createdAt', async ({ casesApi, seededCase }) => {
      const first = await casesApi.update(seededCase.id, { age: 50 });
      const second = await casesApi.update(seededCase.id, { age: 51 });

      expect(Date.parse(first.updatedAt)).toBeGreaterThan(Date.parse(seededCase.updatedAt));
      expect(Date.parse(second.updatedAt)).toBeGreaterThan(Date.parse(first.updatedAt));
      expect(second.createdAt).toBe(seededCase.createdAt);
    });

    test('a rejected update leaves the stored case unchanged', async ({ casesApi, seededCase }) => {
      const response = await casesApi.updateRaw(seededCase.id, { age: 200, facility: 'Should not be saved' });

      expect(response.status()).toBe(422);
      expect(await casesApi.get(seededCase.id)).toEqual(seededCase);
    });

    test('follows the workflow Open, Validated, Closed', async ({ casesApi, seededCase }) => {
      expect((await casesApi.update(seededCase.id, { status: 'Validated' })).status).toBe('Validated');
      expect((await casesApi.update(seededCase.id, { status: 'Closed' })).status).toBe('Closed');
    });

    test('refuses to close a case that has not been validated', async ({ casesApi, seededCase }) => {
      const response = await casesApi.updateRaw(seededCase.id, { status: 'Closed' });

      expect(response.status()).toBe(422);
      expect((await response.json()).errors).toEqual({ status: 'A case must be validated before it can be closed' });
      expect((await casesApi.get(seededCase.id)).status).toBe('Open');
    });

    test('refuses to reopen a closed case', async ({ casesApi, seededCase }) => {
      await casesApi.update(seededCase.id, { status: 'Validated' });
      await casesApi.update(seededCase.id, { status: 'Closed' });

      const response = await casesApi.updateRaw(seededCase.id, { status: 'Open' });

      expect(response.status()).toBe(422);
      expect((await response.json()).errors).toEqual({ status: 'A closed case cannot be reopened' });
    });

    test('refuses to change the record number', async ({ casesApi, seededCase }) => {
      const response = await casesApi.updateRaw(seededCase.id, { recordNumber: uniqueRecordNumber() });

      expect(response.status()).toBe(422);
      expect((await response.json()).errors).toEqual({ recordNumber: 'Record number cannot be changed' });
    });

    test('returns 404 for an unknown id', async ({ casesApi }) => {
      const response = await casesApi.updateRaw('00000000-0000-0000-0000-000000000000', { age: 5 });

      expect(response.status()).toBe(404);
    });
  });

  test.describe('deleting a case', () => {
    test('returns 204, and the case can no longer be read', async ({ casesApi, seededCase }) => {
      const response = await casesApi.deleteRaw(seededCase.id);

      expect(response.status()).toBe(204);
      expect((await casesApi.getRaw(seededCase.id)).status()).toBe(404);
    });

    test('returns 404 when the case was already deleted', async ({ casesApi, seededCase }) => {
      await casesApi.deleteRaw(seededCase.id);

      expect((await casesApi.deleteRaw(seededCase.id)).status()).toBe(404);
    });
  });

  test('unsupported methods are rejected with 405 and an Allow header', async ({ request }) => {
    const response = await request.put('/api/cases', { data: {} });

    expect(response.status()).toBe(405);
    expect(response.headers()['allow']).toBe('GET, POST');
  });
});
