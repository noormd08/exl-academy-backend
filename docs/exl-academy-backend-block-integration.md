# Backend integration for the eight learning blocks

Phase 17 extends the existing synthetic composition layers. It does not enable the
new blocks in Gemini, alter the six-instance limit, add a public block-selection API,
change learner/catalog fixtures or modify the real ALM/public Runtime integration.

**Phase 18 update:** the descriptions below preserve the completed Phase 17 history.
Current Gemini planning statically approves all eleven names, then filters them using
backend-verified per-learner availability. Spotlight and Recommendations remain unavailable.
See [Gemini personalization](exl-academy-gemini-personalization.md) for the current
signal schema, dynamic allowlist and validation policy; DOM/content contracts below
remain unchanged.

**Phase25 current-route update:** a separate backend-owned
[`personalized-hero-carousel`](exl-academy-personalized-hero-contract.md) is mandatory
first and planner-ineligible. The synthetic page uses a version2 combined envelope
with at most five non-Hero optional names; the general legacy planner remains six.
The eight historical four-cell contracts below are unchanged, not repurposed as Hero.

The binding specification is the
[Phase 16 frontend DOM contract](../../exl-academy/docs/exl-academy-new-block-frontend-contracts.md).
Its four-cell structure, labels and decorators remain authoritative.

## 1. Pre-implementation source-availability matrix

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

## 2. Registered rendering versus Gemini selection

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

## 3. Explicit selection boundary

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

## 4. Handler and source responsibilities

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

## 5. JSON and exact HTML mapping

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

## 6. Frontend parsing and local assets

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

## 7. Testing, verification and Phase 18 boundary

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
