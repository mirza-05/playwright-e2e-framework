#!/usr/bin/env node
/**
 * Mutation check: proves the test suite catches real bugs.
 *
 * Each "mutant" is a small, deliberate bug planted in the demo app. The suite is run
 * against it and must fail. A mutant that survives means the tests have a blind spot.
 * The app files are always restored afterwards.
 *
 * Usage: npm run test:mutation
 *        npm run test:mutation -- --list   (only check that every mutant still applies)
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SERVER = 'app/server.js';
const CLIENT = 'app/public/app.js';

const mutants = [
  {
    name: 'severity upper limit raised to 100',
    file: SERVER,
    find: 'input.severityScore > 75',
    replace: 'input.severityScore > 100',
  },
  {
    name: 'severity 1 wrongly rejected',
    file: SERVER,
    find: 'input.severityScore < 1',
    replace: 'input.severityScore < 2',
  },
  { name: 'age 120 wrongly rejected', file: SERVER, find: 'input.age > 120', replace: 'input.age > 119' },
  { name: 'future arrival dates accepted', file: SERVER, find: 'input.arrivalDate > todayIso()', replace: 'false' },
  { name: 'record number may be 40 characters', file: SERVER, find: '{3,20}', replace: '{3,40}' },
  {
    name: 'duplicate check is case-sensitive',
    file: SERVER,
    find: 'item.recordNumber.toLowerCase() === wanted',
    replace: 'item.recordNumber === recordNumber',
  },
  {
    name: 'open case can be closed directly',
    file: SERVER,
    find: "existing.status === 'Open' && merged.status === 'Closed'",
    replace: 'false',
  },
  {
    name: 'closed case can be reopened',
    file: SERVER,
    find: "existing.status === 'Closed' && merged.status !== 'Closed'",
    replace: 'false',
  },
  {
    name: 'search ignores the facility',
    file: SERVER,
    find: ' || item.facility.toLowerCase().includes(query)',
    replace: '',
  },
  { name: 'list shows the oldest case first', file: SERVER, find: '  items.reverse();\n', replace: '' },
  {
    name: 'updatedAt never moves forward',
    file: SERVER,
    find: 'merged.updatedAt = new Date(Math.max(Date.now(), earliest)).toISOString();',
    replace: '',
  },
  {
    name: 'facility is stored without trimming',
    file: SERVER,
    find: '    facility: input.facility.trim(),',
    replace: '    facility: input.facility,',
  },
  {
    name: 'user text rendered as HTML',
    file: CLIENT,
    find: 'cell.textContent = String(value);',
    replace: 'cell.innerHTML = String(value);',
  },
  {
    name: 'form not cleared after a save',
    file: CLIENT,
    find: '      resetForm();\n      formStatus.textContent = `Case ${saved} saved.`;',
    replace: '      formStatus.textContent = `Case ${saved} saved.`;',
  },
  {
    name: 'record number editable during an edit',
    file: CLIENT,
    find: "input('recordNumber').readOnly = true;",
    replace: '',
  },
  {
    name: 'stale list responses are not discarded',
    file: CLIENT,
    find: 'if (requestNumber !== latestListRequest) return;',
    replace: '',
  },
  {
    name: 'server errors reported as field errors',
    file: CLIENT,
    find: "formStatus.textContent = 'The case could not be saved. Please try again.';",
    replace: "formStatus.textContent = 'The case was not saved. Fix the highlighted fields.';",
  },
  {
    name: 'validation errors not marked aria-invalid',
    file: CLIENT,
    find: "input(field).setAttribute('aria-invalid', 'true');",
    replace: '',
  },
  { name: 'focus not moved to Confirm on delete', file: CLIENT, find: '      confirmButton.focus();\n', replace: '' },
];

function suitePasses() {
  const result = spawnSync(
    'npx',
    ['playwright', 'test', '--project=api', '--project=chromium', '--reporter=dot', '--retries=0', '--max-failures=1'],
    {
      env: { ...process.env, MUTATION_RUN: '1', PORT: process.env.MUTATION_PORT ?? '3199' },
      encoding: 'utf8',
      shell: process.platform === 'win32',
    },
  );
  return result.status === 0;
}

// `--list` checks that every mutant still applies to the current code, without running the suite.
if (process.argv.includes('--list')) {
  for (const mutant of mutants) {
    const matches = readFileSync(mutant.file, 'utf8').split(mutant.find).length - 1;
    console.log(`${matches === 1 ? 'ok     ' : 'BROKEN '} ${mutant.file}  ${mutant.name}`);
    if (matches !== 1) process.exitCode = 2;
  }
  process.exit();
}

console.log('Baseline: running the suite against the unmodified app...');
if (!suitePasses()) {
  console.error('The suite fails without any mutation. Fix that first.');
  process.exit(2);
}

const survivors = [];
for (const [index, mutant] of mutants.entries()) {
  const original = readFileSync(mutant.file, 'utf8');
  if (original.split(mutant.find).length !== 2) {
    console.error(`Mutant "${mutant.name}": expected exactly one match in ${mutant.file}. Update the mutant.`);
    process.exit(2);
  }
  let caught = false;
  try {
    writeFileSync(mutant.file, original.replace(mutant.find, mutant.replace));
    caught = !suitePasses();
  } finally {
    writeFileSync(mutant.file, original);
  }
  console.log(
    `${String(index + 1).padStart(2)}/${mutants.length}  ${caught ? 'caught  ' : 'SURVIVED'}  ${mutant.name}`,
  );
  if (!caught) survivors.push(mutant.name);
}

console.log(`\n${mutants.length - survivors.length} of ${mutants.length} planted bugs were caught.`);
if (survivors.length > 0) {
  console.error(`Blind spots: ${survivors.join('; ')}`);
  process.exit(1);
}
