# EXL Academy backend demo guide

This document combines the operating guide and current implementation contracts. Individual
source sections retain their content and historical dates; old phase-specific status
claims describe their original review, not current live integration or new test results.
When documents differ, the implemented contracts and current source code take precedence.

## Contents

- [Backend integration for the eight learning blocks](#source-exl-academy-backend-block-integration)
- [Cohort Course Outline - implemented backend contract](#source-exl-academy-cohort-course-outline-backend-contract)
- [Gemini block personalization - Phase 18](#source-exl-academy-gemini-personalization)
- [Backend-owned personalized Hero contract](#source-exl-academy-personalized-hero-contract)
- [Synthetic curriculum dataset - Phase 27](#source-exl-academy-synthetic-curriculum-dataset)
- [Synthetic curriculum validation and pure projection - Phase 27](#source-exl-academy-synthetic-curriculum-projection)
- [Historical source documents](#historical-sources)

---

<a id="source-exl-academy-backend-block-integration"></a>
<a id="source-exl-academy-backend-block-integration-backend-integration-for-the-eight-learning-blocks"></a>
## Backend integration for the eight learning blocks

Phase 17 extends the existing synthetic composition layers. It does not enable the
new blocks in Gemini, alter the six-instance limit, add a public block-selection API,
change learner/catalog fixtures or modify the real ALM/public Runtime integration.

**Phase 18 update:** the descriptions below preserve the completed Phase 17 history.
Current Gemini planning statically approves all eleven names, then filters them using
backend-verified per-learner availability. Spotlight and Recommendations remain unavailable.
See [Gemini personalization](exl-academy-backend-guide.md#source-exl-academy-gemini-personalization) for the current
signal schema, dynamic allowlist and validation policy; DOM/content contracts below
remain unchanged.

**Phase25 current-route update:** a separate backend-owned
[`personalized-hero-carousel`](exl-academy-backend-guide.md#source-exl-academy-personalized-hero-contract) is mandatory
first and planner-ineligible. The synthetic page uses a version2 combined envelope
with at most five non-Hero optional names; the general legacy planner remains six.
The eight historical four-cell contracts below are unchanged, not repurposed as Hero.

The binding specification is the
[Phase 16 frontend DOM contract](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-new-block-frontend-contracts).
Its four-cell structure, labels and decorators remain authoritative.

<a id="source-exl-academy-backend-block-integration-1-pre-implementation-source-availability-matrix"></a>
### 1. Pre-implementation source-availability matrix

This matrix was established from the actual context adapter/provider, approved datasets
and frontend code before implementation. Missing sources are not defaults.

| Block | Verified selected-context source | Required mapping | Optional/missing source | Unavailable behavior |
|---|---|---|---|---|
| Learning Spotlight | `catalog.courses` / `catalog.learningPrograms`, plus an explicit server-side selection | Exact kind/ID lookup; preserve catalog title/description and available metadata | No general feature selector; no images or production destinations | No selection provider: blocked; an explicit null selection: empty |
| Learning Stats | `summary.courses`, `summary.learningPrograms`, `learning.statistics`, `learning.sessionCoverage` | Copy exact ENROLLED/STARTED/COMPLETED counts, completed programs, recorded hours and assessed-skill count | No separate active-program aggregate; rich statistics unavailable in baseline-only contexts | Active programs stays null; absent rich hours/assessment statistics stay null, not zero |
| Continue Learning | `activity.enrollments` with joined `catalogItem` | Only course/STARTED rows, in existing order, exact progress in (0,100) | Optional enriched metadata absent on original courses; no approved resume/image source | No started courses: empty; malformed source data: error |
| Recommended Learning | Catalog plus explicit server-side recommendation selections | Validate each exact kind/ID; copy only supplied reasons and catalog metadata | No approved recommendation service/ranking; Phase 16 laboratory examples are not a learner recommendation source | Missing provider: blocked; explicit empty list: empty |
| Learning Path | Program enrollments, `learning.programs`, catalog `courseIds`, member course enrollments | Preserve explicit membership/order, supplied state/progress and source prerequisites; validate with existing `deriveProgramProgress` | Legacy program membership is null; multiple enrollments need an explicit internal choice; no locks/milestones/access decisions/URLs | No enrollments: empty; unknown membership, ambiguity or missing required evidence: blocked |
| Skills Development | `learning.skills`, `learning.assessments`, explicit goal/completion evidence and selected proficiency | Preserve distinct evidence codes, linked learning, existing latest assessment score/scale/date/label | No assessed proficiency for declarations/interests/completion alone; no source skill category/description unless supplied | Missing rich evidence: blocked; known empty skills: empty; null proficiency remains unavailable |
| Explore Categories | Current validated `catalog.courses[].category/subcategory` | Aggregate actual category assignments for the seven approved names | Original 19 courses have no category; no media or category routes | No eighth category or title-derived classification; malformed categories: error |
| Achievements | `learning.achievements`, selected completed enrollments, catalog, `learning.certificates` | Explicit awards only; validate completion/type/reference/date and internal certificate relationship | Four awards exist overall; only two internal synthetic completion records, no downloads or badge artwork | No explicit awards: empty; missing rich evidence: blocked; broken evidence: error |

Current categorized totals are computed from records, not runtime hardcoded targets:
Technology 70, Business 42, Leadership 33, Data & AI 52, Design & UX 28, Marketing 28,
Project Management 28. Total 281; the 19 original unclassified records remain unclassified.

`DEMO_USER_002` remains **Business**, preserving the approved original profile. The Phase 17
request's illustrative "Business Analyst" label does not authorize changing that fixture.
For achievements the binding fact label is **Award type**, not the request's shorthand
"Type". The original Cards contract independently retains its existing **Type** fact.

<a id="source-exl-academy-backend-block-integration-2-registered-rendering-versus-gemini-selection"></a>
### 2. Registered rendering versus Gemini selection

The registry gains eight render-ready, modeled descriptors. New instances are repeatable,
block-scoped components, unlike legacy ID-keyed `pl-*` widgets. All eight remain
`plannerEligible: false`. Original descriptors, including deliberately retained historical
pending metadata, remain unchanged.

Rendering coverage is a separate registry accessor/validation path. The current planner
continues using only `getPlannerEligibleBlocks()`: Cards, Columns and Hero. Its service,
instructions, JSON response schema, bounded learner signals and six-instance constant
are not extended.

Internal rendering plans have the same `{schemaVersion:1, blocks:[...]}` shape, exact
registered renderable names, repeatability checks and one-to-six instances. Tests exercise
all eight new contracts using multiple plans, never an eight-instance plan.

<a id="source-exl-academy-backend-block-integration-3-explicit-selection-boundary"></a>
### 3. Explicit selection boundary

Only trusted programmatic orchestration/dependency injection may supply `blockSources`.
It is not accepted from request paths, query strings, headers or JSON bodies.

The source envelope identifies its selected learner, schema/provenance and optional
feature, recommendations or explicit learning-program choice. Selection records contain
exact existing kind/ID references, optional approved image/action pairs and optional
verbatim recommendation reason. Titles, enrollments, progress and qualifications are
never supplied or overridden by selections.

The current application has no such upstream service. Ordinary composition therefore
does not manufacture feature/recommendation data. Controlled test selections are explicitly
marked as tests, are not saved into learner fixtures and are not presented as Gemini output.
A provenance marker is an audit field, not authentication or a substitute for source approval.

For multiple enrolled programs, an internal program choice must match an actual selected
learner enrollment. A catalog program alone cannot create a path. Null legacy membership
does not become an empty/guessed sequence. No hidden first-item or highest-progress policy
is introduced.

Backend-supplied action/image URLs use a deliberately narrow same-origin subset:
root-relative paths (not `//`), and nonempty fragments for navigation only. No configured
origin, URL resolver or fabricated route is required. The Phase 16 frontend's broader
same-origin authored-input support is unchanged.

Example of **internal test injection**, not a new HTTP contract:

```js
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')

const page = await buildMockLearnerPage({
  learnerId: 'DEMO_USER_001',
  dependencies: {
    plan: async () => ({
      schemaVersion: 1,
      blocks: ['learning-spotlight', 'learning-stats', 'continue-learning',
        'recommended-learning', 'learning-path', 'skills-development']
    }),
    buildData: input => buildEdsBlockData({
      ...input,
      blockSources: {
        schemaVersion: 1,
        demoOnly: true,
        source: 'controlled-integration-test',
        learnerId: 'DEMO_USER_001',
        feature: { kind: 'course', loId: 'course:17048545' },
        recommendations: [],
        learningProgramId: 'learningProgram:demo-v2-web'
      }
    })
  }
})
```

The other accepted source marker is `approved-selection`, for an actually approved
server-side provider. There is no default provider. Feature accepts kind/loId and optional
image/action/secondaryAction; recommendations accept kind/loId and optional
reason/image/action. Unknown fields, title overrides, duplicates and mismatched learner
IDs are errors. Null feature/empty recommendations represent an explicitly known empty
selection, distinct from an absent provider. A secondary action requires its primary
position, rather than silently being promoted.

<a id="source-exl-academy-backend-block-integration-4-handler-and-source-responsibilities"></a>
### 4. Handler and source responsibilities

Each new handler consumes the already-built, validated selected context. It performs no
file/environment/network reads and never builds another learner context. The existing
adapter remains the owner of all four dataset loads.

- Summary values are copied, not recalculated by Stats.
- Recorded hours come from the Phase 15 statistics, never duration/progress arithmetic.
- Program progress reuses the existing helper to validate the existing snapshot; no
  alternate weighting/rounding formula is introduced or written back.
- Skill practice comes from existing selected `proficiency`; the linked assessment
  must agree. Distinct UI evidence codes preserve all source evidence types even when
  several assessment references share ASSESSMENT.
- Related skill learning uses explicit goal/completion references only, not title/skill
  matching. Source references are resolved to catalog titles, without invented links.
- Awards require their explicit record and supporting completed activity. Certificates
  require their bidirectional learner/award relationship and synthetic internal type.

Source validation rejects inconsistent records and cross-learner data. Missing optional
metadata is omitted/null according to the contract; malformed rows are not silently dropped.

<a id="source-exl-academy-backend-block-integration-5-json-and-exact-html-mapping"></a>
### 5. JSON and exact HTML mapping

New semantic data is block-specific and source-bound. Ready results carry an approved
presentation heading and item records; empty results retain an empty items array; blocked
results have null data and a machine-readable reason. Static section headings/metric labels
are UI labels, not generated learner claims or welcome messages.

Populated JSON retains the existing envelope and ordered section/status/reason structure.
New blocks use typed rows/cells/content:

1. One introductory row/cell with H2 and optional supporting paragraphs.
2. Item rows with exactly four cells, including empty interior cells.
3. Content H3/description; named facts; optional picture/list; supplied actions.
4. Stats instead uses metric identity, label, explicit nullable numeric value and supporting text.

Typed content represents headings, paragraphs, labeled facts, nullable scalar values,
explicit learning-reference lists, supplied images and supplied links. It never contains
arbitrary HTML/CSS/JavaScript. Populated JSON is validated both against semantic source
and as a standalone snapshot before rendering.

The exact common populated shape is:

```js
{
  rows: [
    { cells: [{ content: [{ type: 'heading', level: 2, text: 'Continue learning' }] }] },
    {
      cells: [
        { content: [{ type: 'heading', level: 3, text: 'VILT A1 - Build Content Fragments' }] },
        {
          content: [{
            type: 'facts',
            entries: [
              { label: 'Learning object ID', value: 'course:17048545' },
              { label: 'State', value: 'STARTED' },
              { label: 'Progress (%)', value: 40 }
            ]
          }]
        },
        { content: [] },
        { content: [] }
      ]
    }
  ]
}
```

Allowed typed content is closed:

| Type | Exact data properties beyond `type` | Use |
|---|---|---|
| heading | `level` (2 intro / 3 item), `text` | Semantic supplied headings |
| paragraph | `text` | Optional description |
| facts | `entries[]` of `{label,value}` | Exact documented labels; text/finite number/null/text-list values |
| value | `value` | Stats scalar string/number/null; null renders no numeric text |
| list | `entries[]` of `{kind,loId,text}` | Explicit prerequisite/related references; titles escaped into UL/LI |
| image | `src`, `alt` | Supplied internal picture/image only |
| link | `href`, `text` | Supplied action anchor in a paragraph |

Ready block JSON contains only `rows`; empty block JSON contains `rows: []`; blocked
sections have a reason and no `blockJson`. Intro descriptions are optional. Metadata
fact order is not positional, but item/section order is retained. The standalone reader
reconstructs logical fields and validates them independently; source-aware population
validation additionally checks equality to the semantic result.

Stats values map directly as follows:

| Identity | Existing source |
|---|---|
| enrolled-courses | `summary.courses.enrolled` (exact ENROLLED, not enrollment existence) |
| started-courses | `summary.courses.started` |
| completed-courses | `summary.courses.completed` |
| active-programs | null: no separately defined source metric |
| completed-programs | `summary.learningPrograms.completed` |
| recorded-learning-hours | `learning.statistics.recordedLearningHours`, or null without evidence |
| assessed-skills | `learning.statistics.assessedSkillCount`, or null without evidence |

Fact labels and logical fields match Phase 16. In particular numeric zero is not blank,
null is not zero, dates retain their source ISO values, evidence/list order is preserved
and **Award type** is used for achievements.

Renderers escape ampersands, angle brackets, quotes and apostrophes using the existing
escaping helper. Raw input has no EDS loaded/wrapper state, native progress/meter elements,
inline handlers/styles or arbitrary classes/attributes. Decorators add those presentation
and lifecycle structures after safe reconstruction.

<a id="source-exl-academy-backend-block-integration-6-frontend-parsing-and-local-assets"></a>
### 6. Frontend parsing and local assets

The opt-in API consumer deliberately recognizes eleven renderable names, not an arbitrary
class string. Existing three-block grammar remains unchanged. Each new name requires its
own four-cell/content/fact/image/action structural validation before safe node copying.

Parsing stays inert and detached; unknown nodes, malformed rows, unexpected attributes,
unsafe protocols/off-origin URLs and unsupported factual keys are rejected. No unrestricted
HTML insertion is added to the document. Actual decorators still validate their data and
strict staging verifies successful output before atomic insertion.

The opt-in consumer prepares and retains all eleven local decorator references, control
CSS and the shared learning stylesheet before the shell. Authored laboratory behavior
retains its eight-block inventory; normal My Hub does not prepare the new block assets.
Existing cancellation/generation guards, omissions, six-instance cap and shell singletons remain.
The existing factory was extracted into a dependency-free local-asset module to avoid
a parser/inventory import cycle; the old named export/facade remains compatible. Asset
URL resolution is still relative to the captured local module directory, not global state.

<a id="source-exl-academy-backend-block-integration-7-testing-verification-and-phase-18-boundary"></a>
### 7. Testing, verification and Phase 18 boundary

Tests use actual synthetic profiles/catalog/activity through the existing composition
dependency injection. They verify all available learners, including complete controlled
pipelines for 001, 004, 006 and 010; source-unavailable blocks remain honest omissions.
No endpoint is added to choose arbitrary names.

Report unit, controlled integration, native browser, actual HTTP and provider verification
separately. A test plan or mocked provider is not evidence that Gemini selected new blocks.
Real calls, when possible, still return only the original eligible names.

Phase 17 verification completed with 913 backend tests and 180 frontend tests passing,
complete frontend lint and focused backend lint. Native integration exercised 23
controlled cases across all ten learners, all eight actual decorators, seven rejected
unsafe/malformed responses, Retry recovery and retained assets after code-base mutation.
All eight new blocks passed viewport-width checks at 320, 768 and 1280 pixels.

Actual HTTP verification returned 200 for all ten context endpoints, the expected 404
for an unknown learner and 200 for the Developer and New Joiner page endpoints. Those
two page requests used the real existing Gemini planner and rendered only Hero,
Columns and Cards through the actual frontend. New-block rendering was tested with
controlled plans, not presented as Gemini selection. Normal My Hub without the flag
loaded no new learning assets or mock API requests; the authored preview retained eight
ready blocks. This is local integration evidence, not production-shell acceptance.

At Phase 17 completion, eligibility changes required separate Phase 18 approval.
The approved Phase 18 implementation is documented in the linked personalization guide.
Neither phase establishes a feature/recommendation engine, active-program definition, course
navigation policy, media inventory, official qualification or certificate-download source.


---

<a id="source-exl-academy-cohort-course-outline-backend-contract"></a>
<a id="source-exl-academy-cohort-course-outline-backend-contract-cohort-course-outline---implemented-backend-contract"></a>
## Cohort Course Outline - implemented backend contract

**Phase 28 | Backend internal rendering only | Frontend integration pending**

Companion: [backend integration and validation report](exl-academy-backend-guide.md#historical-sources).
Authorities:
[Phase 27 source](exl-academy-backend-guide.md#source-exl-academy-synthetic-curriculum-dataset),
[pure projection](exl-academy-backend-guide.md#source-exl-academy-synthetic-curriculum-projection),
[Phase 26 source analysis](exl-academy-backend-guide.md#historical-sources) and
[frontend proposal](../../exl-academy/docs/exl-academy-demo-handover.md#historical-sources).
The frontend proposal is not an implemented parser/decorator.

<a id="source-exl-academy-cohort-course-outline-backend-contract-1-ownership-and-descriptor"></a>
### 1. Ownership and descriptor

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-2-trusted-source-input-and-exact-projection"></a>
### 2. Trusted source input and exact projection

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-3-logical-schema-and-explicit-adjustments"></a>
### 3. Logical schema and explicit adjustments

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-4-source-outcomes-versus-semantic-rendering-status"></a>
### 4. Source outcomes versus semantic rendering status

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-5-typed-json-population-and-independent-reconstruction"></a>
### 5. Typed JSON population and independent reconstruction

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-6-exact-raw-eds-cells-and-facts"></a>
### 6. Exact raw EDS cells and facts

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-actual-no-enrollment-preview-formatted-for-documentation"></a>
#### Actual no-enrollment preview, formatted for documentation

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-7-escaping-destinations-and-raw-validation"></a>
### 7. Escaping, destinations and raw validation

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

<a id="source-exl-academy-cohort-course-outline-backend-contract-8-pending-integration"></a>
### 8. Pending integration

The current frontend recognizes twelve prior names, not this block or new H4/ID-list/
Curriculum title grammar. No frontend code/model/CSS/accordion or page endpoint changed.
The one-plus-five planner, six-total budget, page schema version 2 and mandatory Hero
remain unchanged. Tests use internal controlled plans only.

See the integration report for all-ten results and 101 focused tests. Phase 29 must be
explicitly approved before implementing the frontend parser/decorator/stylesheet and
native preview. Ordinary planner/live-page activation is a separate reviewed boundary,
not implied by internal renderability or this document.


---

<a id="source-exl-academy-gemini-personalization"></a>
<a id="source-exl-academy-gemini-personalization-gemini-block-personalization---phase-18"></a>
## Gemini block personalization - Phase 18

Phase 18 extends the synthetic, loopback-only learner page. It does not change the
real ALM chain, public Runtime access boundary, learner/catalog fixtures, block HTML
contracts, frontend design or the response envelope. It is not authentication.

The [Phase 17 integration guide](exl-academy-backend-guide.md#source-exl-academy-backend-block-integration) remains the
record of backend content/rendering contracts. The unchanged
[Phase 16 DOM specification](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-new-block-frontend-contracts)
remains authoritative for the frontend.

**Phase25 current-route update:** see the
[backend-owned Hero/one-plus-five contract](exl-academy-backend-guide.md#source-exl-academy-personalized-hero-contract).
Synthetic My Hub excludes both Hero names from optional planning and uses
`planMyHubBlocks` with at most five names, then a mandatory-first version2 page.
The minimal signals/source gates below remain unchanged. The exported general
`planEdsBlocks` retains the historical six-name/legacy-Hero behavior.

<a id="source-exl-academy-gemini-personalization-1-previous-and-current-architecture"></a>
### 1. Previous and current architecture

Previously the planner sent three registry descriptors plus bounded synthetic
role/persona/interests/declared skills and course/program/overall activity counts.
Gemini returned block names/order only. Handlers, populators and renderers owned data.

The current request first resolves semantic availability using the existing Phase 17
orchestrator and validators. It then sends only ready, statically approved descriptors
and a compact signal projection. It still returns names/order only.

Flow:

1. The existing context adapter loads and validates the selected synthetic context.
2. The pure availability resolver runs existing handlers in groups of at most six.
3. Only ready candidates enter the dynamic allowlist and structured-output enum.
4. Gemini selects names and order.
5. Validation intersects static approval with the exact current allowlist.
6. Existing backend handlers prepare selected content, then populate JSON/render HTML.
7. The unchanged frontend parses, decorates detached nodes and inserts atomically.

No filesystem/network/provider calls occur in the availability resolver. No business
selection logic is reimplemented in the prompt.

<a id="source-exl-academy-gemini-personalization-2-static-approval-versus-dynamic-availability"></a>
### 2. Static approval versus dynamic availability

All eleven names are statically approved:

`cards`, `columns`, `hero`, `learning-spotlight`, `learning-stats`,
`continue-learning`, `recommended-learning`, `learning-path`,
`skills-development`, `explore-categories`, `achievements`.

The original ten registry descriptors remain value-identical. The eight Phase 17
descriptors now have static approval and useful planner descriptions, with their
rendering readiness, repeatability, implementation paths and DOM metadata retained.
Legacy `pl-*`, header, footer and fragment exclusions remain enforced.

Static approval is not data availability. Spotlight and Recommendations remain
absent from every ordinary Gemini request, despite complete rendering implementations.
Rendering inventory is independent of the planner-eligible accessor.

<a id="source-exl-academy-gemini-personalization-3-availability-rules-and-diagnostics"></a>
### 3. Availability rules and diagnostics

| Block | Required ready source | Empty/blocked conditions |
| --- | --- | --- |
| Hero | Existing valid profile contract | Invalid context rejects the request. |
| Columns | Exact existing course/program/overall summaries | Invalid context rejects the request. |
| Cards | Existing valid joined activity | Known zero activity is `empty/no_learner_activity`. |
| Spotlight | No approved production feature provider exists | Always `blocked/feature_selection_unavailable` in Phase 18 planning. |
| Stats | Existing summary; optional rich statistics | Unknown metrics stay null; they do not block the entire block. |
| Continue | At least one exact course/STARTED snapshot | `empty/no_started_courses` otherwise. |
| Recommended | No approved recommendation provider exists | Always `blocked/recommendation_selection_unavailable` in Phase 18 planning. |
| Path | Enrolled program, explicit ordered membership and validated member/program progress | Known no enrollment is empty; ambiguity, null membership or unavailable relationships remain blocked. |
| Skills | Valid existing selected skill/evidence records | Known zero records is empty; absent rich source is blocked. Assessment is not required for valid declarations/targets/interests. |
| Categories | Actual approved seven-category assignments and counts | Missing category coverage is `blocked/category_taxonomy_unavailable`; unknown categories are malformed. Original unclassified courses stay unclassified. |
| Achievements | Explicit validated awards and supporting completion/record relationships | Known no awards is empty; missing rich evidence is blocked. |

`resolveBlockAvailability` returns:

```js
{
  availableBlocks: ['hero', /* ready names only, stable registry order */],
  availability: [
    { block: 'hero', status: 'ready' },
    { block: 'learning-spotlight', status: 'blocked', reason: 'feature_selection_unavailable' }
  ],
  learnerSignals: { /* bounded projection described below */ }
}
```

Non-ready candidates do not reach Gemini, and so are not invented as selected
occurrences in the final API's `omittedSections`. The resolver retains their original
machine-readable reasons for internal diagnostics. Malformed sources raise the existing
typed validation error and fail before client creation; they are not relabeled empty
or silently dropped to obtain HTTP 200.

The existing Path handler automatically supports a single enrolled program. Multiple
programs require an explicit trusted `learningProgramId`, passed to both planning and
rendering using existing composition dependency injection. No HTTP query/body selection
contract is added. Developer therefore has no Path by default. An explicit valid web
program choice supports 57.5%; choosing legacy null membership remains blocked.

<a id="source-exl-academy-gemini-personalization-4-exact-minimal-signal-schema"></a>
### 4. Exact minimal signal schema

The only user-message top-level fields are `learnerSignals` and `availableBlocks`.

```js
{
  learnerSignals: {
    demoOnly: true,
    source: 'synthetic-demo',
    personaId: 'developer',
    jobRole: 'Developer',
    interests: ['AEM', 'content fragments', 'AEP', 'experience platform'],
    simulatedSkills: ['AEM'], // omitted if absent from the source profile
    activityCounts: {
      courses: { activityTotal: 8, enrolled: 2, started: 2, completed: 4 },
      learningPrograms: { activityTotal: 2, enrolled: 1, started: 1, completed: 0 },
      overall: { activityTotal: 10, enrolled: 3, started: 3, completed: 4 }
    },
    learningGoalThemes: ['React components', 'AEM', 'Adobe Experience Platform'],
    skillEvidence: { declared: true, assessmentBacked: true },
    latestActivityDate: '2026-10-17'
  },
  availableBlocks: [
    'cards', 'columns', 'hero', 'learning-stats', 'continue-learning',
    'skills-development', 'explore-categories', 'achievements'
  ]
}
```

Profile text/list bounds and credential/ID/URL/path exclusions are preserved.
Goal themes use distinct existing goal-backed skill labels, not raw goal objects,
descriptions, IDs or new taxonomy inference. Declarations and assessment evidence are
separate capability flags. Available names already communicate usable program and
award capability, avoiding redundant full records.

Activity recency is only the latest valid canonical event date, using the existing
fixed synthetic simulation window. No wall-clock recency or fabricated missing date:
baseline-only or empty event history produces null.

Never serialized: learner IDs, course/program catalogs or IDs, enrollment records,
progress snapshots, goal/assessment/session histories, awards/certificates or their
IDs, rendered HTML, images, URLs, credentials or private runtime settings. Actual
statistics/progress/labels remain in backend handlers rather than planner calculations.

<a id="source-exl-academy-gemini-personalization-5-instructions-relevance-and-response"></a>
### 5. Instructions, relevance and response

The system instruction treats learner values as untrusted JSON data, not instructions.
The machine-controlled descriptor inventory is separate and dynamically filtered.

Gemini considers role, persona, interests, goal themes, counts, evidence and supplied
recency together. It may emphasize started courses, usable program sequence, skills,
explicit awards or category discovery, but is not given a role/ID-to-layout table.
Fewer blocks may be better. Overlapping summaries and redundant repetitions are
discouraged. There is no mandatory Hero, position rule or forced six-block layout.

It must not choose content IDs, invent featured learning/recommendations, calculate
counts/progress/proficiency, generate awards/descriptions, or return block JSON/HTML/
actions/images/URLs.

Response remains exactly:

```json
{"schemaVersion":1,"blocks":["skills-development","continue-learning","learning-stats"]}
```

The schema still requires one to six occurrences with exact string names. The enum
contains only current ready names. Validation rejects unknown, statically excluded or
dynamically unavailable names, extra fields/objects, malformed JSON, wrong version and
over-limit plans. Registry repetition rules remain unchanged. Current repeated names
receive identical backend data, so the prompt discourages them without silently
deduplicating or changing the existing repeatability contract.

Provider/client/validation errors retain safe existing error contracts. There is no
default composition, substitute learner or successful fallback. Response order is
preserved through all existing layers.

<a id="source-exl-academy-gemini-personalization-6-source-limitations-and-backend-ownership"></a>
### 6. Source limitations and backend ownership

There is still no approved general feature/recommendation policy or provider.
Phase 16 preview and Phase 17 controlled selections are never promoted to planner
sources. The resolver intentionally ignores feature/recommendation selections for
planning, including provenance-marked test inputs; their render-only tests still work.
Future activation needs a separately approved policy/provider, verified provenance,
request binding and explicit availability integration.

Stats preserves null active-program/HR time values. Path reuses existing calculation
and sequence. Skills preserves supplied labels/unassessed values. Awards require
explicit records. No media, navigation, download or content-ranking system is added.

<a id="source-exl-academy-gemini-personalization-7-validation-and-local-integration"></a>
### 7. Validation and local integration

Deterministic tests use a fake Gemini client and actual ten-profile fixtures. They
cover dynamic inventories, minimal payload fields, missing sources, multi-program
choice, original empty history, unassessed skills, explicit awards, malformed data,
ordering, unavailable output rejection, repetition, limits and existing safe provider
failure behavior.

The unchanged frontend still has the strict eleven-name parser, inert reconstruction,
detached staging, retained local assets before the shell, once-only decoration,
cancellation/stale-result protection, loading/error/Retry and normal no-flag gating.
Only the selected learner ID goes from the browser to the existing page endpoint.

Final executed test, actual HTTP/Gemini and browser evidence must be reported separately;
fake-client tests never establish actual Gemini selection or production-shell acceptance.
The requested implementation report records the executed results and measured payload/
latency findings without credentials.

<a id="source-exl-academy-gemini-personalization-8-executed-ten-learner-results"></a>
### 8. Executed ten-learner results

Final automated checks: **955 backend tests in 16 selected regression suites and
180 frontend tests passed**, with zero failures/skips. Focused changed-backend lint
and complete frontend JS/authoring/CSS lint passed.

All current learners have Cards, Columns, Hero, Stats, Skills and Categories available.
Additional availability is determined from real source records:

| Learner | Role | Continue | Path | Achievements |
| --- | --- | --- | --- | --- |
| 001 | Developer | ready | blocked: multiple programs require selection | ready |
| 002 | Business | ready | ready | empty |
| 003 | Manager | empty | ready | ready |
| 004 | Data Scientist | ready | ready | ready |
| 005 | UX Designer | ready | ready | empty |
| 006 | Marketing Specialist | ready | ready | empty |
| 007 | Project Manager | empty | ready | ready |
| 008 | HR Professional | empty | ready | empty |
| 009 | Cloud Engineer | ready | ready | empty |
| 010 | New Joiner | ready | empty: no enrolled program | empty |

Spotlight and Recommendations are blocked for all ten. Controlled fake-client
compositions rendered successfully for all ten, preserved response order, had no
selected omissions and never exceeded six. These are deterministic test compositions,
not observed Gemini personalization.

The user started the documented backend on 127.0.0.1:9081 (PID 5388; correct cwd and
Node executable verified). The actual HTTP check was denied by the session sandbox
with `connect EPERM` before the first context response. The identical retry after the
user confirmed a policy update was also denied. No alternate tool bypassed this
restriction, and **no real Phase 18 Gemini/HTTP-page verification is claimed**.

Independent native browser snapshots confirmed the no-flag My Hub still had no
synthetic selector and the authored laboratory still exposed all eight semantic
regions, native progress/meter and unassessed/certificate-unavailable content. Those
pages do not exercise Gemini. Gemini-selected native insertion, a fresh asset waterfall
and selected-learner switching remain unverified in this phase pending access.
The unchanged frontend's controlled parser/controller/asset tests passed.

<a id="source-exl-academy-gemini-personalization-9-payload-and-performance-findings"></a>
### 9. Payload and performance findings

Measured serialized requests with the actual planner serializer and a fake client,
using the same ten real synthetic contexts before and after the change:

| Metric | Previous | Phase 18 |
| --- | ---: | ---: |
| Whole request, minimum | 2,982 bytes | 6,179 bytes |
| Whole request, maximum | 3,036 bytes | 7,126 bytes |
| Whole request, mean | 2,999.3 bytes | 6,612.8 bytes |
| User message | Original bounded signals | 681-745 bytes, including ready-name allowlist |
| Candidate descriptors per learner | 3 | 7-9 |

The increase is primarily the relevance/safety instruction and four to six additional
available block descriptions, not learner records. The request remains below 12 KiB
in focused tests. No 300-course/30-program catalog, raw history, content IDs, HTML,
images, certificate data or credentials is serialized.

The local availability resolver took 6.07-8.54 ms across 50 warm samples (mean
7.20 ms, median 7.18 ms) on this machine. This is local CPU work only. No previous
latency baseline or actual provider/end-to-end latency was measured, so no claimed
Gemini latency increase is inferred from payload size.

<a id="source-exl-academy-gemini-personalization-10-phase-boundary-and-outstanding-verification"></a>
### 10. Phase boundary and outstanding verification

This is Phase 18 only. The existing Phase 17 implementation history is preserved.
No Phase 19 visual composition/redesign, dependency installation, fixture modification,
public selection endpoint, recommendation/feature provider, commit or push is authorized
by this work.

Implementation and controlled verification are complete. Overall Phase 18 acceptance
remains **incomplete** until sandbox policy permits the actual HTTP/Gemini and
Gemini-selected frontend checks. Existing runtime configuration must stay unchanged.


---

<a id="source-exl-academy-personalized-hero-contract"></a>
<a id="source-exl-academy-personalized-hero-contract-backend-owned-personalized-hero-contract"></a>
## Backend-owned personalized Hero contract

Phase 25 coordinates this contract with the
[frontend contract](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-personalized-hero-frontend-contract).
Validation results and remaining acceptance limits belong in the
[demo handover](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-demo-handover).

<a id="source-exl-academy-personalized-hero-contract-ownership-and-compatibility"></a>
### Ownership and compatibility

`personalized-hero-carousel` is a distinct, non-repeatable, backend-owned renderable
EDS block. It is never planner-eligible. The original eleven block contracts remain
available to their existing rendering consumers. The legacy `hero` remains eligible
in the existing general planner but is excluded from synthetic My Hub's optional pool.

Before Phase25, the verified sole production consumer of `planEdsBlocks` was the synthetic page service.
Nevertheless its exported legacy six-name contract is preserved; a dedicated My Hub
entry point applies the five-name optional policy without a global behavior change.
Spotlight/Recommendations retain their ordinary source gates.

This mandatory block is runtime-generated, not an author-selectable CMS component.
It follows the existing direct-DIV/four-cell content conventions without adding an
authoring picker, modifying old models or committing generated authoring aggregates.
That specific registry distinction does not relax any existing descriptor's rules.

<a id="source-exl-academy-personalized-hero-contract-verified-source-inventory-and-deterministic-selection"></a>
### Verified source inventory and deterministic selection

Inventory was performed against all ten actual local fixture contexts and existing
validators, not a live HTTP/provider call or new data. The Phase 23 approved projection is:

1. All explicit course/STARTED enrollments in existing activity order. Resolve each
   exact course ID once in the current catalog; copy its title/description/supplied
   metadata and exact partial numeric progress.
2. Then all explicit ENROLLED/STARTED program summaries in activity order for which
   existing membership and member activity support the trusted program derivation.
   Reuse the current program validation/derivation, not a new average.
3. Only when no usable ongoing card exists, use explicit valid achievements, newest
   supplied award timestamp first, with stable ascending award ID as the tie-break.
   Completion alone never creates an award.
4. Otherwise return a truthful zero-card greeting. No recommendation, learning goal,
   interest, random rank or Gemini content-selection rule fills the space.

**Maximum/cardinality policy:** Phase 23 explicitly requires retaining all qualifying
projected items and defines no numeric truncation limit. Therefore there is no arbitrary
three-card cap. Maximum output is source-bound: one card per distinct qualifying
enrollment, or (only as fallback) per distinct explicit award. Source binding rejects
extra/missing/reordered/duplicated cards. The current fixture maximum is three cards.
The existing page HTML-size limit remains an independent fail-closed safety boundary,
not permission to truncate data or pad a carousel. Larger genuine lists use text position
and arrows instead of more than four page indicators.

Program summaries do not select a single detailed path or manufacture course steps.
Every qualifying summary is independently evaluated; no first/highest-progress
program is chosen. Existing detailed Path ambiguity still requires an explicit trusted
choice. Developer's legacy program is excluded for unknown membership, while the
separately valid enriched program can supply its own summary.

Current source-grounded counts, verified through implementation and final native acceptance:

| Learner suffix | Course cards | Program cards | Award fallback | Total |
|---|---:|---:|---:|---:|
| 001 | 2 | 1 | 0 | 3 |
| 002 | 2 | 1 | 0 | 3 |
| 003 | 0 | 1 | 0 | 1 |
| 004 | 1 | 0 | 0 | 1 |
| 005 | 2 | 1 | 0 | 3 |
| 006 | 2 | 1 | 0 | 3 |
| 007 | 0 | 0 | 1 | 1 |
| 008 | 0 | 1 | 0 | 1 |
| 009 | 2 | 1 | 0 | 3 |
| 010 | 1 | 0 | 0 | 1 |

No current learner is forced into an empty or multi-card case. Empty and larger-list
cases are controlled contract tests and must be labeled as such.

<a id="source-exl-academy-personalized-hero-contract-logical-hero-data-version-1"></a>
### Logical Hero data, version 1

Required block fields: `schemaVersion: 1`, `heading`, `status`, `items`.
`description` is optional supplied/static presentation text.

- `heading` is exactly `Welcome, ${learner.jobRole}` for the selected validated profile.
  No personal/display name or avatar exists.
- `status` is `ready` with nonempty items, otherwise `empty` or `unavailable`.
- `empty` means valid known evidence contains no usable card.
- `unavailable` means no card can be sourced because required evidence is unavailable.
  Both zero-card states retain the real greeting and a truthful message.
- Invalid profiles, joins, progress, provenance or output are errors, never empty success.

Every item requires `id`, `kind`, `loId`, `title`, `state`.
Optional common fields are `description`, `category`, `durationMinutes`, `image`,
`action`, `secondaryAction`, subject to their source/type rules:

| Kind | Stable identity and source | Additional fields/rules |
|---|---|---|
| `course` | `id === loId`, exact `course:` ID and selected STARTED snapshot | Required finite `progressPercent` strictly between 0 and 100; state STARTED. |
| `learningProgram` | `id === loId`, exact `learningProgram:` enrollment and validated member-derived snapshot | Required finite progress 0 for ENROLLED or strictly partial for STARTED. No sequence or primary-path claim. |
| `achievement` | Exact explicit `achievement:` ID and related catalog `loId` | COMPLETED, explicit `type`, `relatedLearning`, `awardedAt`, `provenance: synthetic-demo`; no progress invented from award/completion. |

Award type is COURSE_COMPLETION/PROGRAM_COMPLETION with matching LO prefix and
supporting selected completion. Existing award/internal-record relationships are
validated even though no certificate ID/download is promoted into this Hero UI.
Award titles/descriptions come from explicit awards; related learning titles come
from the catalog. Course/program titles and descriptions come only from the catalog.

Unknown fields, duplicate item IDs, mixed source kinds, invalid/null active progress,
contradictory status and unsafe media/actions fail validation. Source-aware validation
compares the complete projection, not merely the existence of catalog IDs.

<a id="source-exl-academy-personalized-hero-contract-media-and-actions"></a>
### Media and actions

Reuse existing approved URL/value validators. Optional image is exactly `{src, alt}`;
optional action pairs are `{href, label}`. Sources must explicitly supply approved
root-relative destinations; nonempty navigation fragments retain the existing safe
subset. Secondary requires primary. No ID-to-route resolver or external URL is added.

There is currently **no approved Hero media/navigation resolver**. Production projection
therefore supplies no image/action and no banner artwork. Contract tests may exercise
explicit test media/actions, clearly distinct from real learner source claims.
Missing fields create neither a placeholder image nor a fake/disabled CTA.

<a id="source-exl-academy-personalized-hero-contract-typed-json-and-escaped-raw-eds"></a>
### Typed JSON and escaped raw EDS

Use the existing orchestrator, typed population, independent JSON validation and escaped
structured HTML renderer. No parallel page renderer or arbitrary HTML field is added.

The dedicated intro row has two physical cells:

1. H1 greeting and optional description paragraph.
2. Exact named facts `Hero schema version: 1` and `Hero status: ready|empty|unavailable`.

Each item row has exactly four cells: H3/description; named facts; optional picture;
primary then optional secondary action. Zero-item Hero has only the valid intro row.
The frontend contract lists exact labels and restrictions. Typed JSON uses existing
heading/paragraph/facts/image/link content, with H1 authorized only for this new block.
All text/attribute escaping and detached frontend reconstruction remain mandatory.

<a id="source-exl-academy-personalized-hero-contract-optional-gemini-plan-and-version-2-page-envelope"></a>
### Optional Gemini plan and version-2 page envelope

Gemini receives only the unchanged minimal selected-learner signals plus currently
ready non-Hero descriptor names. No Hero descriptor, item, ID, title, progress, image,
action, catalog, raw history or achievement content enters its request.

The My Hub provider schema remains `{schemaVersion: 1, blocks: [...]}`:
one to five currently eligible optional names, preserving registry repeatability.
If there are no eligible optional names, return an explicitly valid empty optional plan
without calling Gemini. Provider failure/invalid output is not converted into that state.
Do not silently remove invalid names, deduplicate repetitions, sort or pad output.

The combined page changes explicitly to:

```js
{
  schemaVersion: 2,
  demoOnly: true,
  source: 'synthetic-demo',
  optionalPlan: { schemaVersion: 1, blocks: ['continue-learning', 'learning-stats'] },
  sections: [
    { planIndex: 0, block: 'personalized-hero-carousel', html: 'validated raw section' },
    { planIndex: 1, block: 'continue-learning', html: 'validated raw section' },
    { planIndex: 2, block: 'learning-stats', html: 'validated raw section' }
  ],
  omittedSections: []
}
```

Only these six outer fields are allowed. The complete internal rendering plan is
`[mandatoryHero, ...optionalPlan.blocks]`; final `planIndex` always indexes that list.
Optional provider position `i` maps explicitly to final index `i + 1`.
Omissions retain their final index and existing exact status/reason fields.
Rendered plus omitted occurrences total one to six; each position has exactly one record.

Hero must be the first rendered section at index zero, exactly once, never omitted.
Neither Hero name may appear in the optional plan. Optional source availability is
checked server-side, including injected plans. Every rendered/omitted name/index must
match the complete plan; dynamic optional order and allowed repetition are preserved.

Phase 25 specifically retains Gemini ordering. The earlier proposed canonical optional
order/inventory is not silently imposed; Cards/Columns/Path compatibility is retained.
Old standalone internal render envelopes remain version 1 with unchanged semantics.
The existing page endpoint now returns version 2; an old version-1 page client must
fail closed, not receive a compatibility fallback or missing-Hero repair.

<a id="source-exl-academy-personalized-hero-contract-validation-and-phase-boundary"></a>
### Validation and phase boundary

Focused tests cover resolver/source edge cases, cardinality/order/isolation, zero-card
output, independent JSON/HTML validation, optional-planner exclusions/max-five, mandatory
index mapping and fatal malformed Hero behavior. Existing catalog/activity/eleven-block
and legacy planner coverage is retained. Executed counts and native evidence are
reported separately in the integration report.

No fixtures, catalog, ALM, recommendation provider, source artwork/URLs, sidebar,
Course Outline, Gallery or Discovery implementation is authorized by this contract.


---

<a id="source-exl-academy-synthetic-curriculum-dataset"></a>
<a id="source-exl-academy-synthetic-curriculum-dataset-synthetic-curriculum-dataset---phase-27"></a>
## Synthetic curriculum dataset - Phase 27

**Backend data foundation only. No ALM response, real cohort or Course Outline UI.**

Companion: [pure validation and projection contract](exl-academy-backend-guide.md#source-exl-academy-synthetic-curriculum-projection).
Historical authority:
[Phase 26 source analysis](exl-academy-backend-guide.md#historical-sources).
The [frontend proposal](../../exl-academy/docs/exl-academy-demo-handover.md#historical-sources)
and [roadmap](../../exl-academy/docs/exl-academy-demo-handover.md#historical-sources)
remain unchanged and are not implemented runtime contracts.

<a id="source-exl-academy-synthetic-curriculum-dataset-1-purpose-provenance-and-separation"></a>
### 1. Purpose, provenance and separation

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

<a id="source-exl-academy-synthetic-curriculum-dataset-2-approved-enrollment-identity-and-contract-adjustments"></a>
### 2. Approved enrollment identity and contract adjustments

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

<a id="source-exl-academy-synthetic-curriculum-dataset-3-closed-dataset-schema"></a>
### 3. Closed dataset schema

The [dataset validator](../actions/mock-curriculum/validation.js#L220) rejects unknown/
missing/non-data fields and sparse arrays. Successful validation returns a detached
clone; invalid input is not corrected.

<a id="source-exl-academy-synthetic-curriculum-dataset-root"></a>
#### Root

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

<a id="source-exl-academy-synthetic-curriculum-dataset-program-instance"></a>
#### Program instance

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

<a id="source-exl-academy-synthetic-curriculum-dataset-curriculum-section-and-item"></a>
#### Curriculum, section and item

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

<a id="source-exl-academy-synthetic-curriculum-dataset-explicit-catalog-association"></a>
#### Explicit catalog association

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

<a id="source-exl-academy-synthetic-curriculum-dataset-4-verified-existing-enrollment-records"></a>
### 4. Verified existing enrollment records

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

<a id="source-exl-academy-synthetic-curriculum-dataset-5-ten-learner-assignment-and-projection-matrix"></a>
### 5. Ten-learner assignment and projection matrix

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

<a id="source-exl-academy-synthetic-curriculum-dataset-6-per-level-progress-and-authored-examples"></a>
### 6. Per-level progress and authored examples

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

<a id="source-exl-academy-synthetic-curriculum-dataset-7-exact-catalog-references-used"></a>
### 7. Exact catalog references used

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

<a id="source-exl-academy-synthetic-curriculum-dataset-8-files-validation-and-preservation"></a>
### 8. Files, validation and preservation

Only these six backend files are added:

| File | Purpose |
| --- | --- |
| [Dataset](../mocks/curriculum-program-instances.mock.json) | Explicit fictional instance/hierarchy/activity records |
| [Validators](../actions/mock-curriculum/validation.js) | Pure closed schema, status, catalog and relationship verification |
| [Projection](../actions/mock-curriculum/service.js) | Pure exact learner/instance selection and version-1 logical output |
| [Focused tests](../test/mock-curriculum.test.js) | Invalid/valid source, bindings, all-ten matrix, null/ordering/determinism tests |
| This document | Source ownership, schema, assignments and preservation |
| [Projection document](exl-academy-backend-guide.md#source-exl-academy-synthetic-curriculum-projection) | Exact functions/input/output/errors/results and future consumption |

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


---

<a id="source-exl-academy-synthetic-curriculum-projection"></a>
<a id="source-exl-academy-synthetic-curriculum-projection-synthetic-curriculum-validation-and-pure-projection---phase-27"></a>
## Synthetic curriculum validation and pure projection - Phase 27

**Standalone backend capability; not an EDS handler, API or page-response extension.**

Source/schema/assignments:
[synthetic curriculum dataset](exl-academy-backend-guide.md#source-exl-academy-synthetic-curriculum-dataset).
Historical logical authority:
[Phase 26 proposal](exl-academy-backend-guide.md#historical-sources).
The frontend proposal/roadmap and existing Phase 25 Hero remain untouched.

<a id="source-exl-academy-synthetic-curriculum-projection-1-pure-functions-and-ownership"></a>
### 1. Pure functions and ownership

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

<a id="source-exl-academy-synthetic-curriculum-projection-2-exact-projection-input"></a>
### 2. Exact projection input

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

<a id="source-exl-academy-synthetic-curriculum-projection-3-validation-sequence-and-relationships"></a>
### 3. Validation sequence and relationships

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

<a id="source-exl-academy-synthetic-curriculum-projection-4-selection-and-state-results"></a>
### 4. Selection and state results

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

<a id="source-exl-academy-synthetic-curriculum-projection-5-exact-logical-output"></a>
### 5. Exact logical output

Root keys are:

```text
schemaVersion, source, demoOnly, status, reason, message, heading,
provenance, context, binding, curriculum
```

Version is 1 and source remains synthetic-demo/demoOnly true. No `optionalPlan`,
`planIndex`, EDS HTML, new page field or new public route.

<a id="source-exl-academy-synthetic-curriculum-projection-state-independent-metadata"></a>
#### State-independent metadata

| Field | Meaning |
| --- | --- |
| `heading` | Ordinary backend label My Course Outline, not a program title or H1 |
| `provenance.sourceVersion` | Dataset schema version |
| `provenance.sourceRecordId` | Exact synthetic dataset ID |
| `provenance.asOf` | Supplied snapshot timestamp/null; never Date.now |
| `status` | ready/empty/unavailable; invalid data throws, not a renderable invalid tree |
| `reason,message` | Null ready; explicit safe code/text otherwise |

<a id="source-exl-academy-synthetic-curriculum-projection-contextbindingcurriculum-objects"></a>
#### Context/binding/curriculum objects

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

<a id="source-exl-academy-synthetic-curriculum-projection-completion-and-progress-evidence"></a>
#### Completion and progress evidence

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

<a id="source-exl-academy-synthetic-curriculum-projection-actual-ready-excerpt"></a>
#### Actual ready excerpt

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

<a id="source-exl-academy-synthetic-curriculum-projection-actual-complete-no-enrollment-result"></a>
#### Actual complete no-enrollment result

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

<a id="source-exl-academy-synthetic-curriculum-projection-6-errors-and-determinism"></a>
### 6. Errors and determinism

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

<a id="source-exl-academy-synthetic-curriculum-projection-7-executed-validation-and-test-coverage"></a>
### 7. Executed validation and test coverage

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

<a id="source-exl-academy-synthetic-curriculum-projection-8-git-preservation-and-next-approval"></a>
### 8. Git, preservation and next approval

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


---

<a id="historical-sources"></a>
## Historical source documents

Earlier reports, proposals, audits, wireframes, and roadmaps are preserved unchanged on
`demo/clean-baseline-2026-12-04` in this repository. For example:

```sh
git show demo/clean-baseline-2026-12-04:docs/exl-academy-cohort-course-outline-backend-integration.md
```

Available historical documents:

- `docs/exl-academy-cohort-course-outline-backend-integration.md`
- `docs/exl-academy-cohort-course-outline-source-analysis.md`
