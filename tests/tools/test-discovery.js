#!/usr/bin/env node
'use strict';
// Production-compiled discovery policy: closed answer shape, reference bounds and admission
// classification. Only the transport boundary (prompt/catalogue bytes) is supplied here.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const base=path.resolve('build/embedding-library/aar/assets/discovery');
const sources={};
(function walk(dir){
 for(const name of fs.readdirSync(dir)){
  const file=path.join(dir,name);
  if(fs.statSync(file).isDirectory())walk(file);
  else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');
 }
})(base);
const context=vm.createContext({sources});
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
vm.runInContext(`
 const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
 globalThis.policy=dealLoad(factories,'discovery.js').entry;`,context);
function invoke(name,...args){context.invocation=args;return vm.runInContext('policy['+JSON.stringify(name)+'].$f(...invocation)',context);}
function decide(text,capture){return JSON.parse(invoke('validate',text,capture));}
const facts=[{id:'split',text:'Need to split 84 EUR among 3 people; split not calculated.'}];
const contract={module:'host/sensor',description:'Sensor',version:1,functions:[{name:'read',description:'Read the sensor',parameters:[],
 result:{kind:'number',fields:[],element:null,maximum:128,minimumNumber:-Number.MAX_VALUE,maximumNumber:Number.MAX_VALUE}}]};
const catalogue=JSON.stringify([contract]);
const capture=JSON.stringify({facts,capabilityIds:['host/sensor.read'],catalogue});
const answer=value=>JSON.stringify(value);
const suggestion={title:'Split expense',brief:'Provide editable amount initialized to 84 EUR and people count 3, then compute the share.',supportingFactIds:['split'],capabilityIds:[]};
// Abstention is a decision, never an error or a fabricated suggestion.
assert.deepEqual(decide('  null  ',capture),{accepted:true,suggestion:null});
assert.deepEqual(decide('null',capture),{accepted:true,suggestion:null});
assert.deepEqual(decide(answer(suggestion),capture),{accepted:true,suggestion});
assert.deepEqual(decide(answer({...suggestion,capabilityIds:['host/sensor.read']}),capture),
 {accepted:true,suggestion:{...suggestion,capabilityIds:['host/sensor.read']}});
