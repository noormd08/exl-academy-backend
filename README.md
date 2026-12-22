# premiumLearning

Welcome to my Adobe I/O Application!

## Audience of ONE POC status

The ALM integration uses a manually supplied server-environment `ALM_ACCESS_TOKEN` with
`Authorization: Bearer <token>`. It identifies the learner returned by ALM `/user`, not the
EDS visitor. Everyone using the prototype acts as that one configured learner. This is
not multi-user authentication. No IMS login, OAuth redirect/exchange, or automatic refresh
is implemented. See [Manual-token ALM setup](#manual-token-alm-setup).

The current public `compose-plan` endpoint is intentionally **unavailable (503)**. The
runtime manifest does not provide a safe browser-usable access-control mechanism,
and the frontend must not contain a shared secret. CORS is origin policy, not authentication.
The handler does not call ALM, even if an ALM token is configured. It returns an uncached
error only. The frontend no longer reads profile data; its personalized blocks stay hidden
until an approved access-control approach is selected and implemented.

The current frontend expects `{ meta, layout }`, but its plan and content helpers remain
closed. The loopback can compose `{ meta, layout, blocksData }` for the four blocks;
this is not wired into the frontend or approved as the public content contract. Do not
expose ALM data publicly until access control and that contract are approved.
No LLM, behavior profile, or policy guard is implemented.

The separate local-only For You described below uses an LLM for generic page copy
and a saved catalog. It does not change the closed public action or call ALM.

## AI-content pilot

The local My Hub page endpoint additionally accepts `mode: "synthetic-ai-content"` in
its POST body. This opt-in uses four separate profiles and activity records
(`DEMO_USER_011` through `DEMO_USER_014`); existing learners and the v4 names-only
mode remain unchanged. The frontend activation URLs are documented in the frontend
README. No live ALM or Profile API call is made.

The profile role resolves the role-specific Gemini instruction and query. Missing or
ambiguous roles use a labelled Business User fallback. Product-specific experience
levels are locally configured values, not sourced from the live Profile API. The model
receives at most 36 discovery-course candidates, at most 20 started courses, supplied
profile evidence and validated recent page topics. Only explicitly
`course:demo-v2-*` catalog records are sent; discovery excludes every recorded
enrollment. Candidate and evidence references are random per-request handles, not
learner IDs or URLs. A validated section list selects and orders recommendations,
and optionally orders all started courses and highlights one; the backend resolves
canonical facts and renders the existing EDS blocks. The v5 wrapper carries the
unchanged v4-rendered page and separately validated AI text and evidence.

[The EXL AI block guide](docs/exl-academy-ai-block-guide.md) is included in each
pilot Gemini system instruction. It describes the supported blocks and their actual
selection boundaries; it does not enable model selection of individual cohort,
program, metric, skill, category or award records. Restart the backend after
editing the guide.

The separate `actions/ai-content/complete-guide.js` module renders
[`docs/exl-block-guide.njk`](docs/exl-block-guide.njk) for each request and
provider output format. The [Markdown guide](docs/EXL_Academy_Complete_Block_Guide.md)
is human-readable documentation only; it is not loaded into the AI prompt.
The module builds role-specific requests and resolves request-local item tokens.
The template follows Arco's block-catalogue and examples style, but uses EXL's
own selection-only response contract and its backend-owned Hero.
The model outputs Arco-style section
objects with `block` and `rows`, separated by `===`; the EXL rows contain only
source tokens, not model-authored text. The stream parser also accepts JSON
wrapped in Markdown code fences and harmless token-row nesting variations,
while still requiring one exact eligible candidate per row. Only blocks with
non-empty candidate pools are advertised. A server-side retry includes the exact
eligible token list for a block when Gemini returns an invalid reference. Gemini
rate limits are reported separately so users can wait before retrying. The model
assesses the supplied candidate arrays,
then selects and orders suitable implemented blocks and course, metric, skill,
category, award, cohort and program candidates. The backend still validates
source records and rejects selections that do not resolve.
Continue Learning, when selected, retains every started course. A detailed
learning path is available only when explicit membership and activity exist;
spotlight remains unavailable without an explicit feature source.
The local server exposes it separately as `POST /api/generate`:

```json
{"learnerId":"DEMO_USER_012","query":"Recommend relevant learning content and next steps for this learner based on the available learning context.","profile":{"role":"developer","interests":["Experience Manager"],"industryInterests":[],"learningInterests":[]},"context":{"schemaVersion":1,"pages":[]},"stream":true}
```

The browser sends the generic query, a profile and EXL's
existing learner-scoped, browser-observed page context. The backend rejects a
profile that differs from its own and uses only the validated
backend profile when calling Gemini. Keep the frontend
`exl-academy/scripts/guide-demo-profiles.js` aligned with the backend
`mocks/role-profiles.mock.json`.
The envelope and explicit interest arrays follow the supplied Profile API
sample. The Developer example uses a product interest and leaves the
two categories that were empty in the sample empty; other profiles remain
. No user or organization identifiers from the sample are stored or
sent to Gemini, and no live Profile API request is made.
The backend validates and projects page context,
then supplies it to Gemini alongside the independently resolved role-specific
instructions and preferences. The Gemini request also includes the normalized
role and explicit profile interests in separate fields; it does not infer missing
interests. Missing or ambiguous roles use the existing
business-user fallback. Callers may omit `query` to use a backend-generated
role-specific default. No separate profile request is required. EXL does not
send Arco session or tracking IDs.

The response contains ordered NDJSON `section` events with source-backed EDS
HTML, followed by a `done` event. Standard headings and descriptions come from
the backend; the model does not write headings or explanations. It is buffered by default. Add `"stream": true`
To emit complete sections as Gemini generates them. A transient provider 503
after partial model text is retried only before an AI-selected section is emitted;
an `error` event or a
missing `done` means the client must discard all partial sections. The frontend consumes this stream
only with `guideStream=1`. For an explicitly marked Gemini 503, invalid source
reference or invalid section format, it clears the
partial page and automatically retries generation once; a repeated failure shows
the Retry button. Other errors are not automatically restarted. The existing page endpoint and v5 pilot still use their
original guide and contract. Unlike Arco, the request requires
`learnerId` and does not accept Arco session or tracking fields. The Hero is
backend-owned; selected items retain source-backed facts and progress.

### Pilot block guide

The prompt lists the currently eligible block descriptors and uses these contracts:

| Block | Model-authored content |
| --- | --- |
| `recommended-learnings` | Up to six distinct discovery references with bounded plain-text explanations and supplied evidence references. |
| `continue-learning` | If selected, every started course reference exactly once, in preferred order, plus one highlight. |
| Other eligible blocks | Empty item list; the existing source-backed handlers supply content. |

Only the implemented `standard` variant is accepted. Hero remains backend-owned;
the other three defaults remain mandatory. Invalid output fails explicitly. Evidence
references are traceability aids, not proof of factual grounding. The simple prose
checks do not guarantee that generated explanations are true. This is not an approved
production grounding strategy. A live call uses the
existing server-side Gemini configuration and sends only projected context.
Role activity includes awards and internal completion records;
these are not Adobe or third-party certifications. Program membership is taken from
the catalog, while missing member activity is not.

The deterministic injected-provider test uses “Explore this learning topic.” with
the selected catalog title as evidence. This manually reviewed example makes no
enrollment, progress or credential claim, but is deliberately generic; it is not
evidence that a live model produces relevant or grounded personalized prose. A
broader human-reviewed evaluation and a separately approved live smoke test remain
necessary.

## Local For You

`scripts/for-you-catalog.json` is a local JSON file containing `courses`
and `learningPrograms` arrays. The latter includes cohort-related programs from the
capture; not every learning program is a verified cohort. Each item contains its ID,
title, description and type. No learner enrollment or session status is inferred.
This legacy custom keeps the original 19 courses and nine programs; the separate
[Ten-learner EDS experience uses the Expanded catalog](#expanded-catalog-phase-14).

The minimized original catalog is tracked in the clean baseline. Running the
, generators and automated reference tests does not require the private raw capture.
Only the existing 19-course/9-program sanitized records are committed; their content
remains unchanged.

The import utility is retained for authorized local work when its output does not yet
exist. It can create the catalog from a local `scripts/test.json` ALM capture:

```sh
npm run import:for-you-catalog
```

The importer reads the concatenated responses and extracts only top-level learning
items and included courses. It excludes URLs and other resources, and refuses to import
if an extracted field contains a URL or possible credential. It does not overwrite an
existing catalog. The raw capture remains Git-ignored and local; it is never staged.
The Phase 14 contains only the approved, preserved sanitized catalog records
and new content, never the raw capture, signed URLs or credentials.

The three personas are Developer (content fragments and Experience Platform),
business (journeys and Marketo), and Manager (Workfront and proofing). Without a query,
only items matching the selected persona's interests are shown. A query instead matches
item names and descriptions, with persona interests used to rank ties; the local frontend
does not expose a query field. Both paths run locally and return up to eight items. They
do not infer progress or access rights, including access to individual included courses.

The persona flow is:

1. The frontend reads the persona from the URL and sends its ID to the local API.
2. The backend ranks the local catalog by the persona's interests and groups matches
into sections using item titles. Empty sections are omitted.
3. Gemini generates generic introductory text; the backend fills the sections with
local catalog data and returns populated HTML to the frontend.

Gemini receives only a fixed generic-copy request, never the catalog, search query or
profile. It does not select or describe the actual courses. The service makes no live ALM
calls or RAG requests, does not authenticate users, and must not be exposed publicly. It is not a
fallback for ALM errors.

Add these values to the existing ignored backend `.env` file:

```dotenv
GEMINI_API_KEY=<your-google-ai-studio-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite
```

```sh
npm run start:mock-for-you
```

The server binds to `127.0.0.1:9081`, independently of the ALM server, and needs no ALM
token. Restart it after changing backend JavaScript or the environment. The frontend uses port 9081;
the optional `MOCK_FOR_YOU_PORT` server setting requires a matching frontend change.
See the frontend README for the opt-in page URL. Gemini errors are reported explicitly;
the service never silently returns recommendations when generation fails. Temporary
gemini HTTP 503 responses are retried up to twice before an error is returned.

## Local Ollama text provider

Install and start [Ollama](https://ollama.com/download), then pull the requested
model (approximately 19 GB; inference also requires substantial memory):

```sh
ollama pull qwen3:30b-a3b-instruct-2507-q4_K_M
```

In the backend directory, start the API with Ollama selected:

```sh
LLM_PROVIDER=ollama npm run start:mock-for-you
```

The default `OLLAMA_MODEL` is `qwen3:30b-a3b-instruct-2507-q4_K_M`.
The backend sends text requests to `http://127.0.0.1:11434/api/chat` and
requests a 16,384-token context; the model and context must fit available
resources. It requests no prompt truncation and reports errors rather than
silently switching providers. Local model output still passes the existing
block and source-reference validation. No quality or latency guarantee is made.
The default provider remains Gemini when `LLM_PROVIDER` is unset.

Complete-guide Recommended Learnings can mix source-backed courses and cohorts.
The separate `mocks/role-cohort-activity.mock.json` inventory records cohort
activity coverage for each role learner. Incomplete or missing coverage excludes
all cohorts from recommendations; complete inventories exclude every enrolled,
started or completed cohort. The current inventories are explicitly incomplete.
Suggested Cohorts retains its independent existing eligibility and presentation
contract. Selecting the same cohort in both sections rejects the composition.

Complete-guide clients may additionally negotiate `continueLearningPresentationV1`,
`recommendedLearningPresentationV1`, and `learningPathPresentationV1`. Available
blocks advertise their supported keys; each selected block may optionally choose
one. The server resolves request-local tokens and validates presentation
compatibility against the selected trusted records. Missing, invalid or
incompatible choices use the block default without expanding the selection.
The singular Recommended Learning block remains course-only, and Learning Path
does not advertise a milestone roadmap.

#### Matched synthetic role learners

The four original role learners `DEMO_USER_011` through `DEMO_USER_014` each
have a matched `_1` learner with identical profile attributes and separately
owned learning activity. The new learners have, respectively, 1, 3, 3 and 3
started courses and explicitly enrolled six-course Marketo, content-platform,
cloud-DevOps and Workfront paths. Their program progress is 4.17%, 49.17%,
53.33% and 51.67%. Original role learners have two started courses each and
insufficient member evidence for the singular path. Every learner currently
receives 36 discovery candidates and the same eight global suggested cohorts;
cohort-activity inventories are incomplete. No new catalog or cohort records
were added. Existing programs have six steps, so different path lengths cannot
be demonstrated under the unchanged catalog contract.

The guide selects available blocks and compatible presentations from actual
candidate data, not learner-ID mappings. A `done` event includes validated
selected/omitted available-block summaries for the local debug inspector.
These summaries contain no candidate tokens or prompts.

| Block | Presentation | Compatibility | Fallback |
| --- | --- | --- | --- |
| Continue Learning | `progress-grid`, `resume-list` | At least one started course | `progress-grid` |
| Continue Learning | `featured-progress` | At least two started courses | `progress-grid` |
| Continue Learning | `resume-hero` | Exactly one started course | `progress-grid` |
| Continue Learning | `scrolling-row` | At least six started courses | `progress-grid` |
| Recommended Learnings | `mixed-shelf`, `role-shelf` | At least one recommendation | `mixed-shelf` |
| Recommended Learnings | `featured-shelf` | At least two recommendations | `mixed-shelf` |
| Recommended Learnings | `single-recommendation` | Exactly one recommendation | `mixed-shelf` |
| Personalized Learning Paths | `status-grouped`, `title-led-tiles` | At least one active program | `status-grouped` |
| Personalized Learning Paths | `continue-path-hero` | Exactly one selected program started | `status-grouped` |
| Personalized Learning Paths | `path-list` | At least five active programs | `status-grouped` |
| Personalized Learning Paths | `single-path` | Exactly one enrolled program | `status-grouped` |
| Recommended Learning | `discovery-grid`, `compact-list` | At least one eligible course | `discovery-grid` |
| Recommended Learning | `featured-discovery` | At least two selected courses | `discovery-grid` |
| Recommended Learning | `format-shelves` | At least two distinct known formats | `discovery-grid` |
| Suggested Cohorts | `featured-stack`, `compact-grid` | Exactly four selected cohorts | Selected-only carousel |
| Suggested Cohorts | `wide-pair` | Exactly two selected cohorts | Selected-only carousel |
| Suggested Cohorts | `spotlight` | Exactly one selected cohort | Selected-only carousel |
| Suggested Cohorts | `comparison-table` | Two or three selections share an explicitly trusted product | Selected-only carousel |
| Learning Path | `guided-timeline`, `compact-stepper` | Explicit program and ordered member activity | `guided-timeline` |

Insufficient selected records or missing required metadata make a presentation
incompatible; no fallback adds records. Current cohort sources do not provide
trusted shared products, so `comparison-table` is not advertised.

For complete-guide generation, Ollama receives a structured JSON selection schema.
The backend buffers the selection, validates its block and source tokens, and
emits the existing section events; the Hero can appear before the selection is
finished, but subsequent sections arrive after the local model completes.
Copilot and Gemini retain their existing generation format and streaming.

Copilot is a manual fallback only. To switch, stop the backend and restart with:

```sh
LLM_PROVIDER=copilot COPILOT_AUTH=cli COPILOT_MODEL=auto npm run start:mock-for-you
```

## Local Premium My Hub reconstruction adapter

The existing local server also exposes:

- `GET /api/mock/learners/{demoId}/premium-hub`: source-backed demo view model;
  never calls an AI provider.
- `POST /api/mock/learners/{demoId}/premium-hub/welcome`: one text-only operation
  through the configured provider. The prompt uses the resolved role, interests,
  goals and cleaned titles plus states of the learner's current courses and
  programs. The model writes original, concise greeting copy instead of
  selecting a canned phrase; the response is rejected if it exposes demo labels,
  completion claims, exact progress, markup or URLs.
  Returns `status: personalized` and `text`, or explicit `status: fallback`,
  `text: null` and a reason if generation is unavailable or invalid.

The adapter in `actions/mock-learner-page/premium-hub.js` and
`premium-hub-scenarios.js` reuses `getMockLearnerContext`, `loadRoleContext`,
`buildMockLearnerContext`, `deriveProgramProgress` and `projectLearnerCurriculum`.
It permits only `DEMO_USER_001`, `DEMO_USER_011`–`014`, and their four `_1` pairs.
`mocks/premium-hub.mock.json` supplies distinct fictional names and complete
four-week scenarios for all nine users. Each has six existing catalog member
courses, explicitly supplied course activity and fictional practice modules,
fictional discussions, local downloads and a sandbox demonstration state.
The adapter checks exact catalog membership/order and explicit week bindings,
rebuilds a detached learner context, and validates the bound curriculum using
the existing service. Program percentages use `course-progress-mean-v1`; supplied
week percentages must match their course records. These extra activity records
in the Premium My Hub scenarios are separate from the role-learner fixtures.
ALM roles are unknown/empty in these synthetic contexts, not derived from ExL
persona roles. The configured ALM token owner's identity is never mixed in.

The AI chooses a welcome message from exact, source-bound forms using declared
interests, goals or activity titles; arbitrary factual prose is not accepted.
This intentionally bounded approach cannot modify a name, cohort, progress,
permission or curriculum. Provider failures are logged and return a default-copy
outcome without preventing the separate data endpoint from rendering.

Discussion/resource examples are explicitly synthetic, not imported production
records. The local TXT workbooks live in the frontend. Available mock sandbox
states can open only `/drafts/premium-sandbox.html`, an unprotected exercise page;
provisioning/denied examples have no URL or access. No real sandbox is provisioned
or authorized. Production profile, discussion, resource, launch and sandbox
integrations remain unimplemented.
The original `/api/generate` and existing catalog/fixtures remain unchanged.

Run `npx jest --runInBand --runTestsByPath test/premium-hub.test.js`.

## Optional GitHub Copilot text provider

The existing Gemini provider remains the default. To use the official Copilot SDK
for backend text generation, install and sign in to the GitHub Copilot CLI using
the [official setup guide](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli)
and authenticate with `copilot login --device-code`. The CLI stores its OAuth
credential in the operating system credential store. The backend uses the SDK's
`empty` runtime mode and disables tools, filesystem access, repository
instruction/hook discovery, plugins, MCP servers, subagents, and cross-session
memory; it does not run as an autonomous coding agent.

Add these settings to the existing, ignored backend `.env` file. Do not replace
an existing `.env`; `touch` preserves its current values:

```sh
touch .env
chmod 600 .env
nano .env
```

Add:

```dotenv
LLM_PROVIDER=copilot
COPILOT_MODEL=auto
COPILOT_AUTH=cli
# COPILOT_CLI_PATH=/absolute/path/to/copilot
```

`COPILOT_CLI_PATH` is optional. In CLI-auth mode the backend strips supported
Copilot/GitHub token variables (including `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`,
`GITHUB_TOKEN`, and `GITHUB_COPILOT_API_TOKEN`) from the Copilot runtime's child
environment so they cannot override the saved CLI account; it does not delete
or alter those variables in the application process or remove saved credentials.

Discover the models currently accessible to the signed-in account without
generating content, then start the unchanged local API:

```sh
npm run copilot:models
npm run start:mock-for-you
```

The frontend continues to use `http://127.0.0.1:9081` in local development and
the existing `/api/generate` NDJSON request/response contract. Provider choice is
server-side; `scripts/api-config.js` has no browser-localStorage API-origin
override. Model availability, rate limits, and usage terms depend on the
authenticated account and selected model; no free or unlimited usage is implied.
Gemini remains available with the existing `GEMINI_API_KEY` and `GEMINI_MODEL`
settings when `LLM_PROVIDER` is unset or set to `gemini`.

This changes text generation only. The local catalog/retrieval implementation
and ALM integration are unchanged; no separate Gemini embeddings, vector
database, evaluation-judge, or image-generation integration is configured here.

`POST /api/mock-for-you` accepts `{ "personaId": "developer", "query": "" }` and
returns one JSON array: ordered `{ type: "section", index, html }` events, followed
by `{ type: "suggestions", items }`, a `{ type: "debug", timings, pipeline }`
summary, and `{ type: "done", title, usedCourses }`. This is not a streamed response.
The backend fills server-controlled HTML templates with escaped section and course data.
The frontend validates and decorates the populated markup. Suggestions are included in the
response but not shown in the UI.
Debug timing covers generation and response construction; it does not contain prompts,
API keys or learner data. The debug retrieval label refers to local keyword matching, not RAG.

Run offline validation without credentials:

```sh
npm test -- --runInBand
npm run lint
```

Unit tests cover the closed public endpoint, current-learner HTTP route, environment-only
ALM client, normalization/pagination, layout, course ordering, cohort readiness
and safe failures. They do not verify deployed Runtime configuration or call live ALM.
The configured Runtime is Node 22; offline tests run locally on Node 20.

- `CORS_ORIGIN` must be one exact approved frontend origin; missing/wildcard values grant
no browser access. Even correct CORS does not authenticate callers.
- Enrollment pagination follows same-endpoint links, merges included resources, and rejects
cycles or failed pages instead of silently returning partial context.
- Partial in-progress courses rank by highest completion first. Past sessions and completed
cohorts cannot trigger preparation mode. No "imminent" cutoff has been agreed.
- Goal change remains out of scope without an approved goal source/contract.
- Do not deploy or enable the public endpoint until a browser-safe access-control method has
been approved and configured.

## Expanded catalog (Phase 14)

[The versioned catalog](./mocks/for-you-catalog.v2.mock.json) contains exactly **300
courses and 30 learning programs**: the original 19 courses/nine programs, followed by
281 new courses and 21 new programs. The original
`scripts/for-you-catalog.json` remains available and unchanged. The clean baseline
tracks this minimized file so the legacy endpoint, generators and reference tests are
reproducible without the private capture.

The original records contain only `id`, `title`, `description` and `typeLabel`.
They have no category, delivery-format, prerequisite or program-membership fields.
All original values, blank descriptions, IDs, field presence and order are retained.
No category or course relationship is inferred for an original record.

### Provenance, version and IDs

The envelope has `schemaVersion: 1`, `catalogVersion: 2`, `demoOnly: true`,
`source: "synthetic-demo-expansion"`, a provenance notice and `baselineSha256`.
The envelope keeps preserved original metadata separate from the expanded catalog;
all original values remain unchanged.

Every new record has `source: "synthetic-demo"` and retains the exact course or
learning-program ID prefix.

- New course IDs: `course:demo-v2-<track-key>-<lesson-key>`.
- New program IDs: `learningProgram:demo-v2-<track-key>`.
- Keys are explicitly authored and stable, not random, timestamp-based or assigned
from array positions. Runtime requests never generate records or IDs.
- The original numeric IDs retain their exact prefixes and values.

The approved original subset's canonical SHA-256 is
`39850cf6820aedb72f793546525d2daf916a16bedf4d52a01082d78956cf64fa`.
[Strict validation](./actions/mock-catalog/validation.js) checks that fingerprint
without requiring the ignored source at runtime. Tests also perform deep equality
against the actual original source when it is present.

### Actual course distribution

The seven requested targets sum to 300, but 19 original courses have no category.
Assigning them one would change original records. The remaining 281 slots are
allocated proportionally using largest remainders:

| Category | Requested target | Actual |
|---|---:|---:|
| Technology | 75 | 70 |
| Business | 45 | 42 |
| Leadership | 35 | 33 |
| Data & AI | 55 | 52 |
| Design & UX | 30 | 28 |
| Marketing | 30 | 28 |
| Project Management | 30 | 28 |
| Uncategorized original records, unchanged | - | 19 |
| **Total** | ** 300** | ** 300** |

The unclassified row is reporting only; no `category` field is added to original records.

### Course and program fields

All records retain the existing required `id`, `title`, `description`, `typeLabel`
Contract. The following metadata is required for new courses, but absent original
fields are never backfilled:

| Field | New course meaning |
|---|---|
| `category`, `subcategory` | Controlled main taxonomy and explicit subject area |
| `difficulty` | Beginner, Intermediate or Advanced |
| `durationMinutes` | Positive integer estimate, not learner time |
| `skills` | Non-empty, unique subject skills; not assessed learner proficiency |
| `language` | `en` for this authored curriculum |
| `instructor` | EXL Academy Learning Team |
| `thumbnail` | Always null; no approved images or asset paths |
| `published` | True means available in this, not official/public publication or authorization |
| `deliveryFormat` | On-Demand, VILT, Instructor-Led or Blended |
| `prerequisites` | Explicit course IDs, possibly empty; validated and acyclic |
| `source` | `synthetic-demo` |

`typeLabel` continues to mean **Course** or **Learning program**, not delivery format.
New formats comprise 150 On-Demand, 54 VILT, 56 Instructor-Led and 21 Blended courses.
The 19 original courses have no explicit format and are not classified from their titles.

Instructional scopes supply consistent estimates: primer 45 minutes, foundation 60,
guided lab 90, VILT workshop 120, instructor-led clinic 90, advanced case 120 and blended
studio 180. These are curriculum estimates, not actual schedules, attendance or learning hours.

Each new program adds `category`, `courseIds`, `learningObjectives`,
`durationMinutes` and `source`. **`courseIds` is the single ordered association and
sequence**, not a second inferred membership list. All 21 new programs contain six
distinct courses, totaling 126 explicit references. Prerequisites must resolve and
occur earlier in the relevant program sequence. Estimated program duration is the
sum of those course estimates; it does not calculate learner completion.

The original nine programs remain relationship-free. No cohort dates, booking URLs,
progress, enrollment, achievements, external links or official certificates are created.

### Subject coverage

The 21 fixed curriculum tracks cover JavaScript/React; AEM/content management/AEP;
AWS/Azure/cloud/DevOps; business analysis; Excel/analytics; talent/HR/people analytics;
leadership; Workfront/proofing/collaboration; onboarding/workplace development;
python/statistics; SQL/data engineering; machine learning; UX/usability; Figma/design
systems; accessibility; marketing strategy/campaigns; Experience Cloud; Marketo/journeys;
agile/Scrum; project delivery/risk; and stakeholder management.

Coverage tests check every requested subject area for all ten existing learners.
Coverage does not create learner recommendations, goals, skills, enrollments or activity.

### Loading and API compatibility

[The existing context adapter](./actions/mock-learner-context/api.js) remains the sole
dataset loader for learner context and the composed page. It reads the v2,
strictly validates it, and supplies only its `courses` and `learningPrograms`
Collections to the existing pure context service. provenance
metadata stays on the backend; enriched record metadata is preserved.

- Phase 14 retains `{ meta, learner, activity, summary, catalog }`; Phase 15 adds the
optional `learning` evidence block documented below.
The existing complete diagnostic `catalog` now contains 300/30 records, so this
endpoint is intentionally larger. `catalogTotal` is 300/30/330. The four original
activity records remain unchanged; Phase 15 combines its separate supplement.
- The normal frontend still requests only the page endpoint. That response contains
rendered/omitted sections, **not the catalog**. Cards still select explicit learner
activity only; new catalog presence does not make an enrollment or recommendation.
- Gemini still receives only bounded profile fields and activity counts.
No catalog records, IDs, descriptions, memberships, course metadata or totals are added
to its prompt. Registry eligibility, ordering policy and the six-instance cap are unchanged.
- The legacy `/api/mock-for-you` flow intentionally retains its original import and
loading behavior. No duplicate loader was added to the learner/page pipeline.
- Invalid/missing v2 data produces the existing safe 500/503 errors, not a silent fallback
to the original catalog. The original source is not required by the expanded runtime.

### Regeneration and validation

[Fixed source data](./scripts/mock-catalog-content.js) defines every topic, outcome,
[The generator](./scripts/generate-mock-catalog.js) uses fixed instructional scopes and
program sequences; it needs no network, credentials, random numbers or generation timestamps.

```sh
npm run generate:mock-catalog
npm run check:mock-catalog
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js \
  --testNamePattern='mock-catalog\.test\.js|mock-learner-context-api\.test\.js|mock-learner-page\.test\.js'
```

Regeneration requires the unchanged original import and always writes the separate
v2 output. The CLI has no output-path override. Validation precedes writing; a temporary
sibling and atomic rename preserve the previous on failure. Original-path,
directory-alias and symbolic-link protection prevent overwriting the baseline.

`check:mock-catalog` never rewrites data. If only the ignored original file is absent,
direct source comparison is explicitly skipped; all v2 validation and the embedded
baseline fingerprint still run. Unreadable/malformed source data fails. tests
use the same explicit skip only for direct original-source comparisons.

Determinism tests compare repeated generation and committed bytes. Integration
tests cap the at 1 MiB, compact context at 512 KiB, page envelope at 64 KiB and
planner request at 16 KiB. Load/validation timings are measured separately rather than
enforced with environment-sensitive timing assertions. No search or pagination is introduced.

## Rich learner activity (Phase 15)

[The activity supplement](./mocks/learner-activity.v2.mock.json) is separate from the
[unchanged four-record baseline](./mocks/learner-activity.mock.json). Profiles and both
catalogs are unchanged. The active context/page experience now merges **77 new
enrollment snapshots**with those four originals, without duplicating their learner/LO pairs.

The supplement is `schemaVersion: 2`, `demoOnly: true`, `source: "synthetic-demo"`,
with fixed `asOf: "2026-11-30T23:59:59.000Z"` and activity start
`2026-09-01T00:00:00.000Z`. Its baseline fingerprints bind the original ten profiles,
original activity and exact Phase 14 catalog records.

### Dataset and distinct scenarios

The merged snapshots contain **71 course enrollments and 10 program enrollments**.
Supporting evidence contains 23 goals, 39 skill records, 10 assessments,
335 history events, 84 sessions, four explicit awards and two internal
completion records.

| Learner | Courses | Programs | Goals | Recorded minutes | Explicit awards |
|---|---:|---:|---:|---:|---:|
| `DEMO_USER_001` | 8 | 2 | 3 | 350 | 1 |
| `DEMO_USER_002` | 8 | 1 | 2 | 455 | 0 |
| `DEMO_USER_003` | 8 | 1 | 2 | 145 | 1 |
| `DEMO_USER_004` | 8 | 1 | 3 | 490 | 1 |
| `DEMO_USER_005` | 8 | 1 | 2 | 240 | 0 |
| `DEMO_USER_006` | 8 | 1 | 2 | 215 | 0 |
| `DEMO_USER_007` | 8 | 1 | 2 | 575 | 1 |
| `DEMO_USER_008` | 6 | 1 | 2 | unavailable | 0 |
| `DEMO_USER_009` | 7 | 1 | 3 | 275 | 0 |
| `DEMO_USER_010` | 2 | 0 | 2 | 15 | 0 |

Developer mixes its old AEM facts with explicit React work; Business adds Marketo,
analysis and Excel; Manager has completed courses but no started course; Data Scientist
has a completed Python program plus SQL work; UX and Marketing mix completion and
partial learning; Project Manager has a completed Agile sequence; HR has older limited
activity and unavailable session logs; Cloud has parallel foundations/infrastructure
work; New Joiner has only two introductory courses. Roles/interests are not rewritten.

### Enrollments, timelines and program progress

New snapshot rows retain the original fields: `learnerId`, `loId`, `state`,
`progressPercent`. The original four raw objects are kept deeply identical and first
in the merged source order.

- ENROLLED = exactly 0; no start/completion timestamp or session.
- STARTED = strictly between 0 and 100; requires start and progress-update evidence.
- COMPLETED = exactly 100; requires valid start and completion evidence.
- All references resolve to the unchanged 300/30 catalog; duplicate learner/LO pairs fail.
- Explicit catalog prerequisites must be completed before a dependent seeded course starts.

The original records had no dates. **New timeline evidence**, keyed by
learner and LO, supplies dates without editing those snapshots. Each timeline has a
stable ID, `dateEnrolled`, state-appropriate `dateStarted`, `dateCompleted` or
`dateProgressUpdated`, and a source marker. Joined context enrollments add
these date fields. These newly seeded dates are not historical ALM facts.

Nine new program enrollments use their actual catalog `courseIds` order and require
explicit course snapshots for every member; membership itself never creates enrollment.
Program percentage is the arithmetic mean of member percentages, normally rounded to
two decimals. If rounding would turn genuine partial progress into 0 or 100, preserve
the exact mean. COMPLETED requires every member complete; ENROLLED requires zero progress.
Start/completion/update times agree with the contributing course timelines.

The original `learningProgram:170593` remains ENROLLED/0. Its unknown membership is not
. In `learning.programs`, its basis is `recorded-legacy`, with null member IDs/counts.
New programs use `course-progress-mean-v1`. A completed Workfront course outside the
new Workfront program does not advance that program.

### Goals and skill evidence

Goals have stable IDs, learner IDs, titles/descriptions, `relatedLoIds`,
`targetSkillIds`, ACTIVE/COMPLETED/PAUSED status, `createdAt`, `updatedAt`, optional
`targetDate`, optional `completedAt` and provenance. COMPLETED requires all
referenced learning activities complete before the explicit goal update.
An active goal may target an unenrolled catalog item; it does not create enrollment.

Skill records have `skillId`, label and typed evidence references:

- `PROFILE_DECLARATION`: the unchanged profile's skill.
- `INTEREST`: an actual profile interest, not assessed capability.
- `GOAL`: an explicit target linked to that learner's goal.
- `COURSE_COMPLETION`: a completed course and its actual catalog skill metadata.
- `ASSESSMENT`: a matching explicit assessment record.

Completion evidence is not proficiency. Raw skill records cannot supply a proficiency
claim. Selected context derives `proficiency` only from the latest valid assessment,
or returns null. Ties use a deterministic ID order. Existing profile `skills` stay unchanged.

Assessments contain ID, learner, skill, integer score, `scoreScale: 100`, assessment date,
`assessmentSource: "fictional-practice-exercise"`, rubric ID and provenance.
The toy `demo-practice-100-v1` rubric is not a standardized or official qualification:

| Score | practice label |
|---|---|
| 0-39 | Foundation practice |
| 40-69 | Developing practice |
| 70-84 | Applied practice |
| 85-100 | Advanced practice |

An explicit score of zero is valid evidence, unlike missing assessment data.
Project Manager's eight completed courses still produce no assessed proficiency.
Data Scientist retains two separate Python assessment dates; only its latest score is
the current evidence-backed practice label.

### History, sessions and learning time

History events have stable ID, learner, type, related `entityId`, UTC `occurredAt` and
source; progress updates add a percentage and goal updates add status. The closed vocabulary is:

```text
COURSE_ENROLLED, COURSE_STARTED, COURSE_PROGRESS_UPDATED, COURSE_COMPLETED
PROGRAM_ENROLLED, PROGRAM_STARTED, PROGRAM_PROGRESS_UPDATED, PROGRAM_COMPLETED
SESSION_COMPLETED, GOAL_CREATED, GOAL_UPDATED, ASSESSMENT_RECORDED, ACHIEVEMENT_AWARDED
```

Events are the deterministic chronological projection of their explicit supporting
records, sorted by timestamp, semantic tie priority and ID. Missing, foreign, extra or
contradictory events fail validation; the runtime does not silently reconstruct broken data.

Sessions have stable ID, learner/course IDs, start/end timestamps, positive
`durationMinutes`, COMPLETED session state and provenance. A completed
session does not complete its course. Intervals must match minutes, not overlap for
the same learner, fall after course enrollment/start, and not exceed current completion/
Progress evidence. The sidecar `courseAvailability` provides explicitly
simulation availability bounds for these logs; it does not alter or claim real catalog
publication dates.

`recordedLearningMinutes` is the sum of explicit completed session minutes.
`recordedLearningHours` is that sum divided by 60, rounded to two decimals.
It is **not** course estimated duration multiplied by progress, nor an all-time
learning-hour claim. Aggregate from minutes before rounding, not from already rounded hours.

`sessionCoverage.available` explicitly distinguishes a known empty log from unavailable
logs. Available empty data yields 0 minutes/hours/count; unavailable HR logs yield null
for all three, even though a course completion is recorded. The scope is
`seeded-recorded-sessions`, bounded by the fixed simulation window.

### Explicit awards and internal certificate records

Only Developer, Manager, Data Scientist and Project Manager receive explicit seeded
awards. Every award references completed course/program evidence and a consistent award
date. Other completed learners may have no award.

Only Data Scientist and Project Manager have linked internal
`SYNTHETIC_COMPLETION_RECORD` certificate records, each with matching award ownership and
an issue date after its award. They contain no external URL, badge image, downloadable
asset, official certificate claim or provider credential.

### Context and architecture compatibility

[The existing file adapter](./actions/mock-learner-context/api.js) reads profiles,
baseline activity, expanded catalog and this supplement. There is no second loading service or new endpoint. The
[pure activity provider](./actions/mock-learner-activity/service.js) validates and merges data,
and the existing pure context service constructs the response.

Existing `meta`, `learner`, `activity`, `summary` and `catalog` fields retain their meanings.
The additive `learning` block contains version/asOf/provenance, session coverage,
program progress basis/order/counts, selected goals, skill evidence/proficiency,
assessments/rubric, history, sessions, awards/certificates and derived statistics.
No other learner's evidence is returned.

The pure context service accepts optional `learnerActivitySupplement`. Omitting it
retains baseline-only behavior, including valid empty Business history; the default
file-backed API requires the supplement and fails explicitly if missing/invalid.

Existing Cards now show the merged explicit enrollments; Columns still shows the same
five count meanings; Hero still shows unchanged profile fields. Goals, time,
assessments and awards are backend context only, **not newly implemented EDS UI**.
The page API still returns only the existing Phase 9 HTML envelope.

Gemini still receives only bounded original profile fields and updated activity counts.
No goals, event/session logs, scores, awards, certificate data or entire catalog are sent.
Planner policy, registry eligibility and the six-instance limit are unchanged.

### Generation, validation and preservation

[Fixed source definitions](./scripts/mock-learner-activity-content.js) seed roles,
explicit course snapshots, minutes, goals, scores and selected awards.
[The generator](./scripts/generate-learner-activity.js) uses fixed UTC dates, stable IDs,
no random source or current-clock generation, and no credentials/network.

```sh
npm run generate:mock-activity
npm run check:mock-activity
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js \
  --testNamePattern='mock-learner-activity\.test\.js|mock-learner-context-api\.test\.js|mock-learner-page\.test\.js'
```

The check-only mode validates references/chronology/evidence and compares bytes
to deterministic generation. The shared protected atomic writer is reused by both
generators; the original profiles/activity and both catalogs cannot be output targets.
Invalid generation does not corrupt a prior or leave a partial output.
Restart the documented backend after changing its JavaScript adapter.

## Pure learner context (Phase 3)

`actions/mock-learner-context/service.js` exports a synchronous, pure
`buildMockLearnerContext({ learnerId, learners, learnerActivity, catalog })` function.
Supply the complete already-loaded `mocks/learners.mock.json` and
`mocks/learner-activity.mock.json` envelopes, plus the complete catalog object:

```js
const { buildMockLearnerContext } = require('./actions/mock-learner-context/service')
const context = buildMockLearnerContext({
  learnerId: 'DEMO_USER_001',
  learners,
  learnerActivity,
  catalog
})
```

For the richer Phase 15 behavior, supply optional `learnerActivitySupplement` from
`mocks/learner-activity.v2.mock.json`. The baseline-only example above remains supported.

The service does not read files or environment variables, create clients, or call ALM,
gemini or other services. The local-only Phase 4 adapter below exposes its output without
changing this pure service; no Runtime action or frontend integration is added.
Its output is a detached snapshot:

| Section | Contract |
|---|---|
| `meta` | Validated `schemaVersion: 1`, `demoOnly: true`, `source: "synthetic-demo"`. |
| `learner` | The existing profile, preserving persona/job role/interests and optional skills. No assessed or earned skills are inferred. |
| `activity.enrollments` | Only this learner's source activity records, with `type: "course"` or `"learningProgram"` and the complete matching `catalogItem` added. Other explicit source fields are retained. |
| `activity.enrolledIds`, `startedIds`, `completedIds` | Exact ENROLLED, STARTED and COMPLETED state subsets, respectively. `enrolledIds` does not mean all historical enrollments. |
| `summary.courses`, `learningPrograms`, `overall` | Each has `catalogTotal`, `activityTotal`, `enrolled`, `started`, and `completed`. State counts include only explicit activity. |
| `catalog` | Complete supplied catalog, preserving records, order, blank descriptions and extra fields. |
| `learning` (optional) | Validated selected-learner Phase 15 evidence and derived statistics, present only when a supplement is supplied. |

Pure validation helpers are shared with the unchanged Phase 2 test cases. Both
envelopes, all profiles/activity, catalog uniqueness/types and every activity reference
are validated, including records for other learners. Invalid input throws an
`AssertionError` with an actionable message; it is never replaced with empty context.
An existing learner with no activity is valid when the supplied datasets are valid.
Baseline-only program snapshots remain recorded facts. With the optional rich
supplement, only explicitly related new programs use the documented course-progress
mean; legacy membership/completion is never.

Service unit tests use an in-memory catalog subset, so they run without the ignored
local catalog or credentials. Phase 2 checks retain their existing explicit skip only
for catalog-reference tests when the local file is missing; malformed/unreadable
catalogs are not skipped.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js \
  --testNamePattern='mock-learner-context\.test\.js|learner-mocks\.test\.js'
```

## Local learner-context API (Phase 4)

The existing local server now also handles:

```text
GET /api/mock/learners/:learnerId/context
```

Start or restart it with the existing command:

```sh
npm run start:mock-for-you
```

This context route needs no ALM token or Gemini key. It does not invoke generation;
the separate existing `POST /api/mock-for-you` contract and its Gemini-copy dependency
are unchanged.

```sh
curl --fail-with-body http://127.0.0.1:9081/api/mock/learners/DEMO_USER_001/context
curl --fail-with-body http://127.0.0.1:9081/api/mock/learners/DEMO_USER_002/context
curl --fail-with-body http://127.0.0.1:9081/api/mock/learners/DEMO_USER_003/context
```

[The API adapter](./actions/mock-learner-context/api.js) reads the learner profile and
activity records, expanded catalog and activity supplement on each request, then invokes
the Phase 3 builder. HTTP 200 returns its exact
`{ meta, learner, activity, summary, catalog, learning }`
Context, not another response wrapper. All ten default rich profiles now have explicit
activity; baseline-only empty history remains supported by the pure service. The
catalog remains present. Learner IDs are decoded from the URL path, never used as
filesystem paths or read from request query/body data.

| Condition | HTTP result |
|---|---|
| Valid learner and datasets | 200, complete context |
| Unknown well-formed learner ID | 404, `{ "error": "Unknown learner ID." }` |
| Invalid learner ID or URL encoding | 400, safe JSON error |
| Missing or unreadable profile/activity/supplement/catalog file | 503, safe dataset-specific JSON error |
| Malformed JSON, invalid /catalog data or broken references | 500, safe JSON error |
| Non-GET method | 405; OPTIONS returns 204 preflight |
| Disallowed Host or Origin | 403 before data loading |

Responses retain `Cache-Control: no-store`, JSON content type and existing origin
policy. Context preflight advertises only GET/OPTIONS. The server still binds exclusively
to `127.0.0.1`; no new server, authentication flow, public Runtime action or live API
provider is introduced. Loopback is not authentication or isolation from other users
on the same machine: keep this on a trusted development host.

Server errors log only safe failure categories. Responses never include assertion
details, stack traces, filesystem paths or upstream content. Missing data is never
replaced with an empty successful context.

API unit tests inject a synchronous reader with controlled in-memory datasets and do
not require the ignored local catalog. Phase 2 and missing-catalog
test behavior remain unchanged.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js \
  --testNamePattern='mock-learner-context-api\.test\.js|mock-learner-context\.test\.js|learner-mocks\.test\.js|mock-for-you\.test\.js|compose-plan\.test\.js'
```

## Backend-owned defaults and two-plus-five page integration

[The Handover](../exl-academy/docs/exl-academy-demo-handover.md#source-exl-academy-demo-handover)
documents the My Hub pipeline. The backend inserts the ordered
`defaultPlan.blocks`: `personalized-hero-carousel`, then `suggested-cohorts`,
through the existing semantic/JSON/escaped-HTML pipeline. Both are renderable,
non-repeatable and never planner-eligible.

Suggested Cohorts selects upcoming and in-progress records from the ten existing
validated cohort details, in source order, for every learner.
The current result contains eight records; two completed cohorts are excluded without
changing the source catalog. Completed suggestions are rejected by semantic and JSON
validation. The frontend also excludes completed records before building cards or
filter chips, including when displaying an older valid response during rollout.
It is explicitly a catalog suggestion list,
not personalized recommendations or enrollment evidence. Cards preserve source
title, description, category, duration and status, linking only to `/cohort/{id}`.
Empty data renders an explicit empty carousel; unavailable or invalid data fails
explicitly. The block does not make a separate `/catalog` request or add ratings,
images, bookmarks or enrollment state. See [the block registry](actions/eds-block-registry/registry.js).

Hero cards use exact selected STARTED courses, independently validated open-program
summaries and explicit-award fallback, in the approved deterministic source order.
The Hero introduces no additional learner-context or catalog source, imagery, action
resolver or qualification. All qualifying cards are retained rather than capped to
the current maximum of 3.

`planMyHubBlocks` selects only currently available non-default optional names, at most
five, preserving order/repeatability and source gates. Zero available optional names
permits an explicit defaults-only page without a provider call; provider failure is not
converted into that state. `planEdsBlocks` retains its legacy one-to-six behavior.

The existing page endpoint returns version 3 metadata, `defaultPlan`,
`optionalPlan`, `sections` and `omittedSections`. Final indexes 0 and 1 belong to
the defaults; provider position `i` maps to final index `i+2`. Defaults cannot be
missing, duplicated, reordered or omitted. All final occurrences fit seven, while
AI retains five slots and the general legacy planner retains its six-slot limit.
The coordinated frontend rejects old page envelopes rather than silently repairing them.

Current registry totals are 19 descriptors, 12 renderable names and 11 statically
planner-eligible names. The old eleven block contracts/models remain unchanged;
only the new backend-owned Hero has a runtime-only authoring distinction.
Official shell access/capture limits are recorded separately; no shell workaround,
new ALM/provider source, Course Outline/Gallery/Discovery or Phase 26 is included.

## Dynamic Gemini block personalization (Phase 18 history)

The Phase 18 planner supersedes the historical three-candidate planner policy below.
All eleven implemented names are
statically approved, but each request sends Gemini only blocks whose existing backend
handlers validate as ready for that learner. Spotlight and Recommendations remain
unavailable without approved sources. Empty/blocked/invalid candidates are never
offered to the model. Developer's multiple programs require an explicit internal choice.

Gemini still selects names/order only, now from bounded profile/count signals plus
goal themes, skill capability and a supplied activity date. No catalog, activity dump,
iDs, HTML or credentials are sent. The existing one-to-six-instance response contract,
repeatability, backend-owned content, API envelope, strict EDS frontend and opt-in
gating remain unchanged. The original profiles/catalog/activity and Phase 17 rendering
contracts are preserved. No feature/recommendation engine or public selection API is added.

## Backend integration for new learning blocks (Phase 17 history)

Phase 17 maps all eight Phase 16 blocks to the existing selected context, semantic handlers, validated JSON,
four-cell raw EDS rendering and strict frontend parsing. No, Phase 15 calculation,
planner instruction/schema, live ALM route or six-instance policy changes.

The registry now contains 18 descriptors. `getRenderableBlocks()` covers the original
three plus the eight new implemented components. `getPlannerEligibleBlocks()` still
returns **only Cards, Columns and Hero**, with the original descriptors unchanged.
The eight new descriptors report implemented rendering stages but remain planner-ineligible.
Rendering readiness is not recommendation/feature availability or access authorization.

The orchestrator/populator/renderer use a separate validated internal rendering-plan
path. Existing composition dependency injection can exercise new contracts; the ordinary
page route still obtains its plan from the unchanged Gemini service. There is **no**
Query/body API for arbitrary block names.

Learning Spotlight and Recommended Learning require explicit approved upstream selections
and otherwise produce blocked omissions. Stats preserves null active-program/unknown
time values. Multiple program enrollments require an explicit internal program choice;
legacy null membership is not guessed. Only explicit awards/certificates render;
no certificate download source exists.

The frontend opt-in parser accepts the eleven renderable names through strict structural
checks and safe reconstruction. Its retained assets include local block JS/CSS and the
shared learning stylesheet before the shell. Normal My Hub and the Phase 16 laboratory
retain their prior behavior. The full guide documents source availability, exact typed
JSON, fact labels, safety rules, controlled test plans and Phase 18 approval gates.

The original Phase 5-10 descriptions below document their initial contracts. Where they
describe eligible-only downstream coverage or the original text-only parser inventory,
this Phase 17 extension applies; their original three-block data/output behavior remains.

## EDS block registry (Phase 5)

[The Block registry](./actions/eds-block-registry/registry.js) defines the backend
inventory and planner eligibility.

[The registry](./actions/eds-block-registry/registry.js) is the backend inventory of
verified existing EXL block capabilities for future composition. It is a pure module:
No filesystem, environment, ALM, Gemini, learner- or catalog dependencies.
It does not create a planner, data handler, runtime content schema, renderer or API.

Descriptors have a consistent metadata contract:

| Property | Meaning |
|---|---|
| `name` | Exact existing block name, not an alias or a class list |
| `category` | `content`, `layout`, `personalized` or `shell` |
| `description` | Existing block responsibility |
| `plannerEligible` | Initial selection candidate with understood frontend/authoring behavior; not proof of backend rendering readiness |
| `eligibilityReason` | Explanation of eligibility or exclusion |
| `repeatable` | Initial independent-instance policy; block-scoped standard/fragment loading permits multiple containers, while shell and current ID-keyed personalized blocks are singletons |
| `renderingMode` | `existing-decorator`, `css-driven` or `specialized-loading` |
| `dataRequirements` | Descriptions of known existing inputs, not a proposed runtime JSON schema |
| `domContract` | Source-derived row/cell interpretation, existing behavior and presentation variations |
| `authoringContractStatus` | `modeled`, `registration-only` or `global-shell` |
| `renderingReadiness` | Existing frontend state; runtime data contract, data handler and HTML renderer are `pending` or `out-of-scope`, with explicit missing work |
| `sourcePaths` | Backend-root-relative frontend directory, JS, CSS and authoring definition; header/footer have no local definition and use `null` |

Cards, Columns and Hero are the only initial candidates. Cards transforms rows into
list items with optional picture/rich-text cells. Columns requires a first row and
derives `columns-N-cols` from its element cells, not from a fixed two-cell rule. Hero
has an empty JavaScript module and CSS-driven behavior; its image/imageAlt/text
authoring fields do not imply a JavaScript row parser.

All four personalized `pl-*` blocks remain excluded: their decorators discard
authored content and use currently disabled ALM-related helpers. Their empty authoring
model arrays are registrations, not populated runtime schemas. Dedicated
contracts and frontend/data/rendering implementations are still required.
Header/footer stay under global page-shell ownership and must never be selected,
reordered, duplicated or removed by personalized planning. Fragment remains excluded
because referenced fragment fetching and recursive decoration are a specialized
loading path without approved initial composition rules.

An authoring definition is not a backend runtime contract or HTML converter.
Existing section metadata and wrappers remain frontend/framework-owned. No Arco
blocks, coffee-product tokens or product-specific content contracts are registered.

```js
const {
  getBlockRegistry, getBlockByName, getPlannerEligibleBlocks
} = require('./actions/eds-block-registry/registry')

const inventory = getBlockRegistry()
const candidates = getPlannerEligibleBlocks()
const names = candidates.map(block => block.name)
// names: ['cards', 'columns', 'hero']
const unknown = getBlockByName('not-an-exl-block')
// unknown: undefined
```

Accessors return defensive deep copies in stable inventory order. Lookup is exact:
Case/whitespace/class-list aliases are not normalized; invalid types or blank lookup
strings throw. `validateBlockRegistry()` checks descriptor structure, categories,
unique names, source-path roles, current readiness and protected exclusions, failing
clearly instead of discarding entries. Filesystem existence is checked only in tests.

Registry tests need no catalog, learner profiles, credentials, network or HTTP listener.
With the sibling frontend checkout present, all source paths and authoring statuses
are checked against actual files. In backend-only CI, only the source-existence group
is explicitly skipped when the entire frontend checkout is absent; schema, policy,
lookup and immutability checks always run. Missing paths in a present frontend fail.

Future phases must consume the validated inventory and eligible subset, then implement
and validate the missing data/rendering contracts separately. No Gemini planning or
rendering is implemented by this phase.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js --testNamePattern='eds-block-registry\.test\.js'
```

## Gemini EDS block planner (Phase 6)

[The planner](./actions/eds-block-planner/service.js) exports
`planEdsBlocks({ learnerContext })`, consuming an already-built Phase 3
context. It returns only validated block names in display order:

```js
const { planEdsBlocks } = require('./actions/eds-block-planner/service')
const plan = await planEdsBlocks({ learnerContext })
// Example, not a fixed layout: { schemaVersion: 1, blocks: ['columns', 'cards'] }
```

No planner route, frontend integration, data orchestration, course selection or EDS
HTML rendering is added. Registry eligibility/readiness and Phases 2-5 remain unchanged.
Hero is neither mandatory nor required to appear first; not every eligible block must
appear. All names come from `getPlannerEligibleBlocks()`, never a second planner list.

Only these signals enter the request: validated markers, `personaId`,
`jobRole`, interests, optional skills renamed `simulatedSkills`, and
`activityTotal`/`enrolled`/`started`/`completed` counts for courses, learning programs
and overall activity. Counts are read from the normalized summary and validated for
consistency, not recalculated from raw activities. Learner IDs, catalog records,
learning-object IDs, percentages, raw enrollments, credentials, internal fields and
filesystem/source paths are not serialized.

Persona text is limited to 64 characters; job role and each interest/skill to 120.
Interest/skill arrays allow at most 20 entries. Oversized/malformed values and text
containing recognizable identifiers, URL/path or credential markers are rejected,
not truncated or silently corrected. Learner signals are serialized as a JSON data
object in the user message. Fixed system instructions and the machine-controlled
eligible descriptors are separate and state that learner values are untrusted data,
never instructions. Backend validation is the enforcement boundary even if a model
ignores these instructions.

The existing REST transport/configuration is extracted into
[The shared Gemini client](./actions/shared/gemini.js), reused by the planner and
generic-copy. The optional Copilot provider is selected separately through
`LLM_PROVIDER`; the existing Gemini configuration remains supported. Existing
`GEMINI_API_KEY`/`GEMINI_MODEL` names, default model, request timeout, bounded 503
retry policy and safe provider errors are retained. The generic-copy prompt, payload,
content validation, recommendation matching and endpoint contract are unchanged.
Planner requests additionally use JSON MIME mode and a registry-derived REST
`responseSchema`; model support/availability is not established by tests.
No real learner data may be supplied.

[Pure plan validation](./actions/eds-block-planner/validation.js) accepts JSON text,
limited to 4096 characters, and returns this exact contract:

```json
{ "schemaVersion": 1, "blocks": ["cards", "hero"] }
```

Only `schemaVersion` and `blocks` are permitted; version must equal 1 and blocks must
be a nonempty string array of **at most 6 instances**, as approved for this phase.
Names must match the registry exactly and remain eligible. Repeated names are allowed
only when their registry descriptor is repeatable and the six-instance limit is met.
Order is preserved without dropping, replacing or rearranging values. Invalid output
throws `EdsPlanValidationError` (`EDS_PLAN_INVALID`), never a fallback layout.
Invalid signals, invalid registry inventory, client initialization and
request failures are explicit safe errors; provider configuration/rate-limit/model
errors retain the shared transport's sanitized messages.

Automated tests inject a client factory, with additional REST transport
checks. No live credentials, external requests, ALM access or HTTP listener are
needed, and no live-model verification is implied.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js \
  --testNamePattern='eds-block-planner\.test\.js|eds-block-plan-validation\.test\.js'
```

## Semantic block data orchestration (Phase 7)

[The orchestrator](./actions/eds-block-orchestrator/service.js) exports a synchronous,
pure `buildEdsBlockData({ learnerContext, blockPlan })` function. Supply the existing
phase 3 context and a Phase 6 `{ schemaVersion: 1, blocks: [...] }` plan. It validates
the context, reuses the pure Phase 6 plan validator, checks Phase 5 eligibility and
complete handler coverage, executes each occurrence, and validates each semantic result.
It never builds a learner context, calls Gemini/ALM, reads files or creates an endpoint.

```js
const { buildEdsBlockData } = require('./actions/eds-block-orchestrator/service')
const result = buildEdsBlockData({
  learnerContext,
  blockPlan: { schemaVersion: 1, blocks: ['cards', 'hero', 'columns', 'cards'] }
})
```

[The handler module](./actions/eds-block-orchestrator/handlers.js) provides
`buildCardsData`, `buildColumnsData`, `buildHeroData`, and `getBlockDataHandlers()`.
Handlers receive `{ learnerContext }` and return semantic data, not EDS authoring
fields or rows/cells. The internal function map is frozen; its accessor returns a
copy. This map records implementation coverage, not eligibility: every key must be
registry-eligible, and every eligible block must have a function, even if not selected.
Newly eligible blocks without handlers fail explicitly instead of being ignored.

| Handler | Semantic data | Empty/unavailable behavior |
|---|---|---|
| Cards | `items[]` with source `loId`, title, optional description, type, state and exact progressPercent; only joined learner activity | No activity: `empty`, `no_learner_activity`, `{ items: [] }`; unavailable activity/joins: `blocked` |
| Columns | `courses`, `learningPrograms`, `overall`, each preserving catalogTotal/activityTotal/enrolled/started/completed | Valid zero history remains `ready` with zero counts; unavailable summary: `blocked` |
| Hero | Existing personaId/jobRole/interests and optional skills labelled Skills | Valid profile: `ready`; unavailable/incomplete profile: `blocked`; no greeting, learner name, goals, achievements, recommendations, images or CTAs |

Hero's local JavaScript file is empty and the authoring model has no mandatory image
flag or image-enforcing decorator. The handler therefore does not invent an image
requirement or URL. Image selection, heading/background contrast and final presentation
remain future rendering decisions, not proof that any arbitrary Hero HTML is ready.

Common result contracts:

```json
{ "status": "ready", "data": {} }
```

```json
{ "status": "empty", "reason": "no_learner_activity", "data": { "items": [] } }
```

```json
{ "status": "blocked", "reason": "required_source_unavailable", "data": null }
```

The ready example's data is illustrative; actual fields are block-specific and
validated against source. Empty/blocked require machine-readable reason codes.
Only Cards has an empty semantic result in the current contract; zero-count Columns
still has meaningful data. Blocked results report unavailable required sources or
capabilities, not successful ready data. Standalone handlers expose unavailable-source
diagnostics; the orchestrator first rejects malformed/incomplete Phase 3 contexts.

Output contains `schemaVersion: 1`, source-derived `demoOnly`/`source` markers, and an
ordered `sections[]` array. Each entry is `{ block, status, data, reason? }`.
Every planned occurrence is retained, including repetitions and empty/blocked results.
Handler inputs and returned occurrences are detached copies; no source data is mutated.
Catalog joins, exact state-ID lists, numeric summaries and per-handler output fields
must agree. Invalid inputs, missing handlers, unsupported result fields, fabricated
metadata and handler failures throw explicit `EdsBlockDataError` errors; invalid plans
also retain Phase 6 validation errors. No partial success or fallback data is returned.

Blank descriptions are preserved. The Phase 3 catalog contract requires description
strings, so removing required canonical fields is invalid context, not a reason to
silently correct the catalog. No course/program membership, aggregated program
completion, recommendations, URLs or image metadata are inferred.

As approved for Phase 7, the Phase 5 registry and its initial readiness metadata remain
unchanged. The new handler map/results describe current semantic-handler availability
separately; registry `pending` flags are not used as runtime handler availability checks.
Phase 7 does not populate EDS JSON or render HTML. Phase 8 below adds structured JSON
population while retaining every empty/blocked occurrence; Phase 9 separately renders
raw EDS HTML and records explicit omissions. Neither service is wired into an endpoint.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js --testNamePattern='eds-block-orchestrator\.test\.js'
```

## Block-specific EDS JSON population (Phase 8)

[The population service](./actions/eds-block-populator/service.js) exports synchronous
`populateEdsBlockJson({ blockData })`, accepting the complete Phase 7 output. It validates
[The service validates the semantic envelope and uses dedicated population functions](./actions/eds-block-populator/populators.js)
for Cards, Columns and Hero. It never calls the planner, constructs learner context,
selects more data, reads files, creates routes or generates HTML.

```js
const { populateEdsBlockJson } = require('./actions/eds-block-populator/service')
const populated = populateEdsBlockJson({ blockData })
```

Output retains `schemaVersion: 1`, `demoOnly: true`, `source: "synthetic-demo"`, and
ordered `sections`. Ready entries are `{ block, status: "ready", blockJson }`.
Empty Cards retains its original reason and `{ rows: [] }`: the existing Cards decorator
accepts an empty block and produces an empty list. Blocked entries contain only block,
status and the original reason, with no `blockJson`. No occurrence is dropped,
renumbered or merged; array position preserves identity/order for repeated names.

This is a new, versioned backend render-input JSON contract, **not** the Universal
editor `_*.json` authoring metadata and not an existing browser JSON consumer:

| Block | `blockJson` structure and verified source mapping |
|---|---|
| Cards | `rows[]`, one per semantic item, each with one body `cells[]` entry containing `content[]`: H3 title, optional description paragraph, then labeled facts. This maps to the decorator's row-to-list-item/cell behavior. There is no image cell or link. |
| Columns | Exactly one row with three cells for course, learning-program and overall activity. Each cell contains an H3 and five labeled numeric counts. The decorator derives the count from first-row cells; two columns is only an authoring default. |
| Hero | `text[]` with a profile job-role H2 and labeled persona/interests/optional facts. Its JS file is empty; no row parser or required image exists. Image/imageAlt/CTA fields are omitted. H2 avoids image-oriented white H1 styling without a supplied background. |

Content is restricted to `{ type: "heading", level, text }`,
`{ type: "paragraph", text }`, or
`{ type: "facts", entries: [{ label, value }] }`. These are Phase 8 encoding types,
not imported Arco tokens or new frontend capabilities. A fact value is source text,
a finite number, or a source text array. Numbers and array boundaries remain intact.
Phase 9 must translate facts to ordinary rich text and escape all text; no HTML string,
CSS class, JavaScript or DOM node is created here.

Cards preserves loId/type/state/progress as explicitly approved labeled text facts.
The standard Cards decorator has no native enrollment logic, interactive progress bar,
badge or deep link: none is claimed or added. Blank descriptions retain an empty
paragraph's text value; only an absent optional description omits the paragraph.
Hero includes no greeting, learner name, goal, achievement or activity claim.

[Strict validation](./actions/eds-block-populator/validation.js) checks the semantic
status/data shape, markers, exact eligible names and Phase 6 six-instance/
Repeatability rules. It rejects unexpected fields, sparse arrays, mismatched card ID
prefixes/types, invalid states/progress, inconsistent summary counts, markup and URL
values. Ready JSON is validated per block for exact row/cell/content counts, labels,
types and source values. Empty/blocked statuses and reasons must match their input.
Invalid data fails with `EdsBlockJsonError`, not stripping, truncation, filler or
partial success. Catalog provenance is already validated by Phase 7; Phase 8 has no
catalog input and cannot independently re-establish that provenance.

The population map records implementation coverage only; Phase 5 remains the
eligibility authority. Every eligible block must have a population function, and no
excluded block may enter the map. Earlier phase implementations and frontend
jS/CSS/authoring definitions are unchanged. Rendering and omission policy are handled
only by the separate Phase 9 service below.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js --testNamePattern='eds-block-populator\.test\.js'
```

## JSON-to-raw-EDS HTML rendering (Phase 9)

[The renderer](./actions/eds-html-renderer/service.js) exports synchronous
`renderEdsSections({ populatedBlocks })`. Pass only the complete Phase 8 envelope;
it does not rebuild learner context, run planning/population, select courses, read files,
look up assets or call ALM/Gemini. No API, frontend consumption or streaming is added.

```js
const { renderEdsSections } = require('./actions/eds-html-renderer/service')
const rendered = renderEdsSections({ populatedBlocks })
```

Output preserves `schemaVersion: 1`, `demoOnly: true` and `source: "synthetic-demo"`:

- `sections[]`: `{ planIndex, block, html }` for ready occurrences only.
- `omittedSections[]`: `{ planIndex, block, status, reason }` for empty/blocked occurrences.

`planIndex` is the original Phase 8 array position, never a new sequential rendering
index. Each list preserves original relative order; repeated blocks remain independent
occurrences. Empty Cards is not rendered as an empty visual list. Every empty/blocked
reason is retained. If everything is omitted, `sections` is empty with complete omission
records, not a fallback page or an error.

[Dedicated block templates](./actions/eds-html-renderer/renderers.js) use this raw
nesting: outer unadorned section div, direct block div with exactly its registered
class, direct row divs, then direct cell divs. Cards has one text-only body cell per
learning object; Columns has one three-cell summary row; Hero places its profile-only
text in one content row/cell. H3/H2, paragraph and facts content becomes fixed heading
tags, p tags, and one p per fact with a strong label. All values remain ordinary text:
No images, links, progress bars, badges, custom classes/attributes, shell or main wrapper.

Cards raw rows will become list items/card-body cells through the existing decorator.
Columns will add `columns-3-cols` after inspecting its first row; this class is not
pre-emitted. Hero's JavaScript remains empty and CSS-driven; its H2 avoids the special
white H1 treatment, and no image or CTA is required. The EDS framework later creates
section/wrapper/container classes and block loading attributes. Do not confuse raw
renderer HTML with that final decorated DOM.

[Text escaping](./actions/eds-html-renderer/escape.js) independently handles ampersands,
angle brackets, double quotes and apostrophes. It accepts only text/finite numbers;
fact arrays are escaped element by element and displayed comma-separated, including
an empty display for an empty source array. Existing entity-like text is escaped again
as literal text, never decoded into markup. Tag names and block classes are fixed
template constants, not derived from user text.

An approved additive Phase 8 integration entry point, `validatePopulatedBlocks()`, now
validates standalone populated JSON using its existing block-specific rules, without
requiring the original Phase 7 data. Existing source-relative validation and population
contracts/tests are unchanged. Catalog provenance is still established upstream, not
re-inferred from rendered text.

[HTML validation](./actions/eds-html-renderer/validation.js) checks exact
envelopes, source indexes/statuses/reasons, nesting and child counts, and decoded text
equality against the validated JSON. Its closed grammar accepts only div, h2, h3, p,
strong and the one exact static block class; unsupported tags/attributes, malformed
nesting, unknown entities, unescaped special characters and added/changed text fail.
No parser/DOM dependency was installed: this is strict template validation, not an
HTML5 parser or sanitizer for arbitrary HTML. Generated HTML is never executed in tests.

Backend tests validate exact independent structure and source values. The actual
frontend decorators/framework are browser-only and no backend DOM utility is installed;
browser/decorated-DOM and visual compatibility are not established by Phase 9 tests.
The separate Phase 10 integration below parses/validates the response, uses existing
EDS registration and preloaded local decorators, and retains global shell ownership.

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js --testNamePattern='eds-html-renderer\.test\.js'
```

## Local personalized EDS page integration (Phase 10)

Phase 25 updates this existing route as described above; the original downstream
stage contracts remain independently compatible.

[The composition service](./actions/mock-learner-page/service.js) exports
`buildMockLearnerPage({ learnerId, query?, dependencies? })`. It directly invokes:

1. The existing context adapter: load profile/baseline activity/catalog/supplement JSON and build the pure context.
2. Route-isolated `planMyHubBlocks({ learnerContext, query })`, with at most five non-Hero names.
3. Phase 7 `buildEdsBlockData({ learnerContext, blockPlan })` over the mandatory-first complete rendering plan.
4. Phase 8 `populateEdsBlockJson({ blockData })`.
5. Phase 9 `renderEdsSections({ populatedBlocks })`.

The return value is the deliberate version 2 page envelope, including the separate
version 1 optional plan. Standalone Phase 9 rendering still returns its original
version 1 envelope. There are no internal HTTP requests, live ALM providers or fallback
plans. Hero selection follows the documented approved source policy. Server-side tests can inject
`loadContext`, `plan`, `buildData`, `populate` and `render`; normal requests use the real
existing services and shared Gemini integration.

[The page API adapter](./actions/mock-learner-page/api.js) is exposed only through the
existing loopback server:

```text
GET /api/mock/learners/:learnerId/page
POST /api/mock/learners/:learnerId/page
```

The browser explicitly POSTs `{"query":"Recommend relevant learning content and next steps for this learner based on the available learning context.","pageContextHistory":{"schemaVersion":1,"pages":[]}}`
After the user selects Generate For You. Both fields are optional; GET and omitted or
blank queries use the existing default. Explicit nonblank queries are trimmed to at
most 500 characters, with identifiers, URLs, paths and credential markers rejected
under the same privacy rule as planner signals. Malformed JSON, unexpected fields
and invalid histories are rejected; the request body limit is 4096 bytes. The browser
does not supply learner records. The query expresses learning intent, while
independently resolved signals describe the learner. Browser history is
untrusted recent-interest evidence, not proof of enrollment or completion. The
registry, schema and output validation remain authoritative. There is no speculative
or hover-triggered generation.
Diagnostics identify only whether the query was validated or defaulted; they do not
log the query text or learner information. This fixed generic request does not justify
a new intent classifier: existing availability and deterministic source rules remain
unchanged, while the query informs the model's selection among eligible blocks.

`page-context.js`(actions/mock-learner-page/page-context.js) accepts schema version 1
with at most five ordered pages. It admits only the currently implemented `/for-you`,
`/learning-blocks` and `/course-outline-preview` routes, their corresponding page
types, a matching allowlisted visible preview title, canonical timestamps within 90
days (with five minutes future skew), and `browser-observed` provenance. The planner
projection removes paths and includes only type, optional title, timestamp and source.
No current tracked route has a verified catalog entity mapping, so no enrichment is
performed. The example cohort/course/program routes are not implemented or activated;
their integration requires a verified same-origin page runtime and approved data source.
No raw history, page text or learner information is logged.

```sh
npm run start:mock-for-you
curl --fail-with-body http://127.0.0.1:9081/api/mock/learners/DEMO_USER_001/page
```

Use the configured server-only text provider for this request. With the default
Gemini provider, `GEMINI_API_KEY` and optional `GEMINI_MODEL` are required; with
Copilot, use the `LLM_PROVIDER`, `COPILOT_MODEL`, and `COPILOT_AUTH` settings above.
No ALM credential is required. The versioned expanded catalog and both learner profiles must
be present and valid. This command makes a real Gemini planning request when invoked;
automated tests it and do not establish live model availability.

| Condition | Page endpoint result |
|---|---|
| Successful composition | 200 with version 2 `{ schemaVersion, demoOnly, source, optionalPlan, sections, omittedSections }` |
| Unknown/invalid learner | Existing safe context 404/400 |
| Invalid query, JSON or unexpected fields | 400; oversized body 413; non-JSON content type 415 |
| Missing/unreadable local data | Existing safe context 503 |
| Malformed/invalid local data | Existing safe context 500 |
| Missing Gemini configuration or unavailable client/provider | 503 or safe upstream 502; rate limit is 429 |
| Invalid planner output | 502, no successful/fallback page |
| Orchestration/population/rendering failure | 500, safe stage-specific error |
| Unsupported method | 405; approved OPTIONS is 204 |
| Disallowed Host/Origin | 403 before composition |

JSON errors never include stacks, keys, filesystem paths or raw provider diagnostics.
Response no-store headers, `127.0.0.1` binding and existing Host/Origin checks are
preserved. Neither the context route nor `/api/mock-for-you` changes its contract.
No Runtime action is added, and public ALM compose-plan remains closed.

### Frontend

From the sibling frontend repository, use the existing AEM CLI:

```sh
aem up --no-open --no-stop-other --html-folder drafts --html-mount /
```

Open `http://localhost:3000/for-you?mockLearnerPage=1&learner=DEMO_USER_001`
and select **Generate For You**. The roster has `DEMO_USER_001` through
`DEMO_USER_010`; there is no automatic profile selection or page generation. See the
[Complete roles/interests table and URLs](../exl-academy/README.md#local-eds-page-phase-10).
All ten profiles and all four baseline activity records remain unchanged. The Phase 15
supplement explicitly adds rich activity for all ten; optional profile skills are still
not inferred or replaced by assessment-derived values.

The ID can instead be supplied as `&learner=DEMO_USER_004`. Omitting `learner`, or
using an empty, malformed or unknown ID, is an error when generation is requested,
never a fallback. Repeated learner parameters retain first-occurrence behavior. The
controller does not rewrite unrelated parameters, the feature flag or fragment.
The UI identifies all profiles/progress as /; a URL-selected ID is
not authentication, authorization or proof of identity.
The existing `mockForYou=1` custom retains precedence if both flags are supplied.
Without the new flag or on a nonlocal hostname, the new integration is not initialized.

Both existing context and page endpoints accept all ten IDs. The context
service validates the ID format and requires an exact match in the validated profile
roster: a matching format alone is not allowed. Dataset paths are fixed and never
derived from the learner ID. Response envelopes, summary calculations, Gemini policy
and Phases 6-9 contracts are unchanged.

The frontend requests only the page route, not a second context request. It validates
the rendering envelope, original plan indexes/omissions, exact supported names, and
inertly parsed raw div/row/cell/text-only HTML. It reconstructs only permitted nodes
and class values. Every ready occurrence, including repetitions, is separately
registered/decorated before insertion; empty/blocked occurrences create no filler.

All supported local block JS/CSS assets are resolved from the integration module's captured
local URL and loaded before remote header/footer loading. The application then retains
the actual decorators for later learner changes. `decorateMain` registers sections/
Blocks; the adapter invokes those preloaded default decorators exactly once, marks
successful blocks loaded, and calls the existing `loadSection` to manage section
readiness. It deliberately does not use mutable-code-base `loadBlock` for late
selections. No global code-base mutation, framework change, block reimplementation
or header/footer modification is introduced.

Loading clears old learner sections, cancels the previous browser request and ignores
stale generation/decoration results. One controller is mounted per main element.
Errors show a safe message and retry; all-omitted results show a truthful plain empty
state. The global shell remains outside the replaced main content. Browser cancellation
does not cancel an already-running backend Gemini request; existing provider timeouts
and bounded retries still apply.

Expected content depends on Gemini's valid selected subset/order, not a fixed layout:
Cards shows only the selected learner's explicitly merged course/program snapshots;
the original Developer/Manager records are retained. The supplement now gives every
default learner activity, while baseline-only empty history and `no_learner_activity`
Omissions remain valid. Columns preserves the existing activity-state and catalog count
meanings; Hero contains unchanged profile text only when selected. Rich evidence is not
silently added to existing EDS content contracts.

Focused tests run without credentials or listeners:

```sh
./node_modules/.bin/jest --runInBand --runTestsByPath test/poc.test.js --testNamePattern='mock-learner-page\.test\.js'
# In the frontend repository:
npm test
```

Browser verification can use intercepted API responses and locally served remote-shell
local EDS modules/CSS, without a listener or live Gemini. That is distinct from live
HTTP/provider/remote-shell acceptance. Shared EXL shell modules normally require network
access independently of this local learning API.

## Setup

### Manual-token ALM setup

Use Node.js 20 or newer. From this backend directory, create a local `.env` file with
placeholder values replaced locally only:

```dotenv
ALM_API_BASE_URL=https://learningmanager.adobe.com/primeapi/v2
ALM_ACCESS_TOKEN=<manually-supplied-alm-access-token>
PL_LOCAL_PORT=9080
```

`.env*` files are excluded by `.gitignore`. Do not put this token in frontend configuration,
browser storage, request parameters, source code, screenshots, logs or shell commands.
The old `PL_API_KEY` / `PL_API_BASE` action parameters are no longer supported.

```sh
npm run start:alm
```

The backend binds only to `127.0.0.1`; there is no public-host option.

```sh
curl --fail-with-body http://127.0.0.1:9080/api/current-learner
```

Every current-learner request validates the token using `GET /user` with
`Accept: application/vnd.api+json` and `Content-Type: application/vnd.api+json`.
The response contains only the returned learner ID/name/roles, account ID/name, and
`dataScope: "configured-alm-learner"`. Learner ID, account ID and a valid roles array are
required; incomplete identity responses fail explicitly. Optional names are `null` when
ALM does not supply them.
Frontend-supplied learner IDs and tokens are ignored. Subsequent helper operations use the
token-associated identity; badges/skills never accept a caller-selected learner ID.
Responses use `Cache-Control: private, no-store`.

The shared helper also exposes read-only `getRecommendationPreferences()`, scoped to the
learner returned by `/user`: `GET /users/{U}/recommendationPreferences`. Its
`data.attributes.products` and `data.attributes.roles` describe product/role preferences
usable as interest signals. Recommendation roles are not the permission roles from
`/user`. This does not depend on the original EXL profile API and does not change the
existing learner-context or My Hub contracts. An empty enrollment/skill response means
no learning history was returned, not that progress or cohort readiness can be inferred.

### Read-only catalog verification

```sh
npm run check:catalog
```

This command uses only the configured token, never original EXL authentication or origins.
It enumerates `/catalogs` through same-endpoint `links.next` (bounded to 100 pages), then
samples `/learningObjects` with `filter.loTypes=course`, two pages of ten items each.
It checks up to ten returned catalog IDs, or only `ALM_PUBLIC_CATALOG_ID` when configured,
using `filter.catalogIds`, and verifies selected `/learningObjects/{fullLoId}` details.
No RAG index, enrollment or other mutation is created.

The report includes fetched counts, title/description availability, locale, duration,
tags, product metadata and included skill/instance resource types. Description text,
resource/download URLs, tokens and raw upstream errors are not logged or saved.
`meta.complete: false` explicitly means the course result is a bounded sample, not the
entire catalog. A failed page throws instead of becoming an empty successful result.
Pagination rejects cycles, foreign hosts/protocols, credentials, fragments, endpoint
changes and catalog/filter changes; cursor-only links retain the original filters.
HTTP 429 stops requests without automatic retries.

Catalog visibility reflects this token's permissions, including any administrator roles;
it does not establish general learner enrollment eligibility or approval to send catalog
text to an external model. Before RAG ingestion, choose the approved catalog IDs explicitly,
review description coverage/quality and define how missing descriptions are handled.
The verification command does not select or persist a production/public catalog for you.

| Failure | Result |
|---|---|
| Missing token or invalid base URL | HTTP 503 with a clear configuration error; no ALM request |
| ALM HTTP 401 | HTTP 401: token invalid/expired; replace the secret manually and restart |
| ALM HTTP 403 | HTTP 403: insufficient permissions |
| ALM HTTP 429 | HTTP 429: rate limited; stop and try again later without automatic retries |
| Network timeout, malformed JSON or other upstream failure | HTTP 502 with a sanitized error |

Requests have a bounded timeout, do not follow redirects, and are not automatically retried.
No learner is substituted. Bearer authentication is intentional for this integration;
there is no automatic switch to the former `oauth` header. Live acceptance of the manually
provided token must be verified in your ALM account.

**Token replacement:** edit the backend-only `.env` file, stop this Node process and run
`npm run start:alm` again. The file is loaded at process startup, so a restart is required;
no local redeployment is needed. There is no refresh endpoint or refresh timer.

**Hosting boundary:** this setup is local-only, as agreed. Do not tunnel it, reverse-proxy it
publicly, or expose it on a shared network without the hosting platform's authentication
and authorization in front of every learner-data route. Loopback is not isolation from other
users/processes on the same machine; use a trusted development host. Origin/Host checks
mitigate browser misuse, but CORS is not authentication.

**Adobe I/O Runtime:** the public `compose-plan` action remains closed and this endpoint is
not added as a public Runtime action. Manifest `inputs` are not Node environment variables;
`aio app deploy` does not install this manually supplied secret into `process.env`.
ALM credentials were removed from action inputs. Internal ALM actions now fail explicitly
if the server environment is unconfigured. A future hosted deployment requires approved
environment/secret-store injection plus platform-native caller authorization; secret rotation
must follow that platform's restart/redeployment rules. Do not deploy the local `.env` file
or reintroduce client-overridable credential parameters.

The existing local compose route remains available for backend development and uses this
same environment-only helper. The frontend and original application's auth endpoint/origin
are not required by `/api/current-learner`; `curl` works without an Origin header.

## Local Dev

- `aio app run` to start your local Dev server
- App will run on `localhost:9080` by default

By default the UI will be served locally but actions will be deployed and served from Adobe I/O Runtime. To run your actions locally use the `aio app dev` option.

For more information on the difference between `aio app run` and `aio app dev`, [see Here](https://developer.adobe.com/app-builder/docs/guides/development/#aio-app-dev-vs-aio-app-run)

## Test & Coverage

- Run `aio app test` to run unit tests for ui and actions
- Run `aio app test --e2e` to run e2e tests

## Deploy & Cleanup

- `aio app deploy` to build and deploy all actions on Runtime and static files to CDN
- `aio app undeploy` to undeploy the app

## Config

### `.env`

You can generate this file using the command `aio app use`.

```bash
# This file must **not** be committed to source control

## please provide your Adobe I/O Runtime credentials
# AIO_RUNTIME_AUTH=
# AIO_RUNTIME_NAMESPACE=
```

### `app.config.yaml`

- Main configuration file that defines an application's implementation.
- More information on this file, application configuration, and extension configuration
[Can be found Here](https://developer.adobe.com/app-builder/docs/guides/configuration/#appconfigyaml)

#### Action Dependencies

- You have two options to resolve your actions' dependencies:

1. **Packaged action file**: Add your action's dependencies to the root
`package.json` and install them using `npm install`. Then set the `function`
Field in `app.config.yaml` to point to the **entry file** of your action
folder. We will use `webpack` to package your code and dependencies into a
single minified js file. The action will then be deployed as a single file.
Use this method if you want to reduce the size of your actions.

2. **Zipped action folder**: In the folder containing the action code add a
`package.json` with the action's dependencies. Then set the `function`
Field in `app.config.yaml` to point to the **folder** of that action. We will
install the required dependencies within that directory and zip the folder
before deploying it as a zipped action. Use this method if you want to keep
your action's dependencies separated.

## Debugging in VS Code

While running your local server (`aio app dev`), [both UI and actions can be debugged. To do so follow the instructions Here](https://developer.adobe.com/app-builder/docs/guides/development/#debugging)

## Typescript support for UI

To use typescript use `.tsx` extension for react components and add a `tsconfig.json`
and make sure you have the configuration below
```
 {
  "compilerOptions": {
      "jsx": "react"
    }
  } 
```

## cohort and course detail data

- `mocks/cohort-details.mock.json` (IDs 168935-168944) and `mocks/course-details.mock.json`
(IDs 270001-270010) are the source of truth, each marked `schemaVersion: 1`,
`demoOnly: true`, `source: "synthetic-demo"`. Courses reference existing catalog IDs
(`course:` prefix) and copy title, category, difficulty, duration and prerequisites from the
catalog; cohorts reference existing `learningProgram:` IDs or `null`. Nothing in the catalog
or learner selection changes. Cohort status is checked against `statusAsOfDate`.
- `GET /api/mock/cohorts/:id` and `GET /api/mock/courses/:id` (`actions/mock-detail-pages`)
validate the files on load, join ordered course/cohort summaries and prerequisite titles,
and return 400 for malformed IDs and 404 for unknown IDs. There is no live ALM call.
- Page-context history now accepts `cohort` and `course` entries
(`path`, `pageType`, `entityType`, `entityId`, `detailsStatus`, optional `title`,
`visitedAt`, `source`). The entity must exist and any title must match; the Gemini planner
receives metadata projected from the backend's own record (never client text), plus
`detailSource: "synthetic-demo"`. The JSON body limit is 16 KB for five enriched pages.

## History-aware recommended learning ( )

When a request carries a non-empty, validated `pageContextHistory`, `actions/mock-learner-page/history-interest.js` deterministically
ranks catalog courses and programs and supplies them to the `recommended-learning` block as trusted `blockSources`
(`source: 'history-interest-ranking'`). No model is involved, and Gemini still only chooses block names.

- Signals: directly visited course (1.0), course listed in a visited cohort (0.6), visited cohort's program (0.5),
sibling in the same program (0.25) and skill overlap (0.15), each multiplied by recency (newest distinct visit 1, halving per older
one) and repetition (+25% per repeat, max +50%). The history score is the strongest signal plus a quarter of the rest, capped at 1.
- `score = 1.0 * profile + 0.75 * history`, where profile is the share of the learner's interests matching the item. Ties break by ID.
One of the three slots is reserved for the best history-related item when none ranks high enough.
- Items already in the learner's activity are never recommended. Visits never create enrollment, progress, completion, skills,
achievements or statistics; `continue-learning` and the other activity blocks are unchanged.
- No history (omitted, empty, My Hub-only or unresolved) produces no recommendations, `recommended-learning` stays unavailable, and the
response is identical to the previous behavior.
