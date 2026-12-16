# Framework regression tests

White-box construction, composition, checkpoint/runtime and packaged controller fixtures belong to the framework, not illustrative application sources. They are hard copies of the current integration tests, with paths changed for framework ownership. Inference/provider boundaries remain explicitly mocked; no paid inference, data reset, new scenario acceptance or visual review is implied.

## Short feedback first (no device or inference)

```sh
python3 tests/check.py --list
python3 tests/check.py construction
python3 tests/check.py structure       # structural editing and live refinement policy
python3 tests/check.py storage-host    # the framework store module through the production binding
python3 tests/check.py interaction
python3 tests/check.py surface
python3 tests/check.py catalogue
python3 tests/check.py composer-prepare  # compilation only, no pass/snapshot claim
python3 tests/check.py composer:clocks   # one assertion group, not the combined batch
python3 tests/check.py pair:clock       # exact validated composer snapshot required
python3 tests/check.py catalogue:timers
python3 tests/check.py renderer-admission
python3 tests/tools/test-observation-store.py
node tests/tools/test-logging-admission.js
```

`python3 tests/tools/test-provider-authority.py` compiles one provider-bearing composition through the
production stages and mounts the emitted pair: grant, host classification, captured epoch, Session
lifetime, invocation window and send/reply correlation decide every call before it leaves and before a
reply is published. A refusal dispatches nothing and changes no business result. `UiSession` installs the
host Session facts at every serialized transition that can send and again before a reply is delivered,
and `CapabilityRegistry` publishes the host-configured provider deadline as the window of each disclosed
function, so a grant, epoch, lifetime or window that moved while the call was in flight decides the reply.
`python3 tests/tools/test-catalogue-runtime.py` proves the same admission for a model-authored effect: each
catalogue section is assembled through the production composer and compiled by the production compiler, and
every provider exchange (`calendar_event`, itinerary navigation and scheduling, reminders, dose
reconciliation, the descriptor panel) runs the emitted send and reply blocks of `core/execution.deal`
against the issued operation the Bind stage issued for it. The section declares each provider attempt it
dispatches (`screens.Instance.dispatches`), so assembly writes that operation's own record — status,
sequence, phase and the recorded expiry prerequisite — on the start its guard accepted, joins the record to
the instance's resource map and advances the revision on exactly the downstream edits of its dependency
set. A written (custom) fragment's effect is linked the same way: assembly decides the link over the
effect's transitive call closure, so a frozen contract call the effect reaches through a helper of its own
fragment is linked and wrapped in the same admission as a call the effect performs itself, and the
composed admission record of that wrapper is named after the instance that declared the action, so two
written sections whose effect actions are named alike emit distinct records and still compile. The facts
name the target a captured function value holds — a local initialized from a declared helper or from an
imported frozen member, and a record field holding either — so a call through that local or field is a
call path of the closure too, and a frozen member captured into a local and awaited is admitted instead of
being refused; every path a reachable function mentions is inspected, reads and writes included, so a
frozen function an effect names without calling it through the naming local is refused with its instance,
action and member, and a call through a value no analysis can name — a callback parameter, an element of a
container, or a member of a table, of a declared class or of a value the checker could not type, which may
hold a function value — is refused with its instance, action and callee instead of being emitted as a
wrapper no issued operation admits. The confirmation snapshot a written effect asks about is the JSON
array of the binding's argument sources at every arity, so a zero-argument operation asks about the `#[]`
snapshot the host publishes for that call. The item
asserts that an ungranted module, a function the
host publishes no classification for, an unconfirmed, stale or denied mutation and a passed absolute window
dispatch nothing, that a duplicate pending tap dispatches nothing while the call already in flight still
publishes, that a zero relative window refuses the reply rather than the send, that a grant, epoch or
Session lifetime that moved during the call publishes no result, and that a committed edit of the
operation's dependencies makes the admitted invocation obsolete while an explicit retry dispatches the live
argument. It also asserts that a tap on a second lane that dispatches the same issued operation while it
is in flight commits no private attempt of that lane — the calendar group taps a reminder row during an
`Add event` call and then schedules that row once the call settled — and that a relative window captured in
another Session clock period publishes nothing on either route. Its calendar group states each function's
class beside the frozen contract it supplies, as the host discloses it, so a tap is admitted on its grant,
and re-publishes the calendar call as mutating to drive the confirmation, stale-approval,
denial and undisclosed-classification refusals on the same main lane; the custom group drives the grant,
confirmation, denial, Session-period and downstream-invalidation decisions for two written sections' own
provider calls, the zero-argument snapshot the host approves as `#[]`, the admission of a captured frozen
member, of a helper reached through a captured function value and of a helper kept in a record field and
called through it, and the refusals of an effect that calls through a value no analysis can name — a
callback parameter, an element of a container and a record field no initializer named. A written effect a
composed admission refuses before the call leaves the lane settles its invocation as the failure `error`
with the located code and message the writer records, while the result that writer already published
stands and no call is dispatched; only an obsolete invocation settles `stale`, which keeps the unknown
outcome for undecided external work.
`python3 tests/tools/test-capability-boundary.py` also proves the host dispatch boundary: a provider
publishes its per-function read or mutating class beside the version-1 contract it discloses, never as a
field of the public record, the registry derives the class of every accepted function - locally registered
or discovered - from its provider disclosure, and a
mutating or unclassified function is refused with `DENIED` before a local provider is invoked unless the
frozen request determines that exact operation or an approved host confirmation names its target and
validated argument snapshot. A denial is final, a stale approval no longer correlates, and an approval of
another snapshot dispatches nothing, so a model-authored effect cannot dispatch a mutation on a module
grant alone. The item drives the production decision with registry-shaped calls and asserts the registry
delegates to it before anything is pending or invoked (`dispatch-wiring`), so removing that call site fails
the item instead of passing on the unit alone. The item's own Kotlin harness is the same
content-validated compiler artifact as the other harnesses: an unchanged source set reuses the compiled
harness, and the boundary matrix still runs on every invocation.

