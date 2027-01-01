# Custom dates for Project Hub

The editable date fields live in range.jsx. Project setup reuses the current template generator, draft state, working-day predicate and submit path. The default generator remains untouched. The form field fitUntil sets an inclusive deadline only for template mode. A null value restores the normal duration. Manual date conflicts are flagged before review. The shortcut adds 29 days to the chosen start.

The release at 62ccbbbe169b46ad7252ffbb06a1dfc1b0edc0d8 was built against the two Workspace assets on gh-pages at 0618162d38c9018b91343538cdc4fec9eede5c43. The published app is newer than the main source branch. Port the controls, calculation and validation to the active wizard source before rebuilding from a newer version. Do not redeploy the older app from main. No database migration required.

## Reproduce the candidate

Use an isolated directory with these files. Retrieve from the specified gh-pages base using git show, in order.

- orig0.mjs from assets/index-BYns9sm0.js
- orig1.mjs from assets/index-6eff008be461d.js
- style0.css from assets/index-DgRqXEar.css
- style1.css from assets/index-rrRpX5Pw.css

Use Node with esbuild 0.28.2, Python Playwright and a local Chromium executable. Run node build.cjs, then python checks.py and python manual.py. Only new0.mjs and new1.mjs correspond to the two public assets. The test modules mount only the wizard in an isolated fixture with all network requests intercepted. Never publish test modules. Verify the input files before using this version-specific integration script.

## Coverage

The campaign fixture checks 4 January through 2 February 2027, five sequential phases and 23 dated entries with weekends and 26 January excluded. The desktop and mobile checks use simulated persistence. Each build also exercises 440 combinations of template, cycles, skip rules and duration. Saved project plans and extra manual milestones are checked separately.