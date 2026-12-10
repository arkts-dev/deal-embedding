#!/usr/bin/env python3
"""Stage-specific guidance is exact spec text; no inference or application inputs."""
import json
import pathlib
import re
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]


class GuidanceTest(unittest.TestCase):
    def test_generated_stage_contracts(self):
        spec_path = ROOT / 'docs/spec-v0.9.md'
        spec = spec_path.read_text()
        words = int(subprocess.check_output(['wc', '-w', str(spec_path)], text=True).split()[0])
        self.assertLessEqual(words, 9000)
        with tempfile.TemporaryDirectory() as directory:
            stage = pathlib.Path(directory)
            subprocess.run(['javac', '-d', str(stage), str(ROOT / 'tools/GenerationGuidance.java')], check=True)
            output = stage / 'guidance.deal'
            subprocess.run(['java', '-cp', str(stage), 'GenerationGuidance', str(ROOT),
                            str(ROOT / 'dependencies/deal'), str(output)], check=True)
            values = {name: json.loads(text) for name, text in re.findall(
                r'export function (\w+)\(\): string \{ return ("(?:[^"\\]|\\.)*"); \}', output.read_text())}
        self.assertEqual(values['specification'], spec)
        planning = values['planningSpecification']
        for text in ['### Requirements and dependencies', '### Generation validation',
                     '### Mechanism resolution and bindings', '### Target']:
            self.assertIn(text, planning)
        self.assertNotIn('### Decisions', planning)
        selection = values['selectionSpecification']
        self.assertIn('### Decisions', selection)
        self.assertIn('0.000001', selection)
        self.assertNotIn('### Generation validation', selection)
        for name in ['planningSpecification', 'selectionSpecification']:
            self.assertNotIn('Plan {', values[name])
            self.assertNotIn('SelectionAnswer {', values[name])
        writing = values['writingSpecification']
        for text in ['<classes>', '<fields>', '<functions>', '<view>', 'one owner',
                     'read-only', 'nonnullable', 'Constructive calculations', 'correlation',
                     'never auto-replay', 'Payload events consume', 'Card components:']:
            self.assertIn(text, writing)
        for text in ['EncodedValue tags:', '### Observation', '| Component | Props-class',
                     '### Inference bounds']:
            self.assertNotIn(text, writing)
        # Each generated passage is copied verbatim from the authority, not a new
        # hand-maintained contract. Full pack/language retain all APIs and syntax.
        for name in ['planningSpecification', 'selectionSpecification', 'writingSpecification']:
            for paragraph in values[name].strip().split('\n\n'):
                self.assertIn(paragraph, spec)
        self.assertEqual(values['pack'], (ROOT / 'ui/platform.dealui-pack').read_text())
        language_spec = (ROOT / 'dependencies/deal/docs/spec-v1.6.md').read_text()
        passages = ''.join(language_spec[language_spec.index(start):language_spec.index(end, language_spec.index(start))] + '\n'
                           for start, end in [('### String escapes and Unicode\n', '### Numbers\n'),
                                              ('### Semicolon rules\n', '## Type system\n'),
                                              ('## Type system\n', '### Equality and comparison operand rules\n'),
                                              ('## Classes\n', '## Functions\n'),
                                              ('## Functions\n', '## Records\n'),
                                              ('## Records\n', '## Arrays\n'),
                                              ('## Arrays\n', '## Async/Await\n'),
                                              ('## Async/Await\n', '## Modules, declarations, standard library, and host ABI\n'),
                                              ('### Standard library builtins\n', '### Host APIs\n')])
        self.assertEqual(values['language'], passages)
        self.assertIn('Unbraced bodies exclude declarations', values['language'])
        self.assertIn('Declarations without initializers require annotation', values['language'])
        self.assertIn('Local `const` booleans retain true/false refinements', values['language'])
        self.assertIn('Under contextual `unknown`, object literals infer', values['language'])
        self.assertIn('Reject other unions.', values['language'])
        self.assertIn('Record/Promise applications are closed builtins, not general generics.', values['language'])
        self.assertIn('Reject promise variables, nesting and unions.', values['language'])
        self.assertLess(len(planning), 11000)
        self.assertLess(len(selection), 1500)
        self.assertLess(len(writing), 20000)


if __name__ == '__main__':
    unittest.main()