`python3 tests/tools/test-provider-failures.py` compiles and executes the one production decision that turns a
provider failure into the transport's typed failure, then pins the two Android-only call sites from production
source: `CapabilityService` publishes the provider's own code and message across Binder and `CapabilityRegistry`
publishes a local or Binder answer unchanged with the outcome it could decide, shortened only to the configured
`failureCodeChars`/`failureMessageChars` width. A refusal or a provider's own answer is definite; only an external
mutation whose transport failed after the call left the lane is `unknown`, and the callback guard keeps every
reply with the invocation that issued it. `UiSession` records that outcome in the observation instead of
reporting both cases as `failed`.

One lane per invocation, a **per-lane command-tree bound** (40 seconds by default; the catalogue
lanes take 840-1920 seconds and the composer lanes 418-1876 seconds because their cold compiler
preparation and assertion stages are larger, the renderer-rules lane takes 120 seconds because it compiles
its JVM harness first (measured 34.8 s, 33 s of it compilation), the stage-orchestration lane takes 1070
seconds because its inner fake-build caps sum to 1060 s, the cache-control lane takes 4790 seconds because
its fake harness caps sum to 4780 s, a
`build:`/`isolation:` lane takes its stage's own declared bound plus 30/60 seconds, and a `boundary:`
or `boundary-plan` lane takes the standalone proof's declared bound), no automatic broad gate or build.
Full logs and exit/timing receipts are kept in ignored `build/verification/short-checks/`.
A timeout is a failure, not a negative-control pass. Earlier validated compiler artifacts survive;
fix/profile the named stage instead of restarting a whole gate. Preparation alone is not verification.
No claim that every cold compiler stage finishes within this bound: unresolved expensive stages stop.

Library `build.sh` now has independently content-validated stages, one declared preparation bound per
stage in `tools/stage-bounds.txt` beside the coldest cost measured on this toolchain with the gate's
`JAVA_OPTS=-Xmx768m` (the Kotlin stage is the widest at 142 s idle and 295 s on the loaded gate host
against its 600 s bound); a single
shared default could not contain the coldest stage, so the gate stopped inside a stage instead of
reporting a real failure. `build.sh` refuses a stage it declares no bound for, and the
isolated proof and the short-check lanes derive their outer bounds from the same declaration. Separate
Java/mechanism/Kotlin outputs, and assembly into the existing packaged paths. A policy change does not
force Java/Compose recompilation. Missing/corrupt outputs, changed source, toolchain or command invalidate
the owning stage. Every stage clears its own generated outputs before compilation; stale deleted classes
cannot leak into an AAR. Renderer conformance and test assertions are never cached.

```sh
python3 tests/check.py build:java_base    # then mechanisms, kotlin, generation, discovery,
                                        # assistance_policy, logging, protocol, assistance, package_aar
python3 tests/check.py boundary-plan
python3 tests/check.py isolation:java_base  # same stage sequence, isolated sentinel tree
python3 tests/check.py boundary:calendar    # selected proof only, not all seven demos
# Optional mutation audit, separate from the default gate:
python3 tests/tools/test-verification-seams.py --list
python3 tests/tools/test-verification-seams.py --seam attempts
python3 tests/tools/test-verification-seams.py  # all mutation controls
```

Selected build stages require validated predecessors, not merely existing directories. Boundary
preparation retains its own isolated outputs, never canonical compiled outputs; final digest comparison,
input auditing and negative controls remain mandatory. Demo proofs validate APK output content too.
Library/composer/construction/catalogue caches store compiler artifacts only; assertions run on every check.
Seams are selectable, hold the common lock and default to the widest owning lane's declared bound
(currently 690 seconds), because a mutated source makes the owning test recompile cold; a seam may name a
smaller bound and `--seconds` raises the ceiling for one run, so no control outlives the bound the run
allows; infrastructure exit/timeout never counts as an observed broken rule. Interrupted mutation journals
are recovered only while the seam is still in progress: the working file must still carry the mutation the
journal recorded and the backup must still be the bytes HEAD records for that path. A journal that a later
commit or edit made stale is refused as a blocker and kept as evidence, never replayed over the tree.
`DEAL_BUILD_PLAN=1` previews library stages without compiling; `DEAL_BUILD_COLD=1` refuses artifact reuse.
These are preparation/diagnostic controls, not substitutes for the complete gate.

`python3 tests/tools/test-session-lifecycle.py` runs the pinned upstream compiled-state and Session
lifecycle assertions against embedding's real pack and host, loading renderer admission and its issued
projections before mounting. Only the synthetic numeric component and payload-free Button dispatches
are adapted to the real pack ABI; upstream assertions remain intact and the dependency checkout stays clean.

## Legacy broad commands (explicit, not the short feedback path)

From the framework root:

```sh
# During host/discovery/assistance development: packaged library + six focused checks.
# Does not dex, build an APK, install anything or contact an inference backend.
bash tests/host.sh

# Final deterministic gate: build the test APK once, then behavioral regressions
# and standalone-boundary checks (including their negative controls).
# Production-seam mutation audits are separate opt-in runs.
bash tests/host.sh gate
```

Both commands fail immediately with exit 75 if another build/check owns the output lock. They print
stage, elapsed seconds and exit status; a stage timeout fails rather than counting as a negative-control
pass. The runner holds the build lock across its tests so no cooperating build replaces their inputs.
`DEAL_BUILD_LOCK_HELD` is an internal child-build marker; do not set it manually. The legacy wrapper's outer limits remain 120 seconds per focused item, packaging 30 minutes and
90 minutes for the broad gate; the new library-stage bounds still apply inside them. These are local
compiler/CPU limits, not device waits, and are not promises of speed. Prefer the short lanes above.
Use `set -o pipefail` when piping either command into `tee`.

The original final-gate commands remain supported, but do not protect the interval between build and
tests from another build:

```sh
JAVA_OPTS=-Xmx768m bash demos/build.sh tests
bash tests/run.sh
```

`tests/run.sh` takes the build lock for the whole lane and then runs its items as seven declared
concurrent sequences (`composed`, `generation`, `catalogue`, `catalogue_runtime`, `constructive`,
`contracts`, `policy`) plus the exclusive items that must see no other item's work. Every item keeps its command,
bound, assertion and receipt; only the wall time overlaps, and every `start`/`exit`/`elapsed` line is
prefixed with the sequence that reached it. Sequence membership is by shared output tree, never by
subject, and no sequence is longer than the tree its items write: the composer owns `composer-test`
and its private pair trees, the generation cutover owns `generation-entry`, `composed-executable` and
`emitted`, and each catalogue harness, the construction and constructive harnesses and the policy
lanes owns a staging tree nothing else names. A sequence reads what the item before it in the same sequence wrote. The
exclusive items run on an idle host, in order: the vocabulary item (it compiles through the composer's
staging tree and writes `composed-executable`, so it observes both of the sequences that own those
trees), the two fake-build harnesses (whose inner caps observe a hang at 4-8 seconds), the standalone
proof. Production-seam mutation audits run only when explicitly requested, not in this gate.
A sequence stops at its
first failing item, and no exclusive item starts behind a failed sequence, so a failing gate reports
only items it observed. Historical timings below predate removal of the matrix and default mutation
audit; they are not measurements of the current gate. The concurrent phase took 330 s over the six
sequences it declared then and the exclusive tail 350 s while the demo and fixture caches were warm;
the constructive sequence is a seventh, measured at 39 s warm, still shorter than the longest declared
sequence, so it adds no wall time to the phase that sequence already bounds. One run whose demo
and fixture caches were all cold took 914 s of tail, 595 s of it the standalone proof repackaging every
declared demo target over the batch's two jobs; the proof now repackages over the three jobs the
production batch itself declares, which measured 68 s for the same seven targets against a warm
target tree. The same items one after another measured 2.4-2.9 ks, which no longer fits the wall bound
the verification gate gives this lane. The concurrency removes wall time only, never an assertion.

For ISSUE-0003 policy/composer changes, use the smaller lanes first (existing packaged compiler
classes are required; these do not rebuild the AAR):

```sh
python3 tests/tools/test-construction-contracts.py
python3 tests/tools/test-catalogue.py
python3 tests/tools/test-composer.py --contracts-only
python3 tests/tools/test-composer.py --pair clock
python3 tests/tools/test-catalogue-runtime.py --group timers
```

`test-interaction-contracts.py` compiles the chat projection, missing-need lookup with its cache and refusals, the
hole-body authoring rule and its reverts as one policy fixture, and `test-surface-script.py` drives the compiled
Surface exploration with a fake host: the 240-frame window, the six-button bound and the inclusive 120-frame
per-button bound (a change on frame 120 is admitted, frame 121 is not), with the driver pinning the exact frames
and presses each rejection spent so a narrower window cannot satisfy the cases. Each owns its own staging tree
(`interaction-tests`, `surface-script`) and neither writes a tree another item reads.

Composer `--pair` requires an exact input/output-validated snapshot from `--contracts-only`, or all six
current assertion groups (`validation`, `basics`, `clocks`, `operations`, `entries`, `presentation` via
`tests/check.py composer:GROUP`). Each group executes its assertions, every fixture call and its output
check remains, and the `custom-calculation` pair is assembled by the production custom writer. That pair
is replayed by `test-written-calculation.js`, which persists the written inputs, cold-restores the pair
with the calculation recomputed before its first tree, and refines a live store from the authoritative
record alone. `custom-gap-calculation` is the same written calculation as a gap section: it extends a base
composition that publishes a derived need, so the writer's calculation reads the reader alias family the
composition issued (`state.<getter>_display` under `state.<getter>_ready`), and the emitted pair is compiled
by its pair lane, which is the only assertion a compile-only pair declares. Group receipts record only
group-owned outputs, and a pair snapshot is issued only when all six inputs/outputs agree. It refuses
changed inputs, not stale assertions.
The default composer command compiles pairs with runtime/admission assertions plus the distinct
chat/card target, missing-target rejection and custom-gap calculation cases. The compilation-only
`boolean`, `written`, `operation` and `entries-empty` pairs are opt-in (`--all-pairs` or `--pair NAME`);
their source/assembly contract assertions still run by default. Each pair's production compile is a
content-validated artifact: unchanged compile inputs and byte-identical outputs are reused, while
every selected pair's assertions still execute on the result.
Generation and catalogue runtime each own one sequential, long-lived test compiler JVM
(`CompileWorker` calling the unchanged `CompileComposer` entry). A cache miss still clears its private
output and performs a real compilation; no checker verdict or assertion is cached. Each request keeps
its existing time bound. Timeout, disconnect or worker death fails the request without retry and kills
or reaps the worker; harness exit closes its owner pipe. Ordinary source rejection can be followed by
another independent compile, with stdout/stderr framed separately for each request. The cache suite
exercises rejection isolation, timeout, worker death and owner cleanup. After generation/catalogue
preparation, `node tests/tools/test-compile-worker.js` (under the build lock) additionally compares every
emitted byte with fresh JVM compilations of two alternating apps, including recompiles after rejection.

The pair lanes write only their own `build/v08-cutover/composer-pairs/<pair>/` tree, so the default run
drives three of them at a time (`PAIR_WORKERS`); `numeric` stays serial and last because the persistence
item replays the pair it leaves in that tree, and no lane republishes a pair outside it. A pair's
compiler call is bounded at 120 s because three lanes now share the host where one did before, and a
lane names itself in every `composer stage` line it prints; a failing lane is reported by name and fails
the run after the lanes already started are reaped.
Catalogue runtime groups are `timers`, `reading`, `quick`, `points`, `ideas`, `drafts`, `day`,
`calendar`, `descriptor`, `custom`, `live`, `probe`, `aggregate`, `lists`, `issued-bodies` and `contracts`;
`local` runs every local group, and the default runs all of them. `descriptor` drives the issued descriptor
panel, `custom` the written fragment's own provider effect, `live` the public-probe live figure (including its
search-mode polling interval) and `probe` the shipped probe binding's destination, media-type, encoding,
depth, character and path policy. Local groups compile separately to avoid a single quadratic-sized combined
fixture; no assertions are dropped. Syntax calls share one JVM transport, never cached assertion results. The
`calendar` group is the disclosed-operation lane: it compiles the composition that carries the calendar
event, the per-row reminder scheduling, the dose calendar reconciliation and both itinerary integrations,
configures the frozen contracts on the host sandbox, and drives each control through the packaged session
against a stubbed adapter, so the dispatch, the recorded pending attempt and the reply reconciliation are
executed rather than inspected.
These four Python harnesses check dependency pins and take the repository build lock (busy exit 75).
Each subprocess tree is bounded (normally 120 seconds, the construction-contract lane 1800 seconds, the
catalogue contract lane 1800 seconds, the interaction lane 270 seconds, the structure and storage lanes
1800 seconds, the Surface-script lane 360 seconds, the catalogue runtime lane 420 seconds per section group
and 1500 seconds for the `all` and `local` bundles, one composer group's settle deadline 600 seconds
inside the 660 second stage that starts it, the composer worker reap wait 5 seconds, the constructive
Food/Equipment lane 720 seconds,
one composer pair's compiler call 300 seconds since three of them share the host, a fixture Java compile
90 seconds and a cold fixture module graph 300 seconds);
timeouts fail, and terminate descendant JVMs too. Those bounds and the shared preparation bounds are
declared once in `tests/tools/lane_bounds.py` and `tests/tools/host_check.py`, which the harnesses pass to
their own calls; every `tests/check.py` lane over one of those harnesses derives its outer wall from the
same declaration, so a lane always contains the stages its harness declares and the harness names the
stage that overran instead of an outer lane timeout. `tests/tools/test-build-stages.py` re-derives that
containment for every catalogue group, contract, construction, composer and pair lane, and refuses a
harness that passes a literal bound beside the declaration or compiles a stage on the default instead
of the bound its kind declares.
Full/default commands remain longer than focused
lanes. Do not run them concurrently with packaging or edit their inputs during a run.

