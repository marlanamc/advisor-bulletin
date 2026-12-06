# Testing and Maintenance Guide

## Overview
The project has three separate suites: Node unit tests, Firestore security-rule tests, and Playwright browser tests across four viewport sizes.

## Maintenance check-in

Review failed GitHub Actions runs and current issues when notified. Price reviews run at most once every 90 days; resource freshness and link checks continue automatically. Verify resource details from official websites, public social accounts, or reliable public directories. Remove unsupported details, or unpublish a resource if its availability and access instructions cannot be verified publicly; phone outreach is not required.

### Maintenance reviewed December 5, 2026

- Resource issues #12 and #31 are resolved. The December review verified 96 published resources with none overdue; the unsupported ABCD mobile food pop-up listing was unpublished. Evidence and changes are retained in `data/reviews/`.
- Price reminder #8 is closed. The workflow waits 90 days after the last closure before creating another reminder, and leaves an existing reminder untouched.
- The production health check requires a confirmed Firestore server snapshot, records failed request paths without session query strings, and retries once in a fresh browser context. A recovered first failure remains in its JSON report; persistent failures still trigger the existing outage workflow.
- Dependency updates preserve the existing package major versions. Firebase CLI's `tar` is overridden to 8.1.3 because its declared 7.x dependency has high-severity advisories. This version requires Node 22+, matching CI. Revisit the override when Firebase CLI adopts a patched release. Remaining moderate transitive tool dependencies require separate upstream/compatibility work; do not blindly apply `npm audit fix --force`, which proposes downgrading Firebase CLI.
- Local reference PDFs and generated screenshots/reports are preserved under ignored `output/`. `.playwright-cli/` is also ignored. Review records and reusable maintenance scripts belong in Git.

Use Node 22 (the CI version) locally. `playwright.port5174.config.mjs` provides an isolated dev server for tests when port 5173 is already in use.

## Mobile CSS Improvements

### Calendar View (Mobile)
- **Single column layout** on screens < 640px
- **Reduced font sizes** for better readability on small screens
- **Optimized padding** (12px on tablets, 10px on phones)
- **Responsive headers** that stack vertically on very small screens
- **Touch-friendly** "Today" badge sizing

#### Breakpoints
- `@media (max-width: 768px)`: Tablet optimizations
- `@media (max-width: 640px)`: Single column grid
- `@media (max-width: 480px)`: Extra small phone optimizations

### Modal View (Mobile)
- **Fullscreen experience** on mobile devices (0 border-radius, 100vh height)
- **Fixed close button** positioned at top-right (44x44 touch target)
- **Optimized padding**: 60px top (for close button), 20px sides, 20px bottom
- **Responsive text sizing**: 1.4rem title on tablets, 1.25rem on phones
- **Flexible meta items** that stack vertically on mobile
- **Image size constraints**: max-height 300px on tablets, 250px on phones

#### Modal Mobile Features
- Zero padding on modal container (fullscreen)
- Content area with proper scrolling
- Category badges stack with title on small screens
- Meta information displays as vertical list

## Running Tests

### Install Dependencies
```bash
npm install
npx playwright install chromium
brew install openjdk        # the Firestore emulator is a JVM process
```

Java is required for anything that touches the emulator, which is every
Playwright run (`npm test` wraps the command in `scripts/run-with-emulator.mjs`)
and the rules suite. Only `npm run test:unit` runs without it.

### The three suites

| Command | What it covers | Emulator |
|---|---|---|
| `npm run test:unit` | pure logic — search scoring, hours parsing, calendar links, URL safety, chip labels | no |
| `npm run test:rules` | `firestore.rules` — who can post, edit and delete; the category whitelist; the rule expression budget | yes, boots its own |
| `npm test` | Playwright end-to-end across desktop/mobile/tablet | yes |

`npm run test:unit` and `npm run test:rules` are the fast gate — together they
take a few seconds and catch the two failure modes that reach students, a logic
regression and a rules regression. Both, plus desktop/mobile Playwright, run in
CI on every push to `main` (`.github/workflows/deploy.yml`).

