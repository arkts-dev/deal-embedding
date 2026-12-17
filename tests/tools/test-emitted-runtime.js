#!/usr/bin/env node
'use strict';
// Runtime items over the pairs the emitters produced, as the cutover harness compiled them:
// the boolean Toggle change, the guarded draft reason, the guarded and unconditional notices,
// and the scalar-read Load payload consumed in the declared number field.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const emitted=path.resolve('build/v08-cutover/emitted');
const dealUi=process.env.DEAL_UI_ROOT||'dependencies/deal-ui';
// The pairs must come from the packaged vocabulary and generation inputs the gate just built.
const {digest}=require('./fixtures/generation-digest.js');
const fresh=digest(path.resolve('build/embedding-consumer/assets'));

function open(mode,options={}){
  const stamp=path.join(emitted,mode,'generation.sha256');
  assert.ok(fs.existsSync(stamp),'the emitted pair for '+mode+' carries no source record; run the generation cutover first');
  const recorded=fs.readFileSync(stamp,'utf8').trim();
  assert.equal(recorded,fresh,'the emitted pair for '+mode+' was produced by the packaged vocabulary and generation sources');
  const base=path.join(emitted,mode,'js'),sources={};
  function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}}
  walk(base);
  const context=vm.createContext({sources});
  vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
  if(options.contracts)vm.runInContext('configureDealCapabilities('+JSON.stringify(options.contracts)+')',context);
  // Host Session facts for the provider-bearing pair: a granted, read-classified probe. A mode may supply
  // its own facts, so a mutating operation is admitted only by the confirmation of the snapshot it carries.
  vm.runInContext(options.session || "configureDealSession({lifetime:'session-1',epochs:{'host/probe':4},granted:['host/probe'],classification:{'host/probe/read':'read'},confirmation:{},clockTrusted:true,now:1000,expiry:{}});",context);
  vm.runInContext(fs.readFileSync(path.join(dealUi,'runtime-js/checkpoint.js'),'utf8'),context);
  vm.runInContext(fs.readFileSync(path.join(dealUi,'runtime-js/session.js'),'utf8'),context);
  // A declared effect runs through the host contract; without one the fixture refuses effects.
  // The ordering mirrors the shipped scheduler: complete, then fail, then exited.
  context.__scheduleEffect=options.effects
    ?(run,deliver,fail,exit)=>{Promise.resolve().then(run).then(result=>{deliver(result);}).catch(error=>fail(error)).finally(()=>exit());}
    :()=>{throw Error('No effect expected');};
  // A cold reopen mounts the saved checkpoint of the pair just driven, exactly as the production
  // Session restore does, so the lifecycle item reads the state a real reopen publishes.
  context.__restored=options.restore===undefined?null:options.restore;
  vm.runInContext(`
    const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
    const {entry,rt,checkpointSchema}=dealLoad(factories,'experience_entry.js');
    const session=createDealUiSession(entry,rt,__restored,__scheduleEffect,checkpointSchema);
    globalThis.__session=session;globalThis.__entry=entry;globalThis.__rt=rt;globalThis.__checkpointSchema=checkpointSchema;
  `,context);
  return {
    context,
    tree:()=>JSON.parse(vm.runInContext('__session.snapshot()',context)).tree,
    state:()=>vm.runInContext('createDealUiCheckpoint(__rt,__checkpointSchema,__entry.bridgeSchemaDigest.$f()).decode(JSON.parse(__session.checkpoint()),__entry.bridgeInitialState.$sig.substring(4))',context),
    dispatch:(slot,raw)=>vm.runInContext(`__session.dispatch(${slot},${JSON.stringify(raw)})`,context),
    take:()=>JSON.parse(vm.runInContext('dealCapabilities.take()',context)),
    settle:async request=>{let delivered=0;
      for(let turn=0;turn<20;turn++){
        await new Promise(resolve=>setImmediate(resolve));
        const pending=JSON.parse(vm.runInContext('dealCapabilities.take()',context));
        if(!pending.length)continue;
        context.replies=pending.map(item=>({id:item.id,ok:true,value:request}));
        vm.runInContext('dealCapabilities.deliver(replies)',context);delivered+=pending.length;
      }
      await new Promise(resolve=>setImmediate(resolve));
      return delivered;},
    source:()=>fs.readFileSync(path.join(emitted,mode,'src/experience.dealui'),'utf8'),
    deal:()=>fs.readFileSync(path.join(emitted,mode,'src/experience.deal'),'utf8'),
  };
}

function walk(node,visit){visit(node);for(const child of node.children)walk(child,visit);}
function nodes(tree,component,visit){walk(tree,node=>{if(node.component.split('.').pop()===component)visit(node);});}
const props=node=>Object.fromEntries(node.props.map(prop=>[prop.name,prop]));
const slot=(node,name)=>{const prop=props(node)[name];return prop===undefined?undefined:prop.actionSlot;};
const texts=tree=>{const found=[];nodes(tree,'Text',node=>found.push({text:props(node).text.stringValue,style:props(node).style?props(node).style.stringValue:''}));return found;};
const withText=(tree,text,style='')=>texts(tree).filter(entry=>entry.text===text&&entry.style===style);
// A numeric figure binds the shipped numeric presentation component, never a text rendering.
const numberValues=tree=>{const found=[];nodes(tree,'NumberText',node=>found.push(props(node).value.numberValue));return found;};
const clockMinutes=tree=>{const found=[];nodes(tree,'ClockText',node=>found.push(props(node).minutes.numberValue));return found;};
// One labelled button of the rendered tree: its dispatch slot and the number value it delivers.
const buttonByText=(tree,label)=>{let found;nodes(tree,'Button',node=>{const current=props(node);if(current.text!==undefined&&current.text.stringValue===label)found={slot:slot(node,'onClick'),value:current.value===undefined?undefined:current.value.numberValue};});return found;};
// The declared provider contract the generation harness passes for the scalar-read plan.
const {providerContract,factsContract,catalogueContract,declaration}=require('./fixtures/provider-contract.js');

