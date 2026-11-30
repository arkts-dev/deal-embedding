#!/usr/bin/env node
'use strict';
// Runtime items for the checked event slots and the two Session drivers beside the clock: the ordered
// clock-end and entry-added queues with the row or clock data captured at the event, the head-first
// admission that retains an event it did not admit, the reachability of the dispatched action through its
// issued carrier alone, the row-tap and scheduled-time routes raised from the identity their source
// recorded, and the independently scheduled expiry transition. Above all of it: every triggered operation
// dispatches its bound provider call through the emitted send/reply admission as an effect, so a clock end,
// an entry addition, a row tap and a scheduled time each invoke the provider once and settle ready, error for
// a refusal decided before the call left or a provider's own failure, or stale for a reply the admission
// refused after the call had left - including several actions raised by one entries list, a repeated tap of
// the row a list already captured and the midnight reading of a scheduled time. A direct route consumes its
// reading only when its operation record shows the admission, so a tap or a scheduled reading that arrived
// while an argument was unready is retried instead of dropped. The object under test is the pair the composer
// emitted and the production compiler admitted, driven through the production binding
// android/src/execution/UiSession.kt runs (`mountDealUi`), so nothing here asserts a parallel test-only
// driver.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const base=path.resolve(process.argv[2]),sources={};
function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}}
walk(base);
// The issued composition metadata the compiler carries into the admission manifest.
const manifest=JSON.parse(fs.readFileSync(path.join(base,'admission.json'),'utf8'));
const composition=manifest.composition;
const routes=composition.triggers;
const expiry=composition.expiry;
const drivers=composition.clockDrivers;
const readings=composition.readings;
const activation=composition.activation;
function route(operation){const found=routes.filter(entry=>entry&&entry.operation===operation);assert.strictEqual(found.length,1,'missing issued trigger route: '+operation);return found[0];}
assert(Array.isArray(routes)&&routes.length>0,'the compiled pair carries no issued trigger routes');
// One route per triggered operation, whatever trigger raises it: a clock end and an entry addition commit
// an ordered queue, a row tap and a scheduled time are raised from the issued source their part recorded.
const triggered=composition.operations.filter(operation=>typeof operation.trigger==='string'&&operation.trigger!=='');
const queued=triggered.filter(operation=>operation.trigger==='countdown_end'||operation.trigger==='entry_added');
assert.strictEqual(routes.length,triggered.length,'the issued trigger routes do not match the triggered operations');
assert(queued.length>0,'the pair under test lost its queued operations');
for(const operation of triggered){
  const issued=route(operation.id);
  assert(entryPlaceholder(issued),'a trigger route carries no operation identity: '+operation.id);
  if(operation.trigger==='countdown_end'||operation.trigger==='entry_added'){assert(typeof issued.queue==='string'&&issued.queue!=='','a queued trigger route names no issued queue: '+operation.id);}
  else{assert.strictEqual(issued.queue,'','a route that commits no queue named one: '+operation.id);assert(typeof issued.resource==='string'&&issued.resource!=='','a direct trigger route names no issued source: '+operation.id);}
}
function entryPlaceholder(entry){return entry&&typeof entry.operation==='string'&&entry.operation!=='';}
const done=route('done'),added=route('record'),tap=route('tap'),tap2=route('tap2'),later=route('later');
// How many issued operations one event of each kind raises: a clock completion that two actions name
// invokes both, so the call count is the issued route count and never a guess.
const groupSize=kind=>routes.filter(entry=>entry.event===kind).length;
for(const entry of [done,added,tap,tap2,later]){
  assert(entry.carrier.startsWith('trigger_'),'a trigger route names no issued dispatch carrier: '+entry.operation);
  assert(entry.action.startsWith('Trigger_'),'a trigger route names no issued dispatch action: '+entry.operation);
}
assert.strictEqual(done.event,'countdown_end','the countdown completion route is not the clock-end trigger');
assert.strictEqual(done.trigger,'focus','the countdown completion route names no issued clock');
assert.strictEqual(added.event,'entry_added','the entry addition route is not the entry-added trigger');
assert.strictEqual(added.trigger,'spend','the entry addition route names no issued collection');
assert.strictEqual(tap.event,'row_tap','the row tap route is not the row-tap trigger');
assert.strictEqual(tap.resource,'f_parts_rowEvent_tap','the row tap route observes no captured event identity');
// Two actions naming one entries list are two row-tap operations: each observes its own captured event
// identity, so neither can be left with an identity the list never recorded.
assert.strictEqual(tap2.event,'row_tap','the second row tap route is not the row-tap trigger');
assert.strictEqual(tap2.resource,'f_parts_rowEvent_tap2','the second row tap route observes no captured event identity');
// A direct route is confirmed against the operation record it dispatches: the lane consumes a reading only
// when that record's issued sequence advanced, so the route carries the names it reads beside its source.
for(const entry of [tap,tap2,later]){
  assert.strictEqual(entry.sequence,'sequence_'+entry.operation,'a direct trigger route names no issued sequence: '+entry.operation);
  assert.strictEqual(entry.status,'status_'+entry.operation,'a direct trigger route names no issued operation status: '+entry.operation);
}
assert.strictEqual(later.event,'time','the scheduled route is not the time trigger');
assert.strictEqual(later.resource,'f_parts_at','the scheduled route observes no issued time source');
assert(expiry&&typeof expiry==='object','the compiled pair carries no private expiry transition');
assert(expiry.action==='ExpireSession'&&expiry.carrier==='session_expiry','the expiry transition is not issued with its action and its carrier');
assert.strictEqual(expiry.deadlines.length,composition.operations.length,'the expiry driver does not observe every emitted operation deadline');
assert(Array.isArray(activation),'the compiled pair carries no issued activation routes');
// The emitted pair performs the provider call itself: the route admits, the dispatched action is an
// effect the packaged session starts, and the reply settles the same operation record. The markers are the
// composer's own source; the compiled module and the generated session augmentation are what ships.
const emitted=fs.readFileSync(path.join(base,'experience.js'),'utf8');
const augmentation=fs.readFileSync(path.join(base,'experience_entry.js'),'utf8');
for(const operation of triggered){
  assert(emitted.includes('effect_Trigger_'+operation.id),'a triggered operation dispatches no provider effect: '+operation.id);
  assert(emitted.includes('effectFailure_Trigger_'+operation.id),'a triggered operation reports no typed provider failure: '+operation.id);
  assert(emitted.includes('update_Settled_'+operation.id),'a triggered operation settles through no completion update: '+operation.id);
  assert(emitted.includes('admitOperation'),'a triggered operation admits no invocation: '+operation.id);
  assert(augmentation.includes('Trigger_'+operation.id),'a triggered action is wired into no checked session route: '+operation.id);
}

