---
kind: research
id: checked-source-timeout-investigation
created_at: 2026-12-02T15:55:21Z
updated_at: 2026-12-02T15:55:21Z
status: investigated-with-residual-failures
references:
  - tools/FragmentMechanisms.java
  - tools/FragmentAnalysis.java
  - tools/FragmentQualifier.java
  - core/composer.deal
question: Which checked-source timeout causes are established, which upstream WIP fixes them, and what remains unfixed?
mode: local
provider: local-source-and-jvm-profiling
sources:
  - build/checked-source/timeout-investigation/source-manifest.json
  - build/checked-source/timeout-investigation/pinned-profile-summary.txt
  - build/checked-source/timeout-investigation/entries-batch-profile.txt
  - build/checked-source/timeout-investigation/upstream-focused-tests.log
gaps:
  - No full gate or Android latency measurement.
  - Historical entries and clocks total elapsed costs cannot be apportioned exactly from this replay.
  - Host contention prevents treating these sequential wall times as controlled benchmarks.
  - Upstream WIP is not committed or adopted by the embedding pin.
---

# Checked-source timeout investigation

## Scope and reproducibility

Embedding HEAD was `7d3bccd`; its compiler pin remains `9f76ecfbf5435e281c60b3cf1d43a95d16f7f565`. Upstream stabilization HEAD was `90952d1b3a1f203734d4f17ebe54f54af53065b0`, with uncommitted source API/frontend changes. The upstream checkout was read-only. All 435 Java compiler sources were copied to ignored investigation directories, hashed, independently compiled, and the unchanged embedding adapters compiled against each version. The copied upstream Java sources were unchanged at final comparison. Other upstream agents were actively running tests and editing unrelated tests.

Probes, isolated classes, captured requests, JFR recordings and logs are under `build/checked-source/timeout-investigation/`. No production code, pin, upstream source or normal deadline changed. Shared build lock serialized these replays. Compiler classes were selected explicitly; the production packaged UI classes supplied the unchanged UI dependency. Integrated tests used copied existing composer JS artifacts, not a newly certified package.

## Established dominant pinned bottleneck

A real captured clock qualification request reproduced at 129.078s wall, 71.644s main-thread CPU, and 3119.757 MiB main-thread allocation on the pin. The identical unchanged-adapter request on upstream WIP took 5.565s wall, 1.958s CPU, 136.151 MiB allocation; parsed JSON output matched both pinned replay and original capture. Captured expression outputs also matched.

The pinned two-request recording contains 14,359 execution samples: 54.6% leaf in `SourcePrinter.namePatch`; 55.5% inclusive in capture verification; 4.0% inclusive in position construction. Repeated token scans within nested reference verification dominate, rather than a single sampled stack establishing position construction as the whole cause. Sampled allocations attribute approximately 3.46 GiB to position construction. Percentages are sampled stacks, inclusive values overlap, and truncated stacks undercount ancestors. The second request was interrupted by the explicit 240s diagnostic bound and is not a completed measurement.

Independent phase separation confirms checked rename is the issue: pinned rename took 71.313s CPU on first iteration and 54.264s warm; upstream took 0.762s and 0.454s. Warm initial check was approximately 0.761s versus 0.666s CPU, and top-level printing 0.019s versus 0.011s. This is not a generic 100-second cost of type checking or adapter printing.

Upstream WIP addresses this through indexed binding references, range-indexed tokens, provenance/declaration/reference indexes, reused position tables, parser-supplied expression envelopes, and dependency-closed incremental rechecking. The measured combined patch removes the dominant bottleneck; no per-hunk speedup attribution was attempted.

Evidence: `pinned-fresh.log`, `pinned-profile-summary.txt`, `pinned-stack-{1,2}.txt`, `{pinned,upstream}-phases.log`, `upstream-fresh.log`.

## Upstream correctness status

The imported exported-nominal reproduction still throws on the pin. Both exported and nonexported variants produce no diagnostics on the copied upstream WIP. Upstream's imported-nominal, selected-operation, geometry, closure-reuse, closure-scaling and invalid-closure test methods independently passed against the isolated compiler copy. This does not claim its entire test suite passed.

Upstream WIP also replaces syntax-spelling dispatch guesses with checker-selected intrinsic/member/callee/declaration/type facts. Focused embedding `FragmentRegionsTest` and `FragmentMechanismsTest` pass against that copy. Neither the crash fix nor performance changes are integrated into the embedding pin.

## Remaining performance problems

### Session lifetime: embedding harness defect, not the dominant pinned rename cause

`FragmentMechanisms.serve` creates a new Session per transport line, whereas Android retains a Session within generation. An upstream-WIP replay of seven distinct requests followed by two exact repeats compared fresh and retained Sessions:

