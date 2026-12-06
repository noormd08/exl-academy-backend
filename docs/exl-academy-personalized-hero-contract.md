# Backend-owned personalized Hero contract

Phase 25 coordinates this contract with the
[frontend contract](../../exl-academy/docs/exl-academy-personalized-hero-frontend-contract.md).
Validation results and remaining acceptance limits belong in the
[integration report](../../exl-academy/docs/exl-academy-phase25-hero-integration.md).

## Ownership and compatibility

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

## Verified source inventory and deterministic selection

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

## Logical Hero data, version 1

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

## Media and actions

Reuse existing approved URL/value validators. Optional image is exactly `{src, alt}`;
optional action pairs are `{href, label}`. Sources must explicitly supply approved
root-relative destinations; nonempty navigation fragments retain the existing safe
subset. Secondary requires primary. No ID-to-route resolver or external URL is added.

There is currently **no approved Hero media/navigation resolver**. Production projection
therefore supplies no image/action and no banner artwork. Contract tests may exercise
explicit test media/actions, clearly distinct from real learner source claims.
Missing fields create neither a placeholder image nor a fake/disabled CTA.

## Typed JSON and escaped raw EDS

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

## Optional Gemini plan and version-2 page envelope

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

## Validation and phase boundary

Focused tests cover resolver/source edge cases, cardinality/order/isolation, zero-card
output, independent JSON/HTML validation, optional-planner exclusions/max-five, mandatory
index mapping and fatal malformed Hero behavior. Existing catalog/activity/eleven-block
and legacy planner coverage is retained. Executed counts and native evidence are
reported separately in the integration report.

No fixtures, catalog, ALM, recommendation provider, source artwork/URLs, sidebar,
Course Outline, Gallery or Discovery implementation is authorized by this contract.
