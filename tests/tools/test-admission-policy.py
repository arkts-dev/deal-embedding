#!/usr/bin/env python3
"""Structural admission invariants of the compiled consumer and the discovery admission seam.

Every seam here is one a rebase or refactor can silently loosen: wait records belong to the Session
that admitted them, the wait domain is host configuration and compiled admission, the catalogue and
facts bounds are enforced once by the disclosure boundary, and the Kotlin discovery bridge decodes the
compiled witness. Their runtime effects are either unobservable through the public API (a pruned wait
record) or only reachable through Android types (the Kotlin initializers), so the invariants are
asserted on the authoritative sources instead of restated by a second implementation.
"""
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
CONTROLLER = ROOT / 'core/controller.deal'
DISCOVERY = ROOT / 'android/src/discovery/Discovery.kt'
BRIDGE = ROOT / 'android/src/discovery/DiscoveryPolicy.kt'
CONFIG = ROOT / 'android/src/EmbeddingConfig.kt'
GENERATOR = ROOT / 'android/src/bindings/ExperienceGenerator.kt'
EMBEDDING = ROOT / 'android/src/Embedding.kt'


def body(text, start, name):
    """Balanced braces of the declaration `name` beginning at `start`, e.g. ``endWait:function``."""
    index = text.index(name, start)
    depth = 0
    for position in range(text.index('{', index), len(text)):
        if text[position] == '{':
            depth += 1
        elif text[position] == '}':
            depth -= 1
            if depth == 0:
                return text[start:position + 1]
    raise AssertionError('unbalanced declaration ' + name)


def member(name):
    text = CONTROLLER.read_text()
    start = text.index('    %s:function' % name)
    return body(text, start, name + ':function')


def entry_body(text, name):
    """Balanced body of the compiled assistance entry `name:function(...)`."""
    start = text.index(name + ':function')
    return body(text, start, name + ':function')


class ControllerWaitPolicyTest(unittest.TestCase):
    def test_wait_records_are_created_only_by_admission(self):
        # A wait that settles after close, forget or a replaced Session must release its slot only;
        # re-creating the pruned record leaks one entry per Session for the embedding's lifetime.
        text = CONTROLLER.read_text()
        begin, end = member('beginWait'), member('endWait')
        self.assertIn('waiterFor(id)', begin)
        self.assertNotIn('waiterFor', end, 'settling a wait must not create a Session record')
        self.assertNotIn('waiters[waiters.length]', end)
        self.assertEqual(len(re.findall(r'waiterFor\(', text)), 1,
                         'wait admission is the only waiterFor caller')
        self.assertEqual(text.count('waiters[waiters.length]'), 1,
                         'only wait admission appends a Session record')
        # Settling only ever releases: no increment and no guarded-underflow failure.
        self.assertNotRegex(end, r'count = \w+\.count \+ 1')
        self.assertIn('count > 0', end)
        self.assertIn('count = ', end)

    def test_wait_domain_is_one_domain(self):
        # One admitted slot serves the rendering observer, so the host domain is 2..64 in both the
        # compiled admission and the public configuration; a one-sided edit is drift.
        self.assertIn('waitLimit >= 2 && waitLimit <= 64', CONTROLLER.read_text())
        self.assertIn('updateWaits in 2..64', CONFIG.read_text())


class ControllerForgetPolicyTest(unittest.TestCase):
    """forget and close remove their own Session record; neither trusts a removed Experience entry.

    A start owns its prepared store until it settles, so a delete admitted mid-start would be reported
    as done while the start re-created the record and registered a Session no close could reach. The
    admission point is the compiled controller and the prepared-token owner is the Android mechanism;
    both are pinned here because only the first is reachable through the packaged controller fixture.
    """

    def test_a_delete_is_refused_while_the_start_owns_the_experience(self):
        forgettable = member('forgettable')
        self.assertIn('require(!entry.starting,"INVALID_ARGUMENT","Experience is starting")', forgettable)
        # release keeps the same guard: an unrun preparation is never freed by close/forget either.
        self.assertIn('!entry.starting', member('release'))
        # One admission point, before the native delete: a guard after it would delete first and report
        # the refusal second.
        adapter = (ROOT / 'android/assets/embedding/bindings/public-protocol.js').read_text()
        self.assertIn("case 'forget':result=native(name,[protocolPlain(policy('forgettable',args[0].id))])", adapter)
        self.assertNotIn("policy('experience',args[0].id)", adapter)

    def test_close_and_forget_remove_the_session_without_its_owner(self):
        closed = member('closed')
        self.assertIn('removeSession(id)', closed)
        self.assertNotIn('experience(', closed, 'a removed Experience must not veto removing the Session')
        # A forgotten Experience takes every Session bound to it, not only the last one its entry named.
        forgotten = member('forgotten')
        self.assertIn('removeSession(held)', forgotten)
        self.assertIn('if (held.experience === id)', forgotten)

    def test_a_deleted_experience_cannot_persist_or_activate_its_prepared_store(self):
        embedding = EMBEDDING.read_text()
        self.assertIn('preparedStarts.entries.removeAll{it.value.first==experience.id}', embedding)
        self.assertIn('Prepared store for a deleted Experience', embedding)
        # Both stages go through the one prepared-token owner check, so neither accepts a stale token.
        self.assertIn('persistStart(token:String) { preparedStart(token);', embedding)
        self.assertIn('activateStart(token:String) {\n        val (experience,session)=preparedStart(token)', embedding)


