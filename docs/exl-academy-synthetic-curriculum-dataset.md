# Synthetic curriculum dataset - Phase 27

**Backend data foundation only. No ALM response, real cohort or Course Outline UI.**

Companion: [pure validation and projection contract](exl-academy-synthetic-curriculum-projection.md).
Historical authority:
[Phase 26 source analysis](exl-academy-cohort-course-outline-source-analysis.md).
The [frontend proposal](../../exl-academy/docs/exl-academy-cohort-course-outline-frontend-contract-proposal.md)
and [roadmap](../../exl-academy/docs/exl-academy-cohort-course-outline-roadmap.md)
remain unchanged and are not implemented runtime contracts.

## 1. Purpose, provenance and separation

[curriculum-program-instances.mock.json](../mocks/curriculum-program-instances.mock.json)
is a new, separately authored fictional dataset under the existing backend `mocks`
fixture convention. It contains:

| Content | Saved count |
| --- | ---: |
| Synthetic program instances | 9 |
| Curricula | 9 |
| Sections | 36 |
| Items | 45: 9 lessons and 36 activities |
| Explicit program catalog references | 9 |
| Explicit related-course references | 9 |

Counts describe this fixture, not validator limits or a universal curriculum pattern.
Every instance, curriculum, section and item has `source: "synthetic-demo"`.
The root requires `schemaVersion: 1`, `demoOnly: true` and the notice:

> Fictional program-instance curricula and per-level activity examples; not ALM curricula,
> real cohorts or new learner enrollments.

Only instance learner/program relationships and overall enrollment state/progress are
copied from verified existing sources. **All new hierarchy, titles, section/item states,
percentages and item durations are explicitly authored fictional examples.**
They are not inferred from course titles, program membership, persona or overall progress.

The dataset does not alter or load into
[learner profiles](../mocks/learners.mock.json),
[baseline activity](../mocks/learner-activity.mock.json),
[activity supplement](../mocks/learner-activity.v2.mock.json),
[expanded catalog](../mocks/for-you-catalog.v2.mock.json) or
[original catalog](../scripts/for-you-catalog.json).
The current context API still loads its original four datasets only.
No provider, handler, endpoint, registry, planner, renderer or frontend integration.

## 2. Approved enrollment identity and contract adjustments

