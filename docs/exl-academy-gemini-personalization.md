# Gemini block personalization - Phase 18

Phase 18 extends the synthetic, loopback-only learner page. It does not change the
real ALM chain, public Runtime access boundary, learner/catalog fixtures, block HTML
contracts, frontend design or the response envelope. It is not authentication.

The [Phase 17 integration guide](exl-academy-backend-block-integration.md) remains the
record of backend content/rendering contracts. The unchanged
[Phase 16 DOM specification](../../exl-academy/docs/exl-academy-new-block-frontend-contracts.md)
remains authoritative for the frontend.

**Phase25 current-route update:** see the
[backend-owned Hero/one-plus-five contract](exl-academy-personalized-hero-contract.md).
Synthetic My Hub excludes both Hero names from optional planning and uses
`planMyHubBlocks` with at most five names, then a mandatory-first version2 page.
The minimal signals/source gates below remain unchanged. The exported general
`planEdsBlocks` retains the historical six-name/legacy-Hero behavior.

## 1. Previous and current architecture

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

## 2. Static approval versus dynamic availability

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

## 3. Availability rules and diagnostics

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

## 4. Exact minimal signal schema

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

## 5. Instructions, relevance and response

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

## 6. Source limitations and backend ownership

There is still no approved general feature/recommendation policy or provider.
Phase 16 preview and Phase 17 controlled selections are never promoted to planner
sources. The resolver intentionally ignores feature/recommendation selections for
planning, including provenance-marked test inputs; their render-only tests still work.
Future activation needs a separately approved policy/provider, verified provenance,
request binding and explicit availability integration.

Stats preserves null active-program/HR time values. Path reuses existing calculation
and sequence. Skills preserves supplied labels/unassessed values. Awards require
explicit records. No media, navigation, download or content-ranking system is added.

## 7. Validation and local integration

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

## 8. Executed ten-learner results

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

## 9. Payload and performance findings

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

## 10. Phase boundary and outstanding verification

This is Phase 18 only. The existing Phase 17 implementation history is preserved.
No Phase 19 visual composition/redesign, dependency installation, fixture modification,
public selection endpoint, recommendation/feature provider, commit or push is authorized
by this work.

Implementation and controlled verification are complete. Overall Phase 18 acceptance
remains **incomplete** until sandbox policy permits the actual HTTP/Gemini and
Gemini-selected frontend checks. Existing runtime configuration must stay unchanged.
