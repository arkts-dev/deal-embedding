#!/usr/bin/env node
'use strict';
// Deterministic journey gate: the exact unchanged acceptance request objects drive fresh production
// generation, composition, admission, mount, reads, edits, invalidation, explicit refresh and cold
// reopen. Only host inference and provider replies are deterministic fixtures.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const {journeyContracts}=require('./fixtures/provider-contract.js');
const dealUi=process.env.DEAL_UI_ROOT||'dependencies/deal-ui';
const raw=fs.readFileSync('tests/scenarios/requests.json');
assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'6bbfb3a85900da95ece4ff72a75d7ff80f1306bc6714eaf5e5416aa558e3cc96','the unchanged scenario request bytes changed');
const requests=JSON.parse(raw);assert.deepEqual(requests.map(item=>item.name),['budget','departure','food','equipment']);
function open(name,contracts,restore=null){
  const base=path.resolve('build/v08-cutover/emitted/journey-'+name+'/js'),sources={};
  (function walk(dir){for(const n of fs.readdirSync(dir)){const f=path.join(dir,n);if(fs.statSync(f).isDirectory())walk(f);else if(n.endsWith('.js'))sources[path.relative(base,f)]=fs.readFileSync(f,'utf8');}})(base);
  const context=vm.createContext({sources});
  vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
  vm.runInContext('configureDealCapabilities('+JSON.stringify(contracts)+')',context);
  const classes={};
  for(const c of contracts)for(const f of c.functions)classes[c.module+'/'+f.name]='read';
  vm.runInContext("configureDealSession({lifetime:'session-1',epochs:{"+contracts.map(c=>JSON.stringify(c.module)+':4').join(',')+"},granted:"+JSON.stringify(contracts.map(c=>c.module))+",classification:"+JSON.stringify(classes)+",confirmation:{},clockTrusted:true,now:1000,expiry:{}});",context);
  vm.runInContext(fs.readFileSync(path.join(dealUi,'runtime-js/checkpoint.js'),'utf8'),context);
  vm.runInContext(fs.readFileSync(path.join(dealUi,'runtime-js/session.js'),'utf8'),context);
  context.__scheduleEffect=(run,deliver,fail,exit)=>{Promise.resolve().then(run).then(r=>deliver(r)).catch(e=>fail(e)).finally(()=>exit());};
  context.__restored=restore;
  vm.runInContext("const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));const {entry,rt,checkpointSchema}=dealLoad(factories,'experience_entry.js');const session=createDealUiSession(entry,rt,__restored,__scheduleEffect,checkpointSchema);globalThis.__session=session;globalThis.__rt=rt;globalThis.__checkpointSchema=checkpointSchema;globalThis.__entry=entry;",context);
  const tree=()=>JSON.parse(vm.runInContext('__session.snapshot()',context)).tree;
  const state=()=>vm.runInContext('createDealUiCheckpoint(__rt,__checkpointSchema,__entry.bridgeSchemaDigest.$f()).decode(JSON.parse(__session.checkpoint()),__entry.bridgeInitialState.$sig.substring(4))',context);
  const take=()=>JSON.parse(vm.runInContext('dealCapabilities.take()',context));
  const dispatch=(slot,value)=>vm.runInContext('__session.dispatch('+slot+','+JSON.stringify(value)+')',context);
  const checkpoint=()=>JSON.parse(vm.runInContext('__session.checkpoint()',context));
  return {context,tree,state,take,dispatch,checkpoint};
}
const tick=()=>new Promise(r=>setImmediate(r));
const quiet=async(runtime)=>{for(let i=0;i<20;i++)await tick();assert.equal(runtime.take().length,0,'an unexpected provider call was pending');};
const props=node=>Object.fromEntries(node.props.map(p=>[p.name,p]));
function walk(node,visit){visit(node);for(const child of node.children||[])walk(child,visit);}
function control(runtime,component,label){let found;walk(runtime.tree(),node=>{if(node.component.split('.').pop()!==component)return;const p=props(node);if(component==='Button'?p.text.stringValue===label:p.label.stringValue===label)found={slot:(p.onClick||p.onChange).actionSlot,value:p.value?p.value.numberValue:undefined};});assert(found,'missing '+component+' '+label);return found;}
function texts(runtime){const out=[];walk(runtime.tree(),node=>{if(node.component.split('.').pop()==='Text')out.push(props(node).text.stringValue);});return out;}
function numbers(runtime){const out=[];walk(runtime.tree(),node=>{if(node.component.split('.').pop()==='NumberText')out.push(props(node).value.numberValue);});return out;}
async function pump(runtime,handler){
  let calls=[];
  for(let round=0;round<30;round++){
    await tick();
    const pending=runtime.take();
    if(!pending.length){const again=await (async()=>{await tick();return runtime.take();})();if(!again.length)break;runtime.context.replies=again.map(r=>({id:r.id,ok:true,value:handler(r)}));vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);again.forEach(r=>calls.push(r));continue;}
    runtime.context.replies=pending.map(r=>({id:r.id,ok:true,value:handler(r)}));vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);pending.forEach(r=>calls.push(r));
  }
  await quiet(runtime);return calls;
}
function edit(runtime,label,value){const c=control(runtime,'NumberField',label);runtime.dispatch(c.slot,String(value));}
(async()=>{
  const budget=open('budget',[]);
  let s=budget.state();
  assert.equal(s.f_whole_committed,19750);assert.equal(s.f_whole_approved,18000);assert.equal(s.f_whole_difference_display,1750);assert.deepEqual(texts(budget),['Over']);
  edit(budget,'Committed',17000);s=budget.state();assert.equal(s.f_whole_difference_display,-1000);assert(texts(budget).includes('Under'));
  edit(budget,'Committed',18000);assert(texts(budget).includes('Equal'));
  edit(budget,'Committed',19750);assert(texts(budget).includes('Over'));
  edit(budget,'Approved',20000);s=budget.state();assert.equal(s.f_whole_difference_display,-250);assert(texts(budget).includes('Under'));
  edit(budget,'Approved',18000);
  edit(budget,'Committed','1.5');s=budget.state();assert.equal(s.f_whole_invalid,true);assert.deepEqual(numbers(budget),[]);assert(!texts(budget).some(t=>['Over','Under','Equal'].includes(t)));
  edit(budget,'Committed',19750);s=budget.state();assert.equal(s.f_whole_invalid,false);assert.deepEqual(numbers(budget),[1750]);assert(texts(budget).includes('Over'));
  const budgetSaved=budget.checkpoint();const budgetReopened=open('budget',[],budgetSaved);
  const br=budgetReopened.state();assert.equal(br.f_whole_committed,19750);assert.equal(br.f_whole_approved,18000);assert.equal(br.f_whole_difference_display,1750);assert(texts(budgetReopened).includes('Over'));

  const departure=open('departure',[journeyContracts.departure]);
  let calls=await pump(departure,()=>29);assert.equal(calls.length,0);assert(texts(departure).includes('Travel estimate not loaded'));
  assert.deepEqual(numbers(departure),[]);
  let load=control(departure,'Button','Load travel estimate');departure.dispatch(load.slot,'0');
  calls=await pump(departure,r=>{assert.equal(r.module,'host/trip');assert.equal(r.function,'estimate');return 5+2*Number(r.args[0]);});
  assert.equal(calls.length,1);assert.deepEqual(calls[0].args,[12]);
  s=departure.state();assert.equal(s.f_whole_loaded,true);assert.equal(s.f_whole_travel,29);assert.equal(s.f_whole_departure_display,916);assert.equal(s.f_whole_nextInspection_display,906);
  edit(departure,'Start',970);s=departure.state();assert.equal(s.f_whole_departure_display,926);assert.equal(departure.take().length,0);
  edit(departure,'Unloading',20);s=departure.state();assert.equal(s.f_whole_departure_display,921);assert.equal(s.f_whole_nextInspection_display,911);
  edit(departure,'Inspection',12);s=departure.state();assert.equal(s.f_whole_nextInspection_display,909);
  edit(departure,'Distance',20);s=departure.state();assert.equal(s.f_whole_loaded,false);assert.deepEqual(numbers(departure),[]);
  load=control(departure,'Button','Load travel estimate');departure.dispatch(load.slot,'0');
  calls=await pump(departure,r=>5+2*Number(r.args[0]));assert.equal(calls.length,1);assert.deepEqual(calls[0].args,[20]);
  s=departure.state();assert.equal(s.f_whole_departure_display,905);assert.equal(s.f_whole_nextInspection_display,893);
  edit(departure,'Distance',-1);s=departure.state();assert.equal(s.f_whole_invalid,true);assert.deepEqual(numbers(departure),[]);
  edit(departure,'Distance',20);load=control(departure,'Button','Load travel estimate');departure.dispatch(load.slot,'0');calls=await pump(departure,r=>5+2*Number(r.args[0]));assert.equal(calls.length,1);
  const departureSaved=departure.checkpoint();const departureReopened=open('departure',[journeyContracts.departure],departureSaved);
  const dr=departureReopened.state();assert.equal(dr.f_whole_departure_display,905);assert.equal(dr.f_whole_nextInspection_display,893);assert.equal(departureReopened.take().length,0);

  const food=open('food',[journeyContracts.food]);
  let menu=control(food,'Button','Load menu');food.dispatch(menu.slot,'0');
  calls=await pump(food,r=>{assert.equal(r.function,'menu');return [{id:'vegan',cents:1000,vegan:true},{id:'regular',cents:800,vegan:false}];});
  assert.equal(calls.length,1);
  let windows=control(food,'Button','Load windows');food.dispatch(windows.slot,'0');
  calls=await pump(food,r=>{assert.equal(r.function,'delivery');assert.deepEqual(r.args,['18:30']);return [{id:'w1',from:'18:00',until:'18:20',meetsRequirement:true,deliveryCents:500}];});
  assert.equal(calls.length,1);s=food.state();assert.equal(s.f_whole_total,5700);assert.equal(s.f_whole_feasible,true);assert.deepEqual(numbers(food),[5700]);assert(texts(food).includes('feasible'));
  edit(food,'Budget cents',5000);s=food.state();assert.equal(s.f_whole_feasible,false);assert(texts(food).includes('infeasible'));
  edit(food,'Budget cents',8000);assert(texts(food).includes('feasible'));
  edit(food,'Pizzas',3);s=food.state();assert.equal(s.f_whole_total,3300);assert.deepEqual(numbers(food),[3300]);
  edit(food,'Budget cents',-1);s=food.state();assert.equal(s.f_whole_invalid,true);assert.deepEqual(numbers(food),[]);assert(!texts(food).includes('feasible'));
  edit(food,'Budget cents',8000);const foodSaved=food.checkpoint();const foodReopened=open('food',[journeyContracts.food],foodSaved);
  const fr=foodReopened.state();assert.equal(fr.f_whole_total,3300);assert.deepEqual(numbers(foodReopened),[3300]);assert.equal(foodReopened.take().length,0);

  const equipment=open('equipment',[journeyContracts.equipment]);
  let catalogue=control(equipment,'Button','Load catalogue');equipment.dispatch(catalogue.slot,'0');
  calls=await pump(equipment,r=>{assert.equal(r.function,'equipment');assert.deepEqual(r.args,['16:15','22:30']);return [{id:'package',cents:1200,available:2},{id:'stand',cents:800,available:2},{id:'cable10',cents:500,available:3}];});
  assert.equal(calls.length,1);s=equipment.state();assert.equal(s.f_whole_packageItems,'package:1');assert.equal(s.f_whole_separateItems,'stand:1,cable10:1');
  let quotes=control(equipment,'Button','Load quotes');equipment.dispatch(quotes.slot,'0');
  calls=await pump(equipment,r=>{assert.equal(r.function,'quote');return r.args[0]==='package:1'?{cents:1200,depositCents:5000,available:true}:{cents:1300,depositCents:5000,available:true};});
  assert.equal(calls.length,2);assert.deepEqual(calls.map(c=>c.args[0]),['package:1','stand:1,cable10:1']);
  s=equipment.state();assert.equal(s.f_whole_packageCents,1200);assert.equal(s.f_whole_separateCents,1300);assert.equal(s.f_whole_deposit,5000);assert.equal(s.f_whole_feasible,true);
  assert.deepEqual(numbers(equipment),[1200,1300,5000]);assert(texts(equipment).includes('feasible'));
  edit(equipment,'Hire budget cents',1100);s=equipment.state();assert.equal(s.f_whole_feasible,false);assert(texts(equipment).includes('infeasible'));
  edit(equipment,'Hire budget cents',2000);
  const fromField=control(equipment,'TextField','From');equipment.dispatch(fromField.slot,'16:30');s=equipment.state();assert.equal(s.f_whole_quoteReady,false);assert.deepEqual(numbers(equipment),[]);assert(texts(equipment).includes('stale'));
  quotes=control(equipment,'Button','Load quotes');equipment.dispatch(quotes.slot,'0');
  calls=await pump(equipment,r=>r.args[0]==='package:1'?{cents:1200,depositCents:5000,available:true}:{cents:1300,depositCents:5000,available:true});
  assert.equal(calls.length,2);assert.deepEqual(calls.map(c=>c.args[1]),['16:30','16:30']);
  equipment.state();
  edit(equipment,'Hire budget cents',-1);s=equipment.state();assert.equal(s.f_whole_invalid,true);assert.deepEqual(numbers(equipment),[]);
  edit(equipment,'Hire budget cents',2000);const equipmentSaved=equipment.checkpoint();const equipmentReopened=open('equipment',[journeyContracts.equipment],equipmentSaved);
  const er=equipmentReopened.state();assert.equal(er.f_whole_packageCents,1200);assert.equal(er.f_whole_separateCents,1300);assert.equal(er.f_whole_deposit,5000);assert.deepEqual(numbers(equipmentReopened),[1200,1300,5000]);assert.equal(equipmentReopened.take().length,0);
  console.log('scenario journeys: unchanged requests generated, admitted, mounted, read, edited, recomputed, invalidated, refreshed and cold reopened for Budget, Departure, Food and Equipment');
})().catch(error=>{console.error(error);process.exitCode=1;});
