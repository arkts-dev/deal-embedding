#!/usr/bin/env node
'use strict';
// A written numeric input through the production Session and persistence path: the writer declared the
// text draft as an authoritative field and the value it parses to as a calculation over that draft, so the
// composer owns the value's readiness and prepared display, persists the visible draft alone and recomputes
// the typed value before the first tree after a cold restore or a live refinement. A draft with no value
// parses to a nonfinite result, which the composer withdraws with its located reason, so an invalid draft
// stays visible and uncommitted while the committed typed value and its dependent figure are withdrawn
// (spec v0.9 "Generation validation" numeric inputs, "Execution and provider workflows" invalid drafts,
// "Fragments and deterministic assembly" restore → recompute → validate → mount).
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const rendererContract=require('./fixtures/renderer-contract.js');
const base=path.resolve(process.argv[2]),dealUi=process.env.DEAL_UI_ROOT||'dependencies/deal-ui';
const target=JSON.parse(fs.readFileSync(path.join(base,'admission.json'),'utf8')).target;
const sources={};
(function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}})(base);
const BINDING='android/assets/embedding/bindings/';
const STORE=[BINDING+'sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),path.join(dealUi,'runtime-js/session.js'),BINDING+'persisted-copy.js',BINDING+'text-pattern.js',BINDING+'renderer-admission.js',BINDING+'ui-session.js'];
/** One isolate over this pair's compiled modules and the named shipped bindings. */
function context(bindings){
  const only=vm.createContext({sources,rendererContract:rendererContract(target)});
  for(const file of bindings)vm.runInContext(fs.readFileSync(file,'utf8'),only);
  vm.runInContext('const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function(\'require\',\'module\',\'exports\',\'process\',\'console\',source)]));',only);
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
function rejects(run,pattern,message){let thrown=null;try{run();}catch(error){thrown=error;}assert.ok(thrown!==null,message||'expected rejection');if(pattern!==undefined)assert.match(String((thrown&&thrown.message)||String(thrown)),pattern,'unexpected rejection: '+((thrown&&thrown.message)||String(thrown)));}
const snapshot=only=>JSON.parse(vm.runInContext('__snapshot',only));
const tree=only=>JSON.parse(vm.runInContext('dealUi.snapshot()',only)).tree;
function component(node){return node.component.split('.').pop();}
const props=node=>Object.fromEntries(node.props.map(prop=>[prop.name,prop]));
function all(node,match){const found=[];const visit=n=>{const hit=match(n);if(hit!==undefined)found.push(hit);for(const child of n.children||[])visit(child);};visit(node);return found;}
/** The editable text draft the writer declared, by its own label. */
function textField(screen,label){const found=all(screen,node=>{if(component(node)!=='TextField')return undefined;const values=props(node);if(values.label===undefined||values.label.stringValue!==label)return undefined;return {slot:values.onChange.actionSlot,value:values.value.stringValue};});assert.equal(found.length,1,'missing TextField: '+label);return found[0];}
/** The committed typed value the written calculation publishes, by its own label. */
function typed(screen,label){const found=all(screen,node=>{if(component(node)!=='NumberStat')return undefined;const values=props(node);if(values.label===undefined||values.label.stringValue!==label)return undefined;return values.value.numberValue;});assert.ok(found.length<=1,'duplicated typed value: '+label);return found.length===1?found[0]:undefined;}
function texts(screen){return all(screen,node=>{if(component(node)!=='Text')return undefined;const values=props(node);return values.text===undefined?undefined:values.text.stringValue;});}
function dispatch(only,slot,payload){vm.runInContext(`dealUi.dispatch(${slot},${JSON.stringify(payload)})`,only);}
function recordOf(envelope){assert.equal(envelope.value[0],'record','the projection root is the issued record, not the live class');return new Map(envelope.value[3]);}

// The written pair mounts with the declared draft and the calculation over it.
const live=store();
assert.equal(snapshot(live).fault,'','the written draft pair did not mount: '+snapshot(live).fault);
assert.equal(textField(tree(live),'Approved (EUR cents)').value,'18000','the written draft is not the plain declared spelling');
assert.equal(typed(tree(live),'Approved'),18000,'the written draft published no committed typed value');
assert.equal(typed(tree(live),'Committed'),19750,'the written amount published no typed value');
assert.equal(typed(tree(live),'Difference'),1750,'the written calculation did not compute the declared difference');

// A valid edit commits the typed value the draft parses to, and the calculation over it follows.
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'19000');
assert.equal(typed(tree(live),'Approved'),19000,'a valid written draft committed no typed value');
assert.equal(typed(tree(live),'Difference'),750,'the written calculation did not follow the committed typed value');

// An invalid draft stays visible and uncommitted with its located reason, and the typed value it never
// committed and its dependent calculation are withdrawn rather than displayed.
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'1.5.5');
assert.equal(textField(tree(live),'Approved (EUR cents)').value,'1.5.5','an invalid written draft is not visible in its control');
assert.equal(typed(tree(live),'Approved'),undefined,'an invalid written draft published a committed typed value');
assert.equal(typed(tree(live),'Difference'),undefined,'a written calculation stayed published over an invalid draft');
assert.ok(texts(tree(live)).includes('A value this calculation reads is unavailable'),'an invalid written draft published no located reason: '+JSON.stringify(texts(tree(live))));
assert.equal(typed(tree(live),'Committed'),19750,'an invalid draft withdrew an unrelated written amount');

