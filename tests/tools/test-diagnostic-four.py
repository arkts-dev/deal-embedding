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
            self.assertEqual(result['missingArtifacts'], ['gone'])
            self.assertEqual(result['responses'][0]['finish'], ['length'])


if __name__ == '__main__':
    unittest.main()
