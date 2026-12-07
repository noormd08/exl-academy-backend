# Cohort Course Outline - implemented backend contract

**Phase 28 | Backend internal rendering only | Frontend integration pending**

Companion: [backend integration and validation report](exl-academy-cohort-course-outline-backend-integration.md).
Authorities:
[Phase 27 source](exl-academy-synthetic-curriculum-dataset.md),
[pure projection](exl-academy-synthetic-curriculum-projection.md),
[Phase 26 source analysis](exl-academy-cohort-course-outline-source-analysis.md) and
[frontend proposal](../../exl-academy/docs/exl-academy-cohort-course-outline-frontend-contract-proposal.md).
The frontend proposal is not an implemented parser/decorator.

## 1. Ownership and descriptor

[`cohort-course-outline`](../actions/eds-block-registry/learning-blocks.js#L104)
is a dedicated personalized, non-repeatable, backend-owned descriptor:

| Property | Exact value / meaning |
| --- | --- |
| `plannerEligible` | false; never an ordinary Gemini candidate |
| `repeatable` | false |
| `renderingMode` | backend-only |
| `authoringContractStatus` | backend-owned; no CMS model |
| Backend data/handler/renderer readiness | implemented |
| Frontend readiness | not-implemented |
| Frontend source paths | All null; no fictional JS/CSS/model paths |
| Internal rendering plan | Recognized by the existing renderable-block path, still max six |
| Live My Hub | Not enabled, not inserted into optionalPlan |

The registry has 20 descriptors, 13 internally renderable names and the unchanged
11 statically planner-eligible names. Original eleven blocks and the mandatory
personalized Hero retain their existing contracts. Neither the planner nor the
version-2 page service/envelope changed.

## 2. Trusted source input and exact projection

The [handler](../actions/eds-block-orchestrator/course-outline.js#L18) receives the
existing validated `learnerContext` and optional trusted `blockSources` envelope:

```js
{
  schemaVersion: 1,
  demoOnly: true,
  source: 'controlled-integration-test',
  learnerId: 'DEMO_USER_001',
  curriculum: {
    dataset,
    learnerContexts,
    selection: { instanceId: 'programInstance:synthetic:DEMO_USER_001:web' }
  }
}
```

The existing approved-selection marker also remains accepted; neither marker is
authentication. The caller must be an approved internal dependency. `curriculum`
requires only dataset/reference contexts and optional selection. Existing feature/
recommendation/program-choice fields remain unchanged.

The handler calls the committed
[projectLearnerCurriculum](../actions/mock-curriculum/service.js#L93) with its actual
signature `{learnerContext,dataset,learnerContexts,selection?}`. It does not load the
dataset, build contexts, infer hierarchy, select a first/highest-progress program,
calculate progress, generate IDs/URLs or call a provider.

Canonical `binding.enrollmentId` remains exactly `${learnerId}/${loId}`, for example
`DEMO_USER_001/learningProgram:demo-v2-web`. It is source-derived composite identity,
not a stored enrollment ID, UUID, ALM enrollment or new assignment.

All Phase 27 records and functions remain unchanged: 9 instances, 9 curricula,
36 sections, 45 items and 18 existing catalog references. Output is detached.

## 3. Logical schema and explicit adjustments

The [logical validator](../actions/shared/course-outline.js#L107) validates the exact
Phase 27 projection, without implementing another selection/projection algorithm.
Unknown/missing/non-data keys, invalid types, parents, IDs, order, status, progress,
source evidence and destinations are errors.

| Object | Exact keys |
| --- | --- |
| Root | `schemaVersion,source,demoOnly,status,reason,message,heading,provenance,context,binding,curriculum` |
| Provenance | `sourceVersion,sourceRecordId,asOf` |
| Context | `id,kind,loId,instanceId,title,status,sourceStatus,statusLabel,progressPercent,progressEvidence,startDate,endDate,action` |
| Binding | `learnerId,enrollmentId,membershipId,contextId,instanceId` |
| Curriculum | `id,title,contextId,instanceId,sections` |
| Section | `id,curriculumId,order,title,description,status,sourceStatus,statusLabel,progressPercent,progressEvidence,lessons` |
| Item | `id,sectionId,order,kind,loId,loRelation,title,description,status,sourceStatus,statusLabel,progressPercent,progressEvidence,durationMinutes,access,sourceAccess,accessLabel,action` |
| Progress evidence | `basis,sourceRecordId,ruleId,unknownReason` |

All keys are required; nullable keys remain present. Detailed source types and
associations follow the linked Phase 27 contract. This implemented mode accepts only
version-1 synthetic-demo/demoOnly true, not an approved-alm or genuine-user payload.

Key constraints:

- Context kind stays learningProgram; `id === loId`, exact program prefix.
- Binding learner/program/instance must agree; membershipId stays null, not a cohort.
- Stable synthetic instance/curriculum/section/item IDs retain their prefixes and unique
  parent scopes. Sibling positions are non-negative safe integers, strictly increasing;
  valid gaps remain gaps. No title sorting or inferred Week ordering.
- Source text is bounded plain scalar text; rendering escapes it. Actual Phase 27
  dataset text restrictions remain enforced before projection. Controlled standalone
  escaping tests do not relax dataset validation.
- Completion is NOT_STARTED/IN_PROGRESS/COMPLETED or null. Source enrollment STARTED
  maps through the existing exported Phase 27 mapping; section/item source states
  retain their authored vocabulary.
- Numeric progress is finite 0..100: NOT_STARTED=0, IN_PROGRESS strictly partial,
  COMPLETED=100. Explicit null is valid and never becomes 0/100; missing is invalid.
- Numeric section/item evidence is supplied with its own source ID. Only overall
  program evidence can use approved-derived/course-progress-mean-v1. Null requires
  unavailable evidence/reason. No parent/child aggregation or completion inference.
- Item kind is course/module/lesson/activity. Explicit LO relation is identity/container/
  related or null; whole-course identity must agree with source catalog/activity.
- `lessons:[]` is known no children; `lessons:null` is unavailable child detail.
- Optional access is independent from completion. Locked/not-available items cannot
  have actions. Optional dates are validated; actual projection dates/actions stay null.

Small documented reconciliations with Phase 26:

1. Preserve Phase 27 `curriculum.title` as an additional **Curriculum title** header fact.
   No existing fact label changes.
2. Preserve the approved canonical slash-containing enrollment/source key, not the
   illustrative persistent enrollment ID.
3. Keep the Phase 27 no-program empty result with null context/binding/curriculum.
4. Use explicit reference contexts, as Phase 27 requires; no hidden source loader.
5. With the user's explicit approval, valid non-ready outcomes render header-only
   **internal previews**, as described below. This is not live availability.

## 4. Source outcomes versus semantic rendering status

| Condition | Logical result | Existing-stage wrapper / output |
| --- | --- | --- |
| Valid ready projection | ready, sections present | semantic ready; complete raw outline |
| Valid known empty source | empty plus exact reason/message | semantic ready; truthful header-only preview |
| Valid selection/membership unavailable | unavailable plus exact reason/message | semantic ready; truthful header-only preview |
| No injected curriculum source | No fabricated projection | blocked/curriculum_source_unavailable, data null; indexed omission |
| Malformed source/projection | Validation error | No partial JSON/HTML or successful empty fallback |
| Loading | Not a backend fact | Forbidden in logical output |

Preserve Phase 27 empty reasons no_program_enrollment/no_curriculum_sections, and
unavailable reasons program_instance_selection_required, program_membership_unavailable,
program_evidence_unavailable, program_member_activity_unavailable and
curriculum_assignment_unavailable.

The [source-aware result validator](../actions/eds-block-orchestrator/course-outline.js#L25)
compares the complete handler output to the existing projection. A valid-looking altered
title, percentage, binding or row count fails. Reusing the source projection for that
comparison is not a second projection algorithm or JSON population check.

## 5. Typed JSON population and independent reconstruction

[populateCourseOutlineBlock](../actions/eds-block-populator/course-outline.js#L27)
produces only `{rows:[{cells:[{content:[typedContent]}]}]}`:

- Exactly four direct cells for header, section and item rows.
- Heading/optional paragraph, exact named facts, child-ID references, optional action.
- Typed headings use levels 2/3/4 respectively.
- Facts retain numeric/null values. Wire availability booleans are exact strings
  true/false; the reader reconstructs booleans, never coerces arbitrary input.
- Child references use dedicated `{type:"id-list",entries:[{id:string}]}`. Known empty
  lists use an empty cell, not a fake LO list or opaque JSON blob.
- Optional supplied links use `{type:"link",href,text}`; no current source provides one.

[readCourseOutlineJson](../actions/eds-block-populator/course-outline-validation.js#L94)
independently reconstructs every logical field from the typed rows. It never calls the
population function. Header/section child-ID lists and exact parent facts determine
membership; the physical row sequence must agree. Extra/missing/duplicated/reordered
rows, facts and references fail. The resulting logical object is validated and compared
to semantic source by the existing population validator.

Standalone JSON validation checks grammar/semantics, not provider authenticity. Source
equality is an additional mandatory pipeline check; source markers alone confer no trust.

## 6. Exact raw EDS cells and facts

Response root: one plain DIV containing one exact
`<div class="cohort-course-outline">`. Every row has four plain DIV cells:

| Row kind | Cell 1 | Cell 2 | Cell 3 | Cell 4 |
| --- | --- | --- | --- | --- |
| header | H2 heading, optional P message | Header metadata/context/binding/curriculum facts | Source-ordered section-ID UL/LI list, or empty | Approved See courses P/A, or empty |
| section | H3 supplied title, optional P description | Section/parent/order/state/evidence facts | Source-ordered item-ID UL/LI list, or empty | Empty |
| lesson | H4 supplied title, optional P description | Item/parent/order/LO/access/state/evidence facts | Empty | Approved item P/A, or empty |

Row kind **lesson** is the exact wire spelling for every lesson/activity/module/course
item; Item kind separately retains its semantic kind. There are no row classes, data
attributes, raw progress elements or accordion buttons.

Header facts:

- Row kind; Outline schema version; Source; Demo only; Outline status; Outline reason.
- Provenance available; Source version; Snapshot ID; Snapshot date.
- Context available; Context ID; Context kind; Learning object ID; Instance ID;
  Context title; Start date; End date.
- Binding available; Learner ID; Enrollment ID; Membership ID; Binding context ID;
  Binding instance ID.
- Curriculum available; Curriculum ID; Curriculum context ID; Curriculum instance ID;
  **Curriculum title**.
- Common context completion/evidence facts below, only when context exists.

Section facts: Row kind; Section ID; Parent curriculum ID; Order; Lessons available,
then common facts. Item facts: Row kind; Item ID; Parent section ID; Order; Item kind;
Learning object ID; Learning object relation; Duration (minutes); Access; Source access;
Access label, then common facts.

Common facts: State; Source state; State label; Progress (%); Progress basis;
Progress source ID; Progress rule ID; Progress unknown reason.
All exact mapping constants live in the logical contract module.

Each fact is P with a first plain STRONG label ending in colon, followed by plain text.
Null is an empty value after STRONG, not missing P, literal null, Unavailable or zero.
False availability forbids subordinate facts/child references; true requires all
subordinate keys, including nullable blanks. Lessons available:false means null;
true with an empty child cell means `[]`.

### Actual no-enrollment preview, formatted for documentation

Production output is minified; indentation below is not literal response whitespace.

```html
<div>
  <div class="cohort-course-outline">
    <div>
      <div>
        <h2>My Course Outline</h2>
        <p>No learning-program enrollment exists for this synthetic learner.</p>
      </div>
      <div>
        <p><strong>Row kind:</strong> header</p>
        <p><strong>Outline schema version:</strong> 1</p>
        <p><strong>Source:</strong> synthetic-demo</p>
        <p><strong>Demo only:</strong> true</p>
        <p><strong>Outline status:</strong> empty</p>
        <p><strong>Outline reason:</strong> no_program_enrollment</p>
        <p><strong>Provenance available:</strong> true</p>
        <p><strong>Source version:</strong> 1</p>
        <p><strong>Snapshot ID:</strong> curriculumDataset:synthetic:v1</p>
        <p><strong>Snapshot date:</strong> 2026-11-30T23:59:59.000Z</p>
        <p><strong>Context available:</strong> false</p>
        <p><strong>Binding available:</strong> false</p>
        <p><strong>Curriculum available:</strong> false</p>
      </div>
      <div></div>
      <div></div>
    </div>
  </div>
</div>
```

## 7. Escaping, destinations and raw validation

The dedicated [renderer](../actions/eds-html-renderer/learning-renderers.js#L50) validates
typed JSON, then reuses the existing private structured renderer and escaping helpers.
Ampersands, angle brackets, both quote characters and all attribute values are escaped.
No arbitrary HTML, generated artwork, image, fake CTA or See courses destination.

Only supplied approved root-relative actions are representable; reject fragments,
protocol-relative/external/unsafe/credential-bearing URLs. The actual Phase 27 source
always supplies null actions. Controlled action/escaping tests are contract evidence,
not a real navigation provider or source authorization.

The existing [independent HTML validator](../actions/eds-html-renderer/validation.js)
parses a closed grammar, decodes only approved escaped entities and compares each
element/text/fact/list/link to independently validated populated JSON. H4 is permitted
only in the new outline grammar; H1 remains exclusive to Hero. Outline accepts only
DIV/H2/H3/H4/P/STRONG/UL/LI/A in their exact positions. Only block root class and a
validated anchor href are allowed attributes.

Reordered/truncated/duplicated rows, wrong cells/parents/facts/values, scripts, styles,
events, images, unknown tags/entities and altered destinations fail closed. No partially
rendered output is returned. Source-aware JSON equality connects this raw comparison
to the exact Phase 27 projection rather than a heading substring test.

## 8. Pending integration

The current frontend recognizes twelve prior names, not this block or new H4/ID-list/
Curriculum title grammar. No frontend code/model/CSS/accordion or page endpoint changed.
The one-plus-five planner, six-total budget, page schema version 2 and mandatory Hero
remain unchanged. Tests use internal controlled plans only.

See the integration report for all-ten results and 101 focused tests. Phase 29 must be
explicitly approved before implementing the frontend parser/decorator/stylesheet and
native preview. Ordinary planner/live-page activation is a separate reviewed boundary,
not implied by internal renderability or this document.
