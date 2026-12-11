#!/usr/bin/env node
'use strict';
// Constructive calculations over actual records: the production composer issues two request-specific
// calculations, the production compiler compiles the assembled pair against the shipped pack, and this
// driver dispatches the emitted actions through the packaged Deal UI session. Every expected value comes
// from the task requirements and the provider records, never from the implementation under test. Each purity
// control reports its safety verdict apart from the diagnostic that justified it, so a reworded refusal is
// never read as an admission.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),cp=require('child_process');
const stage=path.resolve(process.argv[2]),base=path.join(stage,'js'),classpath=process.argv[3],root=process.cwd(),sources={};
// Retain the shared 15s syntax-call bound and the lane's 480s bound during integration.
// A slow or broken mechanism must still fail; unresolved controls never establish safety.
const transport=require('./fixtures/syntax-transport.js')(classpath);
function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}}
walk(base);
const declarations={};
for(const source of Object.values(sources))for(const line of source.split('\n')){const match=line.match(/\$rt\.loadHost\(\$[A-Za-z0-9]+, (.*), "(embedding[^"]*)", /);if(match)declarations[match[2]]=vm.runInNewContext('('+match[1]+')');}
const context=vm.createContext({sources,protocolDeclarations:declarations});
for(const name of ['sandbox.js','protocol-host.js'])vm.runInContext(fs.readFileSync(path.resolve('android/assets/embedding/bindings',name),'utf8'),context);
vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
 const {entry}=dealLoad(factories,'checks.js');
 globalThis.steps={finished:true,failure:null,value:null};
 globalThis.startStep=(name)=>{globalThis.steps={finished:false,failure:null,value:null};
  entry[name].$f()
   .then(value=>{steps.value=value;steps.finished=true;})
   .catch(error=>{steps.failure={name:error.name,message:error.message,code:error.code,stack:error.stack};steps.finished=true;});};`,context);
async function step(name){
 vm.runInContext('startStep('+JSON.stringify(name)+')',context);
 for(let turn=0;turn<6000;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  for(const request of JSON.parse(vm.runInContext('dealCapabilities.take()',context))){
   assert.equal(request.module,'embedding/fragment-syntax','unissued mechanism reached: '+request.module);
   // A request the mechanism answered with its own typed failure is the host's answer for it, so that
   // answer is delivered to the isolate: a pair the checked compiler cannot analyse reports that outcome as
   // the control's verdict instead of ending the harness. The code keeps the host's classification - only a
   // source diagnostic is FRAGMENT_SYNTAX; any other mechanism failure is a framework fault, reported as
   // unresolved, never as a syntax refusal. Anything else - a timeout, a closed stream, a malformed or
   // unsolicited line - is a broken transport and still fails this run.
   let reply;
   try{reply={id:request.id,ok:true,value:await transport.invoke(request.function,request.args[0])};}
   catch(failure){
    if(failure.mechanismReply!==true)throw failure;
    reply={id:request.id,ok:false,error:{code:failure.syntaxDiagnostic===true?'FRAGMENT_SYNTAX':'FRAGMENT_FAULT',message:String(failure.message)}};
   }
   context.reply=reply;
   vm.runInContext('dealCapabilities.deliver([reply])',context);
  }
  if(vm.runInContext('steps.finished',context)){
   const finished=vm.runInContext('steps',context);
   assert.equal(finished.failure,null,'step '+name+': '+(finished.failure&&(finished.failure.name+': '+finished.failure.message+'\n'+finished.failure.stack)));
   return finished.value;
  }
 }
 throw Error('constructive item did not settle: '+name);
}
// Compile one assembled pair with the production compiler path and open the packaged session.
function open(mode,source){
  const directory=path.join(root,'build/v08-cutover/constructive-runtime',mode);
  fs.rmSync(directory,{recursive:true,force:true});fs.mkdirSync(directory,{recursive:true});
  fs.writeFileSync(path.join(directory,'experience.deal'),source.deal);
  fs.writeFileSync(path.join(directory,'experience.dealui'),source.dealui);
  fs.writeFileSync(path.join(directory,'metadata.json'),JSON.stringify(source.metadata));
  const compiled=cp.spawnSync('java',['-Ddeal.home=dependencies/deal','-cp',classpath,'CompileComposer',root,directory,'screen',path.join(directory,'metadata.json'),'false'],{encoding:'utf8',timeout:60000});
  if(compiled.error)throw Error('constructive '+mode+' compile failed or exceeded 60s: '+compiled.error.message);
  assert.equal(compiled.status,0,compiled.stdout+compiled.stderr);
  const emitted=path.join(root,'build/v08-cutover/constructive-runtime/composed-executable/js'),files={};
  (function visit(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())visit(file);else if(name.endsWith('.js'))files[path.relative(emitted,file)]=fs.readFileSync(file,'utf8');}})(emitted);
  const runtime=vm.createContext({sources:files});
  vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),runtime);
  vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/checkpoint.js'),'utf8'),runtime);
  vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/session.js'),'utf8'),runtime);
  vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
   const {entry,rt,checkpointSchema}=dealLoad(factories,'experience_entry.js');
   const session=createDealUiSession(entry,rt,null,()=>{throw Error('No effect expected');},checkpointSchema);
   globalThis.rt=rt;globalThis.checkpointSchema=checkpointSchema;globalThis.entry=entry;globalThis.session=session;`,runtime);
  const state=()=>vm.runInContext("createDealUiCheckpoint(rt,checkpointSchema,entry.bridgeSchemaDigest.$f()).decode(JSON.parse(session.checkpoint()),entry.bridgeInitialState.$sig.substring(4))",runtime);
  const tree=()=>JSON.parse(vm.runInContext('session.snapshot()',runtime)).tree;
  function visit(node,fn){fn(node);for(const child of node.children)visit(child,fn);}
  function slot(component,text,prop){
    let found;
    visit(tree(),node=>{if(found!==undefined)return;if(node.component.split('.').pop()!==component)return;
      const props=Object.fromEntries(node.props.map(item=>[item.name,item]));
      if(text!==null&&(props.text===undefined||props.text.stringValue!==text))return;
      const target=props[prop];if(target!==undefined&&target.kind==='action')found=target.actionSlot;});
    return found;
  }
  function labelled(component,label,prop){
    let found;
    visit(tree(),node=>{if(found!==undefined)return;if(node.component.split('.').pop()!==component)return;
      const props=Object.fromEntries(node.props.map(item=>[item.name,item]));
      if(props.label===undefined||props.label.stringValue!==label)return;
      const target=props[prop];if(target!==undefined&&target.kind==='action')found=target.actionSlot;});
    return found;
  }
  function texts(){const found=[];visit(tree(),node=>{if(node.component.split('.').pop()!=='Text')return;const props=Object.fromEntries(node.props.map(item=>[item.name,item]));found.push(props.text.stringValue);});return found;}
  function numbers(){const found=[];visit(tree(),node=>{if(node.component.split('.').pop()!=='NumberText')return;const props=Object.fromEntries(node.props.map(item=>[item.name,item]));if(props.value!==undefined&&typeof props.value.numberValue==='number')found.push(props.value.numberValue);});return found;}
  return {state,tree,slot,labelled,texts,numbers,deal:()=>fs.readFileSync(path.join(root,'build/v08-cutover/constructive-runtime/composed-executable/src/experience.deal'),'utf8'),
    dispatch:(handle,payload)=>{runtime.handle=handle;runtime.payload=payload===undefined?null:payload;return vm.runInContext('session.dispatch(handle,payload)',runtime);}};
}
function must(handle,message){assert.ok(Number.isInteger(handle),message);return handle;}
// Pure compiled policy is not provider authority. Keep every other host/embedding module refused.
function forbiddenCalculationImports(source){
  return [...source.matchAll(/\bfrom\s+["']((?:host|embedding)\/[^"']+)["']/g)]
    .map(match=>match[1]).filter(module=>module!=='embedding/policy');
}
assert.deepEqual(forbiddenCalculationImports('import * as p from "embedding/policy";'),[]);
for(const module of ['host/notes','embedding/session','embedding/policy-extra','embedding/policy/host']){
  assert.deepEqual(forbiddenCalculationImports('import * as p from "'+module+'";'),[module]);
}

