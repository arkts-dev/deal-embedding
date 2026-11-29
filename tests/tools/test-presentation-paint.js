#!/usr/bin/env node
'use strict';
// Runtime items for the emitted `time_of_day` figures over the presentation pair the composer emitted
// and the production compiler admitted. A time_of_day figure prepares a minute of day (0-1439) and
// binds it to `ui.ClockText(minutes: state.<need>_display)`: the tree carries that typed minute, and
// the painter turns it into the shared time presentation (`ClockPresentation.text`, asserted against
// 1035 -> 17:15 and 5 -> 00:05 by `tests/tools/fixtures/RendererRulesTest.kt`). The tree is read from
// the packaged Session so the value the painter receives is the one the emitted figure prepared, never
// a bare minute count republished as text.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const base=path.resolve(process.argv[2]),sources={};
function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}}
walk(base);
const context=vm.createContext({sources});
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/checkpoint.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(process.env.DEAL_UI_ROOT||'dependencies/deal-ui','runtime-js/session.js'),'utf8'),context);
vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));globalThis.dealFactories=factories;const {entry,rt,checkpointSchema}=dealLoad(factories,'experience_entry.js');globalThis.appModule=dealLoad(factories,'experience.js').entry;const session=createDealUiSession(entry,rt,null,()=>{throw Error('No effect expected');},checkpointSchema);`,context);
const state=()=>vm.runInContext("createDealUiCheckpoint(rt,checkpointSchema,entry.bridgeSchemaDigest.$f()).decode(JSON.parse(session.checkpoint()),entry.bridgeInitialState.$sig.substring(4))",context);
const tree=()=>JSON.parse(vm.runInContext('session.snapshot()',context)).tree;
function props(node){return Object.fromEntries(node.props.map(prop=>[prop.name,prop]));}
function all(node,match){const found=[];const visit=n=>{const hit=match(n);if(hit!==undefined)found.push(hit);for(const child of n.children||[])visit(child);};visit(node);return found;}
// One entry per ClockText node in tree order: the typed minute of day and the affixes the painter
// receives with it. A tree that painted the reading as a string would carry no typed `minutes`.
const clocks=()=>all(tree(),node=>{if(node.component.split('.').pop()!=='ClockText')return undefined;const values=props(node);assert(values.minutes!==undefined&&values.minutes.kind==='number','a ClockText node carries no typed minute of day: '+JSON.stringify(values));return {minutes:values.minutes.numberValue,prefix:values.prefix===undefined?'':values.prefix.stringValue,suffix:values.suffix===undefined?'':values.suffix.stringValue};});

// The emitted tree of the three time_of_day figures: 510 (08:30), 1035 (17:15) and 5 (00:05). Each is
// the minute of day the figure prepared, inside the shared 0-1439 domain, and each is published to the
// node under its declared affixes, so the painter paints the time and never a bare count.
const emitted=clocks();
assert.strictEqual(emitted.length,3,'the emitted time_of_day figures did not issue three ClockText nodes: '+JSON.stringify(emitted));
assert.deepEqual(emitted.map(item=>item.minutes).sort((left,right)=>left-right),[5,510,1035],'the ClockText nodes do not carry the prepared minutes of the emitted figures: '+JSON.stringify(emitted));
for (const item of emitted) assert(item.minutes>=0&&item.minutes<=1439&&Number.isInteger(item.minutes),'a ClockText minute is outside the shared time domain: '+JSON.stringify(item));
assert.deepEqual(emitted.filter(item=>item.prefix!==''||item.suffix!==''),[],'an emitted figure invented an affix for its time: '+JSON.stringify(emitted));

// The typed value the painter receives is the state's own prepared minute, not a reformatted copy: the
// figure publishes `_display` as a number and the tree carries that number unchanged.
const current=state();
for (const need of ['wake','arrival','early']) {
  const published=current['f_parts_'+need+'_display'];
  assert.strictEqual(typeof published,'number','the '+need+' figure publishes no typed minute of day: '+String(published));
}
assert.deepEqual([current.f_parts_wake_display,current.f_parts_arrival_display,current.f_parts_early_display].sort((left,right)=>left-right),[5,510,1035],'the published minutes differ from the rendered nodes');
