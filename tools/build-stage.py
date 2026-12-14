#!/usr/bin/env python3
"""Content-validated, bounded build stages. Cache artifacts, never test results."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import zipfile

spec = importlib.util.spec_from_file_location('build_cache', Path(__file__).with_name('build-cache.py'))
cache = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cache)


def fingerprint(paths, relative_to=None):
    return cache.fingerprint(paths, archive_contents=True, relative_to=relative_to)


def valid(record, key, outputs, output_relative):
    if not record or record.get('key') != key:
        return False
    try:
        return record.get('outputs') == fingerprint(outputs, output_relative)
    except FileNotFoundError:
        return False


def _relative_pivot(paths):
    """The common ancestor of a path set, so the content key is path-independent: the same source at
    the same repo-relative location (a shared dependency checkout under a different absolute workdir)
    fingerprints identically. Pure-path, existence-independent, so an output directory that the compile
    has not created yet pivots identically to one it has."""
    if not paths:
        return None
    common = Path(os.path.commonpath([os.path.abspath(str(p)) for p in paths]))
    return [common]


def _record_path(record_arg, inputs_key):
    """A shared cache directory makes identical stage records reusable across workdirs; the default
    keeps the per-output record beside its output so a shared directory is opt-in only. In the shared
    directory the record is named by the input-content key (not the stage name) so two different stages
    with different sources never collide, while identical inputs dedup across workdirs."""
    shared = os.environ.get('DEAL_BUILD_CACHE_DIR')
    if shared:
        return Path(shared) / (inputs_key + '.json')
    return record_arg


def _shared_outputs_archive(record_arg):
    return record_arg.with_name(record_arg.stem + '.zip')


def _restore_shared_outputs(record_arg, outputs):
    """A shared-cache hit must repopulate the current workdir's output tree, because the bytes were
    produced in a different workdir and only the archive is shared. Restore then re-validate content."""
    archive = _shared_outputs_archive(record_arg)
    if not archive.exists():
        return False
    for output in outputs:
        target = Path(output)
        shutil.rmtree(target, ignore_errors=True) if target.is_dir() else target.unlink(missing_ok=True)
    with zipfile.ZipFile(archive) as zf:
        zf.extractall(Path(outputs[0]).parent)
    return True


def _store_shared_outputs(record_arg, outputs):
    """Store the emitted bytes so another workdir can restore them on a hit."""
    archive = _shared_outputs_archive(record_arg)
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as zf:
        base = Path(outputs[0]).parent
        for output in outputs:
            p = Path(output)
            if p.is_dir():
                for f in sorted(p.rglob('*')):
                    if f.is_file():
                        zf.write(f, f.relative_to(base))
            elif p.is_file():
                zf.write(p, p.relative_to(base))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    parser.add_argument('--record', required=True, type=Path)
    parser.add_argument('--input', action='append', default=[])
    parser.add_argument('--output', action='append', default=[])
    parser.add_argument('--seconds', type=float, default=30)
    parser.add_argument('--plan', action='store_true')
    parser.add_argument('--force', action='store_true')
    argv = sys.argv[1:]
    split = argv.index('--') if '--' in argv else len(argv)
    args = parser.parse_args(argv[:split])
    if args.seconds <= 0 or not args.input or not args.output:
        parser.error('positive bound, explicit inputs and outputs required')
    command = argv[split+1:]
    if not command:
        parser.error('command required after --')
    relative_to = _relative_pivot([*args.input, *args.output])
    output_relative = _relative_pivot(args.output)

    def _norm(arg):
        # Paths under the workdir root are workdir-relative; an argument or path outside it (a JDK, a
        # tool, a flag) keeps its spelling. This makes the key path-independent across checkouts.
        p = Path(arg)
        if relative_to and p.is_absolute():
            try:
                return str(p.relative_to(relative_to[0]))
            except ValueError:
                return arg
        return arg

    # Bash exported functions contain the actual command body. Hash it, not just its name. The invoked
    # function is the last command argument, normalized so a shared dependency path never leaks workdir
    # identity into the key.
    function = _norm(command[-1])
    names = [function] + (['small_policy'] if function in ('assistance_policy', 'logging') else [])
    body = {name: os.environ.get('BASH_FUNC_' + name + '%%', '') for name in names}
    option_names = ['JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS']
    if function in ('kotlin', 'test_kotlin'):
        option_names += ['JAVA_OPTS', 'KOTLIN_OPTS']
    tool_options = {k: os.environ.get(k, '') for k in option_names}
    try:
        inputs = fingerprint(args.input, relative_to)
    except FileNotFoundError as error:
        print(f'[build-stage] {args.name}: prerequisite absent: {error}', file=sys.stderr)
        return 3
    key = {'inputs': inputs, 'command': [_norm(a) for a in command], 'body': body, 'tool_options': tool_options,
           'runner': fingerprint([Path(__file__), Path(__file__).with_name('build-cache.py')], relative_to)}
    record_arg = _record_path(args.record, inputs)
    shared = os.environ.get('DEAL_BUILD_CACHE_DIR')
    try:
        record = json.loads(record_arg.read_text())
    except (OSError, ValueError):
        record = None
    # A shared-cache hit may reference bytes produced in a different workdir: restore them into this
    # workdir's output tree, then validate content exactly as the default path does.
    hit = not args.force and valid(record, key, args.output, output_relative)
    if shared and record is not None and record.get('key') == key and not hit:
        if _restore_shared_outputs(record_arg, args.output):
            hit = valid(record, key, args.output, output_relative)
    print(f'[build-stage] {args.name}: {"hit" if hit else "MISS"} bound={args.seconds:g}s', flush=True)
    if args.plan:
        return 0 if hit else 3
    if hit:
        return 0
    args.record.unlink(missing_ok=True)  # failed/partial output can never be accepted
    started = time.monotonic()
    result = subprocess.run(['timeout', '--signal=TERM', '--kill-after=2s', f'{args.seconds}s', *command])
    elapsed = time.monotonic() - started
    print(f'[build-stage] {args.name}: exit={result.returncode} elapsed={elapsed:.2f}s', flush=True)
    if result.returncode:
        if result.returncode in (124, 137):
            print(f'[build-stage] stopped at {args.name}; earlier validated stages are retained. '
                  'Inspect this stage, do not restart a whole gate.', file=sys.stderr)
        return result.returncode
    if fingerprint(args.input, relative_to) != key['inputs']:
        raise RuntimeError('stage inputs changed during execution; output not recorded')
    record = {'key': key, 'outputs': fingerprint(args.output, output_relative), 'elapsed': elapsed}
    record_arg.parent.mkdir(parents=True, exist_ok=True)
    temporary = record_arg.with_suffix('.tmp')
    temporary.write_text(json.dumps(record, sort_keys=True))
    temporary.replace(record_arg)
    if shared:
        _store_shared_outputs(record_arg, args.output)
    return 0


if __name__ == '__main__':
    sys.exit(main())
