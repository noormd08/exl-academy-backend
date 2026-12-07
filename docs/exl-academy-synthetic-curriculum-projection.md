# Synthetic curriculum validation and pure projection - Phase 27

**Standalone backend capability; not an EDS handler, API or page-response extension.**

Source/schema/assignments:
[synthetic curriculum dataset](exl-academy-synthetic-curriculum-dataset.md).
Historical logical authority:
[Phase 26 proposal](exl-academy-cohort-course-outline-source-analysis.md).
The frontend proposal/roadmap and existing Phase 25 Hero remain untouched.

## 1. Pure functions and ownership

CommonJS functions accept explicit data only. They perform no filesystem/environment/
database/network reads, file writes, ALM/Gemini calls or context construction.
They use the existing pure
[context validator](../actions/eds-block-orchestrator/validation.js),
[canonical enrollment key](../actions/mock-learner-activity/validation.js#L37) and
[program-progress validator](../actions/mock-learner-activity/validation.js#L82).
They do not import/register a handler, provider, renderer or page service.

| Function | Input | Successful result |
| --- | --- | --- |
| [validateCurriculumDataset](../actions/mock-curriculum/validation.js#L220) | `dataset` | Detached validated dataset clone |
| [validateCurriculumRelationships](../actions/mock-curriculum/validation.js#L321) | `{dataset, learnerContexts}` | Detached dataset after global source/binding validation |
| [validateCurriculumCatalogReferences](../actions/mock-curriculum/validation.js#L246) | `dataset, catalog` | Ordered `{kind,loId}` list of explicit dataset references |
| [validateStatusProgress](../actions/mock-curriculum/validation.js#L77) | `status, progressPercent` | Preserved `{status,progressPercent}` values |
| [validateInstanceEnrollment](../actions/mock-curriculum/validation.js#L305) | `instance, context` | Exact matching existing enrollment; no mutation |
| [resolveProgramEnrollment](../actions/mock-curriculum/validation.js#L267) | `context, enrollment` | Program/evidence and explicit unavailable reason when appropriate |
| [projectLearnerCurriculum](../actions/mock-curriculum/service.js#L93) | Exact input below | Detached version-1 logical result or validation error |

The last two validation helpers consume already supplied context data; their source
references are not new enrollment records. Invalidity raises structured errors rather
than a partial curriculum or a success-shaped fallback. No runtime validation cache.

## 2. Exact projection input

```js
projectLearnerCurriculum({
  learnerContext,
  dataset,
  learnerContexts,
  selection: { instanceId: 'programInstance:synthetic:DEMO_USER_001:web' }
})
```

| Field | Requirement |
| --- | --- |
| `learnerContext` | Required existing validated synthetic learner-context object |
| `dataset` | Required complete synthetic curriculum dataset |
| `learnerContexts` | Required dense array of explicit reference contexts for every declared learner |
| `selection` | Optional object with exactly one `instanceId` or `enrollmentId` string |

Unknown input fields, null/empty selection, both selectors together, unrecognized
selectors and invalid/foreign IDs are rejected. A raw program ID is not silently
accepted in place of canonical enrollment identity.

`learnerContexts` is the documented Phase 27 input adjustment: a selected context cannot
validate all other learners' assignments. Each reference is validated; duplicates are
rejected. Selected context must exactly match its corresponding reference snapshot.
This prevents stale/cross-learner input and ensures invalid data for another learner
fails before a selected curriculum is returned.

The caller owns obtaining these objects through already approved source handling.
The projector never fetches a context itself. For the current tests, the existing
context adapter supplies all ten actual fixture contexts before pure validation runs.
No browser or HTTP contract for these inputs exists.

## 3. Validation sequence and relationships

1. Validate the complete closed dataset, including all fields, types, provenance, stable
   IDs, dense nested lists, parent refs, duplicate IDs/positions and status/progress.
2. Validate supplied context/profile/activity/catalog joins with the existing validator;
   resolve every declared learner against those references.
3. Resolve each instance's exact canonical learner/program enrollment. Check copied
   state/progress against that snapshot and its existing program evidence.
4. Preserve exact existing program member IDs/order, require actual course kinds and
   exact catalog resolution, reject duplicate program evidence, validate own member
   activity/counts and the existing program-progress rule. No hierarchy generation.
5. Validate every explicitly supplied item catalog association. Whole-course identity
   requires source title/optional metadata and its own learner activity; related/
   container associations create no enrollment or completion.
6. Select only after all source/binding validation succeeds. Unknown learner, stale
   context, malformed source and invalid selector raise errors.
7. Map the exact selected hierarchy into new logical objects, preserving explicit
   ordering/nulls/provenance. Never sort, trim, aggregate, infer or mutate.

Curriculum/instance binding is bidirectional and one-to-one in a snapshot; sections
resolve to their owning curriculum, items to their exact section. Typed parent scopes
and global unique node IDs reject orphan/circular/incorrect relationships.

`validateCurriculumCatalogReferences` examines only explicit instance/item references,
not the whole flat course list as curriculum content. Source membership validation reads
that list only to verify the existing enrollment relationship/progress.

## 4. Selection and state results

| Source/selection condition | Result |
| --- | --- |
| One program enrollment and one matching valid instance | ready, exact nested curriculum |
| More than one program enrollment without selection | unavailable/program_instance_selection_required |
| Multiple instances of the selected enrollment without an exact instance selector | unavailable/program_instance_selection_required |
| Valid explicit instance or canonical enrollment selector | Only that learner's exact matching result |
| No program enrollment | empty/no_program_enrollment; context/binding/curriculum null |
| Exact enrolled legacy program with null membership | unavailable/program_membership_unavailable; no fabricated instance/curriculum |
| Required rich program evidence absent | unavailable/program_evidence_unavailable when no invalid assignment claims it |
| Member activity unavailable | unavailable/program_member_activity_unavailable when no invalid assignment claims it |
| Valid enrollment with no curriculum assignment | unavailable/curriculum_assignment_unavailable; not known empty |
| Assigned curriculum with explicit `sections:[]` | empty/no_curriculum_sections, retaining validated context/binding/curriculum |
| Unknown learner, foreign selection or invalid data | Structured error; no partial result |

Dataset assignments that claim unavailable membership/activity are invalid globally;
they cannot be relabeled unavailable success. The unavailable conditions describe
enrolled programs without such invalid assignments, including Developer's saved legacy
program. A known absent enrollment is distinct from a missing required relationship.

Developer retains two existing program enrollments even though only its web membership
qualifies for a saved instance. Default selection therefore remains explicit/unavailable;
the projector does not discard the legacy enrollment to pick the usable one.

## 5. Exact logical output

Root keys are:

```text
schemaVersion, source, demoOnly, status, reason, message, heading,
provenance, context, binding, curriculum
```

Version is 1 and source remains synthetic-demo/demoOnly true. No `optionalPlan`,
`planIndex`, EDS HTML, new page field or new public route.

### State-independent metadata

| Field | Meaning |
| --- | --- |
| `heading` | Ordinary backend label My Course Outline, not a program title or H1 |
| `provenance.sourceVersion` | Dataset schema version |
| `provenance.sourceRecordId` | Exact synthetic dataset ID |
| `provenance.asOf` | Supplied snapshot timestamp/null; never Date.now |
| `status` | ready/empty/unavailable; invalid data throws, not a renderable invalid tree |
| `reason,message` | Null ready; explicit safe code/text otherwise |

### Context/binding/curriculum objects

| Object | Exact keys / behavior |
| --- | --- |
| Context | `id,kind,loId,instanceId,title,status,sourceStatus,statusLabel,progressPercent,progressEvidence,startDate,endDate,action` |
| Binding | `learnerId,enrollmentId,membershipId,contextId,instanceId` |
| Curriculum | `id,title,contextId,instanceId,sections` |
| Section | `id,curriculumId,order,title,description,status,sourceStatus,statusLabel,progressPercent,progressEvidence,lessons` |
| Item | `id,sectionId,order,kind,loId,loRelation,title,description,status,sourceStatus,statusLabel,progressPercent,progressEvidence,durationMinutes,access,sourceAccess,accessLabel,action` |
| Progress evidence | `basis,sourceRecordId,ruleId,unknownReason` |

Context kind is learningProgram, its ID/LO ID preserve the actual program ID, and
`instanceId` identifies the separate synthetic instance. There is no invented cohort
or membership: `membershipId:null`. Canonical enrollment/source IDs are source-derived
composite keys under the user's explicit approval.

Schedule and action fields are null. Optional absent descriptions/durations/LO/access
values normalize to explicit null; required percentages must already be present.
`curriculum.title` preserves its separately supplied fictional title.
`lessons:null` and `lessons:[]` remain different.

### Completion and progress evidence

- Overall ENROLLED/STARTED/COMPLETED maps explicitly to NOT_STARTED/IN_PROGRESS/COMPLETED;
  original `sourceStatus` remains the enrollment value.
- Section/item `sourceStatus` preserves its authored completion value; no unknown state
  conversion. Labels are deterministic approved vocabulary, not generated learner claims.
- Overall validated member-mean progress retains approved-derived/course-progress-mean-v1
  with the canonical enrollment key. No new program formula or changed rounding.
- Numeric section/item progress retains supplied basis with its own synthetic node ID.
  Null percentage has unavailable basis, null source/rule and source_null reason.
- Null completion remains null even with an independently supplied percentage; no
  100%-to-COMPLETED inference. No completion from duration or parent progress.

### Actual ready excerpt

The following is an **excerpt**, not a complete envelope. Explicit Developer web
selection returns:

```json
{
  "status": "ready",
  "context": {
    "id": "learningProgram:demo-v2-web",
    "kind": "learningProgram",
    "instanceId": "programInstance:synthetic:DEMO_USER_001:web",
    "sourceStatus": "STARTED",
    "progressPercent": 57.5
  },
  "binding": {
    "learnerId": "DEMO_USER_001",
    "enrollmentId": "DEMO_USER_001/learningProgram:demo-v2-web"
  }
}
```

Its four authored sections preserve progress `100,35,0,null`, not overall 57.5%.
The guided items remain 20/70; the section remains supplied 35, not a computed mean.

### Actual complete no-enrollment result

For DEMO_USER_010:

```json
{
  "schemaVersion": 1,
  "source": "synthetic-demo",
  "demoOnly": true,
  "status": "empty",
  "reason": "no_program_enrollment",
  "message": "No learning-program enrollment exists for this synthetic learner.",
  "heading": "My Course Outline",
  "provenance": {
    "sourceVersion": 1,
    "sourceRecordId": "curriculumDataset:synthetic:v1",
    "asOf": "2026-11-30T23:59:59.000Z"
  },
  "context": null,
  "binding": null,
  "curriculum": null
}
```

## 6. Errors and determinism

[CurriculumValidationError](../actions/mock-curriculum/validation.js#L16) has `name`,
`code` and a safe explanatory message:

| Code | Meaning |
| --- | --- |
| CURRICULUM_DATA_INVALID | Closed dataset/relationship/type/progress or malformed input |
| CURRICULUM_CONTEXT_INVALID | Unknown selected learner or mismatched selected reference snapshot |
| CURRICULUM_SELECTION_INVALID | Invalid/foreign semantic instance/enrollment selection |
| EDS_CONTEXT_INVALID | Existing context validator's structured error, propagated unchanged |

Malformed selection objects may fail the shared field validator with DATA_INVALID
before semantic selection validation. Errors are not caught and changed to empty/
unavailable. No HTTP mapping, broad catch, logging of source bodies or new fallback.

Output is detached and deterministic: source arrays/positions retained, no clock/
random selection, no dynamic timestamps, no sorting by title/progress. Frozen-input
tests verify zero file reads/writes/network calls/randomness and equivalent output
despite changed Date.now. Mutating a returned projection does not affect subsequent
calls, fixtures or reference contexts.

## 7. Executed validation and test coverage

[mock-curriculum.test.js](../test/mock-curriculum.test.js) adds **137 cases**, covering:

- Closed fields/types/provenance, missing/unknown values, dense arrays/getter rejection,
  stable IDs and parent/order uniqueness.
- Exact existing learner/enrollment/program binding, unavailable legacy membership,
  incorrect source snapshots, duplicate source evidence and wrong-kind/self membership.
- Explicit catalog identity/related semantics, orphan/circular/cross-learner references,
  metadata preservation and no inferred enrollment.
- Zero/partial/100/null/missing progress, status/access distinctions and contradictions;
  no parent average/child inheritance.
- All-ten assignment matrix, exact/invalid selectors, controlled multiple instances,
  known empty/unavailable, invalid data for another learner and no partial results.
- Source order/gaps, unknown versus empty children, frozen inputs and deterministic,
  detached I/O-free results.

| Executed check | Result |
| --- | --- |
| Fresh pre-change 21 executable suites | 1,077 passed, no failure/skip |
| Initial focused curriculum + six relevant old suites | 495 passed in 7 suites, including initial 135 new cases |
| Final dedicated curriculum suite | 137 passed, no failure/skip |
| Final 22 executable suites | 1,214 passed = all 1,077 existing + 137 new |
| Changed-file ESLint | Passed |
| Existing check:mock-catalog | Passed: 300/30 catalog, originals/fingerprints and 126 course references preserved |
| Existing check:mock-activity | Passed: 77 supplemental snapshots and existing evidence/program-progress invariants |
| New source/catalog/all-ten projection smoke | Passed: 9/9/36/45 and all 18 explicit catalog references |

The final runner included all existing executable suites, including
[learner context](../test/learner-context.test.js),
[mock context](../test/mock-learner-context.test.js),
[context API](../test/mock-learner-context-api.test.js),
[catalog](../test/mock-catalog.test.js),
[activity/program progress](../test/mock-learner-activity.test.js),
[Hero](../test/personalized-hero.test.js),
[learning integration](../test/learning-block-integration.test.js) and the original
planner/populator/rendering/API regressions.

The seven unchanged
[legacy listener cases](../test/current-learner-server.test.js)
previously hit sandbox loopback-listener denial. They were not executed, modified,
skipped in source or claimed passed in Phase 27. The executable count is not a full
listener-inclusive success claim. No other pre-existing or new regression failure.

The earlier temporary JSON test report was absent after session continuation; no
result was fabricated from it. Final current-source runner results were refreshed.
No application build, frontend tests/build/lint, live ALM/Gemini/browser verification
or credential use. Provider-oriented unit tests use their existing synthetic clients.

## 8. Git, preservation and next approval

Initial backend HEAD: `735321d2b06902dfed3e323b0219b23b8d9ac1d0`.
Frontend stays at `0edd32488080e1c9be25a1254344cecf8d2d82a4`.
Branch: demo/clean-baseline-2026-12-04. Recovery references remain unchanged.
The final backend commit hash/clean-tree check is supplied in the handoff and can be
resolved from this document's normal commit history. No frontend commit, amend or push.

Only the six new files listed in the dataset document are intended. Existing catalog/
profiles/activity/program membership, all old tests, Hero/source contracts, six-key page
envelope, one-plus-five/six-total planning, APIs/availability/renderers and frontend
files remain unchanged. The new dataset is not loaded into learner context or sent
to Gemini. Nothing is deployed.

After user review, recommend **Phase 28 backend handler/contract integration only**:
approved server-owned source input, dedicated source-bound handler/descriptor,
independent logical/typed/escaped-HTML validators and controlled rendering tests.
Preserve existing Hero, budget, endpoint and old contracts; review the composite
reference/curriculum-title additions before any raw/frontend contract extension.
Frontend accordion/EDS implementation and ordinary planner activation require their
own explicit scope/approval. This recommendation implements none of them.

**Phase 28 has not begun. Stop after the Phase 27 foundation and documentation commit.**
