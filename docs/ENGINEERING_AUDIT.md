# V2 Engineering Audit

Date: 2026-12-07
Target: `tangjianming313-ops/guanshuzhiwei-v2`
Baseline: `main` at the time this branch was created.
Branch: `engineering/v2-audit-20261207`

## Scope and safety

This branch is isolated from `main`. No production Pages files have been changed by this audit. The original V1 repository is outside the scope of this branch and must remain untouched.

The "100x faster" target is a benchmark objective, not a claim. Establish repeatable baseline timings before optimizing. Correctness and identical output take priority over speed.

## Confirmed findings

1. **Saved-record validation uses an over-escaped digit regex.** In `strategy789.js`, `saved()` validates pair strings with `/^\\\\d\\\\d$/` in the source. This matches literal backslash/d sequences rather than two digits. Newly saved records can therefore be filtered out on the next read. Since `savePick()` starts from `saved()`, subsequent saves can overwrite the logical record list with only the newest accepted record.
2. **Latest full-number display has an over-escaped regex.** In `app.js`, the `overviewLatest` check uses `/^\\\\d{5}$/`; valid five-digit results fail this check and the UI falls back to the last four-digit history value.
3. **Backtests repeatedly rebuild expensive state.** `backtestSimulation()` and `backtestSafeRandom()` call `baseFor(historyRows.slice(0, i))` for every period. `baseFor()` rescans the 10,000-number universe and recomputes six transition-frequency tables from the full training prefix. This is avoidable repeated work and is the primary performance target.
4. **History change detection is not content-safe.** `onHistoryChange()` uses only history length and the last ten values as its identity key. A correction or replacement earlier in the history with an unchanged length and tail is ignored, leaving the in-memory history and derived results stale. `baseCurrent()` uses a similarly incomplete cache key even though recent-window exclusion depends on the full recent window.
5. **Transition analysis duplicates work.** `transition6.js` recalculates all six 100-state transition histograms for each of the last 200 test periods, and the strategy backtest separately repeats related work.
6. **The HTML contains a malformed-looking opening fragment** at the end of the current-selection action row (`<div ` followed by another `<div>`). This needs browser-parser validation and correction in a dedicated markup pass.
7. **Data sync validation is incomplete for conflicting duplicate issue IDs.** The Python sync script rejects duplicate issue IDs in the upstream CSV, but the browser merge path sorts `draws` and silently skips already-seen issue IDs without detecting conflicting payloads. The browser should reject duplicates and conflicting same-issue results.
8. **Period labels are inferred arithmetically.** `currentIssue()` and `historyIssueAt()` infer issue IDs by incrementing/decrementing sequence numbers from the latest known issue. This can produce false labels when the official issue calendar has skipped dates or a year boundary. Exact issue labels require a verified issue-to-history mapping; otherwise display an unverified ordinal label.

## Data snapshot observations

- The baseline file has 7,798 valid four-digit records.
- It contains 9 descriptive header lines (title, source, counts, and update metadata), which the loader currently discards before validating the 7,798 numeric rows.
- Leading-zero records are present and must remain strings.
- Duplicate four-digit results are present and must be preserved; these are not necessarily duplicate issue records.
- The repository currently describes the 7,798-row count as an export count and explicitly says it has not yet been reconciled with the separate mobile count. Do not relabel it as verified complete history without reconciliation.

## Correctness rules for the refactor

- Treat every draw as a string, preserve leading zeros, preserve source order and repeated results.
- Validate issue IDs independently from result values. A repeated four-digit result is allowed; a repeated issue ID is not.
- Keep the 10,000-number universe exactly `0000` through `9999`.
- Preserve the exact semantics and ordering of all filters; compare old and new engines over the full 10,000-number universe and multiple history windows.
- For backtests, only use information available before the tested draw. Never let future results affect historical filtering.
- A missing saved period is not a miss and must not be fabricated into a real recorded backtest.
- Imported local-storage records are untrusted input. Validate array lengths, bitset byte length (1,250 bytes before Base64), counts, pair formats, index bounds, and dataset identity before accepting them.
- If local storage is unavailable, full, malformed, or quota-exceeded, preserve the previous value and surface an explicit error rather than silently discarding records.

