#!/usr/bin/env python3
"""Deterministic capability-contract boundary, dispatch admission and atomic disclosure.

The item compiles the production boundary, codec, registration, dispatch and disclosure sources
with the generated transport records, then runs the boundary, dispatch and disclosure matrix of spec
v0.8 "Host protocol" and "Provider bindings": a function the host did not classify as a read is
refused before any provider is invoked. It needs the library build (``build/embedding-library/generated/CapabilityApi.kt`` and a
JDK ``java``), Kotlin (``KOTLIN_HOME``, default ``/snap/kotlin/current``) and the shared
checksum-pinned ``org.json`` jar.
"""
import os
import pathlib
import shutil
import subprocess
import sys

import json_runtime

root = pathlib.Path(__file__).resolve().parents[2]
generated = root / 'build/embedding-library/generated/CapabilityApi.kt'
assert generated.is_file(), 'build the library first: ' + str(generated)
out = root / 'build/capability-boundary'
jar = json_runtime.jar(root)
kotlin = pathlib.Path(os.environ.get('KOTLIN_HOME', '/snap/kotlin/current'))

# The decision unit below is only the boundary if the registry's own receive path decides its dispatch
# with it: one send admission, its refusal returned before anything becomes pending and before any
# local or remote provider is asked. This is the call site the `dispatch-wiring` control breaks, so a
# registry that drops or reorders the guard fails here instead of passing on the unit alone.
registry = (root / 'android/src/capabilities/CapabilityRegistry.kt').read_text()
receive = registry[registry.index('override fun receive('):]
admit = 'val refusal = calls.admit(provider.contract.module, function.name, args.toString(), allowed(provider.contract.module))'
guard = 'if (refusal != null) { fail(id, refusal.code, refusal.reason); return@synchronized }'
assert receive.count(admit) == 1, 'the send admission guards dispatch in Session.receive: ' + admit
assert receive.count(guard) == 1, 'the send admission guards dispatch in Session.receive: ' + guard
order = [receive.index(admit), receive.index(guard), min(receive.index('pending[id] = item'), receive.index('calls.invoke('))]
assert order == sorted(order), 'the send admission guards dispatch in Session.receive before it is pending or invoked: ' + str(order)
# The class of every accepted function is stated once, from each accepted provider's own disclosure: a
# local registration's class map beside its contract and a discovered provider's published class payload.
# Deriving it from the local registrations alone - or not at all - is the cycle-2 defect that refused a
# discovered read as a mutation, so the derivation and the one call site that publishes it are asserted
# here. The `accepted-classes` control breaks that call site, and the fixture drives the same function
# with both provider shapes: a registration, a discovered provider's disclosure with a read, a mutating
# and an unclassified function.
facts = registry[registry.index('private fun facts('):registry.index('@Synchronized override fun openSession(')]
derivation = 'val classes = acceptedClasses(providers.values.map { it.contract to it.classes })'
assert facts.count(derivation) == 1, 'the accepted provider sources state the class of every function: ' + derivation
assert 'locals' not in facts, 'every accepted function is classified from the accepted providers, not the local registrations: ' + ' '.join(facts.split())
# The frozen-request determination compiled admission reads is issued once per Session from the request
# that Experience consumed, through the host's own determination surface and beside the accepted
# contracts' own targets. The registry is the only producer of that fact: a constant false can never let
# a request-disclosed mutation through, and a target the registry named itself would be authority
# generation never received, so the `determination` control breaks this call site.
determination = 'val determination = requestDetermination(origin, request, authority, disclosedTargets())'
session = registry[registry.index('@Synchronized override fun openSession('):registry.index('private fun cancelRemote(')]
assert session.count(determination) == 1, 'the Session issues its frozen-request determination from the consumed request: ' + determination
assert 'private val determination: FrozenDetermination' in registry, 'the Session keeps the determination it issued: ' + ' '.join(session.split())[:400]
assert 'val request = requestAuthorityFact(origin, determination)' in facts, 'the facts publish the issued determination through the one publication rule: ' + ' '.join(facts.split())
assert 'CapabilityFacts(classes, confirmation, origin, request.authorizes, request.target, request.arguments)' in facts, 'the facts publish the issued determination instead of a constant: ' + ' '.join(facts.split())
assert 'false, ""' not in facts, 'the published determination is never a hardcoded false: ' + ' '.join(facts.split())
assert 'disclosedTargets()' in facts and 'provider.contract.module + "/" + function.name' in facts, 'an undisclosed target names no issued operation: ' + ' '.join(facts.split())
assert '.put("requestArguments", facts.requestArguments)' in registry, 'the Session publishes the argument snapshot the determination binds: ' + ' '.join(registry.split())[-400:]
# The published target is not the whole determination: the bound argument snapshot reaches both the
# dispatch boundary and the emitted compiled admission, and both compare it structurally, so a request
# authorizes the mutation it disclosed and not every payload of that target while the host codec's key
# order or number spelling never refuses the snapshot it validated. The `request-snapshot` control breaks
# this decision.
declared = (root / 'android/src/capabilities/CapabilityCall.kt').read_text()
snapshotAdmission = 'sameSnapshot(live.requestArguments, argumentsJson)'
assert declared.count(snapshotAdmission) == 1, 'the send admission requires the snapshot the determination binds: ' + snapshotAdmission
producer = (root / 'android/src/RequestAuthority.kt').read_text()
assert 'fun determine(request: FrozenRequest): FrozenDetermination' in producer, 'the host states one target and the validated snapshot it binds: ' + ' '.join(producer.split())[:400]
assert 'val NONE = FrozenDetermination("", "")' in producer, 'a host that names no single mutation determines nothing'
comparison = (root / 'android/src/capabilities/RequestAuthority.kt').read_text()
assert 'internal fun sameSnapshot(left: String, right: String): Boolean' in comparison, 'the determination compares the parsed snapshots, not their spelling: ' + ' '.join(comparison.split())[:400]
assert 'BigDecimal(left.toString()).compareTo(BigDecimal(right.toString())) == 0' in comparison, 'a number keeps its value across the two codecs: ' + ' '.join(comparison.split())[:400]
wiring = 'CapabilityCall { facts(origin, determination) }'
assert registry.count(wiring) == 1, 'the Session decides every call with the determination it issued: ' + wiring
# A host confirmation is one decision about one target and validated argument snapshot, and its text is
# the spelling the recording codec chose: neither leg may key the lookup on that text, or an approval of
# the very snapshot the host validated is refused whenever the emitted source spells the numbers another
# way. Both legs find it by comparing the parsed snapshots, and the registry drops a re-spelled status so
# one payload never carries two answers.
confirm = registry[registry.index('@Synchronized fun confirm('):registry.index('private fun facts(')]
assert confirm.count('sameSnapshot(key.removePrefix(prefix), snapshot)') == 1, 'the registry keys a confirmation by the snapshot it validated: ' + ' '.join(confirm.split())
confirmationLookup = 'sameSnapshot(key.substring(prefix.length), argumentsJson)'
assert declared.count(confirmationLookup) == 1, 'the dispatch boundary finds a confirmation by its validated snapshot: ' + confirmationLookup
binding = (root / 'android/assets/embedding/bindings/sandbox.js').read_text()
assert 'function confirmationStatus(module, functionName, argumentsJson)' in binding, 'the emitted Session facts find a confirmation by its validated snapshot'
assert 'if (sameSnapshotText(key.substring(prefix.length), argumentsJson)) return dealSessionFacts.confirmation[key]' in binding, 'the emitted Session facts compare the parsed snapshots, not their spelling'
# Each accepted provider carries the class its own disclosure stated: a local registration's class map or
# the class a discovered provider published beside its contract. Neither shape can lose it between the
# disclosure and the facts, so a registry that keeps only the contract record is the defect this asserts.
registration = 'Provider(it.contract, it, classes = it.classification())'
discovered = 'Provider(it.contract, endpoint = it, classes = it.classification)'
assert registry.count(registration) == 2, 'a local registration states its class where it is accepted: ' + registration
assert registry.count(discovered) == 1, 'a discovered provider states its published class where it is accepted: ' + discovered
discovery = (root / 'android/src/capabilities/CapabilityDiscovery.kt').read_text()
assert discovery.count('CapabilityContract.disclosure(raw)') == 1, 'discovery admits the provider disclosure, not a bare contract'
assert discovery.count('disclosure.classification') == 1, 'the discovered endpoint keeps the class its provider published'
sources = [
    generated,
    root / 'android/src/ProtocolFailure.kt',
    root / 'android/src/Protocol.kt',
    root / 'android/src/RequestAuthority.kt',
    root / 'android/src/capabilities/InvocationContext.kt',
    root / 'android/src/capabilities/CapabilityBoundary.kt',
    root / 'android/src/capabilities/CapabilityCodec.kt',
    root / 'android/src/capabilities/CapabilityContract.kt',
    root / 'android/src/capabilities/CapabilityCall.kt',
    root / 'android/src/capabilities/RequestAuthority.kt',
    root / 'tests/tools/fixtures/CapabilityBoundaryTest.kt',
]
out.mkdir(parents=True, exist_ok=True)
# The compiled harness is a compiler artifact, never an assertion: it is reused only for identical
# validated sources and outputs, and the boundary matrix below still executes on every run.
subprocess.run([
    sys.executable, str(root / 'tools/build-stage.py'), 'capability-boundary-kotlin',
    '--record', str(out.with_name('.capability-boundary-kotlin.json')), '--seconds', '300',
    *[argument for source in [*sources, jar, kotlin / 'lib/kotlin-stdlib.jar',
                              pathlib.Path(shutil.which('javac')).resolve().parents[1] / 'release']
      for argument in ('--input', str(source))],
    '--output', str(out), '--',
    'bash', '-euc', 'rm -rf "$1"; shift; exec "$@"', 'clean', str(out),
    str(kotlin / 'bin/kotlinc'), '-jvm-target', '21', '-no-reflect',
    '-classpath', str(jar), '-d', str(out), *map(str, sources)], check=True)
subprocess.run(['java', '-cp', os.pathsep.join([str(out), str(jar), str(kotlin / 'lib/kotlin-stdlib.jar')]),
                'dev.deal.embedding.capabilities.CapabilityBoundaryTestKt'], check=True)
