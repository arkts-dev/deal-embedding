#!/usr/bin/env python3
"""Real compiled DEAL composer with JVM syntax mechanisms; no model or alternate emitter."""
import argparse, concurrent.futures, json, os, pathlib, shutil, threading, time, sys
from host_check import prepare, run as bounded_run, compile_artifact
import lane_bounds
parser=argparse.ArgumentParser(description=__doc__)
GROUPS=list(lane_bounds.COMPOSER_GROUPS)
parser.add_argument('--group',choices=GROUPS,help='one assertion group; all group receipts required for pair snapshot')
parser.add_argument('--prepare-only',action='store_true',help='prepare compiler artifacts only, no assertion or snapshot claim')
parser.add_argument('--contracts-only',action='store_true',help='compile and run construction/assembly assertions; do not compile emitted pairs')
parser.add_argument('--all-pairs',action='store_true',help='also compile smoke-only pairs without runtime/admission assertions')
parser.add_argument('--pair',choices=['numeric','chat','card','absent','boolean','written','custom-calculation','custom-gap-calculation','assembly','operation','context-operation','entries','entries-empty','entries-aggregate','row-tap','presentation','numeric-text','written-draft','foreign','descriptor','trigger','clock','clock-input','clock-need'],help='run one emitted-pair lane from a validated contracts-only snapshot')
args=parser.parse_args()
if args.pair and (args.contracts_only or args.prepare_only or args.group or args.all_pairs): parser.error('--pair is exclusive with preparation/group/all-pairs options')
if args.all_pairs and (args.contracts_only or args.prepare_only or args.group): parser.error('--all-pairs requires the complete contracts run')
started=time.monotonic()
# One pair lane compiles and drives its own private directories, so the lanes are independent of each
# other and run concurrently: only the wall time overlaps, every assertion still executes. A lane's
# compiler call is bounded by the same 120 s as the fixture compile, because three lanes now contend
# for the same host where one did before; the bound only stops a runaway compile. The compile itself is
# a validated artifact (`compile_artifact`): identical inputs and byte-identical output are reused, and
# every pair assertion still executes on its result.
PAIR_WORKERS=3
PAIR_COMPILE_SECONDS=lane_bounds.PAIR_COMPILE
stage_context=threading.local()
def run(command, **kwargs):
    lane=getattr(stage_context,'lane','')
    bound=kwargs.pop('seconds',PAIR_COMPILE_SECONDS if lane else lane_bounds.ASSERTION)
    before=time.monotonic()
    try: return bounded_run(command, timeout=bound, **kwargs)
    finally:
        drive=command[4] if command[0]=='node' and len(command)>5 else command[-1]
        print(f'composer stage {lane}{command[0]} {drive}: {time.monotonic()-before:.2f}s',flush=True)
root=pathlib.Path(__file__).resolve().parents[2]
deal=pathlib.Path(os.environ.get('DEAL_ROOT',root/'dependencies/deal')).resolve()
deal_ui=pathlib.Path(os.environ.get('DEAL_UI_ROOT',root/'dependencies/deal-ui')).resolve()
lock=prepare(root)  # verifies pins and holds the same nonblocking build lock

# One persistent JVM per reusable unit: the owner emits the unix-socket client env, then holds the
# worker open until this harness closes its stdin. Every pair lane borrows the same warm JVM. The
# fallback stays byte-equivalent: with no socket, a lane spawns a fresh `java CompileComposer` exactly
# as before, so the warm path is an optimization, never a correctness dependency.
_worker=None
_worker_env=None
def open_worker(classpath):
    global _worker,_worker_env
    import subprocess as _subprocess
    shim=root/'tests/tools/compile-worker-owner.js'
    _worker=_subprocess.Popen(['node',str(shim),classpath],stdin=_subprocess.PIPE,stdout=_subprocess.PIPE,stderr=_subprocess.PIPE,text=True)
    env={}
    for _ in range(2):
        line=_worker.stdout.readline().rstrip('\n')
        if not line: break
        key,_,value=line.partition('=')
        if key: env[key]=value
    if 'DEAL_TEST_COMPILER_SOCKET' not in env:
        err=_worker.stderr.read()
        raise RuntimeError('compiler worker failed to start: '+err)
    _worker_env=env
    return env
def worker_env():
    return _worker_env
