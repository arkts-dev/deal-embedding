#!/usr/bin/env node
'use strict';
// The packaged accepted-source-replacement entry, driven over the real generation bundle. Only the
// native mechanisms the compiled route calls are served here (the issued construction identity and
// hash); the copy, the compatibility rejection and the returned verdict are compiled DEAL.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const root=process.cwd(),assets=path.join(root,'build/embedding-consumer/assets');
const sources={};
function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(path.join(assets,'generation'),file)]=fs.readFileSync(file,'utf8');}}
walk(path.join(assets,'generation'));
const accepted={deal:'module experience;\nclass AppState { total: number; }\n',dealui:'export class ExperienceView { }\n'};
const replacement={deal:'module experience;\nclass AppState { total: string; }\n',dealui:accepted.dealui};
// One refinement over the packaged entry, settled the way the AAR adapter settles it: the entry starts
// the compiled route on the pump, this harness answers each issued native mechanism, and the snapshot
// carries the route's own verdict. `answers` supplies the one mechanism a case needs beyond the issued
// revision's identity and hash - a candidate check the compiled route performs.
async function refine(input,answers={}){
 const context=vm.createContext({sources});
 for(const name of ['sandbox.js','generation-contracts.js','protocol-contracts.js','protocol-host.js','generation-session.js'])vm.runInContext(fs.readFileSync(path.join(assets,'embedding/bindings',name),'utf8'),context);
 context.input=input;
 vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
  runRefinement(factories,{target:'screen',accepted:input.accepted,acceptedUi:input.acceptedUi,deal:input.deal,dealui:input.dealui,metadata:input.metadata,before:input.before,after:input.after,record:input.record,requirements:input.requirements,coverage:input.coverage});`,context);
 const calls=[];
 for(let turn=0;turn<200;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  const snapshot=JSON.parse(vm.runInContext('refinementSnapshot()',context));
  if(snapshot.done){
   assert.equal(snapshot.error,null,'the packaged refinement entry failed: '+JSON.stringify(snapshot.error));
   return {verdict:snapshot.result,calls};
  }
  const replies=[];
  for(const request of JSON.parse(vm.runInContext('dealCapabilities.take()',context))){
   calls.push(request.module+'/'+request.function);
   const args=request.args;
   let value,error;
   try{
    if(request.module==='embedding/construction-identity'&&request.function==='issue')value=crypto.randomUUID();
    else if(request.module==='embedding/policy-data'&&request.function==='sha256')value=crypto.createHash('sha256').update(args[0],'utf8').digest('hex');
    else if(request.module==='embedding/checker'&&request.function==='compile'&&answers.compile)value=answers.compile;
    else if(request.module==='embedding/checker'&&request.function==='step'&&answers.accepted)value={ok:true,diagnostics:'',tree:JSON.stringify({component:'Text',structural:'root',keyKind:'none',keyString:'',keyNumber:0,props:[],children:[]}),handlers:0,providerCalls:0};
    else if(request.module==='embedding/checker'&&request.function==='finish'&&answers.accepted)value=null;
    else if(request.module==='embedding/checker'&&request.function==='discard'&&answers.accepted)value=null;
    else throw Error('a refused copy reached a mechanism no copy needs: '+request.module+'/'+request.function);
   }catch(failure){error={code:'UNISSUED',message:failure.message};}
   replies.push(error?{id:request.id,ok:false,error}:{id:request.id,ok:true,value});
  }
  if(replies.length)vm.runInContext('dealCapabilities.deliver(replies)',Object.assign(context,{replies}));
 }
 throw Error('the packaged refinement entry did not settle');
}
const roles=entries=>({owner:'ledger',name:'total',type:entries.type,role:'authoritative',key:'f_ledger_total'});
(async()=>{
 // A retained field whose resolved type the replacement changes: the compiled copy refuses the whole
 // refinement, and the verdict is the accepted pair the Session still runs - never the replacement it
 // refused - with the candidate checks it performed counted.
 const incompatible=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:replacement.deal,dealui:replacement.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'string'})]),record:JSON.stringify({f_ledger_total:3})});
 assert.equal(incompatible.verdict.accepted,false,'an incompatible retained field was accepted');
 assert.equal(incompatible.verdict.reason,'Incompatible retained field ledger.total: number -> string','the compiled refusal did not name its located reason');
 assert.equal(incompatible.verdict.checks,0,'the compiled refusal did not report the candidate checks it performed');
 assert.equal(incompatible.verdict.candidateId,'','a refused refinement issued a candidate identity');
 assert.equal(incompatible.verdict.dispose,false,'a refused refinement decided to dispose the replaced store');
 // The compiled edit result declares its located reason in `reason`; a native adapter that reads
 // `diagnostics` from it finds no such field, so the abandoned name is pinned absent here.
 assert.equal(Object.hasOwn(incompatible.verdict,'diagnostics'),false,'the compiled edit result carried a diagnostics field the mechanism reads instead of its reason');
 assert.equal(incompatible.verdict.deal,accepted.deal,'the compiled refusal named a pair the Session does not run');
 assert.equal(incompatible.verdict.dealui,accepted.dealui,'the compiled refusal named a pair the Session does not run');
 assert.deepEqual(incompatible.calls,['embedding/construction-identity/issue','embedding/policy-data/sha256'],'a refused copy reached a mechanism a copy must not need');
 // A retained field the live record does not hold is a located refusal with no check performed.
 const missing=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:replacement.deal,dealui:replacement.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'number'})]),record:JSON.stringify({})});
 assert.equal(missing.verdict.accepted,false,'a missing retained state was accepted');
 assert.equal(missing.verdict.reason,'Missing retained state ledger.total','the compiled refusal did not name the missing retained state');
 assert.equal(missing.verdict.checks,0,'the compiled refusal did not report the candidate checks it performed');
 // A malformed authoritative record is the replacement's incompatibility, not an escape from the copy
 // decision: it is refused with its reason and the old pair retained.
 const malformed=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:replacement.deal,dealui:replacement.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'number'})]),record:'not a record'});
 assert.equal(malformed.verdict.accepted,false,'a malformed authoritative record was accepted');
 assert(/^Malformed authoritative record: /.test(malformed.verdict.reason),'the compiled refusal did not name the malformed record: '+malformed.verdict.reason);
 assert.equal(malformed.verdict.checks,0,'the compiled refusal did not report the candidate checks it performed');
 // A replacement whose candidate view the check refuses is refused after the check: the verdict carries
 // the checked candidate's own diagnostics and the one check the route performed, which the caller counts
 // as an attempt however the check ended.
 const checked=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:replacement.deal,dealui:replacement.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'number'})]),record:JSON.stringify({f_ledger_total:3})},
  {compile:{accepted:false,candidateId:'',diagnostics:'CHECK_EXECUTION: the replacement view traps'}});
 assert.equal(checked.verdict.accepted,false,'a replacement view the candidate check refused was accepted');
 assert.equal(checked.verdict.reason,'CHECK_EXECUTION: the replacement view traps','the compiled refusal did not carry the checked candidate diagnostics');
 assert.equal(checked.verdict.checks,1,'the compiled refusal did not count the candidate check it performed');
 assert.equal(Object.hasOwn(checked.verdict,'diagnostics'),false,'a checked refusal carried a diagnostics field the mechanism reads instead of its reason');
 assert(checked.calls.includes('embedding/checker/compile'),'the compiled refinement never compiled its replacement candidate: '+checked.calls);
 assert(!checked.calls.includes('embedding/checker/step'),'a refused compilation still executed its candidate view: '+checked.calls);
 // A persisted requirement record and bound coverage ledger reach the compiled refinement through the
 // transport: the authority is preserved, the ledger is rebound to the accepted revision/digest and the
 // shared admission result is returned for the host to store.
 const requirements=JSON.stringify({requestId:'request-1',intent:'Keep the value',factIds:[],answers:[],entries:[{id:'keep',text:'Keep the value',sources:['request'],needs:['total'],constraints:[]}]});
 const coverage=JSON.stringify({needs:[{id:'total',status:'covered',reason:'',instances:['ledger'],evidence:'ledger',runtime:'available',runtimeAvailable:true,runtimeReason:''}],requirements:[{id:'keep',status:'covered',reason:'',needs:['total'],evidence:'total=ledger',runtime:'available',runtimeAvailable:true,runtimeReason:''}],revision:'rev-1',digest:'digest-1',bound:true,runtime:'available',runtimeAvailable:true,runtimeReason:''});
 const manifest={imports:[],providers:[],packDigests:[],issuedPackDigest:'',packVersions:[],issuedPackVersion:'',declarations:[],fresh:false};
 const persisted=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:accepted.deal+'// refined\n',dealui:accepted.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'number'})]),record:JSON.stringify({f_ledger_total:3}),requirements,coverage},
  {compile:{accepted:true,candidateId:'candidate-persisted',diagnostics:'',manifest},accepted:true});
 assert.equal(persisted.verdict.accepted,true,'a refinement with persisted requirement provenance was refused: '+persisted.verdict.reason);
 assert.equal(persisted.verdict.authority.requestId,'request-1','the refinement lost the persisted requirement record');
 assert.equal(persisted.verdict.authority.entries[0].id,'keep','the refinement lost the requirement evidence');
 assert.equal(persisted.verdict.coverage.revision,persisted.verdict.revision,'the rebounded coverage ledger did not name the accepted revision');
 assert.equal(persisted.verdict.coverage.digest,persisted.verdict.digest,'the rebounded coverage ledger did not name the accepted digest');
 assert.equal(persisted.verdict.coverage.bound,true,'the rebounded coverage ledger was not bound');
 assert.equal(persisted.verdict.admission.exact,true,'the admission result was not bound to the accepted revision');
 assert.equal(persisted.verdict.admission.revision,persisted.verdict.revision,'the admission result named another revision');
 assert.equal(persisted.verdict.admission.digest,persisted.verdict.digest,'the admission result named another digest');
 assert(persisted.calls.includes('embedding/checker/compile'),'the persisted refinement never checked its candidate: '+persisted.calls);
 // The transport sentinel for an unset optional DEAL field is not a coverage ledger: it is a located
 // refusal of the persisted state, never an aborting mechanism error.
 const sentinel=await refine({
  accepted:accepted.deal,acceptedUi:accepted.dealui,deal:accepted.deal+'// refined\n',dealui:accepted.dealui,
  metadata:'{}',before:JSON.stringify([roles({type:'number'})]),after:JSON.stringify([roles({type:'number'})]),record:JSON.stringify({f_ledger_total:3}),requirements,coverage:'{}'});
 assert.equal(sentinel.verdict.accepted,false,'an empty-object coverage sentinel was accepted');
 assert.match(sentinel.verdict.reason,/^Persisted refinement state rejected: .*Missing field: needs/,sentinel.verdict.reason);
 assert.equal(sentinel.verdict.checks,0,'a rejected persisted record counted a candidate check');
 assert(!sentinel.calls.includes('embedding/checker/compile'),'a rejected persisted record compiled a candidate: '+sentinel.calls);
 console.log('test-refinement-entry: the packaged refinement entry refuses with its located reason and check count');
})().catch(error=>{console.error(error&&error.stack||error);process.exit(1);});
