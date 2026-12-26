# Ghost Runner code audit

Reviewed [5591de67](https://github.com/DanielSayer/ghost-runner/tree/5591de67c19abe5769c920ddf42683a784a1e0e8) on 27 December 2026. The [review ledger](audit-5591de67/review.md) links to that revision. The [coverage manifest](audit-5591de67/coverage.csv) lists every file, including files with zero findings.

**Start with the two misleading tests and the target planner.** The suite passed with two specific behaviours disabled. A short recording can also take the planner down a path where it calls `map` on an undefined value. These issues matter more than narrowing exports or tidying comments.

## What the tests missed

I copied the sources, fixtures and tests to an isolated directory and ran the importFiles and zones suites together. The table shows the same 16 tests in each run. Only the temporary copy changed.

| Implementation | Existing fixtures | More precise fixtures |
| --- | --- | --- |
| Original | 16 passed | 16 passed |
| ZIP checksum comparison and missing-sensor reset disabled | 16 passed | 14 passed, the two intended tests failed |

- **K5, ZIP integrity.** [The test](../tests/importFiles.test.ts#L179) flips the first byte of the GPX payload. That breaks XML parsing, which satisfies the error assertion even when the checksum check is gone. I flipped one bit in the central directory CRC field at offset 16 instead. The recording stayed valid and the test detected the missing integrity check.
- **L25, sensor gaps.** [The test](../tests/zones.test.ts#L64) removes a reading between fixes ten seconds apart. That leaves a twenty-second gap, enough for the separate timeout to break the line. I divided the point times by four in the heart-rate test. Now only the missing reading can explain the break. Use the same distinction when testing cadence, power and altitude.
- **J15, invalid replay time.** [The assertion](../tests/catalog.test.ts#L235) runs only if restore returns a value. Today all three inputs skip it. If retaining this internal contract, assert rejection directly. If B28 retires the old parser, first decide which malformed inputs can still reach restore.
- **J32, discovery work.** [The scaling test](../tests/discover.test.ts#L256) compares generator steps. A single blocking step at both sizes satisfies the ratio. Test yielding separately from the amount of matching work.

Only K5 and L25 received the controlled mutations above. Other test findings include partial coverage and repeated checks. A weak assertion can still catch other regressions.

## Behaviour to fix before cleanup

| ID | Failure and evidence | Regression check |
| --- | --- | --- |
| I18 | [The planner](../src/target/plan.ts#L26) rounds a 40 m recording to 0 m. With a 12 s duration I reproduced a zero goal, undefined allocation and a thrown error in `checkpoints` using Node. | Exercise 40, 49 and 50 m. Require a valid plan or an explicit unavailable state before rendering. |
| I12 | [Retry](../src/target/TargetPlanner.tsx#L226) saves the visible course. The [write status](../src/target/useTargets.ts#L45) belongs to the whole map. A failure on A followed by Retry on B can save B's untouched suggestion. | Reject A's write, open B and retry. Persist the pending map without inserting B or clearing its invalid flag. |
| H16 | [PNG sharing](../src/share/ImageShare.tsx#L37) starts before the asynchronous file write resolves. The installed Expo file type returns a promise. The video path already awaits its write. | Delay the write, then reject it. Sharing must wait for success and cleanup must run after completion. |
| E24 | [Bank cleanup](../src/storage/banks.ts#L82) swallows every removal failure. The active pointer may have switched successfully while old GPS data remains. | Fail removal after a switch. Preserve the successful commit and retry cleanup only after verifying the bank is still inactive. |
| C23 | [Stretch validation](../src/replay/CustomStretch.tsx#L79) accepts 100.4 to 100.8 m on a 100.2 m course. [Clamping](../src/engine/stretch.ts#L18) turns both endpoints into the finish. | Check ordering after clamping. Preserve legitimate rounded finish entries. |

These are code-path findings. The planner reproduction exercised the calculation directly. Native sharing, storage faults and the screen transitions above were not exercised on a device.

## Cleanup with a concrete payoff

1. **B2 and C7.** [Catalogue matching](../src/library/catalog.ts#L14) checks GPS coverage before [alignment](../src/engine/alignment.ts#L79) does the same scan on recorded pairs. [Activity summaries](../src/summary/courseResult.ts#L49) consume only two highlights, yet [analysis](../src/engine/analysis.ts#L44) samples another 201 gaps. Keep the separate series used for interactive replay. Benchmark cold grouping and summary opening.
2. **B27, B28 and F12.** Replay now reconstructs a bookmark [inside the same call](../src/library/replayDecisions.ts#L16). The alternate launch message and external input parsing deserve retirement. Preserve stale-source and crossing checks. [Segment discovery](../src/segments/useSegments.ts#L70) resolves saved segments separately. Test that merge before retiring the combined path used only by tests.
3. **H11, F13 and I21.** Share the gain sign and colour rule across the SVG, Expo Go and MapLibre renderers. Keep their SDK-specific drawing separate. Reuse the engine's metre span type. The single-use theme selector can call the existing update function directly.
4. **I7 and F14.** Correct the kilometre-only wording for unit-aware splits and the misleading direction comment in segment discovery. Keep explanations of coordinate systems, timing and platform constraints.

## What survived review

- **D2.** An earlier [performance change](https://github.com/DanielSayer/ghost-runner/commit/c53415a) inlined bounds updates in the atlas loop. Keep that choice unless profiling on the target device justifies a change.
- **M18.** The explicit Android release settings address a [WorkManager startup failure](https://github.com/DanielSayer/ghost-runner/commit/ddfcc59). Removing them based on a Gradle fallback alone overlooks the template configuration.
- Preserve old recording clocks, saved theme mappings, bank migration and portable backup validation. Installed copies can keep old data across upgrades.
- Keep the documented simulator, native animation resources, platform map selectors and generated film bundle. The [README](../README.md), [Metro configuration](../metro.config.js), [Expo configuration](../app.json) and [architecture notes](ARCHITECTURE.md) expose consumers a plain import search misses.

## Catalogue used for the full read

The examples below are review prompts. They cannot identify who wrote a line. The links include worked examples, reviewer reports and aggregate research, with different levels of evidence.

| Class | Published example | Decision rule |
| --- | --- | --- |
| T | [Autonoma's discount tests](https://github.com/Autonoma-Tools/ai-generated-tests-pass-but-dont-assert) contrast a tautology with an independently specified result. | Name the defect that should fail the test. Look for skipped assertions, equivalent fixtures, mirrored implementations and alternate reasons to pass. |
| W | [Qualyn's examples](https://www.qualyn.ai/guides/ai-code-one-line-function-problem) show an accessor that renames a field and a label builder that forwards its sole argument. | Keep boundaries that adapt signatures, own policy, isolate an SDK or serve an entry point. Check unused options and exports separately from unused implementations. |
| C | [A reviewer's examples](https://dev.to/tisankan/12-leftovers-of-unreviewed-ai-code-and-a-linter-that-finds-them-1il8) include edit instructions left in source and comments describing a patch. | Remove narration when the code already says it. Correct comments that promise behaviour the code lacks. |
| L | [The Latent Space interview](https://latent.space/p/cognition/) reports agents retaining compatibility indiscriminately. | Identify the old producer, persisted format or supported installation. Check history for retired workflows and live upgrade paths. |
| G | [Slopscore rule 146](https://github.com/Vinay-O/slopscore/blob/main/ANTI_SLOP_PROTOCOL.md) calls out repeated validation and impossible fallbacks. | Prove the invariant at every caller. Treat storage, device responses and imports as untrusted. Also check whether a catch hides a recoverable failure. |
| D | [GitClear's change analysis](https://www.gitclear.com/coding_on_copilot_data_shows_ais_downward_pressure_on_code_quality/) examines copying versus reuse. [jscpd's case studies](https://jscpd.dev/project/articles) give concrete clone examples. | Find one rule with multiple owners. Preserve independent test oracles, measured optimisations and genuine platform differences. |

## Coverage and counting

Twelve readers split the source, scripts and tests. The lead covered build configuration, the native plugin, resource XML and cross-file scans. Thirteen different reviewers challenged the candidates. Their file lists matched all 233 tracked source, test, script, resource and configuration files in scope, totalling 30,698 physical lines. This includes all 43 test files. The full reads were distributed. The manifest records assignments and totals, not a per-line reading transcript.

The inventory uses tracked TS, TSX, JS, XML and JSON, excluding the generated dependency lockfile. GPX inputs, images, prose, dependencies and generated output are outside the source count. The lockfile and documentation were consulted for consumers. Checks included Router paths, platform suffixes, dynamic imports and requires, Expo plugins, EAS profiles, npm scripts, CLI examples, native resource names and Metro's generated module. Android [combines data elements within one intent filter](https://developer.android.com/guide/topics/manifest/data-element), relevant to M17.

The GitHub repository was public with zero listed forks at review time. The package is marked private and starts at Expo Router. That does not rule out clones, sideloaded installations or undocumented downstream imports. Export findings are scoped to the checked repository.

Of 377 proposals, reviewers supported 330, defended 18 and left 29 unresolved. The latter two groups count for zero. Consolidating shared fixes and overlapping reports left **288 review items across 137 files**. Each counted path and one-based line number appears once. For mirrored duplicates the retained copy is excluded. A flagged line can need a one-token edit, a stronger assertion or more code. **The 1,028 lines measure review scope, not potential deletions.**

| Primary category | Items | Unique lines |
| --- | ---: | ---: |
| Test quality | 71 | 341 |
| Unused interfaces and forwarding | 39 | 72 |
| Comments and names | 9 | 12 |
| Superseded paths | 3 | 33 |
| Guards, validation and error handling | 83 | 189 |
| Repeated logic | 83 | 381 |
| **Total** | **288** | **1,028** |

The baseline passed all 296 tests, Expo lint and TypeScript checking. No application or test changes were made.