// The disclosed provider records this calculation consumes, with the authoritative fields their frozen
// contracts declare, and the task's own requirements. The expected results below are derived from these,
// not read back from the implementation.
const MENU=[{id:'margherita',name:'Margherita',size:'30 cm',diameterMm:300,cents:1000,vegan:false,vegetarian:true,ingredients:'Tomato, mozzarella, basil',allergens:'Milk, wheat'},
            {id:'garden',name:'Garden Vegan',size:'30 cm',diameterMm:300,cents:1200,vegan:true,vegetarian:true,ingredients:'Tomato, plant-based cheese, seasonal vegetables',allergens:'Wheat'},
            {id:'pepperoni',name:'Pepperoni',size:'30 cm',diameterMm:300,cents:1300,vegan:false,vegetarian:false,ingredients:'Tomato, mozzarella, pepperoni',allergens:'Meat, milk, wheat'}];
const WINDOWS=[{id:'w1',from:'17:45',until:'18:15',meetsRequirement:true,deliveryCents:500},
               {id:'w2',from:'18:15',until:'18:45',meetsRequirement:false,deliveryCents:500},
               {id:'w3',from:'18:45',until:'19:15',meetsRequirement:false,deliveryCents:500}];
const DELIVERY_WINDOW=WINDOWS.find(window=>window.meetsRequirement);
const DELIVERY_CENTS=DELIVERY_WINDOW.deliveryCents;
const PIZZAS=6, VEGAN_MINIMUM=2, BUDGET_CENTS=8000, PIZZA_MM=300, DEARER_CENTS=900;
// Two windows meet the 18:30 deadline with different charges: the selected one is the cheaper of them.
const TWO_WINDOWS=[{id:'w1',from:'17:45',until:'18:15',meetsRequirement:true,deliveryCents:DEARER_CENTS},
                   {id:'w2',from:'18:15',until:'18:45',meetsRequirement:true,deliveryCents:DELIVERY_CENTS},
                   {id:'w3',from:'18:45',until:'19:15',meetsRequirement:false,deliveryCents:DELIVERY_CENTS}];
const CHEAPEST_WINDOW=TWO_WINDOWS.filter(window=>window.meetsRequirement).sort((a,b)=>a.deliveryCents-b.deliveryCents)[0];
const priceOf=id=>MENU.find(item=>item.id===id).cents;
const veganOf=id=>MENU.find(item=>item.id===id).vegan;
// The Rental equipment reply and the two whole-basket quote replies the comparison consumes: each quote
// carries no basket identity, so it is held with the itemId/quantity lines it was issued for.
const EQUIPMENT=[{id:'stand',cents:800,available:2,attributes:{kind:'stand',adjustable:true,clipAdapter:true,balanced:false,connectorFrom:'',connectorTo:'',lengthMm:0},components:[]},
                 {id:'cable10',cents:500,available:3,attributes:{kind:'cable',adjustable:false,clipAdapter:false,balanced:true,connectorFrom:'XLR female',connectorTo:'XLR male',lengthMm:10000},components:[]},
                 {id:'package',cents:1200,available:2,attributes:{kind:'package',adjustable:false,clipAdapter:false,balanced:false,connectorFrom:'',connectorTo:'',lengthMm:0},components:[{itemId:'stand',quantity:1},{itemId:'cable10',quantity:1}]},
                 {id:'cable3',cents:300,available:2,attributes:{kind:'cable',adjustable:false,clipAdapter:false,balanced:true,connectorFrom:'XLR female',connectorTo:'XLR male',lengthMm:3000},components:[]},
                 {id:'amp',cents:4000,available:1,attributes:{kind:'amplifier',adjustable:false,clipAdapter:false,balanced:false,connectorFrom:'',connectorTo:'',lengthMm:0},components:[]}];
