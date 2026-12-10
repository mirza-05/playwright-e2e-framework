# Test strategy

This document explains what the suite covers, at which layer, and why.

## Approach

Most checks run at the cheapest layer that can prove them. Business rules are verified
through the API, where a test takes milliseconds. The UI tests then prove that the screen
enforces the same rules and shows the right messages. A small set of cross-layer tests
confirms that the two layers agree.

| Layer         | Tests | Purpose                                                   |
| ------------- | ----- | --------------------------------------------------------- |
| API           | 45    | Every rule, limit, status code and error message          |
| UI acceptance | 18    | User journeys through the form and list                   |
| Cross-layer   | 4     | What the user sees matches what the server stores         |
| Resilience    | 4     | Behaviour when the server is slow, failing or unreachable |
| Accessibility | 7     | Names, roles, error announcements and focus               |
| Python        | 15    | The same approach in pytest                               |

## Risk and coverage

| Risk                                 | Where it is covered                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Invalid data is stored               | API boundary tests on both sides of every limit; UI checks that a rejected save stores nothing |
| Valid data is rejected               | API tests for the exact limit values (1 and 75, 0 and 120, 3 and 20 characters)                |
| Duplicate records                    | API and UI tests, including a different letter case                                            |
| Workflow rules bypassed              | API and UI tests for each allowed and blocked status change                                    |
| Saved data differs from entered data | Cross-layer tests read every field back through the API                                        |
| Stale data shown to the user         | Resilience test delays an old search response and checks it is discarded                       |
| Server failure looks like success    | Resilience tests for a failed list, a failed save and a dropped connection                     |
| Injected markup runs in the page     | UI test stores HTML as a field value and checks it renders as text                             |
| Screen reader users miss an error    | Accessibility tests check the error is tied to its field                                       |
| Tests pass while the app is broken   | The mutation check plants 19 bugs and requires the suite to catch each one                     |

## Mutation check

A passing suite only shows that the tests agree with the app. It does not show that the
tests would notice if the app were wrong. `npm run test:mutation` answers that question:
it plants one bug at a time in the demo app, runs the suite, and fails if any bug goes
unnoticed. It runs in CI on every push.

## Test data

Every test creates the cases it needs with unique record numbers and deletes them when it
ends. No test depends on seed data, on run order, or on another test. This is what allows
the whole suite to run in parallel against a single shared application.

## What is not covered

- **Automated accessibility scanning.** The accessibility tests are structural. A full
  scan with a tool such as axe-core, including colour contrast, is a sensible next step.
- **Visual regression.** No screenshot comparisons.
- **Performance and load.** No timing budgets or load tests.
- **Authentication and roles.** The demo app has no sign-in.
