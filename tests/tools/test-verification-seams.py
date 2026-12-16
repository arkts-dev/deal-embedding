#!/usr/bin/env python3
"""Verification-of-verification: break a production seam and observe the owning deterministic
test fail, then restore the exact bytes. This is an opt-in audit, not part of the default gate.

A control names the command that observes the rule it breaks: the whole owning item where that is
cheap, or the subset of it the broken rule is asserted by (a named generation mode, a source-level
call-site half) where the item's full matrix would spend the lane's budget re-proving unaffected
rules. The subset is still the owning item's own production path and assertion; no control asserts
anything the owning item would not. A narrowed run keeps no retained pair, no receipt and no source
digest, so it can never stand in for the lane's full pass or replace another run's pair.

Each control mutates a real produced or compiled artifact, not a fixture: a prop-constraint
projection, the generated card profile, a compiled policy bundle, a shipped run-time rule.
A mutation that the owning test tolerates means that family is not actually covered, so the
control fails loudly instead of claiming coverage. These controls establish test sensitivity only
for the mutations they exercise, not completeness of product coverage.

A crash cannot be caught by `finally` alone, so the bytes about to be replaced are journalled
under build/ first - with their mutated spelling and the commit they came from - and restored by the
next run before any control executes. Recovery completes only a seam that is still in progress: the
journal's backup must still be the bytes HEAD records for the path and the working file must still
carry exactly the seam's mutated bytes. A journal that outlived a commit to the same path is stale,
and recovery refuses it with a blocker instead of reverting the committed work. A control may also name
`expect`, a fragment of the owning test's failure output: an unrelated failure then does not count as
observed. A control does not undo the files its owning test wrote while the artifact was broken, so an
owning test records the digest of its emitted pairs only after every mode passed: a pair the broken run
re-emitted keeps no source record, and every reader refuses such a pair instead of accepting it as
produced by the packaged sources. A control may also edit a source file whose owning test recompiles it,
which is how the Session cursor validator is broken.

An artifact control names either the exact `old` text to replace with `new`, which must occur exactly
once, or a substring of the statement's own source `after` attribution, with `match` for the statement's
shape and `mutate` for the `(search, replacement)` pair applied once to it. A bundle compiled from a whole
module graph numbers its statements globally, so an exact `old` moves off its statement whenever a module
numbered in the same build changes how many statements precede it; an attribution does not move when
another module does, and it has to name exactly one matching statement. An edit above the statement in
its own source file does move it, and that needs a re-pin.
"""
import argparse
import hashlib
from host_check import prepare, run as bounded_run
import lane_bounds
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
# A control's bound only has to outlive its owning test, including that test's own cold preparation: a
# mutated `core/` source invalidates the owning harness's fixture compile, so the widest owning items are
# the construction and catalogue contract lanes. That width is derived from the declaration those lanes
# are built from rather than restated here, so a widened preparation or assertion bound cannot leave a
# control reporting an infrastructure timeout instead of the broken rule. `TIMEOUT` is the default control
# bound, and a seam may name its own smaller bound; `--seconds` raises the ceiling for one run. No bound is
# ever above the ceiling this run allows.
TIMEOUT = max(lane_bounds.construction_lane(), lane_bounds.catalogue_contract_lane())
BACKUP = ROOT / 'build/verification/seam-backup'
JOURNAL = BACKUP / 'journal.json'

