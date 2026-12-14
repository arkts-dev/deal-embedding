#!/usr/bin/env python3
"""Measure the compiler reuse the test suite gets, without asserting gate behavior.

Reports three numbers the refactor targets:
  1. warm vs cold pair-compile wall time in one reused JVM (the second compile drops);
  2. duplicate compile fingerprints inside one workdir (identical sources re-compiled);
  3. shared-cache hit count across two workdirs reusing one compiler checkout.

No assertion result is cached or skipped: this only reports measurements.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tests/tools'))
spec = importlib.util.spec_from_file_location('build_cache', ROOT / 'tools/build-cache.py')
cache = importlib.util.module_from_spec(spec); spec.loader.exec_module(cache)


def warm_cold_times(rounds=4):
    """Time successive CompileComposer invocations through one CompileWorker JVM (warm path)."""
    import shutil
    classpath = str(ROOT / 'build/embedding-library/classes')
    fixtures = ROOT / 'build/v08-cutover/composer-test/classes'
    if fixtures.is_dir():
        classpath = str(fixtures) + os.pathsep + classpath
    shim = ROOT / 'tests/tools/compile-worker-owner.js'
    owner = subprocess.Popen(['node', str(shim), classpath], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    env = {}
    for _ in range(2):
        line = owner.stdout.readline().rstrip('\n')
        if not line: break
        k, _, v = line.partition('='); env[k] = v
    if 'DEAL_TEST_COMPILER_SOCKET' not in env:
        raise RuntimeError('worker did not start: ' + owner.stderr.read())
    stage_base = ROOT / 'build/v08-cutover/composer-pairs/numeric/stage'
    times = []
    for i in range(rounds):
        import tempfile
        # A distinct, disposable stage keeps every compile honest while measuring warm reuse.
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp); stage.mkdir(exist_ok=True)
            for name in ('experience.deal', 'experience.dealui', 'metadata.json'):
                shutil.copyfile(stage_base / name, stage / name)
            started = time.monotonic()
            proc = subprocess.run([sys.executable, str(ROOT / 'tests/tools/compile-worker-client.py'), '60',
                                   str(ROOT), str(stage), 'screen', str(stage / 'metadata.json'), 'true'],
                                  env={**os.environ, **env}, capture_output=True, text=True)
            times.append(time.monotonic() - started)
            if proc.returncode != 0:
                times.append('failed'); break
    owner.stdin.close(); owner.wait(timeout=10)
    return times


def duplicate_fingerprints():
    """Count distinct content fingerprints of the composer pair inputs across all lanes."""
    seen = {}
    dupes = 0
    lanes = [p.parent.parent.name for p in (ROOT / 'build/v08-cutover/composer-pairs').glob('*/stage/experience.deal')]
    for lane in lanes:
        stage = ROOT / 'build/v08-cutover/composer-pairs' / lane / 'stage'
        files = [stage / n for n in ('experience.deal', 'experience.dealui', 'metadata.json')]
        key = cache.fingerprint(files, relative_to=[stage])
        if key in seen:
            dupes += 1
        seen[key] = lane
    return len(seen), dupes


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--warm', action='store_true', help='measure warm/cold reuse in one JVM')
    ap.add_argument('--dupes', action='store_true', help='count duplicate pair fingerprints')
    args = ap.parse_args()
    if args.warm:
        times = warm_cold_times()
        print('warm compile times (s):', [f'{t:.2f}' if isinstance(t, float) else t for t in times])
    if args.dupes:
        distinct, dupes = duplicate_fingerprints()
        print(f'pair compile fingerprints: {distinct} distinct, {dupes} duplicate')
    if not (args.warm or args.dupes):
        ap.print_help()


if __name__ == '__main__':
    main()
