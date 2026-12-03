#!/usr/bin/env python3
"""Cache compiler artifacts for a generated pair, never checker or runtime verdicts.

The caller holds the build lock. Each cache entry owns its staging/output tree; a hit must
validate both inputs and emitted bytes before publishing a copy to the caller's output tree.
"""
import argparse
import importlib.util
import os
from pathlib import Path
import shutil
import sys

from host_check import compile_artifact

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('pair_cache', ROOT / 'tools/build-cache.py')
cache = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cache)


def compile_pair(root, stage, classpath, target, fresh, seconds):
    root, stage = Path(root), Path(stage)
    deal = Path(os.environ.get('DEAL_ROOT', root / 'dependencies/deal')).resolve()
    ui = Path(os.environ.get('DEAL_UI_ROOT', root / 'dependencies/deal-ui')).resolve()
    files = [stage / name for name in ('experience.deal', 'experience.dealui', 'metadata.json')]
    providers = stage / 'providers.txt'
    if providers.exists():
        files.append(providers)
        for line in providers.read_text().splitlines():
            if line.strip():
                files.append(stage / line.split('=', 1)[1])
    # Paths distinguish independent callers; contents distinguish every candidate/revision.
    key = cache.fingerprint(files)
    directory = root / 'build/verification/pair-cache' / key / 'stage'
    directory.mkdir(parents=True, exist_ok=True)
    for obsolete in directory.iterdir():
        if obsolete.is_file():
            obsolete.unlink()
    for source in files:
        shutil.copyfile(source, directory / source.name)
    packaged = root / 'build/embedding-consumer/assets'
    if not packaged.is_dir():
        packaged = root / 'build/embedding-library/aar/assets'
    inputs = [*files, Path(__file__), ROOT / 'tests/tools/host_check.py',
              ROOT / 'tests/tools/compile-worker-client.py',
              *[Path(part) for part in classpath.split(os.pathsep)],
              ui / 'ui', root / 'ui/platform.dealui-pack',
              *[root / 'api' / name for name in ('graphics.d.deal', 'day.d.deal', 'probe.d.deal')],
              packaged / 'generation/session.d.deal', packaged / 'distribution/embedding/policy.deal',
              packaged / 'embedding/prop-constraints.json', packaged / 'embedding/card-profile.json',
              Path(shutil.which('java')).resolve().parents[1] / 'release']
    output = directory.parent / 'composed-executable'
    published = stage.parent / 'composed-executable'
    # A failed compile must not leave a previous candidate looking like this request's output.
    shutil.rmtree(published, ignore_errors=True)
    arguments = [root, directory, target, directory / 'metadata.json', fresh]
    if os.environ.get('DEAL_TEST_COMPILER_SOCKET'):
        command = [sys.executable, ROOT / 'tests/tools/compile-worker-client.py', seconds, *arguments]
    else:
        command = ['java', '-Ddeal.home=' + str(deal), '-cp', classpath, 'CompileComposer', *arguments]
    compile_artifact(root, 'pair', inputs, [output],
                     ['bash', '-euc', 'rm -rf "$1"; shift; exec "$@"', 'compile', output,
                      *command], timeout=seconds)
    shutil.copytree(output, published)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('classpath')
    parser.add_argument('target', choices=('screen', 'chat', 'card'))
    parser.add_argument('fresh', choices=('true', 'false'))
    parser.add_argument('--seconds', type=float, default=120)
    args = parser.parse_args()
    compile_pair(ROOT, args.stage, args.classpath, args.target, args.fresh, args.seconds)


if __name__ == '__main__':
    main()
