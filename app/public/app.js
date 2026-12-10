(() => {
  'use strict';

  const FIELDS = ['recordNumber', 'facility', 'mechanism', 'arrivalDate', 'age', 'severityScore', 'status'];

  const form = document.getElementById('case-form');
  const formTitle = document.getElementById('form-title');
  const formStatus = document.getElementById('form-status');
  const cancelButton = document.getElementById('cancel-button');
  const searchInput = document.getElementById('search');
  const statusFilter = document.getElementById('status-filter');
  const resultCount = document.getElementById('result-count');
  const rows = document.getElementById('case-rows');

  /** Id of the case being edited, or null when the form creates a new case. */
  let editingId = null;
  /** Guards against a slow list response overwriting a newer one. */
  let latestListRequest = 0;

  async function request(method, url, body) {
    try {
      const response = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = response.status === 204 ? null : await response.json().catch(() => null);
      return { ok: response.ok, status: response.status, data };
    } catch {
      // The request never reached the server (offline, connection dropped).
      return { ok: false, status: 0, data: null };
    }
  }

  function input(field) {
    return document.getElementById(field);
  }

  function clearErrors() {
    for (const field of FIELDS) {
      document.getElementById(`${field}-error`).textContent = '';
      input(field).removeAttribute('aria-invalid');
    }
  }

  function showErrors(errors) {
    for (const [field, message] of Object.entries(errors)) {
      const target = document.getElementById(`${field}-error`);
      if (!target) continue;
      target.textContent = message;
      input(field).setAttribute('aria-invalid', 'true');
    }
  }

  function numberOrNull(value) {
    return value === '' ? null : Number(value);
  }

  function readForm() {
    return {
      recordNumber: input('recordNumber').value,
      facility: input('facility').value,
      mechanism: input('mechanism').value,
      arrivalDate: input('arrivalDate').value,
      age: numberOrNull(input('age').value),
      severityScore: numberOrNull(input('severityScore').value),
      status: input('status').value,
    };
  }

  function resetForm() {
    editingId = null;
    form.reset();
    clearErrors();
    formTitle.textContent = 'New case';
    input('recordNumber').readOnly = false;
    input('status').disabled = true;
    cancelButton.hidden = true;
  }

  function startEdit(item) {
    editingId = item.id;
    clearErrors();
    formStatus.textContent = '';
    formTitle.textContent = `Edit case ${item.recordNumber}`;
    for (const field of FIELDS) input(field).value = item[field];
    input('recordNumber').readOnly = true;
    input('status').disabled = false;
    cancelButton.hidden = false;
    input('facility').focus();
  }

  function button(label, ariaLabel, className, onClick) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.setAttribute('aria-label', ariaLabel);
    if (className) element.className = className;
    element.addEventListener('click', onClick);
    return element;
  }

  function renderActions(cell, item) {
    const edit = button('Edit', `Edit ${item.recordNumber}`, 'secondary', () => startEdit(item));
    const remove = button('Delete', `Delete ${item.recordNumber}`, 'danger', () => {
      const confirmButton = button('Confirm', `Confirm delete ${item.recordNumber}`, 'danger', async () => {
        await request('DELETE', `/api/cases/${item.id}`);
        if (editingId === item.id) resetForm();
        formStatus.textContent = `Case ${item.recordNumber} deleted.`;
        await loadCases();
      });
      const keep = button('Keep', `Keep ${item.recordNumber}`, 'secondary', () => renderActions(cell, item));
      cell.replaceChildren(confirmButton, keep);
      confirmButton.focus();
    });
    cell.replaceChildren(edit, remove);
  }

  function renderRow(item) {
    const row = document.createElement('tr');

    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = item.recordNumber;
    row.append(header);

    // textContent keeps user-entered values as text, never as markup.
    for (const value of [item.facility, item.mechanism, item.arrivalDate, item.age, item.severityScore]) {
      const cell = document.createElement('td');
      cell.textContent = String(value);
      row.append(cell);
    }

    const statusCell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge badge-${item.status.toLowerCase()}`;
    badge.textContent = item.status;
    statusCell.append(badge);
    row.append(statusCell);

    const actions = document.createElement('td');
    actions.className = 'row-actions';
    renderActions(actions, item);
    row.append(actions);

    return row;
  }

  async function loadCases() {
    const requestNumber = ++latestListRequest;
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
    if (statusFilter.value) params.set('status', statusFilter.value);

    const { ok, data } = await request('GET', `/api/cases?${params}`);
    if (requestNumber !== latestListRequest) return;
    if (!ok || !data) {
      resultCount.textContent = 'The case list could not be loaded.';
      return;
    }

    rows.replaceChildren(...data.items.map(renderRow));
    if (data.total === 0) {
      resultCount.textContent = 'No cases match your search.';
    } else {
      resultCount.textContent = `Showing ${data.total} ${data.total === 1 ? 'case' : 'cases'}`;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();
    formStatus.textContent = '';

    const values = readForm();
    let result;
    if (editingId) {
      const { recordNumber, ...changes } = values;
      result = await request('PATCH', `/api/cases/${editingId}`, changes);
    } else {
      const { status, ...newCase } = values;
      result = await request('POST', '/api/cases', newCase);
    }

    if (result.ok) {
      const saved = result.data.recordNumber;
      resetForm();
      formStatus.textContent = `Case ${saved} saved.`;
      await loadCases();
      return;
    }

    if (result.data && result.data.errors) {
      showErrors(result.data.errors);
      formStatus.textContent = 'The case was not saved. Fix the highlighted fields.';
    } else {
      // A server or network problem, not a problem with what the user typed.
      formStatus.textContent = 'The case could not be saved. Please try again.';
    }
  });

  cancelButton.addEventListener('click', () => {
    resetForm();
    formStatus.textContent = '';
  });

  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadCases, 150);
  });
  statusFilter.addEventListener('change', loadCases);

  loadCases();
})();
