#!/usr/bin/env python3
"""The discovery handoff's observation correlation of spec v0.8 "Discovery handoff" and "Trace accessors".

The admission event that issues a Request belongs to the issued request trace, so a host filtering the
retained events by ``events(requestTrace(request), ...)`` receives the admission together with the
generation that Request starts; ``target`` keeps its declared meaning instead of carrying an identity.
The trace an admission is recorded under is production code that needs no device
(``android/src/discovery/HandoffObservation.kt``) and the selection is the production store
(``android/src/ObservationStore.kt``). This item compiles both unchanged with its fixture and asserts the
correlation on a JDK. Only the sink that appends the retained lines is supplied, because that is the one
part of the observation path that needs a device. It needs Kotlin (``KOTLIN_HOME``, default
``/snap/kotlin/current``), a JDK ``java`` and the shared checksum-pinned ``org.json`` jar.
"""
import os
import pathlib
import subprocess

import json_runtime

root = pathlib.Path(__file__).resolve().parents[2]
# A stage the one normalizer does not admit is coerced to `logger`, which would silently move the
# admission out of its declared stage; the declared stage is therefore read from the logging policy.
logging_policy = (root / 'core/logging.deal').read_text()
assert '"opportunity-handoff"' in logging_policy, 'the handoff admission stage must be one the one normalizer admits'

out = root / 'build/handoff-observation'
jar = json_runtime.jar(root)
kotlin = pathlib.Path(os.environ.get('KOTLIN_HOME', '/snap/kotlin/current'))
sources = [
    root / 'android/src/ObservationStore.kt',
    root / 'android/src/discovery/HandoffObservation.kt',
    root / 'tests/tools/fixtures/HandoffObservationTest.kt',
]
out.mkdir(parents=True, exist_ok=True)
subprocess.run([str(kotlin / 'bin/kotlinc'), '-jvm-target', '21', '-no-reflect',
                '-classpath', str(jar), '-d', str(out), *map(str, sources)], check=True)
run = subprocess.run(['java', '-cp', os.pathsep.join([str(out), str(jar), str(kotlin / 'lib/kotlin-stdlib.jar')]),
                      'dev.deal.embedding.observation.HandoffObservationTestKt'], capture_output=True, text=True)
if run.returncode != 0:
    output = (run.stdout + run.stderr).strip().splitlines() or [f'exit {run.returncode}']
    raise SystemExit('discovery handoff observation: ' + output[0][:300])
print(run.stdout.strip())
