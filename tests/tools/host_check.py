"""Shared device-free harness safety: repository lock and bounded process trees."""
import fcntl
import os
from pathlib import Path
import subprocess
import sys

# One declared bound per shared preparation stage, in seconds. Every composing harness passes these to
# its own process calls and `tests/check.py` derives its outer lane bound from the same declaration, so
# a lane bound always contains each stage the harness declares for itself and the harness names the
# stage that overran. A bound is preparation only: no assertion result is cached, skipped or accepted.
# The assertion bound contains the same assertion on a host that is already busy: the composer's node
# groups measured 34-45 s each on the loaded gate host against the 45 s default they used to inherit, so
# the default is declared above twice that measurement instead of below it. A stage that drives more than
# one assertion tree of its own declares a wider stage bound instead: the composer's node groups pass
# `lane_bounds.COMPOSER_NODE`, which contains the settle deadline those groups declare for themselves.
PIN_SECONDS = 10
# A fixture compile contains the same compile on a busy host: the catalogue fixture's cold DEAL compile
# measured 64 s at 2.4x host contention, and the Java fixture compile beside it is the same order of
# javac work over the packaged library.
JAVA_FIXTURE_SECONDS = 90
# A DEAL fixture compile is the whole module graph of the harness that drives it, and the gate launches
# one per sequence at once: the catalogue fixture's 30 modules measured 31.6 s (680 MB peak) and the
# composer's widest, 49 modules, 37.7 s (1.2 GB peak) standing alone here, so the previous 300 s held
# 8-9x a single compile and only ~1.06x five of them under a shared host. Five fixture DEAL compiles
# then measured 271-283 s when they finished and were killed at 300.6-301.1 s when they did not, beside
# four other checkouts' builds on the same eight cores; every one of those is a preparation timeout that
# names no rule, so the bound is declared above that measured concurrent cost instead of just below it.
# A runaway compile is still stopped, with its stage name, well inside the lane bound derived from this.
DEAL_FIXTURE_SECONDS = 600
# One assertion stage is one process tree that compiles and drives a fixture: a composer node group
# measured 21 s on the reference host and 41-45 s on a host running four gates at once, so the shared
# default contains twice the loaded cost. A runaway stage is still stopped, with its name, well inside
# the lane bound every harness derives from this declaration.
ASSERTION_SECONDS = 120


def compile_artifact(root, name, inputs, outputs, command, *, timeout=JAVA_FIXTURE_SECONDS, env=None):
    """Reuse exact validated compiler outputs; callers still execute assertions every time."""
    args = [sys.executable, str(Path(root) / 'tools/build-stage.py'), name,
            '--record', str(Path(outputs[0]).parent / ('.' + name + '.json')),
            '--seconds', str(timeout)]
    for value in inputs:
        args += ['--input', str(value)]
    for value in outputs:
        args += ['--output', str(value)]
    run([*args, '--', *map(str, command)], timeout=timeout + 3, check=True, env=env)


def compile_fixture(root, stage, deal, java_sources, *, deal_timeout=DEAL_FIXTURE_SECONDS):
    """Prepare exact fixture compiler artifacts, retaining no assertion results.

    The DEAL compile bound covers the cold compile of a full fixture module graph; the assertion
    results are never cached, so a wider preparation bound weakens no check."""
    import shutil
    root, stage, deal = map(Path, (root, stage, deal))
    library = root / 'build/embedding-library/classes'
    classes = stage / 'classes'
    jdk = Path(shutil.which('javac')).resolve().parents[1] / 'release'
    def cached(name, inputs, output, command, seconds=JAVA_FIXTURE_SECONDS):
        compile_artifact(root, name, [*inputs, jdk, Path(__file__)], [output],
            ['bash', '-euc', 'rm -rf "$1"; mkdir -p "$1"; shift; exec "$@"',
             'compile', str(output), *map(str, command)], timeout=seconds)
    cached('fixture-java', [*java_sources, library], classes,
           ['javac', '--release', '21', '-proc:none', '-cp', library, '-d', classes, *java_sources])
    cached('fixture-deal', [stage/'src', stage/'ui', *stage.glob('*.d.deal'), stage/'deal.json', library], stage/'js',
           ['java', '-Ddeal.home='+str(deal), '-cp', library, 'deal.Main', 'compile', stage/'src/checks.deal',
            '--backend', 'js', '--output', stage/'js'], deal_timeout)


def run(command, *, timeout=ASSERTION_SECONDS, **kwargs):
    # GNU timeout owns the child's process group: timing out a Node harness also kills
    # its JVM children. A Python subprocess timeout alone only kills the immediate child.
    return subprocess.run(['timeout', '--signal=TERM', '--kill-after=2s', f'{timeout}s',
                           *map(str, command)], **kwargs)


def prepare(root):
    root = Path(root)
    (root / 'build').mkdir(exist_ok=True)
    lock = (root / 'build/.demos-build.lock').open('a')
    if os.environ.get('DEAL_BUILD_LOCK_HELD') != str(root):
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            lock.close()
            raise SystemExit(75)
    run(['python3', root / 'tools/dependencies.py', 'check'], check=True, timeout=PIN_SECONDS)
    return lock  # caller keeps ownership for the entire lane