Current enrollment records have `learnerId`, `loId`, `state` and `progressPercent`;
none of the ten program records has a stored `id` or `enrollmentId`.
The user explicitly approved using the existing
[`enrollmentKey`](../actions/mock-learner-activity/validation.js#L37):

```text
enrollmentId = enrollmentKey(learnerId, learningProgramId)
             = learnerId + "/" + learningProgramId
```

For example, `DEMO_USER_001/learningProgram:demo-v2-web`.
This is **canonical source-derived composite identity**, not a persisted enrollment,
new enrollment record or genuine ALM enrollment ID. The slash is allowed for this
specific enrollment/source-reference field; it is not allowed in synthetic node IDs.
Validation resolves the exact existing learner/program pair, never a title or index.

Other small, explicit adjustments to the Phase 26 proposal:

- Store instance-specific structure/activity together in nested records rather than
  introduce six separate collections and joins. Each curriculum has one instance/
  learner owner; the fixture shares no learner activity between instances.
- Preserve the explicitly supplied `curriculum.title` in logical output. Phase 26's
  conceptual table omitted a separate curriculum title; Phase 27 explicitly requires it.
- A known learner with no program enrollment returns `empty/no_program_enrollment`
  with null context/binding/curriculum. No fake enrollment is created to satisfy the
  earlier conceptual empty-state table.
- Whole-dataset relationship validation requires explicit `learnerContexts` in addition
  to the selected context and dataset. A single selected context cannot prove another
  learner's enrollment. There is no hidden file read, context construction or validation
  cache. The exact input contract is in the companion.
- Keep logical completion `IN_PROGRESS`; source enrollment `STARTED` maps explicitly
  to it. `STARTED` is not silently accepted as a new section/item completion value.

No historical document or frontend grammar was rewritten. The curriculum-title and
composite-reference additions must be reviewed before Phase 28 contract integration.

## 3. Closed dataset schema

The [dataset validator](../actions/mock-curriculum/validation.js#L220) rejects unknown/
missing/non-data fields and sparse arrays. Successful validation returns a detached
clone; invalid input is not corrected.

### Root

| Field | Type / rule |
| --- | --- |
| `schemaVersion` | Integer literal 1 |
| `demoOnly` | Boolean literal true |
| `source` | String literal synthetic-demo |
| `id` | Stable `curriculumDataset:synthetic:` ID |
| `notice` | Exact fictional notice above |
| `asOf` | Explicit canonical UTC timestamp or null |
| `learnerIds` | Nonempty unique existing DEMO ID reference scope; no duplicated profiles |
| `programInstances` | Dense array of explicit instance records, source order retained |
| `curricula` | Dense array with one matching curriculum per instance |

The saved `asOf` is `2026-11-30T23:59:59.000Z`, copied from the existing fixed activity
snapshot. It must match each bound source context's activity snapshot when nonnull.
It is not a new cohort schedule, current-time claim or generated timestamp.

### Program instance

All fields are required.

| Field | Type / rule |
| --- | --- |
| `id` | Stable `programInstance:synthetic:` ID |
| `kind` | synthetic-program-instance |
| `learnerId` | Existing DEMO ID in declared scope and supplied reference context |
| `enrollmentId` | Exact canonical learner/program key |
| `learningProgramId` | Exact existing `learningProgram:` catalog ID |
| `curriculumId` | Exact matching `curriculum:synthetic:` ID |
| `state` | Copied ENROLLED/STARTED/COMPLETED enrollment state |
| `progressPercent` | Required finite number, copied exactly from validated enrollment |
| `progressBasis` | Existing recorded-legacy/course-progress-mean-v1 policy name |
| `source` | synthetic-demo |

Schema recognition of recorded-legacy does not authorize an instance with unknown
membership: relationship validation rejects such assignments. All nine saved instances
have validated course-progress-mean-v1 evidence. Existing program progress is checked
with [deriveProgramProgress](../actions/mock-learner-activity/validation.js#L82);
that helper is not used to derive section/item progress.

### Curriculum, section and item

| Record | Required fields | Optional fields |
| --- | --- | --- |
| Curriculum | `id, programInstanceId, title, source, sections` | None |
| Section | `id, curriculumId, order, title, status, progressPercent, source, lessons` | `description` |
| Item | `id, sectionId, order, kind, title, status, progressPercent, source` | `description, durationMinutes, learningObject, access` |

- Node IDs use `curriculum:synthetic:`, `section:synthetic:` or `item:synthetic:`.
  They are unique across records, at most 200 characters, with allowed ASCII ID
  characters. Display titles are never IDs or relationship keys.
- Titles/descriptions are supplied plain text, bounded to 2,000 characters and reject
  markup, external URLs or credential markers. Optional description may be null.
- Section/item positions are safe integers >=0, unique within their parent and strictly
  increasing in the supplied array. Gaps are valid; the saved positions start at 1.
  No alphabetical sorting, Week-title inference, reindexing, padding or truncation.
- `lessons` is a dense ordered array or explicit null. `[]` means known no children;
  null means child detail unavailable. Eight saved sections are known empty; one HR
  reflection section has null children. Both remain distinct.
- Item kind is course/module/lesson/activity. The saved items are lessons/activities,
  not fake `course:` records or copied program members.
- Optional duration is a positive safe integer in minutes or null. Saved 10/15-minute
  exercises are fictional item estimates, not subdivisions of course duration/time spent.
- Optional access is AVAILABLE/LOCKED/NOT_AVAILABLE or null, as the Phase 26 proposal
  allows. No saved access decisions or navigation are introduced.

### Explicit catalog association

When supplied, `learningObject` is exactly:

```json
{"kind":"course","loId":"course:demo-v2-web-js-basics","relation":"related"}
```

Supported kinds: course/learningProgram, with exact matching prefix. Supported relations:
identity/container/related. Absent/null association stays absent/null; it does not create
an enrollment or a child course. Duplicate LO associations within one curriculum are
rejected; references may recur in distinct independently validated curricula.

Only a whole-course item may claim course identity. Its title/optional metadata and
own learner state/progress must match the existing course. Related/container associations
do not inherit catalog title, enrollment or completion. All nine saved associations
are **related**, not whole-course identity.

## 4. Verified existing enrollment records

Indices below are zero-based positions in each current context's
`activity.enrollments`, not generated enrollment IDs or curriculum ordering.
Each canonical enrollment ID is the learner ID joined with the exact program ID by `/`.

| Learner | Existing program ID | State / progress | Activity index | Membership |
| --- | --- | --- | ---: | --- |
| 001 | learningProgram:170593 | ENROLLED / 0 | 2 | Unavailable, recorded legacy |
| 001 | learningProgram:demo-v2-web | STARTED / 57.5 | 9 | Validated 6-course membership |
| 002 | learningProgram:demo-v2-marketo-journeys | STARTED / 77.5 | 8 | Validated |
| 003 | learningProgram:demo-v2-workfront-collaboration | ENROLLED / 0 | 8 | Validated |
| 004 | learningProgram:demo-v2-python-statistics | COMPLETED / 100 | 8 | Validated |
| 005 | learningProgram:demo-v2-figma-systems | STARTED / 41.67 | 8 | Validated |
| 006 | learningProgram:demo-v2-experience-cloud | STARTED / 39.17 | 8 | Validated |
| 007 | learningProgram:demo-v2-agile-scrum | COMPLETED / 100 | 8 | Validated |
| 008 | learningProgram:demo-v2-people-operations | STARTED / 16.67 | 6 | Validated |
| 009 | learningProgram:demo-v2-cloud-devops | STARTED / 60 | 7 | Validated |
| 010 | None | No program enrollment | - | Known none |

These relationships come from the current synthetic context/source joins, not
`mapCohorts`, personas, interests or course titles. The nine known memberships each
retain their exact six existing course IDs/order; they validate eligibility only.
They are not transformed into the new four-section/five-item hierarchy.

## 5. Ten-learner assignment and projection matrix

Every saved instance has its own identically scoped curriculum ID, with prefix
`curriculum:synthetic:` instead of `programInstance:synthetic:`.
The following full instance IDs are explicit fixture values, not a runtime ID generator.

| Learner | Existing program records / eligible records | Synthetic instance ID | Default projection | Selection / reason |
| --- | --- | --- | --- | --- |
| DEMO_USER_001 | 2 / 1 | programInstance:synthetic:DEMO_USER_001:web | unavailable | Exact selection required; no arbitrary choice over two enrollments |
| DEMO_USER_002 | 1 / 1 | programInstance:synthetic:DEMO_USER_002:marketo | ready | Unique matching enrollment/instance |
| DEMO_USER_003 | 1 / 1 | programInstance:synthetic:DEMO_USER_003:workfront | ready | Explicit 0% program progress preserved |
| DEMO_USER_004 | 1 / 1 | programInstance:synthetic:DEMO_USER_004:python | ready | Completed enrollment preserved |
| DEMO_USER_005 | 1 / 1 | programInstance:synthetic:DEMO_USER_005:figma | ready | Unique match |
| DEMO_USER_006 | 1 / 1 | programInstance:synthetic:DEMO_USER_006:experience | ready | Unique match |
| DEMO_USER_007 | 1 / 1 | programInstance:synthetic:DEMO_USER_007:agile | ready | Completed enrollment preserved |
| DEMO_USER_008 | 1 / 1 | programInstance:synthetic:DEMO_USER_008:people | ready | One section retains unavailable child detail |
| DEMO_USER_009 | 1 / 1 | programInstance:synthetic:DEMO_USER_009:cloud | ready | Unique match |
| DEMO_USER_010 | 0 / 0 | None | empty | no_program_enrollment |

Developer's explicit web instance/enrollment selection returns ready. Selecting its
existing legacy canonical enrollment returns unavailable/program_membership_unavailable
without manufacturing an instance or curriculum.

Multiple valid synthetic instances may bind one actual enrollment, each with separate
IDs/curriculum. This is a controlled test, not additional saved enrollments. Without an
exact instance selection, ambiguity returns program_instance_selection_required.

## 6. Per-level progress and authored examples

[validateStatusProgress](../actions/mock-curriculum/validation.js#L77) preserves null
and zero separately:

| Completion | Supplied numeric progress | Explicit null |
| --- | --- | --- |
| NOT_STARTED | Exactly 0 | Valid unknown percentage |
| IN_PROGRESS | Strictly between 0 and 100 | Valid unknown percentage |
| COMPLETED | Exactly 100 | Valid completion with unavailable percentage |
| null | Finite 0..100 if independently supplied | Valid unknown completion/progress |

Missing normalized progress, strings, NaN/infinity, negatives, >100 and contradictory
combinations are invalid. Unknown completion values are rejected, not silently converted.
LOCKED/NOT_AVAILABLE describe access, not completion. No parent/child aggregation.

Authored ongoing-example sections use `100, 35, 0, null`; their guided items use
20 and 70. The parent 35 is **not** their 45% mean. Program values remain their own
existing snapshots, e.g. Developer 57.5%. Manager's explicit not-started examples and
Data Scientist/Project Manager's completed examples are fixture-authored values, not
runtime inheritance. Nine items explicitly have null progress.

Logical projection marks numeric section/item values as supplied with that node's
synthetic source-record ID. Null values carry unavailable/source_null evidence.
Only overall program progress can retain the already approved member-mean rule ID.
No completion from duration, source title, child order or parent state.

## 7. Exact catalog references used

The fixture uses each following existing program for its instance, and the paired
course only as a related reference on the explicit reading exercise:

| Existing program ID | Explicit related course ID |
| --- | --- |
| learningProgram:demo-v2-web | course:demo-v2-web-js-basics |
| learningProgram:demo-v2-marketo-journeys | course:demo-v2-marketo-journeys-marketo-overview |
| learningProgram:demo-v2-workfront-collaboration | course:demo-v2-workfront-collaboration-collaboration-basics |
| learningProgram:demo-v2-python-statistics | course:demo-v2-python-statistics-python-basics |
| learningProgram:demo-v2-figma-systems | course:demo-v2-figma-systems-figma-basics |
| learningProgram:demo-v2-experience-cloud | course:demo-v2-experience-cloud-experience-cloud-overview |
| learningProgram:demo-v2-agile-scrum | course:demo-v2-agile-scrum-agile-values |
| learningProgram:demo-v2-people-operations | course:demo-v2-people-operations-hr-services |
| learningProgram:demo-v2-cloud-devops | course:demo-v2-cloud-devops-cloud-basics |

All 18 references resolve exactly once with the correct catalog kind. No catalog title/
metadata is rewritten, no course/program ID invented, no membership/enrollment inferred.
No course navigation, media or real-world cohort ID is present.

## 8. Files, validation and preservation

Only these six backend files are added:

| File | Purpose |
| --- | --- |
| [Dataset](../mocks/curriculum-program-instances.mock.json) | Explicit fictional instance/hierarchy/activity records |
| [Validators](../actions/mock-curriculum/validation.js) | Pure closed schema, status, catalog and relationship verification |
| [Projection](../actions/mock-curriculum/service.js) | Pure exact learner/instance selection and version-1 logical output |
| [Focused tests](../test/mock-curriculum.test.js) | Invalid/valid source, bindings, all-ten matrix, null/ordering/determinism tests |
| This document | Source ownership, schema, assignments and preservation |
| [Projection document](exl-academy-synthetic-curriculum-projection.md) | Exact functions/input/output/errors/results and future consumption |

Final focused suite: **137 passed**. Final executable backend regression:
**1,214 passed in 22 suites**, including all 1,077 baseline cases. Changed-file lint and
existing catalog/activity check commands passed. The seven unchanged legacy listener
cases remain unverified/sandbox-blocked, not included in that pass count.

Catalog, original 19/9 records, 300/30 expansion, all existing profiles/activity/program
memberships, Hero/source contracts, one-plus-five/six-total composition, APIs/planner/
availability/renderers and all frontend files remain unchanged. No frontend commit,
application build, live ALM/Gemini request, credentials, deployment or push.

**Phase 27 stops at this standalone foundation. Phase 28 handler/contract integration
requires explicit review and approval; it has not begun.**