// Inclusive boundary values are accepted; one past them is rejected below.
assert.equal(decide(answer({...suggestion,title:'t'.repeat(120)}),capture).accepted,true);
assert.equal(decide(answer({...suggestion,brief:'b'.repeat(4096)}),capture).accepted,true,'the brief bound is inclusive at 4096');
// The bound is stated in UTF-16 units, never in answer bytes: a 4096-unit brief in a three-byte script is
// 12288 UTF-8 bytes and is accepted whole, while one unit past it is refused by the compiled brief rule.
// No adapter byte cap may classify this answer before the compiled rule names the offending field.
const nonLatinBrief='あ'.repeat(4096);
assert.equal(Buffer.byteLength(nonLatinBrief,'utf8'),12288,'a 4096-unit brief in a three-byte script is wider than 8192 bytes');
const nonLatin=decide(answer({...suggestion,brief:nonLatinBrief}),capture);
assert.equal(nonLatin.accepted,true,'a 4096-unit non-Latin brief is accepted whole');
assert.equal(nonLatin.suggestion.brief,nonLatinBrief,'the accepted brief is never truncated');
const nonLatinOver=decide(answer({...suggestion,brief:nonLatinBrief+'あ'}),capture);
assert.equal(nonLatinOver.accepted,false,'one UTF-16 unit past the brief bound is refused');
assert.equal(nonLatinOver.code,'INVALID_REPLY');
assert.equal(nonLatinOver.message,'Invalid discovery brief');
// The model answer is exactly the four declared fields with declared types and issued references.
const rejected=[
 ['unknown field',answer({...suggestion,extra:1})],
 ['missing field',answer({title:'T',brief:'B'})],
 ['duplicate field','{"title":"T","title":"T","brief":"B","supportingFactIds":["split"],"capabilityIds":[]}'],
 ['non-object root',answer([suggestion])],
 ['scalar root','"suggestion"'],
 ['wrong title type',answer({...suggestion,title:5})],
 ['wrong reference type',answer({...suggestion,supportingFactIds:[5]})],
 ['empty title',answer({...suggestion,title:''})],
 ['blank title',answer({...suggestion,title:'   '})],
 ['title bound',answer({...suggestion,title:'t'.repeat(121)})],
 ['blank brief',answer({...suggestion,brief:' '})],
 ['brief bound',answer({...suggestion,brief:'b'.repeat(4097)})],
 ['no fact reference',answer({...suggestion,supportingFactIds:[]})],
 ['too many fact references',answer({...suggestion,supportingFactIds:new Array(17).fill('split')})],
 ['unissued fact reference',answer({...suggestion,supportingFactIds:['other']})],
 ['duplicate fact reference',answer({...suggestion,supportingFactIds:['split','split']})],
 ['unissued capability reference',answer({...suggestion,capabilityIds:['host/sensor.write']})],
 ['duplicate capability reference',answer({...suggestion,capabilityIds:['host/sensor.read','host/sensor.read']})],
 ['too many capability references',answer({...suggestion,capabilityIds:new Array(17).fill('host/sensor.read')})]
];
for(const [label,text] of rejected){
 const result=decide(text,capture);
 assert.equal(result.accepted,false,label);
 assert.equal(result.code,'INVALID_REPLY',label);
 assert.equal(typeof result.message,'string',label);
}
// The reference-count bound is isolated from the duplicate and unissued rules through capability
// references: one contract may declare more than sixteen functions, so sixteen distinct issued
// references are accepted whole and seventeen distinct ones overflow. The disclosed fact list is
// itself bounded to sixteen, so seventeen distinct issued fact references cannot be supplied; all
// sixteen disclosed facts are referenced here without truncation.
const manyFunctions=Array.from({length:17},(_,index)=>({...contract.functions[0],name:'read'+index}));
const manyCapabilities=manyFunctions.map(item=>'host/sensor.'+item.name);
const manyCapture=JSON.stringify({facts,capabilityIds:manyCapabilities,catalogue:JSON.stringify([{...contract,functions:manyFunctions}])});
const sixteenCapabilities=decide(answer({...suggestion,capabilityIds:manyCapabilities.slice(0,16)}),manyCapture);
assert.equal(sixteenCapabilities.accepted,true);
assert.deepEqual(sixteenCapabilities.suggestion.capabilityIds,manyCapabilities.slice(0,16),'sixteen distinct capability references survive whole');
assert.equal(decide(answer({...suggestion,capabilityIds:manyCapabilities}),manyCapture).accepted,false,'seventeen distinct capability references overflow');
assert.equal(decide(answer({...suggestion,capabilityIds:manyCapabilities}),manyCapture).code,'INVALID_REPLY');
const sixteenFacts=Array.from({length:16},(_,index)=>({id:'f'+index,text:'Disclosed fact '+index}));
const factIds=sixteenFacts.map(fact=>fact.id);
const factCapture=JSON.stringify({facts:sixteenFacts,capabilityIds:['host/sensor.read'],catalogue});
const referenced=decide(answer({...suggestion,supportingFactIds:factIds}),factCapture);
assert.equal(referenced.accepted,true);
assert.deepEqual(referenced.suggestion.supportingFactIds,factIds,'sixteen distinct fact references survive whole');
// The compiled intent bounds request intent and never becomes the brief.
const intent=invoke('intent');
assert(intent.trim().length>0);
assert(intent.length<=4096);
assert.notEqual(intent,suggestion.brief);
assert(!intent.includes('Provide editable amount initialized to 84 EUR'));
// Facts and catalogue reach the model as data, in the disclosed catalogue order.
const prompt=invoke('prompt',capture);
assert(prompt.includes('split'));
assert(prompt.includes('Need to split 84 EUR among 3 people; split not calculated.'));
assert(prompt.includes('"module":"host/sensor"'));
assert(prompt.includes('host/sensor.read'));
// Admission: issued suggestion with unchanged facts, catalogue and permission identity, otherwise STALE.
const granted='host/sensor:seed-4:1';
const admission=(capturedPermissions,currentPermissions)=>invoke('admit','identity','identity',catalogue,catalogue,capturedPermissions,currentPermissions,'true');
assert.equal(admission(granted,granted),'','unchanged facts, catalogue and permission identity are admissible');
for(const [label,args] of [
 ['unissued suggestion',['identity','identity',catalogue,catalogue,granted,granted,'false']],
 ['changed facts',['identity','changed',catalogue,catalogue,granted,granted,'true']],
 ['changed catalogue',['identity','identity',catalogue,catalogue+' ',granted,granted,'true']]
]){
 assert.throws(()=>invoke('admit',...args),error=>error.name==='STALE',label);
}
// "Foreground, fact or permission changes invalidate outstanding work": a grant or a revocation moves
// the permission identity while the facts and the disclosed catalogue stay unchanged, and the located
// refusal names that change rather than the evidence.
assert.throws(()=>admission(granted,'host/sensor:seed-6:0'),error=>error.name==='STALE'&&error.message.includes('permission'),'a permission change invalidates outstanding discovery work');
// The Kotlin bridge (DiscoveryPolicy.envelope) reads exactly this envelope; if the reified error shape
// or the ok flag drifts, every invalidation downgrades to a generic host fault instead of a located
// STALE/INVALID.
const bridge=JSON.parse(vm.runInContext(`(() => { try { return JSON.stringify({ok:true,value: policy.admit.$f('identity','identity',${JSON.stringify(catalogue)},${JSON.stringify(catalogue)},${JSON.stringify(granted)},${JSON.stringify(granted)},'true')}); } catch (error) { if (!(error && error.\$classname === 'Error')) { throw error; } return JSON.stringify({ok:false,code: error.name || 'FAILED', message: error.message || 'Rejected by compiled discovery policy'}); } })()`,context));
assert.equal(bridge.ok,true);
assert.equal(bridge.value,'');
const refusedEnvelope=JSON.parse(vm.runInContext(`(() => { try { policy.admit.$f('identity','changed',${JSON.stringify(catalogue)},${JSON.stringify(catalogue)},${JSON.stringify(granted)},${JSON.stringify(granted)},'true'); return ''; } catch (error) { if (!(error && error.\$classname === 'Error')) { throw error; } return JSON.stringify({ok:false,code: error.name || 'FAILED', message: error.message || 'Rejected by compiled discovery policy'}); } })()`,context));
assert.equal(refusedEnvelope.ok,false);
assert.equal(refusedEnvelope.code,'STALE');
assert(refusedEnvelope.message.trim().length>0);
console.log('PASS compiled discovery policy: closed answer shape, reference bounds, compiled intent, prompt data and STALE admission');
