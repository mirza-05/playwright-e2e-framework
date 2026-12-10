# Playwright E2E Framework

A Playwright test framework in **TypeScript**, with a smaller **Python** suite, that tests a web
application at three levels: the UI, the REST API, and the consistency between the two.

The repository includes a small demo application (a case registry with synthetic data), so the
whole suite runs with one command and does not depend on any external site.

## What it covers

| Area | What the tests check |
| --- | --- |
| UI acceptance | Registering, searching, filtering, editing and deleting cases through the form and list |
| Validation rules | Required fields, numeric ranges, date rules, duplicate records, workflow rules |
| REST API | Status codes, response bodies, headers and error messages for every endpoint |
| Cross-layer | Data entered in the UI is stored correctly; data changed by the API shows in the UI |
| Browsers | Chromium, Firefox, WebKit and a mobile viewport (Pixel 7) |

## Quick start

Requires Node.js 18 or later.

```bash
npm install
npx playwright install        # downloads the browsers (first run only)
npm test                      # starts the demo app and runs every project
```

Useful variations:

```bash
npm run test:api              # API tests only, no browser
npm run test:chromium         # UI and cross-layer tests in Chromium
npm run test:headed           # watch the browser while tests run
npm run test:ui-mode          # Playwright's interactive UI mode
npm run report                # open the HTML report from the last run
npm run typecheck             # type-check the test code
```

To look at the demo app yourself, run `npm run app` and open <http://127.0.0.1:3100>.

To run the suite against an app that is already running somewhere else, set `BASE_URL`:

```bash
BASE_URL=https://staging.example.com npm test
```

### Python suite

Requires Python 3.10 or later, and Node.js to run the demo app.

```bash
pip install -r python/requirements.txt
python -m playwright install chromium
pytest python
```

The Python fixtures start the demo app automatically if it is not already running.

## Project structure

```text
app/                         Demo application under test (zero dependencies)
  server.js                  REST API and static file server, in-memory data
  public/                    Front end: form, list, search and filters
tests/
  api/                       API tests (no browser)
  ui/                        UI acceptance tests
  e2e/                       Cross-layer tests: act in one layer, verify in the other
  pages/                     Page objects
  support/                   Fixtures, API client and test data builders
python/                      The same approach with pytest and Playwright's sync API
playwright.config.ts         Projects, reporters, retries, traces, web server
.github/workflows/tests.yml  CI for both suites
```

## Design decisions

**Every test owns its data.** Each test creates cases with a unique record number and removes
them afterwards through a fixture. No test depends on seed data or on another test, so the
suite runs fully in parallel against one shared application.

**Arrange through the API, act through the UI.** Tests that are not about data entry create
their data with the API client. That keeps them fast and means a form bug fails the form
tests, not everything.

**Locators follow the user.** Page objects find controls by role and label, the way a person
or a screen reader does. Tests survive markup and styling changes, and they fail if the page
loses its accessible names.

**Verify in the other layer.** A green message on screen does not prove the record was saved.
Cross-layer tests read the record back through the API after a UI action, and check the UI
after an API change.

**Table-driven negative cases.** Validation rules are listed as data, so adding a rule is one
line and the report names each case.

**Failures are easy to diagnose.** Traces are recorded on the first retry, with screenshots
and video kept for failed tests. CI uploads the HTML report as an artifact.

## The demo application

The app is intentionally small: a Node.js server with no dependencies and a plain HTML and
JavaScript front end. It models a registry where each case has a record number, facility,
mechanism of injury, arrival date, age, severity score and status.

Business rules the tests rely on:

- Record numbers are unique, ignoring letter case, and cannot be changed after creation.
- Age is a whole number from 0 to 120. Severity score is a whole number from 1 to 75.
- The arrival date cannot be in the future.
- Status moves from Open to Validated to Closed. An open case cannot be closed directly,
  and a closed case cannot be reopened.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/health` | 200 |
| GET | `/api/cases?q=&status=` | 200 with `{ items, total }` |
| POST | `/api/cases` | 201, or 400, 409, 422 |
| GET | `/api/cases/:id` | 200 or 404 |
| PATCH | `/api/cases/:id` | 200, or 404, 422 |
| DELETE | `/api/cases/:id` | 204 or 404 |

All data is synthetic and is lost when the server stops.

## Continuous integration

The GitHub Actions workflow runs on every push to `main` and on every pull request. It
type-checks the TypeScript, runs all Playwright projects, uploads the HTML report, and runs
the Python suite in a separate job.

## License

MIT. See [LICENSE](LICENSE).
