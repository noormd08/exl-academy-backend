# EXL Academy EDS block reference

This reference describes the current synthetic POC, not a live ALM integration. The
[registry](../actions/eds-block-registry/registry.js) and its
[learning descriptors](../actions/eds-block-registry/learning-blocks.js)
are the authoritative machine-readable block inventory. The
[frontend contract guide](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-new-block-frontend-contracts)
contains exact fact labels, authoring models, accessibility and decorator examples.
The [frontend block directory](../../exl-academy/blocks/) contains the corresponding
JavaScript, CSS and, where available, authoring models.
The [backend guide](exl-academy-backend-guide.md) contains
the detailed source, JSON and renderer contracts. Historical phase descriptions in those
guides must not be mistaken for current rollout status.

## Pipeline and composition

1. The registry declares static `plannerEligible`, `repeatable`, descriptions,
   `dataRequirements` and `domContract`. Static eligibility is not learner readiness.
2. [Availability](../actions/eds-block-planner/availability.js)
   runs source-bound handlers on the validated synthetic context. Only `ready` candidates
   enter the planner allowlist. Preview/test feature or recommendation selections do
   not become approved planner providers.
3. [Gemini planning](../actions/eds-block-planner/service.js)
   receives a separately validated, untrusted learning query, bounded synthetic signals,
   optional browser-observed recent page types and the currently available registry descriptors:
   name, category, description, repeatability, data requirements and the row, cell and
   behavior parts of `domContract`. It chooses names/order only. The response schema
   uses the same dynamic name enum; [validation](../actions/eds-block-planner/validation.js)
   independently rejects unknown, ineligible, unavailable, malformed or excessive plans.
   The Markdown file is not sent to Gemini and is not a second runtime registry.
   The query states the learning purpose; signals describe the synthetic learner.
   Recent pages are ordered interest signals, not evidence of enrollment, completion,
   skill level or cohort membership. None can override the registry allowlist, system
   instructions or response schema. The backend strips paths from the prompt.
4. The [orchestrator](../actions/eds-block-orchestrator/service.js)
   builds and validates semantic data; [population](../actions/eds-block-populator/service.js)
   produces validated typed JSON; [rendering](../actions/eds-html-renderer/service.js)
   escapes and independently validates EDS HTML. No provider-generated course content,
   IDs, progress, HTML, images or links is accepted.
5. The frontend validates the version-2 page, reconstructs allowed DOM and loads the
   corresponding local EDS decorators. Known empty or blocked optional sections are
   omitted with their original `planIndex` and reason; no replacement row is invented.

The general `planEdsBlocks` accepts one to six available instances, including the
original `hero` when ready. My Hub's `planMyHubBlocks` excludes that `hero` and accepts
up to five optional instances; an empty plan is valid when no optional block is ready.
The page owner prepends exactly one `personalized-hero-carousel`, for at most six total
planned instances. `optionalPlan` excludes the mandatory Hero; `planIndex` refers to
the complete plan and preserves gaps for indexed omissions.

## Planner quick guide

The guide follows the useful pattern of a block reference: purpose, source needs,
row/cell structure, selection guidance and examples. Unlike a content-generation
prompt, EXL's planner cannot produce block rows or page copy. It receives only
the ready registry descriptors and returns one schema-v1 object, for example:

```json
{"schemaVersion":1,"blocks":["continue-learning","learning-stats"]}
```

This is valid only when both names are in the current request's allowlist and the
route's instance limit is respected. It is an illustration, not a fixed learner
template. The backend builds and validates content independently; My Hub's mandatory
Hero is not included in this response. The planner uses each descriptor's description,
requirements and DOM contract as guidance, not as output to reproduce.

## Registered inventory

The table is checked against the registry by the backend registry test. `Planner` means
static eligibility, **not** per-request readiness; `Repeat` is registry repeatability.
Some planner-eligible names may never be ready in the current demo.