`bash demos/build.sh library` builds/extracts only the public AAR for direct local policy checks. It
skips dex and test APK packaging; it does not replace the final deterministic gate.

Demo packaging caches Kotlin/D8 outputs separately from APK resources/assets. A forced boundary
repackage still links resources, assembles and signs the APK, but unchanged sources, generated R/config,
classpath entries and compiler tools reuse bytecode. Missing or modified cached outputs force compilation.
JAR entry content, not ZIP timestamps, determines bytecode-input identity. Cold builds still compile every
required demo.

The boundary proof repackages its pending demo targets in one lock-holding build with
`DEAL_BUILD_JOBS` targets at a time (`DEAL_DEMO_JOBS`, default 3, the same ceiling the production batch
declares, bounded by the pending count and the CPU
count). The job count and the target list are validated before any batch job starts, and a repeated
target is refused. The shared runtime and embedding dex are prepared once on the serial lane before the
batch, so no job rebuilds a directory another job reads; every target keeps its own build tree and its
own R argfile, so every target is still compiled, dexed, packaged and signed from the AAR extraction and
only the order is concurrent. A failed target fails the batch and every target's log is printed in target
order. A pending target's previous package is removed first, so the package the proof accepts is one this
build produced. The `tests` target shares the composed executable with the cutover items and no demo
target does, so it is never one of a batch's jobs: a batch that names it overlaps its demo targets and
then runs the test target once on the serial lane, after the batch. Every demo target is the host profile,
so the batch's profile check is a tripwire for a future provider-profile target rather than a live branch.