- Total main-thread CPU: 16.939s fresh versus 12.872s retained, approximately 24% less.
- Seven distinct requests alone: approximately 13.792s versus 12.871s CPU, approximately 7% less.
- Exact repeated qualification/expression calls: about 1.606/1.540s CPU fresh versus 0.702/0.420ms retained.
- Outputs matched after JSON normalization; differing object-key order is not a semantic difference.

Different expression source strings still produce distinct complete closures and transforms. Retaining Session is necessary, but it does not make these unique requests cache hits. These results do not quantify cache loss's share of the historical 1000s run or Android latency.

### Expression analysis unnecessarily summarizes every context function

`FragmentAnalysis.expression` calls `functions`, which summarizes every supplied function twice: real safety projection and dependency projection. A six-request entries batch on upstream WIP took 47.559s wall / 25.269s CPU / 3046.947 MiB main-thread allocation. All six individual results succeeded.

Its JFR execution samples show 45.9% inclusive in effect-analysis loops, 38.7% in state joins, 28.9% in source checking, and 13.5% in diagnostic occurrence construction (10.0% digest). These overlap. Capture verification is now about 1.0%, position construction 0.35%.

A diagnostic-only adapter copy changed root selection to the queried expression wrapper while retaining compiler transitive effect traversal and both projections. For the three analysis requests, CPU changed from 8.279/5.386/5.340s to 4.344/2.208/1.841s; allocation from 857/843/840 MiB to 162/146/142 MiB. All three returned facts matched. This establishes avoidable root-selection work, not a verified production fix or general equivalence proof.

The compiler's loop/state-join allocation cost and repeated whole-source diagnostic hashing remain in upstream WIP. No isolated algorithmic fix or scaling diagnosis for those was completed. Initial partial-state checking deliberately produces missing-field diagnostics before the embedding builds its valid preservation projection; this is not permission to weaken diagnostic identity or checking.

### Integrated standard bounds remain unmet

Using upstream WIP with unchanged adapters and existing compiled composer artifacts:

- **Clocks:** one standard run completed batches in 12.641/13.914s, then failed `E8001: expected table`; another exceeded the normal 15s batch bound. Diagnostic clock runs also reproduce the correctness failure.
- **Entries:** timed out at the normal 15s batch bound after 11 completed calls. An explicit diagnostic run completed six batches of approximately 26.9–29.7s, but exhausted its 210s settlement budget after 17 calls. Not a pass.
- **Validation:** exhausted unchanged 120s settlement after 205 calls. Of these, 193 requests were unique. No longer evidence of the original 100-second rename problem, but still not a standard-lane pass.

Default transport timeout remains 15000ms; diagnostic overrides were opt-in. Wall timings include substantial unrelated host contention (load substantially above eight logical CPUs); CPU timing and sampled allocation corroborate actual work. GC was not the dominant measured explanation: the 47.6s entries batch recorded 1.166s GC collection time.

## Remaining embedding correctness defects reproduced

1. **Clock restore integration has an invariant record-type mismatch.** `core/composer.deal:1735` casts the stored `Record<string,string>` name map to `Record<string,unknown>`. Traced runtime failure identifies that exact cast, expected table / actual table; maps are invariant. A minimal independent DEAL reproduction compiles with the upstream compiler and fails at the same wrong cast. Correct `Record<string,string>` typing, not runtime relaxation, is required. Compiler runtime bytes were identical in pin and upstream.
2. **Preservation insertion searches printed text rather than a node address.** `FragmentQualifier.java:48` can insert a required field into an authored comment containing identical literal text, leaving the real return unchanged. Two functions with identical literals and different parameter names can receive each other's parameter in preservation reads. Both reproduced with upstream WIP and unchanged adapter. These are concrete corruption bugs, not merely missing tests.
3. **Dependency neutralization handles direct returns only.** `return {value:1}` produces no synthetic read, while `let next:AppState={value:1}; return next` and a conditional partial return retain `state.other` generated preservation reads. Local/conditional return forms also produce no supplied-resource facts in the scene projection. Partial emission itself succeeds for these simple probes; the dependency/supply projections remain incomplete. Authored reads must not be erased as a shortcut.
4. **Storage initializer oracle is overconstrained.** The fixture uses non-awaited async storage and insists on a specific policy message rather than accepting legitimate earlier compiler rejection. Source inspection reconfirms this outstanding test issue; it was not executed to completion in this investigation.

## Next work justified by evidence

Fix embedding record typing and range-addressed preservation; generalize preservation dependency projection with regressions; implement generation-scoped transport Session ownership and isolation tests; restrict expression effect roots while preserving transitive checks and compare facts broadly. Keep effect-loop/state-join cost and repeated diagnostic hashing as separate compiler performance findings, not claims that the already-addressed rename or nominal bugs remain unfixed upstream. Adopt only a verified exact upstream revision when supplied, then rebuild matching package artifacts and rerun standard bounds. No full migration or product acceptance is established here.
