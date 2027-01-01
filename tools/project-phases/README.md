# Project Hub phase planning and sign-off

Compiled Workspace base `cb0240fc66c8cf79b61474bea4ec6daf73c53c8a` on gh-pages. Release `bddb48686d0153d6415d416b790bc2d689843b77`. This source branch is for maintenance only. Keep source, test harnesses and SQL outside the published tree.

## Build

Run from this directory. Use a sibling ../import containing that release's two unchanged assets/index-*.js files and run0.mjs and run1.mjs test entries produced by the preceding project-import tools. Resolve esbuild from the parent Node environment. Run `node build.cjs`. This requires every replacement target to match once in both the production and instrumented build. If the base changes, review the aliases, interfaces and patch points before rebuilding. Publish only the two asset outputs, never test entries. Install review.sql once with the existing Workspace schema and access helpers before the JS. Revert the JS to the previous release for rollback, retaining the private ledger.

## Behaviour

New blank tasks default to personal destinations. Meeting and Milestone remain distinct. Additional work types are compatible with existing Task storage using a Task type: line in instructions. The UI strips this line when editing instructions. Team destinations still require access. Completion uses existing status controls. The sign-off function checks current access and completed work server-side. It compares the expected revision before recording an approval and keeps historical signatures private. Project approval requires every item complete and every phase signed. Existing project records are not backfilled.

## Checks

Install @electric-sql/pglite 0.6.4 and run `node testdb.mjs` for isolated database tests with synthetic tables. Browser tests use Python Playwright, Chromium at /tmp/chromium and the existing style0.css and style1.css in the parent directory. Run flow.py before detail.py to generate synthetic drafts. Run regression.py for date rules and matrix.py for the template grid. The latter reads a local ops.json array of approved operations template definitions, excluded from source. Tests stub persistence. No credentials or customer records required.
