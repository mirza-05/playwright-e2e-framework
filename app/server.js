'use strict';

/**
 * Case Registry demo app.
 *
 * A zero-dependency Node.js server that exposes a small REST API and serves a static
 * front end. It exists only so the test suites in this repository have a realistic,
 * forms-and-data application to run against. All data is synthetic and held in memory.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 100 * 1024;

const STATUSES = ['Open', 'Validated', 'Closed'];
const MECHANISMS = ['Fall', 'Motor vehicle collision', 'Penetrating injury', 'Burn', 'Other'];
const EDITABLE_FIELDS = ['facility', 'mechanism', 'arrivalDate', 'age', 'severityScore', 'status'];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const SEED_CASES = [
  {
    recordNumber: 'TR-1001',
    facility: 'Lakeside General Hospital',
    mechanism: 'Fall',
    arrivalDate: '2026-01-12',
    age: 67,
    severityScore: 9,
  },
  {
    recordNumber: 'TR-1002',
    facility: 'Northfield Medical Center',
    mechanism: 'Motor vehicle collision',
    arrivalDate: '2026-02-03',
    age: 34,
    severityScore: 22,
  },
  {
    recordNumber: 'TR-1003',
    facility: 'Lakeside General Hospital',
    mechanism: 'Burn',
    arrivalDate: '2026-02-20',
    age: 8,
    severityScore: 4,
  },
];

/** @type {Map<string, object>} */
const cases = new Map();

// ---------- helpers ----------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function todayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function findByRecordNumber(recordNumber) {
  const wanted = recordNumber.toLowerCase();
  for (const item of cases.values()) {
    if (item.recordNumber.toLowerCase() === wanted) return item;
  }
  return undefined;
}

/** Returns a map of field name to error message. An empty object means the input is valid. */
function validate(input) {
  const errors = {};

  const recordNumber = typeof input.recordNumber === 'string' ? input.recordNumber.trim() : '';
  if (!recordNumber) {
    errors.recordNumber = 'Record number is required';
  } else if (!/^[A-Za-z0-9-]{3,20}$/.test(recordNumber)) {
    errors.recordNumber = 'Record number must be 3 to 20 letters, digits or dashes';
  }

  const facility = typeof input.facility === 'string' ? input.facility.trim() : '';
  if (!facility) {
    errors.facility = 'Facility is required';
  } else if (facility.length > 80) {
    errors.facility = 'Facility must be 80 characters or fewer';
  }

  if (!MECHANISMS.includes(input.mechanism)) {
    errors.mechanism = 'Select a mechanism of injury';
  }

  if (input.arrivalDate === undefined || input.arrivalDate === null || input.arrivalDate === '') {
    errors.arrivalDate = 'Arrival date is required';
  } else if (!isIsoDate(input.arrivalDate)) {
    errors.arrivalDate = 'Arrival date must be a valid date';
  } else if (input.arrivalDate > todayIso()) {
    errors.arrivalDate = 'Arrival date cannot be in the future';
  }

  if (!Number.isInteger(input.age) || input.age < 0 || input.age > 120) {
    errors.age = 'Age must be a whole number from 0 to 120';
  }

  if (!Number.isInteger(input.severityScore) || input.severityScore < 1 || input.severityScore > 75) {
    errors.severityScore = 'Severity score must be a whole number from 1 to 75';
  }

  if (!STATUSES.includes(input.status)) {
    errors.status = 'Status must be Open, Validated or Closed';
  }

  return errors;
}

function insertCase(input) {
  const now = new Date().toISOString();
  const record = {
    id: randomUUID(),
    recordNumber: input.recordNumber.trim(),
    facility: input.facility.trim(),
    mechanism: input.mechanism,
    arrivalDate: input.arrivalDate,
    age: input.age,
    severityScore: input.severityScore,
    status: 'Open',
    createdAt: now,
    updatedAt: now,
  };
  cases.set(record.id, record);
  return record;
}

function seed() {
  cases.clear();
  for (const item of SEED_CASES) insertCase(item);
}

function sendJson(res, status, body, headers = {}) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body is too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', reject);
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed;
      try {
        parsed = raw ? JSON.parse(raw) : {};
      } catch {
        reject(new HttpError(400, 'Request body is not valid JSON'));
        return;
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        reject(new HttpError(400, 'Request body must be a JSON object'));
        return;
      }
      resolve(parsed);
    });
  });
}