SEAMS = [
    {'id': 'prop-ingress', 'family': 'prop-predicates', 'path': 'build/embedding-library/generated/PackProjections.kt',
     'old': '"Progress.maximum" to "positive"',
     'new': '"Progress.maximum" to "finite"',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The Session-boundary half of the same rule: the compile-time projection above only reaches the
    # renderer's ingress. The positive class is the rule that refuses Progress.maximum = 0 before a
    # candidate commits, so weakening it in the admission mechanism must fail the Session item.
    {'id': 'session-ingress', 'family': 'precommit-validation', 'path': 'android/assets/embedding/bindings/renderer-admission.js',
     'old': 'if (!(number !== null && Number.isFinite(number) && number > 0)) fault(null);',
     'new': 'if (false) fault(null);',
     'expect': 'rejected candidate committed: Progress.maximum = 0',
     'command': ['node', 'tests/tools/test-renderer-admission.js']},
    {'id': 'numeric-presentation', 'family': 'prop-predicates', 'path': 'android/src/rendering/NumericPresentation.kt',
     'old': 'BigDecimal(value.toString()).setScale(decimals, RoundingMode.HALF_UP).toPlainString()',
     'new': 'BigDecimal(value.toString()).setScale(decimals, RoundingMode.DOWN).toPlainString()',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The painter's own time presentation: ClockText paints a minute of day as its HH:MM reading.
    # Restoring the numeric format the painter used to apply must fail the item that owns the rule.
    {'id': 'clock-presentation', 'family': 'renderer-painters', 'path': 'android/src/rendering/ClockPresentation.kt',
     'old': 'prefix + DraftConversion.timeText(minutes) + suffix',
     'new': 'prefix + NumericPresentation.format(minutes, "", "", 2, 0) + suffix',
     'expect': 'does not paint as 17:15',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The numeric field's display rule: the field shows the bound value's exact checked decimal
    # spelling. The retired zero-decimal format rounds a fractional measurement on screen, which the
    # item that owns the rule observes as the rounded text it refuses.
    {'id': 'number-field-text', 'family': 'renderer-painters', 'path': 'android/src/rendering/DraftText.kt',
     'old': 'fun fieldText(value: Double): String = identity(value)',
     'new': 'fun fieldText(value: Double): String = NumericPresentation.format(value, "", "", 1, 0)',
     'expect': 'a fractional field value was rounded for display',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The defect those two rules were repaired at is the painter's call site, not only the helper it
    # calls: restoring the numeric format the painter applied to a minute of day must fail the item that
    # pins the ClockText site as source, exactly as the helper mutation does.
    {'id': 'clock-painter-site', 'family': 'renderer-painters', 'path': 'android/src/rendering/DealRenderer.kt',
     'old': 'ClockPresentation.text(values.number("minutes"), values.text("prefix"), values.text("suffix"))',
     'new': 'NumericPresentation.format(values.number("minutes"), values.text("prefix"), values.text("suffix"), 2, 0)',
     'expect': 'does not paint a minute of day through the shared time presentation',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The same at the NumberField site: the retired zero-decimal format renders a fractional measurement
    # as an integer, which the item that pins the site as source observes as the call it no longer finds.
    {'id': 'number-field-painter-site', 'family': 'renderer-painters', 'path': 'android/src/rendering/DealRenderer.kt',
     'old': 'val text = DraftText.fieldText(value)',
     'new': 'val text = NumericPresentation.format(value, "", "", 1, 0)',
     'expect': 'does not paint the bound value\'s exact decimal spelling',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # The declared style family value reaches the drawing: collapsing the caption role back onto body is
    # the silent prop degradation the painter contract forbids, and the item that owns the text-family
    # presentation observes it as the caption it can no longer tell from body.
    {'id': 'painter-style-roles', 'family': 'renderer-painters', 'path': 'android/src/rendering/PaintStyles.kt',
     'old': '"caption" -> TextRole.CAPTION',
     'new': '"caption" -> TextRole.BODY',
     'expect': 'a caption paints the caption typography',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    {'id': 'event-events', 'family': 'event-payloads', 'path': 'android/src/rendering/EventPayloads.kt',
     'old': '"true", "false" -> EventPayload.Delivered(raw)',
     'new': '"true", "false", "maybe" -> EventPayload.Delivered(raw)',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    {'id': 'card-limits', 'family': 'card-profile', 'path': 'build/embedding-library/generated/PackProjections.kt',
     'old': 'const val nativeTimers = 3',
     'new': 'const val nativeTimers = 4',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    # AC-06's "attempts": the packaged generation entry charges one attempt per candidate check. The
    # anchored statement is `custom-writing.deal:1007 attempts = attempts+1`, the increment the
    # counted-check mode executes (the ordinary whole-generation loop; the whole-Surface loop's own
    # increment is a different source line and is not what this mode runs). That bundle is compiled from
    # the whole generation module graph, so its statement numbers are a global counter over every module
    # the compiler numbered in the same build and a hard-coded one moves off the increment whenever an
    # earlier module changes; the compiler's own source attribution names the increment instead. The anchor
    # names that source line, not its emitted column or statement number, so another module's change never
    # re-pins it; only an edit of core/custom-writing.deal that moves the increment, or a change to the
    # attribution the compiler emits for it, does. `expect` keeps a rebound anchor from passing on an
    # unrelated assertion. The command names that one mode: the unbounded matrix of the packaged entry
    # would otherwise let the control's own bound, not the broken rule, decide the outcome.
    {'id': 'attempts', 'family': 'checking-admission', 'path': 'build/embedding-consumer/assets/generation/custom-writing.js',
     'after': 'custom-writing.deal:1007:',
     'match': r'\$s\d+ = \(\$rt\.numOf\(\$[sg]\d+\) \+ \$rt\.numOf\(\$[sg]\d+\)\);',
     'mutate': (' + ', ' * '),
     'expect': 'candidate checks are counted as attempts',
     'command': ['node', 'tests/tools/test-generation-cutover.js', '--mode=success']},
    {'id': 'vocabulary-inventory', 'family': 'prop-predicates', 'path': 'ui/platform.dealui-pack',
     'old': 'pack version "2";',
     'new': 'pack version "2";\n\nexport component IntField { value: number; }',
     'command': ['python3', 'tools/vocabulary-inventory.py']},
    {'id': 'target', 'family': 'target-transport', 'path': 'android/src/rendering/IngressValidation.kt',
     'old': 'setOf("screen", "chat", "card")',
     'new': 'setOf("screen", "chat")',
     'command': ['bash', 'tests/tools/test-renderer-rules.sh']},
    {'id': 'formula', 'family': 'figure-formula', 'path': 'core/formula.deal',
     'old': 'if (token === "choose") {',
     'new': 'if (token === "choose_disabled") {',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # One slot per need: a slot is identified by its need. Dropping the identity rule admits a second
    # slot for a need the construction contract lane already refuses with its located reason.
    {'id': 'slot-identity', 'family': 'slots-connections-publication', 'path': 'core/screen.deal',
     'old': 'if (entry.id !== entry.need) { s.reject("Slot identity differs from its need: "+entry.id); }',
     'new': 'if (false) { s.reject("Slot identity differs from its need: "+entry.id); }',
     'expect': 'A slot whose identity differs from its need was admitted',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # Alignment's once-per-kind rule: dropping it lets a second open need select a kind the
    # composition already holds, which the contract lane refuses with its located reason.
    {'id': 'alignment-kind', 'family': 'selection-alignment', 'path': 'core/alignment.deal',
     'old': 'if (s.contains(used,chosen.kind)) { note(outcome,need,"Catalogue kind already selected: "+chosen.kind);',
     'new': 'if (false) { note(outcome,need,"Catalogue kind already selected: "+chosen.kind);',
     'expect': 'Once-per-kind kept the first answer only',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # The second batch's addition decision: the uncovered behavior reaches the writer only when its
    # addition cleared its own row. Admitting every addition hands the refused behavior to the writer,
    # which the contract lane's consumer assertion observes on the same production predicate the
    # packaged decisions-addition mode drives end to end.
    {'id': 'selection-decisions', 'family': 'selection-alignment', 'path': 'core/select-decisions.deal',
     'old': 'if (answer.id === "addition_"+need) { return answer.accepted && (answer.selected === "existing" || answer.selected === "added"); }',
     'new': 'if (answer.id === "addition_"+need) { return true; }',
     'expect': 'Below-threshold implementation was authorized',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # An unusable first batch moves every question it left unanswered into the second. Dropping that
    # carry leaves the ownership decision unasked, so the second batch never issues it and the contract
    # lane's selection fallback observes the missing question instead of a settled catalogue section.
    {'id': 'selection-carry', 'family': 'selection-alignment', 'path': 'core/construction-selection.deal',
     'old': 'for (let question of unanswered(first,issued)) {',
     'new': 'for (let question of unanswered(first,[])) {',
     'expect': 'the selection-second batch issued',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # Settlement's released-kind rule: an obligation no failure touched is offered only a kind a failed
    # reservation released, so an answer it already gave is never retried with the same candidates.
    # Admitting every candidate re-offers an answered candidate, which the contract lane's settlement
    # assertions refuse.
    {'id': 'settlement-reopen', 'family': 'selection-alignment', 'path': 'core/settlement.deal',
     'old': 'return s.contains(settlement.freed,kind);',
     'new': 'return true;',
     'expect': 'An answered candidate was re-offered to an untouched need',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # The recovery pass forwards the request-quote refusals the ordinary alignment stage settles, so a need
    # whose quote the frozen request never contains is never offered a kind another obligation's failure
    # released. Dropping the exclusion reopens the rejected need, which the call-site assertion refuses; the
    # packaging-path recovery mode observes the same rule end to end.
    {'id': 'recovery-rejected', 'family': 'selection-alignment', 'path': 'core/construction.deal',
     'old': 'recoveredCandidates(plan,rejectedIds,bypassed,settledWork)',
     'new': 'recoveredCandidates(plan,[],bypassed,settledWork)',
     'expect': 'the recovery pass can offer a request-rejected need a kind a failed reservation released',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # The chat projection retains five visible needs. Admitting a sixth consumes a place the omitted
    # behavior keeps and the interaction lane refuses the projection.
    {'id': 'chat-projection', 'family': 'chat-construction', 'path': 'core/chat.deal',
     'old': 'while (index < visible.length && index < 5)',
     'new': 'while (index < visible.length && index < 6)',
     'expect': 'Chat projection kept',
     'command': ['python3', 'tests/tools/test-interaction-contracts.py']},
    # A whole custom chat is headerless and at most two sections. Inverting the chat-target guard makes
    # the assembled source constraint skip a whole chat draft, so the packaged chat mode admits the
    # header the rule refuses instead of repairing it.
    {'id': 'chat-compact', 'family': 'chat-construction',
     'path': 'build/embedding-consumer/assets/generation/custom-writing.js',
     'after': 'generation/src/custom-writing.deal:424:7',
     'match': r'\$s\d+ = \(\$s\d+ === \$s\d+\);',
     'mutate': (' === ', ' !== '),
     'expect': 'the chat header was not repaired by one region edit',
     'command': ['node', 'tests/tools/test-generation-cutover.js', '--mode=chat-whole']},
    # The same rule on an edited pair: inverting the edited-draft shape comparison accepts the pair an
    # edit widened into a header, which the packaged chat-edited mode observes in the accepted source.
    # The statement is anchored by the compiler's own attribution, like the fresh-draft control above.
    {'id': 'chat-edited-shape', 'family': 'chat-construction',
     'path': 'build/embedding-consumer/assets/generation/custom-writing.js',
     'after': 'generation/src/custom-writing.deal:977:15',
     'match': r'\$s\d+ = \(\$s\d+ !== \$s\d+\);',
     'mutate': (' !== ', ' === '),
     'expect': 'a chat header reached the accepted source',
     'command': ['node', 'tests/tools/test-generation-cutover.js', '--mode=chat-edited']},
    # A catalogue body's independent counter is the initial ask plus two repairs. Dropping the repairs
    # leaves the reverting body unrepaired and the interaction lane observes the exhausted operation.
    {'id': 'body-repair', 'family': 'holes-bodies', 'path': 'core/catalogue-bodies.deal',
     'old': 'inference.operation(await identity.issue(),3)',
     'new': 'inference.operation(await identity.issue(),1)',
     'expect': 'Reverted body: ',
     'command': ['python3', 'tests/tools/test-interaction-contracts.py']},
    # The human-question review threshold is copied from the decision table. Lowering it admits the
    # below-threshold proposal the review contract refuses.
    {'id': 'question-threshold', 'family': 'fill-coverage-budgets', 'path': 'core/selection.deal',
     'old': 'if (category === "human-question" || category === "structural-edit") { return 0.6; }',
     'new': 'if (category === "human-question" || category === "structural-edit") { return 0.59; }',
     'expect': 'Below-threshold review admission',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    # The lookup cache: an uncached result is remembered by need and contract digest, so a reentry
    # dispatches nothing and keeps its counters. Dropping the cache asks again.
    {'id': 'lookup-cache', 'family': 'lookup-refusals', 'path': 'core/lookup.deal',
     'old': 'if (outcome.cacheable) { remember(session,',
     'new': 'if (false) { remember(session,',
     'expect': 'Cached lookup dispatched again',
     'command': ['python3', 'tests/tools/test-interaction-contracts.py']},
    {'id': 'binding', 'family': 'bindings-descriptors', 'path': 'core/bindings.deal',
     'old': 'actual.maximum > expected.maximum',
     'new': 'actual.maximum >= expected.maximum',
     'command': ['python3', 'tests/tools/test-construction-contracts.py']},
    {'id': 'fill-disclosure', 'family': 'catalogue-kinds', 'path': 'core/catalogue.deal',
     'old': 'if (!supplied(value,data)) { return refusal(entry,"row "+String(index)+" cell "+String(cell)); }',
     'new': 'if (false && !supplied(value,data)) { return refusal(entry,"row "+String(index)+" cell "+String(cell)); }',
     'command': ['python3', 'tests/tools/test-catalogue.py']},
    {'id': 'edits', 'family': 'source-edits', 'path': 'core/source-revisions.deal',
     'old': 'if (source.indexOf(search,found+1) >= 0) { s.reject("Ambiguous edit search"); }',
     'new': 'if (false) { s.reject("Ambiguous edit search"); }',
     'command': ['python3', 'tests/tools/test-source-edits.py']},
    # Structural editing's publisher preservation: a structural removal that no longer asks whether a
    # remaining reader resolves the fragment removes a still-read publisher, which the owning test
    # observes. `expect` keeps a rebound anchor from passing on an unrelated assertion.
    {'id': 'structural-edits', 'family': 'structural-edits', 'path': 'core/structural-edit.deal',
     'old': '    if (connection.writerInstance === id) {',
     'new': '    if (false) {',
     'expect': 'a still-read publisher was removed',
     'command': ['python3', 'tests/tools/test-structure-contracts.py']},
    # Live refinement's state preservation: accepting a derived or runtime prior field as retained
    # copies a value the replacement must recompute, which the owning test observes.
    {'id': 'refinement', 'family': 'refinement', 'path': 'core/refinement.deal',
     'old': 'if (held.role !== "authoritative") { introduced[introduced.length] = field.key; continue; }',
     'new': 'if (held.role === "never") { introduced[introduced.length] = field.key; continue; }',
     'expect': 'a newly authoritative field was copied from a derived value',
     'command': ['python3', 'tests/tools/test-structure-contracts.py']},
    {'id': 'waits', 'family': 'host-protocol', 'path': 'core/controller.deal',
     'old': 'waitLimit >= 2 && waitLimit <= 64',
     'new': 'waitLimit >= 1 && waitLimit <= 64',
     'command': ['python3', 'tests/tools/test-admission-policy.py']},
    # The Session cursor's own validator: dropping the signature comparison accepts a tampered and a
    # foreign cursor, which the cursor control exists to refuse. `expect` keeps a rebound anchor from
    # passing on an unrelated assertion.
    {'id': 'cursor', 'family': 'host-protocol', 'path': 'android/src/UpdateCursor.kt',
     'old': '!MessageDigest.isEqual(parts[1].toByteArray(),signature(parts[0]).toByteArray())',
     'new': 'false',
     'expect': 'a tampered signature is refused',
     'command': ['python3', 'tests/tools/test-cursor.py']},
    {'id': 'discovery', 'family': 'discovery-handoff', 'path': 'build/embedding-library/aar/assets/discovery/discovery-policy.js',
     'after': 'discovery-policy.deal:33:56',
     'match': r'\$s\d+ = 4096\.0;',
     'mutate': ('4096.0', '4095.0'),
     'expect': 'the brief bound is inclusive at 4096',
     'command': ['node', 'tests/tools/test-discovery.js']},
    # The compiled handoff's fact-id bound: the unit that replaces the Kotlin schema assembly.
    {'id': 'discovery-handoff', 'family': 'discovery-handoff', 'path': 'build/embedding-library/aar/assets/discovery/discovery-policy.js',
     'after': 'discovery-policy.deal:73:39',
     'match': r'\$s\d+ = 64\.0;',
     'mutate': ('64.0', '63.0'),
     'expect': 'the handoff fact id bound is 64',
     'command': ['node', 'tests/tools/test-discovery-handoff.js']},
    # "Foreground, fact or permission changes invalidate outstanding work": inverting the compiled
    # permission-identity comparison admits a suggestion the host's grant or revocation superseded, which
    # the owning compiled-policy item observes at both the unchanged and the changed identity. `expect`
    # keeps a rebound anchor from passing on an unrelated assertion.
    {'id': 'discovery-permissions', 'family': 'discovery-handoff', 'path': 'build/embedding-library/aar/assets/discovery/discovery-policy.js',
     'after': 'discovery-policy.deal:47:9',
     'match': r'\$s\d+ = \(\$s\d+ !== \$s\d+\);',
     'mutate': (' !== ', ' === '),
     'expect': 'Stale suggestion: the permission grant changed',
     'command': ['node', 'tests/tools/test-discovery.js']},
    # The admitted handoff's correlation: the admission event that issues the Request carries the issued
    # request trace, so the public filter returns it together with the generation it starts. Recording the
    # admission under the discovery operation's own run is the defect this control reintroduces.
    {'id': 'handoff-trace', 'family': 'discovery-handoff', 'path': 'android/src/discovery/HandoffObservation.kt',
     'old': 'val trace: String = requestTrace.ifEmpty { operationTrace }',
     'new': 'val trace: String = operationTrace',
     'expect': 'the request trace must select the admission and the generation it starts',
     'command': ['python3', 'tests/tools/test-handoff-observation.py']},
    {'id': 'assistance', 'family': 'assistance-lifecycle', 'path': 'build/embedding-consumer/assets/assistance/experience.js',
     'old': '$rt.setProp($s90, "title", $s84);',
     'new': '$rt.setProp($s90, "heading", $s84);',
     'command': ['node', 'tests/tools/test-assistance.js']},
    # The compiled lifecycle's DISABLED decision: reporting BUSY for a disabled generation makes the
    # owning policy control fail, so the decision is seam-proven rather than only read by the view.
    {'id': 'assistance-disabled', 'family': 'assistance-lifecycle', 'path': 'build/embedding-library/aar/assets/assistance-policy/assistance-policy.js',
     'old': '$s1246 = "DISABLED";',
     'new': '$s1246 = "BUSY";',
     'expect': 'disabled generation refuses Open',
     'command': ['node', 'tests/tools/test-assistance-lifecycle.js']},
    # The Session execution policy: an invalid draft must invalidate its readers, a loaded or
    # catalogue Experience must never inherit request authority, and the reuse window must not widen.
    {'id': 'revisions', 'family': 'revisions-expiry', 'path': 'core/execution.deal',
     'old': 'if (s.contains(change.resources,name) || s.contains(change.readiness,name)) { return true; }',
     'new': 'if (s.contains(change.resources,name)) { return true; }',
     'expect': 'Readiness change did not advance a reader revision',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    {'id': 'mutation-authority', 'family': 'mutation-authority', 'path': 'core/execution.deal',
     'old': '  return facts.origin === "generated" && facts.requestAuthorizes && facts.requestTarget === module+"/"+fn && sameSnapshot(facts.requestArguments,argumentsJson);',
     'new': '  return facts.requestAuthorizes;',
     'expect': 'A request determination authorized another target',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # The determination binds one validated argument snapshot, not only one target: dropping that
    # comparison lets an edited payload of the request-disclosed target dispatch without confirmation,
    # which the capability boundary item observes before any provider is asked. The comparison is
    # structural, so reverting it to the two codecs' text is the defect this control observes.
    {'id': 'request-snapshot', 'family': 'mutation-authority', 'path': 'android/src/capabilities/RequestAuthority.kt',
     'old': '    return sameValue(first, second)',
     'new': '    return left == right',
     'expect': 'record argument in another key order was refused by its spelling',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # The publication rule's origin gate: an Experience that is not generated holds no frozen request, so
    # publishing its claimed determination as authority is the defect this control observes.
    {'id': 'request-facts', 'family': 'mutation-authority', 'path': 'android/src/capabilities/RequestAuthority.kt',
     'old': '    if (origin != "generated" || determination.target.isEmpty()) { return RequestAuthorityFact.NONE }',
     'new': '    if (determination.target.isEmpty()) { return RequestAuthorityFact.NONE }',
     'expect': 'a supplied Experience bound a request snapshot',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # "Disclosure and module grants never authorize mutations": the host dispatch boundary refuses a
    # function it did not classify as a read before any provider is asked, so a boundary that reads
    # every disclosed function as a read is the defect this control observes. The owning item drives the
    # production decision with a registry-shaped call (module, function, provider source, grant).
    {'id': 'dispatch-classification', 'family': 'mutation-authority', 'path': 'android/src/capabilities/CapabilityCall.kt',
     'old': 'if (facts().classification[module + "/" + function] == "read") "read" else "mutating"',
     'new': '"read"',
     'expect': 'a mutating classification was read as a read',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # The same rule's wiring: the registry's receive path must decide dispatch with the one send
    # admission and return the refusal before anything becomes pending or reaches a provider. Removing
    # that guard leaves an unclassified or mutating call dispatchable, so the owning item asserts the
    # call site the seam breaks.
    {'id': 'dispatch-wiring', 'family': 'mutation-authority', 'path': 'android/src/capabilities/CapabilityRegistry.kt',
     'old': 'if (refusal != null) { fail(id, refusal.code, refusal.reason); return@synchronized }',
     'new': 'if (false) { fail(id, refusal.code, refusal.reason); return@synchronized }',
     'expect': 'the send admission guards dispatch in Session.receive',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # The determination's one producer: the registry issues the Session's frozen-request determination from
    # the request the Experience consumed and the accepted contracts' own targets. A registry that published
    # a constant false is the defect this replaces - every request-disclosed mutation would need a
    # confirmation the contract does not require - so dropping the issued determination must fail the item
    # that drives the boundary.
    {'id': 'request-determination', 'family': 'mutation-authority', 'path': 'android/src/capabilities/CapabilityRegistry.kt',
     'old': 'val determination = requestDetermination(origin, request, authority, disclosedTargets())',
     'new': 'val determination = ""',
     'expect': 'the Session issues its frozen-request determination from the consumed request',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # The classification's one derivation site: the registry states every accepted function's class from
    # the accepted provider disclosures - a local registration's class map or a discovered provider's
    # published class payload. Deriving it from the local registrations alone is the cycle-2 defect that
    # refused a discovered read as a mutation, so dropping that call must fail the item that drives the
    # derivation.
    {'id': 'accepted-classes', 'family': 'mutation-authority', 'path': 'android/src/capabilities/CapabilityRegistry.kt',
     'old': 'val classes = acceptedClasses(providers.values.map { it.contract to it.classes })',
     'new': 'val classes = mutableMapOf<String, String>()',
     'expect': 'the accepted provider sources state the class of every function',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    # The derivation itself: the class a provider publishes beside its contract is what a discovered
    # endpoint's class is, so dropping that disclosure leaves every discovered function unclassified - the
    # cycle-2 refusal - and the item asserts the disclosure carries it before the derivation runs.
    {'id': 'accepted-classes-disclosure', 'family': 'mutation-authority', 'path': 'android/src/capabilities/CapabilityCodec.kt',
     'old': 'val classification = classes.keys().asSequence().associateWith { classes.getString(it) }',
     'new': 'val classification = emptyMap<String, String>()',
     'expect': 'discovery did not publish the host classification',
     'command': ['python3', 'tests/tools/test-capability-boundary.py']},
    {'id': 'text-admission', 'family': 'text-admission', 'path': 'core/execution.deal',
     'old': 'function reuseWindow(): number { return 3000; }',
     'new': 'function reuseWindow(): number { return 300000; }',
     'expect': 'Matching entry beyond the window was reused',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "The per-owner cache keeps the 30 most recent answers in least-recent use order": one Experience
    # filling its own cache can never consume another's slots, so a policy that bounds the shared array
    # is the defect this control observes.
    {'id': 'cache-owner-capacity', 'family': 'text-admission', 'path': 'core/execution.deal',
     'old': 'let held: number = 0;\n    for (let entry of result) { if (entry.owner === owner) { held++; } }',
     'new': 'let held: number = result.length;',
     'expect': "Another owner's answer consumed a retained capacity slot",
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # The same clause: the eviction victim is the owning Experience's own least recently used answer, so a
    # policy that evicts the oldest answer of any owner is the defect this control observes.
    {'id': 'cache-owner-victim', 'family': 'text-admission', 'path': 'core/execution.deal',
     'old': 'if (entry.owner === owner && (victim < 0 || entry.used < result[victim].used)) { victim = index; }',
     'new': 'if (victim < 0 || entry.used < result[victim].used) { victim = index; }',
     'expect': "Another owner's oldest answer was evicted",
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "An invalidated external call authorizes no result and no continuation ... A changed argument or
    # period requires an explicit retry": the invalidated value is display-only and never blocks that
    # retry, so refusing a new invocation on a stale record is the defect this control observes.
    {'id': 'retry-after-invalidation', 'family': 'operation-admission', 'path': 'core/execution.deal',
     'old': 'if (value.operation.status === "pending") { rejected.code = prerequisites.epoch === value.operation.epoch ? "CONCURRENT" : "REVOKED"; return rejected; }',
     'new': 'if (value.operation.status === "pending" || value.stale) { rejected.code = prerequisites.epoch === value.operation.epoch ? "CONCURRENT" : "REVOKED"; return rejected; }',
     'expect': 'An explicit retry after dependency invalidation was refused',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "a call captures the epoch at admission; both call and reply check it": the permission of a new send
    # is the live grant, so comparing the live epoch with the one an earlier invocation captured would
    # refuse every later retry of that operation for the Session.
    {'id': 'retry-live-epoch', 'family': 'operation-admission', 'path': 'core/execution.deal',
     'old': '  s.finite(admittedAt);\n  if (admittedAt < 1)',
     'new': '  if (value.operation.sequence !== 0 && prerequisites.epoch !== value.operation.epoch) { rejected.code = "REVOKED"; return rejected; }\n  s.finite(admittedAt);\n  if (admittedAt < 1)',
     'expect': 'An explicit retry did not capture the live permission epoch',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "a call captures the epoch at admission; both call and reply check it": a reply is admitted under
    # an active grant as well as the epoch its own call captured, so a hook that ignores the live grant is
    # the defect this control observes.
    {'id': 'reply-live-grant', 'family': 'operation-admission', 'path': 'core/execution.deal',
     'old': '  if (!prerequisites.granted) { return false; }',
     'new': '  if (false) { return false; }',
     'expect': 'A reply under a revoked grant established currentness',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "Before every send or reply admission, controller checks the hook against the live store on the
    # serialized Session lane plus lifetime and permissions": a send by a module the host no longer
    # grants must not leave, so an admission that ignores the live grant is the defect this observes.
    {'id': 'admit-live-grant', 'family': 'operation-admission', 'path': 'core/execution.deal',
     'old': 'if (!prerequisites.granted) { rejected.code = "DENIED"; return rejected; }',
     'new': 'if (false) { rejected.code = "DENIED"; return rejected; }',
     'expect': 'An ungranted module dispatched a retry',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # "a clock that ... becomes uncertain, and a period change invalidate trust in every relative expiry":
    # a retry that takes a relative window under an undecidable clock authorizes no reply, so trusting it
    # unconditionally is the defect this control observes.
    {'id': 'admit-window-trust', 'family': 'revisions-expiry', 'path': 'core/execution.deal',
     'old': 'result.trusted = spec.kind !== "relative" || prerequisites.clockTrusted;',
     'new': 'result.trusted = true;',
     'expect': 'A relative window was trusted under an undecidable clock',
     'command': ['python3', 'tests/tools/test-execution-contracts.py']},
    # AC-11: a provider call takes its terminal instant from the host-configured block; an adapter
    # that decides its own 5000 ms deadline is the defect the owning item rejects. The control runs the
    # item's call-site half, which is what the broken adapter is observed by.
    {'id': 'resource-bounds', 'family': 'provider-invocation', 'path': 'android/src/capabilities/CapabilityRegistry.kt',
     'old': 'limits.providerDeadline(now)',
     'new': 'now + 5000',
     'expect': 'the provider deadline must not be an adapter literal',
     'command': ['python3', 'tests/tools/test-resource-bounds.py', '--call-sites']},
    # The discovery answer's own bound is compiled policy in UTF-16 units; an adapter byte cap refuses a
    # conforming brief in a multi-byte script as a model-format failure before that rule runs. The control
    # reintroduces the cap and the call-site half of the owning item observes it.
    {'id': 'discovery-reply-cap', 'family': 'discovery-handoff', 'path': 'android/src/discovery/DiscoveryPolicy.kt',
     'old': 'val result = JSONObject(call("validate", text, capture(input)))',
     'new': 'require(text.toByteArray(Charsets.UTF_8).size <= 8192) { "Discovery reply too large" }\n        val result = JSONObject(call("validate", text, capture(input)))',
     'expect': 'the discovery reply must not carry an adapter byte cap',
     'command': ['python3', 'tests/tools/test-resource-bounds.py', '--call-sites']},
    # AC-11 on the on-device path: the local discovery inference takes its one wait from the
    # host-configured block; an adapter that decides its own deadline again is the defect this control
    # reintroduces, and the item's call-site half is what observes it.
    {'id': 'inference-bound', 'family': 'provider-invocation', 'path': 'android/src/discovery/NanoDiscovery.kt',
     'old': 'awaitInference(limits, future)',
     'new': 'future.get(90, TimeUnit.SECONDS)',
     'expect': 'the on-device inference wait must consume the configured bound',
     'command': ['python3', 'tests/tools/test-resource-bounds.py', '--call-sites']},
    # A provider failure answers the invocation that issued the call: both terminal callbacks correlate their
    # reply with the call this lane issued and still holds, so a callback that answered some other call could
    # retire it. Dropping that correlation is the defect this control observes.
    {'id': 'provider-failure-correlation', 'family': 'provider-invocation', 'path': 'android/src/capabilities/CapabilityRegistry.kt',
     'old': 'if (pending[id] !== item || key != item.key || ended || closed) { log.event("transport", "discarded", operation = item.key, code = "STALE_CALLBACK"); return@synchronized }\n                    // The provider answered its own call',
     'new': 'if (pending[id] !== item || ended || closed) { log.event("transport", "discarded", operation = item.key, code = "STALE_CALLBACK"); return@synchronized }\n                    // The provider answered its own call',
     'expect': 'both terminal callbacks correlate their reply with the originating invocation',
     'command': ['python3', 'tests/tools/test-provider-failures.py']},
    # The saved source's compatibility verdict: a recorded pack digest the shipped build does not match
    # must be reported before the saved bytes are compiled or mounted, so a comparison that always
    # passes is the defect this control reintroduces - the restored record is compiled against a
    # vocabulary it was not compiled under. `expect` keeps a rebound anchor from passing on an unrelated
    # assertion.
    {'id': 'saved-identity', 'family': 'persistence-graph', 'path': 'android/src/storage/SavedRecord.kt',
     'old': '        identity.packDigest != shipped.packDigest -> "saved source pack digest differs from the shipped pack"',
     'new': '        false -> "saved source pack digest differs from the shipped pack"',
     'expect': 'a stored pack digest was not reported incompatible',
     'command': ['python3', 'tests/tools/test-saved-record.py']},
    # The provider lane: a handler queued on the bounded background lane is what keeps a blocking provider
    # off its own UI thread and off the admitting thread. Running the handler inline on the admitting thread
    # - the defect this replaces - is what the control reintroduces.
    {'id': 'provider-lane', 'family': 'provider-invocation', 'path': 'android/src/capabilities/ProviderDispatch.kt',
     'old': 'work.future = lane.submit { run(id, work, name, args) }',
     'new': 'work.future = java.util.concurrent.CompletableFuture.completedFuture(run(id, work, name, args))',
     'expect': 'the handler is queued on the lane instead of being invoked on the caller thread',
     'command': ['python3', 'tests/tools/test-provider-transport.py', '--call-sites']},
]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tracked(relative):
    """Whether git tracks the path, so a seam may only mutate committed bytes."""
    listed = subprocess.run(['git', 'ls-files', '--error-unmatch', '--', relative], cwd=ROOT,
                            capture_output=True, text=True)
    return listed.returncode == 0


def tracked_clean(relative):
    """A seam may only mutate a tracked file that has no uncommitted change, so it can restore
    the exact committed bytes and never overwrite unrelated work. Build artifacts are ignored."""
    if not tracked(relative):
        return True
    status = subprocess.run(['git', 'status', '--porcelain', '--', relative], cwd=ROOT,
                            capture_output=True, text=True)
    return status.returncode == 0 and not status.stdout.strip()


def commit_identity():
    """The commit the journal is taken under, recorded as evidence; None outside a repository."""
    result = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True)
    if result.returncode != 0:
        return None
    return result.stdout.strip() or None


def committed_bytes(relative):
    """The bytes HEAD records for the path, or None when HEAD records no such path."""
    result = subprocess.run(['git', 'show', 'HEAD:' + relative], cwd=ROOT, capture_output=True)
    return result.stdout if result.returncode == 0 else None


def tail(result):
    text = (result.stdout + result.stderr).strip().splitlines()
    return text[-1][:160] if text else f'exit {result.returncode}'


def track(relative, original, mutated):
    BACKUP.mkdir(parents=True, exist_ok=True)
    temporary = BACKUP / 'original.bin.tmp'
    temporary.write_bytes(original)
    os.replace(temporary, BACKUP / 'original.bin')
    JOURNAL.write_text(json.dumps({
        'path': relative,
        'sha256': hashlib.sha256(original).hexdigest(),
        # The exact bytes the seam is about to write, so recovery can prove the working file still
        # carries this mutation instead of some later committed or uncommitted content.
        'mutated': hashlib.sha256(mutated).hexdigest(),
        'commit': commit_identity(),
    }))


def release():
    JOURNAL.unlink(missing_ok=True)
    (BACKUP / 'original.bin').unlink(missing_ok=True)
    (BACKUP / 'original.bin.tmp').unlink(missing_ok=True)
    try:
        BACKUP.rmdir()
    except OSError:
        pass


def stale(relative, reason):
    """Report a journal that no longer describes an in-progress seam and write nothing.

    Restoring such a journal would replace the working file with bytes that are not this seam's
    origin, so the recovery step reports a blocker and keeps the journal and its backup as evidence.
    """
    raise SystemExit(f'verification seams: refusing to restore {relative}: {reason}; '
                     f'that journal is stale and is retained at {BACKUP}, and no file was written')


def recover():
    """Restore a seam an interrupted previous run left mutated, before any source is trusted.

    Recovery completes only a seam that is still in progress. The journal's backup must still be the
    bytes HEAD records for the path, and the working file must still carry exactly the bytes the seam
    wrote; restoring anything else would revert committed or uncommitted work that arrived after the
    journal was written. A journal that fails either check is stale, and recovery refuses it with a
    blocker instead of overwriting the tracked file with its pre-commit snapshot.
    """
    if not JOURNAL.is_file():
        return
    entry = json.loads(JOURNAL.read_text())
    backup = BACKUP / 'original.bin'
    relative = entry['path']
    path = ROOT / relative
    if not backup.is_file():
        raise SystemExit(f'verification seams: an interrupted run left {relative} mutated without a backup')
    original = backup.read_bytes()
    if hashlib.sha256(original).hexdigest() != entry['sha256']:
        raise SystemExit(f'verification seams: the journal backup for {relative} is corrupt; refusing to overwrite it')
    committed = committed_bytes(relative)
    if committed is None:
        if tracked(relative):
            stale(relative, 'the path is tracked but HEAD records no bytes its backup could come from')
    elif hashlib.sha256(committed).hexdigest() != entry['sha256']:
        stale(relative, f'its backup was journalled under commit {entry.get("commit") or "unknown"} and no longer '
                        f'equals the committed bytes at HEAD {commit_identity() or "unknown"}, so a commit moved it')
    if not path.is_file():
        stale(relative, 'the working file is absent, so its seam mutation cannot be proven')
    mutated = entry.get('mutated')
    if not isinstance(mutated, str):
        stale(relative, 'the journal records no mutated bytes, so the working file cannot be proven still mutated')
    if hashlib.sha256(path.read_bytes()).hexdigest() != mutated:
        stale(relative, 'the working file no longer carries the bytes the seam wrote')
    path.write_bytes(original)
    if hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
        raise SystemExit(f'verification seams: could not restore {relative} from the journal')
    release()
    print(f'verification seams: restored {relative} left mutated by an interrupted run')


def anchor(seam, original):
    """The exact bytes a control replaces and their replacement.

    An exact `old` is taken as given. An `after` control names a substring of the attribution the compiler
    writes on the line immediately above an emitted statement, so `<module>.deal:<line>:` alone keeps the
    anchor independent of the emitted build path and column, and requires the one statement under that
    attribution that matches `match`. `mutate` is the `(search, replacement)` pair applied once to it. A
    moved attribution names nothing and fails loudly instead of mutating an unrelated statement.
    """
    if 'after' not in seam:
        return seam['old'].encode(), seam['new'].encode()
    lines = original.decode().splitlines()
    pattern = re.compile(seam['match'])
    found = [line.strip() for index, line in enumerate(lines)
             if index > 0 and seam['after'] in lines[index - 1] and pattern.fullmatch(line.strip())]
    if len(found) != 1:
        raise AssertionError(f'{seam["id"]}: the attribution {seam["after"]} must name exactly one '
                             f'matching statement in {seam["path"]}, found {len(found)}')
    return found[0].encode(), found[0].replace(*seam['mutate'], 1).encode()


def self_check():
    """The resolver's own controls, run before any production artifact is mutated: an exact anchor is
    taken as given, the attributed anchor resolves the one statement it names, and an attribution that
    names none or several refuses to mutate anything. The shape and the mutation come from the attributed
    seam itself, so a row that stops describing a supported statement is exercised here."""
    seam = next(entry for entry in SEAMS if entry['id'] == 'attempts')
    attributed = {'id': 'self', 'path': 'synthetic', 'match': seam['match'], 'mutate': seam['mutate']}
    # Indented like an emitted statement, so the resolver's strip is exercised with it.
    synthetic = ('x\n// m.deal:7:\n          $s1 = ($rt.numOf($s2) + $rt.numOf($s3));\n'
                 '// m.deal:12:\n          $s4 = ($rt.numOf($s5) + $rt.numOf($s6));\n'
                 '// m.deal:12:\n          $s7 = ($rt.numOf($s8) + $rt.numOf($s9));\n').encode()
    if anchor({'id': 'self', 'path': 'synthetic', 'old': 'x', 'new': 'y'}, synthetic) != (b'x', b'y'):
        raise AssertionError('an exact anchor must be taken as given')
    if anchor({**attributed, 'after': 'm.deal:7:'}, synthetic) != (
            b'$s1 = ($rt.numOf($s2) + $rt.numOf($s3));', b'$s1 = ($rt.numOf($s2) * $rt.numOf($s3));'):
        raise AssertionError('an attributed anchor must resolve and mutate the one statement it names')
    for refused in ('m.deal:5:', 'm.deal:12:'):
        try:
            anchor({**attributed, 'after': refused}, synthetic)
        except AssertionError:
            continue
        raise AssertionError(f'anchor resolution accepted the attribution {refused} it must refuse')


def observe(seam):
    path = ROOT / seam['path']
    if not path.is_file():
        raise AssertionError(f'{seam["id"]}: production seam is absent: {seam["path"]}')
    original = path.read_bytes()
    before = hashlib.sha256(original).hexdigest()
    old, new = anchor(seam, original)
    if original.count(old) != 1:
        raise AssertionError(f'{seam["id"]}: seam text must occur exactly once in {seam["path"]}')
    mutated = original.replace(old, new, 1)
    track(seam['path'], original, mutated)
    path.write_bytes(mutated)
    try:
        if hashlib.sha256(path.read_bytes()).hexdigest() == before:
            raise AssertionError(f'{seam["id"]}: mutation changed nothing in {seam["path"]}')
        environment = os.environ.copy()
        environment.setdefault('DEAL_ROOT', str(ROOT / 'dependencies/deal'))
        environment.setdefault('DEAL_UI_ROOT', str(ROOT / 'dependencies/deal-ui'))
        print(f'[seam] start {seam["id"]}: {" ".join(seam["command"])}', flush=True)
        started = time.monotonic()
        try:
            environment['DEAL_BUILD_LOCK_HELD'] = str(ROOT)
            result = bounded_run(seam['command'], cwd=ROOT, capture_output=True, text=True,
                                 timeout=min(seam.get('timeout', RUN_BOUND), RUN_BOUND), env=environment)
        finally:
            print(f'[seam] {seam["id"]} elapsed={time.monotonic()-started:.2f}s', flush=True)
        if result.returncode in (75, 124, 137) or result.returncode < 0:
            raise AssertionError(f'{seam["id"]}: infrastructure exit {result.returncode}, not evidence of the broken rule')
        if result.returncode == 0:
            raise AssertionError(f'{seam["id"]}: owning test stayed green after breaking {seam["path"]}')
        output = result.stdout + result.stderr
        evidence = ROOT / 'build/verification/seams'
        evidence.mkdir(parents=True, exist_ok=True)
        (evidence / f'{seam["id"]}-{time.time_ns()}.log').write_text(output)
        if 'returned non-zero exit status 124' in output or 'returned non-zero exit status 137' in output:
            raise AssertionError(f'{seam["id"]}: nested timeout, not evidence of the broken rule')
        expected = seam.get('expect')
        if expected and expected not in output:
            raise AssertionError(f'{seam["id"]}: owning test failed for a reason other than the broken rule; '
                                 f'expected {expected!r} in its output')
        return tail(result)
    finally:
        path.write_bytes(original)
        if hashlib.sha256(path.read_bytes()).hexdigest() != before:
            raise AssertionError(f'{seam["id"]}: failed to restore {seam["path"]}')
        release()


RUN_BOUND = TIMEOUT
# A caller raises the ceiling for one run; the ceiling stays above the derived default so `--seconds`
# can never lower a control below the owning lane it wraps.
SECONDS_CEILING = 2 * TIMEOUT


def main():
    global RUN_BOUND
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--recover', action='store_true')
    parser.add_argument('--list', action='store_true')
    parser.add_argument('--seam', action='append', choices=[s['id'] for s in SEAMS])
    parser.add_argument('--seconds', type=int, default=TIMEOUT)
    args = parser.parse_args()
    if args.seconds < 1 or args.seconds > SECONDS_CEILING:
        parser.error(f'--seconds must be 1..{SECONDS_CEILING}')
    RUN_BOUND = args.seconds
    selected = [s for s in SEAMS if not args.seam or s['id'] in args.seam]
    if args.list:
        for seam in selected:
            print(seam['id']+' '+seam['family']+' '+' '.join(seam['command']))
        return 0
    lock = prepare(ROOT)
    if args.recover:
        recover()
        return 0
    recover()
    self_check()
    dirty = [seam['path'] for seam in selected if not tracked_clean(seam['path'])]
    if dirty:
        print(f'verification seams: seam inputs already carry uncommitted changes: {dirty}', file=sys.stderr)
        return 1
    failures = []
    for seam in selected:
        try:
            observed = observe(seam)
        except Exception as error:
            failures.append(f'{seam["id"]}: {error}')
            print(f'verification seams: FAILED {seam["id"]}: {error}', file=sys.stderr)
            continue
        print(f'verification seams: {seam["id"]} broke {seam["path"]}; owning test failed: {observed}')
    families = sorted({seam['family'] for seam in selected})
    if failures:
        print(f'verification seams: {len(families)} family probe(s) attempted, {len(failures)} control(s) not observed; '
              f'no coverage is claimed for them', file=sys.stderr)
        return 1
    if not [seam['path'] for seam in SEAMS if not tracked_clean(seam['path'])]:
        print(f'verification seams: {len(selected)} selected production seams observed failing over {len(families)} families and '
              f'restored byte-identically; no claim is made for unprobed behavior')
        return 0
    print('verification seams: a tracked file was not restored', file=sys.stderr)
    return 1


if __name__ == '__main__':
    sys.exit(main())
