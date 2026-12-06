# Cohort Course Outline - source analysis and logical contract proposal

**Phase 26 | Documentation only | Proposed contract, not an implemented provider**

Companions:
[frontend/raw EDS proposal](../../exl-academy/docs/exl-academy-cohort-course-outline-frontend-contract-proposal.md)
and [approval-gated roadmap](../../exl-academy/docs/exl-academy-cohort-course-outline-roadmap.md).

## 1. Executive decision and investigation boundary

**Genuine source classification: DOCUMENTED BUT AUTHORIZATION NOT CONFIRMED.**
Adobe documents learning-object, instance, module/resource and enrollment/grade
relationships. No verified, authorized, complete Course Outline source is available
to the current ten-learner synthetic page. Existing integrations are not a demonstrated
cohort/section/lesson provider. Credential presence, validity and permissions were not
inspected or tested.

**Recommendation:** approve a separate, explicitly fictional nested curriculum source
for a **synthetic learning-program instance**, with explicit learner bindings and
per-level activity. Do not call a program a genuine cohort. Keep a genuine cohort ID
separate if an authorized provider later establishes one.

No fixture, provider, handler, endpoint, parser, decorator, accordion, CSS, authoring
model or planner change is made in Phase 26. No ALM/Gemini calls, logged-in browser
session, credential reads, raw ALM captures, package installation or application
test/build execution are used. Public Adobe documentation was read without signing in.

## 2. Git and committed authorities

| Repository | Branch | Initial/current application HEAD at investigation |
| --- | --- | --- |
| Backend | `demo/clean-baseline-2026-12-04` | `7d56601f32957d5c7d525f33b05d1dfded6155db` |
| Frontend | `demo/clean-baseline-2026-12-04` | `03f70a4f6e8f1e1aa0d77595fb80a6114897f881` |

Both trees started clean; both Phase 25 commits are present and are HEAD, not assumed
to be HEAD. Recovery branch `backup/pre-cleanup-2026-12-04` remains at backend
`cc546c9cd265bb886e2a3ca5ccb3589d0cbd04da` and frontend
`96bc0cd3798ff500500448cfed97223e41ec85f3`.

Read the complete committed
[Phase 22 audit/source matrices](../../exl-academy/docs/exl-academy-existing-block-audit.md),
[redesign specification](../../exl-academy/docs/exl-academy-my-hub-redesign-spec.md),
[wireframes](../../exl-academy/docs/exl-academy-my-hub-wireframes.md),
[block roadmap](../../exl-academy/docs/exl-academy-my-hub-block-roadmap.md),
[Hero frontend contract](../../exl-academy/docs/exl-academy-personalized-hero-frontend-contract.md),
[Phase 25 report](../../exl-academy/docs/exl-academy-phase25-hero-integration.md),
[Hero backend contract](exl-academy-personalized-hero-contract.md),
[Phase 17 integration guide](exl-academy-backend-block-integration.md) and
[personalization guide](exl-academy-gemini-personalization.md).
Historical proposals are not current implementation facts; current Phase 25 code
owns the mandatory Hero, version-2 page and one-plus-five policy.

This document belongs to the normal backend documentation commit. Its final hash is
resolved with `git log -1 --format=%H -- docs/exl-academy-cohort-course-outline-source-analysis.md`;
exact final frontend/backend hashes and clean-tree checks are supplied in the handoff.
No history/recovery edits, empty commits, push or deployment.

## 3. Evidence labels and reference limits

| Label | Meaning |
| --- | --- |
| VERIFIED | Direct source behavior or inspected official documentation; not an operational provider claim |
| SYNTHETIC | Fictional local/demo or literal test values only |
| INFERENCE | A derived interpretation, not a supplied entity/relationship |
| PROPOSED | A future contract or transformation requiring approval |
| UNKNOWN | Evidence cannot establish the field/meaning |
| BLOCKED | Authorization, source or integration dependency is unavailable/unapproved |

A field can be VERIFIED structurally and SYNTHETIC in value. The preserved original
catalog records do not become real learner activity or verified ALM responses.

The supplied desktop-like screenshot was inspected. It shows an example entity
heading, In Progress label, See courses affordance, My Course Outline heading,
three visible section rows, chevrons, exact visible 100/0/100 percentages and Show more.
No expanded lesson content, total section count, interaction, source IDs, enrollment,
cohort membership or completion formula is established by those pixels. The visible
weeks summary is not a reusable progress rule. Personal greeting/artwork are not data
or assets for this contract.

`TCPL-Logic-test1`, Kick Off, Week 1 and Week 2 remain observations/examples only,
never defaults, identifiers or future fixture assignments.

The user-supplied destination clue is:

```text
https://experienceleague-dev.adobe.com/en/premium/learnings?learningId=learningProgram%3A172344&activeTab=courses-or-modules
```

It was **not requested**. The available crop does not expose a browser address bar;
the destination is supplied text, not independently verified navigation. It identifies
a learning-program query value, not a cohort, sections, lesson tree or authorized API.
`learningProgram:172344` is absent from the current local catalog. Its existence in
any genuine tenant remains UNKNOWN.

## 4. Source inventory and current consumers

All paths below exist at the recorded HEADs. Tests were inspected, not executed.