The same batch is also the default of `demos/build.sh`: a caller that names two or more demo targets and
no `DEAL_BUILD_JOBS` gets `min(cores, 3)` jobs, measured on this toolchain at 230 s for three targets one
at a time against 135 s over three jobs, which is the difference between the deterministic gate finishing
inside the wall bound it is given and not. It overlaps targets only: every target keeps its own build tree
and the one lock-holding build still compiles, dexes, packages and signs each of them. A caller that sets
`DEAL_BUILD_JOBS=1` or names one demo target keeps the serial lane, in the caller's own order, and a batch
refuses a repeated target before any work instead of racing one build tree.

Every package a gate build produces also hands the boundary item its validated compile key
(`tools/boundary-proof.py --record`), so a lane that already repackaged a target from the AAR extraction
does not compile identical inputs again: the boundary item repackages only a target no build has proven,
while its declaration audit, AAR-extraction comparison and negative controls still run in every lane, and
a changed input, AAR or package byte invalidates the recorded proof exactly as before.

The renderer rule lane also caches compilation by exact source, classpath and toolchain content, with
separate outputs for each negative-control mutation. It always runs all three assertion executables;
assertion failures are never cached as successes. A first-seen mutation still requires compilation.
`tests/run.sh` prints start, exit status and elapsed seconds for every item; optional seam audits report
each mutation's elapsed time, and boundary proofs report isolated-library and demo-packaging time. The cheap cache-control lane is `python3 tests/tools/test-build-cache.py` (fake compiler
mechanisms only); it checks reuse, source/classpath invalidation and damaged/deleted outputs without a JVM.

