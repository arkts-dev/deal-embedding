#!/usr/bin/env python3
"""Compile replacement DEAL contracts and execute their real exported policy, no inference."""
import json
import os
import pathlib
import shutil
from host_check import prepare, run, compile_fixture
import lane_bounds
import time

started = time.monotonic()

ROOT = pathlib.Path(__file__).resolve().parents[2]
lock = prepare(ROOT)
EMBEDDING = ROOT
DEAL = pathlib.Path(os.environ.get('DEAL_ROOT', ROOT / 'dependencies/deal')).resolve()
DEAL_UI = pathlib.Path(os.environ.get('DEAL_UI_ROOT', ROOT / 'dependencies/deal-ui')).resolve()
STAGE = ROOT / 'build/v08-cutover/contract-tests'
STAGE.mkdir(parents=True, exist_ok=True)
source = STAGE / 'src'
shutil.rmtree(source, ignore_errors=True)
source.mkdir(exist_ok=True)
for name in ['decoded', 'construction-schema', 'stage-schema', 'requirements', 'disclosure', 'plan', 'selection', 'screen', 'custom-fragment', 'source-revisions', 'source-literals', 'inference', 'questions', 'bindings', 'mechanisms', 'operations', 'embedding-policy', 'planning', 'coverage', 'construction-selection', 'formula', 'grounding', 'graphics', 'events', 'select-decisions', 'classification', 'isolated-check', 'admission', 'alignment', 'settlement']:
    shutil.copyfile(EMBEDDING / f'core/{name}.deal', source / f'{name}.deal')
shutil.copyfile(ROOT / 'tests/tools/fixtures/construction-contracts.deal', source / 'checks.deal')
shutil.rmtree(STAGE / 'ui', ignore_errors=True)
shutil.copytree(DEAL_UI / 'ui', STAGE / 'ui')
for obsolete in STAGE.glob('*.d.deal'): obsolete.unlink()
externals = {}
for path in (EMBEDDING / 'core/host').glob('*.d.deal'):
    shutil.copyfile(path, STAGE / path.name)
    module = 'embedding' if path.name == 'embedding.d.deal' else 'embedding/' + path.name.removesuffix('.d.deal')
    externals[module] = {'declaration': path.name}
(STAGE / 'deal.json').write_text(json.dumps({'languageVersion': '1.6', 'backend': 'js', 'moduleRoots': ['src','ui'], 'externals': externals}))
classes = STAGE / 'classes'
cp = str(classes) + os.pathsep + str(ROOT / 'build/embedding-library/classes')
# The fixture DEAL graph is 23 modules; its cold compile is 13 s measured on this toolchain, and a
# loaded machine has stretched the same compiler by 2.5x (see tools/stage-bounds.txt), so the declared
# preparation bound keeps headroom instead of turning a passing assertion into an infrastructure
# timeout. No assertion result is cached by it.
compile_fixture(ROOT, STAGE, DEAL, [ROOT / 'tools' / (name + '.java') for name in ['FragmentSyntax', 'FragmentRegions', 'FragmentQualifier', 'FragmentMechanisms', 'FragmentAnalysis']], deal_timeout=lane_bounds.DEAL)
# The assertion lane itself is bounded, never cached: 31 s measured on this toolchain, so the declared
# bound keeps headroom for a slower machine without changing any assertion.
run(['node', str(ROOT / 'tests/tools/test-construction-contracts.js'), str(STAGE / 'js')], check=True, timeout=lane_bounds.CONTRACT_NODE, env={**os.environ, 'DEAL_CONTRACT_CLASSPATH': cp})
# The user-owned replacement rule is a call site, not a second predicate: it must read the answered need
# evidence the fill pass reads, so a quote only a resolved answer supplies is evidence on that route too.
# The seed rule above cannot serve it: seeds are admitted while a plan is decoded, before any answer exists.
construction = (ROOT / 'core/construction.deal').read_text()
assert '!disclosure.admitsNeedQuote(context.original,context.facts,input.answers,prompt.quote)' in construction, \
    'the user-owned replacement rule does not read the answered need evidence'
# One production resolution path: ordinary construction, an unresolved requirement and a null-plan outcome
# all discover and bind through core/mechanisms.deal, so no route restates the resolution, coverage or
# argument rules for itself. Removing a call site fails this item instead of passing on the module alone.
writer = (ROOT / 'core/custom-writing.deal').read_text()
decisions = (ROOT / 'core/select-decisions.deal').read_text()
assert 'mechanisms.needs(plan)' in construction and 'mechanisms.plan(plan,original,facts)' in construction, \
    'ordinary construction does not resolve its needs and issued values through the one resolution path'
assert 'mechanisms.issued(registry)' in construction and 'mechanisms.bind(need,registry.contracts,emitted,selected.module,selected.function)' in construction, \
    'ordinary construction does not bind through the one resolution path over the sources it issues'
assert 'mechanisms.fromRequirements(input.requirements as Record<string, unknown>)' in writer, \
    'a null-plan outcome does not resolve the authoritative requirement record'