// An equivalent spelling of the committed value commits the same typed value and keeps the draft as typed.
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'19000.00');
assert.equal(textField(tree(live),'Approved (EUR cents)').value,'19000.00','an equivalent spelling was not kept in its draft');
assert.equal(typed(tree(live),'Approved'),19000,'an equivalent spelling changed the committed typed value');
assert.equal(typed(tree(live),'Difference'),750,'an equivalent spelling withdrew the written calculation');

// The written calculation keeps the requested signed outcome: a fractional draft commits its exact typed
// value, a matching draft gives a zero difference and a larger one a negative difference.
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'19000.5');
assert.equal(typed(tree(live),'Approved'),19000.5,'a fractional written draft did not commit its exact typed value');
assert.equal(typed(tree(live),'Difference'),749.5,'the written calculation did not follow a fractional draft');
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'19750');
assert.equal(typed(tree(live),'Difference'),0,'a matching draft did not give a zero difference');
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'20000');
assert.equal(typed(tree(live),'Difference'),-250,'an over-committed draft did not give a negative difference');
dispatch(live,textField(tree(live),'Approved (EUR cents)').slot,'19000.00');
assert.equal(typed(tree(live),'Difference'),750,'restoring the committed draft did not recompute the difference');

// The persisted record is the visible draft and the written amount alone: the parsed value and the
// calculation are the composer's derived resources, never saved facts.
const saved=vm.runInContext('persistDealUi()',live);
assert.equal(typeof saved,'string','a settled Session projects its authoritative record');
const record=recordOf(JSON.parse(saved));
assert.deepEqual([...record.keys()].sort(),['f_whole_approved_draft','f_whole_committed'],'only the written draft and amount enter the persisted record: '+JSON.stringify([...record.keys()]));
assert.equal(record.get('f_whole_approved_draft')[1],'19000.00','the visible draft was not persisted');
assert.equal(Number(record.get('f_whole_committed')[1]),19750,'the written amount was not persisted');

// A cold restore publishes the restored draft and recomputes the typed value and its calculation.
const reopened=restored(saved);
assert.equal(snapshot(reopened).fault,'','the escaped written record did not mount: '+snapshot(reopened).fault);assert.equal(textField(tree(reopened),'Approved (EUR cents)').value,'19000.00','a cold restore lost the visible written draft');
assert.equal(typed(tree(reopened),'Approved'),19000,'a cold restore did not recompute the typed value of the restored draft');
assert.equal(typed(tree(reopened),'Difference'),750,'a cold restore did not recompute the written calculation');
assert.equal(vm.runInContext('dealCapabilities.take()',reopened),'[]','restore issued no external work');

// A saved record that names the derived value is refused atomically: a derived written value is never an
// input, and the visible draft is.
const poisoned=JSON.parse(saved);
poisoned.value[3].push(['f_whole_approved',['number','18000']]);
rejects(()=>restored(JSON.stringify(poisoned)),/Unsupported/,'a saved written derived value was trusted');

// A live refinement hands over the authoritative record and the replacement recomputes the typed value
// from the copied draft before its first tree.
const copied=JSON.parse(vm.runInContext('dealAuthoritativeRecord()',live));
assert.deepEqual(Object.keys(copied).sort(),['f_whole_approved_draft','f_whole_committed'],'the refinement copy is not the written authoritative record');
const replaced=store(copied);
assert.equal(snapshot(replaced).fault,'','the refined replacement did not mount: '+snapshot(replaced).fault);
assert.equal(textField(tree(replaced),'Approved (EUR cents)').value,'19000.00','the refined first tree lost the copied draft');
assert.equal(typed(tree(replaced),'Approved'),19000,'the refined first tree did not recompute the typed value');
assert.equal(typed(tree(replaced),'Difference'),750,'the refined first tree did not recompute the written calculation');
console.log('written draft: a written text draft keeps its committed typed value observable, withdrawn when invalid and recomputed on restore passed');
