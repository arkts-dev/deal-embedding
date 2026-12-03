---
kind: research
id: checked-source-framework-convergence
created_at: 2026-12-03T08:02:16Z
updated_at: 2026-12-03T08:02:16Z
status: blocked
references:
  - docs/spec-v0.8.md
  - tests/scenarios/README.md
  - tests/scenarios/requests.json
  - tools/FragmentSyntax.java
  - tools/FragmentMechanisms.java
  - core/catalogue.deal
question: Do the checking-closure, reader-convergence and Session-retention changes establish product convergence?
mode: local
provider: local-tools
sources:
  - tests/tools/fixtures/FragmentQualifierTest.java
  - tests/tools/fixtures/FragmentMechanismsTest.java
  - tests/tools/test-catalogue-runtime.js
  - tests/tools/test-generation-cutover.js
  - dependencies/deal/deal/amend/EffectAnalysis.java
gaps:
  - No current-revision original-four generation/edit/recovery/cold-reopen cohort was executed.
  - Calendar still lacks actual composer-hook checking context.
  - Valid external Session/day declarations do not establish complete compiler effect summaries.
  - The compiler abrupt-exit borrowed-alias omission and standard clock timeout remain.
  - No passing full migration gate or complete pair/runtime acceptance.
---

# Product metric, not work volume

**Qualified unchanged journeys / 4**, with a fixed denominator of Budget, Departure, Food and Equipment. Requests retain SHA-256 `6bbfb3a85900da95ece4ff72a75d7ff80f1306bc6714eaf5e5416aa558e3cc96`.

A journey qualifies only when one retained cohort proves all of:

1. Fresh generation from its unchanged request through public APIs, within standard bounds; no supplied answer or scenario-specific production code.
2. A usable result meeting every scenario invariant, including actual authorized provider facts and whole-basket authority where required.
3. Required valid edits recompute correctly; invalid drafts withdraw dependent results and corrected drafts recover them. Changed/expired evidence requires explicit refresh.
4. A genuinely new-instance cold reopen preserves authoritative choices/drafts, recomputes derived results, retires pending work and replays no external mutation.
5. No forbidden borrowed mutation, unauthorized call, stale completion commit or data loss. A demonstrated unsound safety gate is a release veto regardless of journey count.

Count each original request once, not each retry or fixture. A failed stage leaves that journey unqualified. Missing stages stay unverified, never pass. Report generation/result/edit/recovery/reopen separately to expose the earliest failure, plus time to qualified result; failed runs contribute their observed elapsed time and classification, never disappear from a latency sample. Human visual acceptance remains a separate explicit review.

**Current result: 0/4 newly verified complete journeys; current-revision live cohort attempted: 0/4. Product improvement measured by this metric: not established.** This is an evidence count, not a claim that four current attempts failed. Historical cohorts are not a current baseline. No live inference, device changes or destructive reset were performed. The safety release veto remains active.

The repairs remove local obstacles but do not yet demonstrate additional usable production outcomes. A higher fixture count or a faster mechanism cannot substitute for this metric.

# Separate changes and observed limits

## Ranked #6 — bounded harness compiler Sessions

`e72f41f` retains one compiler-artifact Session per transport scope. Content changes to the complete host declaration map replace it; explicit reset starts a new generation scope even for identical contracts. EOF/process death releases it. Existing successful mechanism-string and 24-entry snapshot/transform bounds remain. Failures and admission/assertion verdicts are not cached. Generation modes reset at their boundary; catalogue/provider steps explicitly reset their scope.

Tests exercise equal-content reuse, changed-provider invalidation, explicit reset, failed-request context restoration, unchanged outputs and real line framing. Full mechanisms and differential semantics pass. This is harness overhead work; Android already retained its generation Session. No Android latency improvement is claimed.

## Ranked #4 — converging reader references

`9f257f4` projects compiler-bound reader occurrences onto one checked representative field before ordinary injective renaming. Exact compiler types must agree. Redundant identity-preservation properties collapse; conflicting assignments reject rather than silently losing a value. Comments/string contents and unrelated bindings remain unchanged. The projected closure is rechecked before it is used.

Focused regression covers four converging aliases, checked output, one dependency, and authored write rejection. Full qualifier and differential runtime semantics pass. The original trips duplicate-field/property failure was eliminated in the actual composer replay; it next failed on missing `embeddingDay`. After that import correction, trips stops earlier at `Owner reducer has an unverified write summary: section_fuel.logTap`. No complete trips runtime pass is claimed.

## Ranked #3 — partial declaration-closure repair, not complete

The catalogue now carries its actual `embedding/day` import before checking its day helpers/initializers. Calendar checking receives declarations generated from the very contracts used to construct its registry. Provider-authority checking receives the same frozen declaration file as pair compilation. No fabricated helper body, purity exemption or unknown suppression was added.

Catalogue contracts pass, including the new day-import regression. Calendar now reports missing `sameSnapshot`, `invocationCurrent`, and `expireOperations`, not missing frozen provider modules. Those composer-owned hooks still require genuine assembly context; this local work remains unfinished.

Text generation still fails `parts.start_text_0` after rebuilding the packaged library. A direct compiler probe of that captured closure has **zero checking diagnostics**, but its effect summary contains five `UNRESOLVED_CALL` facts at the real external `embedding/session` declarations. Compiler source explicitly marks external bodyless functions unresolved. Thus the previous attribution of this text failure solely to an incomplete declaration closure was incorrect. Supplying real declarations is necessary but does not establish their effects; locally clearing these facts would invent a native purity exemption. An automated regression now preserves that distinction.

# Verification receipts and release status

Private evidence is under ignored `build/framework-346/`:

| Check | Result |
| --- | --- |
| Independent dependency pins | Pass; DEAL c337faf1, UI f9086bcc unchanged |
| Current packaged library build | Pass, 167s |
| Full qualifier and mechanisms tests | Pass |
| Catalogue contracts | Pass, 53.19s |
| Differential fragment semantics | Pass |
| Revision-bound source edits | Pass |
| Standard composer validation | Pass, 585 syntax calls, 83.07s node time |
| Standard composer clocks | Fail, 15s syntax batch deadline, 80.54s node time |
| Catalogue lists/trips | Fail, unverified section_fuel.logTap effects |
| Catalogue calendar | Fail, genuine composer-hook context still absent |
| Packaged generation selection-first-empty-parts | Fail, unverified parts.start_text_0 effects |
| Direct compiler abrupt-exit alias reproduction | Still omits borrowed write with empty diagnostics/unknowns |

Validation is one deterministic integration lane, not proof of total speedup or product acceptance. Standard deadlines and safety assertions were unchanged. The full gate was not rerun or claimed green. Outstanding local hook integration, external effect modelling, unsafe abrupt-exit summaries and compiler cost still prevent release qualification.
