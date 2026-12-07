# Cohort Course Outline - Phase 28 backend integration report

**Backend implementation and controlled rendering validation complete.**
**Frontend, live My Hub and Gemini activation are not included.**

Contract: [implemented backend contract](exl-academy-cohort-course-outline-backend-contract.md).
Unchanged source:
[dataset report](exl-academy-synthetic-curriculum-dataset.md) and
[projection report](exl-academy-synthetic-curriculum-projection.md).

## A. Git, scope and files

Actual backend root is `exl-academy-backend` beside the frontend in the verified
PLS_POC workspace, not the abbreviated home path in the request.

| Repository | Initial HEAD | Branch |
| --- | --- | --- |
| Backend | `7416146aa87f97ca7991d67c99cf743ecd481359` | demo/clean-baseline-2026-12-04 |
| Frontend | `0edd32488080e1c9be25a1254344cecf8d2d82a4` | demo/clean-baseline-2026-12-04 |

Both started clean. Recovery branch backup/pre-cleanup-2026-12-04 remains at backend
`cc546c9cd265bb886e2a3ca5ccb3589d0cbd04da` and frontend
`96bc0cd3798ff500500448cfed97223e41ec85f3`.
The final backend commit hash/clean-tree checks belong in the handoff; resolve this
document's own normal commit with
`git log -1 --format=%H -- docs/exl-academy-cohort-course-outline-backend-integration.md`.
No frontend commit, reset/amend, branch replacement, push or deployment.

Seven new files:

| File | Purpose |
| --- | --- |
| [Logical contract](../actions/shared/course-outline.js) | Closed logical schema, exact named-fact maps, nullable/state/source/binding validation |
| [Source handler](../actions/eds-block-orchestrator/course-outline.js) | Reuse Phase 27 projection and compare complete source output |
| [Populator](../actions/eds-block-populator/course-outline.js) | Four-cell typed header/section/item rows |
| [Independent typed reader](../actions/eds-block-populator/course-outline-validation.js) | Reconstruct complete logical fields without repopulating |
| [Focused integration tests](../test/course-outline-integration.test.js) | 101 new source/registry/logic/JSON/HTML/boundary regressions |
| [Backend contract](exl-academy-cohort-course-outline-backend-contract.md) | Exact implemented logical/typed/raw/state contract |
| This report | Source/results/tests/preservation and next approval |

Twelve modified files:

| File | Surgical integration |
| --- | --- |
| [Descriptors](../actions/eds-block-registry/learning-blocks.js) | Append only new backend-only descriptor; old descriptor values retained |
| [Registry](../actions/eds-block-registry/registry.js) | Recognize new readiness/null-frontend paths and protected ineligibility |
| [Internal rendering plan](../actions/eds-block-registry/rendering-plan.js) | Permit new renderable name through existing bounded path |
| [Handler map](../actions/eds-block-orchestrator/handlers.js) | Register the dedicated source handler |
| [Trusted source envelope](../actions/eds-block-orchestrator/learning-handlers.js) | Optional curriculum dataset/reference-context/selection input only |
| [Handler validator](../actions/eds-block-orchestrator/validation.js) | Dedicated exact source-result validation |
| [Population map](../actions/eds-block-populator/populators.js) | Register new populator |
| [Population validator](../actions/eds-block-populator/validation.js) | Dedicated logical/independent typed source equality |
| [Structured renderer](../actions/eds-html-renderer/learning-renderers.js) | Fixed named wrapper, shared escaping and dedicated ID-list serialization |
| [Renderer map](../actions/eds-html-renderer/renderers.js) | Register new fixed renderer |
| [Independent raw validator](../actions/eds-html-renderer/validation.js) | Outline-only H4 grammar and exact child-ID list parity |
| [Existing registry test](../test/eds-block-registry.test.js) | Expected inventory includes new descriptor; every old case retained |

No files deleted. No Phase 27 fixture/function/test/document, old block descriptor value,
catalog/profile/activity, planner/page/API, Hero contract or frontend file is changed.

## B. Block contract and renderability

New exact name: cohort-course-outline. It is personalized/backend-owned, non-repeatable,
internally renderable and plannerEligible:false. Frontend readiness is not-implemented;
all frontend paths are null, not nonexistent implementations presented as available.

Registry: 20 descriptors, 13 backend-renderable names, unchanged 11 static planner names.
Internal plans still accept 1-6 occurrences and reject repetition of this block.
General/My Hub planner validators reject the new name even if supplied in a fabricated
availability list. My Hub remains one mandatory Hero plus at most five optional names.

