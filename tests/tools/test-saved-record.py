#!/usr/bin/env python3
"""The saved-Experience record (docs/spec-v0.9.md#execution-and-provider-workflows).

The item compiles and executes the production record unit with its fixture: the record beside a saved
source carries the original request (title, intent, context schema and value JSON) and the compiler, pack
and contract identities the pair was compiled under, a cold reopen restores that request so the host's
own determination is published again, and a recorded identity the shipped build does not match is
reported incompatible with the record left untouched. It then pins the Android-only call sites that store
that record and compare it before the saved bytes are decoded, compiled or mounted.

It needs Kotlin (``KOTLIN_HOME``, default ``/snap/kotlin/current``), a JDK ``java`` and the shared
checksum-pinned ``org.json`` jar.
"""
import os
import pathlib
import shutil
import subprocess
import sys
import unittest

import json_runtime

root = pathlib.Path(__file__).resolve().parents[2]
kotlin = pathlib.Path(os.environ.get('KOTLIN_HOME', '/snap/kotlin/current'))
out = root / 'build/saved-record'
COMPILE_SECONDS = 300
FIXTURE = 'tests/tools/fixtures/SavedRecordTest.kt'
# The generated transport records declare the contract members the send boundary reads, exactly as the
# library is packaged; the library build this lane runs after produces them.
GENERATED = 'build/embedding-library/generated/CapabilityApi.kt'
SOURCES = [
    'android/src/ProtocolFailure.kt',
    'android/src/Protocol.kt',
    'android/src/CanonicalJson.kt',
    'android/src/RequestAuthority.kt',
    'android/src/capabilities/InvocationContext.kt',
    'android/src/capabilities/CapabilityBoundary.kt',
    'android/src/capabilities/CapabilityCodec.kt',
    'android/src/capabilities/CapabilityContract.kt',
    'android/src/capabilities/CapabilityCall.kt',
    'android/src/capabilities/RequestAuthority.kt',
    'android/src/storage/SavedRecord.kt',
    GENERATED,
    FIXTURE,
]
STORAGE = 'android/src/storage/ExperienceStorage.kt'
RUNTIME = 'android/src/ExperienceRuntime.kt'
EMBEDDING = 'android/src/Embedding.kt'
GENERATOR = 'android/src/bindings/ExperienceGenerator.kt'


def compile_and_run():
    """Compile the production record decision with its fixture and execute its matrix on a JDK."""
    missing = [source for source in SOURCES if not (root / source).is_file()]
    if missing:
        raise AssertionError('build the library first: ' + missing[0])
    jar = json_runtime.jar(root)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    build = subprocess.run([str(kotlin / 'bin/kotlinc'), '-jvm-target', '21', '-no-reflect',
                            '-classpath', str(jar), '-d', str(out)] + [str(root / source) for source in SOURCES],
                           capture_output=True, text=True, timeout=COMPILE_SECONDS)
    if build.returncode != 0:
        raise AssertionError('the saved record fixture did not compile: ' + build.stderr.strip())
    run = subprocess.run(['java', '-cp', os.pathsep.join([str(out), str(kotlin / 'lib/kotlin-stdlib.jar'), str(jar)]),
                          'dev.deal.embedding.SavedRecordTestKt'],
                         capture_output=True, text=True, timeout=120)
    if run.returncode != 0:
        first = (run.stderr.strip() or run.stdout.strip()).splitlines()
        raise AssertionError('the saved record matrix failed: ' + (first[0] if first else 'no output'))
    return run.stdout.strip()


def flat(relative):
    """Production source with every whitespace character removed, so a reformat can neither fake nor hide a call."""
    return ''.join((root / relative).read_text().split())


def expect(flat_source, expected, message):
    return ''.join(expected.split()) in flat_source, message