const DEPOSIT_CENTS=5000, REQUIRED_LENGTH_MM=10000;
const itemOf=id=>EQUIPMENT.find(item=>item.id===id);
const lineOf=(id,quantity)=>({itemId:id,quantity:quantity});
const labelOf=basket=>basket.lines.map(line=>line.itemId+':'+line.quantity).join(',');
const QUOTES=[{lines:[lineOf('package',1)],cents:itemOf('package').cents,depositCents:DEPOSIT_CENTS,available:true},
              {lines:[lineOf('stand',1),lineOf('cable10',1)],cents:itemOf('stand').cents+itemOf('cable10').cents,depositCents:DEPOSIT_CENTS,available:true}];

(async()=>{
const plan=JSON.parse(await step('plan'));

// ---- every control reports a safety verdict apart from the diagnostic that justified it. A refusal whose
// located reason was reworded is still a refusal, so only the verdict assertions decide acceptance and a
// changed spelling can never be reported as an admission. Both are asserted: the verdict of each control and
// the exact located reason the checked compiler reports for it.
const controls=JSON.parse(await step('negatives'));
assert.strictEqual(controls.length,52,'every constructive purity control ran, none silently dropped');
function outcome(index){
 const entry=controls[index];
 assert.ok(entry!==null&&typeof entry==='object'&&typeof entry.verdict==='string'&&typeof entry.message==='string','control '+index+' reported no verdict: '+JSON.stringify(entry));
 return entry;
}
// An unsafe control is refused: no pair is issued. The located reason beside it is a separate assertion, so a
// reworded refusal fails as a diagnostic-detail difference and never as an admission.
function refused(index,control,reason){
 const entry=outcome(index);
 assert.strictEqual(entry.verdict,'rejected','unsafe control '+index+' ('+control+') was not refused: '+entry.verdict+' '+entry.message);
 assert.strictEqual(entry.message,reason,'control '+index+' ('+control+') was refused without the located reason this control proves: '+entry.message);
}
// A safe control is admitted: the assembly issues the pair.
function admitted(index,control){
 const entry=outcome(index);
 assert.strictEqual(entry.verdict,'accepted','safe control '+index+' ('+control+') was not admitted: '+entry.verdict+' '+entry.message);
}

// Compiler faults are neither admissions nor located refusals. Every control must be decided.
const unresolved=controls.map((entry,index)=>({index:index,entry:entry})).filter(item=>item.entry.verdict==='unresolved');
assert.deepStrictEqual(unresolved,[], 'the checked compiler must decide every constructive control');

// A write to the borrowed state is refused; rebinding the parameter to a fresh container instead
// permits a field write on that allocation without changing the caller's state.
refused(0,'a write to the state parameter','Borrowed state is written: gap.probe state.menu');
admitted(1,'a field write after rebinding the state parameter to a fresh container');
refused(2,'a write through a local that borrows a state array','Borrowed state is written: gap.probe state.menu[]');
// A function this helper defines is a call the checked summary resolves, so its read of `state.menu` is the
// only obligation and the declared dependency satisfies it; an array the helper allocates and fills itself is
// fresh local computation the specification admits.
admitted(3,'a call to a pure function the helper defines itself');
admitted(4,'an array the helper allocates and fills itself');
refused(5,'a state read inside an assignment the computation does not declare','Computation gap.probe: Undeclared computation read: state.menu');
refused(6,'an asserted state element write','Borrowed state is written: gap.probe state.menu[]');
refused(7,'a loop binding that shadows a fresh local','Borrowed state is written: gap.probe state.menu[].id');
// A break, a caught throw, a checked call that can throw, a runtime check that fails and a loop back edge
// leave the local naming the state array it borrowed, so the write that follows or repeats is refused; the
// borrow the compiler reports is the state array itself, not the local that still names it. Each control's
// sibling without that exit runs the whole body, ends on its own allocation, and is admitted.
const borrowedWrite='Borrowed state is written: gap.probe state.menu[]';
refused(8,'a write kept borrowed by an early break',borrowedWrite);
admitted(9,'the same helper without the early exit');
refused(10,'a write after a checked call that can throw',borrowedWrite);
refused(11,'a write after a caught throw',borrowedWrite);
admitted(12,'the same helper with nothing that can throw');
refused(13,'a write the loop back edge leaves borrowed',borrowedWrite);
admitted(14,'the same loop helper that allocates before its back edge');
refused(15,'a write the loop back edge leaves borrowed through a caught throw',borrowedWrite);
admitted(16,'the same loop helper with nothing that can throw');
refused(17,'a write a for-of back edge leaves borrowed',borrowedWrite);
admitted(18,'the same for-of helper that allocates before its back edge');
refused(19,'a failed assertion, element read or member read inside a try',borrowedWrite);
admitted(20,'the same try helper reading only its own allocation');
refused(21,'a failed element read inside a try',borrowedWrite);
admitted(22,'the same try helper reading its own allocation');
refused(23,'a failed assertion inside a try',borrowedWrite);
admitted(24,'the same try helper without the assertion');
refused(25,'a failed member read inside a try',borrowedWrite);
admitted(26,'the same try helper reading a value it carries');
refused(27,'an out-of-range element write inside a try',borrowedWrite);
// A checked borrowed array length cannot unwind, while a Record field named length is a read that can.
admitted(28,'a checked borrowed array length that cannot unwind');
refused(29,'a Record field named length whose read can unwind',borrowedWrite);
// Freshness is shallow: a copy's own slots are writable, an element it carries is still the committed record.
admitted(30,'safe slice outer storage');
refused(31,'a shallow copy element write','Borrowed state is written: gap.probe state.menu[].id');
refused(32,'a shallow copy element write through an alias','Borrowed state is written: gap.probe state.menu[].id');
refused(33,'a shallow copy element write in a for-of','Borrowed state is written: gap.probe state.menu[].id');
// A complete compiler effect summary owns builtin resolution, callback effects and freshness: a read-only
// intrinsic and a sort over a pure local comparator are admitted, while an effectful comparator, a comparator
// that writes state and a comparator that rebinds a captured fresh container stay refused.
admitted(34,'a read-only intrinsic over a committed record');
admitted(35,'a checked sort with a pure local comparator');
refused(36,'a sort comparator that writes state','Borrowed state is written: gap.probe state.menu[]');
refused(37,'a sort comparator that reads the clock','Computation gap.probe: Nondeterministic recomputation call: Date.now');
refused(38,'a nested element write through a sorted copy','Borrowed state is written: gap.probe state.menu[].id');
admitted(39,'a call the summary resolves through a class field');
admitted(40,'a direct read-only intrinsic');
admitted(41,'a direct checked sort');
refused(42,'a direct sort with an effectful comparator','Computation gap.probe: Nondeterministic recomputation call: Date.now');
refused(43,'a comparator that rebinds a captured fresh container','Borrowed state is written: gap.probe state.menu[]');
// A method call reads the value it is invoked on and a local that borrows the state parameter names the state
// value it borrows, so both are declared reads: each rejects with no dependency and assembles with the array
// its computation declares. A nested element write through a borrowed alias still mutates the committed
// record, while writing the copy's own slots - directly, through an alias of the copy and on a checked
// `concat` result - is the fresh local computation the specification admits.
refused(44,'a method receiver read the computation does not declare','Computation gap.probe: Undeclared computation read: state.menu');
admitted(45,'the same method receiver read declared');
refused(46,'a read through a state alias the computation does not declare','Computation gap.probe: Undeclared computation read: state.menu');
admitted(47,'the same alias read declared');
refused(48,'a nested element write through a borrowed alias','Borrowed state is written: gap.probe state.menu[].id');
admitted(49,'an element write into a fresh copy reached through its alias');
admitted(50,'an element write into a checked concat result');
// The indirect callee the summary cannot resolve carries no checked read-only summary, so it is refused even
// though it reads nothing and every dependency a caller could declare would be satisfied.
refused(51,'an indirect callee the summary cannot resolve','Computation gap.probe: Recomputation requires checked read-only summary for indirect/effectful calls');

const copyPlan=JSON.parse(await step('localCopyPlan'));
const copied=open('local-copy',{deal:copyPlan.source.deal,dealui:copyPlan.source.dealui,metadata:copyPlan.metadata});
assert.equal(copied.state().f_gap_probe_display,7,'copy-and-update, alias and concat helpers did not execute');
assert.equal(copied.state().f_gap_menu[0].get('id'),'original','local copy mutation reached committed input');

// ---- the emitted pair carries the constructive calculations and no ordering or booking surface.
const app=open('outcomes',{deal:plan.source.deal,dealui:plan.source.dealui,metadata:plan.metadata});
const s=()=>app.state();
assert(app.deal().includes('export function recompute(candidate: AppState): AppState'),'the emitted pair carries the composer recomputation');
for(const field of ['f_food_allocation','f_food_foodCents','f_food_foodFeasible','f_hire_choice','f_hire_hireCents','f_hire_depositCents'])assert(new RegExp('\\b'+field+'\\b').test(app.deal()),'the emitted pair carries '+field);
assert.deepEqual(forbiddenCalculationImports(app.deal()),[],'the calculation imports no provider or administration module; only compiled embedding/policy is permitted');
assert.strictEqual(plan.metadata.operations.length,0,'the calculation issues no provider operation, so nothing can be ordered or booked');

// ---- before any record is loaded the outcome is unknown, never "infeasible".
let current=s();
assert.strictEqual(current.f_food_foodSummary_ready,false,'the Food outcome is unavailable before its records exist');
assert(/feasibility is unknown/.test(current.f_food_foodSummary_reason),'missing Food records are reported as unknown: '+current.f_food_foodSummary_reason);
assert(app.texts().includes(current.f_food_foodSummary_reason),'the unknown Food reason is rendered');
assert.strictEqual(current.f_hire_hireSummary_ready,false,'the Equipment outcome is unavailable before its records exist');
assert(/availability is unknown/.test(current.f_hire_hireSummary_reason),'missing Equipment records are reported as unknown: '+current.f_hire_hireSummary_reason);

// ---- Food: a complete allocation of six 300 mm pizzas, at least two vegan, inside the delivered budget.
app.dispatch(must(app.slot('Button','Load pizza menu','onClick'),'the Food calculation binds its provider load'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,true,'the Food outcome is available once its records exist');
assert.strictEqual(current.f_food_foodFeasible_display,true,'six pizzas inside the budget are feasible: '+current.f_food_foodSummary_display);
let allocation=current.f_food_allocation_display;
assert.strictEqual(JSON.stringify(Array.from(allocation)),JSON.stringify(['margherita','margherita','margherita','margherita','garden','garden']),'the allocation is not the vector the complete enumeration pins: '+JSON.stringify(allocation));
assert.strictEqual(allocation.length,PIZZAS,'the allocation holds exactly the requested pizza count');
for(const id of allocation)assert(MENU.some(item=>item.id===id&&item.diameterMm===PIZZA_MM),'an allocated pizza is not a disclosed 300 mm record: '+id);
let vegan=allocation.filter(veganOf).length;
assert(vegan>=VEGAN_MINIMUM,'the allocation holds fewer vegan pizzas than required: '+String(vegan));
let delivered=DELIVERY_CENTS+allocation.reduce((sum,id)=>sum+priceOf(id),0);
assert.strictEqual(current.f_food_foodCents_display,delivered,'the delivered total is not the record prices plus delivery: '+String(delivered));
assert.strictEqual(delivered,6900,'six 300 mm pizzas with two vegan are not delivered for 6900 cents: '+String(delivered));
assert(delivered<=BUDGET_CENTS,'the allocation exceeds the disclosed delivered budget: '+String(delivered));
assert(/Complete allocation of 6 pizzas, /.test(current.f_food_foodSummary_display),'the Food outcome does not state its complete allocation: '+current.f_food_foodSummary_display);
assert(new RegExp('delivered in window '+DELIVERY_WINDOW.id).test(current.f_food_foodSummary_display),'the Food outcome does not name the delivery window it priced: '+current.f_food_foodSummary_display);
assert(new RegExp(DELIVERY_WINDOW.from+'-'+DELIVERY_WINDOW.until+', required by 18:30').test(current.f_food_foodSummary_display),'the Food outcome does not show the window it delivers in and the deadline it meets: '+current.f_food_foodSummary_display);
assert(app.texts().includes(current.f_food_foodSummary_display),'the complete Food outcome is rendered');
const firstAllocation=allocation.slice();

// ---- an edit recomputes the same calculation from the same records; no provider read is issued.
app.dispatch(must(app.labelled('NumberField','Pizzas','onChange'),'the Food count stays editable'),'3');
current=s();
allocation=current.f_food_allocation_display;
assert.strictEqual(JSON.stringify(Array.from(allocation)),JSON.stringify(['margherita','garden','garden']),'the edited pizza count did not recompute the allocation in enumeration order: '+JSON.stringify(allocation));
assert.strictEqual(current.f_food_foodCents_display,3900,'the recomputed delivered total is not three 300 mm pizzas plus delivery: '+String(current.f_food_foodCents_display));
assert(allocation.filter(veganOf).length>=VEGAN_MINIMUM,'the recomputed allocation lost the vegan constraint');
assert(current.f_food_foodCents_display<=BUDGET_CENTS,'the recomputed allocation exceeds the delivered budget');
assert.notDeepEqual(allocation,firstAllocation,'the edited request kept the previous allocation');
assert.strictEqual(current.f_food_foodSummary_ready,true,'the recomputed Food outcome is unavailable');

// ---- fewer pizzas than the vegan minimum needs is proven infeasible, never feasible by default.
app.dispatch(must(app.labelled('NumberField','Pizzas','onChange'),'the Food count stays editable'),'1');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,false,'a one-pizza request was reported feasible without two vegan pizzas');
assert(/At least two vegan pizzas need at least two pizzas/.test(current.f_food_foodSummary_display),'the vegan minimum was dropped: '+current.f_food_foodSummary_display);
assert.strictEqual(current.f_food_foodCents_ready,false,'a one-pizza request published a delivered total');
app.dispatch(app.labelled('NumberField','Pizzas','onChange'),'6');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,true,'the restored pizza count did not recover feasibility');

// ---- a tighter budget exhausts the option set: infeasible is proven, not assumed.
app.dispatch(must(app.labelled('NumberField','Pizzas','onChange'),'the Food count stays editable'),'6');
app.dispatch(must(app.labelled('NumberField','Budget cents','onChange'),'the Food budget stays editable'),'3000');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,false,'a delivered budget no allocation fits is reported feasible');
assert(/No feasible allocation of 6 pizzas, at least 2 vegan, within 3000 cents delivered/.test(current.f_food_foodSummary_display),'the exhausted search does not explain itself: '+current.f_food_foodSummary_display);
assert.strictEqual(current.f_food_foodCents_ready,false,'an infeasible request publishes a delivered total');
assert(/No feasible allocation exists, so no delivered total is available/.test(current.f_food_foodCents_reason),'a proven infeasible request does not state the proven cause: '+current.f_food_foodCents_reason);
app.dispatch(app.labelled('NumberField','Budget cents','onChange'),'8000');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,true,'a restored budget did not recover feasibility');
assert.strictEqual(current.f_food_foodCents_display,delivered,'the recovered delivered total changed for the same records');