(async()=>{

// --- ordinary: the number-entry guard, the guarded notice and the boolean Toggle change.
{
  const runtime=open('ordinary');
  const source=runtime.source();
  assert(source.includes('When((state.f_parts_value_reason !== ""))'),'the draft reason keeps its non-empty guard');
  assert(source.includes('ui.Text(text: state.f_parts_value_reason, style: "danger")'),'the draft reason keeps its message and style');
  assert(source.includes('When((!state.f_parts_calculate_ready))'),'the unavailable notice keeps its guard');
  assert(source.includes('ui.Text(text: state.f_parts_calculate_reason, style: "muted")'),'the notice keeps its message and style');
  assert(source.includes('ui.NumberText(value: state.f_parts_calculate_display'),'a numeric figure binds no NumberText with its prepared value');
  assert(!source.includes('f_parts_calculate_text'),'a numeric figure still emits a text presentation');
  assert(source.includes('ui.Toggle(label: "Active", checked: state.f_parts_active, onChange: action app.f_parts_Change_active {value: payload})'),'the toggle binds label, checked and a boolean payload field');
  assert(/export\s+class\s+f_parts_Change_active\s*\{\s*value\s*:\s*boolean\s*;\s*\}/.test(runtime.deal()),'the toggle action declares a boolean payload field');

  let change, toggle;
  nodes(runtime.tree(),'TextField',node=>{change=slot(node,'onChange');});
  nodes(runtime.tree(),'Toggle',node=>{toggle=slot(node,'onChange');});
  assert(Number.isInteger(change)&&Number.isInteger(toggle),'the emitted pair binds an entry change and a toggle change');

  // Reason empty: nothing renders; the figure is available and shows its text.
  assert.deepEqual(texts(runtime.tree()).filter(entry=>entry.style==='danger'),[],'an empty draft reason renders no reason text');
  assert.equal(runtime.state().f_parts_calculate_ready,true);
  assert(numberValues(runtime.tree()).includes(runtime.state().f_parts_calculate_display),'the numeric figure renders its prepared value through NumberText');
  assert.deepEqual(texts(runtime.tree()).filter(entry=>entry.style==='muted'&&entry.text===runtime.state().f_parts_calculate_reason),[],'an available figure renders no reason text');

  // The migrated Toggle delivers the boolean payload unchanged into the action field.
  runtime.dispatch(toggle,'true');
  assert.strictEqual(runtime.state().f_parts_active,true,'the toggle change delivers the boolean true');
  assert.strictEqual(typeof runtime.state().f_parts_active,'boolean');
  nodes(runtime.tree(),'Toggle',node=>assert.strictEqual(props(node).checked.booleanValue,true));
  runtime.dispatch(toggle,'false');
  assert.strictEqual(runtime.state().f_parts_active,false,'the toggle change delivers the boolean false');
  nodes(runtime.tree(),'Toggle',node=>assert.strictEqual(props(node).checked.booleanValue,false));
  const before=runtime.state().f_parts_active;
  assert.throws(()=>runtime.dispatch(toggle,'true-ish'),'a string spelling of a boolean dispatches nothing');
  assert.strictEqual(runtime.state().f_parts_active,before,'a refused toggle payload changes no state');

  // A rejected draft shows exactly its reason; the dependent figure shows its notice instead.
  runtime.dispatch(change,'-2');
  const reason=runtime.state().f_parts_value_reason;
  assert(reason!=='');
  assert.deepEqual(withText(runtime.tree(),reason,'danger').length,1,'the non-empty draft reason renders once');
  assert.equal(runtime.state().f_parts_calculate_ready,false);
  assert.deepEqual(withText(runtime.tree(),runtime.state().f_parts_calculate_reason,'muted').length,1,'the unavailable figure renders its notice once');
  assert.deepEqual(texts(runtime.tree()).filter(entry=>entry.style==='danger'&&entry.text!==reason),[]);

  // Back in the domain the reason disappears again.
  runtime.dispatch(change,'3');
  assert.equal(runtime.state().f_parts_value_reason,'');
  assert.deepEqual(texts(runtime.tree()).filter(entry=>entry.style==='danger'),[],'the reason disappears when it is empty again');
  assert(numberValues(runtime.tree()).includes(runtime.state().f_parts_calculate_display),'the figure renders its numeric value again');
}

// --- catalogue: the guarded completion notice and the consumed catalogue payload.
{
  const runtime=open('catalogue');
  const source=runtime.source();
  assert(source.includes('When(state.f_section_summary_summary_ready)'),'the summary keeps its ready guard');
  assert(source.includes('When((!state.f_section_summary_summary_ready))'),'the summary notice keeps its not-ready guard');
  assert(source.includes('ui.Text(text: state.f_section_summary_summary_reason, style: "muted")'),'the summary notice keeps its message and style');
  assert.equal(runtime.state().f_section_summary_summary_ready,true);
  assert.equal(withText(runtime.tree(),runtime.state().f_section_summary_summary_display).length,1);
  assert.deepEqual(withText(runtime.tree(),runtime.state().f_section_summary_summary_reason,'muted'),[],'a ready summary renders no notice');

  let toggle;
  nodes(runtime.tree(),'Button',node=>{const found=slot(node,'onClick');if(found!==undefined&&toggle===undefined)toggle=found;});
  const doneBefore=withText(runtime.tree(),'Done').length;
  runtime.dispatch(toggle,'0');
  assert.strictEqual(runtime.state().f_section_items_checked_first,true,'the catalogue toggle button consumes its number payload');
  assert.equal(withText(runtime.tree(),'Done').length,doneBefore+1,'the toggled row shows its completed text');

  // The catalogue selection keeps its label semantics while consuming the declared number payload.
  assert(/export\s+class\s+f_section_choice_Select\s*\{\s*value\s*:\s*string\s*;\s*rank\s*:\s*number\s*;\s*\}/.test(runtime.deal()),'the selection action declares the label and the consumed number');
  let choose;
  nodes(runtime.tree(),'Button',node=>{if(props(node).text.stringValue==='Alpha')choose=slot(node,'onClick');});
  assert(Number.isInteger(choose),'the selection button binds its click');
  runtime.dispatch(choose,'0');
  assert.strictEqual(runtime.state().f_section_choice_selected,'Alpha','the selection keeps the bound label as action.value');
  assert.deepEqual(withText(runtime.tree(),'Alpha').length,1,'the selection shows the bound label');
}

// --- catalogue-empty: both composition-time notices show their message unconditionally.
{
  const runtime=open('catalogue-empty');
  const source=runtime.source();
  assert(source.includes('ui.Text(text: "No disclosed facts", style: "muted")'),'the empty facts notice keeps its message');
  assert(source.includes('ui.Text(text: "No disclosed items", style: "muted")'),'the empty checklist notice keeps its message');
  const itemsPanel=source.split('export view f_section_items_Panel')[1].split('export view ')[0];
  const factsPanel=source.split('export view f_section_facts_Panel')[1].split('// @ui-root')[0];
  assert(!itemsPanel.includes('When(')&&!factsPanel.includes('When('),'the empty-row notices keep no condition');
  const tree=runtime.tree();
  assert.deepEqual(withText(tree,'No disclosed facts','muted').length,1);
  assert.deepEqual(withText(tree,'No disclosed items','muted').length,1);
  assert.strictEqual(runtime.state().f_section_items_done,0,'an empty checklist still publishes its completed count');
  assert.strictEqual(runtime.state().f_section_items_total,0,'an empty checklist still publishes its total');
  assert.deepEqual(texts(tree).filter(entry=>entry.style==='danger'),[]);
}

// --- catalogue-sections: disclosed facts keep their label/value roles and the highlight renders as the
// accented heading presentation the catalogue table's "Highlighted read-only content" row requires.
{
  const runtime=open('catalogue-sections');
  const source=runtime.source();
  assert(source.includes('ui.MetricGroup() {'),source);
  assert(source.includes('ui.Stat(label: "first", value: "items")'),source);
  assert(source.includes('ui.Stat(label: "second", value: "done")'),source);
  assert(/ui\.Column\(style: "accent"\) \{\s*ui\.Text\(text: "Highlighted message", style: "heading"\)\s*\}/.test(source),'the highlighted message renders as spec text');
  const tree=runtime.tree();
  for (const message of ['Facts','Disclosed']) {
    assert.deepEqual(withText(tree,message).length,1,'the emitted section text renders once: '+message);
  }
  assert.deepEqual(withText(tree,'Highlighted message','heading').length,1,'the highlighted message renders under its heading');
  assert.deepEqual(withText(tree,'Highlighted message').length,0,'the spotlight is not a plain body sentence');
  let facts=[];
  nodes(tree,'Stat',node=>facts.push({label:props(node).label.stringValue,value:props(node).value.stringValue}));
  assert.deepEqual(facts,[{label:'first',value:'items'},{label:'second',value:'done'}],'each fact keeps its label and value roles');
  // The spotlight is the one styled presentation the section issues: every other styled text is the
  // muted disclosure of a gap, and none of them borrows the body or heading presentation
  // (`docs/spec-v0.9.md` "Coverage and recovery": a partial states a visible reason for every gap). Each
  // need whose request quote is absent is disclosed unchecked with its located reason, and the one
  // requirement those unchecked needs leave uncovered is disclosed with its own reason instead of being
  // reported built.
  const styled=texts(tree).filter(entry=>entry.style!=='');
  assert.deepEqual(styled.filter(entry=>entry.style!=='muted'),[{text:'Highlighted message',style:'heading'}],'only the spotlight message carries its heading style');
  const muted=styled.filter(entry=>entry.style==='muted').map(entry=>entry.text).sort();
  // Every need with an absent quote is disclosed unchecked with its located reason, and the requirement
  // that links only those needs is disclosed in turn: an uncovered requirement is a gap in completeness,
  // so the composition states it beside the need notices it aggregates (spec-v0.9 "Coverage and recovery").
  assert.deepEqual(muted,['Requirement preserve: missing or unchecked original behavior','details: unchecked — Content or action need has no exact quote evidence','facts: unchecked — Content or action need has no exact quote evidence','watch: unchecked — Content or action need has no exact quote evidence'],'each need with an absent request quote is disclosed unchecked with its located reason, and the requirement its unchecked needs leave uncovered is disclosed too: '+JSON.stringify(muted));
  const accents=[];nodes(tree,'Column',node=>{const style=props(node).style;if(style!==undefined&&style.stringValue==='accent')accents.push(node);});
  assert.equal(accents.length,1,'the spotlight is the one accented container');
  assert.deepEqual(accents[0].children.map(child=>props(child).text.stringValue),['Highlighted message'],'the accent tone holds the highlighted message');
  // Declaration order is preserved: the metric, then the highlight, then the key fact.
  const order=[];walk(tree,node=>{const last=node.component.split('.').pop();if(last==='Stat')order.push(props(node).label.stringValue);else if(last==='Text'&&props(node).text.stringValue==='Highlighted message')order.push('Highlighted message');});
  assert.deepEqual(order,['first','Highlighted message','second'],JSON.stringify(order));
}

// --- catalogue-readonly: the table, rail, charts and fact containers carry the disclosed values.
{
  const runtime=open('catalogue-readonly');
  const source=runtime.source(),deal=runtime.deal();
  assert(/ui\.Table\(headers: state\.f_section_table_headers, columns: 3(?:\.0)?\) \{/.test(source),source);
  assert(source.includes('ui.TableRow(cells: state.f_section_table_row_0)'),source);
  assert(source.includes('ui.TableRow(cells: state.f_section_table_row_1)'),source);
  assert(source.includes('ui.TimelineItem(title: "Standup", subtitle: "daily", trailing: "09:30")'),source);
  assert(source.includes('ui.TimelineItem(title: "Review", subtitle: "", trailing: "10:00")'),source);
  assert(/ui\.Sparkline\(series: state\.f_section_bars_series, maximum: 10(?:\.0)?, categories: state\.f_section_bars_categories, bars: true, minimum: 0(?:\.0)?\)/.test(source),source);
  assert(/ui\.Sparkline\(series: state\.f_section_trend_series, maximum: 3(?:\.0)?, categories: state\.f_section_trend_categories, minimum: \(-3(?:\.0)?\)\)/.test(source),source);
  // Display-only sections own no mutating surface: no action, effect or update is issued for them.
  assert(!/@ui-effect/.test(deal),'a read-only section issues no effect');
  assert(!/@ui-update/.test(deal),'a read-only section issues no update');
  const initial=runtime.state();
  assert.deepEqual(initial.f_section_table_headers,['Item','Amount','Note']);
  assert.deepEqual(initial.f_section_table_row_0,['Rent','40','paid']);
  // The escaped cell round-trips through the compiler: quotes, a backslash, a newline, an astral pair
  // and a control unit reach the running state exactly as decoded.
  assert.deepEqual(initial.f_section_table_row_1,['Food','2.5','sh"q\\b\n\u{1F600}\u0001end'],'the compiled literal keeps the escaped text');
  assert.deepEqual(initial.f_section_trend_series,[-2,0.25,3],'negative and fractional chart values survive initialization');
  assert.deepEqual(initial.f_section_bars_series,[0,2.5,10]);
  assert.deepEqual(initial.f_section_bars_categories,['Mon','Tue','Wed'],'chart categories keep the supplied order');
  const tree=runtime.tree();
  let table;
  nodes(tree,'Table',node=>{table=props(node);});
  assert.deepEqual(JSON.parse(table.headers.stringValue),['Item','Amount','Note'],'the table transports its headers as declared');
  assert.strictEqual(table.columns.numberValue,3,'the table declares three columns');
  const rows=[];
  nodes(tree,'TableRow',node=>rows.push(JSON.parse(props(node).cells.stringValue)));
  assert.deepEqual(rows,[['Rent','40','paid'],['Food','2.5','sh"q\\b\n\u{1F600}\u0001end']],'table rows keep supplied order and cells');
  const rail=[];
  nodes(tree,'TimelineItem',node=>rail.push({title:props(node).title.stringValue,subtitle:props(node).subtitle.stringValue,trailing:props(node).trailing.stringValue}));
  assert.deepEqual(rail,[{title:'Standup',subtitle:'daily',trailing:'09:30'},{title:'Review',subtitle:'',trailing:'10:00'}],'the rail keeps the supplied order');
  const charts=[];
  nodes(tree,'Sparkline',node=>{const values=props(node);charts.push({series:JSON.parse(values.series.stringValue),maximum:values.maximum.numberValue,minimum:values.minimum.numberValue,bars:values.bars!==undefined,categories:JSON.parse(values.categories.stringValue)});assert(values.bars===undefined||values.bars.booleanValue===true,'a declared bars property is a boolean flag');});
  assert.equal(charts.length,2,'both charts render');
  assert.deepEqual(charts[0],{series:[0,2.5,10],maximum:10,minimum:0,bars:true,categories:['Mon','Tue','Wed']},'the bar chart declares zero-based bars');
  assert.deepEqual(charts[1],{series:[-2,0.25,3],maximum:3,minimum:-3,bars:false,categories:['a','b','c']},'the trend chart declares its line scale');
  assert.deepEqual(withText(tree,'Disclosed table').length,1);
  assert.deepEqual(withText(tree,'Disclosed rail').length,1);
  assert.deepEqual(texts(tree).filter(entry=>entry.style==='danger'),[]);
}

// --- catalogue-readonly-empty: empty sections compile as their explanation alone.
{
  const runtime=open('catalogue-readonly-empty');
  const source=runtime.source(),deal=runtime.deal();
  for(const notice of ['No disclosed rows','No disclosed entries','No disclosed points']){
    assert(source.includes('ui.Text(text: "'+notice+'", style: "muted")'),notice+' renders as an unconditional explanation');
    assert.equal(withText(runtime.tree(),notice,'muted').length,1,notice+' appears once');
  }
  // The pack requires children on Table and Timeline: an empty section binds no container and no picture.
  assert(!source.includes('ui.Table(')&&!source.includes('ui.Timeline(')&&!source.includes('ui.Sparkline('),source);
  for(const component of ['Table','TableRow','Timeline','TimelineItem','Sparkline']){
    let seen=0;nodes(runtime.tree(),component,()=>{seen++;});
    assert.equal(seen,0,'an empty section binds no '+component+' node');
  }
  assert(!deal.includes('f_section_table_')&&!deal.includes('f_section_rail_')&&!deal.includes('f_section_bars_'),'an empty section seeds no state');
  assert.deepEqual(Object.keys(runtime.state()).filter(name=>name.startsWith('f_section_')),[],'the emitted state seeds no section field');
}

// --- partial: the unresolved-need notice instance shows its message unconditionally. The need was
// offered to alignment, whose unavailable answer leaves the slot missing with that located reason.
{
  const runtime=open('partial');
  const source=runtime.source();
  const message='extra: missing — Alignment chose the unavailable option';
  assert(source.includes('ui.Text(text: "'+message+'", style: "muted")'),'the unresolved-need notice is emitted with its message and style');
  assert.equal(withText(runtime.tree(),message,'muted').length,1);
  const notice=runtime.source().split('export view f_notice_extra_Panel')[1].split('// @ui-root')[0];
  assert(!notice.includes('When('),'the unresolved-need notice keeps no condition');
  assert.deepEqual(texts(runtime.tree()).filter(entry=>entry.style==='danger'),[]);
}

// --- scalar-read: the emitted Load button carries the current sequence and consumes the payload.
{
  const runtime=open('scalar-read',{contracts:[providerContract],effects:true});
  const source=runtime.source(),deal=runtime.deal();
  assert(/export\s+class\s+f_parts_Load_scalar_0\s*\{\s*sequence\s*:\s*number\s*;\s*\}/.test(deal),'the Load action declares the number sequence payload');
  assert.equal(fs.readFileSync(path.join(emitted,'scalar-read','provider-0.d.deal'),'utf8').trim(),declaration(providerContract),'the pair compiled against the contract this item serves');
  assert(source.includes('ui.Button(text: "Load Scalar", value: state.f_parts_scalar_0_sequence, onClick: action app.f_parts_Load_scalar_0 {sequence: payload})'),source);
  assert(source.includes('ui.Text(text: state.f_parts_scalar_0_notice_display)'),source);
  assert(!source.includes('{sequence: state.'),'the Load action never binds its payload field to a state read');
  let load=buttonByText(runtime.tree(),'Load Scalar');
  assert(load!==undefined&&Number.isInteger(load.slot),'the emitted pair binds the Load button');
  assert.strictEqual(load.value,runtime.state().f_parts_scalar_0_sequence,'the Button binds the current sequence as its number value');
  runtime.dispatch(load.slot,String(load.value));
  assert.equal(await runtime.settle(42),1,'the Load effect reads the declared provider once');
  const loaded=runtime.state();
  assert.strictEqual(loaded.f_parts_scalar_0_sequence,load.value+1,'start_ increments the sequence');
  assert.strictEqual(loaded.f_parts_scalar_0_pending,false);
  assert.strictEqual(loaded.f_parts_scalar_0_valid,true);
  assert.strictEqual(loaded.f_parts_scalar_0_value,42,'the declared provider result is delivered');
  assert.strictEqual(loaded.f_parts_scalar_0_status,'Loaded');
  assert.strictEqual(loaded.f_parts_scalar_0_text_display,'Scalar: 42 ','the derived text follows the loaded value');
  assert.deepEqual(withText(runtime.tree(),'Loaded').length,1,'the status text renders');
  assert.deepEqual(withText(runtime.tree(),loaded.f_parts_scalar_0_text_display).length,1,'the derived numeric text renders');
  load=buttonByText(runtime.tree(),'Load Scalar');
  assert.strictEqual(load.value,loaded.f_parts_scalar_0_sequence,'the Load button follows the incremented sequence');
  // A stale sequence value is refused: the guard compares the delivered number with the current one.
  runtime.dispatch(load.slot,String(loaded.f_parts_scalar_0_sequence-1));
  assert.equal(await runtime.settle(99),0,'a stale sequence starts no read');
  const stale=runtime.state();
  assert.strictEqual(stale.f_parts_scalar_0_sequence,loaded.f_parts_scalar_0_sequence,'a stale sequence increments nothing');
  assert.strictEqual(stale.f_parts_scalar_0_value,loaded.f_parts_scalar_0_value,'a stale sequence never delivers the would-be provider value');
  assert.strictEqual(stale.f_parts_scalar_0_status,loaded.f_parts_scalar_0_status);
  assert.strictEqual(stale.f_parts_scalar_0_pending,false);
}

// --- whole-bindings: the whole-writing fallback issues the requested operation over the state field its
// own draft declares, and the written provider effect is dispatched through the composed admission,
// currentness and no-replay machinery rather than a writer-owned call.
async function wholeBindings(){
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const quiet=async()=>{for(let turn=0;turn<20;turn++)await tick();};
  // The provider classifies the disclosed function as a mutation, so only the host's approval of the exact
  // validated argument snapshot the operation constructs admits the call.
  const runtime=open('whole-bindings',{contracts:[factsContract],effects:true,
    session:"configureDealSession({lifetime:'session-1',epochs:{'demo/facts':3},granted:['demo/facts'],classification:{'demo/facts/write':'mutating'},confirmation:{'demo/facts/write#[3]':'approved'},clockTrusted:true,now:1000,expiry:{}});"});
  const deal=runtime.deal();
  assert.equal(fs.readFileSync(path.join(emitted,'whole-bindings','provider-0.d.deal'),'utf8').trim(),declaration(factsContract),'the pair compiled against the contract this item serves');
  assert(/export\s+class\s+f_whole_Submit\s*\{\s*sequence\s*:\s*number\s*;\s*\}/.test(deal),'the written attempt action is not declared by the writer: '+deal.slice(0,900));
  // One control starts the operation; nothing runs without an explicit press.
  const press=async()=>{
    const control=buttonByText(runtime.tree(),'Record');
    runtime.dispatch(control.slot,String(control.value));
    for(let turn=0;turn<20;turn++){await tick();const pending=runtime.take();if(pending.length)return pending;}
    return [];
  };
  const deliver=async(request,value)=>{
    runtime.context.replies=[{id:request.id,ok:true,value:value}];
    vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);
    await quiet();
  };
  let record=buttonByText(runtime.tree(),'Record');
  assert(record!==undefined&&Number.isInteger(record.slot),'the emitted pair binds the record control');
  assert.deepEqual(runtime.take(),[],'the emitted pair dispatched a call before any press');
  const first=await press();
  assert.equal(first.length,1,'the admitted press issued one provider call, not '+first.length);
  assert.equal(first[0].module,'demo/facts');assert.equal(first[0].function,'write');
  assert.deepEqual(first[0].args,[3],'the call does not carry the state field the issued binding names');
  // A duplicate press while that invocation is pending preserves it and starts no second call.
  const duplicate=buttonByText(runtime.tree(),'Record');
  runtime.dispatch(duplicate.slot,String(duplicate.value));
  await quiet();
  assert.deepEqual(runtime.take(),[],'a duplicate pending press dispatched a second call');
  // The reply settles the issued operation and reaches the writer's own completion reducer.
  await deliver(first[0],7);
  let current=runtime.state();
  assert.strictEqual(current.status_record,'ready','the delivered reply did not settle the operation');
  assert.strictEqual(current.sequence_record,1,'the duplicate press advanced the invocation');
  assert.strictEqual(current.expires_record,0,'the operation captured a window the Session never published');
  assert.strictEqual(current.f_whole_recorded,7,'the writer did not receive the provider result');
  assert.strictEqual(current.f_whole_status,'stored','the writer\'s completion reducer did not publish its result');
  assert.deepEqual(withText(runtime.tree(),'stored').length,1,'the settled status renders');
  // The settled record is re-admitted as a new invocation under its own sequence, so an explicit press
  // after a completion is a fresh call and never a replay of the settled one.
  const second=await press();
  assert.equal(second.length,1,'a press after the settled record issued no call');
  assert.deepEqual(second[0].args,[3],'the re-admitted call lost its issued argument snapshot');
  await deliver(second[0],9);
  current=runtime.state();
  assert.strictEqual(current.sequence_record,2,'the re-admitted call did not advance the sequence');
  assert.strictEqual(current.f_whole_recorded,9,'the re-admitted call did not publish its result');
  assert.equal(await runtime.settle(11),0,'an unpressed reply issued a provider call');
  assert.strictEqual(runtime.state().f_whole_recorded,9,'an unrequested reply changed the business result');
}

// --- classified-part: the emitted scene lifecycle through the production Session.
// The written scene is the pair the packaged generation entry emitted and the production compiler
// checked; the states below are the compiled authoritative record after committed dispatches, so the
// start's snapshot, the one-way settle, recomputation and a cold reopen are all executed mechanics, not
// a description of the issued contract.
function sceneLifecycle(){
  const field=name=>'f_gap_'+name;
  const surface=tree=>{let found;nodes(tree,'Surface',node=>{found={frame:slot(node,'onFrame'),shapes:props(node).shapes.stringValue,width:props(node).width.numberValue};});return found;};
  const input=tree=>{let change;nodes(tree,'TextField',node=>{if(change===undefined)change=slot(node,'onChange');});return change;};
  const runtime=open('classified-part');
  const start=buttonByText(runtime.tree(),'Start').slot,change=input(runtime.tree()),picture=surface(runtime.tree());
  assert(Number.isInteger(start)&&Number.isInteger(change)&&Number.isInteger(picture.frame),'the emitted scene binds its start, its read input and its Surface frame handler');
  let current=runtime.state();
  assert.strictEqual(current[field('snapshot_scene_value')],0,'a scene before its start holds no snapshot');
  assert.strictEqual(current[field('started_scene')],false);
  assert.strictEqual(current[field('settled_scene')],false);
  // The start copies every read input into the scene's own snapshot state.
  const read=current['f_parts_value'];
  runtime.dispatch(start,'0');
  current=runtime.state();
  assert.strictEqual(current[field('started_scene')],true,'the start did not mark the scene started');
  assert.strictEqual(current[field('settled_scene')],false,'the start settled the scene');
  assert.strictEqual(current[field('snapshot_scene_value')],read,'the start did not copy its read input into the snapshot');
  assert.strictEqual(current[field('snapshot_scene_active')],current['f_parts_active'],'the start did not copy every read input');
  // A later edit changes the plan input, and a second start while the snapshot is pending takes no
  // second snapshot: the started scene stays on the value it copied.
  runtime.dispatch(change,'9');
  runtime.dispatch(start,'0');
  current=runtime.state();
  assert.strictEqual(current['f_parts_value'],9,'the edit did not commit its plan input');
  assert.strictEqual(current[field('snapshot_scene_value')],read,'an edit or a duplicate start re-snapshotted a started scene');
  assert.strictEqual(current[field('settled_scene')],false);
  // Frames advance the scene-owned state until it settles, and the Surface picture follows it.
  const before=picture.shapes;
  for(let frame=0;frame<30;frame++)runtime.dispatch(picture.frame,'16');
  current=runtime.state();
  assert.strictEqual(current[field('frames_scene')],30,'the frame reducer did not advance the scene-owned state');
  assert.strictEqual(current[field('settled_scene')],true,'the scene did not settle on its own frame');
  assert.notStrictEqual(surface(runtime.tree()).shapes,before,'the scene Surface never changed during its frames');
  const settledPicture=surface(runtime.tree()).shapes;
  // Settling is one way: further frames and a committed recomputation leave the settled scene unchanged.
  runtime.dispatch(picture.frame,'16');
  runtime.dispatch(change,'12');
  current=runtime.state();
  assert.strictEqual(current[field('settled_scene')],true,'a frame after settling left the scene unsettled');
  assert.strictEqual(current[field('frames_scene')],30,'a frame after settling advanced the settled scene');
  assert.strictEqual(surface(runtime.tree()).shapes,settledPicture,'the settled Surface changed on a later frame');
  assert.strictEqual(current[field('snapshot_scene_value')],read,'a recomputation re-snapshotted the settled scene');
  assert.strictEqual(current['f_parts_value'],12,'the edit after settling did not commit');
  // A cold reopen restores the settled marker, the frame count and the snapshot from the record; no
  // frame, recomputation or restore changes them.
  const reopened=open('classified-part',{restore:JSON.parse(vm.runInContext('__session.checkpoint()',runtime.context))});
  const restored=reopened.state();
  assert.strictEqual(restored[field('settled_scene')],true,'a cold reopen did not restore the settled marker');
  assert.strictEqual(restored[field('frames_scene')],30,'a cold reopen did not restore the settled frame count');
  assert.strictEqual(restored[field('snapshot_scene_value')],read,'a cold reopen changed the scene snapshot');
  const reopenedPicture=surface(reopened.tree());
  assert(Number.isInteger(reopenedPicture.frame),'the reopened scene lost its Surface');
  // A new start after settling is a new explicit action: it takes a fresh snapshot of the current read
  // inputs and a fresh unsettled scene.
  reopened.dispatch(buttonByText(reopened.tree(),'Start').slot,'0');
  const restarted=reopened.state();
  assert.strictEqual(restarted[field('snapshot_scene_value')],restored['f_parts_value'],'a new start after settling did not take a fresh snapshot');
  assert.strictEqual(restarted[field('settled_scene')],false,'a new start after settling kept the settled marker');
  assert.strictEqual(restarted[field('frames_scene')],0,'a new start after settling kept the settled frame count');
}
// --- structured-chain: a structured catalogue reply feeds the whole-basket quote argument, an
// overlapping refresh invalidates the pending quote, and its retry dispatches the live argument.
async function structuredChain(){
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const quiet=async()=>{for(let turn=0;turn<20;turn++)await tick();};
  const runtime=open('structured-chain',{contracts:[catalogueContract],effects:true,
    session:"configureDealSession({lifetime:'session-1',epochs:{'host/catalogue':4},granted:['host/catalogue'],classification:{'host/catalogue/list':'read','host/catalogue/quote':'read'},confirmation:{},clockTrusted:true,now:1000,expiry:{}});"});
  const deal=runtime.deal();
  assert(deal.includes('await f_whole_catalogue.list()'),'the structured list call was not emitted');
  assert(deal.includes('await f_whole_catalogue.quote(state.f_whole_items)'),'the chained quote call did not consume the constructed basket');
  const deliver=async(value)=>{
    let delivered=0;
    for(let turn=0;turn<20;turn++){
      await tick();
      const pending=runtime.take();
      if(!pending.length)continue;
      runtime.context.replies=pending.map(item=>({id:item.id,ok:true,value:value}));
      vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);delivered+=pending.length;
    }
    await tick();return delivered;
  };
  let menu=buttonByText(runtime.tree(),'Load menu');
  assert(menu!==undefined&&Number.isInteger(menu.slot),'the structured menu control is not bound');
  runtime.dispatch(menu.slot,String(menu.value));
  await tick();
  const listRequest=runtime.take();
  assert.equal(listRequest.length,1,'the load control issued '+listRequest.length+' provider calls');
  assert.equal(listRequest[0].module,'host/catalogue');assert.equal(listRequest[0].function,'list');
  runtime.context.replies=listRequest.map(item=>({id:item.id,ok:true,value:[{id:'a',cents:100},{id:'b',cents:200}]}));
  vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);
  await quiet();
  let current=runtime.state();
  assert.equal(current.f_whole_items,'a:1,b:1','the structured reply was not preserved into its constructed argument');
  assert.equal(current.f_whole_catalogue.length,2,'the full structured reply was not retained');
  assert.equal(current.status_menu,'ready');
  const quoteRevision=current.revision_quote;
  let quote=buttonByText(runtime.tree(),'Load quote');
  assert(quote!==undefined,'the quote control is not bound');
  runtime.dispatch(quote.slot,String(quote.value));
  await tick();
  const firstQuote=runtime.take();
  assert.equal(firstQuote.length,1);assert.equal(firstQuote[0].function,'quote');
  assert.deepEqual(firstQuote[0].args,['a:1,b:1'],'the quote did not dispatch the constructed structured argument');
  // Refresh the catalogue while that quote is pending: the committed argument change advances the
  // quote operation's revision, so the pending reply is obsolete and publishes no business result.
  menu=buttonByText(runtime.tree(),'Load menu');
  runtime.dispatch(menu.slot,String(menu.value));
  await tick();
  const refreshed=runtime.take();
  assert.equal(refreshed.length,1);assert.equal(refreshed[0].function,'list');
  runtime.context.replies=refreshed.map(item=>({id:item.id,ok:true,value:[{id:'c',cents:300}]}));
  vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);
  await quiet();
  // The pending quote makes the Session uncheckpointable; deliver its reply now, which must settle
  // stale because the committed catalogue edit advanced the quote operation's revision.
  runtime.context.replies=firstQuote.map(item=>({id:item.id,ok:true,value:{cents:250}}));
  vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);
  await quiet();
  current=runtime.state();
  assert.equal(current.f_whole_items,'c:1');
  assert.equal(current.revision_quote,quoteRevision+1,'the refreshed structured argument did not advance the quote revision');
  assert.equal(current.f_whole_quoted,0,'an obsolete quote reply published a business result');
  assert.equal(current.status_quote,'stale','an obsolete quote reply settled outside the stale classification');
  // The explicit retry dispatches the live constructed argument, and its structured record reply
  // publishes through the writer's own completion reducer.
  quote=buttonByText(runtime.tree(),'Load quote');
  runtime.dispatch(quote.slot,String(quote.value));
  await tick();
  const retry=runtime.take();
  assert.equal(retry.length,1);assert.deepEqual(retry[0].args,['c:1'],'the retry did not dispatch the live structured argument');
  runtime.context.replies=retry.map(item=>({id:item.id,ok:true,value:{cents:300}}));
  vm.runInContext('dealCapabilities.deliver(replies)',runtime.context);
  await quiet();
  current=runtime.state();
  assert.equal(current.f_whole_quoted,300,'the structured quote record reply did not publish its result');
  assert.equal(current.status_quote,'ready');
  assert.deepEqual(numberValues(runtime.tree()),[300],'the typed quote result is not rendered');
  // Cold reopen restores the preserved structured reply, its constructed argument and the admitted
  // quote without replaying either provider read.
  const checkpoint=JSON.parse(vm.runInContext('__session.checkpoint()',runtime.context));
  const reopened=open('structured-chain',{contracts:[catalogueContract],effects:true,restore:checkpoint,
    session:"configureDealSession({lifetime:'session-1',epochs:{'host/catalogue':4},granted:['host/catalogue'],classification:{'host/catalogue/list':'read','host/catalogue/quote':'read'},confirmation:{},clockTrusted:true,now:1000,expiry:{}});"});
  await quiet();
  const restored=reopened.state();
  assert.equal(restored.f_whole_items,'c:1','cold reopen lost the constructed basket argument');
  assert.equal(restored.f_whole_catalogue.length,1,'cold reopen lost the retained structured reply');
  assert.equal(restored.f_whole_quoted,300,'cold reopen lost the admitted quote result');
  assert.equal(restored.status_quote,'ready');
  assert.deepEqual(reopened.take(),[],'cold reopen replayed a provider read');
}
sceneLifecycle();
await wholeBindings();
await structuredChain();

console.log('emitted runtime: toggle boolean payload, guarded draft reason and reason-free state, the five notice sites, the emitted scalar-read Load payload, the pack fact containers, the read-only catalogue sections, the whole-writing route\'s issued operation and the emitted scene lifecycle passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
