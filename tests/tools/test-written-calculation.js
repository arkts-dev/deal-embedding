#!/usr/bin/env node
'use strict';
// A generated calculation through the production Session/persistence path: the custom writer declared
// the recomputation, so the composed pair persists the written inputs, excludes the derived value, and
// recomputes it before the first display after a cold restore and inside a live refinement's candidate.
// The roles are the compiled pair's own facts; no field name decides whether a value is authoritative.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const rendererContract=require('./fixtures/renderer-contract.js');
const base=path.resolve(process.argv[2]),dealUi=process.env.DEAL_UI_ROOT||'dependencies/deal-ui';
const target=JSON.parse(fs.readFileSync(path.join(base,'admission.json'),'utf8')).target;
const sources={};
(function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}})(base);
const BINDING='android/assets/embedding/bindings/';
const STORE=[BINDING+'sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),path.join(dealUi,'runtime-js/session.js'),BINDING+'persisted-copy.js',BINDING+'text-pattern.js',BINDING+'renderer-admission.js',BINDING+'ui-session.js'];
const CHECKING=[BINDING+'sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),BINDING+'persisted-copy.js',BINDING+'text-pattern.js',BINDING+'renderer-admission.js',BINDING+'checking-session.js'];
const ROLES=[BINDING+'sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),BINDING+'persisted-copy.js',BINDING+'state-roles.js'];
/** One isolate over this pair's compiled modules and the named shipped bindings. */
function context(bindings){
  const only=vm.createContext({sources,rendererContract:rendererContract(target)});
  for(const file of bindings)vm.runInContext(fs.readFileSync(file,'utf8'),only);
  vm.runInContext('const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function(\'require\',\'module\',\'exports\',\'process\',\'console\',source)]));',
    only);
  return only;
}
/** A live store: no saved bytes, optionally mounted with the authoritative record a refinement copied. */
function store(copied=null){
  const only=context(STORE);
  if(copied!==null)only.__copied=JSON.stringify(copied);
  vm.runInContext('globalThis.__snapshot=mountDealUi(factories,\'experience_entry.js\','+(copied===null?'null,\'experience.js\'':'null,\'experience.js\',null,null,null,null,null,null,__copied')+');',only);
  return only;
}
/** A cold mount of the persisted record the host saved. */
function restored(saved){
  const only=context(STORE);
  only.__saved=saved;
  vm.runInContext('globalThis.__snapshot=mountDealUi(factories,\'experience_entry.js\',dealPersisted(__saved),\'experience.js\');',only);
  return only;
}
/** The isolated checking lane: it restores and recomputes before its tree is published. */
function checked(saved,copied=null){
  const only=context(CHECKING);
  if(saved!==null)only.__saved=saved;
  if(copied!==null)only.__copied=JSON.stringify(copied);
  vm.runInContext('openChecking(factories,\'experience_entry.js\','+(saved===null?'null':'dealPersisted(__saved)')+',\'experience.js\''+(copied===null?'':',__copied')+');',only);
  return JSON.parse(vm.runInContext('checkingStep("start",0,null)',only));
}
/** The compiled state roles of this pair: the projection's owner/field identity and resolved types. */
function roles(){
  const only=context(ROLES);
  return JSON.parse(vm.runInContext("dealStateRoles(factories,'experience_entry.js','experience.js')",only));
}
const snapshot=only=>JSON.parse(vm.runInContext('__snapshot',only));
const tree=only=>JSON.parse(vm.runInContext('dealUi.snapshot()',only)).tree;
function nodes(node,visit){visit(node);for(const child of node.children||[])nodes(child,visit);}
const props=node=>Object.fromEntries(node.props.map(prop=>[prop.name,prop]));
function numbers(screen){const found=[];nodes(screen,node=>{const p=props(node);if(node.component.split('.').pop()==='NumberText')found.push(p.value.numberValue);});return found;}
function fieldSlot(screen){let slot;nodes(screen,node=>{const p=props(node);if(node.component.split('.').pop()==='NumberField'&&slot===undefined)slot=p.onChange.actionSlot;});return slot;}
function rejects(run,pattern,message){let thrown=null;try{run();}catch(error){thrown=error;}assert.ok(thrown!==null,message||'expected rejection');if(pattern!==undefined)assert.match(String((thrown&&thrown.message)||String(thrown)),pattern,'unexpected rejection: '+((thrown&&thrown.message)||String(thrown)));}
const INPUTS=['f_whole_approved','f_whole_committed'];
const DERIVED='f_whole_remaining';
function fields(envelope){assert.equal(envelope.value[0],'record','the projection root is the issued record, not the live class');assert.equal(envelope.value[2],'record');return new Map(envelope.value[3]);}

// The written inputs and the written calculation, as the composition carries them: the writer declared
// the recomputation, so the pair owns the derived role and persists the inputs alone.
const declared=roles();
const carried=declared.map(field=>field.key).sort();
assert.deepEqual(carried,INPUTS,'the compiled state roles are not the written inputs: '+JSON.stringify(declared));
assert.ok(!declared.some(field=>field.key===DERIVED),'a written calculation entered the compiled state roles');
assert.deepEqual(declared.find(field=>field.key==='f_whole_committed').type,'number','a written input lost its resolved type');

// Live: the calculation follows the authoritative input it reads.
const live=store();
assert.equal(snapshot(live).fault,'','the written pair did not mount: '+snapshot(live).fault);
assert.deepEqual(numbers(tree(live)),[750,1750],'the written calculation did not recompute from the written inputs');
const slot=fieldSlot(tree(live));
assert.ok(Number.isInteger(slot),'the compiled view binds no numeric change');
vm.runInContext(`dealUi.dispatch(${slot},'500')`,live);
assert.deepEqual(numbers(tree(live)),[1250,1750],'the written calculation did not follow the edited input');

// Persist: the written inputs are the record, the written calculation is not.
const saved=vm.runInContext('persistDealUi()',live);
assert.equal(typeof saved,'string','a settled Session projects its authoritative record');
const envelope=JSON.parse(saved);
assert.deepEqual(Object.keys(envelope).sort(),['schemaDigest','value']);
const record=fields(envelope);
assert.deepEqual([...record.keys()].sort(),INPUTS,'only the written inputs enter the persisted record');
assert.equal(Number(record.get('f_whole_approved')[1]),500,'the edited input was not persisted');
assert.ok(!record.has(DERIVED),'a written calculation was persisted');
assert.ok(!record.has(DERIVED+'_ready')&&!record.has(DERIVED+'_display')&&!record.has(DERIVED+'_reason'),'a derived support field was persisted');

// Cold restore: the derived value is recomputed before the first display, and nothing replays.
const reopened=restored(saved);
assert.equal(snapshot(reopened).fault,'','the escaped record did not mount: '+snapshot(reopened).fault);
assert.equal(snapshot(reopened).version,1,'restore publishes one initial tree and dispatches nothing');
assert.deepEqual(numbers(tree(reopened)),[1250,1750],'a cold restore displayed a saved calculation instead of recomputing it');
assert.equal(vm.runInContext('dealCapabilities.take()',reopened),'[]','restore issued no external work');
// The checking isolate restores the same record and its own first tree is the recomputed state.
const lane=checked(saved);
assert.equal(lane.ok,true,'the checking isolate refused the written record: '+lane.diagnostics);
assert.deepEqual(numbers(JSON.parse(lane.tree)),[1250,1750],'the checking isolate displayed the derived value without recomputing it');
// A record that names the calculation is refused atomically: a saved derived value is never an input.
const poisoned=JSON.parse(saved);
poisoned.value[3].push([DERIVED,['number','999']]);
rejects(()=>restored(JSON.stringify(poisoned)),/Unsupported/,'a saved written calculation was trusted');
const refusedLane=checked(JSON.stringify(poisoned));
assert.equal(refusedLane.ok,false,'the checking isolate restored a saved derived value');
assert.ok(refusedLane.diagnostics.startsWith('CHECK_'),refusedLane.diagnostics);

// Live refinement: the running store hands over its latest authoritative record, which is the written
// inputs; the replacement recomputes the calculation for its first tree before anything is displayed.
const copied=JSON.parse(vm.runInContext('dealAuthoritativeRecord()',live));
assert.deepEqual(Object.keys(copied).sort(),INPUTS,'the refinement copy is not the written authoritative record');
assert.equal(copied.f_whole_approved,500,'the refinement copy lost the edited input');
const replaced=store(copied);
assert.equal(snapshot(replaced).fault,'','the refined replacement did not mount: '+snapshot(replaced).fault);
assert.deepEqual(numbers(tree(replaced)),[1250,1750],'the refinement first tree did not recompute the written calculation');
const candidate=checked(null,copied);
assert.equal(candidate.ok,true,'the checking isolate refused the copied written record: '+candidate.diagnostics);
assert.deepEqual(numbers(JSON.parse(candidate.tree)),[1250,1750],'the refinement candidate did not recompute the written calculation');
// A copy naming the calculation is a located incompatibility of the replacement, never a silent value:
// the derived role is the compiled declaration's fact, not the copied record's.
rejects(()=>store({f_whole_approved:500,f_whole_committed:1750,f_whole_remaining:999}),/PERSISTENCE_SCHEMA: copied state names a field the replacement does not persist: f_whole_remaining/,'a copied written calculation was admitted');
const calculationUnderCopy=checked(null,{f_whole_approved:500,f_whole_committed:1750,f_whole_remaining:999});
assert.equal(calculationUnderCopy.ok,false,'the refinement candidate admitted a copied written calculation');
assert.ok(calculationUnderCopy.diagnostics.includes('PERSISTENCE_SCHEMA: copied state names a field the replacement does not persist: f_whole_remaining'),calculationUnderCopy.diagnostics);
// The input the copy does not name keeps the compiled initializer the written declaration states.
const partial=store({f_whole_approved:500});
assert.deepEqual(numbers(tree(partial)),[1250,1750],'an introduced written input did not keep its declared initializer');
// The qualified Else When still selects the over-limit display after an edit.
vm.runInContext(`dealUi.dispatch(${slot},'2000')`,live);
const over = [];
nodes(tree(live),node=>{ const p=props(node); if(p.prefix?.stringValue==='Over: ')over.push(p.value.numberValue); });
assert.deepEqual(over,[-250]);
assert.deepEqual(numbers(tree(live)),[-250,1750]);
console.log('written calculation: declared recomputation, inputs-only persistence, cold restore, refinement and Else When display passed');