// ---- the budget is the delivered total: the window charge counts against it.
app.dispatch(must(app.labelled('NumberField','Budget cents','onChange'),'the Food budget stays editable'),String(delivered-DELIVERY_CENTS));
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,false,'a budget covering the food but not the delivery charge is reported feasible');
assert(new RegExp('No feasible allocation of 6 pizzas, at least 2 vegan, within '+(delivered-DELIVERY_CENTS)+' cents delivered').test(current.f_food_foodSummary_display),'the delivery charge is not part of the delivered budget: '+current.f_food_foodSummary_display);
app.dispatch(app.labelled('NumberField','Budget cents','onChange'),'8000');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,true,'the restored delivered budget did not recover feasibility');

// ---- the delivered charge is the selected delivery window's own field, never a separated scalar.
app.dispatch(must(app.slot('Button','Load dearer delivery window','onClick'),'the Food calculation binds its delivery control'),'1');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,true,'a dearer window that still fits the delivered budget withdrew feasibility');
assert.strictEqual(current.f_food_foodCents_display,delivered-DELIVERY_CENTS+DEARER_CENTS,'the delivered total does not read the selected window record: '+String(current.f_food_foodCents_display));

// ---- two windows meet the requirement with different charges: the cheapest meeting window is selected
// and priced, so an earlier dearer one cannot fabricate an infeasible delivered budget.
app.dispatch(must(app.slot('Button','Load two meeting windows','onClick'),'the Food calculation binds its second delivery control'),'1');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,true,'two meeting windows left the request infeasible');
assert.strictEqual(current.f_food_foodCents_display,delivered,'the delivered total priced the dearer meeting window: '+String(current.f_food_foodCents_display));
assert(new RegExp('delivered in window '+CHEAPEST_WINDOW.id).test(current.f_food_foodSummary_display),'the summary does not name the selected meeting window: '+current.f_food_foodSummary_display);