## Performance plan

1. Establish deterministic benchmark cases for 200, 750, 1,500, and 3,000 periods on the 7,798-row baseline.
2. Separate immutable 10,000-number metadata from per-period state.
3. Replace repeated full-history transition scans with incremental transition histograms (six position pairs × 100 states × 100 next states), with exact rollback/forward semantics for rolling prefixes.
4. Precompute candidate features (sum, odd mask, big mask, pair mask, position-pair indices, tier mask) once.
5. Apply filters using typed arrays / bitsets and avoid repeated string allocation, nested callbacks, and per-period `Set` creation where equivalent bit operations are possible.
6. Reuse preallocated buffers for backtest summaries and yield to the UI in bounded chunks or use a Web Worker for long runs.
7. Benchmark before/after on the same device/browser where possible; report median and p95, memory, and exact output equivalence. Do not claim 100x unless measured.

## Boundary and regression test matrix

- Empty/short history; exactly 1, 9, 10, 11, 199, 200, 201, 750, 751, and 7,798 rows.
- Every valid four-digit string including `0000`, `0001`, `0999`, `9999`; invalid whitespace, 3/5 digits, non-ASCII digits, nulls.
- Repeated results, repeated issue IDs, out-of-order issue IDs, missing issue numbers, year transition, source correction, source rollback, duplicate conflicting auto rows.
- Recent exclusion values 0, 1, 750, greater than history length, 10,000, negative, fractional, NaN, and malformed persisted values.
- Sum bounds 0–0, 0–36, 36–36, inverted, fractional, missing, and out of range.
- All 16 odd/even patterns and all 16 big/small patterns; all-zero/all-one selections.
- Pair inputs: none, one, five, duplicate reversed pair, identical digits, incomplete pair, malformed values.
- Position digit inputs: empty, one digit, all ten digits, duplicate digits, invalid characters, overlong strings, and partial four-position sets.
- Transition states with zero counts, ties, single observations, and multiple ties; verify tie-break semantics.
- Storage: missing, malformed JSON, wrong schema version, corrupted Base64, truncated bitset, duplicate index, stale dataset, quota failure, private browsing.
- Backtest: zero periods, period greater than history, missing saved periods, non-contiguous saved periods, multiple tier hits in one draw, and exact payout/stake boundaries.
- Mobile viewport, keyboard overlays, slow network, offline after first load, repeated refresh, and stale cache.

## Changes already applied on the isolated branch

- Corrected the escaped digit regex used by saved-record validation, so two-digit pair strings such as `05` are recognized as intended. This prevents the read path from rejecting every otherwise-valid saved record.
- Corrected the latest five-digit result regex in the overview.
- Added a full-history content fingerprint to history-change detection and the current-base cache key. A correction earlier in the same-length history can now invalidate derived state instead of being missed because the final ten values stayed unchanged.
- Removed the stray incomplete `<div` fragment in the selection-action markup.
- These changes are committed only to `engineering/v2-audit-20261207`; the GitHub Pages workflow deploys from `main`, so the live V2 site remains unchanged until a reviewed merge.
- No performance multiplier has been claimed. Benchmarking and the incremental backtest engine remain outstanding.

## Second-pass findings and changes