// ---------- API ----------

function listCases(url) {
  const status = url.searchParams.get('status');
  const query = (url.searchParams.get('q') || '').trim().toLowerCase();

  let items = [...cases.values()];
  if (status) items = items.filter((item) => item.status === status);
  if (query) {
    items = items.filter(
      (item) => item.recordNumber.toLowerCase().includes(query) || item.facility.toLowerCase().includes(query),
    );
  }
  // The map keeps insertion order, so reversing it lists the newest case first.
  items.reverse();
  return { items, total: items.length };
}

async function createCase(req, res) {
  const body = await readJsonBody(req);
  const errors = validate({ ...body, status: 'Open' });
  if (Object.keys(errors).length > 0) {
    return sendJson(res, 422, { message: 'Validation failed', errors });
  }
  if (findByRecordNumber(body.recordNumber.trim())) {
    return sendJson(res, 409, {
      message: 'A case with this record number already exists',
      errors: { recordNumber: 'Record number already exists' },
    });
  }
  const record = insertCase(body);
  return sendJson(res, 201, record, { Location: `/api/cases/${record.id}` });
}

async function updateCase(req, res, existing) {
  const body = await readJsonBody(req);
  const merged = { ...existing };
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) merged[field] = body[field];
  }

  const errors = validate(merged);
  if (body.recordNumber !== undefined && body.recordNumber !== existing.recordNumber) {
    errors.recordNumber = 'Record number cannot be changed';
  }
  // Workflow rules: Open -> Validated -> Closed. A closed case is final.
  if (!errors.status) {
    if (existing.status === 'Open' && merged.status === 'Closed') {
      errors.status = 'A case must be validated before it can be closed';
    } else if (existing.status === 'Closed' && merged.status !== 'Closed') {
      errors.status = 'A closed case cannot be reopened';
    }
  }
  if (Object.keys(errors).length > 0) {
    return sendJson(res, 422, { message: 'Validation failed', errors });
  }

  merged.facility = merged.facility.trim();
  // Always move the timestamp forward, even for two updates in the same millisecond.
  const earliest = Date.parse(existing.updatedAt) + 1;
  merged.updatedAt = new Date(Math.max(Date.now(), earliest)).toISOString();
  cases.set(existing.id, merged);
  return sendJson(res, 200, merged);
}

async function handleApi(req, res, url) {
  const segments = url.pathname.split('/').filter(Boolean); // e.g. ['api', 'cases', '<id>']
  const { method } = req;

  if (url.pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { status: 'ok', cases: cases.size });
  }

  // Local convenience only: restores the seed data. The test suites do not rely on it,
  // because each test creates and removes its own uniquely numbered cases.
  if (url.pathname === '/api/test/reset' && method === 'POST') {
    seed();
    return sendJson(res, 200, { status: 'reset', cases: cases.size });
  }

  if (segments[1] === 'cases' && segments.length === 2) {
    if (method === 'GET') return sendJson(res, 200, listCases(url));
    if (method === 'POST') return createCase(req, res);
    return sendJson(res, 405, { message: 'Method not allowed' }, { Allow: 'GET, POST' });
  }

  if (segments[1] === 'cases' && segments.length === 3) {
    const existing = cases.get(segments[2]);
    if (!existing) return sendJson(res, 404, { message: 'Case not found' });
    if (method === 'GET') return sendJson(res, 200, existing);
    if (method === 'PATCH') return updateCase(req, res, existing);
    if (method === 'DELETE') {
      cases.delete(existing.id);
      res.writeHead(204);
      return res.end();
    }
    return sendJson(res, 405, { message: 'Method not allowed' }, { Allow: 'GET, PATCH, DELETE' });
  }

  return sendJson(res, 404, { message: 'Not found' });
}

// ---------- static files ----------

function serveStatic(res, url) {
  const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    return res.end(content);
  });
}

// ---------- server ----------

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((error) => {
      const status = error instanceof HttpError ? error.status : 500;
      const message = error instanceof HttpError ? error.message : 'Internal server error';
      if (status === 500) console.error(error);
      if (!res.headersSent) sendJson(res, status, { message });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  serveStatic(res, url);
});

seed();
server.listen(PORT, HOST, () => {
  console.log(`Case Registry demo app running at http://${HOST}:${PORT}`);
});