class PreparationRetentionTest(unittest.TestCase):
    """A mount or save failure retains the preparation (`docs/spec-v0.9.md#host-protocol`).

    The compiled controller already keeps a prepared Experience through a failed start; what broke the
    retention was the Android adapter freeing the paid-for preparation whenever the acceptance of a
    generated Experience raised, after which `source(experience)` and a retry were both impossible. A
    preparation is declined by the host's own `release` operation only, so the adapter keeps exactly
    that one Experience release site and no failure path of its own.
    """

    def test_a_failure_path_never_frees_a_preparation(self):
        protocol = (ROOT / 'android/src/bindings/ApplicationProtocol.kt').read_text()
        self.assertNotIn('withPreparation', protocol, 'accepting an Experience must not free it')
        self.assertEqual(protocol.count('release('), 1, 'only the host operation releases a prepared Experience')
        self.assertIn('fun release(experience:Experience){sync("release",experience.id)}', protocol)
        # The assistance adapter that accepts a generated Experience declares no release of its own: a
        # mount or save failure there retains the preparation instead of destroying it.
        assistance = (ROOT / 'android/src/discovery/AssistanceController.kt').read_text()
        self.assertNotIn('.release(', assistance)
        self.assertNotIn('flushReclamation', assistance)


class DiscoveryAdmissionTest(unittest.TestCase):
    def catalogue_initializer(self):
        text = DISCOVERY.read_text()
        start = text.index('internal class CapturedDiscoveryFacts')
        return body(text, start, 'init')

    def facts_initializer(self):
        text = DISCOVERY.read_text()
        start = text.index('internal class DiscoveryFacts')
        return body(text, start, 'init')

    def test_catalogue_bounds_have_one_validator_and_located_rejection(self):
        initializer = self.catalogue_initializer()
        # The disclosure boundary is the only per-contract validator; no second schema copy remains.
        self.assertEqual(len(re.findall(r'CapabilityBoundary\.validate\(', DISCOVERY.read_text())), 1)
        self.assertIn('CapabilityBoundary.validate(contracts)', initializer)
        self.assertNotIn('validateSchema()', initializer)
        # Catalogue bounds stay located INVALID rejections naming the bound.
        self.assertIn('ProtocolFailure("INVALID", "Catalogue: at most 32 modules', initializer)
        self.assertIn('ProtocolFailure("INVALID", "Catalogue: at most 32768 UTF-8 bytes', initializer)
        # Module uniqueness has one owner: the boundary, not a duplicate discovery rule.
        self.assertNotIn('distinct().size', initializer)
        # A rejected catalogue is the handoff's located INVALID, which assistance classifies as a
        # rejected admission; a bare boundary call would escape as the disclosure INVALID_ARGUMENT.
        self.assertIn('if (error.code == "INVALID_ARGUMENT") throw ProtocolFailure("INVALID", "Catalogue: "', initializer)

    def test_fact_bounds_stay_located_rejections(self):
        initializer = self.facts_initializer()
        for bound in ['Facts: 1-16 unique fact identifiers', 'Fact identifier: [A-Za-z][A-Za-z0-9_-]{0,63}',
                      'Fact text: nonblank', 'Fact text: at most 2048 UTF-16 units',
                      'Facts context: at most 8192 UTF-8 bytes']:
            self.assertIn('ProtocolFailure("INVALID", "%s' % bound, initializer)

    def test_bridge_decodes_the_compiled_witness(self):
        # Decision errors cross the isolate as a DEAL Error record; the Kotlin bridge must keep the
        # compiled code and refuse to turn a genuine sandbox fault into a classified rejection.
        bridge = BRIDGE.read_text()
        self.assertIn("error.\\$classname === 'Error'", bridge)
        self.assertIn("JSON.stringify({ok:false,code:error.name || 'FAILED'", bridge)
        self.assertIn('throw ProtocolFailure(result.getString("code"), result.getString("message"))', bridge)
        # Admission is a decision, not a bare call: a decision error must keep its code.
        self.assertIn('decision("admit"', bridge)
        self.assertNotIn('call("admit"', bridge)

    def test_permission_change_invalidates_discovery_admission(self):
        # 'Foreground, fact or permission changes invalidate outstanding work': the permission identity is
        # part of the admission identity the compiled policy compares, and the host-facing grant and
        # revocation path cancels the outstanding discovery work. A revocation with no foreground change
        # therefore leaves an issued suggestion unadmittable, issues no request and starts no inference.
        discovery = DISCOVERY.read_text()
        self.assertIn('val permissionIdentity: String', discovery)
        self.assertEqual(discovery.count('catalogue(), permissions()'), 3,
                         'discovery, admission and handoff each capture the current permission identity')
        self.assertIn('{ api.permissionIdentity() }', discovery)
        self.assertIn('input.permissionIdentity,fresh.permissionIdentity', BRIDGE.read_text())
        policy = (ROOT / 'core/discovery-policy.deal').read_text()
        self.assertIn('if (capturedPermissions !== currentPermissions) { throw {name:"STALE",message:"Stale suggestion: the permission grant changed"}; }', policy)
        self.assertIn('policy.admit(captured,current,catalogue,freshCatalogue,permissions,freshPermissions,issued === "true");',
                      (ROOT / 'core/discovery.deal').read_text())
        # The permission epoch is issued by the compiled controller; the adapter transports its identity.
        controller = CONTROLLER.read_text()
        self.assertIn('permissionIdentity:function(): string {', controller)
        self.assertIn('permission.epoch + ":" + (permission.granted ? "1" : "0")', controller)
        self.assertIn('export function permissionIdentity(): string;', (ROOT / 'core/host/embedding.d.deal').read_text())
        # The host-facing grant and revocation path is the one that must invalidate discovery.
        protocol = (ROOT / 'android/src/bindings/ApplicationProtocol.kt').read_text()
        self.assertIn('fun grant(module:String){sync("grant",module);invalidateDiscovery()}', protocol)
        self.assertIn('fun revoke(module:String){sync("revoke",module);invalidateDiscovery()}', protocol)
        self.assertIn('private fun invalidateDiscovery(){discoveryOwner?.cancel()}', protocol)