9. **Incremental transition timeline added for historical simulation.** The original transition-ban calculation scanned the complete training prefix six times for every tested draw. The refactored backtest builds six 100×100 transition histograms in one forward pass and records the same lowest-frequency ban for each causal prefix. The normal backtest and conditional-random backtest now reuse this timeline. Prefix construction is causal: the entry for draw index `i` includes transitions ending no later than `i-1`.
10. **Full-prefix array copies removed from the backtest loop.** The backtest now passes the prefix index to the base builder, which slices only the last ten rows and the configured recent window instead of copying the entire prefix for each tested draw.
11. **Conditional-random mode contradicted its own description.** It stated that the recent-N exclusion was not applied, but reused the normal base builder and therefore applied it. It now explicitly disables only the recent-window exclusion for that mode; other shared filters and causal transition rules remain active. This mode still uses the actual result to choose a pair, so it is a post-result conditional simulation, not a valid prospective strategy test.
12. **Recorded backtest distribution was only four buckets.** The application supports up to ten selected sets, but the recorded backtest allocated four hit-count buckets. It now allocates eleven buckets (0–10).
13. **Backtest period input lacked range validation.** Zero, negative, fractional, NaN, and overlong values could create empty or misleading summaries. The run action now requires an integer from 1 through the loaded history length.
14. **Stored snapshots were weakly validated.** Local and imported records now validate index, four-digit base result, pair format, count ranges, bitset Base64 size and decoded byte length, and count/bitset array agreement. New local records also save a history-prefix fingerprint; verification rejects snapshots when an earlier part of the history has been corrected even if the last base result still matches.
15. **CI syntax gate added.** GitHub Actions now runs `node --check` on the three browser JavaScript files and Python byte-compilation on the sync script for the engineering branch and pull requests.

## Validation performed

- Incremental transition timeline compared against the original `transitionBans(prefix)` implementation on 100 deterministic synthetic histories × 300 prefixes = 30,000 prefix comparisons. Result: zero mismatches, including tie cases generated by the test data.
- This is an algorithm-level equivalence check, not a full browser end-to-end test.
- GitHub Actions syntax workflow has been added; its actual hosted run result must be checked before merge.
- No 100× performance claim is made. The expensive repeated prefix transition scans have been removed, but candidate filtering still evaluates up to 10,000 candidates per period and needs real-device timing.

## Items requiring explicit product decisions before merge

- The code currently uses `PRIZE=932` and `STAKE=0.1`. Do not silently change these to another payout or stake; confirm the intended accounting values first.
- The historical file's 7,798 valid rows remain unverified as a complete official history. The 7,763 base + 35 auto-updated count is not a substitute for the user's separate 7,790 target until issue-by-issue reconciliation is complete.
- Period labels are still partly inferred from the latest issue number. A verified issue map is needed before labels can be treated as official.
- A true Web Worker split, bitset-based candidate engine, and full responsive design-system rebuild remain future work.

16. **Candidate feature extraction moved out of the hot loop.** The 10,000-number metadata now stores sum, odd/even pattern, big/small pattern, and all six position-pair values once during initialization. Per-period filtering reuses these fields instead of repeatedly reducing arrays and rebuilding pattern strings.
17. **Design stylesheet needs consolidation before a full visual redesign.** The current `strategy789.css` contains 160 selector blocks across 126 lines; a selector scan found 4 repeated blocks each for `.s789-custom-grid`, `.s789-position-grid`, `.s789-position-grid input`, `.s789-random-pick`, `.s789-random-pick label`, and `.s789-sets-ten`, plus repeated hero, panel, grid, metric, batch, and mobile media-query overrides. There are 13 `!important` declarations and no shared root token layer. This is a maintenance and cascade-risk issue; consolidate selectors and define tokens before adding new effects.
18. **The design pass must be screenshot-driven.** Current repository access allows source review but not a reliable rendered-device inspection. Avoid declaring the visual redesign complete until the page is checked at common Android widths, with keyboard open, long result lists, empty/error/loading states, and dark/light browser settings.

### Latest CI status

The GitHub Actions run for the current performance/refactor commit completed successfully: JavaScript syntax checks and Python sync-script byte-compilation both passed. This confirms syntax only; it is not a full functional/browser test.

## Third-pass work (2026-12-07)

