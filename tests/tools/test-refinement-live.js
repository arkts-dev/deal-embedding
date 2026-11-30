#!/usr/bin/env node
'use strict';
// The accepted-source-replacement entry driven the way a live Session reaches it, over one real composed
// pair: the live store issues its latest authoritative record and both sides of the copy are the
// compiler's own state roles. The roles the mechanism hands the compiled route are the compiler's
// nominal owner identity (`@src/experience.deal/AppState`), never a source identifier a caller invents,
// and the running pair is a Session a host that keeps no saved state can refine.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const root=process.cwd(),dealUi=process.env.DEAL_UI_ROOT||'dependencies/deal-ui';
const assets=path.join(root,'build/embedding-consumer/assets');
/** The composed pair the Session runs: its compiled modules, its source bytes and its admission facts. */
const pair=path.resolve(process.argv[2]),source=path.join(pair,'../src');
function modules(directory){
 const found={};
 (function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))found[path.relative(directory,file)]=fs.readFileSync(file,'utf8');}})(directory);
 return found;
}
const pairSources=modules(pair);
const manifest=JSON.parse(fs.readFileSync(path.join(pair,'admission.json'),'utf8'));
/** The shipped store bindings of a live Session and of the isolate that reads one pair's state roles. */
const STORE_BINDINGS=['android/assets/embedding/bindings/sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),path.join(dealUi,'runtime-js/session.js'),'android/assets/embedding/bindings/persisted-copy.js','android/assets/embedding/bindings/text-pattern.js','android/assets/embedding/bindings/renderer-admission.js','android/assets/embedding/bindings/ui-session.js'];
const ROLE_BINDINGS=['android/assets/embedding/bindings/sandbox.js',path.join(dealUi,'runtime-js/checkpoint.js'),'android/assets/embedding/bindings/persisted-copy.js','android/assets/embedding/bindings/state-roles.js'];
function isolate(bindings){
 const context=vm.createContext({sources:pairSources,rendererContract:require('./fixtures/renderer-contract.js')(manifest.target)});
 for(const file of bindings)vm.runInContext(fs.readFileSync(file,'utf8'),context);
 vm.runInContext('const factories=Object.fromEntries(Object.entries(sources).map(([id,value])=>[id,new Function(\'require\',\'module\',\'exports\',\'process\',\'console\',value)]));',context);
 return context;
}
// The live store of the pair, mounted the way the runtime mounts a Session for a host that keeps no
// saved state: the compiled app module is named, so the store issues the record a refinement copies.
// Retention is a decision about saved state, never about the pair's own compiled roles.
const live=isolate(STORE_BINDINGS);
vm.runInContext('globalThis.__mounted=mountDealUi(factories,"experience_entry.js",null,"experience.js");',live);
const record=vm.runInContext('dealAuthoritativeRecord()',live);
assert.notEqual(record,null,'a live Session of a host that retains no saved state issued no authoritative record');
const recordKeys=Object.keys(JSON.parse(record)).sort();
// The compiled state roles of the same pair, read by the shipped binding the mechanism calls.
const roles=JSON.parse(vm.runInContext('dealStateRoles(factories,"experience_entry.js","experience.js")',isolate(ROLE_BINDINGS)));
assert.ok(roles.length>0,'the pair issues no compiled state roles');
assert.deepEqual(roles.map(field=>field.key).sort(),recordKeys,'the compiled state roles are not the projection the live store issued');
const owner=roles[0].owner;
assert.ok(owner.startsWith('@')&&owner.includes('/AppState'),'the compiled state roles did not carry the compiler owner identity: '+owner);
// The candidate view the checking mechanism reports for the replacement's bytes: the pair's own first
// tree and handler count. The checking mechanism is the native boundary this lane answers; the copy,
// the compatibility decision and the verdict stay compiled DEAL.
const tree=JSON.stringify(JSON.parse(vm.runInContext('dealUi.snapshot()',live)).tree);
const handlers=Number(vm.runInContext('dealLoad(factories,"experience_entry.js","experience.js").entry.checkHandlerCount.$f()',live));
/** The packaged entry, settled the way the AAR adapter settles it: each issued native mechanism is
 * answered, and the snapshot carries the compiled route's own verdict. */
async function refine(input){
 const generation=modules(path.join(assets,'generation'));
 const context=vm.createContext({sources:generation});
 for(const name of ['sandbox.js','generation-contracts.js','protocol-contracts.js','protocol-host.js','generation-session.js'])vm.runInContext(fs.readFileSync(path.join(assets,'embedding/bindings',name),'utf8'),context);
 context.input=input;
 vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,value])=>[id,new Function('require','module','exports','process','console',value)]));
  runRefinement(factories,{target:'screen',accepted:input.accepted,acceptedUi:input.acceptedUi,deal:input.deal,dealui:input.dealui,metadata:input.metadata,before:input.before,after:input.after,record:input.record});`,context);
 const calls=[];
 let checkedWithCopy=false;
 for(let turn=0;turn<200;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  const snapshot=JSON.parse(vm.runInContext('refinementSnapshot()',context));
  if(snapshot.done){
   assert.equal(snapshot.error,null,'the packaged refinement entry failed: '+JSON.stringify(snapshot.error));
   return {verdict:snapshot.result,calls,checkedWithCopy};
  }
  const replies=[];
  for(const request of JSON.parse(vm.runInContext('dealCapabilities.take()',context))){
   calls.push(request.module+'/'+request.function);
   const args=request.args;
   let value,error;
   try{
    if(request.module==='embedding/construction-identity'&&request.function==='issue')value=crypto.randomUUID();
    else if(request.module==='embedding/policy-data'&&request.function==='sha256')value=crypto.createHash('sha256').update(args[0],'utf8').digest('hex');
    else if(request.module==='embedding/checker'&&request.function==='compile'){
     // The replacement pair these bytes compile to, and the copied authoritative record the route
     // validates its first tree with: the candidate is checked from the state the user will see.
     checkedWithCopy=args[4]===record;
     value={accepted:true,candidateId:'candidate-refined',diagnostics:'',manifest};
    }
    else if(request.module==='embedding/checker'&&request.function==='step')value={ok:true,diagnostics:'',tree,handlers,providerCalls:0};
    else if(request.module==='embedding/checker'&&request.function==='finish')value=null;
    else throw Error('a refinement reached a mechanism no accepted copy needs: '+request.module+'/'+request.function);
   }catch(failure){error={code:'UNISSUED',message:failure.message};}
   replies.push(error?{id:request.id,ok:false,error}:{id:request.id,ok:true,value});
  }
  if(replies.length)vm.runInContext('dealCapabilities.deliver(replies)',Object.assign(context,{replies}));
 }
 throw Error('the packaged refinement entry did not settle');
}
(async()=>{
 const deal=fs.readFileSync(path.join(source,'experience.deal'),'utf8'),dealui=fs.readFileSync(path.join(source,'experience.dealui'),'utf8');
 const refined=await refine({accepted:deal,acceptedUi:dealui,deal,dealui,metadata:'{}',before:JSON.stringify(roles),after:JSON.stringify(roles),record});
 assert.equal(refined.verdict.accepted,true,'the compiled refinement refused a real pair: '+refined.verdict.reason);
 assert.equal(refined.verdict.checks,1,'the accepted refinement did not count its candidate check');
 assert.equal(refined.verdict.dispose,true,'an accepted refinement did not decide to dispose the replaced store');
 assert.equal(refined.verdict.candidateId,'candidate-refined','the accepted refinement did not carry its checked candidate');
 assert.equal(refined.verdict.deal,deal,'the accepted refinement did not name the checked replacement pair');
 assert.equal(refined.verdict.dealui,dealui,'the accepted refinement did not name the checked replacement pair');
 assert.deepEqual(JSON.parse(refined.verdict.record),JSON.parse(record),'the compiled copy did not preserve the live authoritative state');
 // The candidate view was validated with the copy, not with the replacement's fresh initializers.
 assert.ok(refined.checkedWithCopy,'the candidate check did not receive the copied authoritative record: '+refined.calls);
 assert.ok(refined.calls.includes('embedding/checker/compile'),'the compiled refinement never checked its replacement: '+refined.calls);
 assert.ok(!refined.calls.includes('embedding/checker/discard'),'an accepted candidate was discarded: '+refined.calls);
 console.log('test-refinement-live: the packaged refinement accepts a live store\'s compiled state roles and preserves its authoritative record');
})().catch(error=>{console.error(error&&error.stack||error);process.exit(1);});
