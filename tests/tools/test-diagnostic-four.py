#!/usr/bin/env python3
"""Device-free tests for per-scenario diagnostic evidence collection."""
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('round_runner', ROOT / 'tools/run-diagnostic-four.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class Evidence(unittest.TestCase):
    def test_exit_reflects_journey_results(self):
        def result(status='checked', restore='checked', calls=2, inference=True, restored_scenario='budget'):
            return {'report': {'status': status, 'scenario': 'budget', 'inference': inference},
                    'processReopen': {'status': restore, 'scenario': restored_scenario} if restore else None,
                    'inferenceCalls': calls}

        self.assertEqual(runner.report_exit([result()] * 4), 0)
        for row in [result(status) for status in ('failed', 'blocked', 'initialized', None)] + [
            result(restore='failed'), result(restore=None), result(calls=0),
            result(inference=False), result(restored_scenario='equipment'),
        ]:
            with self.subTest(row=row):
                self.assertEqual(runner.report_exit([result()] * 3 + [row]), 1)
        self.assertEqual(runner.report_exit([]), 1)

    def test_original_objects_and_order(self):
        raw, scenarios = runner.scenario_inputs(ROOT / 'tests/scenarios/requests.json')
        self.assertEqual(json.loads(raw), scenarios)
        for scenario in scenarios:
            self.assertEqual(json.loads(json.dumps([scenario]))[0], scenario)

    def test_rotated_events_and_missing_artifacts(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'budget.tar'
            event = {'trace': 't', 'stage': 'model-provider', 'outcome': 'request', 'artifact': 'gone'}
            response = {'trace': 't', 'stage': 'model-provider', 'outcome': 'response', 'artifact': 'reply'}
            source = {'trace': 't', 'stage': 'compiler-ui', 'outcome': 'started', 'artifact': 'plain-source'}
            files = {'files/private-budget/reports.json': [{'trace': 't', 'status': 'failed'}],
                     'files/embedding-log/reply.json': {'choices': [{'finish_reason': 'length'}], 'usage': {'completion_tokens': 24}}}
            with tarfile.open(archive, 'w') as tar:
                for name, data in files.items():
                    raw = json.dumps(data).encode()
                    info = tarfile.TarInfo(name); info.size = len(raw)
                    tar.addfile(info, io.BytesIO(raw))
                for name, data in [('previous.jsonl', event), ('events.jsonl', response)]:
                    raw = (json.dumps(data) + '\n' + (json.dumps(source) + '\n' if name == 'events.jsonl' else '')).encode()
                    info = tarfile.TarInfo('files/embedding-log/' + name); info.size = len(raw)
                    tar.addfile(info, io.BytesIO(raw))
            result = runner.summarize(archive, 'private-budget')
            self.assertEqual(result['inferenceCalls'], 1)
            self.assertIsNone(result['processReopen'])
            self.assertEqual(result['missingArtifacts'], ['gone'])
            self.assertEqual(result['responses'][0]['finish'], ['length'])

    def test_lookup_and_structured_receipts(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'round.tar'
            events = [
                {'trace':'t','stage':'logger','outcome':'started','target':'lookup','span':'lookup','artifact':'ask'},
                {'trace':'t','stage':'model-provider','outcome':'completed','parent':'lookup','target':'model '+json.dumps({'stage':'lookup','ask':2,'max_tokens':6000,'thinkingRequested':False,'finish':'stop'})},
                {'trace':'t','stage':'model-provider','outcome':'request','parent':'lookup'},
                {'trace':'t','stage':'model-provider','outcome':'completed','parent':'selector','target':'jev '+json.dumps({'finish':'stop'})},
                {'trace':'t','stage':'model-provider','outcome':'response','parent':'selector','artifact':'selection'}]
            files = {'files/private/reports.json':json.dumps([{'trace':'t'}]),
                     'files/private/restore-report.json':json.dumps({'scenario':'food','status':'checked'}),
                     'files/embedding-log/ask.json':json.dumps({'id':'status','input':'lookup'}),
                     'files/embedding-log/selection.json':json.dumps({'answers':{'q':{'choice':'covered'}}}),
                     'files/embedding-log/events.jsonl':'\n'.join(map(json.dumps,events))}
            with tarfile.open(archive,'w') as tar:
                for name, text in files.items():
                    raw=text.encode(); info=tarfile.TarInfo(name);info.size=len(raw)
                    tar.addfile(info,io.BytesIO(raw))
            result=runner.summarize(archive,'private')
            self.assertEqual(result['processReopen'], {'scenario': 'food', 'status': 'checked'})
            self.assertEqual(result['asks'],[{'stage':'lookup','ask':2,'maxTokens':6000,'thinking':False,'diagnostics':''}])
            self.assertEqual(result['responses'][0]['finish'],['stop'])


if __name__ == '__main__':
    unittest.main()