Logical schema is the exact version-1 Phase 27 projection with the documented canonical
enrollment key and curriculum title. Four cells on every header/section/item row.
No H1, raw accordion controls, media, arbitrary attributes or competing raw grammar.

## C. Source integration and ten-learner results

The handler calls projectLearnerCurriculum, not another algorithm. Input comes only
from trusted internal blockSources.curriculum. All reference contexts/source relationships
are validated by Phase 27; no dataset/context/provider reads inside the handler.

Exact source-derived enrollment key remains learnerId/programLoId. No persistent ID,
new enrollment, genuine cohort, altered membership or inferred child progress.

Actual current-source controlled pipelines:

| Learner | Phase 27 logical status | Reason | Raw rows |
| --- | --- | --- | ---: |
| DEMO_USER_001 | unavailable | program_instance_selection_required | 1 |
| DEMO_USER_002 | ready | null | 10 |
| DEMO_USER_003 | ready | null | 10 |
| DEMO_USER_004 | ready | null | 10 |
| DEMO_USER_005 | ready | null | 10 |
| DEMO_USER_006 | ready | null | 10 |
| DEMO_USER_007 | ready | null | 10 |
| DEMO_USER_008 | ready | null | 10 |
| DEMO_USER_009 | ready | null | 10 |
| DEMO_USER_010 | empty | no_program_enrollment | 1 |

Each ready result has 1 header + 4 sections + 5 items. HR's fourth section preserves
unknown children as null; the other eight saved reflection sections have known-empty
lists. No item is manufactured for those sections.

Developer's explicit web instance or canonical enrollment selection produces 10 rows
with its exact 57.5% program snapshot and supplied 100/35/0/null sections. Its legacy
170593 selection remains unavailable/program_membership_unavailable, one header and
no invented curriculum. A controlled second valid instance requires exact selection;
it is test input, not new saved records.

The user explicitly chose header-only internal previews for valid non-ready projections.
Their semantic wrapper is ready while exact logical data.status/reason/message remains
empty/unavailable. Absent injected source instead produces a blocked indexed omission
with curriculum_source_unavailable. Invalid source/output raises an error, never a
successful preview, empty fallback or partial pipeline.

## D. End-to-end stages and independent verification

```text
trusted dataset/reference contexts/selection + validated selected context
  -> existing Phase 27 projection
  -> dedicated source handler and full source-equality validation
  -> strict version-1 logical outline
  -> existing population stage + dedicated four-cell populator
  -> independent typed reader and logical/source equality
  -> fixed named renderer using shared escaping
  -> independent closed raw parser and exact typed HTML comparison
```

Independent JSON reconstruction reads exact facts/child-ID lists, not a saved logical
blob or a second population call. It checks IDs, parents, positions, fields, state,
number/null values, counts, provenance and row cardinality. A shaped-but-changed title/
percentage/status fails source-aware equality.

Raw validation parses actual emitted HTML, then compares every node/value/attribute
with validated populated JSON. It is not a heading-presence check or renderer self-test.
Injected malformed/reordered/truncated output fails before renderEdsSections returns.

Example internal invocation, not an HTTP/API override:

```js
const blockData = buildEdsBlockData({
  learnerContext,
  blockPlan: { schemaVersion: 1, blocks: ['cohort-course-outline'] },
  blockSources: {
    schemaVersion: 1,
    demoOnly: true,
    source: 'controlled-integration-test',
    learnerId: learnerContext.learner.id,
    curriculum: { dataset, learnerContexts }
  }
})
const populatedBlocks = populateEdsBlockJson({ blockData })
const rendered = renderEdsSections({ populatedBlocks })
```

## E. Safety and data integrity

- Stable IDs, exact canonical enrollment binding, typed parents and source positions;
  no title-based joins, random/time selection, sorting or progress aggregation.
- Zero/null/missing distinctions preserved at logical, typed and raw stages.
- Own synthetic progress evidence retained; only existing overall program mean is
  approved-derived. No invented completion, cohort schedule or qualification.
- All text/attributes use existing five-character escaping. Outline-only H4/ID-list
  extensions do not broaden old validators' accepted grammar.
- Unknown tags/attributes/facts/entities, scripts/events/styles/images and changed
  destinations are rejected. Generic structured renderer remains private; only the
  fixed validated outline wrapper is newly exported.