// The frozen capability contract the pair's operations were bound to: the host discloses exactly these
// functions and this module, so the emitted import resolves to the checked stub below.
// The frozen capability contract the pair's operations were bound to: the same shared fixture contract
// the cutover harness publishes, so the emitted import resolves through one checked definition.
const contract=require('./fixtures/provider-contract.js').factsContract;
const context=vm.createContext({sources,rendererContract:require('./fixtures/renderer-contract.js')(manifest.target),capabilities:[contract]});
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/protocol-host.js','utf8'),context);
vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/checkpoint.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/session.js'),'utf8'),context);
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/text-pattern.js','utf8'),context);
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/renderer-admission.js','utf8'),context);
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/ui-session.js','utf8'),context);
// The production binding resolves the carriers from the rendered tree by the issued identities, so the
// metadata the manifest carries is exactly what the Session schedules.
vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
globalThis.dealFactories=factories;
configureDealCapabilities(capabilities);
const loaded=dealLoad(factories,'experience_entry.js','experience.js');
globalThis.entry=loaded.entry;globalThis.rt=loaded.rt;globalThis.checkpointSchema=loaded.checkpointSchema;globalThis.app=loaded.app;
globalThis.mountWith=function(persisted){
  mountDealUi(factories,'experience_entry.js',persisted,'experience.js',null,${JSON.stringify(drivers)},${JSON.stringify(readings)},${JSON.stringify(routes)},${JSON.stringify(activation)},${JSON.stringify(expiry)});
  return dealUi;
};
mountWith(null);`,context);
// The host publishes the Session facts compiled admission reads: the lifetime, the granted module and its
// classification, a trusted clock and the admission instant. An unconfigured host answers the fail-closed
// default, which admits nothing, so the lane configures the same facts the packaged binding publishes.
const hostFacts=(now,relativeMs,period)=>`configureDealSession(${JSON.stringify({lifetime:'session-a',epochs:{'demo/facts':1},granted:['demo/facts'],classification:{'demo/facts/write':'read'},confirmation:{},origin:'supplied',requestAuthorizes:false,requestTarget:'',requestArguments:'',clockTrusted:true,period:period===undefined?0:period,now:now,expiry:relativeMs===null?{}:{'demo/facts/write':{relativeMs:relativeMs}}})})`;
vm.runInContext(hostFacts(1000,null),context);
const checkpointState=()=>vm.runInContext("createDealUiCheckpoint(rt,checkpointSchema,entry.bridgeSchemaDigest.$f()).decode(JSON.parse(dealUi.checkpoint()),entry.bridgeInitialState.$sig.substring(4))",context);
const tree=()=>JSON.parse(vm.runInContext('dealUi.snapshot()',context)).tree;
const propsOf=node=>Object.fromEntries(node.props.map(prop=>[prop.name,prop]));
function find(node,match){const found=match(node);if(found!==undefined)return found;for(const child of node.children||[]){const nested=find(child,match);if(nested!==undefined)return nested;}return undefined;}
function button(label){const found=find(tree(),node=>{if(node.component.split('.').pop()!=='Button')return undefined;const all=propsOf(node);if(all.text===undefined||all.text.stringValue!==label)return undefined;return {slot:all.onClick.actionSlot,value:all.value.numberValue,enabled:all.enabled.booleanValue};});assert(found!==undefined,'missing Button: '+label);assert(Number.isInteger(found.slot),'Button binds no click: '+label);return found;}
function textField(label){const found=find(tree(),node=>{if(node.component.split('.').pop()!=='TextField')return undefined;const all=propsOf(node);if(all.label===undefined||all.label.stringValue!==label)return undefined;return {slot:all.onChange.actionSlot,value:all.value.stringValue};});assert(found!==undefined,'missing TextField: '+label);return found;}
function numberField(label){const found=find(tree(),node=>{const all=propsOf(node);if(all.label===undefined||all.label.stringValue!==label)return undefined;if(all.onChange===undefined||all.onChange.kind!=='action')return undefined;const value=all.value;return {slot:all.onChange.actionSlot,value:value===undefined?0:(value.numberValue!==undefined?value.numberValue:value.stringValue)};});assert(found!==undefined,'missing numeric control: '+label);return found;}
function rowTap(){const found=find(tree(),node=>{if(node.component.split('.').pop()!=='ListItem')return undefined;const all=propsOf(node);if(all.onTap===undefined||all.onTap.kind!=='action')return undefined;return {slot:all.onTap.actionSlot,value:all.eventValue.numberValue};});assert(found!==undefined,'missing tappable row');return found;}
function ticker(id){const found=find(tree(),node=>{if(node.component.split('.').pop()!=='Ticker')return undefined;const all=propsOf(node);if(all.id===undefined||all.id.stringValue!==id)return undefined;assert.strictEqual(all.running.booleanValue,false,'a private driver carrier never runs from a renderer event: '+id);return all.onTick.actionSlot;});assert(Number.isInteger(found),'missing issued driver slot: '+id);return found;}
function dispatch(slot,payload){vm.runInContext(`dealUi.dispatch(${slot},${JSON.stringify(payload)})`,context);}
const wall0=1700000000000;
const wallOf=monotone=>wall0+monotone;
function pump(monotone,wall,checkPress){vm.runInContext(`dealClockPump(${monotone},${wall===undefined?wallOf(monotone):wall},${checkPress===true})`,context);}
function press(label,monotone){const control=button(label);dispatch(control.slot,String(control.value));pump(monotone,wallOf(monotone),true);return control;}
// The stubbed adapter answers every dispatched capability request and records what the emitted effect
// actually asked for, so the assertions compare the call with the issued contract rather than with itself.
const provider={calls:[],fail:false,value:7};
function answer(request){
  provider.calls.push(request.module+'.'+request.function);
  if(provider.fail)return {id:request.id,ok:false,error:{code:'PROVIDER_REFUSED',message:'The record was refused'}};
  return {id:request.id,ok:true,value:provider.value};
}
// A dispatched provider call is an asynchronous effect: the host lane answers the request and the reply
// settles the operation before the next reading.
async function settle(){
  for(let turn=0;turn<40;turn++){
    await new Promise(resolve=>setImmediate(resolve));
    const requests=JSON.parse(vm.runInContext('dealCapabilities.take()',context));
    if(requests.length>0){context.replies=requests.map(answer);vm.runInContext('dealCapabilities.deliver(replies)',context);}
  }
}
async function triggers(){vm.runInContext('dealTriggers()',context);await settle();}
function expire(monotone){vm.runInContext(`dealExpire(${monotone})`,context);}
// The produced Session version: the monotone business revision of the mounted Session, not a rerender.
function version(){return JSON.parse(vm.runInContext('dealUi.snapshot()',context)).version;}

(async()=>{
// Every checked event slot keeps its dispatched action reachable through its own issued carrier: the
// carrier exists in the rendered tree, it is the only action binding of that action, and it never runs
// from a renderer event.
const doneSlot=ticker(done.carrier),addedSlot=ticker(added.carrier);
ticker(tap.carrier);ticker(later.carrier);
let carrierBindings=0;
(function visit(node){for(const prop of node.props){if(prop.kind==='action'&&prop.actionSlot===doneSlot)carrierBindings++;}for(const child of node.children)visit(child);})(tree());
assert.strictEqual(carrierBindings,1,'the trigger action is bound by more than its issued carrier');
// The queues the routes name are declared authoritative state and start empty.
let current=checkpointState();
assert(Array.isArray(current[done.queue])&&current[done.queue].length===0,'the clock-end queue is not an initialised empty queue');
assert(Array.isArray(current[added.queue])&&current[added.queue].length===0,'the entry-added queue is not an initialised empty queue');

// A countdown completion commits one ordered event with the clock data captured at that completion. The
// dispatch below is the renderer's press; the completion itself is driven only by the Session's clock
// driver, which is the lane android/src/execution/UiSession.kt schedules.
press('Start',1000);
pump(61000);
current=checkpointState();
assert.strictEqual(current.f_parts_triggered_focus,1,'the countdown completion was not recorded');
assert.strictEqual(current[done.queue].length,1,'a countdown completion committed no trigger event');
assert.strictEqual(current[done.queue][0].event,1,'the committed clock-end event carries no captured event identity');
assert.strictEqual(current[done.queue][0].at,60000,'the committed clock-end event carries no captured clock reading');

// Admission consumes the head, records the captured invocation and dispatches the bound provider call:
// the event leaves the queue only because it was admitted and the call it admitted really ran.
const beforeCalls=provider.calls.length;
await triggers();
current=checkpointState();
assert.strictEqual(current[done.queue].length,0,'the admitted clock-end event was retained');
assert.strictEqual(current.sequence_done,1,'the admitted clock-end invocation recorded no captured identity');
assert.strictEqual(current.phase_done,'countdown_end','the admitted clock-end invocation recorded another trigger phase');
assert.strictEqual(current.status_done,'ready','the admitted clock-end invocation did not reach its admitted status');
assert.strictEqual(provider.calls.length,beforeCalls+groupSize('countdown_end'),'the admitted clock-end invocation invoked no provider operation');
assert.strictEqual(provider.calls[provider.calls.length-1],'demo/facts.write','the clock-end invocation called another target');
assert.strictEqual(current.resultCode_done,'','a successful clock-end invocation published an error');

// Two completions before any admission are retained in the order they were committed. Admission consumes
// the head only: an event identity that is not the head consumes nothing, and the two events are then
// admitted one after the other in commit order.
press('Reset',62000);
press('Start',63000);
pump(123000);
press('Reset',124000);
press('Start',125000);
pump(185000);
current=checkpointState();
assert.strictEqual(current.f_parts_triggered_focus,3,'the second and third countdown completions were not recorded');
assert.deepEqual(current[done.queue].map(event=>event.event),[2,3],'the clock-end queue did not retain its events in commit order');
const admittedBefore=current.sequence_done;
dispatch(doneSlot,'3');
await settle();
current=checkpointState();
assert.deepEqual(current[done.queue].map(event=>event.event),[2,3],'an event that is not the head was consumed');
assert.strictEqual(current.sequence_done,admittedBefore,'an event that is not the head recorded an invocation');
await triggers();
current=checkpointState();
assert.deepEqual(current[done.queue].map(event=>event.event),[3],'the head admission did not consume exactly one clock-end event');
assert.strictEqual(current.sequence_done,2,'the first retained clock-end event recorded another identity');
await triggers();
current=checkpointState();
assert.strictEqual(current[done.queue].length,0,'the retained clock-end event was never consumed');
assert.strictEqual(current.sequence_done,3,'the second retained clock-end event recorded another identity');
assert.strictEqual(current.status_done,'ready','the retained clock-end invocation settled nothing');

// An event the operation cannot admit is retained: the same guard that suppresses a queued duplicate
// leaves the unadmitted event at the head instead of dropping it, and a later tick consumes it once the
// operation is ready again.
dispatch(textField('Value').slot,'not a number');
press('Reset',186000);
press('Start',187000);
pump(247000);
current=checkpointState();
assert.strictEqual(current[done.queue].length,1,'a completion with an unready operation committed no event');
assert.strictEqual(current.f_parts_value_ready,false,'the invalid draft left the argument ready');
const retainedIdentity=current[done.queue][0].event;
const retainedSequence=current.sequence_done;
await triggers();
current=checkpointState();
assert.strictEqual(current[done.queue].length,1,'an event the operation did not admit was consumed');
assert.strictEqual(current.sequence_done,retainedSequence,'an unadmitted event changed the recorded invocation');
// The refused head is dispatched once per business state, never once per lane tick: repeating the tick
// while the state that refused it is unchanged commits no revision at all.
const refusedVersion=version();
await triggers();
await triggers();
assert.strictEqual(version(),refusedVersion,'a driver tick re-dispatched a refused head and committed an unchanged business revision');
dispatch(textField('Value').slot,'2');
await triggers();
current=checkpointState();
assert.strictEqual(current[done.queue].length,0,'the retained event was not consumed once the operation was ready');
assert.strictEqual(current.sequence_done,retainedIdentity,'the retained event was not admitted at its captured identity');

// An entry addition commits one ordered event with the captured row identity and the issued numeric row
// value, and its admission consumes that head and invokes the provider once.
const add=button('Add');
dispatch(add.slot,String(add.value));
current=checkpointState();
assert.strictEqual(current[added.queue].length,1,'an entry addition committed no trigger event');
assert.strictEqual(current[added.queue][0].key,'k1','the committed entry-added event carries no captured row identity');
assert.strictEqual(current[added.queue][0].event,1,'the committed entry-added event carries no issued row value');
const addedCalls=provider.calls.length;
await triggers();
current=checkpointState();
assert.strictEqual(current[added.queue].length,0,'the admitted entry-added event was retained');
assert.strictEqual(current.sequence_record,1,'the admitted entry-added invocation recorded no captured row identity');
assert.strictEqual(current.phase_record,'entry_added','the admitted entry-added invocation recorded another trigger phase');
assert.strictEqual(current.status_record,'ready','the admitted entry-added invocation settled nothing');
assert.strictEqual(provider.calls.length,addedCalls+groupSize('entry_added'),'the admitted entry-added invocation invoked no provider operation');

// A row tap is raised from the capture counter the list advanced for that tap, and every action that
// names that list is raised from its own captured event identity: one tap over a list two row_tap
// operations name records both events and invokes both providers once, exactly as a queued event does.
const tappedCalls=provider.calls.length;
const row=rowTap();
dispatch(row.slot,String(row.value));
await settle();
current=checkpointState();
assert.strictEqual(current.f_parts_rowEvent_tap,1,'the row tap recorded no captured event identity');
assert.strictEqual(current.f_parts_rowEvent_tap2,1,'the second row tap over the same list recorded no captured event identity');
assert.strictEqual(current.status_tap,'idle','a row tap admitted an invocation before the lane observed it');
assert.strictEqual(current.status_tap2,'idle','the second row tap admitted an invocation before the lane observed it');
// A dispatch for a row the list never recorded is not that row's tap: the route admits nothing.
dispatch(ticker(tap.carrier),'2');
await settle();
assert.strictEqual(checkpointState().sequence_tap,0,'a row the list never recorded admitted an invocation');
await triggers();
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_tap,1,'the row tap admitted no invocation');
assert.strictEqual(current.phase_tap,'row_tap','the row tap admitted another trigger phase');
assert.strictEqual(current.status_tap,'ready','the admitted row tap settled nothing');
assert.strictEqual(current.sequence_tap2,1,'the second row tap admitted no invocation');
assert.strictEqual(current.phase_tap2,'row_tap','the second row tap admitted another trigger phase');
assert.strictEqual(current.status_tap2,'ready','the admitted second row tap settled nothing');
assert.strictEqual(provider.calls.length,tappedCalls+groupSize('row_tap'),'the admitted row tap invoked no provider operation');

// A tap of the row that is already captured is a new event, not a repeated reading: the undo control
// restores the tapped row with its key, and the next tap of that same row advances the capture counter the
// lane observes instead of re-committing a value it already recorded, so the operation is invoked again.
const undoControl=button('Undo');
dispatch(undoControl.slot,String(undoControl.value));
await triggers();
const repeatRow=rowTap();
dispatch(repeatRow.slot,String(repeatRow.value));
await settle();
current=checkpointState();
assert.strictEqual(current.f_parts_rowKey_tap,'k1','the repeated tap named another row');
assert.strictEqual(current.f_parts_rowEvent_tap,2,'a repeated tap of the captured row recorded no new event identity');
assert.strictEqual(current.sequence_tap,1,'the repeated tap admitted an invocation before the lane observed it');
const repeatCalls=provider.calls.length;
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_tap,2,'a repeated tap of the captured row admitted no invocation');
assert.strictEqual(current.phase_tap,'row_tap','the repeated row tap admitted another trigger phase');
assert.strictEqual(current.status_tap,'ready','the admitted repeated row tap settled nothing');
assert.strictEqual(current.sequence_tap2,2,'the second row tap operation missed the repeated tap');
assert.strictEqual(provider.calls.length,repeatCalls+groupSize('row_tap'),'the admitted repeated row tap invoked no provider operation');

// A tap the operation could not admit is retained, not consumed: the reading raised while an argument was
// transiently unready is dispatched again once that argument is repaired, instead of being recorded as
// observed and never raised again.
const addRow=button('Add');
dispatch(addRow.slot,String(addRow.value));
await triggers();
const refusedCalls=provider.calls.length;
dispatch(textField('Value').slot,'not a number');
current=checkpointState();
assert.strictEqual(current.f_parts_value_ready,false,'the invalid draft left the argument ready');
const refusedRow=rowTap();
dispatch(refusedRow.slot,String(refusedRow.value));
await settle();
current=checkpointState();
assert.strictEqual(current.f_parts_rowEvent_tap,3,'the refused tap recorded no event identity');
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_tap,2,'a tap with an unready argument admitted an invocation');
assert.strictEqual(provider.calls.length,refusedCalls,'a tap with an unready argument invoked the provider');
dispatch(textField('Value').slot,'2');
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_tap,3,'the retained row tap was never admitted after its argument was repaired');
assert.strictEqual(current.phase_tap,'row_tap','the retained row tap admitted another trigger phase');
assert.strictEqual(current.status_tap,'ready','the admitted retained row tap settled nothing');
assert.strictEqual(current.resultCode_tap,'','the admitted retained row tap published an error');
assert.strictEqual(provider.calls.length,refusedCalls+groupSize('row_tap'),'the admitted retained row tap invoked no provider operation');

// A scheduled time is raised from the issued time source the composition emitted.
const laterCalls=provider.calls.length;
const at=numberField('At');
dispatch(at.slot,String(at.value===600?615:615));
await settle();
current=checkpointState();
assert.strictEqual(current.f_parts_at,615,'the scheduled time source did not take the edited reading');
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_later,1,'the scheduled time admitted no invocation');
assert.strictEqual(current.phase_later,'time','the scheduled time admitted another trigger phase');
assert.strictEqual(current.status_later,'ready','the admitted scheduled time settled nothing');
assert.strictEqual(provider.calls.length,laterCalls+groupSize('time'),'the admitted scheduled time invoked no provider operation');
// A minute the issued time source does not validate to is not a schedule: the route admits nothing.
const inventedCalls=provider.calls.length;
dispatch(ticker(later.carrier),'599');
await settle();
current=checkpointState();
assert.strictEqual(current.sequence_later,1,'an invented schedule admitted an invocation');
assert.strictEqual(provider.calls.length,inventedCalls,'an invented schedule invoked the provider');

// The issued time domain is minute-of-day and starts at 0: midnight is a valid scheduled reading, not
// the absence of an event, so the route admits it exactly as it admits any later minute.
const midnightCalls=provider.calls.length;
dispatch(at.slot,'0');
await settle();
current=checkpointState();
assert.strictEqual(current.f_parts_at,0,'the scheduled time source did not take the midnight reading');
await triggers();
current=checkpointState();
assert.strictEqual(current.sequence_later,2,'the midnight schedule admitted no invocation');
assert.strictEqual(current.phase_later,'time','the midnight schedule admitted another trigger phase');
assert.strictEqual(current.status_later,'ready','the admitted midnight schedule settled nothing');
assert.strictEqual(provider.calls.length,midnightCalls+groupSize('time'),'the admitted midnight schedule invoked no provider operation');

// A provider that refuses is a typed failure of that invocation: the operation settles as an error with
// the located reason the host reported, and the event it was raised from is not silently reported as a
// successful call.
provider.fail=true;
press('Reset',248000);
press('Start',249000);
pump(310000);
await triggers();
current=checkpointState();
assert.strictEqual(current.status_done,'error','a refused clock-end invocation did not settle as an error');
assert.strictEqual(current.resultCode_done,'PROVIDER_FAILURE','a refused invocation published no classified reason');
assert.strictEqual(current.resultMessage_done,'The record was refused','a refused invocation lost the host message');
provider.fail=false;

// Progress while detached: the authoritative clock advances and its completion is admitted with no
// renderer event at all. Only the Session's clock and trigger drivers run from here, so a completion that
// needed a renderer acknowledgement or a published version would not happen.
press('Reset',311000);
press('Start',312000);
const detachedStart=checkpointState();
pump(460000);
await triggers();
const detached=checkpointState();
assert(detached.f_parts_elapsed_focus>=60000,'a detached tick did not advance the authoritative clock');
assert(detached.f_parts_triggered_focus>detachedStart.f_parts_triggered_focus,'a detached completion recorded no trigger event');
assert.strictEqual(detached[done.queue].length,0,'a detached completion was not admitted from its queue');
assert.strictEqual(detached.status_done,'ready','a detached completion dispatched no provider call');

// The expiry transition is the Session's own scheduled entry, not a by-product of next/published polling.
// The deadline it commits belongs to a real admission: the clock-end route records the window the host
// published for the target the operation invokes, at the admission instant the host published for that
// transition. Nothing here writes the authoritative instant itself.
const clockEnd=composition.operations.filter(entry=>entry&&entry.id===done.operation)[0];
assert(clockEnd&&typeof clockEnd.module==='string'&&typeof clockEnd.function==='string','the clock-end operation names no provider target');
function sessionFacts(now,relativeMs,period){
  vm.runInContext(hostFacts(now,relativeMs,period),context);
}
// One completion raised and admitted by the Session lane alone, at a reading the host published with a
// window for the operation's own target.
sessionFacts(470000,20000);
press('Reset',471000);
press('Start',472000);
pump(533000);
sessionFacts(534000,20000);
await triggers();
const recorded=checkpointState();
assert.strictEqual(recorded.expires_done,554000,'the admitted invocation recorded no deadline from the published window');
assert.strictEqual(recorded.expired_done,false,'the admission expired the invocation it recorded');
const deadline=recorded.expires_done;
// An open deadline is not work: a reading behind it commits nothing, so the lane produces no business
// revision while it waits.
const open=version();
expire(deadline-1);
assert.strictEqual(version(),open,'the expiry driver committed a revision before its deadline');
assert.strictEqual(checkpointState().expired_done,false,'the expiry driver expired an operation before its deadline');
// A retry admits at the window published for it and replaces the deadline of the invocation it replaces.
sessionFacts(560000,null);
press('Reset',561000);
press('Start',562000);
pump(623000);
sessionFacts(624000,null);
await triggers();
const retried=checkpointState();
assert.strictEqual(retried.expires_done,0,'an admission with no published window kept the deadline of the previous invocation');
assert.strictEqual(retried.expired_done,false,'an explicit retry was refused by the deadline of the invocation it replaced');
// A cold reopen keeps the recorded deadline and the expiry it decides: the restored invocation expires at
// its own reading, and no later reading re-trusts it.
sessionFacts(660000,20000);
press('Reset',661000);
press('Start',662000);
pump(723000);
sessionFacts(724000,20000);
await triggers();
assert.strictEqual(checkpointState().expires_done,744000,'the re-admitted invocation recorded no deadline');
const checkpoint=JSON.parse(vm.runInContext('persistDealUi()',context));
vm.runInContext(`mountWith(${JSON.stringify(checkpoint)})`,context);
assert.strictEqual(checkpointState().expires_done,744000,'the restored record lost its recorded deadline');
// A restored deadline is a monotone reading the prior process took: the current clock cannot decide it,
// so it restores expired instead of re-trusting evidence a device restart made undecidable.
assert.strictEqual(checkpointState().expired_done,true,'a restored relative deadline was trusted again');
expire(743999);
assert.strictEqual(checkpointState().expired_done,true,'a reading before a restored deadline re-trusted it');
expire(744000);
const expired=checkpointState();
assert.strictEqual(expired.expired_done,true,'the expiry driver did not commit the recorded deadline at its reading');
const currentness=vm.runInContext(`(()=>{const codec=createDealUiCheckpoint(rt,checkpointSchema,entry.bridgeSchemaDigest.$f());const live=codec.decode(JSON.parse(dealUi.checkpoint()),entry.bridgeInitialState.$sig.substring(4));return app.invocationCurrent.$f(live,'done',live.sequence_done,'countdown_end',live.revision_done);})()`,context);
assert.strictEqual(currentness,false,'an expired operation is still current');
const settled=version();
expire(745000);
assert.strictEqual(checkpointState().expired_done,true,'a later reading re-trusted an expired operation');
assert.strictEqual(version(),settled,'an expired deadline kept producing business revisions');
// A Session suspend and resume start a new clock period: the expiry driver dispatches its transition for
// a recorded relative window carried into another period even while the reading is still behind the
// deadline, and the compiled transition retires that evidence before the next recompute publishes.
vm.runInContext('mountWith(null)',context);
sessionFacts(410000,20000,0);
press('Reset',411000);
press('Start',412000);
pump(473000);
sessionFacts(474000,20000,0);
await triggers();
const resumedWindow=checkpointState();
assert.strictEqual(resumedWindow.expires_done,494000,'the resumed scenario recorded no deadline');
assert.strictEqual(resumedWindow.period_done,0,'the admitted invocation recorded no Session clock period');
assert.strictEqual(resumedWindow.expired_done,false,'the admitted invocation started expired');
const beforeResume=version();
sessionFacts(490000,20000,1);
expire(490000);
const resumed=checkpointState();
assert.strictEqual(resumed.expired_done,true,'a recorded relative window from another Session period stayed operational');
assert.notStrictEqual(version(),beforeResume,'the resume expiry committed no business revision');

// A reply the reply admission refuses is not the provider's own failure. The call already left the lane, so
// a permission epoch that moved while it was in flight leaves its external result undecided: the operation
// settles stale with the located reason and publishes no result, never the definite error an explicit retry
// would replay as a second external mutation.
sessionFacts(530000,null);
press('Reset',531000);
press('Start',532000);
pump(593000);
vm.runInContext('dealTriggers()',context);
let inFlight=[];
for(let turn=0;turn<40&&inFlight.length===0;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  inFlight=JSON.parse(vm.runInContext('dealCapabilities.take()',context));
}
assert.strictEqual(inFlight.length,groupSize('countdown_end'),'the admitted clock-end invocations issued no call each: '+JSON.stringify(inFlight));
vm.runInContext("configureDealSession({lifetime:'session-a',epochs:{'demo/facts':2},granted:['demo/facts'],classification:{'demo/facts/write':'read'},confirmation:{},origin:'supplied',requestAuthorizes:false,requestTarget:'',requestArguments:'',clockTrusted:true,period:0,now:593000,expiry:{}})",context);
context.replies=inFlight.map(answer);
vm.runInContext('dealCapabilities.deliver(replies)',context);
await settle();
current=checkpointState();
for(const operation of routes.filter(entry=>entry.event==='countdown_end')){
  assert.strictEqual(current['status_'+operation.operation],'stale','a refused reply settled outside the stale classification: '+operation.operation+' '+JSON.stringify({status:current['status_'+operation.operation],code:current['resultCode_'+operation.operation]}));
  assert.strictEqual(current['resultCode_'+operation.operation],'REVOKED','a refused reply lost its located reason: '+operation.operation+' '+String(current['resultCode_'+operation.operation]));
}
assert.strictEqual(provider.calls.length>0,true,'a refused reply never reached the provider');
vm.runInContext(hostFacts(593100,null),context);

console.log('trigger driver: issued carriers reachable, ordered clock-end and entry-added queues with captured data, head-first admission, retention of an unadmitted event and of an unadmitted direct reading, row-tap and scheduled-time routes including two row taps over one list, a repeated tap of the captured row and the midnight reading, the dispatched provider call settling ready, error for a definite refusal and stale for a refused reply, on-work driver dispatch, detached progress and the recorded, independently scheduled expiry transition passed');
})().catch(error=>{console.error(error);process.exit(1);});