`DEAL_ROOT` and `DEAL_UI_ROOT` accept absolute override paths and default to the framework's `dependencies/deal` and `dependencies/deal-ui` independent ignored checkouts. Run `python3 tools/dependencies.py setup` first; the test runner verifies exact lock pins and rejects tracked dependency edits. Tests use the compiler classes built by the framework library build; upstream compiler build outputs are not required. `tests/run.sh` changes to the framework root and works from any caller directory. Individual test tools assume that root as working directory.

Test APK packaging (`bash tests/tools/build-cutover-test.sh`) now validates four independent artifact stages: resources, test Kotlin/JAR, DEX and signed APK. Unchanged stages are reused, damaged outputs invalidate their owner, and a timeout retains validated predecessors. Bounds are 90/480/150/90 seconds respectively for resources, Kotlin/JAR, DEX and packaging
(`DEAL_TEST_COMPILE_SECONDS` adjusts the Kotlin bound); each is above twice the coldest cost the
gate measured with its own sequences beside it (24.7/220.2/41.4/29.8 s on 2026-11-26, against the
earlier 30/240/45/30 s that left packaging 0.24 s of headroom), the Kotlin bound covers a cold compile of
the instrumentation source set with the Compose compiler plugin, measured at 127 s on this toolchain, and
a bound is preparation only because no assertion result is ever cached. The standalone boundary's own preparation bounds are derived from that same declaration on a cold tree: 1350 s for the isolated library build (the sum of the declared stage bounds plus the conformance slack, against 136 s measured for one full build) and 1260 s for one demo-packaging batch (900 s declared floor against 327 s measured for the seven declared targets over the two declared jobs, or 180 s per target when a host or `DEAL_DEMO_JOBS=1` runs the batch serially), so one cold proof is bounded at 2670 s in `tests/tools/test-standalone-boundary.py`. The isolated build and the demo batch share no output tree, so one proof prepares both at the same time, each still under its own bound and its own named stop: one cold proof measured 146 s end to end, 117 s of it the isolated build and 82 s of it the batch, prepared together. `DEAL_TEST_KEYSTORE` selects an existing debug signing key explicitly; it never changes an installed package's signing identity or resets data. Device assertions always run separately. For diagnostic gate resumption, `DEAL_GATE_FROM=tests/tools/<script>` starts an explicitly labelled segment, not a complete gate pass: the named item and the items after it in its own concurrent sequence run, no other sequence starts, the exclusive items still run afterwards, and only a name no item of the lane declares is reported as an unknown segment (exit 2).