- Actual source actions remain null. A controlled internal-action test proves grammar/
  escaping, not authorization of a real See courses route/provider.
- Controlled routing probe verifies public query/header/body curriculum selections
  are not passed into the page dependency boundary; POST remains rejected.
- Source marker is provenance, not authentication. No unrelated learner/profile
  data is emitted; selected records are compared to the exact existing projection.

## F. Executed tests and limits

| Check | Executed result |
| --- | --- |
| Pre-change 22 executable suites | 1,214 passed |
| Initial focused outline + 7 existing suites | 670 passed in 8 suites |
| Final complete executable run | 1,315 passed in 23 suites |
| New focused Course Outline suite | 101 passed |
| Preserved Phase 27 curriculum tests | 137 passed |
| Existing registry/orchestrator/populator/renderer tests | 98 / 67 / 79 / 80 passed |
| Existing Hero/page tests | 47 / 64 passed |
| Existing catalog/activity/legacy context tests | 76 / 107 / 19 passed |
| Changed-file and complete backend lint | Passed |
| Existing catalog/activity checks | Passed: 300/30, 126 references, 77 supplemental snapshots preserved |

Final total is **1,214 retained + 101 new = 1,315**, zero failures/skips.
The registry inventory expectation changed, not its old source/authoring/eligibility
cases. No source test was removed to accommodate backend-only frontend readiness.

Final command uses the existing local Jest runner:

```bash
./node_modules/.bin/jest --runInBand --runTestsByPath \
  test/alm.test.js test/compose-plan.test.js test/course-outline-integration.test.js \
  test/eds-block-availability.test.js test/eds-block-orchestrator.test.js \
  test/eds-block-plan-validation.test.js test/eds-block-planner.test.js \
  test/eds-block-populator.test.js test/eds-block-registry.test.js \
  test/eds-html-renderer.test.js test/learner-context.test.js test/learner-mocks.test.js \
  test/learning-block-integration.test.js test/mock-catalog.test.js test/mock-curriculum.test.js \
  test/mock-for-you.test.js test/mock-learner-activity.test.js \
  test/mock-learner-context-api.test.js test/mock-learner-context.test.js \
  test/mock-learner-page.test.js test/personalized-hero.test.js \
  test/resolve-layout.test.js test/retrieval.test.js
npm run lint
npm run check:mock-catalog
npm run check:mock-activity
```

The final execution also wrote JSON runner results for exact counts. The seven unchanged
legacy listener cases previously blocked by the sandbox were not executed or claimed
passed. No rebind, listener workaround, source skip or weakening.

No frontend test/build, application build, native browser, live HTTP/ALM/Gemini/provider
request, authentication or credential use. Routing is an in-process mocked-response probe;
planner/page tests use existing fake/internal dependencies, not real Gemini evidence.
Earlier remote shell403/listener limitations remain historical, not fixed or freshly
certified by backend rendering tests.

## G. Preservation and pending frontend

Preserved unchanged: Phase 27 dataset, validators, projector and 137 tests; ten learner
profiles/activity; 300-course/30-program catalog and original19/9; program courseIds;
Hero source/contract; planner/availability/page service and version-2 envelope;
one-plus-five/six-total limits; URL-only selection/sidebar/normal My Hub/loading/Retry/
stale handling/local assets and all frontend files. No new endpoint or source provider.

The new block is not a live optionalPlan entry, even with internally injected curriculum
data. The unchanged current frontend rejects this name/grammar. It must not be sent to
that client until coordinated parser/decorator approval and implementation.

## H. Next phase recommendation

Recommend **Phase 29 frontend parser, EDS decorator, scoped CSS, accessible accordion/
Show more and controlled native preview**, against this exact backend raw contract:

1. Approve Curriculum title/canonical-key reconciliation and internal non-ready previews.
2. Extend only the new named four-cell/H2-H3-H4/facts/child-ID grammar, retaining old
   contracts and inert parsing/atomic staging.
3. Implement actual source-only disclosure/focus/keyboard/null/empty/access behavior;
   no fabricated rows, imagery, destinations or frontend progress computation.
4. Verify current-source backend/raw/frontend parity, repeat/Retry/stale/assets and
   responsive/accessibility evidence. Distinguish controlled preview from real planner.
5. Review any ordinary Gemini/live-page activation separately; preserve Hero and budget.

**Phase 29 has not begun. Stop after the backend-only Phase 28 commit and user review.**