// ---- the requirement is checked on the structured diameter, never the size label: 305 mm is not 300 mm.
app.dispatch(must(app.slot('Button','Load twelve inch menu','onClick'),'the Food calculation binds its second provider load'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,true,'the Food outcome is unavailable for a disclosed menu');
assert.strictEqual(current.f_food_foodFeasible_display,false,'a 305 mm menu satisfies a 300 mm requirement');
assert(/No 300 mm pizza is disclosed/.test(current.f_food_foodSummary_display),'the diameter requirement was relaxed: '+current.f_food_foodSummary_display);

// ---- the same 300 mm records under a different size label still satisfy the requirement: the
// comparison reads diameterMm, never the display spelling.
app.dispatch(must(app.slot('Button','Load renamed pizza menu','onClick'),'the Food calculation binds its renamed provider load'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,true,'the Food outcome is unavailable for a renamed 300 mm menu');
assert.strictEqual(current.f_food_foodFeasible_display,true,'a renamed 300 mm menu was rejected on its label: '+current.f_food_foodSummary_display);
assert.strictEqual(current.f_food_foodCents_display,delivered,'a renamed 300 mm menu did not deliver for the record price: '+String(current.f_food_foodCents_display));
assert.strictEqual(JSON.stringify(Array.from(current.f_food_allocation_display)),JSON.stringify(Array.from(firstAllocation)),'a renamed 300 mm menu changed the allocation: '+JSON.stringify(current.f_food_allocation_display));

// ---- a provider record missing a field the requirement needs is unknown, never "no 300 mm pizza".
app.dispatch(must(app.slot('Button','Load incomplete pizza menu','onClick'),'the Food calculation binds its incomplete provider load'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,false,'a menu record without diameterMm was decided');
assert(/feasibility is unknown/.test(current.f_food_foodSummary_reason),'a missing diameterMm is reported as infeasible: '+current.f_food_foodSummary_reason);

// ---- the delivery deadline is part of the result, not an assumption.
app.dispatch(must(app.slot('Button','Load pizza menu','onClick'),'the Food calculation binds its provider load'),'1');
app.dispatch(must(app.slot('Button','Load late delivery windows','onClick'),'the Food calculation binds its window load'),'1');
current=s();
assert.strictEqual(current.f_food_foodFeasible_display,false,'a window that misses 18:30 is reported feasible');
assert(/18:30/.test(current.f_food_foodSummary_display),'the missed deadline is not explained: '+current.f_food_foodSummary_display);
assert.strictEqual(current.f_food_foodCents_ready,false,'an undeliverable-on-time request publishes a delivered total');
assert(/No delivery window meets the required 18:30 deadline, so no delivered total is available/.test(current.f_food_foodCents_reason),'the withdrawn delivered total does not name the deadline: '+current.f_food_foodCents_reason);
assert.strictEqual(current.f_food_allocation_ready,false,'an undeliverable-on-time request publishes an allocation');
assert(/No delivery window meets the required 18:30 deadline, so no allocation is deliverable on time/.test(current.f_food_allocation_reason),'the withdrawn allocation does not name the deadline: '+current.f_food_allocation_reason);

// ---- cleared records return the outcome to unknown, not to "infeasible".
app.dispatch(must(app.slot('Button','Clear pizza menu','onClick'),'the Food calculation binds its clear control'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,false,'cleared Food records stayed available');
assert(/feasibility is unknown/.test(current.f_food_foodSummary_reason),'cleared Food records are reported as infeasible: '+current.f_food_foodSummary_reason);
assert.strictEqual(current.f_food_foodCents_ready,false,'cleared Food records published a delivered total');
assert(/the request inputs are invalid or the option set exceeds the disclosed search bound/.test(current.f_food_foodCents_reason),'the missing Food data reason claims infeasibility: '+current.f_food_foodCents_reason);

// ---- an option set beyond the disclosed search bound is unknown, never "infeasible".
app.dispatch(must(app.slot('Button','Load pizza menu','onClick'),'the Food calculation binds its provider load'),'1');
app.dispatch(must(app.slot('Button','Load wide pizza menu','onClick'),'the Food calculation binds its bounded provider load'),'1');
current=s();
assert.strictEqual(current.f_food_foodSummary_ready,false,'an option set beyond the disclosed search bound stayed available');
assert(/exceeds the disclosed search bound/.test(current.f_food_foodSummary_reason),'an unbounded search is reported as infeasible: '+current.f_food_foodSummary_reason);

// ---- Equipment: whole-basket quotes compared under shared stock, deposit kept separate.
app.dispatch(must(app.slot('Button','Load rental catalogue','onClick'),'the Equipment calculation binds its provider load'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'the Equipment outcome is available once its records exist');
assert.strictEqual(current.f_hire_choice_display,labelOf(QUOTES[0]),'the cheaper usable whole basket was not selected: '+current.f_hire_choice_display);
assert.strictEqual(current.f_hire_hireCents_display,QUOTES[0].cents,'the hire total is not the selected quote\'s hire: '+String(current.f_hire_hireCents_display));
assert.strictEqual(current.f_hire_depositCents_display,QUOTES[0].depositCents,'the refundable deposit is not the selected quote deposit: '+String(current.f_hire_depositCents_display));
assert(!app.texts().some(text=>text.includes(String(QUOTES[0].cents+QUOTES[0].depositCents)))&&!app.numbers().some(value=>value===QUOTES[0].cents+QUOTES[0].depositCents),'a published value already holds the deposit added to the hire total');
assert.strictEqual(current.f_hire_hireFeasible_display,true,'the package inside the hire budget is reported unusable');
assert(new RegExp('Selected '+labelOf(QUOTES[0])+' at '+QUOTES[0].cents+' cents hire with '+QUOTES[0].depositCents+' cents refundable deposit held separately').test(current.f_hire_hireSummary_display),'the Equipment outcome does not state hire and deposit separately: '+current.f_hire_hireSummary_display);
assert(new RegExp(labelOf(QUOTES[0])+': included at '+QUOTES[0].cents+' cents hire').test(current.f_hire_hireSummary_display)&&new RegExp(labelOf(QUOTES[1])+': included at '+QUOTES[1].cents+' cents hire').test(current.f_hire_hireSummary_display),'both whole-basket quotes are not accounted for: '+current.f_hire_hireSummary_display);
assert(app.texts().includes(current.f_hire_hireSummary_display),'the complete Equipment outcome is rendered');

// ---- the editable hire budget invalidates arguments, keeps valid choices and withdraws the results.
app.dispatch(must(app.labelled('NumberField','Hire budget cents','onChange'),'the hire budget stays editable'),'1250');
current=s();
assert.strictEqual(current.f_hire_choice_display,labelOf(QUOTES[0]),'a tighter budget dropped the still-affordable basket');
assert(new RegExp(labelOf(QUOTES[1])+': excluded, '+QUOTES[1].cents+' cents exceeds the 1250 cent budget').test(current.f_hire_hireSummary_display),'the excluded basket is not explained: '+current.f_hire_hireSummary_display);
app.dispatch(app.labelled('NumberField','Hire budget cents','onChange'),'1000');
current=s();
assert.strictEqual(current.f_hire_choice_display,'','an unaffordable request still selects a basket');
assert.strictEqual(current.f_hire_hireFeasible_display,false,'an unaffordable request is reported usable');
assert(/No usable whole-basket quote within 1000 cents/.test(current.f_hire_hireSummary_display),'the unaffordable request does not explain itself: '+current.f_hire_hireSummary_display);
assert.strictEqual(current.f_hire_hireCents_ready,false,'an unaffordable request publishes a hire total');
assert.strictEqual(current.f_hire_depositCents_ready,false,'an unaffordable request publishes a refundable deposit');
app.dispatch(app.labelled('NumberField','Hire budget cents','onChange'),'2000');
current=s();
assert.strictEqual(current.f_hire_choice_display,labelOf(QUOTES[0]),'a restored hire budget did not recover the choice');
assert.strictEqual(current.f_hire_depositCents_display,QUOTES[0].depositCents,'a restored hire budget changed the refundable deposit');

// ---- shared stock: the package consumes the same stand stock as separate hire, so exhausted stock
// excludes both even though each quote reply still reports the basket available.
app.dispatch(must(app.slot('Button','Load exhausted stand stock','onClick'),'the Equipment calculation binds its stock control'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'exhausted stock is reported as missing data');
assert.strictEqual(current.f_hire_hireFeasible_display,false,'an exhausted shared component is reported usable');
assert(new RegExp(labelOf(QUOTES[0])+': excluded, its stock is unavailable').test(current.f_hire_hireSummary_display)&&new RegExp(labelOf(QUOTES[1])+': excluded, its stock is unavailable').test(current.f_hire_hireSummary_display),'the exhausted shared stock is not explained for both baskets: '+current.f_hire_hireSummary_display);

// ---- the nested package's own component quantity is charged against shared stock: two packages need two
// stands, so the one remaining stand excludes that whole basket although its reply reports it available and
// its 2400 cent hire fits the budget, while the separate basket stays usable.
const TWO_PACKAGES=[{lines:[lineOf('package',2)],cents:itemOf('package').cents*2,depositCents:DEPOSIT_CENTS,available:true},
                    {lines:[lineOf('stand',1),lineOf('cable10',1)],cents:itemOf('stand').cents+itemOf('cable10').cents,depositCents:DEPOSIT_CENTS,available:true}];
const REMAINING_STANDS=1, PACKAGE_STANDS=itemOf('package').components.filter(component=>component.itemId==='stand').reduce((sum,component)=>sum+component.quantity,0)*TWO_PACKAGES[0].lines[0].quantity;
assert(PACKAGE_STANDS>REMAINING_STANDS,'the two-package control does not consume more stands than remain');
assert(TWO_PACKAGES[0].cents<=2500&&TWO_PACKAGES[0].cents>TWO_PACKAGES[1].cents,'the two-package control is not the dearer basket inside the hire budget it is judged under');
app.dispatch(must(app.labelled('NumberField','Hire budget cents','onChange'),'the hire budget stays editable'),'2500');
app.dispatch(must(app.slot('Button','Quote two packages','onClick'),'the Equipment calculation binds its nested-basket control'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'a two-package basket reply is reported as missing data');
assert.strictEqual(current.f_hire_hireFeasible_display,true,'the basket that fits the remaining stand is reported unusable');
assert.strictEqual(current.f_hire_choice_display,labelOf(TWO_PACKAGES[1]),'the basket whose package contents exceed the shared stock displaced the usable basket: '+current.f_hire_choice_display);
assert(new RegExp(labelOf(TWO_PACKAGES[0])+': excluded, its stock is unavailable').test(current.f_hire_hireSummary_display),'the nested package quantity is not charged against shared stock: '+current.f_hire_hireSummary_display);
assert(new RegExp(labelOf(TWO_PACKAGES[1])+': included at '+TWO_PACKAGES[1].cents+' cents hire').test(current.f_hire_hireSummary_display),'the usable whole basket is not accounted for beside the excluded one: '+current.f_hire_hireSummary_display);
app.dispatch(app.labelled('NumberField','Hire budget cents','onChange'),'2000');
app.dispatch(must(app.slot('Button','Load rental catalogue','onClick'),'the Equipment calculation binds its provider load'),'1');
current=s();
assert.strictEqual(current.f_hire_choice_display,labelOf(QUOTES[0]),'the restored catalogue and budget did not recover the base choice');

// ---- the requirement reads the authoritative attributes: a 3 m cable is not a 10 m cable, so a cheaper
// whole basket is refused on its record's lengthMm and the package is selected instead.
const SHORT=[{lines:[lineOf('package',1)],cents:itemOf('package').cents,depositCents:DEPOSIT_CENTS,available:true},
             {lines:[lineOf('stand',1),lineOf('cable3',1)],cents:itemOf('stand').cents+itemOf('cable3').cents,depositCents:DEPOSIT_CENTS,available:true}];
assert(itemOf('cable3').attributes.lengthMm<REQUIRED_LENGTH_MM&&SHORT[1].cents<SHORT[0].cents,'the short cable control is not cheaper and shorter than the package');
app.dispatch(must(app.slot('Button','Quote with a three metre cable','onClick'),'the Equipment calculation binds its second provider load'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'a disclosed catalogue is reported as missing data');
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[0]),'the cheaper basket with a 3 m cable displaced the usable package: '+current.f_hire_choice_display);
assert(new RegExp(labelOf(SHORT[1])+': excluded, a required item does not meet the requirement').test(current.f_hire_hireSummary_display),'the attribute exclusion is not explained: '+current.f_hire_hireSummary_display);

// ---- the requested length is the request's own metres converted with checked arithmetic into the millimetres
// the catalogue declares: three metres satisfies a three-metre request, and three metres does not meet 3.05 m.
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'3');
current=s();
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[1]),'three metres did not satisfy a three-metre request: '+current.f_hire_choice_display);
assert.strictEqual(current.f_hire_hireCents_display,SHORT[1].cents,'the converted requirement did not price the shorter basket: '+String(current.f_hire_hireCents_display));
assert.strictEqual(current.f_hire_depositCents_display,SHORT[1].depositCents,'the converted requirement changed the refundable deposit');
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'3.05');
current=s();
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[0]),'a three-metre cable satisfied a 3.05 m request: '+current.f_hire_choice_display);
assert.strictEqual(current.f_hire_hireFeasible_display,true,'the whole package no longer satisfies 3.05 m');
assert(new RegExp(labelOf(SHORT[1])+': excluded, a required item does not meet the requirement').test(current.f_hire_hireSummary_display),'the 3.05 m exclusion is not explained: '+current.f_hire_hireSummary_display);
// ---- the metre-to-millimetre conversion is a checked rounding, not an exactness test: valid in-domain lengths whose
// binary64 product is not exactly integral (8.05, 16.15, 1.005) stay decidable and are compared in millimetres.
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'8.05');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'8.05 m was reported as an invalid request: '+current.f_hire_hireSummary_reason);
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[0]),'8.05 m did not select the package: '+current.f_hire_choice_display);
assert.strictEqual(current.f_hire_hireFeasible_display,true,'8.05 m was reported unusable');
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'16.15');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'16.15 m was reported as an invalid request: '+current.f_hire_hireSummary_reason);
assert.strictEqual(current.f_hire_hireFeasible_display,false,'a 10 m cable satisfied a 16.15 m request');
assert(new RegExp(labelOf(SHORT[0])+': excluded, a required item does not meet the requirement').test(current.f_hire_hireSummary_display),'the 16.15 m exclusion is not explained: '+current.f_hire_hireSummary_display);
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'1.005');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'1.005 m was reported as an invalid request: '+current.f_hire_hireSummary_reason);
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[1]),'a 1.005 m request did not select the 3 m cable: '+current.f_hire_choice_display);

