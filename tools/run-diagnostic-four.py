#!/usr/bin/env python3
"""Opt-in unchanged scenario round; archive private evidence after EACH scenario.

Uses already installed, verified Organizer/diagnostic packages and the configured
loopback gateway. Does not build/install, change providers, reset data or retry.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tarfile

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = 'dev.deal.apps.organizer'
RUNNER = 'dev.deal.diagnostic.originalfour/dev.deal.cutover.tests.CutoverInstrumentation'


def scenario_inputs(path):
    raw = path.read_bytes()
    scenarios = json.loads(raw)
    assert [s['name'] for s in scenarios] == ['budget', 'departure', 'food', 'equipment']
    return raw, scenarios


def summarize(archive, scenario):
    with tarfile.open(archive) as tar:
        events = []
        for name in ['files/embedding-log/previous.jsonl', 'files/embedding-log/events.jsonl']:
            try:
                events += [json.loads(line) for line in tar.extractfile(name).read().splitlines()]
            except KeyError:
                pass
        reports = json.load(tar.extractfile('files/' + scenario + '/reports.json'))
        report = reports[0]
        trace = report.get('trace')
        selected = [e for e in events if trace and e.get('trace') == trace]
        requests = [e for e in selected if e['stage'] == 'model-provider' and e['outcome'] == 'request']
        asks, responses, missing = [], [], []
        # Provider completion receipts identify the originating dispatch even for
        # concurrent lookup calls and native structured answers without choices.
        receipts = {}
        for event in selected:
            if event['stage'] == 'model-provider' and event['outcome'] == 'completed':
                try:
                    receipts[event['parent']] = json.loads(event['target'].split(' ', 1)[1])
                except (KeyError, IndexError, ValueError):
                    pass
        for event in selected:
            artifact = event.get('artifact')
            if not artifact or event['stage'] not in ('logger', 'model-provider'):
                continue
            try:
                data = json.load(tar.extractfile('files/embedding-log/' + artifact + '.json'))
            except (KeyError, json.JSONDecodeError):
                missing.append(artifact)
                continue
            if event['stage'] == 'logger' and isinstance(data, dict):
                if 'ask' in data:
                    asks.append({k: data.get(k) for k in ['stage', 'ask', 'maxTokens', 'thinking', 'diagnostics']})
                elif event.get('target') == 'lookup' and event.get('span') in receipts:
                    receipt = receipts[event['span']]
                    asks.append({'stage': receipt['stage'], 'ask': receipt['ask'],
                                 'maxTokens': receipt['max_tokens'], 'thinking': receipt['thinkingRequested'], 'diagnostics': ''})
            if event['stage'] == 'model-provider' and event['outcome'] == 'response':
                finish = [c.get('finish_reason') for c in data.get('choices', [])]
                if not finish and event.get('parent') in receipts:
                    finish = [receipts[event['parent']]['finish']]
                responses.append({'artifact': artifact, 'usage': data.get('usage'), 'finish': finish})
        restore = None
        try:
            restore = json.load(tar.extractfile('files/' + scenario + '/restore-report.json'))
        except KeyError:
            pass
        return {'report': report, 'processReopen': restore, 'inferenceCalls': len(requests), 'asks': asks,
                'responses': responses, 'missingArtifacts': missing}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--live', action='store_true', help='authorize real inference')
    parser.add_argument('--serial', required=True)
    parser.add_argument('--name', required=True, help='new lowercase letters/digits/hyphens namespace')
    parser.add_argument('--only', nargs='+', choices=['budget', 'departure', 'food', 'equipment'],
                        help='run only these unchanged objects, e.g. after an archived collection failure')
    parser.add_argument('--gateway', default='http://127.0.0.1:8794/generate')
    args = parser.parse_args()
    if not args.live:
        parser.error('--live required: paid inference is never implicit')
    import re
    if not re.fullmatch('[a-z][a-z0-9-]{0,60}', args.name):
        parser.error('invalid private namespace')
    out = ROOT / 'build' / args.name
    out.mkdir()  # Refuse existing evidence, never overwrite/retry a prior round.
    raw, scenarios = scenario_inputs(ROOT / 'tests/scenarios/requests.json')
    (out / 'requests.json').write_bytes(raw)
    (out / 'revision.json').write_text(json.dumps({
        'head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
        'status': subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT, text=True),
        'requestsSha256': hashlib.sha256(raw).hexdigest()}, indent=2))
    adb = ['adb', '-s', args.serial]
    preflight = subprocess.run(adb + ['shell', 'am', 'instrument', '--user', '0', '-w',
        '-e', 'installedProviders', 'true', '-e', 'scenarioGateway', args.gateway, RUNNER],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
    (out / 'preflight.log').write_bytes(preflight.stdout)
    if preflight.returncode or b'INSTRUMENTATION_CODE: -1' not in preflight.stdout:
        raise RuntimeError('provider preflight failed; no scenario inference dispatched')
    results = []
    for scenario in scenarios:
        name = scenario['name']
        if args.only and name not in args.only:
            continue
        directory = args.name + '-' + name
        input_name = directory + '-requests.json'
        shell = f'test ! -e files/{directory} && test ! -e files/{input_name} && cat > files/{input_name}'
        # Exact decoded scenario object, not a modified request or hand-authored source.
        subprocess.run(adb + ['shell', 'run-as', PACKAGE, 'sh', '-c', "'" + shell + "'"],
                       input=json.dumps([scenario], ensure_ascii=False).encode(), check=True, timeout=15)
        timed_out = False
        with (out / (name + '.log')).open('wb') as log:
            try:
                completed = subprocess.run(adb + ['shell', 'am', 'instrument', '--user', '0', '-w',
                    '-e', 'scenarios', input_name, '-e', 'scenarioDirectory', directory,
                    '-e', 'scenarioGateway', args.gateway, RUNNER], stdout=log,
                    stderr=subprocess.STDOUT, timeout=600)
            except subprocess.TimeoutExpired:
                timed_out = True
        restore_timeout = False
        if not timed_out and completed.returncode == 0:
            # Start a new instrumentation invocation. The device verifies that both PID and app
            # process start time changed before reading the saved Experience through the public API.
            ready = subprocess.run(adb + ['shell', 'run-as', PACKAGE, 'test', '-f',
                f'files/{directory}/restore-input.json'], timeout=15)
            if ready.returncode == 0:
                with (out / (name + '-restore.log')).open('wb') as log:
                    try:
                        subprocess.run(adb + ['shell', 'am', 'instrument', '--user', '0', '-w',
                            '-e', 'scenarioRestore', 'true', '-e', 'scenarioDirectory', directory,
                            '-e', 'scenarioGateway', args.gateway, RUNNER], stdout=log,
                            stderr=subprocess.STDOUT, timeout=150)
                    except subprocess.TimeoutExpired:
                        restore_timeout = True
        archive = out / (name + '.tar')
        with archive.open('wb') as output:
            subprocess.run(adb + ['exec-out', 'run-as', PACKAGE, 'tar', '-cf', '-',
                'files/' + directory, 'files/embedding-log'], stdout=output, check=True, timeout=60)
        if timed_out:
            raise RuntimeError('instrumentation timeout; evidence archived, no further run started')
        if completed.returncode:
            raise RuntimeError('instrumentation command failed; evidence archived, no retry')
        summary = summarize(archive, directory)
        results.append(summary)
        (out / (name + '-summary.json')).write_text(json.dumps(summary, indent=2))
        (out / 'summary.json').write_text(json.dumps(results, indent=2))
        report = summary['report']
        restore = summary['processReopen'] or {}
        print(name, report.get('status'), 'process-reopen=' + restore.get('status', 'unproven'),
              str(report.get('elapsedMs')) + 'ms', str(summary['inferenceCalls']) + ' calls',
              (report.get('failure') or restore.get('failure', '')).split('\n')[0], flush=True)
        if restore_timeout:
            raise RuntimeError('process-reopen timeout; evidence archived, no further run started')
    assert (ROOT / 'tests/scenarios/requests.json').read_bytes() == raw
    return report_exit(results)


def report_exit(results):
    # A successful adb command, a replay, or checked same-process behavior is not a live pass.
    return 0 if results and all(
        row['report'].get('status') == 'checked' and row['report'].get('inference') is True
        and row['inferenceCalls'] > 0 and (row.get('processReopen') or {}).get('status') == 'checked'
        and row['processReopen'].get('scenario') == row['report'].get('scenario')
        for row in results) else 1


if __name__ == '__main__':
    raise SystemExit(main())