class HostQuestionAdapterTest(unittest.TestCase):
    """The human question adapter is host transport; compiled DEAL owns admission and replan."""

    def test_the_configured_host_answers_the_compiled_question(self):
        generator = GENERATOR.read_text()
        start = generator.index('"embedding/questions"')
        branch = generator[start:generator.index('"embedding/policy-data"', start)]
        # The one adapter asks the host's placement for the compiled request and question identities.
        self.assertIn('config.questions?.ask(args.getString(0),args.getString(1))', branch)
        # Only an absent placement resolves unanswered; the adapter never invents an option or text.
        self.assertIn('?: QuestionAnswer(null,null,false)', branch)
        self.assertIn('.put("optionId",answer.optionId ?: JSONObject.NULL)', branch)
        self.assertIn('.put("text",answer.text ?: JSONObject.NULL)', branch)
        self.assertIn('.put("cancelled",answer.cancelled)', branch)
        # No threshold, answer selection or replan decision lives in the adapter: DEAL validates the
        # answer (option/text exclusivity, bounds, unissued options) and owns the answered replan.
        self.assertNotIn('threshold', branch)
        self.assertNotIn('replan(', branch)
        # The host placement is configuration carried to the generation mechanism beside the frozen target.
        config = CONFIG.read_text()
        self.assertIn('fun interface QuestionProvider', config)
        self.assertIn('val questions: QuestionProvider? = null', config)
        self.assertIn('questions=config.questions', EMBEDDING.read_text())