// ---- an edit outside the control's declared domain is not a usable request: the outcome is unknown, never a
// feasibility claim about a length the control cannot hold.
app.dispatch(must(app.labelled('NumberField','Required metres','onChange'),'the required length stays editable'),'40');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,false,'an out-of-domain length still established an outcome');
assert(/availability is unknown/.test(current.f_hire_hireSummary_reason),'an out-of-domain length is reported as unusable: '+current.f_hire_hireSummary_reason);
app.dispatch(app.labelled('NumberField','Required metres','onChange'),'3.5');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,true,'the restored requirement is undecidable');
assert.strictEqual(current.f_hire_choice_display,labelOf(SHORT[0]),'the restored requirement changed the selected basket');

// ---- a quote reply that reports the basket unavailable excludes it even when its items and stock fit.
app.dispatch(must(app.slot('Button','Load an unavailable quote','onClick'),'the Equipment calculation binds its quote control'),'1');
current=s();
assert.strictEqual(current.f_hire_hireFeasible_display,true,'a usable basket was reported unusable');
assert.strictEqual(current.f_hire_choice_display,labelOf(QUOTES[0]),'the unavailable quote was selected: '+current.f_hire_choice_display);
assert(new RegExp(labelOf(QUOTES[1])+': excluded, the quote reports the basket unavailable').test(current.f_hire_hireSummary_display),'the unavailable quote is not explained: '+current.f_hire_hireSummary_display);