19. **Rolling recent-window counter replaces per-period Set construction in the normal backtest.** A `Uint16Array(10000)` tracks the multiplicity of each four-digit result in the active recent window. It is initialized once for the first tested prefix and slid forward by adding the just-tested draw and removing the draw that leaves the window. Duplicate historical results are counted correctly. The candidate scan now uses indexed membership rather than allocating a new Set from up to 750 strings for every period.
20. **Backtest controls are locked during asynchronous runs.** The previous loop yields to the browser every five periods. Without a lock, a user could change selected sets, filters, pair choices, or transition settings mid-run, causing a single report to mix configurations. Inputs, selects, textareas, and buttons inside the strategy root are now disabled during the run and restored to their previous disabled states afterward.
21. **Invalid filters no longer silently produce a default-filter preview/backtest.** Preview and backtest now call strict filter validation before computing. This prevents an invalid range left in the UI from silently falling back to default settings in the engine.
22. **The first CI run caught a regression introduced while adding the control lock.** The handler's `async` keyword had been dropped while replacing its declaration. The failure was inspected in the GitHub Actions logs, corrected, and the next full syntax workflow passed. This is recorded rather than hiding the failed run.

## Third-pass validation

- Rolling recent-window counter compared with direct prefix rescans across 100 deterministic synthetic histories, seven window sizes (0, 1, 10, 30, 200, 750, 10,000), and 95,900 prefix/window comparisons. Result: zero mismatches.
- GitHub Actions run for commit `851346245cba2a9e6f6574ccffd08da8e53c986b` completed successfully: `node --check` for `app.js`, `strategy789.js`, `transition6.js`, and Python byte-compilation for the sync script.
- The failed earlier CI attempt was due to the missing `async` keyword and was fixed before this successful run.
- These tests establish syntax and algorithm-level equivalence for the tested primitives; they do not yet constitute a full browser integration test or prove any fixed speed multiplier.

## Fourth-pass findings and browser verification

23. **Snapshot validation rejected valid one-, two-, and four-to-nine-set records.** The interface permits selecting 1–10 complete custom sets, but the storage validator and importer accepted only exactly 3 or 10 bitsets. This silently filtered otherwise valid local records on the next read. Both now accept 1–10 sets while still requiring counts and bitsets to have matching lengths.
24. **The strategy section was missing the shared `.page` class.** The navigation code hides/shows only `.page` sections. The 10-set section therefore remained visible while other tabs were selected. It now participates in the same one-page-at-a-time navigation system; its accessible label was corrected to describe the actual 10-set interface.
25. **The broad label/input CSS made filter checkboxes oversized.** A generic input selector applied 47px text-field dimensions to checkboxes, and the 32 generated pattern options had no compact layout rules. The selector now excludes checkboxes; the options render as compact responsive controls (four columns on desktop, two on mobile), with explicit 16px checkbox dimensions and visible focus/checked states.
26. **Static asset cache keys were stale after source changes.** The HTML now bumps CSS and JavaScript query versions so a returning browser does not keep serving older cached engine or sync code.
27. **Automatic draw merge was not atomic and did not detect conflicting duplicate issue IDs.** Previously, rows could be appended before a later invalid row threw; duplicate issue IDs were silently skipped even if their result differed. The merge now stages and validates all rows first, checks duplicate issue IDs against a number map, rejects conflicts, and commits the new rows only after the entire payload passes validation.
28. **Browser smoke coverage added.** Playwright now checks page load, history count rendering, exclusive main-page navigation, all 32 generated filter controls, computed checkbox dimensions, history rendering, and screenshots at 390px mobile and 1440px desktop widths.

## Fourth-pass validation

- GitHub Actions run `47824643683` completed successfully for commit `a0e3dbbbb0f52944467373883e64db83ceeceb66`.
- Passed: `node --check` for all browser scripts, Python sync-script byte-compilation, Chromium install, local static server, mobile/desktop browser smoke test, and screenshot artifact upload.
- The screenshot review confirmed the filter controls now render as compact two-column mobile options and four-column desktop options; the strategy section is navigable as a separate page.
- This remains a smoke test. It does not yet exercise every save/import/backtest workflow, verify every data-source failure mode, or establish an Android-device performance benchmark.

## Fifth-pass: full issue index and fused backtest scan (2026-12-07)