class HostLookupAdapterTest(unittest.TestCase):
    """The missing-need lookup adapter is host transport; compiled DEAL owns policy and caching."""

    def test_the_configured_host_serves_the_issued_batch(self):
        generator = GENERATOR.read_text()
        start = generator.index('"embedding/lookup"')
        branch = generator[start:generator.index('"embedding/questions"', start)]
        # One mechanism call carries one issued batch; every lookup of the batch is submitted before
        # any reply is read, so the needs are looked up concurrently.
        self.assertIn('check(function=="find");val batch=args.getJSONObject(0);val needs=batch.getJSONArray("needs")', branch)
        self.assertIn('pool.submit(', branch)
        self.assertIn('for(future in futures){', branch)
        self.assertIn('pool.shutdownNow()', branch)
        # The adapter's own resource bound: at most four concurrent workers, never one lookup per call.
        self.assertIn('newFixedThreadPool(minOf(needs.length().coerceAtLeast(1),4))', branch)
        # The stage, budget, reasoning policy and operation identity come from the batch Compiled DEAL
        # issued; the adapter fills the one per-need ask index and returns the raw reply with the
        # provider's finish and refusal.
        self.assertIn('val stage=batch.getString("stage")', branch)
        self.assertIn('val maxTokens=batch.getInt("maxTokens")', branch)
        self.assertIn('batch.getInt("asks")+index', branch)
        self.assertIn('.put("finish",reply.finish).put("refusal",reply.refusal)', branch)
        # The obvious policy regressions: any adapter-side memory of a reply, a content bound and a
        # client-side refusal classification. The memory pin refuses even the word, so an adapter that
        # remembers a reply cannot pass behind a comment. These are spelling-level pins for those three
        # shapes, not a proof that no other policy could be written here; compiled DEAL's own rows prove
        # the policy.
        self.assertNotIn('cache', branch)
        self.assertNotIn('8000', branch)
        self.assertNotIn('refused', branch)


class AssistanceLifecycleTest(unittest.TestCase):
    """The Open/Dismiss lifecycle is compiled; the adapter only supplies mechanism inputs."""

    def test_lifecycle_decisions_compile(self):
        policy = (ROOT / 'core/assistance-policy.deal').read_text()
        for rule in ['require(phase === "idle","BUSY"',
                     'require(input.generation,"DISABLED"',
                     'require(suggestion.identity === input.identity,"STALE"',
                     'if (input.link !== "" && contains(input.saved,input.link))',
                     'require(phase === "activation" && started === attempt,"STALE"',
                     'if (failedIdentity === input.identity) { return decision("keep"',
                     'if (!input.discovery || input.dismissed)']:
            self.assertIn(rule, policy)
        # The saved link can only be recorded through the attempt that activated.
        self.assertIn('require(phase === "activation" && started === attempt,"STALE","Suggestion invalidated before the saved link")', policy)
        # Only a superseded suggestion is withdrawn; a failure keeps it issued.
        self.assertIn('if (superseded) { issued = null; }', policy)

    def test_adapter_carries_no_lifecycle_decision(self):
        text = (ROOT / 'android/src/discovery/AssistanceController.kt').read_text()
        # The adapter must not re-implement the compiled lifecycle decisions it consumes. Only a
        # pre-attempt located refusal is presented here; a started attempt's failure is classified by
        # the compiled policy through this single call.
        for duplicated in ['failedIdentity', 'rejection.code']:
            self.assertNotIn(duplicated, text)
        self.assertIn('if (superseded || token.isEmpty()) null else runCatching { lifecycle().failed(', text)
        self.assertIn('lifecycle().open(assistanceInput(', text)
        self.assertIn('lifecycle().generated(token, assistanceInput(', text)
        self.assertIn('val link = lifecycle().activated(activation.token, experience.id)', text)
        self.assertIn('lifecycle().reused(', text)
        self.assertIn('hooks.dismiss(identity)', text)
        self.assertIn('lifecycle().suggested(decision.token, if (tip == null) ""', text)
        # A superseded completion is cancelled, never classified; pre-attempt refusals present a
        # located status without touching the compiled lane.
        self.assertIn('val superseded = !foreground || version != epoch', text)
        self.assertIn('token.isEmpty() && code == "INVALID" -> { suggestion = null; failed = true;', text)
        self.assertIn('if (token.isEmpty() && code == "STALE") runCatching { finder?.cancel() }', text)
        # Rule 1 runs through the canonical compiled admission before reuse or generation is decided.
        self.assertLess(text.index('discovery.admit(tip, current)'),
                        text.index('lifecycle().open(assistanceInput('),
                        'the compiled admission must revalidate before the lifecycle decision')

    def test_pause_invalidates_before_cancelling(self):
        # A cancelled attempt that is still current would record a failure the user can never clear:
        # the compiled attempt must be invalidated before the discovery or generation is cancelled.
        text = (ROOT / 'android/src/discovery/AssistanceController.kt').read_text()
        pause = body(text, text.index('fun pause()'), 'fun pause()')
        self.assertLess(pause.index('abandon()'), pause.index('finder?.cancel()'),
                        'pause must abandon the compiled attempt before cancelling discovery')
        self.assertIn('is java.util.concurrent.CancellationException) runCatching { lifecycle().abandon(decision.token) }', text)
        self.assertIn('if (token.isNotEmpty()) runCatching { compiled?.abandon(token) }', text)
        self.assertIn('if (superseded && token.isNotEmpty()) runCatching { compiled?.abandon(token) }', text)
        self.assertNotIn('CancellationException) runCatching { lifecycle().failed', text)

    def test_bridge_contract_matches_every_compiled_entry(self):
        # Every compiled entry's return kind decides its bridge: a decision envelope goes through
        # decide(), a bare scalar through call(). A mismatch is invisible to the policy test because
        # that test loads the compiled bundle directly, never the Kotlin bridge.
        bridge = (ROOT / 'android/src/discovery/AssistancePolicy.kt').read_text()
        policy = (ROOT / 'core/assistance-policy.deal').read_text()
        declaration = body(policy, policy.index('export class Assistance'), 'export class Assistance')
        names = re.findall(r'(\w+):\s*\([^)]*\)\s*=>', declaration)
        self.assertEqual(sorted(names), sorted(['reset', 'abandon', 'resume', 'suggested', 'open',
                                                'generated', 'activated', 'reused', 'failed',
                                                'dismiss', 'retry']))
        for name in names:
            implementation = entry_body(policy, name)
            if 'return decision(' in implementation:
                self.assertIn('decide("%s"' % name, bridge, name)
            else:
                self.assertIn('call("%s"' % name, bridge, name)
                self.assertNotIn('return decision(', implementation, name)


