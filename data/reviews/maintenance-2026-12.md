# December 5, 2026 maintenance pass

- Preserved pending local draft/source-PDF restoration changes and merged current main, including the deployed PDF and mobile scrolling fixes.
- Updated compatible dependencies and pinned the CLI archive dependency `tar` to 8.1.3. Audit: zero critical/high findings; 20 moderate development-tool findings remain. Production-only audit: zero findings.
- Investigated a production Firestore Listen-channel HTTP 404. A subsequent 20-second browser observation received 144 live records without errors. The intermittent transport cause was not established; no blanket error suppression or speculative SDK transport change was applied.
- Strengthened health checks to require confirmed server data, retry failed pages once in a new browser context, and preserve the first failure plus sanitized request paths. CI retains diagnostic reports for 14 days. Cached content alone cannot pass the live-feed check.
- Kept loose reference PDFs and generated reports under ignored `output/`; preserved reusable scripts and resource-review evidence in version control. Updated stale maintenance documentation.

Validation: production build, 131 existing unit tests, five new health-check tests, 47 Firestore rules tests, and 157 desktop/mobile browser tests passed (five intentional skips). Live student and advisor-login checks passed; the student check confirmed server data. These maintenance changes are prepared on `codex/december-maintenance`; deployment occurs only after merge to main.