Android instrumentation sources are in `tests/android/`; the APK is `build/v08-cutover/device-test/tests.apk`. Installing/running is explicit, never part of the build. Device construction can be selected with `-e construction true -e mode ordinary` (also catalogue, mixed, partial, syntax-recovery, gap-reader, money, time, lazy-formula); `-e providers true`, `-e targets true` and `-e storage true` isolate the other nonvisual groups. Selected groups are not the complete device suite. Existing package names and private test-resource cleanup behavior are unchanged. `-e timer true` runs the production-renderer Timer check in `TimerPainterChecks.kt` (`adb shell am instrument -w -e timer true dev.deal.cutover.tests/.CutoverInstrumentation`): an epoch deadline counts down and an epoch origin counts up while visible, a pre-1970 origin paints its whole elapsed span, the lifecycle owner around the renderer leaving `RESUMED` freezes the painted second while the page stays visible (an ungated tick loop moves it), returning recomputes from the presentation clock without replaying the hidden seconds (the first reading after `RESUMED` that leaves the frozen one is compared with the clock, so a renderer that resumes its frozen reading stays more than the one-second tolerance off instead of converging), a reached deadline paints zero from its deadline and stays there, ticking dispatches no action, and removing the node stops painting. The same check fails against the removed epoch-division painter.