stage=root/'build/v08-cutover/composer-test'
cp=str(root/'build/embedding-library/classes')
classes=stage/'classes'
import hashlib
def input_digest():
    paths=[root/'tests/tools/test-composer.py',root/'tests/tools/host_check.py',root/'tests/tools/test-composer.js',root/'dependencies.lock.json']
    for directory in [root/'core',root/'tools',root/'tests/tools/fixtures',deal_ui/'ui',root/'build/embedding-library/classes']:
        paths.extend(p for p in directory.rglob('*') if p.is_file() and (p.suffix in ('.deal','.java','.js','.class') or p.name=='dependencies.sha256'))
    digest=hashlib.sha256()
    for path in sorted(set(paths)):
        digest.update(str(path.relative_to(root)).encode());digest.update(path.read_bytes())
    return digest.hexdigest()
def outputs():
    return {str(p.relative_to(stage)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(stage.rglob('*')) if p.is_file() and (p.name in ('experience.deal','experience.dealui','metadata.json') or p.suffix in ('.class','.js'))}
receipt=stage/'contracts-snapshot.json'
if args.pair:
    snapshot=json.loads(receipt.read_text())
    assert snapshot['input']==input_digest(),'contracts snapshot inputs changed: rerun --contracts-only'
    assert snapshot['outputs']==outputs(),'contracts snapshot outputs changed: rerun --contracts-only'
else:
    stage=root/'build/v08-cutover/composer-test';stage.mkdir(parents=True,exist_ok=True)
    source=stage/'src';shutil.rmtree(source,ignore_errors=True);source.mkdir(exist_ok=True)
    receipt.unlink(missing_ok=True)
    embedding=root
    for p in (embedding/'core').glob('*.deal'):
        if p.name!='generation.deal':shutil.copy(p,source/p.name)
    shutil.copy(root/'tests/tools/fixtures/composer-contracts.deal',source/'checks.deal')
    shutil.rmtree(stage/'ui',ignore_errors=True)
    shutil.copytree(deal_ui/'ui',stage/'ui')
    for obsolete in stage.glob('*.d.deal'): obsolete.unlink()
    externals={}
    for p in (embedding/'core/host').glob('*.d.deal'):
        shutil.copy(p,stage/p.name);externals['embedding' if p.name=='embedding.d.deal' else 'embedding/'+p.name.removesuffix('.d.deal')]={'declaration':p.name}
    (stage/'deal.json').write_text(json.dumps({'languageVersion':'1.6','backend':'js','moduleRoots':['src','ui'],'externals':externals}))
    cp=str(root/'build/embedding-library/classes')
    classes=stage/'classes';classes.mkdir(exist_ok=True)
    java_sources=[*[embedding/'tools'/f'{name}.java' for name in ['FragmentSyntax','FragmentRegions','FragmentQualifier','FragmentMechanisms','FragmentAnalysis']],*[root/'tests/tools/fixtures'/f'{name}.java' for name in ['CompileComposer','CompileWorker','FragmentRegionsTest','FragmentQualifierTest','FragmentMechanismsTest']]]
    # Each compile names the bound its kind declares: the javac stage the Java fixture bound, and the
    # whole generation module graph the DEAL fixture bound. `compile_artifact`'s default is the narrow
    # Java one, so an unnamed DEAL compile would die at 30 s as an unnamed stage timeout on a loaded host.
    compile_artifact(root,'composer-java',[*java_sources,cp,root/'tests/tools/host_check.py',pathlib.Path(shutil.which('javac')).resolve().parents[1]/'release'],[classes],
        ['bash','-euc','rm -rf "$1"; mkdir -p "$1"; shift; exec "$@"','compile',str(classes),'javac','--release','21','-cp',cp,'-d',str(classes),*map(str,java_sources)],timeout=lane_bounds.JAVA)
    compile_artifact(root,'composer-deal',[source,stage/'ui',*stage.glob('*.d.deal'),stage/'deal.json',cp,pathlib.Path(shutil.which('java')).resolve().parents[1]/'release'],[stage/'js'],
        ['bash','-euc','rm -rf "$1"; shift; exec "$@"','compile',str(stage/'js'),'java','-Ddeal.home='+str(deal),'-cp',cp,'deal.Main','compile',str(source/'checks.deal'),'--backend','js','--output',str(stage/'js')],timeout=lane_bounds.DEAL)
    # One persistent compiler JVM is opened once and reused by every pair lane: the warm drop happens
    # on the second compile() in the same process, so every pair reuses it rather than paying a fresh
    # JVM startup per pair. The owner is reaped at exit via stdin EOF.
    open_worker(str(classes)+':'+cp)
    import atexit as _atexit
    def _reap_worker():
        if _worker is not None and _worker.stdin:
            try: _worker.stdin.close()
            except OSError: pass
            try: _worker.wait(timeout=lane_bounds.COMPOSER_REAP)
            except Exception: _worker.kill()
    _atexit.register(_reap_worker)
    if args.prepare_only:
        print('composer preparation only; assertions and contracts snapshot NOT produced',flush=True)
        raise SystemExit(0)
    for name in ['FragmentRegionsTest','FragmentQualifierTest','FragmentMechanismsTest']:
        run(['java','-cp',str(classes)+':'+cp,name],check=True)
    # The complete default executes every group, each under the node stage bound its harness declares,
    # with the group's own settle deadline passed through so the harness names an unsettled composer.
    for group in ([args.group] if args.group else GROUPS):
        run(['node',str(root/'tests/tools/test-composer.js'),str(stage),str(classes)+':'+cp,str(lane_bounds.COMPOSER_SETTLE),group],check=True,seconds=lane_bounds.COMPOSER_NODE)
    if args.group:
        # Receipts authorize only a frozen fixture snapshot, never skip assertions.
        group_record=stage/('group-'+args.group+'.json')
        owned={'validation':[], 'basics':['boolean','written','custom-calculation','custom-gap-calculation'], 'clocks':['clock','clock-input','clock-need'],
               'operations':['operation','context-operation','trigger','assembly','descriptor'],
               'entries':['entries','entries-empty','row-tap','entries-aggregate'],
               'presentation':['presentation','foreign','numeric-text']}[args.group]
        selected={k:v for k,v in outputs().items() if k.split('/')[0] in ['js','classes',*owned] or (args.group=='basics' and '/' not in k)}
        group_record.write_text(json.dumps({'input':input_digest(),'outputs':selected},sort_keys=True))
        records=[stage/('group-'+g+'.json') for g in GROUPS]
        if all(p.exists() for p in records):
            snapshots=[json.loads(p.read_text()) for p in records]
            current=outputs()
            if all(s['input']==input_digest() and all(current.get(k)==v for k,v in s['outputs'].items()) for s in snapshots):
                receipt.write_text(json.dumps({'input':input_digest(),'outputs':current},sort_keys=True))
        print('selected composer group passed; pair snapshot available: '+str(receipt.exists()),flush=True)
        raise SystemExit(0)
    receipt.write_text(json.dumps({'input':input_digest(),'outputs':outputs()},sort_keys=True))
    if args.contracts_only:
        print(f'composer contracts only: {time.monotonic()-started:.2f}s',flush=True)
        raise SystemExit(0)

# Each lane gets private input/output directories: compiling a pair never overwrites the
# numeric pair the persistence item reads, nor the frozen snapshot used by later lanes. No lane
# republishes a pair outside its own tree: `build/v08-cutover/composed-executable` belongs to the
# generation cutover and the vocabulary item, which is why neither may run beside the composer.
pairs=stage.parent/'composer-pairs'
def node(name, *arguments):
    run(['node',str(root/name if name.startswith('tests/') else root/'tests/tools'/name),*map(str,arguments)],check=True)
# A frozen provider contract a composed effect calls is a checked declaration beside the pair, exactly as
# the production compiler writes one from the request's capability contracts. A pair whose emitted source
# reaches the module gets its declaration; a pair that never names it keeps the minimal compile surface.
PROVIDER_DECLARATIONS={'demo/facts':'facts.d.deal'}
def stage_providers(directory):
    source=(directory/'experience.deal').read_text()
    entries=[]
    for module,declaration in PROVIDER_DECLARATIONS.items():
        if ('"'+module+'"') not in source: continue
        fixture=root/'tests/tools/fixtures'/'providers'/declaration
        shutil.copyfile(fixture,directory/declaration)
        entries.append(module+'='+declaration)
    (directory/'providers.txt').write_text('\n'.join(entries)+'\n')
def compile_pair(name,target='screen'):
    source=stage if name in ('numeric','chat','card','absent') else stage/name
    directory=pairs/name/'stage'
    directory.mkdir(parents=True,exist_ok=True)
    for filename in ('experience.deal','experience.dealui','metadata.json'): shutil.copyfile(source/filename,directory/filename)
    stage_providers(directory)
    output=directory.parent/'composed-executable/js'
    env=None if _worker is None else worker_env()
    if name=='absent':
        # This early rejection cannot leave a manifest from a prior run.
        shutil.rmtree(output,ignore_errors=True)
        args=[str(root),str(directory),'',str(directory/'metadata.json'),'true']
        if env:
            command=[sys.executable,str(root/'tests/tools/compile-worker-client.py'),str(PAIR_COMPILE_SECONDS),*args]
        else:
            command=['java','-Ddeal.home='+str(deal),'-cp',str(classes)+':'+cp,'CompileComposer',*args]
        rejected=run(command,capture_output=True,text=True,env=env if env else None)
        assert rejected.returncode!=0 and 'ADMISSION_TARGET' in rejected.stdout+rejected.stderr,rejected.stdout+rejected.stderr
        assert not (output/'admission.json').exists(),'a rejected compile input writes no manifest'
        return
    # The pair's production compile is a compiler artifact, not an assertion: it is reused only for
    # identical validated inputs and outputs, and every assertion below still executes on the result.
    # The input set is the pair's own compile inputs plus every packaged section CompileComposer copies
    # (the pack, the frozen host declarations, the shipped projections) and the compiler classpath.
    args=[str(root),str(directory),target,str(directory/'metadata.json'),'true']
    if env:
        command=[sys.executable,str(root/'tests/tools/compile-worker-client.py'),str(PAIR_COMPILE_SECONDS),*args]
    else:
        command=['java','-Ddeal.home='+str(deal),'-cp',str(classes)+':'+cp,'CompileComposer',*args]
    compile_artifact(root,'composer-pair-'+name,
        [directory,classes,pathlib.Path(cp),root/'ui',root/'api/graphics.d.deal',deal_ui/'ui',
         root/'build/embedding-consumer/assets',root/'build/embedding-library/classes',
         root/'build/embedding-library/generated',pathlib.Path(shutil.which('javac')).resolve().parents[1]/'release'],
        [directory.parent/'composed-executable'],
        command, timeout=PAIR_COMPILE_SECONDS, env=env)
    manifest=json.loads((output/'admission.json').read_text())
    assert manifest['target']==target
    admission={'numeric','assembly','context-operation','entries-aggregate','row-tap','presentation','foreign','descriptor','trigger','clock','written-draft'}
    if name in admission:
        node('test-admission.js',stage/'js',output/'admission.json',*(['trigger'] if name=='trigger' else []))
    runtime={'numeric':'tests/tools/test-composed-runtime.js','custom-calculation':'tests/tools/test-written-calculation.js','assembly':'tests/tools/test-assembly.js','context-operation':'test-issued-data.js','entries':'test-entries-part.js','entries-aggregate':'test-entry-aggregate.js','row-tap':'test-row-tap.js','numeric-text':'test-numeric-text.js','written-draft':'tests/tools/test-written-draft.js','presentation':'test-presentation-paint.js','foreign':'test-foreign-binding.js','clock':'test-clock-part.js','clock-input':'test-clock-input.js','clock-need':'test-clock-need.js'}
    if name in runtime: node(runtime[name],output)
    if name=='trigger': node('tests/tools/test-draft-revision.js',output); node('tests/tools/test-trigger-driver.js',output)
# Default pairs execute admission/runtime assertions or exercise a distinct target/rejection boundary.
# boolean, written, operation and entries-empty only smoke-compile; their source/assembly contracts
# still execute above. Keep them available explicitly, rather than recompiling them in every gate.
lanes=['absent','chat','card','custom-calculation','custom-gap-calculation','assembly','context-operation','entries','entries-aggregate','row-tap','presentation','numeric-text','written-draft','foreign','descriptor','trigger','clock','clock-input','clock-need','numeric']
if args.all_pairs: lanes += ['boolean','written','operation','entries-empty']
def lane_target(name):
    return 'chat' if name in ('chat','assembly') else 'card' if name=='card' else 'screen'
def compile_lane(name):
    stage_context.lane=name
    lane_started=time.monotonic()
    try: compile_pair(name,lane_target(name))
    finally:
        print(f'composer lane {name}: {time.monotonic()-lane_started:.2f}s',flush=True)
        stage_context.lane=''
selected=[args.pair] if args.pair else lanes
# `numeric` publishes nothing outside its own tree, but it stays serial and last because the
# persistence item replays the pair it leaves behind, and every other lane owns all of its output
# directories.
parallel_lanes=[name for name in selected if name!='numeric']
if parallel_lanes:
    failures=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(PAIR_WORKERS,len(parallel_lanes))) as pool:
        futures={pool.submit(compile_lane,name):name for name in parallel_lanes}
        for future in concurrent.futures.as_completed(futures):
            try: future.result()
            except Exception as error: failures.append((futures[future],error))
    for name,error in sorted(failures,key=lambda item: item[0]):
        print(f'composer lane {name} FAILED: {error}',flush=True)
    if failures: raise SystemExit(1)
if 'numeric' in selected: compile_lane('numeric')
print(f'composer lane complete: {time.monotonic()-started:.2f}s',flush=True)