<!-- registry-inventory:start -->
| Name | Planner | Repeat | Purpose and present boundary |
| --- | --- | --- | --- |
| `cards` | yes | yes | Learner activity cards; omitted for known empty history |
| `columns` | yes | yes | Course, program and overall activity summaries |
| `footer` | no | no | Global shell loader; not a personalized block |
| `fragment` | no | yes | Authored same-origin fragment loader; no backend handler |
| `header` | no | no | Global shell loader; not a personalized block |
| `hero` | yes | yes | Legacy profile-only hero; excluded from My Hub optional plans |
| `pl-cohort-readiness` | no | no | Legacy authored block; content endpoint disabled |
| `pl-my-priorities` | no | no | Legacy authored block; content endpoint disabled |
| `pl-recommended` | no | no | Legacy authored block; content endpoint disabled |
| `pl-todays-plan` | no | no | Legacy authored block; content endpoint disabled |
| `learning-spotlight` | yes | yes | One explicit featured selection; provider gate |
| `learning-stats` | yes | yes | Explicit selected summary/statistics |
| `continue-learning` | yes | yes | Started course activity |
| `recommended-learning` | yes | yes | Explicit recommendations; provider gate |
| `learning-path` | yes | yes | Enrolled program and validated ordered members |
| `skills-development` | yes | yes | Explicit skill and practice evidence |
| `explore-categories` | yes | yes | Approved taxonomy and supplied course counts |
| `achievements` | yes | yes | Explicit completion-backed synthetic awards |
| `personalized-hero-carousel` | no | no | Mandatory backend-owned My Hub Hero |
| `cohort-course-outline` | no | no | Internal renderer and isolated preview only |
<!-- registry-inventory:end -->

The historical readiness metadata for `cards`, `columns` and `hero` still says
backend stages are pending; current handlers, populators and renderers do support
them. Do not use that historical metadata alone as a runtime availability check.

## Common learning-block contract

All eight learning blocks have ready semantic data `{heading, items, description?}`.
Required/optional item fields below refer to
[LEARNING_FIELDS and validation](../actions/shared/learning-blocks.js);
the [handlers](../actions/eds-block-orchestrator/learning-handlers.js)
may supply a narrower source-backed subset. The populator writes an H2 intro row and
ordered four-cell item rows. The cells contain content, named facts, supplied optional
media or related/prerequisite content, and supplied actions; stats use metric, label,
nullable value and supporting text instead. Backend output retains all four cells.

IDs must have their actual `course:` or `learningProgram:` prefix and match kind.
Numbers are finite, nullable only where defined; state/progress must agree. Null is
not zero. Images and actions are optional validated supplied values, never defaults;
backend URLs must be root-relative (or nonempty action fragments). No external URL,
fabricated recommendation, enrollment, score, award or download is generated.
Empty data has no items; blocked data has no fabricated fallback. The frontend
decorator renders the supplied order, and malformed content fails closed.

For example, the backend renderer produces the following raw EDS structure for a
single synthetic started course. The empty third and fourth item cells indicate
that neither an image nor an action was supplied; the frontend decorates this HTML.
It is a renderer example, **not** planner output:

<!-- continue-example:start -->
```html
<div class="continue-learning"><div><div><h2>Continue learning</h2></div></div><div><div><h3>VILT A1 - Build Content Fragments</h3></div><div><p><strong>Learning object ID:</strong> course:17048545</p><p><strong>State:</strong> STARTED</p><p><strong>Progress (%):</strong> 40</p></div><div></div><div></div></div></div>
```
<!-- continue-example:end -->

The following examples are synthetic excerpts from the existing
[learning-record fixtures](../../exl-academy/test/fixtures/learning-records.js); preview selections
are contract examples, not evidence of an actual recommendation provider.

### `learning-spotlight`

Select only with one explicit approved feature and an exact catalog reference; a
missing selection is blocked, and explicit null is empty. Required item fields:
`kind`, `loId`, `title`. Optional: `description`, `category`, `difficulty`,
`durationMinutes`, `image`, `action`, `secondaryAction` (only with a primary).
Example: `{kind: 'course', loId: 'course:demo-v2-web-react-components', title:
'Demo: React Component Composition'}`. It renders one feature, not an inferred course.
The current planner has no approved feature provider, so does not offer it.