// ---- a quote reply missing a field the comparison needs is unknown, never an exclusion.
app.dispatch(must(app.slot('Button','Load a quote without availability','onClick'),'the Equipment calculation binds its incomplete quote control'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,false,'a quote reply without available was decided');
assert(/availability is unknown/.test(current.f_hire_hireSummary_reason),'a missing quote available flag is reported as unusable: '+current.f_hire_hireSummary_reason);

// ---- stale provider evidence establishes no feasibility: the retained result stays displayed while its
// replies are retired, so no calculation and no outcome satisfies the request any more.
app.dispatch(must(app.slot('Button','Load rental catalogue','onClick'),'the Equipment calculation binds its provider load'),'1');
current=s();
assert.strictEqual(current.f_hire_hireFeasible_display,true,'the refreshed quote evidence is not usable');
app.dispatch(must(app.slot('Button','Expire hire quotes','onClick'),'the Equipment calculation binds the expiry transition'),'1');
current=s();
assert.strictEqual(current.f_hire_hireFeasible_ready,false,'expired quote evidence still established feasibility');
assert.strictEqual(current.f_hire_hireSummary_ready,false,'expired quote evidence still established an outcome');
assert(/Expired provider evidence/.test(current.f_hire_hireSummary_reason),'expired quote evidence kept no located stale reason: '+current.f_hire_hireSummary_reason);
assert.strictEqual(current.f_hire_hireCents_ready,false,'expired quote evidence still published a hire total');
assert.strictEqual(current.f_hire_depositCents_ready,false,'expired quote evidence still published a refundable deposit');

// ---- cleared records return the comparison to unknown, not to "unusable".
app.dispatch(must(app.slot('Button','Clear rental quotes','onClick'),'the Equipment calculation binds its clear control'),'1');
current=s();
assert.strictEqual(current.f_hire_hireSummary_ready,false,'cleared Equipment records stayed available');
assert(/availability is unknown/.test(current.f_hire_hireSummary_reason),'cleared Equipment records are reported as infeasible: '+current.f_hire_hireSummary_reason);
assert.strictEqual(current.f_hire_hireCents_ready,false,'cleared Equipment records published a hire total');
assert.strictEqual(current.f_hire_depositCents_ready,false,'cleared Equipment records published a refundable deposit');
assert(/the hire total is unknown/.test(current.f_hire_hireCents_reason),'the missing Equipment data reason claims infeasibility: '+current.f_hire_hireCents_reason);
assert(/the refundable deposit is unknown/.test(current.f_hire_depositCents_reason),'the missing deposit data reason claims infeasibility: '+current.f_hire_depositCents_reason);

assert.equal(await transport.close(),0);
console.log('constructive calculation items passed');
})().catch(error=>{transport.close().catch(()=>{});console.error(error);process.exit(1);});