assert 'mechanisms.bind(need,contracts,sources' in writer and 'mechanisms.resolve([need],contracts,declared)' in writer and 'mechanisms.unique(resolution,need.id)' in writer, \
    'the whole/custom fallback does not bind through the one resolution path'
assert 'decisions.bindingOptions(need,registry.contracts,declared)' in construction and 'decisions.bindingOptions(need,contracts,declared)' in writer, \
    'a binding decision is not taken over the plan-declared source set'
assert 'export function bindingOptions(need: mechanisms.Need' in decisions and 'mechanisms.external(need)' in decisions, \
    'the binding decision does not read the one resolution path or distinguish local interactions'
# Settled construction work is derived from the composition that really exists, never from the identities a
# selection settled: only a placed instance fulfils an obligation, the reopened obligation resolves against
# the publishers the composition placed, and a failed implementation of an existing requirement is not
# withheld by an addition decision that was issued from the first batch's settled set.
assert 'settling.derive(attempted,composition.screen.instances)' in construction, \
    'construction does not derive its settled work from the checked composition'
assert 'alignment.run(context,plan,reopened,[],settledWork.kinds,settledWork.publishers)' in construction, \
    'a reopened obligation does not resolve against the publishers the composition placed'
assert 'recoveredCandidates(plan,rejectedIds,bypassed,settledWork)' in construction and \
    'alignmentCandidates(plan,rejected,bypassed)' in construction, \
    'the recovery pass can offer a request-rejected need a kind a failed reservation released'
assert 'settling.recoverable(settledWork,id,decisions.additionAccepted(id,second.answers))' in construction, \
    'a failed implementation of an existing requirement is gated by an unrelated addition decision'
assert 'for (let id of bound.attempted) { if (!Object.hasOwn(composition.bindings,id))' in construction and \
    'return {bindings:result,reasons:reasons,attempted:attempted};' in construction, \
    'a requested operation the Bind stage could not issue is not recorded as a failed implementation'
assert 'export function recoverable(settlement: Settlement, need: string, additionAccepted: boolean)' in (ROOT / 'core/settlement.deal').read_text(), \
    'settlement does not distinguish a failed implementation from a proposed addition'
# Independent grounding is one production predicate the figure part reaches for both the issued formula and the
# written replacement: a formula and the example written with it are not evidence for each other, so removing
# either call site leaves a self-consistent but incorrect pair issuable and fails this item.
parts_source = (ROOT / 'core/parts.deal').read_text()
assert 'grounding.example(plan,need,available,expression,s.text(need.spec.formula)' in parts_source, \
    'the issued figure formula is not grounded on the plan data independently of its example'
assert 'grounding.example(plan,writtenNeed as plans.Need,figure.operands,replacement,written' in parts_source, \
    'a written formula replacement is not grounded on the plan data independently of its example'
assert 'if (figure.refusal !== "") {' in parts_source, \
    'a figure the plan data contradicts is emitted instead of keeping its located refusal'
formula_source = (ROOT / 'core/formula.deal').read_text()
assert 'function quotient(left: Dim, right: Dim, factor: number): Dim' in formula_source and \
    'function unified(left: Dim, right: Dim, operator: string): Dim' in formula_source, \
    'the formula grammar does not carry the declared measures that ground units and operand order'
assert 'function timeConverted(measure: string, factor: number, divided: boolean): Dim' in formula_source, \
    'the formula grammar does not record the declared seconds-to-minutes conversion or its unmatched direction'
assert 'if (left.scale === 0) { return money(0,left.currency); }' in formula_source, \
    'a money quotient shifts a major amount out of its unit instead of leaving it major'
assert 'if (productScale < 0) { productScale = 0; }' in formula_source, \
    'a money product leaves a below-major scale instead of the major amount it is'
assert 'if (right.measure === "count" && !dimensionless(left.measure))' in formula_source, \
    'a count denominator is not treated as a quantity, so an amount or duration per item has no measure'
assert 'if (left.measure === "percent" && !dimensionless(right.measure))' in formula_source, \
    'a declared percent unifies additively with a declared dimensional measure'
assert 'Formula multiplies two declared money values: ' in formula_source, \
    'a product of two money values drops its currency instead of recording the contradiction'
assert 'function conversionFactor(value: Expression): number' in formula_source and 'if (value.datum) { return -1; }' in formula_source, \
    'an example datum is folded into the conversion factor the grammar reads as a declaration'
assert 'let factor: number = conversionFactor(right);' in formula_source and 'if (operator === "*" && factor < 0) { factor = conversionFactor(left); }' in formula_source, \
    'a commutative product reads its declared conversion factor from one operand order only'
assert 'if (recorded === "" && arg.fault !== "") { recorded = arg.fault; }' in formula_source, \
    'a recorded contradiction in a call argument is dropped instead of becoming the call own contradiction'
assert 'function factorScale(value: Dim): number' in formula_source and 'if (value.scale === 2 || value.scale === -2) { return value.scale; }' in formula_source, \
    'a residual power-of-ten factor shifts the money scale instead of leaving it as ordinary magnitude'
