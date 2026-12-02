#!/usr/bin/env python3
"""Compile and execute original source and both real rewrites with the pinned packaged compiler."""
import argparse
import json
import os
import pathlib
from host_check import prepare, run

argparse.ArgumentParser(description=__doc__).parse_args()
root = pathlib.Path(__file__).resolve().parents[2]
lock = prepare(root)
compiler = root / 'build/embedding-library/classes'
stage = root / 'build/fragment-semantics/pinned'
stage.mkdir(parents=True, exist_ok=True)
home = pathlib.Path(os.environ.get('DEAL_ROOT', root / 'dependencies/deal')).resolve()
classes = stage / 'classes'
classes.mkdir(exist_ok=True)
run(['javac', '--release', '21', '-cp', str(compiler), '-d', str(classes),
                str(root / 'tools/FragmentSyntax.java'), str(root / 'tools/FragmentQualifier.java'),
                str(root / 'tools/FragmentRegions.java'),
                str(root / 'tools/FragmentAnalysis.java'),
                str(root / 'tests/tools/fixtures/FragmentSemanticsTest.java')], check=True)
source = stage / 'src'
run(['java', '-cp', str(classes) + ':' + str(compiler), 'FragmentSemanticsTest', str(source)], check=True)
(stage / 'deal.json').write_text(json.dumps({'languageVersion': '1.6', 'backend': 'js', 'moduleRoots': ['src']}))
for case, expected in [('returns', '11:10:12:10:4:20:21:20'), ('preservation', '1:11:1:22'), ('current', '15:5:3'), ('templates', 'value 4  `:outer inner 3 😀:'),
                       ('updates', '😀 1:1:3:3:1:10:2:11:24:9:value 4'),
                       ('inferred', '3:1:3:row:2:true'),
                       # An array of functions keeps its grouping in both printers, so the element type is
                       # not reprinted as a function whose result is an array.
                       ('grouping', '3:4:2'),
                       # AppState receivers reached through a conditional alias, a direct conditional and a
                       # container operation name the same owner field as a typed or indexed read, while a
                       # record field of another class keeps its authored name.
                       ('receivers', '1:1:1:1:1:15')]:
    results = {}
    for variant in ['original', 'syntax', 'qualified']:
        name = case + '_' + variant
        output = stage / ('js-' + name)
        run(['java', '-Ddeal.home=' + str(home), '-cp', str(compiler), 'deal.Main', 'compile',
                        str(source / (name + '.deal')), '--backend', 'js', '--output', str(output)], check=True)
        results[variant] = run(['node', '-e',
            'process.stdout.write(JSON.stringify(require(process.argv[1]).run.$f()))',
            str(output / (name + '.js'))], capture_output=True, text=True, check=True).stdout
    assert len(set(results.values())) == 1, results
    assert json.loads(results['original']) == expected, results
print('fragment semantics: local/conditional/transitive partial returns, preservation with identical literals/comments and distinct owners, templates, updates, stable loop refinements, unknown-context literals and imported push, function-array grouping, and contextual receivers through conditional aliases, direct conditionals and container operations; original == structural printer == contextual qualifier')