def call_arguments(text, start):
    """The argument text of the call whose opening parenthesis is at `start`, string literals skipped."""
    depth, index, quote = 0, start, None
    while index < len(text):
        character = text[index]
        if quote:
            if character == '\\':
                index += 2
                continue
            if character == quote:
                quote = None
        elif character in '"\'`':
            quote = character
        elif character == '(':
            depth += 1
        elif character == ')':
            depth -= 1
            if depth == 0:
                return text[start + 1:index]
        index += 1
    raise AssertionError('unbalanced host configuration call')


def top_level_arguments(arguments):
    """The comma-separated arguments of one call, with nested calls, literals and lambdas kept whole."""
    parts, current, depth, index, quote = [], '', 0, 0, None
    while index < len(arguments):
        character = arguments[index]
        if quote:
            current += character
            if character == '\\':
                if index + 1 < len(arguments):
                    current += arguments[index + 1]
                index += 2
                continue
            if character == quote:
                quote = None
        elif character in '"\'`':
            quote = character
            current += character
        elif character in '([{':
            depth += 1
            current += character
        elif character in ')]}':
            depth -= 1
            current += character
        elif character == ',' and depth == 0:
            parts.append(current)
            current = ''
        else:
            current += character
        index += 1
    parts.append(current)
    return parts


def host_call_sites():
    """Every in-repo host configuration construction with its own argument list."""
    sites = []
    for directory in ('android', 'demos', 'tests'):
        for path in sorted((ROOT / directory).rglob('*.kt')):
            text = path.read_text()
            for match in re.finditer(r'(?<!class )\bEmbeddingConfig\(', text):
                sites.append((path.relative_to(ROOT).as_posix(), call_arguments(text, match.end() - 1)))
    return sites