grounding_source = (ROOT / 'core/grounding.deal').read_text()
assert 'entry.datum = value;' in grounding_source and 'entry.datum = s.finite(example[operand.id]);' in grounding_source, \
    'a boundary probe or example value is issued as a declared operand value instead of probe data'
assert 'if (format === "time_of_day") { return "minutes"; }' in grounding_source, \
    'a time of day figure declares no dimension, so a monetary or duration expression is published as a clock time'
assert 'rest = withoutWord(rest,"cent");' in grounding_source and 'function currencyCode(text: string): string' in grounding_source, \
    'a minor-unit declaration or a spelled-out currency name does not decide the currency it names'
assert 'if (text.includes("canadian")) { return "cad"; }' in grounding_source and 'if (text === "usd" || text === "us dollar"' in grounding_source, \
    'a qualified currency name is collapsed to the code of a different currency'
assert 'export function moneyExponent(unit: string): number' in grounding_source and 'if (format === "money") { if (!representableAt(value,moneyExponent(unit)))' in grounding_source, \
    'a declared display count is treated as the money value scale instead of the declared unit'
assert 'export function minorUnits(unit: string): boolean' in grounding_source and 'which holds whole minor units' in grounding_source, \
    'a minor-unit money input admits a fractional example the emitted control can never hold'
assert 'export function unitScale(unit: string): number { if (minorUnits(unit)) { return 2; } return 0; }' in grounding_source, \
    'the money scale and the minor-unit domain are decided by two different predicates'
assert 'resultCase(format,unit,foldedValue,"the value the formula computes at the example")' in grounding_source, \
    'the declared result case is judged on the example claim instead of the value the formula computes'
assert 'export function resultCaseSource(format: string, unit: string, value: string): string' in grounding_source and \
    'grounding.resultCaseSource(figure.format,figure.unit,figure.expression.source)' in parts_source, \
    'the emitted figure readiness does not carry the declared result case, so an edit can publish outside it'
assert 'export function representableSource(value: string, exponent: number): string' in grounding_source and \
    'grounding.representableSource(parsed,grounding.moneyExponent(input.unit))' in parts_source, \
    'the emitted money draft domain and the grounder judge the declared unit scale with two different rules'
assert 'if (input.kind === "time" && (Math.floor(value) !== value || value < 0 || value > 1439))' in grounding_source and \
    'if (input.kind === "count" || input.kind === "time" || input.kind === "date") { places = 0; grid = true; }' in grounding_source, \
    'a time input' + "'" + ' own domain is neither validated nor probed across the day'
assert 'low = quantizeLow(input.min as number, scale);' in grounding_source and \
    'admit no value its control can hold' in grounding_source, \
    'a probe boundary is not derived from the domain the emitted control admits'
assert 'return "(Math.abs("+scaled+") <= 9007199254740991 && Math.abs("+scaled+" - Math.round("+scaled+")) <= 4.440892098500626e-16 * Math.max(1, Math.abs("+scaled+")))";' in grounding_source and \
    'if (!(Math.abs(scaled) <= 9007199254740991)) { return false; }' in grounding_source, \
    'the emitted scale readiness and the grounder use different bounds or tolerances, so they decide different values'
assert 'function exhausted' not in grounding_source and 'formula.evaluate(prepared,input.id,step)' in grounding_source and \
    'return wholeDomain(low,high,step);' in grounding_source, \
    'a bounded whole-number domain is sampled or compiled per value instead of judged at every value it can hold'
assert 'return dim("percent",shift);' in formula_source and 'if (shift === 0) { return dim("number",0); }' in formula_source, \
    'a percent quotient does not keep its hundredths until they are divided out'
assert 'Formula mixes declared currencies: ' in formula_source, \
    'the grammar does not compare the currencies its money operands declare'
assert 'fault:guard.fault' in formula_source and 'if (reported === "") { reported = right.fault; }' in formula_source, \
    'a recorded contradiction is not carried through a conditional condition or a boolean conjunction'
assert 'measure: string; scale: number; known: boolean; currency: string; fault: string;' in formula_source, \
    'a formula expression does not carry its declared measure, scale, determinedness, currency and recorded contradiction'
# The missing-need lookup keys reuse by need, issued query and frozen-input digest, and the
# construction route supplies the digest over every frozen lookup input rather than contracts alone.
assert 'let frozen: lookup.Frozen = {definitions:s.encode(offered),targets:targets,contracts:context.contracts,original:context.original,facts:context.facts,plan:s.encode(plan)}' in construction and \
    'digest:await lookup.frozenDigest(frozen)' in construction, \
    'the construction route supplies a contracts-only lookup digest'
lookup_source = (ROOT / 'core/lookup.deal').read_text()
assert 'export class Entry { need: string; query: string; digest: string;' in lookup_source and \
    'entry.need === need && entry.query === query && entry.digest === digest' in lookup_source, \
    'the lookup cache key omits the need, query or frozen-input digest'
print(f'construction contracts: {time.monotonic() - started:.2f}s', flush=True)