### `learning-stats`

Select for validated summary/statistics; unavailable values remain null. Required:
`metric`, `label`, `value` (number or null); optional: `supporting`. Metric identities
are enrolled/started/completed courses, active/completed programs, recorded learning
hours and assessed skills; duplicates are invalid. Example:
`{metric: 'completed-courses', label: 'Completed courses', value: 0}`. It renders
metric tiles; no missing metric is inferred. Active-program counts are unavailable
in the current source, not a calculated zero.

### `continue-learning`

Select only for actual `STARTED` course enrollments with progress strictly between
0 and 100; no started courses is empty. Required: `loId`, `title`, `state`,
`progressPercent`. Optional: `description`, `category`, `difficulty`,
`durationMinutes`, `deliveryFormat`, `image`, `action`. Example:
`{loId: 'course:17048545', title: 'VILT A1 - Build Content Fragments', state: 'STARTED',
progressPercent: 40}`. Cards show exact supplied progress; completed or unstarted
courses are not converted into continue items.

### `recommended-learning`

Select only from an explicit approved recommendation source; missing source is
blocked and an explicit empty selection is empty. Required: `kind`, `loId`, `title`.
Optional: `description`, `category`, `difficulty`, `durationMinutes`, `skills`,
`deliveryFormat`, `reason`, `image`, `action`. The spotlight example above is also
a valid explicit recommendation item when actually supplied by a trusted source.
The decorator displays supplied order and reason; catalog presence is not a
recommendation. The current planner has no approved recommendation provider.

### `learning-path`

Select only with an enrolled program, explicit ordered membership and matching
validated member/program evidence. No enrollment is empty; unavailable membership,
evidence or required program selection is blocked. Required per item: `kind`, `title`;
summary/course items additionally require a matching program/course `loId`.
Optional: `description`, `state`, `progressPercent`, `access`, `prerequisites`,
`action`. A path needs at least one step and at most one leading summary. Example
from the fixture: summary `learningProgram:demo-v2-web`, then course
`course:demo-v2-web-js-basics` with `COMPLETED` and 100%. The handler currently
supplies explicit program summary/course rows; it does not invent milestones,
membership, prerequisites or progress.

### `skills-development`

Select when selected synthetic skill evidence exists; unavailable evidence is blocked
and known zero skills is empty. Required: `skill`, `evidence`. Optional: `category`,
`description`, `related`, `score`, `scoreScale`, `assessedAt`, `practiceLabel`,
`provenance`, `action`. Example: `{skill: 'AEM', evidence: ['GOAL',
'PROFILE_DECLARATION', 'INTEREST']}`. Assessed score, scale, date, label and
synthetic provenance must be supplied together with ASSESSMENT evidence; otherwise
no proficiency or official qualification is inferred.

### `explore-categories`

Select when the approved seven-category taxonomy and course counts are available;
the planner blocks the block if any category has zero courses. Required item field:
`category`. Optional: `description`, `courseCount`, `subcategories`, `image`,
`action`. Example: `{category: 'Technology', courseCount: 70}`. The handler emits
the approved categories in source order; uncategorized courses do not create an
eighth category. No category artwork or navigation is invented.

### `achievements`

Select only for explicit synthetic awards backed by matching completed activity;
unavailable evidence is blocked and known zero awards is empty. Required: `title`,
`type`, `loId`, `relatedLearning`, `state`, `provenance`. Optional: `description`,
`awardedAt`, `certificateStatus`, `certificateId`, `image`, `action`. Example:
`{title: 'Demo award: Workfront completion', type: 'COURSE_COMPLETION',
loId: 'course:16059668', relatedLearning: 'Adobe Workfront Part 2 - 09OD',
state: 'COMPLETED', provenance: 'synthetic-demo'}`. Only explicit internal synthetic
completion records are supported; there is no invented certificate download.

## Other registered blocks

- **`cards`**: requires joined learner enrollments with `loId`, title, type, state
  and progress; description is optional. No history is empty; missing joined data
  is blocked. The backend renders one text-only body cell per item. The
  [populator tests](../test/poc.test.js)
  show the Developer's 40% started, 100% completed and 0% enrolled records.
