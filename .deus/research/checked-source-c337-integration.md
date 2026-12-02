---
kind: research
id: checked-source-c337-integration
created_at: 2026-12-02T19:07:53Z
updated_at: 2026-12-02T19:07:53Z
status: blocked
references:
  - dependencies.lock.json
  - docs/spec-v0.8.md
  - tools/FragmentAnalysis.java
  - core/composer.deal
  - tests/tools/fixtures/constructive-runtime.deal
question: Which checked-source migration failures remain after adopting compiler c337faf1?
mode: local
provider: local-tools
sources:
  - dependencies/deal/deal/amend/EffectAnalysis.java
  - tests/tools/test-constructive-runtime.js
  - tests/tools/test-catalogue-runtime.js
  - tests/tools/test-generation-cutover.js
gaps:
  - No passing full migration gate or complete emitted-pair acceptance.
  - Provider and composer declaration closures remain incomplete.
  - Reader aliases that converge on one publisher fail checked renaming.
  - Standard composer deadlines still fail; Session reuse remains deferred.
---

# Adopted revision and completed framework corrections

DEAL is pinned at `c337faf1e9135d6b8419cc36922060dc62d801ea`; Deal UI remains at `f9086bccf341bfb7862c6dd4847ef188bf0ff73a`. Both independent checkout pins validate. No upstream source edits or timeout increases were made.

Separate commits fix:

- `1efee8e`: seed expression checking receives the composer-owned `capturedTime: number` binding. The omitted-seed-timestamp entries regression passes.
- `d06b55a`: source assertions follow compiler-preserved literals, grouping and quoted preservation keys; no production printing workaround.
- `125e629`: storage callback control uses supported `map`, not unsupported `forEach`; the constructive Record control contains its required checked assertion.
- `42b298a`: catalogue `Entry[]` literal checking receives actual nominal declarations.
- `75d72c8`: ownership checking receives issued reader port types, including derived readiness families.
- `ace2bf4`: the namespace-valued-local negative expects the compiler's E3001 rejection, not an obsolete indirect-call diagnostic.
- `a9ec041`: scalar/text provider parts carry imports separately and emit them before nominal declarations.

Library build passes after these changes. Composer preparation passes. Construction contracts, catalogue contracts, catalogue-runtime `contracts`, focused seed initialization, and syntax-stagnation/progress checks pass at their recorded revisions. Fragment differential semantics, source edits and imported-nominal reproduction passed after the pin upgrade. These are not a full integration pass. Evidence is retained in ignored `build/compiler-c337/`.

# Concrete compiler blocker: a break exit loses a borrowed alias

A direct public-API reproduction, without any embedding adapter, checks this valid source:

```deal
export class AppState { menu: number[]; }
export function probe(state: AppState): number {
  let held: number[] = [];
  let n: number = 0;
  while (n < 1) {
    held = state.menu;
    if (n === 0) { break; }
    held = [];
    n = n+1;
  }
  held[0] = 9;
  return held.length;
}
```

Observed through `SourceAnalysis.check` and `EffectAnalysis.summarize`:

- Checking diagnostics are empty.
- Summary unknowns are empty.
- Writes include local binding assignments and array allocation roots, but no binding-rooted write to `state.menu[]`.
- Compiling and executing the same function with `menu: [1]` changes the original element to **9**.

The existing constructive negative also reports `ACCEPTED`. `FragmentAnalysis` excludes allocation-only writes from borrowed-resource writes, as required for genuinely fresh copies; the compiler's omission therefore reaches admission. Recovering the missing exit alias in the adapter would duplicate compiler flow semantics and is not an acceptable fix.

The compiler implementation currently stops a block for direct break/continue statements but does not propagate an abrupt completion out of an `if` branch. Its loop iteration can subsequently overwrite the borrowed alias with the unreachable allocation. This is a source-inspection explanation, not a claim that every loop/exception issue has the same cause.

Reproduction artifacts: `EffectExitProbe.java`, `effect-exit.log`, `effect-exit-runtime/probe.deal`, `effect-exit-runtime.log` under the evidence directory. The runtime receipt is `STATE_MENU_AFTER=9`.

Other constructive differences are not all defects: a fully resolved local function value and a fully inspected custom method may now be valid rather than categorically indirect. Several safe try/length controls are conservatively refused. Existing assertions remain intact pending semantic classification; they were not weakened into a green suite.

# Remaining framework failures, not attributed to the compiler

1. **Non-injective reader qualification.** Catalogue lists now instantiate and the basic list pair compiles. The later trips assembly fails E2002/duplicate properties: distinct reader aliases (`start`, `deadline`) rename to the same publisher family (`f_section_fuel_goal_value` and readiness companions). Renaming two declarations to one is invalid. Binding references must be projected onto a single checked declaration rather than treating this as a compiler rename defect.
2. **Provider/composer checking closure.** Calendar assembly lacks frozen `host/calendar` declarations and composer-owned `sameSnapshot`, `invocationCurrent`, `expireOperations` context. Text/scalar generation progresses beyond the import-order defect but stops at `Owner reducer has an unverified write summary: parts.start_text_0`. Invalid full closures deliberately remain indirect; do not suppress unknowns or fabricate purity for composer hooks.
3. **Transport/settlement costs.** Standard composer groups still reach the 15-second syntax transport or 120-second settlement bound. A captured six-request clock batch replay used approximately 15.6 seconds of main-thread CPU with equal outputs; this establishes substantive work near the bound, not exclusive attribution for every timeout. Session reuse is explicitly deferred.

The original full deterministic gate failed across constructive, contracts, catalogue, catalogue runtime, composed and generation lanes. Subsequent targeted checks establish the fixes above, not a replacement full-gate result. Full gate, full pair/runtime acceptance and original-four acceptance remain outstanding.