class SavedRecordTest(unittest.TestCase):
    def test_the_original_request_and_compiled_identity_round_trip_gate_restore(self):
        print(compile_and_run().strip())

    def test_the_record_beside_the_source_carries_the_request_and_identity(self):
        storage = flat(STORAGE)
        for expected, message in [
            ('fun saveWorkspace(id: String, title: String, source: ExperienceSource, origin: WorkspaceOrigin, attempts: Int, target: String, record: SavedRecord)',
             'the saved record takes the original request and compiled identity beside the source pair'),
            ('.putString("workspace.$id.record", record.encode())',
             'the record is persisted with every save of the saved Experience'),
            ('check(editor.commit()) { "Cannot persist workspace" }',
             'the record is committed atomically with the saved pair and state'),
            ('fun record(id: String): SavedRecord? = prefs.getString("workspace.$id.record", null)?.let { SavedRecord.decode(it) }',
             'the record is read back through the one decoder'),
            ('.remove("workspace.$id.record")',
             'forgetting the Experience removes its record with its source'),
        ]:
            matched, description = expect(storage, expected, message)
            self.assertTrue(matched, description)
        # The request and identity are written from the accepted pair, never re-derived from the title,
        # the source text or the shipped vocabulary.
        runtime = flat(RUNTIME)
        matched, description = expect(runtime,
                                      'SavedRecord(candidate.frozen?.let(SavedRequest::of), candidate.compiled)',
                                      'the persisted record is the candidate\'s own request and compiled identity')
        self.assertTrue(matched, description)
        # Both producers of a prepared candidate state the identity its compiled manifest records. A
        # candidate that carries no identity would be persisted without one and could never be restored.
        matched, description = expect(runtime, 'savedIdentity(output, contractsIdentity(config.contracts))', 'a checked saved pair records the identity its manifest compiled under')
        self.assertTrue(matched, description)
        matched, description = expect(flat(GENERATOR), 'savedIdentity(candidate.second, contractsIdentity(config.contracts))',
                                      'a generated pair records the identity its manifest compiled under')
        self.assertTrue(matched, description)
        # The recorded contract identity is the accepted contract set, not the order it was disclosed in:
        # a restart that lists the identical contracts in another order still restores its saved sources.
        matched, description = expect(runtime, 'SavedIdentity(version, digest, listOf(version), listOf(digest), contractsIdentity(config.contracts))',
                                      'the shipped identity carries the pack, compiler and contract identities')
        self.assertTrue(matched, description)

    def test_the_composition_projection_is_digest_gated_for_restore_and_commit(self):
        runtime = flat(RUNTIME)
        for expected, description in [
            ('restored.composition=restoredComposition(record,currentDigest)', 'restore gates composition by the accepted source digest'),
            ('restored.metadata=restoredMetadata(record,currentDigest)', 'restore gates composition metadata by the accepted source digest'),
            ('record.compositionSource=sourceDigest(candidate.source.deal,candidate.source.ui)', 'persistPrepared records the accepted source digest'),
            ('nextRecord.compositionSource=sourceDigest(prepared.source.deal,prepared.source.ui)', 'refineCommit records the accepted replacement source digest'),
            ('restored.provenance=record.provenance', 'restore preserves requirement provenance independently of composition'),
        ]:
            matched, message = expect(runtime, expected, description)
            self.assertTrue(matched, message)

    def test_the_identity_is_compared_before_the_saved_bytes_are_decided_on(self):
        runtime = flat(RUNTIME)
        # The comparison reads the record and the shipped build's own identity, and reports a mismatch
        # before the source bytes are decoded, compiled or mounted.
        matched, description = expect(runtime, 'record.incompatibility(shippedIdentity())?.let { reason ->',
                                      'the recorded identity is compared with the shipped one')
        self.assertTrue(matched, description)
        matched, description = expect(runtime,
                                      'throw ProtocolFailure("INCOMPATIBLE_SOURCE", "Saved source is incompatible: $reason")',
                                      'an incompatible saved source is reported as its own verdict')
        self.assertTrue(matched, description)
        matched, description = expect(runtime, 'Saved source is incompatible: the record carries no compiler, pack and contract identity',
                                      'a record that states no identity is reported instead of compiled')
        self.assertTrue(matched, description)
        definition = runtime.find('internalfunrestoreSaved(')
        self.assertGreaterEqual(definition, 0, 'the restore path has one owner')
        compare = runtime.find('record.incompatibility(shippedIdentity())', definition)
        source = runtime.find('storage.source(id)', definition)
        self.assertGreaterEqual(compare, 0, 'the restore path no longer compares the recorded identity')
        self.assertGreaterEqual(source, 0, 'the restore path no longer reads the saved source')
        self.assertLess(compare, source, 'the saved bytes are read before the identity is compared')
        matched, description = expect(runtime, 'RestoredSource(source, record.request?.frozen())',
                                      'the restored request reaches the prepared candidate')
        self.assertTrue(matched, description)
        # The shipped identity is the shipped pack the compiler imports beside the accepted contracts;
        # the contract part is read per restore, because contracts change without a new build.
        matched, description = expect(runtime, 'deal.ui.UiParser.parsePack(java.nio.file.Path.of("/embedding/platform.dealui-pack"), text)',
                                      'the shipped identity is read from the shipped pack')
        self.assertTrue(matched, description)
        matched, description = expect(runtime, 'SavedIdentity(version, digest, listOf(version), listOf(digest), contractsIdentity(config.contracts))',
                                      'the shipped identity carries the pack, compiler and contract identities')
        self.assertTrue(matched, description)
        # A restore that compares nothing would compile the saved source against whatever vocabulary is
        # installed, which is the defect this path replaces.
        embedding = flat(EMBEDDING)
        matched, description = expect(embedding,
                                      'val restored=runtime.restoreSaved(e.id)\nruntime.check(restored.source,saved.origin,saved.attempts,restored.request)',
                                      'the run path restores before it checks, and passes the restored request')
        self.assertTrue(matched, description)
        self.assertNotIn('runtime.check(source,saved.origin,saved.attempts)', embedding,
                         'the run path must not check saved source without its record')

    def test_the_generated_request_carries_its_schema_into_the_frozen_request(self):
        embedding = flat(EMBEDDING)
        matched, description = expect(embedding, 'FrozenRequest(state.title,state.intent,contextBytes,schema.toString())',
                                      'the consumed request freezes its context schema beside its value')
        self.assertTrue(matched, description)
        producer = flat('android/src/RequestAuthority.kt')
        matched, description = expect(producer, 'data class FrozenRequest(val title: String, val intent: String, val context: String, val contextSchema: String = "")',
                                      'the frozen request names the context schema it preserves')
        self.assertTrue(matched, description)


if __name__ == '__main__':
    unittest.main(verbosity=2)