- **`columns`**: requires validated course, program and overall summary counts;
  renders one row with three H3/fact cells. No optional source is required; invalid
  summaries are blocked. The same populator tests demonstrate Business's valid
  zero activity without treating catalog presence as enrollment.
- **`hero`**: general planner only, not the mandatory My Hub Hero. Requires persona,
  role and interests; simulated skills are optional. Missing profile is blocked.
  The backend renders one text-only H2/facts cell; it does not invent an image or CTA.
- **`header`, `footer`**: global EDS shell blocks, not planner candidates or backend
  data handlers. Their loader requires the corresponding shell container; remote
  shell internals and empty behavior are not defined by the personalized pipeline.
- **`fragment`**: authored same-origin reference from an anchor or block text,
  loaded recursively by its EDS decorator. It has no personalized backend handler
  or planner eligibility; no missing fragment is fabricated.
- **`pl-cohort-readiness`, `pl-my-priorities`, `pl-recommended`, `pl-todays-plan`**:
  older authored blocks with empty block roots, local closed-plan decisions and a
  disabled content endpoint. They hide when data is unavailable and are not Gemini
  candidates. Their models and the [closed-layout tests](../../exl-academy/test/poc.test.mjs)
  describe the supported no-content behavior; there is no active backend item schema.

## Mandatory personalized Hero

`personalized-hero-carousel` is backend-owned, non-repeatable, always the first
My Hub occurrence and never sent to Gemini as a selectable block. The handler
uses the selected role for its H1 greeting, then source-ordered STARTED courses
followed by validated ENROLLED/STARTED program summaries. Only if no ongoing cards
exist may explicit completion-backed awards supply fallback cards; awards are
ordered by supplied date and ID. Missing evidence yields a truthful zero-card
`empty` or `unavailable` state, not a fabricated slide.

Hero data has `schemaVersion`, `heading`, `status`, `items`, and optional
`description`. Each slide has source `id`, `kind`, `loId`, `title`, `state` and
conditional progress or award evidence. Rendering has a two-cell H1 intro and
four-cell item rows. The carousel has manual controls, no autoplay and no invented
media/actions. Exact fields and examples are in the
[Hero contract](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-personalized-hero-frontend-contract)
and [Hero tests](../test/poc.test.js).

## Course Outline

`cohort-course-outline` is non-repeatable, planner-ineligible and not part of live
My Hub. The backend can internally render approved synthetic curriculum projections;
the frontend has a separate static [controlled preview](../../exl-academy/drafts/course-outline-preview.html).
The registry's `backend-only`/`not-implemented` frontend metadata records the earlier
backend rollout and has not been updated to represent that later preview; it is not
evidence of live integration.

The header, section and item rows each have four cells, with H2/H3/H4 headings,
explicit fact values and child IDs. `Curriculum title` is a distinct header fact.
Stable IDs, parent relationships, source order and nullable progress are preserved.
Known empty and unavailable projections have valid header-only previews; absent
source is blocked, malformed input fails, and no content is fabricated. See the
[backend contract](exl-academy-backend-guide.md#source-exl-academy-cohort-course-outline-backend-contract)
and [frontend integration](../../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-cohort-course-outline-frontend-integration).

## Selection guidance and maintenance

For available candidates, prioritize ongoing courses for continued progress, a
validated enrolled path when present, explicit skill/goal/practice evidence and
explicit awards. Stats and categories can complement these; Spotlight and
Recommendations require approved providers, not model guesses. Avoid redundant
blocks, retain source order within each block and use fewer than five optional
sections when appropriate. Gemini chooses optional block order; it never owns the
mandatory Hero or constructs block content.

When adding a block, update the registry descriptor and validators, source/readiness
handler, typed population, renderer, frontend contract and focused tests together.
Update this inventory and its contract summary; the registry test detects name,
eligibility and repeatability drift. Runtime guidance is projected directly from
the registry, so changing a descriptor updates the next planning request without
editing a separate block-name list.