Generation and catalogue runtime reuse content-validated pair compilations via `tests/tools/compile-pair.py`.
The key and validation include candidate source/metadata, provider declarations, target/freshness,
compiler classes, JDK, UI modules and packaged declarations/projections. Cached output bytes
are validated before copying into the caller's tree; failed compiles retain no valid cache record.
Runtime sessions, admission checks and assertions execute afresh, never from cached verdicts.

The generation harness does not compile a valid app merely to inject a scripted source rejection:
syntax-stagnation/progress and selected checker-failure recovery cases inject that rejection directly.
Accepted final candidates still compile and run isolated checks; raw-region parser, UI-location,
guidance and payload failures still exercise real parser/compiler boundaries. Format variants keep
their distinct input/recovery assertions but share an identical final candidate's cached compilation.

Do not overlap rebuilds with tests. The generation cutover publishes into
`build/v08-cutover/composed-executable/` and clears that publication at each mode; private validated
compile artifacts live under `build/verification/pair-cache/`. The vocabulary item writes the same
publication tree from the composer's staging directory. Rebuild the composer fixture before probes
that depend on it.

## Verification items

`tests/run.sh` is the deterministic gate. Besides the domain regressions it now runs:

- `tools/preservation.py begin|end` around the whole lane: original request bytes, saved sources,
  grants and failed evidence are snapshotted and verified as retained. `test-preservation.py` proves
  deletion, rewriting, revocation and identity loss fail, then restores them.