class HostTargetConfigurationTest(unittest.TestCase):
    """The host presentation target is issued configuration, never a default of either carrier."""

    def test_no_carrier_defaults_the_presentation_target(self):
        config = CONFIG.read_text()
        # No default on either carrier: a host that issues nothing gets a rejection, not screen.
        self.assertIn('val target: String?,', config)
        self.assertNotIn('val target: String = "screen"', config)
        self.assertIn('ADMISSION_TARGET: the host must issue the presentation target screen|chat|card', config)
        runtime = (ROOT / 'android/src/ExperienceRuntime.kt').read_text()
        self.assertIn('val target: String,', runtime)
        self.assertNotIn('val target: String = "screen"', runtime)
        # The one caller hands the validated issued target to the runtime carrier; a null is unreachable.
        self.assertIn('target=config.hostTarget', EMBEDDING.read_text())

    def test_every_in_repo_host_names_its_presentation_target(self):
        sites = host_call_sites()
        self.assertTrue(sites, 'the scan found no host configuration call site')
        unnamed = [path for path, arguments in sites
                   if not any(re.match(r'target\s*=', argument.strip())
                              for argument in top_level_arguments(arguments))]
        self.assertEqual(unnamed, [], 'every in-repo host call site must name its presentation target')


class LiveRefinementTest(unittest.TestCase):
    """A live refinement is admitted and executed in the shipped product, not only in a fixture.

    The compiled refinement route decides the copy, the compatibility rejection and the candidate check;
    what this seam guarantees is that a production caller reaches it. The operation is the owning
    controller's serialized Session lane - the bridge entry drives compiled `controller.deal`, which calls
    the one mechanism - and it is a host mechanism rather than a public export, so the published
    declaration surface is unchanged. The replaced store is disposed only after the replacement mounted,
    and a refusal reclaims its staging and keeps the live Session, its source and its data.
    """

    def test_the_controller_lane_admits_a_source_replacement_for_a_live_session(self):
        controller = CONTROLLER.read_text()
        start = controller.index('    refine:async function')
        refine = body(controller, start, 'refine:async function')
        self.assertIn('require(entry.session !== ""', refine, "a refinement needs the Experience's live Session")
        self.assertIn('require(held.live', refine)
        self.assertIn('mechanism.refine(entry.metadata,deal,dealui)', refine,
                      'the compiled controller invokes the refinement mechanism')
        self.assertIn('require(refined.accepted,"REFINEMENT_REFUSED",refined.diagnostics)', refine)
        self.assertIn('entry.source = {deal:refined.deal,dealui:refined.dealui}', refine,
                      'the accepted pair replaces the Experience source')
        # Experience.attempts counts candidate checks including failures: the check a refinement performed
        # is counted before either verdict, so a refused candidate is not silently uncounted.
        self.assertIn('entry.metadata.attempts = entry.metadata.attempts + refined.checks', refine, 'a refused candidate check is counted as an attempt')
        self.assertLess(refine.index('entry.metadata.attempts = entry.metadata.attempts + refined.checks'),
                        refine.index('require(refined.accepted,'),
                        'the attempt is counted before the refusal is raised')

    def test_the_bridge_entry_is_a_host_mechanism_not_a_public_export(self):
        for declaration in ('api/embedding.d.deal', 'core/host/embedding.d.deal'):
            text = (ROOT / declaration).read_text()
            self.assertNotIn('refine', text, declaration + ' must keep the published surface unchanged')
        bridge = (ROOT / 'android/assets/embedding/bindings/public-protocol.js').read_text()
        self.assertIn("policy('refine',id,deal,dealui)", bridge)
        self.assertIn('globalThis.publicResults.set(key,{done:true,value:value})', bridge)
        protocol = (ROOT / 'android/src/bindings/ProtocolController.kt').read_text()
        self.assertIn('publicProtocol.refine(', protocol)
        adapter = (ROOT / 'android/src/bindings/ApplicationProtocol.kt').read_text()
        self.assertIn('fun refine(experience:Experience,source:Source)=controller.refine(experience,source)', adapter)

    def test_the_replacement_store_swaps_atomically_and_the_replaced_one_is_disposed(self):
        runtime = (ROOT / 'android/src/ExperienceRuntime.kt').read_text()
        commit = runtime[runtime.index('internal fun refineCommit'):]
        commit = commit[:commit.index('internal fun refineAbort')]
        mounted = commit.index('replacement.mount(prepared.output,null,prepared.record)')
        saved = commit.index('storage.saveWorkspace(prepared.id')
        swapped = commit.index('workspaces[prepared.id]=refined')
        disposed = commit.index('live.session.close()')
        self.assertLess(mounted, saved, 'the replacement mounts before its saved record is written')
        self.assertLess(saved, swapped, 'the saved record is committed before the store swap')
        self.assertLess(swapped, disposed, 'the replaced store is disposed only after the swap')
        self.assertIn('AUTHORITATIVE_RECORD',
                      (ROOT / 'android/assets/embedding/bindings/ui-session.js').read_text())
        # A refusal never reaches a mount: it returns its located verdict with the check it performed and
        # leaves the live store untouched, so the compiled controller can count the attempt and raise it.
        prepare = runtime[runtime.index('internal fun refinePrepare'):]
        prepare = prepare[:prepare.index('internal fun refineCommit')]
        refusal = runtime[runtime.index('private fun refusedRefinement'):]
        refusal = refusal[:refusal.index('internal fun refineCommit')]
        self.assertIn('RefinementPreparation(null', refusal, 'a refused replacement returns its verdict')
        self.assertIn('.put("checks",checks)', refusal, 'a refusal carries the check it performed')
        # The answered verdict is the declared Refinement in full, so the compiled controller reads a
        # refusal instead of failing its transport: a refusal names the pair the Experience still runs and
        # never the replacement it refused, and an acceptance names the checked replacement pair.
        self.assertIn('.put("deal",live.source.deal).put("dealui",live.source.ui)', refusal, 'a refusal must name the pair the Experience still runs')
        self.assertIn('.put("deal",checkedSource.deal).put("dealui",checkedSource.ui)', prepare,
                      'an accepted verdict must name the checked replacement pair')
        self.assertIn('return preparation.verdict', EMBEDDING.read_text(),
                      'the adapter answers the mechanism verdict unchanged')
        # The compiled edit result declares its located reason in `reason`; the generator maps it to the
        # mechanism's `diagnostics` field instead of reading a key the compiled record never sets.
        generator = GENERATOR.read_text()
        refine = generator[generator.index('fun refine(target:String'):]
        self.assertIn('result.getString("reason")', refine, 'the refusal diagnostics must come from the compiled reason')
        self.assertNotIn('result.getString("diagnostics")', refine,
                         'the compiled edit result declares no diagnostics field')
        self.assertNotIn('workspaces[prepared.id]=', prepare, 'a prepared replacement never becomes the store')
        # The state-roles staging compile is reclaimed on every exit, not only on refusal.
        self.assertIn('try {', prepare)
        self.assertIn('finally {', prepare)
        self.assertIn('staging.parentFile', prepare, 'a refinement reclaims its staging compile on every exit')

    def test_the_refined_pair_is_the_saved_pair_whatever_the_host_retains(self):
        """A refinement's accepted pair and its attempts are recorded for every host (docs/spec-v0.9.md#host-protocol and #source-edits).

        The saved record is the Experience's accepted pair and the first `run` persists it for every host,
        while `prepareStart` re-reads it whenever the Experience is not live. So an accepted replacement
        must commit the record for every host too: retention decides the state blob beside the pair, never
        whether the swap is durable. Gated on retention, a refinement of the default configuration would
        regain the pre-refinement pair on `close` plus `run` or a cold reopen and report a `source` bytes
        its Session does not run. `retainState` decides the state blob: with no state retained the commit
        passes `state=null`, which writes no state bytes.
        """
        def flat(text):
            return ''.join(text.split())

        runtime = flat((ROOT / 'android/src/ExperienceRuntime.kt').read_text())
        commit = runtime[runtime.index('internalfunrefineCommit'):]
        commit = commit[:commit.index('internalfunrefineAbort')]
        # Retention appears once, as the state argument. A retention branch around the commit would
        # silently undo the accepted swap for a host that leaves the option at its default.
        saved = commit.index('storage.saveWorkspace(prepared.id')
        self.assertNotIn('if(config.retainState){', commit[:saved],
                         'no retention branch may gate the accepted pair; only its state blob is conditional')
        self.assertEqual(commit.count('retainState'), 1,
                         'the accepted replacement is persisted for every host, not only a retaining one')
        self.assertIn('if(config.retainState)replacement.persistedState()elsenull', commit,
                      'only the state blob depends on saved-state retention')
        self.assertIn('valnextRecord=SavedRecord(previous?.request,shippedIdentity())', commit,
                      'the accepted pair keeps the original request and the shipped identity')
        self.assertIn('nextRecord.provenance=previous?.provenance', commit,
                      'the refinement preserves the persisted requirement provenance')
        self.assertIn('storage.saveWorkspace(prepared.id,live.title,prepared.source,live.origin,attempts,'
                      'config.target,nextRecord,state)', commit,
                      'the accepted pair, its origin, its counted attempts and the record are committed unconditionally')
        refusal = runtime[runtime.index('privatefunrefusedRefinement'):]
        refusal = refusal[:refusal.index('internalfunrefineCommit')]
        self.assertNotIn('retainState', refusal, 'a refused check counts against the saved Experience for every host')
        self.assertIn('storage.saveWorkspace(live.id,live.title,live.source,live.origin,live.attempts,config.target,saved)',
                      refusal, 'the refused attempt is recorded against the Experience that keeps the pair')
        # The refusal writes the record-only overload, so counting the attempt never rewrites state bytes,
        # and a null state writes none at all.
        storage = flat((ROOT / 'android/src/storage/ExperienceStorage.kt').read_text())
        self.assertIn('record:SavedRecord){saveWorkspace(id,title,source,origin,attempts,target,record,null)}', storage,
                      'the refusal commit takes the record-only overload that passes no state')
        self.assertIn('if(state!=null)editor.putString("workspace.$id.state",state)', storage,
                      'a null state writes no state bytes')
        # The pair committed here is the pair `close` plus `run` and a cold reopen start: an Experience
        # that is not live is restored from the record before its saved bytes are compiled or mounted.
        embedding = flat(EMBEDDING.read_text())
        self.assertIn('valrestored=runtime.restoreSaved(e.id)', embedding,
                      'a repeated run restores the committed pair instead of trusting a prepared candidate')

    def test_the_pair_issues_its_state_roles_whatever_the_host_retains(self):
        """A live refinement copies this Session's latest authoritative record (docs/spec-v0.9.md#source-edits).

        The compiled app module issues that record and the state roles both sides of the copy compare, so
        every Session names it; `retainState` decides whether saved bytes are read, written and reclaimed,
        never whether a live Session can be refined at all.
        """
        bindings = (ROOT / 'android/src/bindings/DealSessionBindings.kt').read_text()
        self.assertIn('fun appModule(config: RuntimeConfig): String', bindings,
                      'the compiled app module is named for every Session, not only a retaining host')
        # The mount and both role readers name it, and neither carries a retention condition.
        self.assertEqual(bindings.count('appModule(config)'), 2, 'a mount and both role reads name the app module')
        self.assertNotIn('retainState', bindings[bindings.index('fun appModule('):], 'a refinement read must not depend on saved-state retention')
        # The checking isolate of a refined candidate names it too: the copy is overlaid through the
        # replacement's own compiled roles, which a non-retaining host's check needs just as much.
        checks = (ROOT / 'android/src/bindings/CandidateChecks.kt').read_text()
        self.assertIn('JSONObject.quote(DealSessionBindings.appModule(config))', checks)

    def test_an_uncompilable_replacement_is_refused_with_its_check(self):
        """A replacement the compiler refuses is the route's first candidate check.

        The staging compile reads the replacement's own state roles, so it runs before the compiled route.
        Its refusal is that route's first check and a located rejection, not a compiler failure: the
        verdict carries the compiler's diagnostics with the one check, and Experience.attempts counts it.
        """
        runtime = (ROOT / 'android/src/ExperienceRuntime.kt').read_text()
        prepare = runtime[runtime.index('internal fun refinePrepare'):]
        prepare = prepare[:prepare.index('internal fun refineCommit')]
        self.assertIn('} catch (rejected: CandidateRejected) {', prepare)
        self.assertIn('refusedRefinement(live,log,rejected.diagnostics,1)', prepare, 'an uncompilable replacement is a refusal carrying the check it performed')        # Every refusal - the staging compile and the compiled route's own verdict - is the one verdict
        # builder, so no exit of the preparation can skip the attempt or the retained pair.
        self.assertIn('if(!outcome.accepted) return@guarded refusedRefinement(live,log,outcome.diagnostics,outcome.checks)', prepare)
        refusal = runtime[runtime.index('private fun refusedRefinement'):]
        refusal = refusal[:refusal.index('internal fun refineCommit')]
        self.assertIn('live.attempts = live.attempts + checks', refusal, 'a refused candidate check was not counted as an attempt')
        self.assertIn('.put("accepted",false)', refusal)


if __name__ == '__main__':
    unittest.main()