### Audit Dependencies and Run All Three Suites
```bash
npm run test:check
```

### Run All Browser Tests
```bash
npm test
```

### Run the Firestore Rules Tests
```bash
npm run test:rules
```

Asserts the security rules against a real emulator: every category the composer
offers can actually be posted, an advisor can edit anyone's content, only admins
can add or remove people, a removed advisor loses access immediately, and the
heaviest legitimate resource write stays inside Firestore's expression budget.
Run this whenever you touch `firestore.rules` — a rules regression surfaces to
advisors as a bare "permission denied" that looks unrelated to what they did.

### Run Mobile Tests Only
```bash
npm run test:mobile
```

### Run Quick Mobile Tests
```bash
npm run test:mobile -- mobile-quick.spec.js
```

### Run Tests with UI
```bash
npm run test:ui
```

### Run Tests in Headed Mode
```bash
npm run test:headed
```

## Test Coverage

### Mobile Calendar Tests
- ✅ Calendar displays correctly in mobile viewport
- ✅ Single column layout on screens < 640px
- ✅ Readable font sizes (14px+ for titles, 13px+ for descriptions)
- ✅ Appropriate padding and spacing
- ✅ Today badge visibility and sizing

### Mobile Modal Tests
- ✅ Modal opens successfully
- ✅ Fullscreen modal on mobile (fills viewport)
- ✅ Close button accessibility (44x44 minimum)
- ✅ Close button functionality
- ✅ Readable text sizes (20px+ title, 14px+ description)
- ✅ Proper scrolling behavior
- ✅ Image sizing constraints

### View Toggle Tests
- ✅ View switching (Gallery, List, Calendar)
- ✅ Touch-friendly button sizes

## Test Results

Dependency repair validation: a clean `npm ci` followed by `CI=true npm run test:check` passed the audit, 121 unit tests, 43 rules tests, and 277 browser tests (15 intentional skips). The full `npm run build` also passed on Node 22.20.0, including a live Firestore snapshot fetch and all prebuild consistency checks.

October 1 catch-up: `CI=true npm run test:check` passed locally on Node 23.3.0: **121 unit tests, 43 rules tests, 277 browser tests**, with 15 intentional viewport-specific skips and no flaky retries reported. `npx vite build` also passed. GitHub uses Node 22. The corresponding full matrix also passed in [run 36886626196](https://github.com/marlanamc/advisor-bulletin/actions/runs/36886626196); see the dependency repair notes above for the later audit fix.

Use the current command output and GitHub Actions run for results. Browser tests deliberately skip a few viewport-specific cases; inspect unexpected skips and flaky retries instead of treating a green run alone as complete coverage.

Browser specs use seeded content and simulated advisor state. They do not replace a manual Google sign-in and publish/edit check using the demo checklist. Local browser runs may log Firestore connection errors while fixture-based assertions pass; the separate rules suite validates permissions against the emulator.

## Playwright Configuration

### Projects
- **desktop**: Desktop Chrome (1280x720)
- **mobile**: Pixel 5 emulation (390x844)
- **mobile-small**: Smaller mobile (375x667)
- **tablet**: Tablet size (1024x1366)

### Web Server
Playwright automatically starts the Vite dev server (`npm run dev`) on http://localhost:5173 and reuses an already-running one locally. No credentials or extra setup are needed to run the tests.

## Viewing Test Reports

After running tests:
```bash
npx playwright show-report
```

Screenshots for failed tests are saved in `test-results/`.

## CSS Files Covered

- Student styles now flow through `src/css/student-v2.css`, which imports split section files.
- Admin styles flow through `src/css/admin.css` and `src/css/advisor-portal-v2.css`, which also import split section files.
- Prefer searching the split CSS modules by component/class name instead of relying on old monolithic line numbers.

## Browser Compatibility

Tests run on:
- Chromium (Desktop & Mobile viewports)
- Mobile emulation includes touch events and mobile user agent