- `test-standalone-boundary.py`: the declared library input set (tools/library-inputs.txt) is
  audited, an isolated library build with access-failing `demos`/`tests` sentinels must reproduce
  the packaged class and asset content digests, demo and test targets must declare application
  sources plus the AAR extraction, and both negative controls must fail naming the offending path.
  The isolated proof is cached by validated input fingerprint and is invalidated by any input change.
- `test-observation-store.py`: the retained observation store over one directory — trace selection, a
  page continuation that an append cannot disturb, their sixteen-entry bound and invalidation on clear,
  the artifact digest and truncation marker, recording loss that recovery cannot erase, the recorded
  health snapshot, whose unreadable record reports the logger incomplete and active, and a retained line
  the caller's reader cannot parse, which reports the page incomplete instead of a complete page that
  omits or carries it, on the select-all page as on a trace-filtered one. The Android adapters supply
  the stored event format, the sandbox and the record they write; they decide no store policy of their
  own.
- `test-logging-admission.js`: the one event normalizer of `core/logging.deal` over the declared Event
  field domain — time and elapsed are decimal millisecond strings, durationMs is finite and
  nonnegative, version, sequence and bytes are nonnegative integral, every event carries version 0 when
  no publication version applies and the produced or published Session version otherwise, and a record
  outside the domain is refused by the field it violates and becomes recording loss instead of an
  event. The sink's own admission is pinned from production source: the event default and the
  dropped-record event are version 0, no -1 survives, the refusal is read from that normalizer and
  appends nothing, and the sink rewrites no field the normalizer decides.

`test-verification-seams.py` is a separate opt-in mutation audit. It breaks selected production
seams, requires the owning deterministic test to fail, and restores the bytes exactly. The default
gate retains only its interrupted-mutation recovery at startup: a journal is recovered only while
the recorded mutation is still in place and its backup still matches HEAD. A journal made stale by
a later commit or edit is refused rather than replayed over delivered work. The audit establishes
test sensitivity to its selected mutations, not completeness of product coverage.

There is no requirement-coverage matrix or numeric completion score. Read the behavioral tests and
the separate acceptance criteria for the evidence each run actually supplies.

Evidence stays classified: deterministic results prove wiring, contracts, budgets, admission and
persistence logic; device, live-provider/inference and human visual gates are separate opt-in runs.
The scenario runner's typed journey assertions are in `tests/android/CutoverInstrumentation.kt`
(`scenarios=<file>`); their results are not implied by this lane.

## Original acceptance scenarios

The tracked [scenario inputs and acceptance criteria](scenarios/README.md) are in
`scenarios/requests.json`. They are separate opt-in acceptance work, not default
mocked regression passes. No historical build output is needed to recover inputs.