| Source/owner | Exact evidence and current use | Classification / limit |
| --- | --- | --- |
| [ALM boundary](../actions/shared/alm.js#L61), `almClient` | Server-owned token; `/user` validates learner/account/roles before reads. `getEnrollments` follows same-endpoint pages and includes `learningObject,loInstance` plus hierarchical enrollments. | VERIFIED code; genuine data/authorization untested |
| [Enrollment pagination](../actions/shared/alm.js), `fetchEnrollmentPages` | Joins JSON:API `data`/`included`; guards cycles and next-link origin/path. Collection reads separately expose `meta.complete:false` for allowed partial catalog results. | VERIFIED behavior; partial data is not a complete curriculum |
| [Provider adapter](../actions/learner-context/api.js#L18), `fetchLearnerState` | Loads configured-token-owner user, enrollments, badges and skills. No selected demo learner or nested curriculum acquisition. | VERIFIED boundary; not visitor authentication |
| [Legacy normalization](../actions/learner-context/normalize.js#L41), `mapEnrollment`, `mapCohorts`, `normalizeLearnerContext` | Splits courses/programs; aliases programs to cohorts; flattens mandatory `sections[].loIds`. | VERIFIED transform / INFERENCE cohort semantics |
| [Internal action](../actions/learner-context/index.js), `main` | Typed ALM errors propagate; other errors return explicit `contextDegraded:true`. | VERIFIED; degraded arrays are not known-empty curriculum |
| [Configured identity action](../actions/current-learner/index.js), `main` | `dataScope: configured-alm-learner`; not the browser visitor or a demo identity. | VERIFIED code; no identity call performed |
| [Runtime configuration](../app.config.yaml) | `learner-context` and `retrieval` are `web:no`; public `compose-plan` is `web:yes`, with auth annotation false. | VERIFIED configuration; not proof of an approved access-control mechanism |
| [Public composition entry](../actions/compose-plan/index.js), `main` | Returns 503 pending approved access control; cannot be activated by this investigation. | VERIFIED closed boundary |
| [Legacy composition](../actions/compose-plan/compose.js#L51), `cohortReadiness`, `buildBlocksData` | Uses flat mandatory asset completion for readiness. No curriculum tree or per-level progress. | VERIFIED calculation; not Course Outline evidence |
| [Legacy retrieval](../actions/retrieval/index.js), `main` | Enforces configured-user identity, ranks continuation/preparation/related courses. | VERIFIED; not a curriculum or cohort discovery catalog |
| [Manual catalog utility](../scripts/live-catalog-check.js), `courseSummary` | Summarizes catalog metadata/resource type names; no section/lesson/grade projection. | VERIFIED source only; utility not run |
| [Browser ALM helper](../../exl-academy/scripts/pl-alm.js#L70), `normalizeJsonApi` | Flat LO/enrollment/instance/sub-LO join. `almFetch` rejects requests; `loUrl` remains `#`. | VERIFIED closed legacy path; no approved navigation |
| [Legacy readiness decorator](../../exl-academy/blocks/pl-cohort-readiness/pl-cohort-readiness.js#L22), `decorate` | Searches future instance `dateStart`; treats sub-LO completion as a checklist/readiness ratio. | VERIFIED dormant assumptions; not nested curriculum |
| [Normal plan](../../exl-academy/scripts/pl-plan.js#L32), `loadPlan`; [normal layout](../../exl-academy/scripts/pl-layout.js), `initPlHub` | Closed layout hides all four `pl-*` widgets and performs no content/provider request. | VERIFIED; preserved |
| [Four-dataset loader](../actions/mock-learner-context/api.js), `getMockLearnerContext` | Loads profiles, baseline activity, expanded catalog and approved activity supplement only. | VERIFIED synthetic ownership |
| [Synthetic context](../actions/mock-learner-context/service.js#L35), `buildMockLearnerContext` | Selects exact learner; validates LO joins; retains snapshot/date fields; returns detached data. | VERIFIED + SYNTHETIC |
| [Baseline validation](../actions/mock-learner-context/validation.js#L10), `validateFixtures`, `validateCatalogReferences` | Unique learner/LO pairs, exact prefixes, states and finite progress; single catalog resolution. | VERIFIED + SYNTHETIC |
| [Catalog validation](../actions/mock-catalog/validation.js#L47), `validateExpandedCatalog` | Immutable originals, flat ordered course membership, prerequisites, estimated duration. | VERIFIED structure; additions SYNTHETIC |
| [Catalog generator](../scripts/generate-mock-catalog.js#L18), `generateExpandedCatalog`; [definitions](../scripts/mock-catalog-content.js) | Variables `CURRICULUM`/`lessons` generate whole `course:` records and flat program `courseIds`. | VERIFIED; names do not establish nested lessons |
| [Activity seeds](../scripts/mock-learner-activity-content.js) | Explicit course tuples, program choice and fictional timeline/session evidence. | SYNTHETIC; no section membership |
| [Activity validation](../actions/mock-learner-activity/validation.js#L82), `deriveProgramProgress`, `validateRichActivity` | Course-member mean and strict evidence/timeline joins; no nested curriculum. | VERIFIED existing derived policy; not a new section/lesson rule |
| [Activity service](../actions/mock-learner-activity/service.js#L12), `buildRichLearnerActivity` | Preserves null legacy membership and selected evidence/statistics. | VERIFIED + SYNTHETIC |
| [Program/Path/Hero projection](../actions/eds-block-orchestrator/learning-handlers.js#L150), `programSource`, `pathItems`, `resolvePersonalizedHeroData` | Validates source order/member activity; emits flat Path courses and Hero summaries. | VERIFIED; no new tree/source |
| [Learning Path decorator](../../exl-academy/blocks/learning-path/learning-path.js) and [model](../../exl-academy/blocks/learning-path/_learning-path.json) | Can accept authored module/milestone/access rows; backend emits summary/course rows only. | VERIFIED capability, not source availability |
| [Page service](../actions/mock-learner-page/service.js#L31), `buildMockLearnerPage`; [composition validator](../actions/mock-learner-page/validation.js#L27), `validatePageComposition` | Context once, ready optional names, mandatory Hero, source validation/population/rendering; six-key v2 envelope. | VERIFIED; unchanged |
| [Frontend API/parser](../../exl-academy/scripts/mock-learner-page-api.js#L58), `validateMockLearnerPage`, `parseMockEdsSection` | Twelve supported names; inert closed grammar, detached safe copies. Course Outline/H4 are not accepted. | VERIFIED; extension required later |

Inspected regression evidence:
[legacy context](../test/learner-context.test.js),
[catalog](../test/mock-catalog.test.js),
[activity](../test/mock-learner-activity.test.js),
[learning integration](../test/learning-block-integration.test.js),
[Hero](../test/personalized-hero.test.js) and
[closed frontend hub](../../exl-academy/test/pl-hub.test.mjs).
Literal ALM-shaped context tests explicitly declare synthetic input; they are not
live captures. Legacy files under
[frontend ALM mocks](../../exl-academy/mocks/alm/) were inventoried by path only;
their contents/provenance/signed URLs were not read or used as curriculum evidence.

## 5. Exact existing fields, types and relationships

### 5.1 Catalog/profile/snapshot fields

Owners: `validateExpandedCatalog`, `validateFixtures`, `validateCatalogReferences`,
`buildMockLearnerContext`. Tests: catalog/activity/integration suites linked above.
These are catalog-level relationships except the explicitly learner-specific rows.

| File / JSON location | Field/type and requirement | Established meaning / consumption | Evidence |
| --- | --- | --- | --- |
| [Original catalog](../scripts/for-you-catalog.json), `courses[]`, `learningPrograms[]` | `id,title,description,typeLabel`: required strings | 19 courses/9 programs; exact kind/prefix, no membership/enrollment | VERIFIED local structure; genuine provenance UNKNOWN |
| [Expanded catalog](../mocks/for-you-catalog.v2.mock.json), root | `schemaVersion:1`, `catalogVersion:2`, `demoOnly:true`, `source:"synthetic-demo-expansion"`, fingerprint/notice strings, two arrays: required | Mixed-provenance preservation; source loader consumes arrays | VERIFIED; additions SYNTHETIC |
| Same, `learningPrograms[9..].courseIds` | Required unique `string[]`; validator permits 4-8, current records all 6 | Direct, ordered course references; 21 programs/126 references resolve to courses | VERIFIED + SYNTHETIC |
| Same, original `learningPrograms[0..8]` | `courseIds`, objectives, duration absent | No known membership; absence is not an empty curriculum | VERIFIED absence |
| Same, added program metadata | `category:string`, `learningObjectives:string[]`, `durationMinutes:positive safe integer`, `source:string`: required | Subject/objectives/estimated member-duration sum, not sections or learner time | SYNTHETIC; consumed by catalog/Path/Hero |
| Same, added `courses[].prerequisites` | Required unique course-ID `string[]`, possibly empty | Direct prerequisite graph, validated acyclic and earlier in program order; not parentage | VERIFIED + SYNTHETIC |
| Same, added course metadata | Category/subcategory/difficulty/format strings, skills array, duration integer, `thumbnail:null` | 281 additions; estimates and taxonomy, zero approved images/URLs | SYNTHETIC; no child activity |
| [Profiles](../mocks/learners.mock.json), `learners[]` | Required `id,personaId,jobRole:string`, `interests:string[]`; optional `skills:string[]` | Ten fictional IDs; no genuine principal, enrollment/instance or personal-name source | SYNTHETIC; context selects exact ID |
| [Baseline activity](../mocks/learner-activity.mock.json), `enrollments[]` | Required `learnerId,loId,state:string`, `progressPercent:number` | Four explicit learner/LO snapshots; no persistent enrollment ID | SYNTHETIC; exact pair join |
| [Supplement](../mocks/learner-activity.v2.mock.json), `enrollments[]` | Same four required fields, no extras | 77 additional snapshots; merged 81 = 71 courses + 10 programs | VERIFIED shape + SYNTHETIC |
| Same / baseline `state`, `progressPercent` | ENROLLED/STARTED/COMPLETED; finite 0..100 required | ENROLLED=0; STARTED strictly partial; COMPLETED=100. These are current demo rules, not a claimed complete ALM enum | VERIFIED validation |
| Context `activity.enrollments[].type,catalogItem` | Required joined kind/string and catalog object | Exact single-resolution relationship; catalog presence alone never creates enrollment | VERIFIED transformation |
| Context `activity.enrolledIds/startedIds/completedIds` | `string[]` | Exact-state LO lists, not curriculum child IDs | VERIFIED transformation |

### 5.2 Supplement/normalized evidence

Owner: `validateRichActivity` / `buildRichLearnerActivity`. Tests establish selected
learner isolation, date ordering, null legacy membership, member order and existing
program derivation; they do not establish nested curriculum.

| File / JSON location | Field/type and requirement | Meaning / directness / consumption | Evidence |
| --- | --- | --- | --- |
| Supplement root | Required `schemaVersion:2`, demo/source/notice, canonical `asOf`, `simulationStart`, fingerprints | Fixed fictional evidence window, not current provider freshness | VERIFIED + SYNTHETIC |
| `timelines[]` | Required `id,learnerId,loId,source,dateEnrolled:string` | One explicit timeline per learner/LO pair; context joins it directly | SYNTHETIC |
| `timelines[].dateStarted` | Canonical UTC string required for STARTED/COMPLETED; absent for ENROLLED | Learner activity start, not cohort/instance schedule | SYNTHETIC |
| `timelines[].dateCompleted` | Canonical UTC string only for COMPLETED | Exact learner/LO completion evidence, not child completion | SYNTHETIC |
| `timelines[].dateProgressUpdated` | Canonical UTC string only for STARTED | Snapshot update event, not curriculum order | SYNTHETIC |
| `sessions[]` | Required ID/learner/LO/source/state strings, start/end UTC strings, positive integer minutes | 84 completed study logs tied to started courses; no section/lesson parent IDs | SYNTHETIC; statistics/history |
| `history[]` | Required ID/learner/type/entity/source/time strings; optional numeric progress or string status | 335 events derived from explicit enrollment/session/goal/assessment/award evidence, not curriculum membership | VERIFIED derivation + SYNTHETIC |
| `goals[].relatedLoIds,targetDate,status` | Required LO `string[]`/status string; target date optional | Goal references and ACTIVE/COMPLETED/PAUSED intent, not enrollment or a cohort deadline | SYNTHETIC |
| `courseAvailability[].loId,availableFrom` | Required course ID and UTC timestamp | Fictional course/session availability; not a cohort schedule or lesson access rule | SYNTHETIC |
| `sessionCoverage[].available` | Required boolean per learner | False keeps recorded time null; known-empty available logs can mean zero | VERIFIED + SYNTHETIC |
| Context `learning.programs[].loId` | Required program-ID string | One record per selected program enrollment | VERIFIED projection |
| `learning.programs[].progressBasis` | Required string: `recorded-legacy` or `course-progress-mean-v1` | Legacy snapshot versus existing approved course-member derivation | VERIFIED + SYNTHETIC |
| `learning.programs[].courseIds` | Ordered `string[]` or explicit null | Nine selected enriched programs have members; one legacy program has unknown members | VERIFIED + SYNTHETIC |
| `requiredCourseCount,completedCourseCount` | Integer or null | Known member counts only; null legacy counts are preserved | VERIFIED derived values |
| Path `items[].kind,loId,state,progressPercent` | Summary/course rows, exact LO string and snapshot fields | Flat program summary/course sequence; no emitted modules, milestones or access states | VERIFIED output |
| Hero `items[].id,kind,loId,state,progressPercent` | Kind-specific closed fields | Summary cards from validated sources, not a curriculum container | VERIFIED Phase 25 output |

### 5.3 Legacy ALM assumptions and identity loss

The following are **read locations established by code**, not a verified provider
schema. Unguarded copies can retain unexpected values; types shown as "expected" are
literal-test shapes, not runtime guarantees or official required-field assertions.

| Location / owner | Type / requiredness in current code | Relationship and loss | Evidence |
| --- | --- | --- | --- |
| `user.data.id`, account relationship ID, roles / `almClient.getUser` | Nonempty strings and string array enforced | Configured identity only; normalized profile retains user ID/roles, not account binding | VERIFIED code |
| Enrollment `relationships.learningObject.data.{id,type}` / `mapEnrollment` | Assumed reference object; ID required by dereference, not a closed schema | Resolves included LO by ID/type; enrollment's own ID is not retained | VERIFIED read; provider schema UNKNOWN |
| LO `attributes.loType` / `mapEnrollment,mapCohorts` | Expected string, optional unguarded | Course/program split; LP becomes a locally named cohort | VERIFIED transform / INFERENCE cohort |
| `localizedMetadata[].locale,name` / `localizedName` | Expected string entries; optional fallback | Supplied title selection; title is not identity | VERIFIED read |
| Enrollment `attributes.progressPercent` | Unguarded raw value/undefined; numeric literal tests | Overall LO progress only; no nested validation | VERIFIED read / SYNTHETIC tests |
| Enrollment `attributes.state` | Converted to uppercase string, missing becomes `""` | Unknown values are not a validated completion enum here | VERIFIED transform |
| `dateStarted,dateEnrolled,completionDeadline` | Optional expected strings; fallback null | `lastAccessDate` is a local proxy; deadline becomes `dueDate`, not section schedule | VERIFIED transform / INFERENCE recency |
| Enrollment `relationships.loInstance.data` | Optional reference | Internally read as `loInstanceId`, but omitted from final progress/enrollment/cohort projections | VERIFIED identity loss |
| Included instance `attributes.startDate` / `mapCohorts` | Optional expected date string, fallback null | `sessionDate` and derived `startsInDays`; no established end date or distinct cohort ID | VERIFIED read; genuine semantics UNKNOWN |
| LO `attributes.sections[].mandatory,loIds` / `mapCohorts` | Optional array default; truthy mandatory flag and expected ID array | Drops nonmandatory sections and flattens IDs; no retained section ID/title/order/children | VERIFIED flattening, not a verified ALM schema |
| Output `cohorts[].id,name,sessionDate,startsInDays,requiredAssets` | LO ID/title, nullable date/day count, flat IDs | Program alias; cannot distinguish two enrolled instances of one program | VERIFIED output / INFERENCE cohort |
| Browser LO `relationships.enrollment.data` / `normalizeJsonApi` | Optional ref; present resource means `enrolled:true` | Flat enrollment join, no true cohort membership | VERIFIED dormant read |
| Browser enrollment `state,progressPercent,dueDate,completedRequiredModulesCount` | State/date/count copied unguarded; progress only checks JS number type | Whole LO facts; no per-child grade mapping | VERIFIED read; provider field definitions UNKNOWN |
| Browser LO `relationships.instances.data` | Ref array/singleton accepted; attributes spread | Collects instances, does not bind the selected learner to a specific one | VERIFIED dormant transform |
| Browser LO `relationships.subLOs.data` | Ref array/singleton mapped to ID array | Flat sub-LO IDs, no section/lesson parents or semantic order contract | VERIFIED read; documented relationship name |
| Browser instance `dateStart` / readiness decorator | Optional value parsed as date | Differs from backend `startDate`; no proven equivalence | VERIFIED differing assumptions / UNKNOWN mapping |
| Sub-LO enrollment state / readiness decorator | `COMPLETED` boolean test | Counts completed sub-LOs / total, called prerequisites; not a supplied section percentage | VERIFIED calculation / INFERENCE readiness |
| Browser LO `duration` | Finite number converted by `/60`, rounded | Code assumes seconds; exact provider units require approved model documentation | VERIFIED assumption, not new duration evidence |

`sections` in the page envelope means EDS block occurrences; `div.section` in AEM
means page layout wrappers. Neither is `learningObject.attributes.sections`.
`subLOs` is not an alias for program `courseIds`, resource alternatives or lessons.
Learning Path's authored `module`/`milestone` capability is not an ALM response schema.

## 6. Genuine ALM availability assessment

### Official documentation actually inspected

[Adobe Learning Manager Developer Manual](https://experienceleague.adobe.com/en/docs/learning-manager/using/integration/developer-manual)
(page title also indexed as Application developer manual), **last update October 7,
2026**, explicitly covers **Prime API V2**, not older APIs.

| Documented resource/concept | Established definition / relationship | Exact fields/paths established | Limit |
| --- | --- | --- | --- |
| `learningObject` | Enrollable abstraction: course, learning program, certification, job aid | JSON:API string `id,type`; `attributes.loType`; `relationships.instances.data` examples | No separate cohort definition established |
| `learningObjectInstance` | A specific learning-object instance | `instances` include, typed resource refs | Not automatically a cohort or its membership |
| `enrollment` | Assignment of a specific user to a specific LO instance | `enrollment` include; enrollment-ID resource lookup; `subLOs.enrollment` | Exact complete status enum/field requiredness not established here |
| `learningObjectResource` | Module; groups equivalent delivery/locale resources | `instances.loResources`, `instances.loResources.resources` | Equivalent resources are not automatically separate lessons |
| `resource` | Content resource inside a module | Resource include paths | Signed/launch content URLs are not See courses destinations |
| `loResourceGrade` | Learner resource outcome, including progress, time, pass/fail and quiz score | `enrollment.loResourceGrades`, grade-ID lookup described | Exact grade field names/types, completion semantics and ordering require detailed schema |
| Program/certification sub-LOs | Related learning objects | `subLOs`, `subLOs.enrollment`, nested `subLOs.subLOs.instances.loResources.resources` | No week/section partition, stable section IDs or section aggregation proven |
| Paging/includes | JSON:API primary and `included` resources, linked pagination | `include`, `fields`, `page[limit]`, `page[offset]`, `page[cursor]`, `links.next` | Complete retrieval and source-specific ordering still required |
| Authorization | Registered application, integration administrator, OAuth2, role scopes; learner APIs use authenticated learner tokens | Documented auth boundary, not credentials used | App/account/learner approval and least-privilege ownership unconfirmed |

The linked
[V2 API reference](https://learningmanager.adobe.com/docs/primeapi/v2/)
failed retrieval with **HTTP 502**. It was not treated as a live ALM failure or worked
around through an authenticated session. Consequently exact provider definitions for
`sections[].id/name/order/mandatory/loIds`, instance dates, grade field requiredness,
status values and navigation remain UNKNOWN beyond the locations/code/examples above.
No field is claimed to exist in ALM solely because a local literal fixture reads it.

### Source decision by candidate

| Candidate | Required classification | Result |
| --- | --- | --- |
| Public V2 documentation | DOCUMENTED BUT AUTHORIZATION NOT CONFIRMED | Resource/module/grade concepts documented; no operational/source access claimed |
| Existing configured-owner ALM adapter | SOURCE EXISTS BUT CURRICULUM DETAILS ARE INCOMPLETE | Code exists, but normalization loses structure/identity and does not supply this contract; authorization also unconfirmed |
| Genuine selected-learner cohort/week/lesson provider for synthetic My Hub | NOT FOUND | No registered source/binding in current page/context |
| Credential validity, tenant entitlements, real reference-program data | UNKNOWN | Deliberately not inspected/tested |
| VERIFIED AND AUTHORIZED curriculum provider | Not established | No candidate qualifies |

Required future supplier: the authorized ALM Integration Administrator and the
EXL backend/source-contract owners. No named individual/team or existing approval is
established. They must provide approved **redacted schemas**, not tokens or raw signed-URL
captures: identity/account binding, instances/cohort membership, ordered structure,
grade/status mapping, completeness/pagination and navigation/access rules.

## 7. Cohort, program, curriculum, enrollment and activity

| Entity | Established today | Recommended distinct meaning |
| --- | --- | --- |
| Cohort | Legacy name for enrolled LP, not a distinct verified entity | Actual group/membership/instance/schedule only when explicitly sourced |
| Learning program | Exact `learningProgram:` catalog object and explicit course membership on additions | Grouping LO; retain its own ID even when a separate cohort refers to it |
| Instance | ALM documents LO instances; legacy normalizer loses the selected instance ID; demo has none | Explicit occurrence/scope of the LO, separate from LO and cohort identity |
| Curriculum | Flat course sequence exists; no nested runtime tree | Independently identified ordered section/item structure bound to the correct context/instance |
| Enrollment/membership | Demo learner/LO snapshot pair; genuine enrollment model documented | Explicit selected learner-to-context/instance relationship, with separate cohort membership when applicable |
| Learning activity | Course/program snapshots, sessions and events | Per-level evidence against the exact curriculum node; never a membership substitute |

An ordered program course list is useful and real **as a synthetic flat sequence**.
It is not a nested hierarchy, weeks, a cohort, or per-module/lesson evidence.

## 8. Complete requirement/source/dependency matrix

| Requirement | Candidate source | Exact field/entity | Evidence | Availability | Missing dependency |
| --- | --- | --- | --- | --- | --- |
| Cohort identity | Legacy normalized cohorts / future owner | `cohorts[].id === lo.id` | VERIFIED alias; true cohort UNKNOWN | BLOCKED | Genuine cohort entity/member binding or explicit fictional approval |
| Program identity | Catalog/context | `learningPrograms[].id`, enrollment `loId` | VERIFIED structure; SYNTHETIC activity | Available locally | None for current LO identity; not proof of curriculum |
| Enrollment/membership | Demo snapshots / ALM enrollment | `learnerId,loId`; documented `enrollment`/instance assignment | SYNTHETIC pair; VERIFIED documentation | Partial | Stable enrollment/instance/cohort membership and authorized principal |
| Curriculum identity | No runtime source | Build-time `CURRICULUM` is not an entity | UNKNOWN; future ID PROPOSED | BLOCKED | Approved separate curriculum definition |
| Section/week | Legacy raw assumption | `attributes.sections[].mandatory,loIds` flattened | VERIFIED reads, schema/section identity UNKNOWN | Incomplete | ID/title/membership/schema |
| Section order | Flat membership / future provider | `courseIds` order; no retained section order | SYNTHETIC flat order; section order UNKNOWN | BLOCKED | Source section positions |
| Lesson/activity | Documented modules/grades / new dataset | `learningObjectResource`, `resource`, `loResourceGrade` | VERIFIED documentation; current nested records absent | BLOCKED | Authorized exact model/mapping or fictional records |
| Lesson order | No normalized source | No child order/IDs | UNKNOWN; numeric order PROPOSED | BLOCKED | Source positions/ordered relationship |
| Parent references | Existing flat courses / future hierarchy | `courseIds`; no section/lesson parents | SYNTHETIC flat references; tree PROPOSED | BLOCKED | Explicit curriculum/section/instance references |
| Learning-object mapping | Catalog validator | Exact `course:`/`learningProgram:` lookup | VERIFIED + SYNTHETIC | Available for existing LOs | Module/lesson identity and association semantics |
| Section status | No selected-level evidence | No section status field | UNKNOWN | BLOCKED | Source completion evidence |
| Lesson status | No selected-level evidence | Grade concept only | VERIFIED documentation; mapping UNKNOWN | BLOCKED | Source state enum and learner-grade binding |
| Section progress | No source | No section percentage | UNKNOWN | BLOCKED | Supplied value or explicitly approved rule |
| Lesson progress | No source in current page | Grades described, not projected | VERIFIED documentation; values UNKNOWN | BLOCKED | Authorized per-node progress |
| Course/program progress | Activity / existing derivation | `state,progressPercent,progressBasis` | VERIFIED + SYNTHETIC/derived | Available, overall only | No permission to copy to every child |
| Start/end dates | Timelines / differing legacy instance reads | `dateStarted` vs `startDate/dateStart`; no end date | SYNTHETIC activity; schedule UNKNOWN | Partial, not schedule-ready | Documented instance/cohort dates/time semantics |
| See courses URL | Reference clue / placeholder | Supplied learning-program query; `loUrl:"#"` | VERIFIED placeholder; route ownership UNKNOWN | BLOCKED | Approved navigation adapter/rule |
| Image/media | Catalog / reference artwork | `thumbnail:null` on additions; originals absent | SYNTHETIC absence | Not required; unavailable | Approved source/alt/licensing if later requested |
| Source provenance | Local metadata / future provider | `demoOnly`, `source`, versions/fingerprints | VERIFIED local; real source approval UNKNOWN | Local available | Authenticated provider ownership, not a marker alone |

## 9. Option comparison and selected path

| Decision factor | A - genuine authorized ALM | B - separate synthetic nested curriculum |
| --- | --- | --- |
| Authenticity | Genuine only after authorization/schema validation; not established today | Explicitly fictional, never represented as ALM responses |
| Authorization | Integration-admin/app/account/learner scopes and approved access boundary missing | User/product approval needed; no credentials |
| Relationships | Modules/grades documented, screenshot week/cohort hierarchy incomplete | Explicit program instance, sections/items/parents/order/bindings can be supplied |
| Effort | Provider acquisition, identity, schema, pagination and mapping work before UI | Smaller reviewed dataset/validator increment; no integration activation |
| Learner progress | Potential exact grades, coverage/semantics unverified | Explicit fictional per-level snapshots, nullable when unseeded |
| Maintenance | Provider-version/schema/security lifecycle | Small versioned deterministic fixture; intentional content maintenance |
| Demo reliability | Unknown until approved integration is operational | Reproducible offline source and invalid/empty/unknown cases |
| Migration | Target source, but must not replace demo data in-place | Adapter-neutral logical shape enables later approved genuine adapter |
| Approval | Authorized provider/security/data owners and product | Approve fiction, content/bindings and this proposal |

Select **B for the next demo source phase**, while retaining A as a separately gated
production/migration workstream. No dataset is created now.

Minimum approval/input: approve the fictional **program-instance** approach, this
logical/raw proposal and a reviewed list of existing learner/LO assignments. A true
cohort, schedule, new navigation rule or real provider needs separate evidence/approval.
There is no need to provide a token, personal data or credentials to finish Phase 26.

## 10. Proposed source storage, not an existing fixture

**PROPOSED:** one separate version-1 demo dataset, with `schemaVersion:1`,
`demoOnly:true`, `source:"synthetic-demo"` and a visible fictional notice, containing:

- `instances`: synthetic program/course instances referring to existing catalog IDs.
- `curricula`: stable definitions bound to the explicit context/instance.
- `sections`: structural IDs, parent IDs, explicit positions and supplied titles.
- `lessons`: structural IDs, parent IDs, type/positions and optional typed LO associations.
- `bindings`: learner, instance, curriculum and explicit synthetic enrollment binding.
- `activity`: learner/instance/curriculum/node-keyed status/progress evidence.

These are PROPOSED collection names, not discovered files/API fields. Definitions
can be shared; learner activity/bindings cannot be shared across learners. One explicit
selected curriculum assignment per requested learner/instance avoids a hidden
first/highest-progress selection. Ambiguous assignments are unavailable pending choice.
Do not add a selector or assume reference `learningId` is a new My Hub input.

Reuse existing catalog IDs/titles when an item truly represents that entire LO.
Do not duplicate/alter catalog records or append fictional weeks to `courseIds`.
Module/lesson/activity IDs are distinct; an associated course is not that child's ID.
Do not mutate the 81 current activity snapshots or claim a new binding ID is an ALM
enrollment. Dates remain null without separately approved fictional schedule evidence.

## 11. Proposed logical block envelope, version 1

This entire section is **PROPOSED**. It is not an ALM response schema or implemented
JSON Schema validator. The envelope is independent of accordion layout.

### Types used by all field tables

- `ID`: nonempty stable source string, at most 200 characters, no whitespace/control
  characters, credential/URL content or title-derived identity; preservation/mapping
  of a provider's ID syntax must be approved before use.
- `LOID`: exact `course:` or `learningProgram:` prefix with nonempty allowed suffix;
  resolve to the allowed catalog for that source. Demo uses the current catalog;
  genuine uses an approved catalog, never automatic mixing with fictional IDs.
- `Text`: supplied plain string, bounded and escaped; no embedded HTML/credentials.
  Titles/labels must be nonempty; optional descriptions use null, not empty placeholders.
- `Date`: valid `YYYY-MM-DD` or canonical `YYYY-MM-DDTHH:mm:ss.sssZ`; no guessed
  timezone/date or wall-clock replacement. Compare dates only after approved scope/
  precision normalization. Genuine provider date meaning remains unconfirmed.
- `Completion`: `NOT_STARTED | IN_PROGRESS | COMPLETED | null`, a proposed mapping.
- `Progress`: finite number 0..100 or null; no string coercion/rounding/aggregation.
- `Evidence`: the exact progress-evidence object below.
- Arrays are dense; unknown properties and missing required keys are invalid.

Every nullable field in the normalized logical envelope is still a **required key**.
Only the state-dependent objects may be null as specified in section 14. Raw provider
omission may be explicitly normalized to null with unavailable evidence by an approved
adapter; a missing normalized key is malformed, not permission for a frontend default.

### Envelope and provenance

| Field | Type | Required? | Source / evidence | Validation | Unknown/null behavior |
| --- | --- | --- | --- | --- | --- |
| `schemaVersion` | Integer literal 1 | Yes | PROPOSED contract | Exact version | Reject missing/other |
| `source` | `synthetic-demo` or `approved-alm` | Yes | PROPOSED source discriminator | Trusted adapter only; marker is not authorization | Never guess provider |
| `demoOnly` | Boolean | Yes | PROPOSED, current naming VERIFIED | True for synthetic, false for genuine | Reject mismatch |
| `status` | ready/empty/unavailable/invalid | Yes | PROPOSED availability | State table below | Loading forbidden |
| `reason` | Machine-code string or null | Yes | PROPOSED diagnostics | Null ready; reviewed safe code otherwise | No upstream body |
| `message` | Text or null | Yes | PROPOSED truthful UI text | Required safe nonempty message for non-ready | No fake rows |
| `heading` | Text | Yes | PROPOSED backend UI label | H2-level label, not context identity | No hardcoded learner/title defaults |
| `provenance` | Object or null | Yes | PROPOSED | Nonnull ready/empty; independently validated otherwise | Null if source unavailable |
| `context` | Object or null | Yes | PROPOSED | Context table/state conditions | Never invent cohort |
| `binding` | Object or null | Yes | PROPOSED | Exact requested principal/context/instance | Missing required relationship is unavailable |
| `curriculum` | Object or null | Yes | PROPOSED | Curriculum/state tables | Null is not `sections:[]` |
| `provenance.sourceVersion` | Positive safe integer | Yes when object | PROPOSED source-schema version | Approved adapter version, not assumed ALM attribute | Reject missing |
| `provenance.sourceRecordId` | ID | Yes when object | PROPOSED snapshot/reference | Traceable approved source record | No invented capture reference |
| `provenance.asOf` | Date or null | Yes when object | PROPOSED supplied timestamp | Source snapshot time only | Null remains unknown |

### Context and learner binding

| Field | Type | Required? | Source / evidence | Validation | Unknown/null behavior |
| --- | --- | --- | --- | --- | --- |
| `context.id` | ID | Yes | PROPOSED; LO identity naming VERIFIED | LO ID for course/program; distinct true cohort ID for cohort | Never use title |
| `context.kind` | course/learningProgram/cohort | Yes | PROPOSED context union | Exact kind | No program-to-cohort coercion |
| `context.loId` | LOID or null | Yes | PROPOSED; existing LO reference VERIFIED | Equals ID for course/program; explicit related LO only for cohort | Cohort relation can remain null |
| `context.instanceId` | ID or null | Yes | PROPOSED; ALM instance concept documented | Actual/synthetic explicit instance, matches binding/curriculum | No ID constructed from LO |
| `context.title` | Text | Yes | PROPOSED projection; catalog title VERIFIED | Supplied matching entity title | No reference-title default |
| `context.status` | Completion | Yes | PROPOSED mapping | Common status rules | Null means unknown completion |
| `context.sourceStatus` | Text or null | Yes | PROPOSED raw-state preservation | Preserve safe source value/version | Null if not supplied |
| `context.statusLabel` | Text or null | Yes | PROPOSED backend label | Approved mapping/supplied label | Neutral unavailable presentation |
| `context.progressPercent` | Progress | Yes | PROPOSED per-level value; current name VERIFIED | Common progress rules | Null never becomes zero |
| `context.progressEvidence` | Evidence | Yes | PROPOSED | Exact basis/reference/rule consistency | Explicit unavailable reason |
| `context.startDate` | Date or null | Yes | PROPOSED context/instance schedule | Supplied schedule for this context, not learner start | Null without schedule |
| `context.endDate` | Date or null | Yes | PROPOSED | Same schedule scope; no contradictory interval | No duration-derived end |
| `context.action` | Action or null | Yes | PROPOSED approved See courses destination | Navigation rules below | No control if absent |
| `binding.learnerId` | ID | Yes | PROPOSED binding; demo ID naming VERIFIED | Exact selected demo ID or authorized opaque principal | Never token-owner substitution |
| `binding.enrollmentId` | ID | Yes | PROPOSED; enrollment concept documented | Explicit enrollment/binding record for same learner/context | No claim current snapshots have this ID |
| `binding.membershipId` | ID or null | Yes | PROPOSED cohort relationship | Required for cohort only; separate from LO enrollment | Null for program-only case |
| `binding.contextId` | ID | Yes | PROPOSED | Equals context ID | Reject cross-context |
| `binding.instanceId` | ID or null | Yes | PROPOSED | Exactly equals context instance and explicit binding scope | No nearest-instance guess |

Default future demo scope requires an explicit synthetic program instance. Null instance
is allowed only for an approved source that declares an instance-independent curriculum/
enrollment; it cannot hide a missing required instance. No true cohort is needed to
present a program's Course Outline.

### Curriculum and section

| Field | Type | Required? | Source / evidence | Validation | Unknown/null behavior |
| --- | --- | --- | --- | --- | --- |
| `curriculum.id` | ID | Yes | PROPOSED | Stable curriculum definition ID | Never program title/array index |
| `curriculum.contextId` | ID | Yes | PROPOSED | Equals context/binding ID | Reject orphan |
| `curriculum.instanceId` | ID or null | Yes | PROPOSED | Same approved context/instance scope | Explicit instance-independent case only |
| `curriculum.sections` | Section array | Yes | PROPOSED | Valid complete source order; unique IDs/positions | Empty only known-empty state |
| `section.id` | ID | Yes | PROPOSED | Unique within curriculum | No Week-title identity |
| `section.curriculumId` | ID | Yes | PROPOSED | Exact parent curriculum | Reject unknown/circular parent |
| `section.order` | Safe integer >=0 | Yes | PROPOSED position | Unique per sibling set; normalized array increasing | Gaps allowed, no filler |
| `section.title` | Text | Yes | PROPOSED source text | Supplied title | Never infer position from title |
| `section.description` | Text or null | Yes | PROPOSED | Supplied optional text | No generated course copy |
| `section.status` | Completion | Yes | PROPOSED | Common rules, own-level evidence | Null remains unknown |
| `section.sourceStatus` | Text or null | Yes | PROPOSED | Safe original source state | No inferred enrollment state |
| `section.statusLabel` | Text or null | Yes | PROPOSED | Backend-approved label | No color-only meaning |
| `section.progressPercent` | Progress | Yes | PROPOSED | Own supplied/approved value | No course/child average |
| `section.progressEvidence` | Evidence | Yes | PROPOSED | Exact basis/reference/rule | Null percentage has unavailable basis |
| `section.lessons` | Lesson array or null | Yes | PROPOSED | Explicit complete child set/order when known | `[]` known no children; null unknown detail |

### Lesson/activity, evidence and actions

| Field | Type | Required? | Source / evidence | Validation | Unknown/null behavior |
| --- | --- | --- | --- | --- | --- |
| `lesson.id` | ID | Yes | PROPOSED | Unique across this curriculum's lessons and distinct from section IDs | Never title/DOM ID |
| `lesson.sectionId` | ID | Yes | PROPOSED | Exact parent section | Reject orphan/cross-curriculum |
| `lesson.order` | Safe integer >=0 | Yes | PROPOSED | Unique sibling position, increasing normalized order | No alphabetical order |
| `lesson.kind` | course/module/lesson/activity | Yes | PROPOSED typed item | Source-approved meaning, not a guessed ALM resource type | Reject unknown kind |
| `lesson.loId` | LOID or null | Yes | PROPOSED association; LO naming VERIFIED | Allowed catalog resolution when supplied | Null for standalone activity |
| `lesson.loRelation` | identity/container/related or null | Yes | PROPOSED explicit association | Null iff LO null; course kind requires course LO + identity | Container LO is not child identity |
| `lesson.title` | Text | Yes | PROPOSED supplied title | Match catalog for LO identity; otherwise actual item title | No copied parent title |
| `lesson.description` | Text or null | Yes | PROPOSED | Supplied text only | Omit visual region if null |
| `lesson.status` | Completion | Yes | PROPOSED | Own-level completion evidence | Never parent completion |
| `lesson.sourceStatus` | Text or null | Yes | PROPOSED | Preserve safe original source value | Missing stays null |
| `lesson.statusLabel` | Text or null | Yes | PROPOSED | Approved backend label | Neutral unknown |
| `lesson.progressPercent` | Progress | Yes | PROPOSED | Own-level value and evidence | No course percentage substitution |
| `lesson.progressEvidence` | Evidence | Yes | PROPOSED | Common evidence rules | Unavailable, not zero |
| `lesson.durationMinutes` | Positive safe integer or null | Yes | PROPOSED; catalog minutes VERIFIED | Supplied item duration, approved unit conversion only | No parent-duration split |
| `lesson.access` | AVAILABLE/LOCKED/NOT_AVAILABLE or null | Yes | PROPOSED access mapping | Separate from completion | Null is unknown access |
| `lesson.sourceAccess` | Text or null | Yes | PROPOSED | Preserve safe access source code | No prerequisite-derived lock |
| `lesson.accessLabel` | Text or null | Yes | PROPOSED | Backend mapping/supplied label | Text accompanies color |
| `lesson.action` | Action or null | Yes | PROPOSED | Approved item destination; forbidden for locked/unavailable access | No fake link |
| `Evidence.basis` | supplied/approved-derived/unavailable | Yes | PROPOSED provenance | Consistent with percentage | Never default derivation |
| `Evidence.sourceRecordId` | ID or null | Yes | PROPOSED traceability | Required numeric value; belongs to exact learner/node scope | Null when no value source |
| `Evidence.ruleId` | ID or null | Yes | PROPOSED approved rule | Required only approved-derived; allowlist by source/node level | No arbitrary formula |
| `Evidence.unknownReason` | not_supplied/source_null/not_supported/no_completion_evidence or null | Yes | PROPOSED diagnostic | Required unavailable; null otherwise | Distinguishes missing/null/unsupported origin |
| `Action.href` | Nonempty root-relative string | Yes when object | PROPOSED approved navigation; existing runtime subset VERIFIED | Section 13; actual approved route | No `#`, fragments, external default |
| `Action.label` | Text | Yes when object | PROPOSED supplied UI label | Descriptive, not URL text | No label-only button |

### Illustrative JSON

**PROPOSED structural example only.** `example` IDs are not real catalog/ALM records
and no assignment is made to the named demo learner. This is syntax/shape illustration,
not a fixture or a record that would pass current catalog-reference validation.

```json
{
  "schemaVersion": 1,
  "source": "synthetic-demo",
  "demoOnly": true,
  "status": "ready",
  "reason": null,
  "message": null,
  "heading": "My Course Outline",
  "provenance": {
    "sourceVersion": 1,
    "sourceRecordId": "snapshot:example",
    "asOf": null
  },
  "context": {
    "id": "learningProgram:example",
    "kind": "learningProgram",
    "loId": "learningProgram:example",
    "instanceId": "demo-instance:example",
    "title": "Example supplied learning-program title",
    "status": "IN_PROGRESS",
    "sourceStatus": "STARTED",
    "statusLabel": "In progress",
    "progressPercent": null,
    "progressEvidence": {
      "basis": "unavailable",
      "sourceRecordId": null,
      "ruleId": null,
      "unknownReason": "not_supplied"
    },
    "startDate": null,
    "endDate": null,
    "action": null
  },
  "binding": {
    "learnerId": "DEMO_USER_001",
    "enrollmentId": "demo-enrollment:example",
    "membershipId": null,
    "contextId": "learningProgram:example",
    "instanceId": "demo-instance:example"
  },
  "curriculum": {
    "id": "curriculum:example",
    "contextId": "learningProgram:example",
    "instanceId": "demo-instance:example",
    "sections": [
      {
        "id": "section:example",
        "curriculumId": "curriculum:example",
        "order": 1,
        "title": "Example supplied section title",
        "description": null,
        "status": null,
        "sourceStatus": null,
        "statusLabel": null,
        "progressPercent": null,
        "progressEvidence": {
          "basis": "unavailable",
          "sourceRecordId": null,
          "ruleId": null,
          "unknownReason": "not_supported"
        },
        "lessons": [
          {
            "id": "lesson:example",
            "sectionId": "section:example",
            "order": 1,
            "kind": "lesson",
            "loId": null,
            "loRelation": null,
            "title": "Example supplied lesson title",
            "description": null,
            "status": "IN_PROGRESS",
            "sourceStatus": "STARTED",
            "statusLabel": "In progress",
            "progressPercent": 40,
            "progressEvidence": {
              "basis": "supplied",
              "sourceRecordId": "activity:example",
              "ruleId": null,
              "unknownReason": null
            },
            "durationMinutes": null,
            "access": null,
            "sourceAccess": null,
            "accessLabel": null,
            "action": null
          }
        ]
      }
    ]
  }
}
```

## 12. Identity, ordering, status and progress rules

### Identity and relationships

1. Curriculum ID is stable; section IDs are unique within curriculum; lesson IDs are
   unique across that curriculum, disjoint from section IDs. Shared definitions can
   reuse their IDs in separate validated snapshots, never their learner activity.
2. Validate every context/instance/enrollment/membership/curriculum/parent reference
   against the complete approved source. Reject duplicate, orphaned, cross-learner,
   wrong-kind and circular relationships. Titles, array offsets and UI IDs are not IDs.
3. Program/course context ID equals its LO ID. Cohort context has a separate sourced
   ID and optional explicit LO association. Cohort membership and LO enrollment are
   separately validated; an instance is not automatically a cohort.
4. Exact requested learner/principal and authorized account scope must match the
   binding, activity and every grade. Do not use configured-owner ALM data for DEMO IDs.
5. LO identity references must agree with allowed catalog identity/title/enrollment;
   program member references must agree with explicit program membership where required.
   A module/lesson associated with a course does not inherit its enrollment/completion.
6. Null child detail is unavailable; known empty child list is static. A declared
   dangling parent in a complete source is invalid, not silently repaired. Incomplete
   pagination is not a complete source and cannot be promoted to ready.

### Ordering

Use source positions exactly: safe integers >=0, unique within each sibling set.
Gaps are valid; no fabricated missing positions. Synthetic records should consistently
use 1-based positions. Normalized arrays are strictly increasing and raw rows/ref lists
must match them. A future approved adapter may reconstruct from typed references and
documented positions/ordered arrays exactly once. Unknown source ordering is unavailable.
Never sort titles, infer Week numbers, deduplicate, truncate, reindex conflicting positions
or reorder on the frontend. JSON:API `included` array order is not curriculum order.

### Completion versus access

The existing synthetic enrollment enum is ENROLLED/STARTED/COMPLETED. Proposed completion
mapping is ENROLLED -> NOT_STARTED, STARTED -> IN_PROGRESS, COMPLETED -> COMPLETED
**only for source/version/level where that mapping is approved**. It is not a claim that
these are all ALM states. Preserve `sourceStatus`; unknown/missing completion maps to
null, never zero/not-started. Source labels such as IN_PROGRESS require their own mapping.
LOCKED/NOT_AVAILABLE are access/availability, not completion. Current Path's authored
UNAVAILABLE access spelling also needs an explicit future mapping; do not merge enums.

### Percentage/evidence rules

- Numeric zero is supplied zero. Null is unknown; missing provider value can become
  explicit null + `unknownReason:not_supplied` only in the approved backend adapter.
- Numeric values require supplied or approved-derived evidence and an exact scoped
  source record. Derived values require a separately approved rule ID.
- Null requires unavailable basis, null source/rule and a reviewed unknown reason.
- If a percentage is supplied: NOT_STARTED requires 0; IN_PROGRESS requires strictly
  between 0 and 100; COMPLETED requires 100. Known status with null percentage is valid
  and does not fill 0/100. Numeric 100 with unknown completion does not create COMPLETED.
- Current `course-progress-mean-v1` applies only to its validated program/course source.
  Do not transfer it to sections, lessons, weeks or a cohort; no new mean/weighting rule.
- Never derive completion from title, duration, course/parent progress or session completion.
  Parent/child consistency requires a documented source completion policy; do not invent
  an all-children-mandatory rule or "fix" supplied values.
- No frontend progress computation or independent status mapping.

These are **PROPOSED rule examples**, not current records or full envelopes:

| Case | Completion / source status | Percentage / evidence | Result |
| --- | --- | --- | --- |
| Explicit zero | NOT_STARTED / ENROLLED | 0, supplied exact node record | Valid; show 0% |
| Partial | IN_PROGRESS / STARTED | 40, supplied exact node record | Valid |
| Completed | COMPLETED / COMPLETED | 100, supplied exact node record | Valid |
| Unknown percent | COMPLETED / COMPLETED | null, unavailable/not_supported | Valid explicit completion; no invented bar/100 |
| Missing percent | Any supported/null completion | Provider omission -> backend null/not_supplied | Valid normalized unknown; missing logical key invalid |
| Unknown status | null / unrecognized safe code | 0 or 100 if separately supplied | Preserve percentage; no inferred completion |
| Contradiction | NOT_STARTED / ENROLLED | 40 | Invalid |
| Contradiction | IN_PROGRESS / STARTED | 100 | Invalid |
| Contradiction | COMPLETED / COMPLETED | 99 | Invalid |
| Invalid numeric | Any | String, NaN, infinity, negative or >100 | Invalid; no coercion |

## 13. See courses and item navigation

No approved runtime course/program URL source/resolver exists today. The reference
destination is external to localhost; loading remote shell modules does not change
document origin. API `links.self`, content resource URIs, signed launch URLs and
`loUrl`'s `#` output are not approved learner-navigation destinations.

**PROPOSED ownership:** provider supplies an approved `{href,label}`, or a backend
navigation adapter resolves it under a separately approved route contract. That
contract must specify origin/path/query, exact LO kind/ID encoding, instance/cohort scope,
tab semantics, access and per-item destinations. `activeTab=courses-or-modules` is a
clue, not a verified universal route rule.

Initial demo proposal accepts **root-relative** approved navigation only, rejecting
`#`, fragments, `//`, absolute/external/relative guesses, unsafe characters/protocols
and credential-bearing URLs. This is a narrower new-block proposal, not a change to
existing blocks. Same-origin absolute authoring support does not authorize the external
reference URL. Any future external-origin support needs explicit allowlist/security/
contract approval, not a broad URL-validator change.

Until a route is approved, action is null: omit the control or show truthful plain
"Course navigation unavailable" text. No fake/disabled button implies a working link.
Do not hardcode `172344` or build routes from IDs.

## 14. Availability, error and omission policy

All rows below are **PROPOSED**. Logical invalidity is a diagnostic outcome, never a
renderable malformed tree. Any retained metadata must itself be validated.

| State | Required/allowed data | Backend behavior | Future frontend/ordinary page policy |
| --- | --- | --- | --- |
| ready | Valid provenance/context/binding/curriculum; >=1 section; nullable own-level values and child detail | Validate complete source/projection; ready handler | Render exact hierarchy, unknown child detail truthful |
| empty | Known valid source, context and binding; curriculum with `sections:[]` (`no_curriculum_sections`), or explicit known no assignment + null curriculum (`no_curriculum_assigned`); safe message | Existing semantic empty outcome after approved new reason mapping | Omit ordinary block; explicit approved detail preview can show message |
| unavailable | Curriculum null; safe reason/message; independently valid context/binding/provenance may be null or retained | Missing/unapproved source, required enrollment/instance/order or ambiguous selection -> blocked | Exclude ordinary availability; explicit approved preview may explain dependency |
| invalid | Safe error code/message; no untrusted context/binding/curriculum; valid provenance optional | Typed validation error; no provider planning from bad source | Fail strict whole-page staging/retain error and Retry; not an empty card |
| loading | No backend curriculum fact/envelope | Controller state only | Existing loading feedback; no fictional rows/progress |

Missing enrollment is unavailable, not empty history or invented membership.
Malformed declared relationships are invalid; lack of an approved relationship is
unavailable. Known absence requires explicit source confirmation. A nonconfigured source
can be blocked; an approved active provider's transport/auth/JSON failure propagates the
safe page error/Retry contract, not a success-shaped empty/unavailable fallback.
Partial child detail can remain null within a valid section; it is not an orphan repair.

## 15. Future integration and raw EDS ownership

Current My Hub's six-key version-2 envelope remains unchanged in this phase:
`schemaVersion,demoOnly,source,optionalPlan,sections,omittedSections`.
The logical outline is future internal block data; raw HTML is transported in the
existing indexed section, not a new context/outline endpoint or browser JSON fetch.

Prefer a reviewed server-only source input through the existing page/orchestration
dependency boundary, selected against the validated context once. The current
`blockSources` schema has no outline key: deliberately review/extend it later, never
silently pass unknown data through or modify the context API here.

The frontend companion specifies new four-cell header/section/lesson rows, exact named
facts, explicit child-ID lists, H2/H3/H4 and safe null representation. That is a new
closed grammar requiring coordinated validators/population/rendering/parsing/decorator
work; **the current parser does not accept it**. No opaque JSON/HTML textarea or broader
old-block grammar. Retain existing escaping, active-document URL validation, detached
staging, local-before-remote assets, repeated-decoration and stale cleanup.

Future Outline is one source-ready optional occurrence, recommended nonrepeatable
with one explicitly selected curriculum. It consumes one of five optional slots.
Hero remains sole mandatory first section, total remains six, Gemini names/order only.
Rows/lessons do not add page-section instances. Never retrofit nested data into Hero/
Path, auto-select a first program, or activate unavailable Spotlight/Recommendations.

`approved-alm` logical data is reserved for a separately authorized real-user mode.
The current synthetic page requires demo-only metadata; do not put real records into it
while retaining a synthetic label or reuse configured-owner identity for demo learners.

## 16. Required approvals and exact next phases

1. Product/user approves source B, truthful program-instance naming, no fake cohort/
   schedule/navigation, and the proposed contract before any fixture is created.
2. Backend/frontend owners approve identities, source mappings, nullable state/evidence,
   selection/binding, errors and raw representation. Reference labels are not defaults.
3. Data/content owner approves fictional definitions and per-learner values. Navigation
   owner approves any actual destination; otherwise keep null.
4. Genuine work requires integration-admin/security approval plus redacted exact
   schema/examples, account/principal/instance/grade binding, order/completeness,
   status/progress policy and URL ownership. Credentials remain with the authorized owner.

**Recommended Phase 27:** approved separate synthetic source/validator increment only:
one versioned dataset with explicit instances, hierarchy, bindings and per-level evidence;
pure validators/projection plus focused tests for its introduced behavior. Preserve all
existing files/data/contracts and do not integrate a handler/UI/endpoint/planner yet.

**Phase 28, separately approved:** coordinated backend source/handler/population/rendering
and frontend closed parser/EDS block integration over the accepted Phase 27 source;
approved accessibility/UI and regression/native checks, unchanged Hero/budget/normal page.

**Later genuine migration, separately approved:** authorized adapter/schema/identity/
navigation validation and real-provider acceptance. Do not switch source markers in-place.

## 17. Phase 26 documentation validation and preservation

Validate local paths/function anchors, cross-document links/headings, fenced JSON syntax,
every proposed field's evidence label, nullable/type/order/state agreement and raw mapping.
Verify only these three requested Markdown files differ from the initial application
trees; preserve recovery references and all Phase 25 contracts.

Application tests/builds are **not run** for this documentation phase; inspected tests
are evidence of what they cover, not new passed results. No live ALM/Gemini/browser
acceptance or credential use. A normal documentation commit must not trigger model generation.
Public V2 reference HTTP502 is a documentation-access limitation. Phase 25 shell403/
listener-test limitations remain historical, not freshly tested or fixed here.

Executed checks:

| Check | Result |
| --- | --- |
| Local document/source links | 64 resolve |
| Source-definition line anchors | 18 verified |
| Named source functions | 12 explicit definition checks passed |
| Logical field classifications | All 71 field-table rows explicitly PROPOSED |
| JSON example | Syntax, exact object keys, binding/parent/instance and status/evidence checks passed |
| Raw EDS example | 3 rows x 4 cells; 68 exact named facts match JSON, including null blanks and child IDs |
| Headings/text | Sequential headings, paired fences and ASCII checks passed |
| Existing tracked source | No modifications; only the three requested new documents |
| Frontend contributor-required `npm run lint` | Passed; pre-existing browser-mapping age advisory only |
| Application tests/builds and live providers | Not run |

The first lint invocation used the workspace parent and returned package.json ENOENT.
It was corrected to the verified frontend directory and passed; that was a command
invocation error, not a pre-existing application failure. No package was installed.

**Phase 26 stops at these documents and normal documentation commits. Phase 27 requires
explicit approval and has not begun.**