29. **The 7,798-row baseline was verified against the public 17500.cn mirror dataset.** The public CSV contains 7,801 rows from issue 2004001 through 2026326 as of 2026-12-06. The first 7,798 four-digit prefixes match the site's existing baseline row-for-row; the remaining three rows are issues 2026324–2026326. The mirror's latest result (2026326, 21529) also matches the live 17500.cn page. This is a third-party public mirror, not a direct feed from the lottery operator; the site labels its own data as reference-only and points users to official announcements for final confirmation.
30. **Added `data/history-index.json` with 7,801 issue/date/full-result records.** The website now derives the front-four history from this index and validates each row's issue, real calendar date, five-digit number, and front-four prefix. The 7,798-row text file is retained as the fixed baseline and is compared against every corresponding index row. The automatic tail must match the index suffix exactly before the page applies the new snapshot.
31. **Removed arithmetic issue-number reconstruction from backtest labels.** `historyIssueAt(index)` now looks up the exact issue ID at that history index. This avoids assuming that subtracting row offsets from the latest issue ID is always valid.
32. **Scheduled sync now verifies the entire 7,798-row baseline, not just a 12-row anchor.** It regenerates the complete issue index and the incremental tail from the public CSV, and commits both files together. If any baseline row differs, the sync aborts without overwriting history.
33. **Fused the normal and post-result conditional backtest candidate scan.** Instead of allocating a candidate array for each draw and then scanning it again to count each set, the backtest now filters the 10,000-number universe once per draw and counts active-set membership during that same pass. The preview path remains unchanged. A browser self-test compares the fused scan against the prior array-based implementation over the last 12 historical periods for both normal pair exclusions and a historically safe post-result pair.
34. **Fixed stray literal escaped newline text in the HTML.** The browser test now checks rendered body text for this artifact.

## Fifth-pass validation status

- Data snapshot: 7,801 rows, 2004001–2026326; 7,798 baseline prefixes match the public CSV exactly; three incremental rows match issue/date/full-number fields.
- Python data-integrity suite: four tests pass (schema/order, full baseline parity, exact auto suffix, latest metadata).
- Browser engine parity: 12 periods × 2 modes = 24 comparisons, zero mismatches.
- Browser workflow now exercises a 200-period normal backtest, a 30-period post-result conditional simulation, one local record save, JSON backup export, mobile/desktop layout, navigation, and exact history labels.
- 100× speedup is still not claimed. The 200-period browser benchmark is recorded by CI; it is a reproducible workload measurement, not proof of 100× versus the old build unless both versions are benchmarked on the same device/runtime.
- Physical Android device testing remains outstanding; Chromium viewport tests are not a substitute for a real Android phone.
- Payout remains `PRIZE=932` in the current engine. Do not silently change it to 980; that requires a separately approved rule/value change.
- The public mirror is not the lottery operator's official publication. The live 17500.cn page was checked for issue 2026326 / result 21529, but final result authority remains the operator's official announcement.

35. **Scheduled sync is idempotent when the source has not changed.** The sync script now preserves the previous generation/update timestamps when the full issue-index rows and incremental tail are unchanged. It writes only files whose content actually changed, preventing a scheduled run from creating a commit solely because the clock advanced.

36. **Maintained the recent-10 three-position clash exclusion as a rolling counter.** For each prior four-digit draw, only 37 candidates can match at least three positions (the exact number plus 36 one-position substitutions). The engine increments/decrements those candidate counts as the ten-draw window slides. This replaces checking up to ten prior strings and four positions for every candidate on every backtest period. Duplicate historical draws are correctly counted and removed by multiplicity.
37. **Measured the fused engine against the previous array-based implementation in the same Chromium runtime.** On the same 7,801-row history, selected-set configuration, filters and 200-period window, the previous scan took 557.8 ms and the optimized scan (including static candidate-list construction and rolling clash counters) took 128.7 ms: 4.33× faster for that isolated scan workload. The full 200-period browser simulation completed in 355 ms. This is a CI Chromium measurement, not a physical Android benchmark and not a 100× speedup.
