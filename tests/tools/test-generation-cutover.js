#!/usr/bin/env node
'use strict';
// Packaged production generation entry; only inference/host resource boundaries are mocked.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),cp=require('child_process'),crypto=require('crypto');
const root=process.cwd(),assets=path.join(root,'build/embedding-consumer/assets'),stage=path.join(root,'build/v08-cutover/generation-entry');
// The experience's frozen target: the harness forwards it to the composer unchanged. Each mode picks
// the host target; generated source never promotes it.
let frozenTarget='screen';fs.mkdirSync(stage,{recursive:true});
// Modes whose accepted pair the runtime items consume: their recorded digest belongs to the unfiltered
// run, because a broken artifact must never record the digest of the sources it emitted. One table for
// the retention below and for the refusal of a filtered run that would emit a pair without a digest.
const RETAINED=new Set(['ordinary','catalogue','catalogue-empty','catalogue-sections','catalogue-readonly','catalogue-readonly-empty','catalogue-undisclosed','partial','scalar-read','provider-text','whole-bindings','structured-chain','journey-budget','journey-departure','journey-food','journey-equipment','text-generation','text-generation-sections','classified-part']);
// The missing needs each custom-section ask carried: a request-rejected need and a need the coverage
// judgment accepted as covered are both kept from the writer, so only a need the judgment left missing
// and the addition decision authorized is requested.
function writtenNeeds(asks){return asks.filter(r=>r.stage==='custom-section').map(r=>(r.input.match(/missing needs: (\[[^\]]*\])/)||[''])[0]);}
// A compiler-proven runtime origin inside one authored body: the runtime envelope names the file,
// line and UTF-16 column of the failing source, which the causal revert locates in the body range.
function originEnvelope(src,token,message){
 const at=src.indexOf(token);assert(at>=0,'the origin token is not in the composed source: '+token);
 const before=src.slice(0,at);const line=before.split('\n').length;const column=at-before.lastIndexOf('\n');
 return 'CHECK_EXECUTION: '+JSON.stringify({version:2,runtime:{file:'src/experience.deal',line,column,message}});
}
function writerExample(prompt){
 const match=prompt.match(/\nEXAMPLE VIEW \(syntax only;[^\n]*\)\n([\s\S]+?)\nEND EXAMPLE VIEW\n/);
 assert(match,'writer did not receive the Deal UI example');
 return match[1];
}
const classes=path.join(root,'build/embedding-library/classes'),testClasses=path.join(stage,'classes');fs.mkdirSync(testClasses,{recursive:true});
cp.execFileSync('javac',['--release','21','-cp',classes,'-d',testClasses,'tests/tools/fixtures/CompileComposer.java','tests/tools/fixtures/CompileWorker.java','tests/tools/fixtures/ProviderDeclaration.java']);
const classpath=testClasses+':'+classes;
let compiler=null;
const compilerEnv=async()=>{if(!compiler)compiler=await require('./fixtures/compile-worker.js')(classpath);return compiler.env();};
// One long-lived syntax-mechanism process for the whole matrix; every call is still the library's own
// one-invocation entry, opened only if a mode reaches the mechanism.
let transport=null;const syntaxTransport=()=>transport||(transport=require('./fixtures/syntax-transport.js')(classpath,'dev.deal.embedding.FragmentMechanisms'));
async function closeTransport(){if(!transport)return;const code=await transport.close();assert.equal(code,0,'syntax transport exited '+code);}
// The fragment mechanism failures this matrix injects. Each corrupts one real request the compiled
// policy issued, so the mechanism itself evidences who the failure is attributable to; nothing here
// reads the mechanism's text or its exception type. A framework failure is delivered exactly as the
// packaged generator delivers one, as that mechanism call's own fault classification.
const FRAGMENT_FAULTS=new Set(['fragment-context-fault','fragment-compiler-fault','fragment-transport-fault']);
// The required context field of each mechanism request: dropping it is a request the mechanism owns.
const FRAGMENT_CONTEXT={describe:'view',qualify:'declarations',expression:'source',analyzeFunctions:'source',analyzeExpression:'source',appendViewNodes:'source',imports:'source'};
let fragmentFaults=0;
function corruptedRequest(fn,input){const key=FRAGMENT_CONTEXT[fn];if(!key)return input;const value=JSON.parse(input);delete value[key];return JSON.stringify(value);}
function fragmentInjection(mode,request,closure,asks){
 const passes={input:request.args[0],modules:closure};
 if(!FRAGMENT_FAULTS.has(mode)||fragmentFaults>0)return passes;
 // Inject only into the writer's own assembly, and only where the mechanism can evidence the failure.
 if(!asks.some(entry=>entry.stage==='custom-section'||entry.stage==='custom-whole'))return passes;
 if(mode==='fragment-compiler-fault'&&!['qualify','expression'].includes(request.function))return passes;
 fragmentFaults++;
 if(mode==='fragment-context-fault'){
  if(request.function==='batch'){const batch=JSON.parse(request.args[0]);const item=batch.requests.find(entry=>FRAGMENT_CONTEXT[entry.function]);item.input=corruptedRequest(item.function,item.input);return {input:JSON.stringify(batch),modules:closure};}
  return {input:corruptedRequest(request.function,request.args[0]),modules:closure};
 }
 // A declaration closure whose module does not compile is a compiler fault of the context this host
 // supplied: the compiler's verdict falls on a module the mechanism never received from the writer.
 if(mode==='fragment-compiler-fault')return {input:request.args[0],modules:{...closure,'host/broken.d.deal':'export function value(): number { let x: number = ; }'}};
 // A transport failure carries a frame whose declared closure field is not the shape the contract
 // states, so the transport cannot read the request at all.
 return {input:request.args[0],modules:'not a syntax declaration closure'};
}
const javaWithKotlin=classpath+':'+path.join(process.env.KOTLIN_HOME||'/snap/kotlin/current','lib/kotlin-stdlib.jar');
const sources={};function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(path.join(assets,'generation'),file)]=fs.readFileSync(file,'utf8');}}walk(path.join(assets,'generation'));
// Pairs kept for the runtime items. Their recorded digest is written only after every mode passed, so a
// failed run (including a deliberately broken seam artifact) never records a digest of broken sources.
const emitted=[];
// The spotlight kind's issued presentation: the catalogue table's "Highlighted read-only content" row
// requires the message highlighted, so the emitted section is the accent-toned column carrying its text
// under the heading - never a plain body sentence. Both nodes are in the frozen card profile. The pair is
// re-indented when it is assembled, so the pattern admits either spacing.
const spotlight=message=>new RegExp('ui\\.Column\\(style: "accent"\\) \\{\\s*ui\\.Text\\(text: "'+message+'", style: "heading"\\)\\s*\\}');
const vocabularyDigest=require('./fixtures/generation-digest.js').digest;
// Modes whose repair loop is driven by a protocol-v3 source rejection.
const syntaxModes=['syntax-stagnation','syntax-progress','syntax-nonsyntax','syntax-view','syntax-contract'];
// The modes whose repair keeps repeating the same syntax diagnostics over unchanged offending source, so
// recovery must stop its edits and end through the ordinary loop's one final increased-reasoning ask.
const stallModes=['syntax-stagnation','syntax-view'];
// The reported insertion places of this mode's checks, so a mode can assert that an unrelated edit moved
// the reported offset without changing the place itself.
let insertions=[];
// One source rejection of the pair just compiled, in the compiler's own protocol v3: the report locates
// its diagnostic by file index and exact UTF-16 offsets and carries the producer's own reason family, so
// the same constraint is re-located in whatever pair the writer produced - the mock never supplies the
// source the loop compares, only the place the compiler itself reported. Each producer reports in the
// file it parsed: the DEAL parser's "syntax..." family names a module it compiled, the Deal UI
// frontend's registered code names the view it parsed, and the framework merges both into this one
// report. The second entry of a DEAL rejection is an insertion diagnostic at end of file: its range is
// empty, as the compiler reports a demanded token it never found (the DEAL lexer gives its EOF token
// zero length), and its reported offset moves with any length-changing edit before it.
function syntaxRejection(deal,dealui,offending,family){
 // A Deal UI rejection stamps its registered diagnostic code as the reason with the ui.check operation;
 // the DEAL parser stamps its own reason family and the parse operation that raised it.
 const owned=family.startsWith('UI');
 const sources=[{file:'src/experience.deal',revision:'deal-revision',snapshot:'candidate'}];
 if(owned)sources.push({file:'src/experience.dealui',revision:'ui-revision',snapshot:'candidate'});
 const file=owned?1:0,source=owned?dealui:deal;
 const at=source.indexOf(offending);
 assert(at>=0,'the mock cannot locate its offending source in the file its producer parses: '+offending);
 const reported=owned?{code:family,severity:'error',message:'Expected identifier',responsibility:'SOURCE_CONTRACT',reason:family,operation:'ui.check',range:{file,at:[4,7,4,9],offset:[at,at+offending.length]},evidence:{}}:{code:'E8001',severity:'error',message:'Expected an operand',responsibility:'SOURCE_CONTRACT',reason:family,operation:'parse.token',range:{file,at:[4,7,4,9],offset:[at,at+offending.length]},evidence:{}};
 if(owned)return JSON.stringify({version:3,status:'rejected',files:sources,diagnostics:[reported]});
 // The place an empty range still names: the bounded local window at the reported offset.
 const demanded=source.length;
 insertions.push({offset:demanded,place:source.slice(-80)});
 return JSON.stringify({version:3,status:'rejected',files:sources,diagnostics:[reported,{code:'E1006',severity:'error',message:"Expected '}'",responsibility:'SOURCE_CONTRACT',reason:'syntax.unclosed-delimiter',operation:'parse.delimiter',range:{file,at:[9,1,9,1],offset:[demanded,demanded]},evidence:{}}]});
}
// The reported offending source of each mode's check, in the file its producer parses. The modes that
// repeat a DEAL syntax family report the authored statement of the .deal module, the Deal UI modes report
// the authored view text, and the progress mode's repair changes the reported statement itself, so its
// second check reports the repaired one.
function syntaxOffending(mode,checks){
 if(mode==='syntax-progress')return checks===1?'{f_whole_value: 3}':'{f_whole_value: 4}';
 if(mode==='syntax-view'||mode==='syntax-contract')return 'Retained authored text';
 return '{f_whole_value: 3}';
}
// The five modes' check verdicts. A repair that renames unrelated source repeats the identical diagnostic
// over the identical offending source and place; a repair of the offending source repeats the identical
// diagnostic over a changed one; another family repeats over an unchanged one.
function syntaxCheck(mode,checks,deal,dealui){
 if(!stallModes.includes(mode)&&checks===3)return {accepted:true,candidateId:'checked-'+checks,diagnostics:''};
 const family=mode==='syntax-nonsyntax'?'type.mismatch':mode==='syntax-contract'?'UI2001':mode==='syntax-view'?'UI1007':'syntax.expected-token';
 return {accepted:false,candidateId:'',diagnostics:syntaxRejection(deal,dealui,syntaxOffending(mode,checks),family)};
}
// The digest of the generation sources the emitters are fed, sampled once with the module snapshot.
const bundleDigest=vocabularyDigest(assets);
// An operation name two frozen contracts supply: the second Select batch decides the exact function at
// the ordinary-option row, and the Bind stage binds only the accepted one.
const bindingDecisionPlan={title:'Ambiguous operation',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Record the edited value on request',sources:['request'],needs:['edit','accepted','refused']}],needs:[{id:'edit',type:'other',words:'Expose the edited value',reads:['value'],spec:{}},{id:'accepted',type:'action',words:'Record the edited value',reads:['value'],spec:{on:'button',operation:'Read the current value from the disclosed provider'}},{id:'refused',type:'action',words:'Record the edited value a second time',reads:['value'],spec:{on:'button',operation:'read'}}],questions:[]};
// Two scheduled operations over an issued time source: the deadline question confirms the exact
// instant, and the parts input alternative places the clock source the triggers are raised from.
const deadlinePlan={title:'Scheduled record',inputs:[{id:'when',label:'When',kind:'time',measure:'minutes',value:600},{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Record the edited value at the issued time',sources:['request'],needs:['edit','accepted','refused']}],needs:[{id:'edit',type:'other',words:'Expose the edited value',reads:['value'],spec:{}},{id:'accepted',type:'action',words:'Record the value at the issued time',reads:['value'],spec:{on:'time',at:'when',operation:'read'}},{id:'refused',type:'action',words:'Record the value again at the issued time',reads:['value'],spec:{on:'time',at:'when',operation:'read'}}],questions:[]};
// One request-quote variant of the scheduled operations: every action need carries the same quote, so the
// exact case is bound and covered while the fabricated case is rejected before any operation is issued.
// The absent case is the shipped deadline mode's own plan, which carries no quote.
const quotedDeadlinePlan=quote=>({...deadlinePlan,needs:deadlinePlan.needs.map(need=>need.type==='action'?{...need,quote:quote}:need)});
const exactActionQuotePlan=quotedDeadlinePlan('Double the edited value');
const fabricatedActionQuotePlan=quotedDeadlinePlan('Record the approved transfer');
// The whole-writing fallback writes against the plan itself, so one fabricated-quote action need sits beside an
// exactly quoted one and one need with no quote at all: the fallback must drop the fabricated need from the plan
// its writer receives and disclose the refusal, while the exactly quoted need stays writable and the need with no
// exact quote keeps its behavior but is disclosed unchecked instead of covered.
// The empty second batch is what admits the fallback.
const wholeQuotePlan={title:'Refused wording',inputs:[],constants:[],requirements:[{id:'preserve',text:'Record the approved transfer, double the edited value and keep the disclosed note',sources:['request'],needs:['transfer','submit','note']}],needs:[{id:'transfer',type:'action',words:'Record the approved transfer',quote:'Record the approved transfer',reads:[],spec:{on:'button',operation:'read'}},{id:'submit',type:'action',words:'Double the edited value',quote:'Double the edited value',reads:[],spec:{on:'button',operation:'read'}},{id:'note',type:'content',words:'Keep the disclosed note',quote:'',reads:[],spec:{}}],questions:[]};
// Two chained calculations: the multistep question judges the whole ordered chain, and a refused chain
// drops only its own figure.
const multistepPlan={title:'Chained calculation',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Double the edited value twice and add one twice',sources:['request'],needs:['base','total','other','second']}],needs:[{id:'base',type:'figure',words:'Double the edited value',reads:['value'],spec:{label:'Double',format:'count',unit:'',formula:'value * 2',example:{inputs:{value:3},result:6}}},{id:'total',type:'figure',words:'Double it again',reads:['base'],spec:{label:'Again',format:'count',unit:'',formula:'base * 2',example:{inputs:{base:6},result:12}}},{id:'other',type:'figure',words:'Add one',reads:['value'],spec:{label:'Add one',format:'count',unit:'',formula:'value + 1',example:{inputs:{value:3},result:4}}},{id:'second',type:'figure',words:'Add one again',reads:['other'],spec:{label:'Second',format:'count',unit:'',formula:'other + 1',example:{inputs:{other:4},result:5}}}],questions:[]};
// Two behaviors no issued implementation covers: the addition decision authorizes the one each written
// section needs, and the refused one stays visibly missing with its located reason.
const additionPlan={title:'Uncovered additions',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Expose the edited value, show the disclosed note and count the taps',sources:['request'],needs:['edit','allowed','refused']}],needs:[{id:'edit',type:'other',words:'Expose the edited value',reads:['value'],spec:{}},{id:'allowed',type:'other',words:'Show the disclosed note',reads:[],spec:{}},{id:'refused',type:'other',words:'Count the user taps',reads:[],spec:{}}],questions:[]};
// One section the coverage judge accepts as covered, named by an original requirement the judge refuses.
// The addition decision refuses the writer's addition for that need, which must withhold the writer
// without replacing the covered verdict the judge made.
const coveredRequirementPlan={title:'Covered section, unmet requirement',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Show the disclosed summary of the edited value',sources:['request'],needs:['edit']}],needs:[{id:'edit',type:'other',words:'Expose the edited value',reads:['value'],spec:{}}],questions:[]};
// A missing content need nothing selected: the lookup mechanism is the only source of a section for it.
const lookupPlan={title:'Missing highlight',inputs:[],constants:[],requirements:[{id:'preserve',text:'Highlight the disclosed message',sources:['request'],needs:['highlight']}],needs:[{id:'note',type:'content',words:'Show the disclosed note',quote:'',reads:[],spec:{}},{id:'highlight',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}}],questions:[]};
// Two missing content needs in one lookup batch: both replies may name the same kind, and only the
// first may fill its need because one composition holds one instance per catalogue kind.
const lookupTwinPlan={title:'Missing highlights',inputs:[],constants:[],requirements:[{id:'preserve',text:'Highlight the disclosed message',sources:['request'],needs:['highlight','second']}],needs:[{id:'highlight',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}},{id:'second',type:'content',words:'Highlight the other disclosed message',quote:'',reads:[],spec:{}}],questions:[]};
// Three missing content needs in one lookup batch: one reply is a bare refusal, one names only its own
// need, and one carries a complete contract. Only the refused needs may reach the writer, the named
// refusal may affect only the need it names, and the partial refusal splits the writers so each missing
// need is written as its own section in this route.
const lookupRefusalPlan={title:'Partially refused highlights',inputs:[],constants:[],requirements:[{id:'preserve',text:'Highlight the disclosed message',sources:['request'],needs:['highlight','second','note']}],needs:[{id:'highlight',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}},{id:'second',type:'content',words:'Highlight the other disclosed message',quote:'',reads:[],spec:{}},{id:'note',type:'content',words:'Show the disclosed note',quote:'',reads:[],spec:{}}],questions:[]};
// One content need filled by a catalogue kind whose hole body is authored by the model.
const bodyPlan={title:'Timer section',inputs:[],constants:[],requirements:[{id:'preserve',text:'Count down the disclosed span',sources:['request'],needs:['timed']}],needs:[{id:'timed',type:'content',words:'Count down the disclosed span',quote:'Count down the disclosed span',reads:[],spec:{}}],questions:[]};
// Two catalogue instances with fillable hole bodies: a timer body and a master_list body are authored
// independently, so one failing body's causal revert can be distinguished from an unrelated failure.
const bodyTwoPlan={title:'Timer and rows sections',inputs:[],constants:[],requirements:[{id:'preserve',text:'Count down the disclosed span and select the disclosed row',sources:['request'],needs:['timed','rows']}],needs:[{id:'timed',type:'content',words:'Count down the disclosed span',quote:'Count down the disclosed span',reads:[],spec:{}},{id:'rows',type:'content',words:'Select the disclosed row',quote:'select the disclosed row',reads:[],spec:{}}],questions:[]};
// Seven content needs, six of which read the first: every content need presents its own behavior, so the
// projection retains the first five in plan order and discloses the last two as missing. The shared need a
// dependent reads is visible, never a hidden feeder.
const chatPlan={title:'Chat outcome',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed messages',sources:['request'],needs:['one','two','three','four','five','six']}],needs:[{id:'shared',type:'content',words:'Shared feeder',quote:'',reads:[],spec:{}},{id:'one',type:'content',words:'First message',quote:'',reads:['shared'],spec:{}},{id:'two',type:'content',words:'Second message',quote:'',reads:['shared'],spec:{}},{id:'three',type:'content',words:'Third message',quote:'',reads:['shared'],spec:{}},{id:'four',type:'content',words:'Fourth message',quote:'',reads:['shared'],spec:{}},{id:'five',type:'content',words:'Fifth message',quote:'',reads:['shared'],spec:{}},{id:'six',type:'content',words:'Sixth message',quote:'',reads:['shared'],spec:{}}],questions:[]};
// Seven content needs where the first reads the last: the five-place cut drops `g`, so the closure cannot
// retain it for `a` and the fixpoint removes `a` as an orphan dependent. The projection keeps b..e and
// discloses three omissions with the two located reasons - the fixpoint's removal and the cut - so one
// plan proves an orphan-dependent omission end to end beside the retention cut.
const chatOrphanPlan={title:'Chat orphan',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed messages as a chat',sources:['request'],needs:['b','c','d','e','f','g']}],needs:[{id:'a',type:'content',words:'First message',quote:'',reads:['g'],spec:{}},{id:'b',type:'content',words:'Second message',quote:'',reads:[],spec:{}},{id:'c',type:'content',words:'Third message',quote:'',reads:[],spec:{}},{id:'d',type:'content',words:'Fourth message',quote:'',reads:[],spec:{}},{id:'e',type:'content',words:'Fifth message',quote:'',reads:[],spec:{}},{id:'f',type:'content',words:'Sixth message',quote:'',reads:[],spec:{}},{id:'g',type:'content',words:'Seventh message',quote:'',reads:[],spec:{}}],questions:[]};
const questionPlan={title:'Pick an option',inputs:[],constants:[],requirements:[{id:'preserve',text:'Double the edited value',sources:['request'],needs:['body']}],needs:[{id:'body',type:'other',words:'Double the edited value',reads:[],spec:{}}],questions:[{id:'q1',text:'Which option?',default:'a',options:[{id:'a',label:'A'},{id:'b',label:'B'}]}]};
const ordinaryPlan={title:'Editable calculation',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99},{id:'active',label:'Active',kind:'toggle',measure:'count',value:false}],constants:[],requirements:[{id:'preserve',text:'Double the edited value',sources:['request'],needs:['calculate']}],needs:[{id:'calculate',type:'figure',words:'Double the edited value',reads:['value'],spec:{label:'Double',format:'count',unit:'',formula:'value * 2',example:{inputs:{value:3},result:6}}}],questions:[]};
// An authoritative requirement with no planned need stays actionable checked work.
const requirementWorkPlan={...ordinaryPlan,title:'Requirement work',requirements:[...ordinaryPlan.requirements,{id:'review',text:'Show the reviewed outcome',sources:['request'],needs:[]}]};
const requirementRegions='<classes></classes><fields>reviewed: string = "Reviewed";</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Text(text: state.reviewed)}}</view>';
// A requirement without needs that depends on behavior the composition already publishes: it reads
// the issued derived alias of the existing calculation through the base publisher ports.
const requirementDerivedRegions='<classes></classes><fields>reviewed: number = state.calculate_display;</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){When(state.reviewed_ready){ui.NumberText(value: state.reviewed_display)}}}</view>';
const checklistRequest='Toggle the disclosed checklist, show completion and remaining counts, and choose one disclosed label';
const cataloguePlan={title:'Checklist',inputs:[],constants:[],requirements:[{id:'preserve',text:checklistRequest,sources:['request'],needs:['items','summary','choice']}],needs:[{id:'items',type:'content',words:'Toggle the disclosed checklist',quote:'Toggle the disclosed checklist',reads:[],spec:{}},{id:'summary',type:'content',words:'Show completion and remaining counts',quote:'show completion and remaining counts',reads:['items'],spec:{}},{id:'choice',type:'content',words:'Choose one disclosed label',quote:'choose one disclosed label',reads:[],spec:{}}],questions:[]};

// A publisher whose fill is refused, the reader only it could serve, and a fabricated-quote need whose
// quote the frozen request never contains: the recovery pass that reopens the failed publisher must never
// offer the rejected need a kind another obligation's failure released (spec-v0.9 "Requirements and
// dependencies": reject fabricated evidence; "Mechanism resolution and bindings": reopen needs after
// failed implementation or placement).
const recoveryReaderPlan={title:'Reader after a refused publisher',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed rows, the completion summary, the approved transfer and the disclosed note',sources:['request'],needs:['items','summary','refused','watch']}],needs:[{id:'items',type:'content',words:'Show the disclosed rows',quote:'',reads:[],spec:{}},{id:'summary',type:'content',words:'Show the completion summary',reads:['items'],spec:{}},{id:'refused',type:'content',words:'Show the approved transfer',quote:'Show the approved transfer',reads:[],spec:{}},{id:'watch',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}}],questions:[]};
// Alignment runs after both selection batches over the needs no accepted choice fills: round one
// offers the readers the accepted composition already satisfies, round two the standalone kinds.
const alignmentPlan={...ordinaryPlan,needs:[...ordinaryPlan.needs,{id:'items',type:'content',words:'Toggle the disclosed checklist',quote:'',reads:[],spec:{}},{id:'summary',type:'content',words:'Show completion and remaining counts',reads:['items'],spec:{}},{id:'extra',type:'content',words:'Show the disclosed extra facts',quote:'',reads:[],spec:{}}]};
// Two standalone needs in one alignment batch: the second answer names a kind the first already
// selected, which the once-per-kind rule refuses instead of instantiating it twice.
const alignmentSections=[{need:'items',parameters:{title:'Disclosed checklist',items:[{id:'first',label:'First item'},{id:'second',label:'Second item',done:true}]}},{need:'summary',parameters:{}},{need:'extra',parameters:{values:[{label:'first',value:'items'}]}},{need:'notes',parameters:{values:[{label:'second',value:'done'}]}}];
// The content-fill reply of the modes alignment implements. Only the needs that mode's plan carries are
// filled: the live case fills its one measurement section and never a section its plan does not hold.
function alignmentFill(mode){
 if(mode==='alignment-live')return [{need:'meter',parameters:{unit:'kW',bands:[{upper:5,label:'Low',level:0},{upper:null,label:'High',level:2}]}}];
 return alignmentSections.filter(section=>['items','extra'].includes(section.need)||(mode==='alignment-rounds'&&section.need==='summary'));
}
const alignmentOncePlan={...alignmentPlan,needs:[...alignmentPlan.needs,{id:'notes',type:'content',words:'Show the disclosed notes',quote:'',reads:[],spec:{}}]};
// One live need no accepted choice fills: the value it publishes is a number, so alignment offers every
// eligible section that publishes one and the copied live-alignment 0.65 threshold decides it
// (generation-recovery-and-source-editing "Alignment"; catalogue-sections "Catalogue kind contract").
const liveSectionPlan={title:'Meter reading',inputs:[],constants:[],requirements:[{id:'preserve',text:'Read the disclosed meter value',sources:['request'],needs:['meter']}],needs:[{id:'meter',type:'live',words:'Read the disclosed meter value',reads:[],spec:{label:'Meter',measure:'number',unit:'kW',query:'host/probe.read'}}],questions:[]};
const mixedPlan={...ordinaryPlan,needs:[...ordinaryPlan.needs,{id:'extra',type:'other',words:'An additional custom editable value',reads:[],spec:{}}]};
// The custom gap writer's success return is the last point a request-rejected need can still be disclosed: one
// fabricated-quote content need sits beside the need the writer is asked to implement, so the refusal and its
// located reason must reach both the result and the pair the writer ships. The figure is the issued
// part the ordinary route settles
// before the write, so the composition stays runnable.
const gapQuotePlan={...mixedPlan,requirements:[{id:'preserve',text:'Double the edited value, add a custom value and record the approved transfer',sources:['request'],needs:['calculate','extra','forged']}],needs:[...mixedPlan.needs,{id:'forged',type:'content',words:'Record the approved transfer',quote:'Record the approved transfer',reads:[],spec:{}}]};
const wrongUnitPlan={...ordinaryPlan,needs:[...ordinaryPlan.needs,{id:'wrong_scale',type:'figure',words:'Display the original minor-unit amount',reads:['value'],spec:{label:'Wrong scale',format:'money',unit:'EUR',formula:'value',example:{inputs:{value:3},result:3}}}]};
const catalogueEmptyPlan={title:'Checklist',inputs:[],constants:[],requirements:[{id:'preserve',text:'Toggle items and show disclosed facts',sources:['request'],needs:['items','facts']}],needs:[{id:'items',type:'content',words:'Toggle the disclosed checklist',quote:'',reads:[],spec:{}},{id:'facts',type:'content',words:'Show the disclosed facts',reads:[],spec:{}}],questions:[]};
const catalogueSectionsPlan={title:'Facts',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show disclosed facts and a highlighted message',sources:['request'],needs:['facts','watch','details']}],needs:[{id:'facts',type:'content',words:'Show the disclosed facts',quote:'',reads:[],spec:{}},{id:'watch',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}},{id:'details',type:'content',words:'Show the disclosed details',quote:'',reads:[],spec:{}}],questions:[]};
// The read-only sections: one need per kind, each carrying plain disclosed content. The escaped cell
// exercises the compiler's literal printer end to end; the row carries quotes, a backslash, a newline,
// an astral pair and a control unit, and the request text discloses it.
const escapedCell='sh"q\\b\n\u{1F600}\u0001end';
const structuralPlan={title:'Facts',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed facts',sources:['request'],needs:['facts']}],needs:[{id:'facts',type:'content',words:'Show the disclosed facts',quote:'Show the disclosed facts',reads:[],spec:{}}],questions:[]};
const catalogueReadonlyPlan={title:'Read-only sections',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed table, rail, charts and facts',sources:['request'],needs:['table','rail','bars','trend','facts','details']}],needs:[{id:'table',type:'content',words:'Show the disclosed table',quote:'',reads:[],spec:{}},{id:'rail',type:'content',words:'Show the disclosed timeline',quote:'',reads:[],spec:{}},{id:'bars',type:'content',words:'Show the disclosed bars',quote:'',reads:[],spec:{}},{id:'trend',type:'content',words:'Show the disclosed trend',quote:'',reads:[],spec:{}},{id:'facts',type:'content',words:'Show the disclosed facts',quote:'',reads:[],spec:{}},{id:'details',type:'content',words:'Show the disclosed details',quote:'',reads:[],spec:{}}],questions:[]};
// Every cell, rail title and detail, chart label with its decimal spelling and fact is disclosed.
const catalogueReadonlyFacts={headers:['Item','Amount','Note'],table:[{item:'Rent',amount:'40',note:'paid'},{item:'Food',amount:'2.5',note:escapedCell}],rail:[{at:'Standup',note:'daily',minute:570},{at:'Review',minute:600}],chart:[{day:'Mon',spent:0},{day:'Tue',spent:2.5},{day:'Wed',spent:10},{at:'a',delta:-2},{at:'b',delta:0.25},{at:'c',delta:3}],notes:[{label:'first',value:'items'},{label:'second',value:'done'}]};
// Empty sections carry no row, so they are admitted and must compile as their explanation alone.
const catalogueReadonlyEmptyPlan={title:'Empty sections',inputs:[],constants:[],requirements:[{id:'preserve',text:'Explain the empty table, rail and chart',sources:['request'],needs:['table','rail','bars']}],needs:[{id:'table',type:'content',words:'Show the disclosed table',quote:'',reads:[],spec:{}},{id:'rail',type:'content',words:'Show the disclosed timeline',quote:'',reads:[],spec:{}},{id:'bars',type:'content',words:'Show the disclosed bars',quote:'',reads:[],spec:{}}],questions:[]};
// One disclosed row and one invented cell: the predicate at its production call site must refuse the
// whole instance, leaving the need open for custom writing instead of a trimmed table.
const catalogueUndisclosedPlan={title:'Undisclosed row',inputs:[],constants:[],requirements:[{id:'preserve',text:'Show the disclosed table and a highlighted message',sources:['request'],needs:['table','watch']}],needs:[{id:'table',type:'content',words:'Show the disclosed table',quote:'',reads:[],spec:{}},{id:'watch',type:'content',words:'Highlight the disclosed message',quote:'',reads:[],spec:{}}],questions:[]};
// The headers and the first row are disclosed; only the invented second-row cell is not, so the
// refusal must reach the production call site as that cell's location.
const catalogueUndisclosedFacts={headers:['Item','Amount','Note'],table:[{item:'Rent',amount:'40',note:'paid'},{item:'Food',amount:'2.5'}]};
// One user-owned section whose request quote is exact, absent or fabricated, beside a runnable ordinary
// part so the composition stays implementable. The fabricated quote appears twice - on a section the
// initial batch selected and on one the alignment stage issued - because initial ownership reads the
// selected option and its confidence here, while alignment reads the user probability regardless of the winner.
const ownedSection=(id,quote)=>({title:'User-owned section',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Double the edited value and keep the disclosed note',sources:['request'],needs:['calculate',id]}],needs:[{id:'calculate',type:'figure',words:'Double the edited value',reads:['value'],spec:{label:'Double',format:'count',unit:'',formula:'value * 2',example:{inputs:{value:3},result:6}}},{id:id,type:'content',words:'Keep the disclosed note',quote:quote,reads:[],spec:{}}],questions:[]});
const catalogueOwnedPlan=ownedSection('owned','Remember the milk');
const catalogueUncheckedPlan=ownedSection('owned','');
const catalogueFabricatedPlan=ownedSection('owned','Remember the bread');
const alignmentFabricatedPlan=ownedSection('aligned','Remember the bread');
// A need whose fill answer does not match its declared rows: the fill decoder refuses the instance, so
// the located parameter refusal (never a disclosure or coverage verdict) is what the shipped notice
// carries for that need.
const fixtureFacts=JSON.stringify({items:[{id:'first',label:'First item'},{id:'second',label:'Second item',done:true}],notes:[{label:'first',value:'items'},{label:'second',value:'done'}]});
// The production construction pairing of the catalogue's publisher and reader kinds. `master_list`
// publishes `items: unknown[]` and `selected: number` and reads only an optional query, and
// `itinerary` publishes `done`/`total` while reading only optional start/deadline sources: both are
// therefore reader instances of the placement step that also publish. `detail_view` and
// `list_summary` require exactly those publications. One plan carries the two documented pairs, each
// reader ahead of its publisher in plan order, so the packaged generation entry must place them through
// `construction.run` and fail if the publisher side reserves no source, the reader side cannot resolve
// one, or a reader is never retried after the publisher it needs is placed.
const cataloguePairPlan={title:'Rows and route',inputs:[],constants:[],requirements:[{id:'preserve',text:'Select the disclosed row, show its detail, advance the route stops and show completion',sources:['request'],needs:['details','items','summary','stops']}],needs:[{id:'details',type:'content',words:'Show the detail of the selected row',quote:'show its detail',reads:['items'],spec:{}},{id:'items',type:'content',words:'Select the disclosed row',quote:'Select the disclosed row',reads:[],spec:{}},{id:'summary',type:'content',words:'Show completion of the route',quote:'show completion',reads:['stops'],spec:{}},{id:'stops',type:'content',words:'Advance the route stops',quote:'advance the route stops',reads:[],spec:{}}],questions:[]};
// Every row value the two published pairs carry, disclosed in its own row: the shared disclosure
// predicate admits each section from the same evidence the plan's request text does not state.
const cataloguePairFacts=JSON.stringify({rows:[{id:'first',label:'First item'},{id:'second',label:'Second item'}],route:[{id:'a',label:'First stop',minutes:15},{id:'b',label:'Second stop',minutes:30}]});
const fixturePlan={title:'Editable calculation',inputs:[],constants:[],requirements:[{id:'preserve',text:'Double the edited value',sources:['request'],needs:['calculate']}],needs:[{id:'calculate',type:'other',words:'Double the edited value',reads:[],spec:{}}],questions:[]};
// A retained partial has meaningful coverage of an independent requirement while its other requirement is missing: the ordinary and custom routes must reconcile both needs and requirements identically.
const retainedPlan={title:'Editable calculation',inputs:[],constants:[],requirements:[{id:'preserve',text:'Double the edited value',sources:['request'],needs:['calculate']},{id:'extra_req',text:'Keep the additional value',sources:['request'],needs:['extra']}],needs:[{id:'calculate',type:'other',words:'Double the edited value',reads:[],spec:{}},{id:'extra',type:'other',words:'An additional custom editable value',reads:[],spec:{}}],questions:[]};
// An action need whose trigger the plan left open (`other`): the second Select batch must decide it
// before any writer sees the plan.
const eventsPlan={title:'Timed log',constants:[],inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],requirements:[{id:'preserve',text:'Double the edited value and log it',sources:['request'],needs:['calculate','log']}],needs:[{id:'calculate',type:'figure',words:'Double the edited value',reads:['value'],spec:{label:'Double',format:'count',unit:'',formula:'value * 2',example:{inputs:{value:3},result:6}}},{id:'log',type:'action',words:'Log the doubled value',reads:['calculate'],spec:{on:'other',operation:'host/log.write'}}],questions:[]};
// The same request with several eligible trigger sources: a spread answer below the ordinary
// threshold leaves the trigger unsettled, which must keep the need out of the writer input.
const eventsOpenPlan={...eventsPlan,inputs:[...eventsPlan.inputs,{id:'span',label:'Span',kind:'count',measure:'seconds',value:60}],needs:[...eventsPlan.needs,{id:'timer',type:'countdown',words:'Count down to the deadline',reads:['span'],spec:{label:'Timer',length:'span'}},{id:'rows',type:'entries',words:'Log rows',reads:[],spec:{label:'Rows',fields:[]}}]};
// The same open trigger whose `at` the plan already carries as prose: an `other` action's `at` is the
// custom action's own written declaration rather than an issued identifier, so the
// second batch decides the kind before it resolves that text and the request still produces an experience.
const eventsWrittenPlan={...eventsPlan,needs:[eventsPlan.needs[0],{...eventsPlan.needs[1],spec:{on:'other',at:'when the user finishes the last entry',operation:'host/log.write'}}]};
// Two action needs the plan leaves open beside the clock and the entries list they are raised from. The
// second Select batch decides their triggers, and the decision must reach the checked event slot, the
// bound operation and the emitted route, so the clock end and the row tap each invoke the operation the
// user ordered instead of an untriggered call that never fires
// (generation-recovery-and-source-editing "Selection and coverage judgement").
const triggerSettledPlan={title:'Triggered log',constants:[],inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99},{id:'span',label:'Span',kind:'count',measure:'seconds',value:60}],requirements:[{id:'preserve',text:'Double the edited value and log the doubled value when the clock ends and when a row is tapped',sources:['request'],needs:['calculate','timer','rows','clocked','taps']}],needs:[{id:'calculate',type:'figure',words:'Double the edited value',reads:['value'],spec:{label:'Double',format:'count',unit:'',formula:'value * 2',example:{inputs:{value:3},result:6}}},{id:'timer',type:'countdown',words:'Count down the focus span',reads:['span'],spec:{label:'Focus',length:'span'}},{id:'rows',type:'entries',words:'Log the spending rows',reads:[],quote:'',spec:{label:'Spending',fields:[{id:'amount',label:'Amount',kind:'number',initial:0,measure:'money'}]}},{id:'clocked',type:'action',words:'Log the doubled value when the focus run ends',quote:'log the doubled value',reads:['calculate'],spec:{on:'other',operation:'read'}},{id:'taps',type:'action',words:'Log the doubled value when a row is tapped',quote:'log the doubled value',reads:['calculate'],spec:{on:'other',operation:'read'}}],questions:[]};
// A live need and one declared provider contract make the scalar-read emitter produce its Load pair.
const scalarPlan={title:'Scalar provider',inputs:[],constants:[],requirements:[{id:'preserve',text:'Read the current scalar value',sources:['request'],needs:['read']}],needs:[{id:'read',type:'live',words:'Explicitly read the scalar value',reads:[],spec:{label:'Scalar',measure:'number',unit:'',query:'host/probe.read'}}],questions:[]};
// A content need that asks for text produced when the user asks for it: the runtime text-generation
// emitter binds the disclosed host/text capability as an ordinary action of its own section.
const textPlan={title:'Runtime text',inputs:[],constants:[],requirements:[{id:'preserve',text:'Generate a short encouraging note on demand',sources:['request'],needs:['write']}],needs:[{id:'write',type:'content',words:'Write a short encouraging note about the disclosed plan',quote:'',reads:[],spec:{}}],questions:[]};
// The same owner with two text sections: both bind the one disclosed capability, so the owner's consent,
// answer cache and rolling dispatch counter are shared by the two sections instead of multiplied by
// them. The runtime item drives this pair to observe the per-owner reuse, capacity and cap across both.
const textSectionsPlan={title:'Runtime text sections',inputs:[],constants:[],requirements:[{id:'preserve',text:'Generate a short encouraging note and a short reminder on demand',sources:['request'],needs:['write','note']}],needs:[{id:'write',type:'content',words:'Write a short encouraging note about the disclosed plan',quote:'',reads:[],spec:{}},{id:'note',type:'content',words:'Write a short reminder about the disclosed plan',quote:'',reads:[],spec:{}}],questions:[]};
// One Experience that needs an explicit live provider read and on-demand generated text: both ordinary
// provider parts of this owner compose into one instance, so its declarations carry one Session import
// however many parts read the live Session facts (docs/spec-v0.9.md#runtime-text-generation).
const providerTextPlan={title:'Provider value and runtime text',inputs:[],constants:[],requirements:[{id:'preserve',text:'Read the current scalar value and generate a short encouraging note on demand',sources:['request'],needs:['read','write']}],needs:[{id:'read',type:'live',words:'Explicitly read the scalar value',reads:[],spec:{label:'Scalar',measure:'number',unit:'',query:'host/probe.read'}},{id:'write',type:'content',words:'Write a short encouraging note about the disclosed plan',quote:'',reads:[],spec:{}}],questions:[]};
// One requested operation over an issued plan input. The second selection batch is unusable, so only the
// whole-writing fallback can implement it: the route issues the typed binding over the source the whole
// draft declares itself, and the disclosed provider effect must assemble against that one operation.
const wholeBindingPlan={title:'Record the edited value',inputs:[{id:'value',label:'Value',kind:'count',measure:'count',value:3,min:0,max:99}],constants:[],requirements:[{id:'preserve',text:'Record the edited value with the disclosed provider',sources:['request'],needs:['record']}],needs:[{id:'record',type:'action',words:'Record the edited value',quote:'Record the edited value',reads:['value'],spec:{on:'button',operation:'write',arguments:{value:'value'}}}],questions:[]};
// The whole draft the writer returns for that plan: one authoritative `value` field, one attempt action,
// one async effect that calls the disclosed contract function and one completion action. `Stored` carries
// the mandatory accepted flag and only optional payload fields, which is the completion shape a linked
// written effect must be able to construct when its dispatch is refused.
// Two requested provider reads over one whole draft: the first returns a structured record array, the
// second quotes the basket text the first completion produced from those records. The quote operation's
// argument source is the writer's own items field, so a committed catalogue reply advances the quote
// operation's dependency revision and a pending quote is invalidated by a changed argument.
const structuredChainPlan={title:'Catalogue and quote',inputs:[{id:'items',label:'Basket',kind:'text',measure:'number',value:''}],constants:[],requirements:[{id:'preserve',text:'Load the menu rows and quote the basket',sources:['request'],needs:['menu','quote']}],needs:[{id:'menu',type:'action',words:'Load the menu rows',quote:'Load the menu rows',reads:[],spec:{on:'button',operation:'list'}},{id:'quote',type:'action',words:'Quote the basket',quote:'quote the basket',reads:['items'],spec:{on:'button',operation:'quote',arguments:{items:'items'}}}],questions:[]};
const structuredChainRegions='<classes>import * as catalogue from "host/catalogue"; export class LoadMenu {sequence: number;} export class MenuLoaded {accepted: boolean; rows?: Record<string, unknown>[]; code?: string; message?: string;} export class LoadQuote {sequence: number;} export class QuoteLoaded {accepted: boolean; cents?: number; code?: string; message?: string;}</classes><fields>items: string = ""; summary: string = state.items; catalogue: Record<string, unknown>[] = []; quoted: number = 0; status: string = "idle";</fields><functions>export function basket(rows: Record<string, unknown>[]): string {let result: string = ""; for (let row of rows) {let id: string = row.id as string; if (result !== "") {result = result+",";} result = result+id+":1";} return result;} export function startMenu(state: AppState, action: LoadMenu): AppState {return {items: state.items, catalogue: state.catalogue, quoted: state.quoted, status: state.status};} export async function loadMenu(state: AppState, action: LoadMenu): Promise<MenuLoaded> {let rows: Record<string, unknown>[] = await catalogue.list(); return {accepted: true, rows: rows};} export function menuLoaded(state: AppState, action: MenuLoaded): AppState {if (!action.accepted) {return {items: state.items, catalogue: state.catalogue, quoted: state.quoted, status: "menu failed"};} let rows: Record<string, unknown>[] = state.catalogue; if (action.rows !== undefined) {rows = action.rows as Record<string, unknown>[];} return {items: basket(rows), catalogue: rows, quoted: state.quoted, status: "menu loaded"};} export function startQuote(state: AppState, action: LoadQuote): AppState {return {items: state.items, catalogue: state.catalogue, quoted: state.quoted, status: state.status};} export async function loadQuote(state: AppState, action: LoadQuote): Promise<QuoteLoaded> {if (!state.summary_ready) {return {accepted: false, code: "NOT_READY", message: "Summary unavailable"};} let reply: Record<string, unknown> = await catalogue.quote(state.items); let cents: number = reply.cents as number; return {accepted: true, cents: cents};} export function quoteLoaded(state: AppState, action: QuoteLoaded): AppState {if (!action.accepted) {return {items: state.items, catalogue: state.catalogue, quoted: state.quoted, status: "quote failed"};} let cents: number = state.quoted; if (action.cents !== undefined) {cents = action.cents as number;} return {items: state.items, catalogue: state.catalogue, quoted: cents, status: "quote loaded"};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Button(text: "Load menu", value: 0, onClick: action app.LoadMenu {sequence: payload}) ui.Button(text: "Load quote", value: 0, onClick: action app.LoadQuote {sequence: payload}) ui.Text(text: state.status) ui.Text(text: state.items) When(state.quoted > 0) {ui.NumberText(value: state.quoted)}}}</view>';
// The four unchanged acceptance journeys drive fresh generation through the production entry with
// deterministic inference and provider boundaries. Each plan preserves the request fact values and the
// writer draft implements the requested authoritative controls, explicit loads, recomputation,
// invalidation, refresh and cold restore over actual provider replies.
const journeyRequests=JSON.parse(fs.readFileSync('tests/scenarios/requests.json','utf8'));
const journeyByName=Object.fromEntries(journeyRequests.map(item=>[item.name,item]));
const journeyPlans={
 budget:{title:'Budget reconciliation',inputs:[{id:'committed',label:'Committed',kind:'amount',measure:'money',unit:'EUR cents',value:19750},{id:'approved',label:'Approved',kind:'amount',measure:'money',unit:'EUR cents',value:18000}],constants:[],requirements:[{id:'preserve',text:'Compare approved and committed amounts and report over under equal',sources:['task'],needs:['reconcile']}],needs:[{id:'reconcile',type:'other',words:'Compare approved and committed amounts',quote:'Build an interactive aid',reads:['committed','approved'],spec:{}}],questions:[]},
 departure:{title:'Equipment collection',inputs:[{id:'distance',label:'Distance',kind:'count',measure:'number',value:12,min:1,max:1000},{id:'start',label:'Start',kind:'time',measure:'minutes',value:960},{id:'unloading',label:'Unloading',kind:'count',measure:'minutes',value:15},{id:'inspection',label:'Inspection',kind:'count',measure:'minutes',value:10}],constants:[],requirements:[{id:'preserve',text:'Load the disclosed vehicle travel estimate and recompute departure and inspection',sources:['task'],needs:['estimate']}],needs:[{id:'estimate',type:'action',words:'Load the actual vehicle travel estimate',quote:'Build an interactive aid',reads:['distance'],spec:{on:'button',operation:'estimate',arguments:{distanceKm:'distance'}}}],questions:[]},
 food:{title:'Crew dinner',inputs:[{id:'requiredBy',label:'Required by',kind:'text',measure:'number',value:'18:30'},{id:'pizzas',label:'Pizzas',kind:'count',measure:'count',value:6,min:0,max:12},{id:'budget',label:'Budget cents',kind:'count',measure:'money',value:8000,min:0,max:100000}],constants:[],requirements:[{id:'preserve',text:'Load the disclosed pizza menu and delivery windows and recompute the allocation feasibility',sources:['task'],needs:['menu','delivery']}],needs:[{id:'menu',type:'action',words:'Load the actual pizza menu',quote:'Build an interactive aid',reads:[],spec:{on:'button',operation:'menu'}},{id:'delivery',type:'action',words:'Load the actual delivery windows',quote:'Build an interactive aid',reads:['requiredBy'],spec:{on:'button',operation:'delivery',arguments:{requiredBy:'requiredBy'}}}],questions:[]},
 equipment:{title:'Vocal kit hire',inputs:[{id:'from',label:'From',kind:'text',measure:'number',value:'16:15'},{id:'until',label:'Until',kind:'text',measure:'number',value:'22:30'},{id:'packageItems',label:'Package items',kind:'text',measure:'number',value:'package:1'},{id:'separateItems',label:'Separate items',kind:'text',measure:'number',value:'stand:1,cable10:1'},{id:'hireBudget',label:'Hire budget',kind:'count',measure:'money',value:2000,min:0,max:100000}],constants:[],requirements:[{id:'preserve',text:'Load the actual rental catalogue and whole-basket quotes and compare the alternatives',sources:['task'],needs:['catalogue','quote']}],needs:[{id:'catalogue',type:'action',words:'Load the rental catalogue',quote:'Build an interactive aid',reads:['from','until'],spec:{on:'button',operation:'equipment',arguments:{from:'from',until:'until'}}},{id:'quote',type:'action',words:'Load whole-basket quotes',quote:'Build an interactive aid',reads:['packageItems','from','until'],spec:{on:'button',operation:'quote',arguments:{items:'packageItems',from:'from',until:'until'}}}],questions:[]}
};
const budgetJourneyRegions='<classes>export class SetCommitted {value: number;} export class SetApproved {value: number;}</classes><fields>committed: number = 19750; approved: number = 18000; invalid: boolean = false; difference: number = state.committed - state.approved; status: string = statusOf(state.difference as number);</fields><functions>export function statusOf(value: number): string { if (value > 0) { return "Over"; } if (value < 0) { return "Under"; } return "Equal"; } export function setCommitted(state: AppState, action: SetCommitted): AppState { if (action.value < 0 || Math.floor(action.value) !== action.value) { return {invalid: true}; } return {committed: action.value, invalid: false}; } export function setApproved(state: AppState, action: SetApproved): AppState { if (action.value < 0 || Math.floor(action.value) !== action.value) { return {invalid: true}; } return {approved: action.value, invalid: false}; }</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.NumberField(label: "Committed", value: state.committed, minimum: 0, maximum: 9007199254740000, step: 1, onChange: action app.SetCommitted {value: payload}) ui.NumberField(label: "Approved", value: state.approved, minimum: 0, maximum: 9007199254740000, step: 1, onChange: action app.SetApproved {value: payload}) When(!state.invalid){When(state.difference_ready){ui.NumberText(value: state.difference_display, suffix: " EUR cents")} When(state.status_ready){ui.Text(text: state.status_display)}}}}</view>';
const departureJourneyRegions='<classes>import * as trip from "host/trip"; export class Load {sequence: number;} export class Loaded {accepted: boolean; travel?: number; code?: string; message?: string;} export class SetDistance {value: number;} export class SetStart {value: number;} export class SetUnloading {value: number;} export class SetInspection {value: number;}</classes><fields>distance: number = 12; start: number = 960; unloading: number = 15; inspection: number = 10; travel: number = 0; loaded: boolean = false; invalid: boolean = false; departure: number = state.start - state.unloading - state.travel; nextInspection: number = (state.departure as number) - state.inspection;</fields><functions>export function startLoad(state: AppState, action: Load): AppState { return {}; } export async function load(state: AppState, action: Load): Promise<Loaded> { if (state.distance < 1 || Math.floor(state.distance) !== state.distance) { return {accepted: false, code: "INVALID", message: "Invalid distance"}; } let travel: number = await trip.estimate(state.distance); return {accepted: true, travel: travel}; } export function loaded(state: AppState, action: Loaded): AppState { if (!action.accepted) { return {invalid: true, loaded: false}; } let travel: number = state.travel; if (action.travel !== undefined) { travel = action.travel as number; } return {travel: travel, loaded: true, invalid: false}; } export function setDistance(state: AppState, action: SetDistance): AppState { if (action.value < 1 || Math.floor(action.value) !== action.value) { return {invalid: true, loaded: false}; } if (action.value === state.distance) { return {invalid: false}; } return {distance: action.value, loaded: false, invalid: false, travel: 0}; } export function setStart(state: AppState, action: SetStart): AppState { return {start: action.value}; } export function setUnloading(state: AppState, action: SetUnloading): AppState { return {unloading: action.value}; } export function setInspection(state: AppState, action: SetInspection): AppState { return {inspection: action.value}; }</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.NumberField(label: "Start", value: state.start, minimum: 0, maximum: 1439, step: 1, onChange: action app.SetStart {value: payload}) ui.NumberField(label: "Distance", value: state.distance, minimum: 1, maximum: 1000, step: 1, onChange: action app.SetDistance {value: payload}) ui.NumberField(label: "Unloading", value: state.unloading, minimum: 0, maximum: 120, step: 1, onChange: action app.SetUnloading {value: payload}) ui.NumberField(label: "Inspection", value: state.inspection, minimum: 0, maximum: 120, step: 1, onChange: action app.SetInspection {value: payload}) ui.Button(text: "Load travel estimate", value: 0, onClick: action app.Load {sequence: payload}) When(state.loaded && !state.invalid){When(state.departure_ready){ui.NumberText(value: state.departure_display, prefix: "Departure ", suffix: " min")} When(state.nextInspection_ready){ui.NumberText(value: state.nextInspection_display, prefix: "Inspection ", suffix: " min")}} When(!state.loaded){ui.Text(text: "Travel estimate not loaded")}}}</view>';
const foodJourneyRegions='<classes>import * as pizza from "host/pizza"; export class LoadMenu {sequence: number;} export class MenuLoaded {accepted: boolean; rows?: Record<string, unknown>[]; code?: string; message?: string;} export class LoadDelivery {sequence: number;} export class DeliveryLoaded {accepted: boolean; rows?: Record<string, unknown>[]; code?: string; message?: string;} export class SetPizzas {value: number;} export class SetBudget {value: number;}</classes><fields>requiredBy: string = "18:30"; pizzas: number = 6; budget: number = 8000; invalid: boolean = false; menuRows: Record<string, unknown>[] = []; windows: Record<string, unknown>[] = []; menuReady: boolean = false; deliveryReady: boolean = false; total: number = 0; feasible: boolean = false; status: string = "pending";</fields><functions>export function foodTotal(menu: Record<string, unknown>[], windows: Record<string, unknown>[], pizzas: number): number { if (pizzas < 2 || menu.length < 2 || windows.length < 1) { return -1; } let vegan: number = menu[0].cents as number; let regular: number = menu[1].cents as number; let fee: number = windows[0].deliveryCents as number; let meets: boolean = windows[0].meetsRequirement as boolean; if (!meets) { return -1; } return vegan * 2 + regular * (pizzas - 2) + fee; } export function foodStatus(total: number, budget: number): string { if (total < 0) { return "unavailable"; } if (total > budget) { return "infeasible"; } return "feasible"; } export function startMenu(state: AppState, action: LoadMenu): AppState { return {}; } export async function loadMenu(state: AppState, action: LoadMenu): Promise<MenuLoaded> { let rows: Record<string, unknown>[] = await pizza.menu(); return {accepted: true, rows: rows}; } export function menuLoaded(state: AppState, action: MenuLoaded): AppState { if (!action.accepted) { return {menuReady: false, status: "unavailable"}; } let rows: Record<string, unknown>[] = state.menuRows; if (action.rows !== undefined) { rows = action.rows as Record<string, unknown>[]; } let total: number = foodTotal(rows, state.windows, state.pizzas); return {menuRows: rows, menuReady: true, total: total, feasible: total >= 0 && total <= state.budget, status: foodStatus(total, state.budget)}; } export function startDelivery(state: AppState, action: LoadDelivery): AppState { return {}; } export async function loadDelivery(state: AppState, action: LoadDelivery): Promise<DeliveryLoaded> { let rows: Record<string, unknown>[] = await pizza.delivery(state.requiredBy); return {accepted: true, rows: rows}; } export function deliveryLoaded(state: AppState, action: DeliveryLoaded): AppState { if (!action.accepted) { return {deliveryReady: false, status: "unavailable"}; } let rows: Record<string, unknown>[] = state.windows; if (action.rows !== undefined) { rows = action.rows as Record<string, unknown>[]; } let total: number = foodTotal(state.menuRows, rows, state.pizzas); return {windows: rows, deliveryReady: true, total: total, feasible: total >= 0 && total <= state.budget, status: foodStatus(total, state.budget)}; } export function setPizzas(state: AppState, action: SetPizzas): AppState { if (action.value < 0 || Math.floor(action.value) !== action.value) { return {invalid: true, status: "invalid"}; } let total: number = foodTotal(state.menuRows, state.windows, action.value); return {pizzas: action.value, invalid: false, total: total, feasible: total >= 0 && total <= state.budget, status: foodStatus(total, state.budget)}; } export function setBudget(state: AppState, action: SetBudget): AppState { if (action.value < 0 || Math.floor(action.value) !== action.value) { return {invalid: true, status: "invalid"}; } let total: number = foodTotal(state.menuRows, state.windows, state.pizzas); return {budget: action.value, invalid: false, total: total, feasible: total >= 0 && total <= action.value, status: foodStatus(total, action.value)}; }</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Button(text: "Load menu", value: 0, onClick: action app.LoadMenu {sequence: payload}) ui.Button(text: "Load windows", value: 0, onClick: action app.LoadDelivery {sequence: payload}) ui.NumberField(label: "Pizzas", value: state.pizzas, minimum: 0, maximum: 12, step: 1, onChange: action app.SetPizzas {value: payload}) ui.NumberField(label: "Budget cents", value: state.budget, minimum: 0, maximum: 100000, step: 1, onChange: action app.SetBudget {value: payload}) When(!state.invalid && state.total > 0){ui.NumberText(value: state.total, suffix: " cents")} When(!state.invalid){ui.Text(text: state.status)}}}</view>';
const equipmentJourneyRegions='<classes>import * as rental from "host/rental"; export class LoadEquipment {sequence: number;} export class EquipmentLoaded {accepted: boolean; rows?: Record<string, unknown>[]; code?: string; message?: string;} export class LoadQuotes {sequence: number;} export class QuotesLoaded {accepted: boolean; packageCents?: number; separateCents?: number; deposit?: number; packageAvailable?: boolean; separateAvailable?: boolean; code?: string; message?: string;} export class SetFrom {value: string;} export class SetUntil {value: string;} export class SetBudget {value: number;}</classes><fields>from: string = "16:15"; until: string = "22:30"; packageItems: string = "package:1"; separateItems: string = "stand:1,cable10:1"; hireBudget: number = 2000; invalid: boolean = false; equipmentRows: Record<string, unknown>[] = []; equipmentReady: boolean = false; quoteReady: boolean = false; packageCents: number = 0; separateCents: number = 0; deposit: number = 0; feasible: boolean = false; status: string = "pending";</fields><functions>export function hireStatus(packageCents: number, separateCents: number, packageAvailable: boolean, separateAvailable: boolean, budget: number): string { if (!packageAvailable || !separateAvailable) { return "unavailable"; } if (packageCents > budget || separateCents > budget) { return "infeasible"; } return "feasible"; } export function startEquipment(state: AppState, action: LoadEquipment): AppState { return {}; } export async function loadEquipment(state: AppState, action: LoadEquipment): Promise<EquipmentLoaded> { let rows: Record<string, unknown>[] = await rental.equipment(state.from, state.until); return {accepted: true, rows: rows}; } export function equipmentLoaded(state: AppState, action: EquipmentLoaded): AppState { if (!action.accepted) { return {equipmentReady: false, status: "unavailable"}; } let rows: Record<string, unknown>[] = state.equipmentRows; if (action.rows !== undefined) { rows = action.rows as Record<string, unknown>[]; } if (rows.length < 3) { return {equipmentRows: rows, equipmentReady: false, status: "unavailable"}; } let packageId: string = rows[0].id as string; let standId: string = rows[1].id as string; let cableId: string = rows[2].id as string; return {equipmentRows: rows, equipmentReady: true, packageItems: packageId + ":1", separateItems: standId + ":1," + cableId + ":1"}; } export function startQuotes(state: AppState, action: LoadQuotes): AppState { return {}; } export async function loadQuotes(state: AppState, action: LoadQuotes): Promise<QuotesLoaded> { if (!state.equipmentReady) { return {accepted: false, code: "NOT_LOADED", message: "Load the catalogue first"}; } let pkg: Record<string, unknown> = await rental.quote(state.packageItems, state.from, state.until); let sep: Record<string, unknown> = await rental.quote(state.separateItems, state.from, state.until); return {accepted: true, packageCents: pkg.cents as number, separateCents: sep.cents as number, deposit: pkg.depositCents as number, packageAvailable: pkg.available as boolean, separateAvailable: sep.available as boolean}; } export function quotesLoaded(state: AppState, action: QuotesLoaded): AppState { if (!action.accepted) { return {quoteReady: false, status: "unavailable"}; } let pkg: number = action.packageCents as number; let sep: number = action.separateCents as number; let available: boolean = (action.packageAvailable as boolean) && (action.separateAvailable as boolean); return {quoteReady: true, packageCents: pkg, separateCents: sep, deposit: action.deposit as number, feasible: available && pkg <= state.hireBudget && sep <= state.hireBudget, status: hireStatus(pkg, sep, action.packageAvailable as boolean, action.separateAvailable as boolean, state.hireBudget)}; } export function setFrom(state: AppState, action: SetFrom): AppState { return {from: action.value, quoteReady: false, packageCents: 0, separateCents: 0, deposit: 0, feasible: false, status: "stale"}; } export function setUntil(state: AppState, action: SetUntil): AppState { return {until: action.value, quoteReady: false, packageCents: 0, separateCents: 0, deposit: 0, feasible: false, status: "stale"}; } export function setBudget(state: AppState, action: SetBudget): AppState { if (action.value < 0 || Math.floor(action.value) !== action.value) { return {invalid: true, status: "invalid"}; } let expected: number = state.packageCents; let combined: number = state.separateCents; let available: boolean = state.quoteReady && state.feasible; return {hireBudget: action.value, invalid: false, feasible: state.quoteReady && expected <= action.value && combined <= action.value, status: state.quoteReady ? hireStatus(expected, combined, true, true, action.value) : "pending"}; }</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Button(text: "Load catalogue", value: 0, onClick: action app.LoadEquipment {sequence: payload}) ui.Button(text: "Load quotes", value: 0, onClick: action app.LoadQuotes {sequence: payload}) ui.TextField(label: "From", value: state.from, onChange: action app.SetFrom {value: payload}) ui.TextField(label: "Until", value: state.until, onChange: action app.SetUntil {value: payload}) ui.NumberField(label: "Hire budget cents", value: state.hireBudget, minimum: 0, maximum: 100000, step: 1, onChange: action app.SetBudget {value: payload}) When(!state.invalid && state.quoteReady){ui.NumberText(value: state.packageCents, prefix: "Package ", suffix: " cents") ui.NumberText(value: state.separateCents, prefix: "Separate ", suffix: " cents") ui.NumberText(value: state.deposit, prefix: "Deposit ", suffix: " cents")} When(!state.invalid){ui.Text(text: state.status)}}}</view>';
const wholeBindingRegions='<classes>import * as facts from "demo/facts"; export class Submit {sequence: number;} export class Stored {accepted: boolean; value?: number;}</classes><fields>value: number = 3; recorded: number = 0; status: string = "idle";</fields><functions>export function submit(state: AppState, action: Submit): AppState {return {value: state.value, recorded: state.recorded, status: state.status};} export async function recordValue(state: AppState, action: Submit): Promise<Stored> {let written: number = await facts.write(state.value); return {accepted: true, value: written};} export function stored(state: AppState, action: Stored): AppState {if (action.accepted) {let written: number = state.recorded; if (typeof action.value === "number") {written = action.value as number;} return {value: state.value, recorded: written, status: "stored"};} return {value: state.value, recorded: state.recorded, status: "refused"};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Button(text: "Record", value: 0, onClick: action app.Submit {sequence: payload}) ui.Text(text: state.status)}}</view>';
const {providerContract,textContract,factsContract,catalogueContract,journeyContracts,declaration}=require('./fixtures/provider-contract.js');
const rendererContract=require('./fixtures/renderer-contract.js');
const providerDeclarations=contracts=>Object.fromEntries(contracts.map(c=>[c.module,declaration(c)]));
const regions='<classes>export class Change {value: number;}</classes><fields>value: number = 3;</fields><functions>export function change(state: AppState, action: Change): AppState {return {value: action.value};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Text(text: "Retained authored text 😀") ui.NumberField(label: "Value", value: state.value, minimum: 0, maximum: 999, step: 1, onChange: action app.Change {value: payload})}}</view>';
// A complete region set with a missing condition operand: real syntax failure, not an obsolete ban
// on unbraced bodies. Local repair must preserve the other authored bytes.
const invalidConditionRegions=regions.replace('{return {value: action.value};}','{if (state.value >) return {value: 9}; return {value: action.value};}');
// The same draft obeying the compiled split scope: one section per missing need, in plan order, so no
// two missing behaviors are merged into one section.
const splitRegions='<classes>export class Change {value: number;}</classes><fields>value: number = 3;</fields><functions>export function change(state: AppState, action: Change): AppState {return {value: action.value};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Section(title: "Highlight"){ui.Text(text: "Highlighted message", style: "heading") ui.NumberField(label: "Value", value: state.value, minimum: 0, maximum: 999, step: 1, onChange: action app.Change {value: payload})} ui.Section(title: "Second"){ui.Text(text: "Other highlighted message", style: "heading")}}}</view>';
// One independently refused need's writing unit: one section per writer response, never several
// refused needs merged into one response.
const splitNeedRegions=title=>'<classes></classes><fields>label_'+title.toLowerCase()+': string = "'+title+'";</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Section(title: state.label_'+title.toLowerCase()+'){ui.Text(text: "'+title+' message", style: "heading")}}}</view>';
// A field region whose closing brace has no opening: the production parser's verdict carries no
// compiler excerpt of its own, so the region's own source is what repair stagnation reads.
const unbalancedFieldRegions=regions.replace('value: number = 3;','value: number = 3;}');
// A declaration region holding executable top-level source: the same excerptless verdict family,
// reported against the classes region the parser iterates.
const executableTopLevelRegions=regions.replace('<classes>export class Change {value: number;}</classes>','<classes>export class Change {value: number;} let probe: number = 3;</classes>');
// The four response regions of a draft, in the order the internal digest serializes them.
function regionForm(source){const part=name=>source.split('<'+name+'>')[1].split('</'+name+'>')[0];return {classes:part('classes'),fields:part('fields'),functions:part('functions'),view:part('view')};}
// A scene section implements the compiled scene lifecycle: one snapshot per read input taken by a
// guarded start, one one-way settle guarded by the settled marker, and a Surface whose picture the frame
// reducer advances. The identities below are the issued `scene.contract` ones for the plan's scene need.
const sceneRegions='<classes>import * as graphics from "embedding/graphics"; export class Start {value: number;} export class Frame {delta: number;}</classes><fields>snapshot_scene_value: number = 0; snapshot_scene_active: boolean = false; started_scene: boolean = false; settled_scene: boolean = false; frames_scene: number = 0; scene_shapes: graphics.Shape[] = [];</fields><functions>export function shapesAt(frame: number): graphics.Shape[] {let shapes: graphics.Shape[] = [{tag: "rect", x: frame, y: 0, width: 20, height: 20, color: "#3366ff"}]; return shapes;} export function start(state: AppState, action: Start): AppState {if (state.started_scene && !state.settled_scene) {return {};} if (state.value_ready) { return {started_scene: true, settled_scene: false, frames_scene: 0, snapshot_scene_value: (state.value as number), snapshot_scene_active: state.active, scene_shapes: shapesAt(0)}; } return {};} export function frame(state: AppState, action: Frame): AppState {if (state.settled_scene) {return {};} let next: number = state.frames_scene+1; let done: boolean = next >= 30; return {frames_scene: next, settled_scene: done, scene_shapes: shapesAt(next)};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Surface(width: 200, height: 200, shapes: state.scene_shapes, onFrame: action app.Frame {delta: payload}) ui.Button(text: "Start", onClick: action app.Start {value: payload})}}</view>';
// A section that reaches the per-Experience store from a reducer: the call sits outside every effect
// position, so admission refuses it before emission instead of asking the writer to repair it.
// A whole custom chat draft: two labelled sections and no root header, which is the compact shape the
// target admits, with its hero inside the first section where the headerless ban permits it. The draft
// beside it carries a root SectionHeader, which is what the assembled source constraint refuses.
// The gap owns a Record field; its presence predicate must survive field qualification and pair compilation.
const presenceRegions=regions.replace('value: number = 3;','value: number = 3; row: Record<string, string> = {};')
 .replace('ui.Text(text: "Retained authored text 😀")','When(has(state.row.entry)) { ui.Text(text: "Entry present") } Else { ui.Text(text: "Retained authored text 😀") }');
const chatRegions='<classes></classes><fields>shown: string = "Retained authored text 😀";</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.Section(title: "One"){ui.Hero(title: "Outcome")ui.Text(text: state.shown)}ui.Section(title: "Two"){ui.Text(text: "Second section")}}}</view>';
const chatSectionHeaderRegions='<classes></classes><fields>shown: string = "Retained authored text 😀";</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.SectionHeader(title: "Chat outcome")ui.Text(text: state.shown)}}</view>';
const storeRegions='<classes>import * as storage from "host/storage";export class Change {value: number;}</classes><fields>value: number = 1;</fields><functions>export function change(state: AppState, action: Change): AppState { storage.save("value", "draft"); return {value: action.value}; }</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.NumberField(label: "Value", value: state.value, minimum: 0, maximum: 9, step: 1, onChange: action app.Change {value: payload})}}</view>';
// A section whose declaration region imports a module outside the permitted surface.
const importRegions='<classes>import * as console from "std/console";export class Change {value: number;}</classes><fields>value: number = 1;</fields><functions>export function change(state: AppState, action: Change): AppState {return {value: action.value};}</functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){ui.NumberField(label: "Value", value: state.value, minimum: 0, maximum: 9, step: 1, onChange: action app.Change {value: payload})}}</view>';
// The live-need production case of the alignment stage: one live need no accepted choice fills is issued
// its eligible catalogue sections in both Select batches, alignment asks it alone at the copied
// live-alignment threshold with exactly the kinds that publish the value it publishes, and the 0.65 answer
// admits the measurement section through to assembly (generation-recovery-and-source-editing "Alignment";
// catalogue-sections "Catalogue kind contract" Eligibility).
function assertLiveAlignment(asks,snapshot,acceptedSource,alignmentAsks,alignmentQuestions){
 assert.equal(snapshot.error,null,'alignment-live '+JSON.stringify(snapshot.error));
 assert(snapshot.result.candidateId,'alignment-live must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
 const stages=asks.map(r=>r.stage);
 // Alignment sits after both selection batches and before Fill.
 assert(stages.indexOf('selection-second')<stages.indexOf('alignment'),stages.join(','));
 assert(stages.indexOf('alignment')<stages.indexOf('content'),stages.join(','));
 const first=JSON.parse(asks.find(r=>r.stage==='selection-first').questions);
 const issued=first.filter(q=>q.id==='meter');
 assert.equal(issued.length,1,'a live need issued no implementation question: '+JSON.stringify(first.map(q=>q.id)));
 assert(issued[0].options.some(o=>o.id==='cat_meter_reading_status'),'the live need was offered no catalogue section in Select: '+JSON.stringify(issued[0].options.map(o=>o.id)));
 assert.equal(alignmentAsks,1,'one live-alignment batch: '+JSON.stringify(alignmentQuestions));
 const round=alignmentQuestions[0];
 assert.deepEqual(round.map(q=>q.id),['align_meter'],'the open live need is asked in plan order: '+JSON.stringify(alignmentQuestions));
 assert.equal(round[0].decision,'live-alignment');assert.equal(round[0].threshold,0.65);
 const offered=round[0].options.map(o=>o.id);
 assert(offered.includes('cat_meter_reading_status'),'the live need was not offered the measurement section: '+offered.join(','));
 assert(offered.includes('cat_meter_live_figure'),'the live need was not offered the public-figure section: '+offered.join(','));
 // A kind that publishes no port of the need's value type cannot carry that value, so it is never offered
 // for the need and is never a candidate the 0.65 decision could admit.
 assert(!offered.includes('cat_meter_metrics')&&!offered.includes('cat_meter_spotlight')&&!offered.includes('cat_meter_note')&&!offered.includes('cat_meter_timer'),'a section publishing no value was offered for a live need: '+offered.join(','));
 assert.equal(offered.at(-1),'unavailable');
 // The accepted section is the measurement section's own emitted fragment, not a substitute display.
 assert(acceptedSource.deal.includes('f_section_meter_latest'),'the accepted live section did not reach assembly: '+acceptedSource.deal.slice(0,900));
 assert(acceptedSource.dealui.includes('ui.NumberStat(label: "kW"'),'the accepted measurement section did not render its unit: '+acceptedSource.dealui.slice(0,900));
 assert(!acceptedSource.dealui.includes('meter: missing'),'the accepted live need is still reported missing');
}
// The whole-writing fallback issues the plan's one action need as a typed operation over the state field
// its own draft declares, so the disclosed provider effect assembles against that one operation and the
// composed pair carries its admission, its currentness prerequisites and its revision.
function assertWholeBindings(asks,snapshot,acceptedSource,acceptedMetadata){
 assert.equal(snapshot.error,null,'whole-bindings '+JSON.stringify(snapshot.error));
 assert(snapshot.result.candidateId,'whole-bindings must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
 assert.deepEqual(asks.map(r=>r.stage),['planning','requirement-review','selection-second','selection-second','custom-whole','coverage'],'the fallback route did not issue and write the operation: '+JSON.stringify(asks.map(r=>r.stage)));
 assert(acceptedSource.deal.includes('import * as f_whole_facts from "demo/facts";'),'the written effect does not reach the disclosed contract module: '+acceptedSource.deal.slice(0,900));
 assert(acceptedSource.deal.includes('await f_whole_recordValue(state, action)'),'the composed effect does not run the writer\'s provider effect');
 assert(/export async function effect_f_whole_Submit\(state: AppState, action: f_whole_Submit\): Promise<f_whole_Admission_Submit>/.test(acceptedSource.deal),'the linked effect was emitted without its composed admission: '+acceptedSource.deal.slice(0,1200));
 assert(acceptedSource.deal.includes('return admitOperation(state, stamped, "record", state.sequence_record+1, "Submit", expiresAt0, admittedAt, period0);'),'the admission does not record the plan operation: '+acceptedSource.deal.slice(0,2000));
 assert(acceptedSource.deal.includes('session.absolute("demo/facts","write")'),'the operation reads no currentness window from the Session');
 assert(/  revision_record: number;/.test(acceptedSource.deal)&&/  expires_record: number;/.test(acceptedSource.deal)&&/  expired_record: boolean;/.test(acceptedSource.deal)&&/  period_record: number;/.test(acceptedSource.deal),'the operation was emitted without its revision, expiry and period prerequisites: '+acceptedSource.deal.slice(0,2000));
 const operations=acceptedMetadata.operations.filter(operation=>operation.id==='record');
 assert.equal(operations.length,1,'the issued binding backed no operation: '+JSON.stringify(acceptedMetadata.operations));
 assert.deepEqual(operations[0].arguments,{value:'value'},'the operation does not construct its argument from the issued source');
 assert.deepEqual(operations[0].dependencies,['f_whole_value'],'the operation lost the argument\'s dependency set');
 assert.equal(operations[0].owner,'','the issued operation is not a plan binding');
 const slots=acceptedMetadata.slots.filter(slot=>slot.need==='record');
 assert.equal(slots.length,1,'the plan action need issued no slot: '+JSON.stringify(acceptedMetadata.slots));
 assert.equal(slots[0].action,'record','the slot names no issued operation: '+JSON.stringify(slots[0]));
}
async function run(mode){
 if(transport)transport.reset(); // one compiler-artifact lifetime per generation, even for equal contracts
 // The frozen target is host configuration, chosen per request and never derived from source.
 frozenTarget=mode==='classified-chat'||mode==='chat-projection'||mode==='chat-orphan'||mode==='chat-whole'||mode==='chat-omitted-whole'||mode==='chat-edited'||mode==='chat-edited-broken'?'chat':'screen';
 // Published output is replaced only by a validated candidate compile; no previous mode survives.
 fs.rmSync(path.join(root,'build/v08-cutover/composed-executable'),{recursive:true,force:true});
 // The production host's capabilityDeclarations text for the one contract this mode declares.
 const hasProvider=['fallback-read','scalar-read','provider-text','selection-first-empty-parts','classified-whole','success','decisions-binding','decisions-deadline','decisions-quote-exact','decisions-quote-fabricated','trigger-settled'].includes(mode);
 const hasText=mode.startsWith('text-generation')||mode==='provider-text'||mode==='selection-first-empty-parts';
 // The whole-writing fallback binds one requested operation to the disclosed record contract, so its one
 // frozen module is the declaration the planning prompt and the compiled pair carry.
 const hasFacts=mode==='whole-bindings';
 const hasCatalogue=mode==='structured-chain';
 const journey=mode.startsWith('journey-')?mode.slice(8):'';
 // The ambiguous-operation mode declares two frozen contracts that supply the same operation name; every
 // other mode declares its one provider part, its text capability or both.
 const alternateContract={...providerContract,module:'host/alternate',description:'Alternate fixture read'};
 const contracts=mode.startsWith('journey-')?(journeyContracts[journey]?[journeyContracts[journey]]:[]):mode==='decisions-binding'?[providerContract,alternateContract]:hasCatalogue?[catalogueContract]:hasFacts?[factsContract]:hasText&&hasProvider?[providerContract,textContract]:hasText?[textContract]:hasProvider?[providerContract]:[];
 const authoredRegions=hasProvider?regions.replace('<classes>','<classes>import * as probe from "host/probe";'):regions;
 const productionPrompt=hasProvider&&!hasText&&mode!=='decisions-binding'?cp.execFileSync('java',['-cp',javaWithKotlin,'ProviderDeclaration','prompt'],{encoding:'utf8'}).trim():'';
 // The alignment modes share one fixture plan; the live case carries one live need instead of that plan's
 // content needs, so its eligible catalogue sections are what alignment decides.
 const alignmentModePlan=mode==='alignment-live'?liveSectionPlan:alignmentPlan;
 let chosenPlan=mode.startsWith('journey-')?journeyPlans[mode.slice(8)]:mode==='structured-chain'?structuredChainPlan:['retained','retained-delegated','repeated'].includes(mode)?retainedPlan:mode==='decisions-binding'?bindingDecisionPlan:mode==='decisions-quote-exact'?exactActionQuotePlan:mode==='decisions-quote-fabricated'?fabricatedActionQuotePlan:mode==='quote-whole'?wholeQuotePlan:mode==='quote-gap'?gapQuotePlan:mode==='decisions-deadline'?deadlinePlan:mode==='decisions-multistep'?multistepPlan:mode==='decisions-addition'?additionPlan:mode==='decisions-covered-need'?coveredRequirementPlan:mode==='catalogue-owned'?catalogueOwnedPlan:mode==='catalogue-owned-unchecked'?catalogueUncheckedPlan:mode==='catalogue-owned-fabricated'||mode==='catalogue-authored-minority'?catalogueFabricatedPlan:mode==='owned-alignment'?alignmentFabricatedPlan:mode==='provider-text'?providerTextPlan:mode==='selection-first-empty-parts'?providerTextPlan:mode.startsWith('requirement-work')?requirementWorkPlan:mode.startsWith('catalogue-body-two')?bodyTwoPlan:mode.startsWith('structural-')?structuralPlan:mode==='units-rejected'?wrongUnitPlan:mode==='text-generation'?textPlan:mode==='text-generation-sections'?textSectionsPlan:mode==='trigger-settled'?triggerSettledPlan:mode==='events-open'?eventsOpenPlan:mode==='events-written'?eventsWrittenPlan:mode.startsWith('events')?eventsPlan:mode==='classified-part-gap'?mixedPlan:mode.startsWith('region-')?mixedPlan:mode==='lookup-twins'?lookupTwinPlan:mode.startsWith('lookup-refused-partial')?lookupRefusalPlan:mode.startsWith('catalogue-body')?bodyPlan:mode==='question-cancelled'?questionPlan:mode.startsWith('lookup-')?lookupPlan:mode==='chat-projection'||mode==='chat-omitted-whole'?chatPlan:mode==='chat-orphan'?chatOrphanPlan:['ordinary','gap-ownership','repair','assembled-recovery','construction-failure','store-reducer','assembly-imports'].includes(mode)||mode.startsWith('admission-')||mode.startsWith('classified-')?ordinaryPlan:mode==='catalogue'||mode==='selection-first-empty'?cataloguePlan:mode==='recovery-reader'?recoveryReaderPlan:mode==='catalogue-empty'?catalogueEmptyPlan:mode==='catalogue-pair'?cataloguePairPlan:mode==='catalogue-sections'?catalogueSectionsPlan:mode==='catalogue-readonly'?catalogueReadonlyPlan:mode==='catalogue-readonly-empty'?catalogueReadonlyEmptyPlan:mode==='catalogue-undisclosed'||mode==='recovery-addition'?catalogueUndisclosedPlan:mode==='catalogue-refused'?catalogueUndisclosedPlan:mode==='fallback-read'?{...scalarPlan,needs:[...scalarPlan.needs,...fixturePlan.needs]}:mode==='scalar-read'?scalarPlan:mode==='alignment-separate'?cataloguePlan:mode==='alignment-once'?alignmentOncePlan:mode.startsWith('alignment')?alignmentModePlan:(['mixed','partial','truncated','empty-length','empty-stop'].includes(mode)||FRAGMENT_FAULTS.has(mode))?mixedPlan:fixturePlan; if(mode==='whole-bindings'){chosenPlan=wholeBindingPlan;} const context=vm.createContext({sources,frozenTarget});
 for(const name of ['sandbox.js','generation-contracts.js','protocol-contracts.js','protocol-host.js','generation-session.js'])vm.runInContext(fs.readFileSync(path.join(assets,'embedding/bindings',name),'utf8'),context);
 const intent=mode.startsWith('journey-')?journeyByName[mode.slice(8)].intent:mode==='structured-chain'?'Load the menu rows and quote the basket':mode.startsWith('requirement-work')?'Double the edited value and show the reviewed outcome':mode.startsWith('catalogue-body-two')?'Count down the disclosed span and select the disclosed row':mode==='trigger-settled'?'Double the edited value and log the doubled value when the clock ends and when a row is tapped':mode==='whole-bindings'?'Record the edited value with the disclosed provider':mode==='catalogue-pair'?'Select the disclosed row, show its detail, advance the route stops and show completion':mode==='catalogue-owned'?'Keep the disclosed note: Remember the milk':mode.startsWith('classified-')?'Let the user draw freely on the canvas':mode==='chat-projection'||mode==='chat-omitted-whole'||mode==='chat-orphan'?'Show the disclosed messages as a chat':mode.startsWith('catalogue-body')?'Count down the disclosed span':mode.startsWith('structural-')?'Show the disclosed facts':'Double the edited value';
 // Positive catalogue, text and lookup fixtures request the content that they intend to quote.
 // Keep the fabricated/absent quote controls on their deliberately different frozen requests.
 const exactContentPlans=[catalogueEmptyPlan,catalogueSectionsPlan,catalogueReadonlyPlan,catalogueReadonlyEmptyPlan,catalogueUndisclosedPlan,textPlan,textSectionsPlan,providerTextPlan,chatPlan,chatOrphanPlan,lookupPlan,lookupTwinPlan,lookupRefusalPlan,recoveryReaderPlan];
 const explicitContent=exactContentPlans.includes(chosenPlan);
 const contentPhrases=explicitContent?chosenPlan.needs.filter(need=>need.type==='content'&&!need.quote).map(need=>need.words):[];
 const requestIntent=mode.startsWith('catalogue-body')?(mode.startsWith('catalogue-body-two')?'Count down the disclosed span and select the disclosed row and double the edited value':'Count down the disclosed span and double the edited value'):chosenPlan===cataloguePlan?checklistRequest:[intent,...contentPhrases].join('. ');
 if(explicitContent)chosenPlan={...chosenPlan,needs:chosenPlan.needs.map(need=>contentPhrases.includes(need.words)&&need.type==='content'&&!need.quote?{...need,quote:need.words}:need)};
 const frozenIntent=mode==='catalogue-readonly'?requestIntent+' '+escapedCell:requestIntent;
 vm.runInContext(`protocolContexts.fixture={value:${JSON.stringify(mode.startsWith('journey-')?journeyByName[mode.slice(8)].context:mode==='catalogue-readonly'?JSON.stringify(catalogueReadonlyFacts):mode==='catalogue-pair'?cataloguePairFacts:mode==='catalogue-undisclosed'||mode==='recovery-addition'?JSON.stringify(catalogueUndisclosedFacts):mode==='catalogue-refused'?JSON.stringify(catalogueUndisclosedFacts):fixtureFacts)},schema:{kind:'record',fields:[],element:null,maximum:8192,minimumNumber:0,maximumNumber:0}};const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));runGeneration(factories,{intent:${JSON.stringify(frozenIntent)},context:{id:'fixture'},target:frozenTarget,clockIntervalMs:1000,clockToleranceMs:2000,capabilities:${JSON.stringify(contracts)}});`,context);
 let asks=[],checks=0,issued=0,editSeen=false,discarded=0,isolatedStarts=0,acceptedSource=null,acceptedMetadata=null,checkingContext=null,classificationAsks=0,surfaceAsks=0,alignmentAsks=0,alignmentQuestions=[],lookupBatches=[],catalogueBodyAsks=[],compiledPairs=[],requirementReviews=0;
 // The stages this run actually dispatched, in production order: the missing-need lookup is a mechanism
 // call rather than an inference ask, so the fill-order assertions need both in one sequence.
 let timeline=[];
 insertions=[];fragmentFaults=0;
 for(let turn=0;turn<2000;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  const snapshot=JSON.parse(vm.runInContext('generationSnapshot()',context));
  if(snapshot.done){
   if(mode==='question-cancelled'){assert.equal(snapshot.error.code,'CANCELLED','a cancelled question ended generation as a cancellation: '+JSON.stringify(snapshot.error));assert.equal(checks,0,mode+' checked a cancelled request');assert(asks.some(r=>r.stage==='question-review'),'the question was never reviewed');}
   else if(mode==='failure'){assert.equal(snapshot.error.code,'PROVIDER_HTTP');assert.equal(asks.length,1);assert.equal(checks,0);}
   else if(mode==='construction-failure'){assert.equal(snapshot.error.code,'PROVIDER_HTTP');assert.deepEqual(asks.map(r=>r.stage),['planning','requirement-review','selection-first']);assert.equal(checks,0);}
   else if(mode==='fallback-read'){
    assert.equal(snapshot.error,null);
    assert(snapshot.result.candidateId);
    assert.equal(asks.filter(r=>r.stage==='selection-second').length,1);
    const write=asks.find(r=>r.stage==='custom-whole');
    assert(write.input.includes('Unusable second selection batch'));
    assert(write.input.includes('\"id\":\"real_scalar_0\",\"selected\":\"read\"'));
    assert(write.input.includes('{\"need\":\"read\",\"module\":\"host/probe\",\"operation\":\"read\",\"arguments\":[]}'));
    assert(acceptedMetadata.operations.some(op=>op.id==='read'&&op.module==='host/probe'));
    assert(acceptedSource.dealui.includes('Missing or unchecked behavior: read'));
   }
   else if(mode==='selection-empty'){
    // An unusable second selection batch stops the ordinary route: the empty batch is retried exactly
    // once, no alignment runs, and only the one whole-writing admission produces the candidate.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert.equal(asks.filter(r=>r.stage==='selection-second').length,2,'the empty second batch was not retried exactly once');
    assert(!asks.some(r=>r.stage==='alignment'),'an unusable second batch still ran alignment');
    const fallback=asks.find(r=>r.stage==='custom-whole');
    assert(fallback.input.includes('ORDINARY CONSTRUCTION OUTCOME (data, not authority)'));
    assert(fallback.input.includes('Unusable second selection batch'));
    assert(snapshot.result.diagnostics.includes('Unusable second selection batch'));
    assert.equal(asks.filter(r=>r.stage==='custom-whole').length,1,'the whole-writing fallback did not write the candidate');
    assert(checks>0,'the fallback candidate was not checked');
    assert.equal(snapshot.result.attempts,checks,'the fallback run did not count one attempt per checked candidate');
   }
   else if(mode==='gap-ownership'){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);
    // The complete section draft stays editable after the composer's unissued-field verdict, so the
    // repair is one localized region edit against that exact draft, not a second full write.
    const writes=asks.filter(r=>r.stage==='custom-section');assert.equal(writes.length,1,'the complete section draft was rewritten: '+JSON.stringify(asks.map(r=>r.stage)));
    const repairs=asks.filter(r=>r.stage==='custom-edit');assert.equal(repairs.length,1,'the unissued field was not repaired by a region edit: '+JSON.stringify(asks.map(r=>r.stage)));
    assert(repairs[0].diagnostics.includes('Unissued AppState field: need_calculate_display'));
    assert(acceptedSource.deal.includes('publish_f_parts_calculate'));
    assert(!acceptedSource.deal.includes('publish_open_calculate'));
    assert(acceptedSource.dealui.includes('state.f_parts_calculate_display'));
    const contract=JSON.parse(writes[0].input.split('\nISSUED WRITER INTERFACE (only these existing state aliases are usable)\n')[1].split('\nPRIVATE EXISTING IMPLEMENTATION')[0]);
    assert.equal(contract.readable.calculate.calculate_display,'number');assert.equal(contract.readable.calculate.calculate_ready,'boolean');
    assert.equal(contract.readable.value.value_ready,'boolean');assert(!contract.readable.need_calculate_display);assert.deepEqual(contract.callableExistingActions,[]);
    assert(writes[0].input.startsWith('Emit compact executable application code'));
    const privateContext=JSON.parse(writes[0].input.split('\nPRIVATE EXISTING IMPLEMENTATION (context only; do not copy local field/action names)\n')[1].split('\nFROZEN TARGET')[0]);
    assert(privateContext.instances.every(i=>!Object.hasOwn(i,'definition')),'private context repeated issued source definitions');
    assert(writes[0].input.includes('WRITING STAGE\ncustom-section'),'the writer interface lost its stage: '+writes[0].input.slice(0,400));
    assert(writes[0].input.includes('UNMET REQUIREMENTS')&&writes[0].input.includes('PRESERVATION OBLIGATIONS')&&writes[0].input.includes('APPLICABLE CHECKED INTERFACES')&&writes[0].input.includes('RELEVANT SOURCE'),'the writer interface lost its stage-specific obligations: '+writes[0].input.slice(-2000));
    assert(writes[0].input.includes(fixtureFacts));
    const coverage=asks.find(a=>a.stage==='coverage');
    const evidence=JSON.parse(coverage.input.split('\nNEED → PRODUCER → VIEW EVIDENCE (issued context, not a coverage verdict)\n')[1].split('\nCURRENT ASSEMBLED SOURCE')[0]);
    assert(evidence.needs.find(n=>n.need==='calculate').producers.includes('parts'));
    assert.equal(evidence.owners.parts.qualifiedPrefix,'f_parts_');
   }
   else if(FRAGMENT_FAULTS.has(mode)){
    // A fragment mechanism failure the host did not evidence as a diagnostic about the writer's source
    // is an operational failure of the request: it authorizes no repair ask, no increased-reasoning ask
    // and no candidate check, so no accepted source is produced, replaced or overwritten.
    assert.equal(fragmentFaults,1,mode+': the injected failure never reached the fragment mechanism');
    assert(snapshot.error,mode+' did not fail: '+JSON.stringify(snapshot.result));
    assert.equal(snapshot.error.code,'FRAGMENT_FAULT',mode+' lost the classification: '+JSON.stringify(snapshot.error));
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));
    assert.equal(writes.length,1,mode+': a framework failure was rewritten as writer feedback: '+JSON.stringify(asks.map(r=>r.stage)));
    assert.equal(asks[asks.length-1].stage,writes[0].stage,mode+': an ask followed the failing write: '+JSON.stringify(asks.map(r=>r.stage)));
    assert(!asks.some(r=>r.thinking),mode+' issued an increased-reasoning repair ask');
    assert.equal(checks,0,mode+' checked a candidate from the failing request');
    assert.equal(compiledPairs.length,0,mode+' replaced the accepted source after the failure');
    assert.equal(acceptedSource,null,mode+' produced accepted source from a framework failure');
   }
   else if(mode==='truncated'){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));
    assert.deepEqual(writes.map(r=>r.maxTokens),[6000,8000]);
    assert.deepEqual(writes.map(r=>r.ask),[1,2]);assert.equal(new Set(writes.map(r=>r.operation)).size,1);
    assert(writes[1].diagnostics.includes('Truncated custom draft'));assert.equal(checks,1);
   }
   else if(mode==='ui-location'){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);assert.equal(checks,1);
    const edit=asks.find(r=>r.stage==='custom-edit');assert(edit);
    assert(edit.diagnostics.includes('fragment.dealui:'));assert(edit.diagnostics.includes('UI1016'));
    assert(edit.diagnostics.includes('SOURCE fragment.dealui UTF-16 ['));
    assert(edit.diagnostics.includes('ui.NumberText(value: state.value.toString())'));
    assert.equal(edit.maxTokens,2000);assert.equal(edit.thinking,false);
    assert.equal(asks.filter(r=>r.stage==='custom-whole').length,1);
   }
   else if(mode==='payload-feedback'){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);assert.equal(checks,2);
    const edit=asks.find(r=>r.stage==='custom-edit');assert(edit);
    assert(edit.diagnostics.includes('PAYLOAD_UNCONSUMED NumberField.onChange'));
    assert(edit.diagnostics.includes('This event supplies number'));
    assert(edit.diagnostics.includes('onChange: action app.f_whole_Change {field: payload}'));
    assert(edit.diagnostics.includes('bind row identity separately'));
    const write=asks.find(r=>r.stage==='custom-whole');assert(write);
    const rule=write.input.split('\nEMBEDDING EVENT RULE\n')[1].split('\nRESPONSE FORMAT\n')[0];
    assert(rule.includes('payload (scalar) or payload.field (structured) in at least one compatible nominal action field'));
    assert(rule.includes('Empty actions and bindings that use only constants or state fail this rule.'));
    assert(rule.includes('Bind row identity separately from an item field'));
    assert(rule.includes('For payload-free events such as BackHandler.onBack, bind an empty nominal action'));
    assert(edit.input.includes('\nEMBEDDING EVENT RULE\n'+rule+'\nCURRENT ISSUED SOURCE REVISION\n'));
    assert(!edit.input.includes('\nRESPONSE FORMAT\n'));
    assert(acceptedSource.dealui.includes('value: payload'));
    assert.equal(edit.maxTokens,2000);assert.equal(edit.thinking,false);
   }
   else if(mode.startsWith('format-')){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);assert.equal(checks,1);
    const writes=asks.filter(r=>r.stage==='custom-whole');assert.equal(writes.length,2);
    const contract=writes[0].input.split('\nRESPONSE FORMAT\n')[1];
    assert(contract&&writes.every(r=>r.input.endsWith(contract)));
    const guidance=writes[0].input.split('\nDEAL UI SYNTAX\n')[1].split('\nRESPONSE FORMAT\n')[0];
    assert(guidance.includes('It does not prove a present value is nonnull.'));
    assert(guidance.includes('Use Object.hasOwn only in DEAL code, not in views.'));
    const localDeal=writes[0].input.split('\nLOCAL DEAL SOURCE\n')[1].split('\nDEAL UI SYNTAX\n')[0];
    assert(localDeal.includes('The app alias belongs only in the Deal UI view'));
    assert(localDeal.includes('DEAL has no object spread. Return an explicit record'));
    const example=writerExample(writes[0].input);
    assert(example.includes('When(has(state.row.entry))')&&example.includes('Else When(')&&example.includes('Else {'));
    assert(example.includes('ForEach(state.rows, row: app.Row, key: row.id)')&&example.includes('decimals: 2'));
    assert(writes[1].input.includes('\nDEAL UI SYNTAX\n'+guidance+'\nRESPONSE FORMAT\n'));
    assert(writes[1].diagnostics.endsWith(contract));
    assert(writes[1].diagnostics.startsWith(mode==='format-empty'?'Empty view region.':'Unexpected text outside response regions.'));
    const edit=asks.find(r=>r.stage==='custom-edit');assert(edit);assert(edit.diagnostics.includes("Expected 'view'"));
    assert(edit.input.includes('\nDEAL UI SYNTAX\n'+guidance+'\nCURRENT ISSUED SOURCE REVISION\n'));
    assert(!edit.input.includes('\nRESPONSE FORMAT\n'));assert(!edit.diagnostics.includes('\nRESPONSE FORMAT\n'));
    assert(edit.input.includes('Return one raw JSON edit object only'));
    assert.equal(writerExample(edit.input),example);
    assert(edit.input.includes('\nLOCAL DEAL SOURCE\n'+localDeal+'\nDEAL UI SYNTAX\n'));
    assert.equal(edit.previous,'','an exact revision repair must not train on a rejected or superseded reply');
    assert.match(acceptedSource.dealui,/ForEach\(state\.f_whole_rows, row: app\.f_whole_Row, key: row\.id\)/);
    assert.deepEqual(writes.map(r=>[r.ask,r.maxTokens,r.thinking]),[[1,8000,false],[2,8000,false]]);
   }
   else if(mode==='syntax-guidance'){
    assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);assert.equal(checks,1);
    const edit=asks.find(r=>r.stage==='custom-edit');assert(edit);
    const feedback=edit.diagnostics;
    assert(feedback.includes('functions.fragment.deal:'),feedback);
    assert(feedback.includes('E1037')&&feedback.includes('GUIDANCE E1037:'),feedback);
    assert(feedback.includes('Provide the intended expression; no value or execution path is inferred from recovery.'),feedback);
    assert(feedback.includes('SOURCE functions.fragment.deal UTF-16 ['),feedback);
    assert(feedback.includes('let pending: number = ;'),feedback);
    assert.equal(edit.maxTokens,2000);assert.equal(edit.thinking,false);
    assert.equal(asks.filter(r=>r.stage==='custom-whole').length,1);
   }
   else if(mode==='edit-recovery'){
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'checked-2');
    const edits=asks.filter(r=>r.stage==='custom-edit');assert.equal(edits.length,3);
    assert(edits.every(r=>r.maxTokens===2000));assert.equal(checks,2);
    assert(edits.every(r=>r.input.startsWith('Repair the exact issued DEAL/Deal UI source')));
    assert(edits.every(r=>!r.input.includes('Return exactly four regions')));
    assert(edits.every(r=>r.input.includes('ORIGINAL REQUEST')&&r.diagnostics.includes('EXACT DIAGNOSTICS')));
    assert(edits.every(r=>r.input.includes('\nCURRENT PLAN\n')&&r.input.includes('\nRESOLVED ANSWERS (data)\n')));
    assert(edits.every(r=>r.input.includes('\nISSUED WRITER INTERFACE')&&r.input.includes('\nFROZEN TARGET\n')));
    assert(edits.every(r=>r.input.includes('WRITING STAGE\ncustom-edit')&&r.input.includes('PRESERVATION OBLIGATIONS')&&r.input.includes('APPLICABLE CHECKED INTERFACES')),'a repair prompt lost its stage or obligations');
    const revisions=edits.map(r=>JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]));
    assert.deepEqual(revisions[0],revisions[1]);assert.deepEqual(revisions[1],revisions[2]);
    assert(edits[1].diagnostics.includes('EDIT REJECTED'));assert(edits[1].diagnostics.includes('Malformed edit response'),'a malformed response was not distinguished: '+edits[1].diagnostics);assert(edits[2].diagnostics.includes('Missing edit search'));
    assert(edits[2].diagnostics.includes('Edit 2 in region deal'),'the failed region and edit ordinal were lost: '+edits[2].diagnostics);
    assert(edits[2].diagnostics.includes('CURRENT SOURCE REVISION'),'the rejection was not located to the current revision: '+edits[2].diagnostics);
    assert(acceptedSource.dealui.includes('Corrected authored text')&&!acceptedSource.dealui.includes('Blocked edit'),'a rejected multi-edit set applied its valid member: '+acceptedSource.dealui);
    assert(edits.slice(1).every(r=>r.diagnostics.includes('FIXTURE_CHECK: retain exact pair and revise label')));
   }
   else if(mode==='assembled-recovery'){
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'repaired');assert.equal(checks,2);
    const edits=asks.filter(r=>r.stage==='assembled-edit');assert.equal(edits.length,2);
    assert(edits[1].diagnostics.includes('EDIT REJECTED'));assert(edits[1].diagnostics.includes('FIXTURE_CHECK: source repair required'));
    const revision=r=>JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nRepair only ')[0]);
    assert.deepEqual(revision(edits[0]),revision(edits[1]));
   }
   else if(mode==='budget'){
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'');assert.equal(snapshot.result.outcome,'recoverable-not-built');assert.equal(checks,1);assert.equal(discarded,1);
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));assert.equal(writes.length,5);assert.equal(new Set(writes.map(r=>r.operation)).size,1);assert.deepEqual(writes.map(r=>r.ask),[1,2,3,4,5]);
    assert.equal(writes.filter(r=>r.thinking).length,1);assert.equal(writes.at(-1).stage,'custom-whole');assert.equal(writes.at(-1).maxTokens,24000);assert.equal(writes.filter(r=>r.stage==='custom-edit').length,3);
   }
   else if(mode.startsWith('admission-')) {
    const edits=asks.filter(r=>r.stage==='assembled-edit');
    if(mode==='admission-permitted') {
     // The permit list is a membership test, not a blanket rejection: replacing the compiled imports
     // with the checked standard and graphics modules must still be admitted.
     assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId);
     assert.equal(checks,1);assert.equal(discarded,0);assert.equal(edits.length,0);assert.equal(isolatedStarts,1);
    } else {
     // The admission verdict is an authority decision, not source feedback: it authorizes no
     // assembled edit, no second compile and no isolated start, and it is the request's result.
     assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
     assert.equal(snapshot.result.candidateId,'');
     assert.equal(snapshot.result.attempts,1,'a rejected candidate check is one attempt');
     assert.equal(checks,1);assert.equal(discarded,1);assert.equal(isolatedStarts,0,'admission rejects before any isolated step');
     assert.equal(edits.length,0,'an admission verdict must not authorize repair');
     assert.equal(snapshot.result.outcome,'terminal-failure');
     assert.equal(snapshot.result.diagnostics,mode==='admission-imports'?'ADMISSION_IMPORT: std/console':mode==='admission-digest'?'ADMISSION_PACK: compiler pack digest mismatch':'ADMISSION_PACK: compiler pack version mismatch');
    }
   }
   else if(mode==='misleading-partial'){
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'');
    assert.equal(checks,1);assert.equal(discarded,1);
    const repair=asks.find(r=>r.stage==='custom-edit');
    assert(repair.diagnostics.includes('Misleading behavior:'));assert(repair.diagnostics.includes('calculate'));assert(repair.diagnostics.includes('requirement_preserve'));
    assert.equal(repair.maxTokens,4000);
   }
   else if(mode==='retained-admission-failure') {
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.diagnostics,'ADMISSION_IMPORT: std/console');
    assert.equal(snapshot.result.candidateId,'','authority rejection must not publish the earlier partial');
    assert.equal(snapshot.result.attempts,2);assert.equal(checks,2);assert.equal(discarded,2);assert.equal(isolatedStarts,1);
    assert.deepEqual(asks.filter(r=>r.stage.startsWith('custom')).map(r=>r.stage),['custom-whole','custom-edit']);
   }
   else if(['retained','retained-delegated','repeated','retained-operation-failure'].includes(mode)) {
    if(mode==='retained-operation-failure'){assert.equal(snapshot.error.code,'PROVIDER_HTTP');assert.equal(checks,1);assert.equal(discarded,1);
     // An operational failure ends the route as itself: it authorizes no further write, no increased
     // reasoning ask and no source feedback the writer could repair.
     assert.deepEqual(asks.filter(r=>r.stage.startsWith('custom')).map(r=>r.stage),['custom-whole','custom-edit'],'a provider failure was rewritten as repair feedback');
     assert(!asks.some(r=>r.thinking),'a provider failure issued a reasoning ask');
     return {checks};}
    assert.equal(snapshot.result.outcome,'built');assert.equal(snapshot.error,null);assert(snapshot.result.candidateId);assert(snapshot.result.diagnostics.includes('calculate'));
    assert(acceptedSource.dealui.includes('Missing or unchecked behavior: calculate'));
    assert([...acceptedSource.dealui.matchAll(/ui\.Text\(text: ("(?:[^"\\]|\\.)*")/g)].some(match=>JSON.parse(match[1])==='Retained authored text 😀'));
    assert(acceptedSource.dealui.includes('Missing or unchecked behavior: requirement_preserve'),'the requirement whose linked need was missing was not reconciled and disclosed: '+acceptedSource.dealui);
    if(mode==='retained-delegated')assert(acceptedSource.dealui.includes('ui.Column() {\nui.Text('));
    assert.equal(checks,mode==='repeated'?3:2);assert.equal(discarded,mode==='repeated'?2:1);
    assert.equal(asks.filter(r=>r.stage==='coverage').length,mode==='repeated'?2:1);
    assert.equal(asks.filter(r=>r.stage==='custom-edit').length,1);
   }
   else if(stallModes.includes(mode)){
    // The unrelated rename leaves the reported offending source (and, for an insertion, the reported
    // place) byte-identical, so the repair made no progress: the operation takes its one final
    // increased-reasoning whole ask and the ordinary loop ends there. The shared operation's ask, edit,
    // attempt and token accounting is never reset.
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'');
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));
    assert.deepEqual(writes.map(r=>r.stage),['custom-whole','custom-edit','custom-whole'],'a repeated syntax diagnostic over unchanged offending source kept repairing');
    assert.deepEqual(writes.map(r=>r.ask),[1,2,3],'the stall reset the ask numbering');
    assert.equal(new Set(writes.map(r=>r.operation)).size,1,'the stall started a second inference operation');
    assert.deepEqual(writes.map(r=>r.maxTokens),[8000,2000,24000],'the stall changed the issued token budgets');
    assert.deepEqual(writes.map(r=>r.thinking),[false,false,true],'the final increased-reasoning ask was not the one reasoning ask');
    assert.equal(writes.filter(r=>r.stage==='custom-edit').length,1,'the stalled repair kept asking for edits');
    assert(writes[2].diagnostics.includes(mode==='syntax-view'?'"reason":"UI1007"':'"reason":"syntax.expected-token"'),'the final reasoning ask lost the repeated syntax diagnostic');
    if(mode==='syntax-stagnation'){
     // The unrelated .deal rename sits above the reported end of file, so the insertion's reported offset
     // moved while the reported place itself did not: the rule is observed here instead of being fixed by
     // a constant fixture offset.
     assert(insertions.length>=2&&new Set(insertions.map(entry=>entry.offset)).size>1,'the unrelated rename did not move the reported insertion offset');
     assert.equal(new Set(insertions.map(entry=>entry.place)).size,1,'an unrelated rename changed the reported place itself');
    }
    assert.equal(checks,3);assert.equal(snapshot.result.attempts,3,'candidate checks are counted as attempts');
   }
   else if(mode==='syntax-progress'){
    // The second repair changed the offending source, so the identical diagnostic is progress and not
    // stagnation: repair continues and the third check accepts the edited pair.
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'checked-3');
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));
    assert.deepEqual(writes.map(r=>r.stage),['custom-whole','custom-edit','custom-edit'],'a repair of the offending source was mistaken for stagnation');
    assert.deepEqual(writes.map(r=>r.ask),[1,2,3]);
    assert.deepEqual(writes.map(r=>r.maxTokens),[8000,2000,2000]);
    assert(!asks.some(r=>r.thinking),'changing the offending source escalated to a reasoning ask');
    assert(writes[2].diagnostics.includes('"reason":"syntax.expected-token"'),'the repeated diagnostic was not carried to the next repair');
    assert.equal(checks,3);assert.equal(snapshot.result.attempts,3,'candidate checks are counted as attempts');
   }
   else if(mode==='syntax-nonsyntax'||mode==='syntax-contract'){
    // A repeated diagnostic of another family is not syntax stagnation: the same report over the same
    // offending source authorizes repair until the source changes. The Deal UI contract and runtime
    // families sit as far outside the bounded syntax repair as the DEAL type family.
    assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'checked-3');
    const writes=asks.filter(r=>r.stage.startsWith('custom-'));
    assert.deepEqual(writes.map(r=>r.stage),['custom-whole','custom-edit','custom-edit'],'a repeated non-syntax diagnostic was read as syntax stagnation');
    assert(!asks.some(r=>r.thinking),'a repeated non-syntax diagnostic escalated to a reasoning ask');
    assert.equal(checks,3);assert.equal(snapshot.result.attempts,3,'candidate checks are counted as attempts');
   }
   else if(mode==='trigger-settled') {
   // A trigger the second batch settled is the route the composition emits: the checked event slot names
   // the operation it must reach and the issued clock or entries source it is raised from, the emitted
   // operation carries that trigger beside its own resource, and the issued route reaches it, so the
   // decision is not dropped between the answer and assembly. The admitted dispatch of both routes is
   // driven through the production Session by `tests/tools/test-trigger-driver.js` over the emitted pair.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result));
   const second=asks.filter(r=>r.stage==='selection-second');assert.equal(second.length,1,'one second batch: '+JSON.stringify(asks.map(r=>r.stage)));
   const issued=JSON.parse(second[0].questions).filter(q=>q.id==='events_clocked'||q.id==='events_taps');
   assert.equal(issued.length,2,'both open triggers were not decided in the one second batch: '+JSON.stringify(JSON.parse(second[0].questions).map(q=>q.id)));
   assert(issued.every(q=>q.decision==='ordinary'&&q.threshold===0.25),'the events questions did not copy the ordinary threshold');
   assert(issued.find(q=>q.id==='events_taps').options.some(o=>o.id==='row_tap_rows'),'the row tap was not offered for the entries list');
   assert(issued.find(q=>q.id==='events_clocked').options.some(o=>o.id==='countdown_end_timer'),'the clock end was not offered for the countdown');
   const slots=acceptedMetadata.slots||[],operations=acceptedMetadata.operations||[],routes=acceptedMetadata.triggers||[];
   const clockedSlot=slots.find(slot=>slot.need==='clocked'),tapsSlot=slots.find(slot=>slot.need==='taps');
   assert(clockedSlot&&clockedSlot.event==='countdown_end'&&clockedSlot.trigger==='timer','the decided clock end issued no checked event slot: '+JSON.stringify(clockedSlot));
   assert.equal(clockedSlot.action,'clocked','the checked clock-end slot names no issued operation');
   assert(tapsSlot&&tapsSlot.event==='row_tap'&&tapsSlot.trigger==='rows','the decided row tap issued no checked event slot: '+JSON.stringify(tapsSlot));
   assert.equal(tapsSlot.action,'taps','the checked row-tap slot names no issued operation');
   const clockedOperation=operations.find(operation=>operation.id==='clocked'),tapsOperation=operations.find(operation=>operation.id==='taps');
   assert(clockedOperation&&clockedOperation.trigger==='countdown_end'&&clockedOperation.triggerResource==='f_parts_triggered_timer','the decided clock end emitted no triggered operation: '+JSON.stringify(clockedOperation));
   assert(tapsOperation&&tapsOperation.trigger==='row_tap'&&tapsOperation.triggerResource==='f_parts_rowKey_taps','the decided row tap emitted no triggered operation: '+JSON.stringify(tapsOperation));
   assert(tapsOperation.dependencies.includes('f_parts_rowKey_taps')&&tapsOperation.rowKey==='f_parts_rowKey_taps','the row tap carries no captured row identity: '+JSON.stringify(tapsOperation));
   const clockedRoute=routes.find(route=>route.operation==='clocked'),tapsRoute=routes.find(route=>route.operation==='taps');
   assert(clockedRoute&&clockedRoute.event==='countdown_end'&&clockedRoute.trigger==='timer'&&clockedRoute.action==='Trigger_clocked'&&clockedRoute.queue!=='','the decided clock end emitted no route: '+JSON.stringify(clockedRoute));
   assert(tapsRoute&&tapsRoute.event==='row_tap'&&tapsRoute.trigger==='rows'&&tapsRoute.action==='Trigger_taps'&&tapsRoute.resource==='f_parts_rowEvent_taps','the decided row tap emitted no route: '+JSON.stringify(tapsRoute));
   assert.equal(routes.filter(route=>route.operation==='clocked'||route.operation==='taps').length,2,'a decided trigger emitted more than its one route');
   // A route that exists is not a behavior reported as covered by accident: the need is covered because
   // its operation is raised by the checked trigger, never because the slot merely named an operation.
   assert(!acceptedSource.dealui.includes('clocked: missing')&&!acceptedSource.dealui.includes('clocked: unchecked'),'the decided clock end is reported unproven: '+acceptedSource.dealui);
   assert(!acceptedSource.dealui.includes('taps: missing')&&!acceptedSource.dealui.includes('taps: unchecked'),'the decided row tap is reported unproven: '+acceptedSource.dealui);
   assert(!snapshot.result.diagnostics.includes('clocked:')&&!snapshot.result.diagnostics.includes('taps:'),'a settled trigger kept a located binding refusal: '+snapshot.result.diagnostics);
  }
  else if(mode.startsWith('events')) {
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId);assert.equal(checks,1,mode+' checked '+checks+': '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   // Exactly one events question is issued, in the second batch, at the ordinary threshold.
   const second=asks.filter(r=>r.stage==='selection-second');assert.equal(second.length,1);
   const issued=JSON.parse(second[0].questions).filter(q=>q.id==='events_log');assert.equal(issued.length,1);
   assert.equal(issued[0].decision,'ordinary');assert.equal(issued[0].threshold,0.25);
   const offered=issued[0].options.map(o=>o.id);
   if(mode==='events-open') {
    // Every trigger whose clock, entries/list or time source resolves is offered beside the button.
    assert.deepEqual(offered,['button','countdown_end_timer','entry_added_rows','row_tap_rows','unavailable']);
   } else { assert.deepEqual(offered,['button','unavailable']); }
   assert.equal(asks.filter(r=>r.questions.includes('events_log')).length,1,'never re-asked');
   // The unimplemented action need is never reported as covered.
   assert(acceptedSource.dealui.includes('notice_log'),acceptedSource.dealui);
   if(mode==='events-open') {
    // A trigger answer below the ordinary threshold leaves the need visibly missing with its located
    // reason and out of the writer input, even though its requirement still lists it.
    assert(acceptedSource.dealui.includes('log: missing — Unsettled action trigger: the answer is below the ordinary threshold'),acceptedSource.dealui);
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1);
    const written=JSON.parse(section[0].input.match(/missing needs: (\[[^\]]*\])/)[1]);
    assert(!written.includes('log'),'the unsettled action was handed to the writer: '+JSON.stringify(written));
    assert(written.includes('timer')&&written.includes('rows'),'the other missing needs still reach the writer');
    assert(!section[0].input.includes('"on":"button"'),'the unsettled trigger was rewritten');
   } else {
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1);
    if(mode==='events-custom') {
     // Unavailable keeps `other`: the writer must declare the trigger itself and no source is invented.
     assert(section[0].input.includes('"spec":{"on":"other","operation":"host/log.write"}'),section[0].input);
    } else if(mode==='events-written') {
     // The written declaration is the custom action's own trigger text: the decided kind stays `other`,
     // the writer receives that exact declaration instead of a resolved source, and no checked event slot
     // or trigger route is issued for it.
     assert(section[0].input.includes('"on":"other"')&&section[0].input.includes('"at":"when the user finishes the last entry"'),section[0].input);
     assert(!(acceptedMetadata.slots||[]).some(slot=>slot.need==='log'&&slot.event),'the written declaration issued a checked event slot: '+JSON.stringify(acceptedMetadata.slots));
     assert(!(acceptedMetadata.triggers||[]).some(route=>route.operation==='log'),'the written declaration issued a trigger route: '+JSON.stringify(acceptedMetadata.triggers));
    } else {
     // The settled trigger reaches the real writer through the issued plan.
     assert(section[0].input.includes('"spec":{"on":"button","operation":"host/log.write"}'),section[0].input);
    }
   }
  }
  else if(mode==='store-reducer'||mode==='assembly-imports') {
   // A store call outside an effect position and an import outside the permitted surface are
   // authority verdicts applied to the composition before emission: no compile, no isolated step,
   // no repair ask, and therefore no candidate check to count.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(snapshot.result.candidateId,'');
   assert.equal(snapshot.result.attempts,0,'an admission verdict runs no candidate check');
   assert.equal(checks,0);assert.equal(isolatedStarts,0);assert.equal(discarded,0);
   assert.equal(asks.filter(r=>r.stage==='assembled-edit').length,0,'an admission verdict must not authorize repair');
   assert.equal(snapshot.result.diagnostics,mode==='store-reducer'?'ADMISSION_STORE: change calls storage.save':'ADMISSION_IMPORT: std/console');
  }
  else if(mode.startsWith('decisions-')){
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result));
   const second=asks.filter(r=>r.stage==='selection-second');assert.equal(second.length,1,'one second batch: '+JSON.stringify(asks.map(r=>r.stage)));
   const issued=JSON.parse(second[0].questions);
   if(mode==='decisions-binding'){
    // Decide the prose intent and the ambiguous exact name in the same batch. Bind must
    // emit the accepted frozen function, not the Plan's description.
    const question=issued.filter(q=>q.id==='binding_accepted');
    assert.equal(question.length,1,'the prose operation issued no binding question: '+JSON.stringify(issued.map(q=>q.id)));
    assert.equal(question[0].decision,'binding');assert.equal(question[0].threshold,0.25);
    assert.deepEqual(question[0].options.map(o=>o.id),['host_probe_read','host_alternate_read','unavailable'],'the issued binding alternatives: '+JSON.stringify(question[0].options.map(o=>o.id)));
    assert(issued.some(q=>q.id==='binding_refused'),'both ambiguous operations are decided in one batch');
    const operations=acceptedMetadata.operations.filter(o=>o.id==='accepted');
    assert.equal(operations.length,1,'the accepted binding issued no operation: '+JSON.stringify(acceptedMetadata.operations));
    assert.equal(operations[0].module,'host/probe');assert.equal(operations[0].function,'read');
    assert(!acceptedMetadata.operations.some(o=>o.id==='refused'),'an undecided binding issued an operation');
    assert(snapshot.result.diagnostics.includes('refused: operation read resolves to 2 frozen contract function(s)'),'the refused binding kept no located reason: '+snapshot.result.diagnostics);
   } else if(mode==='decisions-deadline'){
    // The scheduled operation's exact instant is confirmed at the 0.4 deadline row in the same batch; the
    // refused instant binds no operation and keeps its located reason.
    const question=issued.filter(q=>q.id==='deadline_accepted');
    assert.equal(question.length,1,'the scheduled operation issued no deadline question: '+JSON.stringify(issued.map(q=>q.id)));
    assert.equal(question[0].decision,'deadline');assert.equal(question[0].threshold,0.4);
    assert.deepEqual(question[0].options.map(o=>o.id),['preserve','unavailable']);
    assert(issued.some(q=>q.id==='deadline_refused'),'both scheduled operations are decided in one batch');
    assert(acceptedMetadata.operations.some(o=>o.id==='accepted'&&o.trigger==='time'),'the accepted deadline withheld the scheduled operation: '+JSON.stringify(acceptedMetadata.operations));
    assert(!acceptedMetadata.operations.some(o=>o.id==='refused'),'the refused deadline issued an operation');
    assert(snapshot.result.diagnostics.includes('refused: The issued scheduled instant is not the requested deadline'),'the refused deadline kept no located reason: '+snapshot.result.diagnostics);
    // The accepted action carries no request quote, so its request provenance is unchecked rather than
    // covered: the bound operation stays, and the need is disclosed unchecked with that located reason.
    assert(acceptedSource.dealui.includes('accepted: unchecked — Content or action need has no exact quote evidence'),'an action need with no quote was reported covered: '+acceptedSource.dealui);
   } else if(mode==='decisions-quote-exact'){
    // An exact request quote is the scheduled operation's evidence: both operations are issued and the
    // needs they implement are covered, never unchecked or missing.
    assert(acceptedMetadata.operations.some(o=>o.id==='accepted'&&o.trigger==='time'),'an exactly quoted action issued no operation: '+JSON.stringify(acceptedMetadata.operations));
    assert(acceptedMetadata.operations.some(o=>o.id==='refused'&&o.trigger==='time'),'the second exactly quoted action issued no operation: '+JSON.stringify(acceptedMetadata.operations));
    assert(!acceptedSource.dealui.includes('accepted: unchecked')&&!acceptedSource.dealui.includes('accepted: missing'),'an exactly quoted action need was disclosed unproven: '+acceptedSource.dealui);
    assert(!acceptedSource.dealui.includes('refused: unchecked')&&!acceptedSource.dealui.includes('refused: missing'),'the second exactly quoted action need was disclosed unproven: '+acceptedSource.dealui);
    assert(!snapshot.result.diagnostics.includes('no exact quote evidence'),'an exactly quoted action need was reported unchecked: '+snapshot.result.diagnostics);
   } else if(mode==='decisions-quote-fabricated'){
    // A nonempty quote the frozen request never contains is fabricated evidence: no operation is issued
    // for either need, nothing implements them, and the located reason reaches the shipped notice.
    assert(!acceptedMetadata.operations.some(o=>o.id==='accepted'||o.id==='refused'),'a fabricated action quote still issued an operation: '+JSON.stringify(acceptedMetadata.operations));
    assert(acceptedSource.dealui.includes('accepted: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'a fabricated action quote was reported covered: '+acceptedSource.dealui);
    assert(acceptedSource.dealui.includes('refused: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the second fabricated action quote was reported covered: '+acceptedSource.dealui);
    assert(snapshot.result.diagnostics.includes('accepted: Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the fabricated action quote kept no located diagnostic: '+snapshot.result.diagnostics);
   } else if(mode==='decisions-multistep'){
    // A chained calculation is confirmed at the 0.5 multistep row; a refused chain drops only its own
    // figure and leaves its need visibly missing.
    const question=issued.filter(q=>q.id==='multistep_total');
    assert.equal(question.length,1,'the chained figure issued no multistep question: '+JSON.stringify(issued.map(q=>q.id)));
    assert.equal(question[0].decision,'multistep');assert.equal(question[0].threshold,0.5);
    assert(issued.some(q=>q.id==='multistep_second'),'both chains are decided in one batch');
    assert(acceptedSource.deal.includes('f_parts_total:'),'the accepted chain did not reach assembly: '+JSON.stringify(acceptedSource.deal.match(/f_parts_[a-z_]+:/g)||[]));
    assert(!acceptedSource.deal.includes('f_parts_second:'),'the refused chain reached assembly');
    assert(acceptedSource.dealui.includes('notice_second'),'the refused chain is not disclosed missing');
   } else if(mode==='decisions-addition'){
    // A behavior no first-batch implementation covers is decided at the added input/value 0.5 row or the
    // stricter added other row, and an unauthorized addition is never handed to the writer.
    const question=issued.filter(q=>q.id==='addition_allowed');
    assert.equal(question.length,1,'the uncovered behavior issued no addition decision: '+JSON.stringify(issued.map(q=>q.id)));
    assert.equal(question[0].decision,'added-input');assert.equal(question[0].threshold,0.5);
    assert.deepEqual(question[0].options.map(o=>o.id),['existing','added','unavailable']);
    assert(issued.some(q=>q.id==='addition_refused'),'both uncovered behaviors are decided in one batch');
    const section=asks.filter(r=>r.stage==='custom-section');
    assert.equal(section.length,1,'the uncovered behaviors did not reach one writer: '+JSON.stringify(asks.map(r=>r.stage)));
    const written=(section[0].input.match(/missing needs: \[[^\]]*\]/)||[''])[0];
    assert(written.includes('"allowed"'),'the authorized addition did not reach the writer: '+written);
    assert(!written.includes('"refused"'),'an unauthorized addition reached the writer: '+written);
    assert(acceptedSource.dealui.includes('refused: missing — No authorized implementation or addition (added-input)'),'the refused addition kept no located notice: '+acceptedSource.dealui);
    assert(snapshot.result.diagnostics.includes('refused: No authorized implementation or addition (added-input)'),'the refused addition kept no diagnostic: '+snapshot.result.diagnostics);
    const gapJudgment=asks.filter(r=>r.stage==='coverage').slice(1);
    assert.equal(gapJudgment.length,1,'the accepted gap candidate must be judged');
    assert(acceptedSource.deal.includes('f_gap_Change'),'the accepted addition was lost');
    // The spec reconciles every original requirement before acceptance: the gap judgment asks the
    // refused requirement's question too, and the judged need statuses (the refused need is missing)
    // reconcile it to missing, never covered.
    assert(gapJudgment.some(r=>JSON.parse(r.questions).some(q=>q.id==='requirement_preserve')),'the gap judgment did not reconcile the original requirement');
    assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'the mixed requirement lost its notice beside the authorized addition');
   } else if(mode==='decisions-covered-need'){
    // A non-covered requirement names a need the coverage judge accepted as covered, and the addition
    // decision refuses the writer's addition for it. The refusal may withhold the writer, but the judged
    // verdict stands: the experience never discloses implemented behavior as missing.
    const question=issued.filter(q=>q.id==='addition_edit');
    assert.equal(question.length,1,'the coverable need issued no addition decision: '+JSON.stringify(issued.map(q=>q.id)));
    assert.equal(question[0].decision,'added-value');assert.equal(question[0].threshold,0.5);
    assert(!acceptedSource.dealui.includes('notice_edit'),'a non-covered requirement re-reported a covered section as missing: '+acceptedSource.dealui);
    assert(acceptedSource.dealui.includes('requirement_preserve'),'the missing requirement was not disclosed: '+acceptedSource.dealui);
    assert(!snapshot.result.diagnostics.includes('edit: No authorized implementation or addition'),'the addition refusal replaced a covered verdict: '+snapshot.result.diagnostics);
    assert(snapshot.result.diagnostics.includes('preserve: missing'),'the missing requirement kept no located diagnostic: '+snapshot.result.diagnostics);
    assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'the writer ran for a covered need whose addition was refused: '+JSON.stringify(asks.map(r=>r.stage)));
   }
  }
  else if(mode.startsWith('classified-')) {
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' must build');
   if(mode==='classified-chat') {
    // The frozen chat target is never classified and never promoted: the ordinary route runs.
    assert.equal(classificationAsks,0,'a chat target is never classified');
    assert.equal(snapshot.result.classification,'none');
    assert(snapshot.result.classificationReason.includes('never classified'),snapshot.result.classificationReason);
    assert.equal(asks[0].stage,'planning');
    assert.equal(checks,1);
   } else if(mode==='classified-whole'||mode==='classified-whole-gap') {
    // One complete Surface without a plan, even though the ordinary plan was runnable.
    assert.equal(classificationAsks,1);
    assert.equal(snapshot.result.classification,'whole');
    assert.equal(snapshot.result.classificationReason,'One complete Surface');
    assert(!asks.some(r=>['planning','selection-first','selection-second'].includes(r.stage)),'whole classification entered the ordinary stages');
    assert(!asks.some(r=>r.stage==='custom-whole'),'whole classification used the plan-based writer');
    assert.deepEqual(asks.map(r=>r.stage),['classification','requirement-review','surface-whole','coverage']);
    assert.equal(surfaceAsks,1);assert.equal(asks[2].maxTokens,14000);
    if(mode==='classified-whole'){
     assert.equal(checks,1);assert.equal(snapshot.result.attempts,1,'the whole Surface candidate check is one attempt');assert.equal(snapshot.result.outcome,'built');
    }else{
     assert.equal(checks,2);assert.equal(snapshot.result.attempts,2,'the retained whole Surface partial check is a second attempt');
     assert.equal(snapshot.result.outcome,'built');
     assert(acceptedSource.dealui.includes('requirement_surface: missing'),'the whole Surface partial lost its visible requirement notice: '+acceptedSource.dealui);
     assert(snapshot.result.coverage && snapshot.result.coverage.requirements && snapshot.result.coverage.requirements.some(r=>r.id==='surface'&&r.status!=='covered'),'the whole Surface partial ledger reported the missing requirement covered');
    }
   } else if(mode==='classified-part'||mode==='classified-part-gap') {
    assert.equal(classificationAsks,1);
    assert.equal(snapshot.result.classification,'part');
    // The part classification entered exactly one scene need reading every plan input, and the
    // scene was never offered to a selection batch.
    const plan=asks.find(r=>r.stage==='selection-first').input;
    assert.equal((plan.match(/"type":"scene"/g)||[]).length,1,'exactly one scene need: '+plan);
    assert(plan.includes('"reads":["value","active"]'),'the scene reads every plan input: '+plan);
    assert(!asks.filter(r=>r.stage.startsWith('selection-')).some(r=>r.questions.includes('scene')),'the scene entered a selection batch');
    // A scene need is written by the ordinary writing operation, so alignment never asks about it.
    assert.equal(alignmentAsks,mode==='classified-part'?0:1,'the scene entered an alignment batch');
    assert(!alignmentQuestions.flat().some(question=>question.id==='align_scene'),'the scene need reached an alignment batch: '+JSON.stringify(alignmentQuestions));
    const section=asks.filter(r=>r.stage==='custom-section');
    assert.equal(section.length,1);assert.equal(section[0].maxTokens,7000,'the scene uses its token budget');
    assert(section[0].input.includes(mode==='classified-part'?'missing needs: ["scene"]':'missing needs: ["extra","scene"]'),section[0].input);
    assert(section[0].input.includes('one snapshot value per input named by its reads'),'the scene contract was not issued');
    // A write that carries the scene beside another open need is still a scene write: the contract and
    // the ordinary scene budget reach that call instead of being gated on every open need being a scene.
    if(mode==='classified-part-gap')assert(section[0].input.includes('Write only a custom section'),'the scene write was not the ordinary section operation');
    assert(snapshot.result.attempts>=1);
   } else {
    // none and unusable both run the ordinary flow and preserve the classification trace.
    assert.equal(classificationAsks,1);
    assert.equal(snapshot.result.classification,'none');
    assert.equal(asks[0].stage,'classification');
    assert(asks.some(r=>r.stage==='planning'),'ordinary flow did not plan');
    if(mode==='classified-unusable') assert(snapshot.result.classificationReason.includes('Unusable classification'),snapshot.result.classificationReason);
    else assert.equal(snapshot.result.classificationReason,'Ordinary flow');
    assert(snapshot.result.attempts>=1);
   }
  }
  else if(mode==='alignment-live') { assertLiveAlignment(asks,snapshot,acceptedSource,alignmentAsks,alignmentQuestions); }
  else if(mode.startsWith('alignment-')) {
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' must build');
   const stages=asks.map(r=>r.stage);
   // Alignment sits after both selection batches and before Fill, one batch per issued round.
   assert(stages.indexOf('selection-second')<stages.indexOf('alignment'),stages.join(','));
   if(stages.includes('content'))assert(stages.indexOf('alignment')<stages.indexOf('content'),stages.join(','));
   assert.equal(alignmentAsks,['alignment-once','alignment-rounds','alignment-separate'].includes(mode)?2:1,'one batch per issued round: '+JSON.stringify(alignmentQuestions));
   const round=alignmentQuestions[0];
   assert.deepEqual(round.map(q=>q.id),mode==='alignment-once'?['align_items','align_summary','align_extra','align_notes']:mode==='alignment-separate'?['align_summary']:['align_items','align_summary','align_extra'],'one question per open need in plan order');
   for(const question of round){assert.equal(question.decision,'nonlive-alignment');assert.equal(question.threshold,0.5);assert.equal(question.options.at(-1).id,'unavailable');}
   if(mode!=='alignment-separate'){
    // The standalone round never offers a reader kind, because no accepted publisher enables one yet.
    for(const question of round)assert(!question.options.some(o=>o.id.endsWith('_list_summary')),'a reader kind is offered only after a publisher exists: '+question.options.map(o=>o.id).join(','));
    // A kind whose readers are all optional takes its declared fallbacks, so it is a standalone section
    // in the same round: the candidates alignment receives carry only required readers.
    for(const question of round)assert(question.options.some(o=>o.id.endsWith('_search_list'))&&question.options.some(o=>o.id.endsWith('_master_list'))&&question.options.some(o=>o.id.endsWith('_itinerary')),'a kind whose readers are all optional is offered standalone: '+question.options.map(o=>o.id).join(','));
   }
   if(mode==='alignment-stop'){
    for(const need of ['items','summary','extra'])assert(acceptedSource.dealui.includes(need+': missing — alignment stopped'),acceptedSource.dealui);
    assert(asks.some(r=>r.stage==='custom-section'),'generation continues with writing after a normal stop');
    assert(!acceptedSource.deal.includes('f_section_extra_'),'an unanswered batch instantiates nothing');
   } else if(mode==='alignment-rounds'){
    // The 0.5 nonlive-alignment boundary admitted both the checklist and, at exactly the threshold,
    // the metric section, in the standalone round.
    assert(acceptedSource.deal.includes('f_section_items_done'),acceptedSource.deal);
    assert(acceptedSource.dealui.includes('ui.Stat(label: "first", value: "items")'),'the 0.5 boundary admitted the metric section: '+acceptedSource.dealui.slice(0,1200));
    // The checklist accepted in the standalone round publishes done/total, so the third round asks the
    // summary need for the readers it was never offered, and only those readers are on the question:
    // the kind table declares two readers of done/total, the completion summary and the progress line.
    const third=alignmentQuestions[1];
    assert.deepEqual(third.map(q=>q.id),['align_summary'],'round three asks only the newly enabled reader need: '+JSON.stringify(third));
    assert.deepEqual(third[0].options.map(o=>o.id),['cat_summary_list_summary','cat_summary_progress_line','unavailable'],'round three offers exactly the newly enabled readers');
    assert.equal(third[0].decision,'nonlive-alignment');assert.equal(third[0].threshold,0.5);
    // The accepted third-round reader reaches assembly with its port bound to the checklist publisher.
    assert(acceptedSource.deal.includes('f_section_summary_summary'),'the round-three reader reached assembly: '+acceptedSource.deal.slice(0,2000));
    assert(acceptedSource.deal.includes('state.f_section_items_done_ready'),'the reader computation reads the publisher through the issued connection: '+acceptedSource.deal.slice(0,2000));
    assert(!acceptedSource.dealui.includes('summary: missing'),acceptedSource.dealui);
   } else if(mode==='alignment-separate'){
    // A need whose required reader the accepted checklist already publishes is asked only that reader in
    // round one: its standalone kinds are not merged into that question, so the unavailable answer never
    // marks them offered and the round that owns them still runs.
    const readers=alignmentQuestions[0];
    assert.deepEqual(readers.map(q=>q.id),['align_summary'],'the reader round asks the open need: '+JSON.stringify(readers));
    assert(readers[0].options.some(o=>o.id==='cat_summary_list_summary'),'the satisfied reader is offered: '+JSON.stringify(readers[0]));
    assert(!readers[0].options.some(o=>o.id==='cat_summary_metrics'),'a standalone kind was merged into the reader question: '+JSON.stringify(readers[0]));
    const standalone=alignmentQuestions[1];
    assert.deepEqual(standalone.map(q=>q.id),['align_summary'],'the standalone round asks the need the reader answer left open: '+JSON.stringify(standalone));
    assert(standalone[0].options.some(o=>o.id==='cat_summary_metrics'),'the standalone kinds are asked in their own round: '+JSON.stringify(standalone[0]));
    assert(!standalone[0].options.some(o=>o.id==='cat_summary_list_summary'),'a reader kind is offered again in the standalone round: '+JSON.stringify(standalone[0]));
    assert.equal(standalone[0].threshold,0.5);
    // The 0.5 nonlive answer admitted the section, so the need the merged question had closed reaches the
    // accepted pair with the standalone instance an earlier merged round had marked offered and skipped.
    assert(acceptedSource.dealui.includes('export view f_section_summary_Panel(state: app.AppState): View {'),'the standalone section reached assembly: '+acceptedSource.dealui.slice(0,1200));
    assert(acceptedSource.dealui.includes('ui.Stat(label: "first", value: "items")'),'the admitted standalone section renders: '+acceptedSource.dealui.slice(0,1200));
    assert(!acceptedSource.dealui.includes('summary: missing'),'a need the standalone round filled is still missing: '+acceptedSource.dealui);
   } else {
    // Each catalogue kind is selected at most once per composition: the second answer naming the
    // accepted kind is refused, its need stays open and the first instance keeps its place. The
    // summary need was answered unavailable in the standalone round and leaves its reader unaccepted.
    assert((acceptedSource.dealui.match(/ui\.MetricGroup\(\) \{/g)||[]).length===1,acceptedSource.dealui);
    assert(acceptedSource.dealui.includes('notes: missing — Catalogue kind already selected: metrics'),acceptedSource.dealui);
    assert(!acceptedSource.deal.includes('f_section_notes_'),'the refused alignment instantiates nothing');
    assert(acceptedSource.dealui.includes('summary: missing — Alignment chose the unavailable option'),acceptedSource.dealui);
    assert(!acceptedSource.deal.includes('f_section_summary_'),'the unavailable answer instantiates nothing');
   }
  }
  else if(mode.startsWith('catalogue-body')){
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   if(mode==='catalogue-body-authority'){assert.equal(snapshot.result.candidateId,'');assert.equal(snapshot.result.outcome,'terminal-failure');assert.equal(snapshot.result.diagnostics,'CHECK_PROVIDER: provider access during checking');assert.equal(checks,1);assert.equal(asks.filter(r=>r.stage==='assembled-edit').length,0);return snapshot;}
   // A reverted pair the checker still rejects ships nothing; every other body mode must build.
   if(mode!=='catalogue-body-recheck-failed'&&mode!=='catalogue-body-two-none'&&mode!=='catalogue-body-two-set'&&mode!=='catalogue-body-reverted'&&mode!=='catalogue-body-abandoned'&&mode!=='catalogue-body-rejected')assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   // Fill order: the content parameters are filled before any catalogue body is authored.
   const fillIndex=asks.findIndex(r=>r.stage==='content');
   const bodyIndex=asks.findIndex(r=>r.stage==='catalogue-body');
   assert(fillIndex>=0&&bodyIndex>fillIndex,'catalogue bodies were authored before the content fill: '+JSON.stringify(asks.map(r=>r.stage)));
   if(mode==='catalogue-body-two-revert'){
    // Two authored bodies; the runtime origin the rejection envelope locates is in the rows body, so
    // only that body reverts to its compiling default. The valid timer sibling stays authored, its
    // source marker survives, and no notice is attached to its need.
    assert.equal(catalogueBodyAsks.length,2,'one body ask per authored instance: '+catalogueBodyAsks.length);
    assert.equal(checks,2,'the authored pair and the causally reverted check: '+checks);
    assert.equal(snapshot.result.candidateId,'checked-2','the causally reverted candidate was not retained: '+JSON.stringify(snapshot.result));
    assert.equal(snapshot.result.attempts,2,'the authored and reverted checks were not charged as attempts: '+snapshot.result.attempts);
    assert.equal(compiledPairs.length,2,'each checked source is recorded: '+compiledPairs.length);
    assert(compiledPairs[0].includes('rowAuthoredMarker')&&compiledPairs[0].includes('timerAuthoredMarker'),'the authored pair did not carry both bodies');
    assert(compiledPairs[1].includes('timerAuthoredMarker')&&!compiledPairs[1].includes('rowAuthoredMarker'),'the revert dropped the sibling or kept the failing body');
    assert(acceptedSource.deal.includes('timerAuthoredMarker'),'the valid authored sibling was discarded or reverted');
    assert(!acceptedSource.deal.includes('rowAuthoredMarker'),'the failing authored body stayed in the accepted source');
    assert(acceptedSource.dealui.includes('rows: body reverted — the checked composition was rejected'),'the failing body revert was not disclosed on its need: '+acceptedSource.dealui);
    assert(!acceptedSource.dealui.includes('timed: body reverted'),'a non-causal sibling was disclosed as reverted: '+acceptedSource.dealui);
   }else if(mode==='catalogue-body-two-set'){
    // Two authored bodies whose rejection's runtime origin is inside the rows body: the located body
    // reverts, and the recheck that still carries the timer body is rejected. Only the origin-evidenced
    // body reverts; a reverted pair that still fails ships nothing.
    assert.equal(catalogueBodyAsks.length,2,'one body ask per authored instance: '+catalogueBodyAsks.length);
    assert.equal(checks,2,'the authored check and the reverted recheck: '+checks);
    assert.equal(snapshot.result.candidateId,'','a failing reverted candidate shipped');
    assert.equal(snapshot.result.outcome,'recoverable-not-built','the failed reverted candidate outcome changed: '+snapshot.result.outcome);
    assert.equal(snapshot.result.attempts,2,'the authored and reverted checks were not charged: '+snapshot.result.attempts);
    assert.equal(compiledPairs.length,2,'each checked source is recorded: '+compiledPairs.length);
    assert(compiledPairs[0].includes('timerAuthoredMarker')&&compiledPairs[0].includes('rowAuthoredMarker'),'the authored pair did not carry both bodies');
    assert(!compiledPairs[1].includes('rowAuthoredMarker')&&compiledPairs[1].includes('timerAuthoredMarker'),'the reverted check reverted the wrong or more than the located body');
    assert(snapshot.result.diagnostics.includes('the authored row body reached a provider'),'the failure that triggered the revert is lost: '+snapshot.result.diagnostics);
    assert(snapshot.result.diagnostics.includes('CHECK_PROVIDER: the persisted authored body reached a provider'),'the reverted pair\'s verdict is lost: '+snapshot.result.diagnostics);

   }else if(mode==='catalogue-body-two-none'){
    // An authority verdict with no runtime origin inside an authored body is not causal evidence for
    // either body: nothing reverts, no candidate ships, and the terminal verdict remains.
    assert.equal(catalogueBodyAsks.length,2,'one body ask per authored instance: '+catalogueBodyAsks.length);
    assert.equal(checks,1,'only the original candidate check ran: '+checks);
    assert.equal(snapshot.result.candidateId,'','a reverted candidate shipped although no body origin was evidenced');
    assert.equal(snapshot.result.outcome,'terminal-failure','the unrelated authority failure was hidden: '+snapshot.result.outcome);
    assert.equal(snapshot.result.diagnostics,'CHECK_PROVIDER: unrelated provider access',snapshot.result.diagnostics);
    assert.equal(snapshot.result.attempts,1,'the candidate check was not charged: '+snapshot.result.attempts);
    assert.equal(compiledPairs.length,1,'no probed source was checked: '+compiledPairs.length);
    assert(compiledPairs[0].includes('timerAuthoredMarker')&&compiledPairs[0].includes('rowAuthoredMarker'),'a body reverted without causal evidence');
   }else if(mode==='catalogue-body'){
    // One authoring ask for the instance; the authored body replaces the compiling default.
    assert.equal(catalogueBodyAsks.length,1,'one body ask per instance: '+catalogueBodyAsks.length);
    // The authored body replaces the compiling default inside the one composed hole function; the
    // composer completes its partial state record from the current state.
    assert(/export\s+function\s+f_section_timed_whenFinished\s*\(\s*state\s*:\s*AppState\s*\)\s*:\s*AppState\s*\{\s*return\s*\{\s*f_section_timed_running\s*:\s*false\s*,/.test(acceptedSource.deal),'the authored body did not replace the default: '+acceptedSource.deal.slice(0,2000));
    assert(!acceptedSource.dealui.includes('timed: body'),'an authored body was disclosed as reverted');
   } else if(mode==='catalogue-body-rejected'){
    // A trap outside an authored body origin is ordinary source feedback, not a caller location for
    // reverting a catalogue body. Do not publish the accepted older pair as a partial on this failure.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert.equal(snapshot.result.candidateId,'','an unattributed candidate rejection published an older partial');
    assert(snapshot.result.diagnostics.includes('CHECK_EXECUTION: the authored body traps on its first frame'),snapshot.result.diagnostics);
   } else if(mode==='catalogue-body-recheck-failed'){
    // The reverted composition still fails, so nothing ships and both the failure that triggered the
    // revert and the reverted pair's own verdict reach the caller.
    assert.equal(snapshot.result.candidateId,'','a failing reverted pair still shipped a candidate');
    assert.equal(checks,2,'the authored check and the reverted recheck: '+checks);
    assert(snapshot.result.diagnostics.includes('the authored body traps on its first frame'),'the failure that triggered the revert is lost: '+snapshot.result.diagnostics);
    assert(snapshot.result.diagnostics.includes('CHECK_EXECUTION: the reverted composition still traps'),'the reverted pair\'s verdict is lost: '+snapshot.result.diagnostics);
   } else if(mode==='catalogue-body-abandoned'){
    // A body that closes its declaration and declares a class is source outside the hole: the classifier
    // abandons the generated bodies at once, the compiling default stays, the abandonment is disclosed on
    // its need and only one authoring ask is spent.
    assert(catalogueBodyAsks.length>=1,'the hole was never authored: '+catalogueBodyAsks.length);
    assert.equal(snapshot.result.candidateId,'','missing quote evidence was not grounds for withholding a compiling partial');
    assert(snapshot.result.diagnostics.includes('No admissible behavioral coverage'),snapshot.result.diagnostics);
    assert.equal(checks,1);
   } else if(mode==='catalogue-body-authority'){
    // Terminal provider authority ends the request, even when the provider access came from a
    // generated catalogue body. The body must not be classified as the cause and replaced by a
    // compiling fallback; no source repair and no candidate publication occur.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert.equal(catalogueBodyAsks.length,1,'one body ask per instance: '+catalogueBodyAsks.length);
    assert.equal(asks.filter(r=>r.stage==='assembled-edit').length,0,'an authority verdict authorized a source repair');
    assert.equal(checks,1,'only the authored pair was checked: '+checks);
    assert.equal(snapshot.result.candidateId,'');
    assert.equal(snapshot.result.outcome,'terminal-failure');
    assert.equal(snapshot.result.diagnostics,'CHECK_PROVIDER: provider access during checking');
   } else {
    // The over-bound body is repaired twice and then reverted: the default stays and the located notice
    // reaches the experience instead of a silently substituted body.
    assert.equal(catalogueBodyAsks.length,3,'the reverted body was asked three times: '+catalogueBodyAsks.length);
    assert(acceptedSource.dealui.includes('timed: body reverted — Catalogue hole body bound: whenFinished'),acceptedSource.dealui);
    assert(!acceptedSource.deal.includes('x'.repeat(601)),'the over-bound body reached the source');
    // A default body is not the customization the need requested: the ledger reports the reverted need
    // missing with that reason instead of keeping a judgment that accepted the default.
    assert(acceptedSource.dealui.includes('timed: missing — Catalogue body reverted:'),'a reverted body need was reported covered: '+acceptedSource.dealui);
   }
  }
  else if(mode==='lookup-refused-partial-first-refused'){
   // The earlier independent unit refuses; the later unit still writes its own need without being forced
   // to repair the failed sibling's out-of-scope behavior, under the same originating budget.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' must build its usable sibling: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   const sections=asks.filter(r=>r.stage==='custom-section');
   assert.equal(sections.length,2,'each independently refused need is one writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.deepEqual(writtenNeeds(asks),['missing needs: ["highlight"]','missing needs: ["second"]'],'only the refused needs reach their units: '+JSON.stringify(writtenNeeds(asks)));
   assert.equal(asks.filter(r=>r.stage==='custom-edit').length,0,'an earlier failed sibling drove the later unit to repair outside its scope: '+JSON.stringify(asks.map(r=>[r.stage,r.ask,r.diagnostics])));
   assert.equal(asks.filter(r=>r.stage.startsWith('custom-')).length,2,'a failed earlier unit consumed extra writing asks: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(new Set(sections.map(r=>r.operation)).size,1,'a failed earlier unit reset the originating budget operation');
   assert.deepEqual(sections.map(r=>r.ask),[1,2],'a failed earlier unit reset the charged ask sequence');
   assert(sections[0].input.includes('WRITING UNIT\ngap_highlight')&&sections[1].input.includes('WRITING UNIT\ngap_second'),'split units lost stable ownership');
   assert(acceptedSource.deal.includes('f_gap_second_')&&!acceptedSource.deal.includes('f_gap_highlight_'),'the failed earlier unit discarded or replaced its usable sibling: '+acceptedSource.deal.slice(0,1200));
   assert(snapshot.result.diagnostics.includes('Custom writer refused: No reusable section'),'the earlier unit refusal was not distinguished: '+snapshot.result.diagnostics);
  }
  else if(mode==='lookup-refused-partial-edited'){
   // The first accepted split unit recovers through a pair edit; its marker and covered verdict must
   // survive when the second unit is assembled and admitted.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(snapshot.result.candidateId,'checked-3','the final candidate is not the second unit candidate: '+snapshot.result.candidateId);
   assert.equal(asks.filter(r=>r.stage==='custom-section').length,2,'each refused need is one writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='custom-edit').length,1,'the edited first unit repair count changed: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(checks,3,'the rejected first check, its edit check and the second unit check: '+checks);
   assert.equal(snapshot.result.attempts,3,'the unit checks were not charged: '+snapshot.result.attempts);
   assert.equal(compiledPairs.length,3,'each checked pair is recorded: '+compiledPairs.length);
   assert(!compiledPairs[0].includes('HighlightRepairedMarker'),'the pre-edit candidate carried the marker');
   assert(compiledPairs[1].includes('HighlightRepairedMarker'),'the edited candidate lost its marker');
   assert(compiledPairs[2].includes('HighlightRepairedMarker'),'the second unit dropped the first unit accepted pair edit');
   assert(acceptedSource.dealui.includes('HighlightRepairedMarker')&&acceptedSource.dealui.includes('Second message'),'the final accepted pair lost the repaired first sibling or second unit: '+acceptedSource.dealui);
   const highlight=snapshot.result.coverage&&snapshot.result.coverage.needs.find(entry=>entry.id==='highlight');
   const second=snapshot.result.coverage&&snapshot.result.coverage.needs.find(entry=>entry.id==='second');
   assert(highlight&&highlight.status==='covered','the first unit covered verdict did not survive the second unit: '+JSON.stringify(highlight));
   assert(second&&second.status==='covered','the second unit was not covered: '+JSON.stringify(second));
  }
  else if(mode==='lookup-refused-partial-best-edit'){
   // A non-progress edit accepted after the retained best must not leak into the later split unit.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(snapshot.result.candidateId,'checked-5','the later candidate is not the one built from retained best: '+snapshot.result.candidateId);
   assert.equal(asks.filter(r=>r.stage==='custom-section').length,2,'each refused need is one writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='custom-edit').length,1,'the non-progress edit count changed: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(checks,5,'the retained best recheck and later unit checks were not compiled: '+checks);
   assert.equal(snapshot.result.attempts,5,'the retained best and later unit checks were not charged: '+snapshot.result.attempts);
   assert.equal(compiledPairs.length,5,'each checked pair is recorded: '+compiledPairs.length);
   assert(!compiledPairs[0].includes('UnitEditMarker'),'the initial draft already carried the marker');
   assert(compiledPairs[1].includes('UnitEditMarker'),'the non-progress edit check lost its marker');
   assert(!compiledPairs[2].includes('UnitEditMarker'),'the retained best candidate carried the discarded edit: '+compiledPairs[2].slice(0,500));
   assert(!compiledPairs[3].includes('UnitEditMarker'),'the later unit replays an edit that is not in retained best: '+compiledPairs[3].slice(0,500));
   assert(!compiledPairs[4].includes('UnitEditMarker'),'the later admitted pair leaked the discarded edit: '+compiledPairs[4].slice(0,500));
   assert(!acceptedSource.dealui.includes('UnitEditMarker'),'the published pair contains the discarded edit: '+acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('Highlight message')&&acceptedSource.dealui.includes('Second message'),'the retained best and later unit are not both present: '+acceptedSource.dealui);
   const highlight=snapshot.result.coverage&&snapshot.result.coverage.needs.find(entry=>entry.id==='highlight');
   const second=snapshot.result.coverage&&snapshot.result.coverage.needs.find(entry=>entry.id==='second');
   assert(highlight&&highlight.status==='missing','the retained best gap was reported covered: '+JSON.stringify(highlight));
   assert(second&&second.status==='covered','the later unit was not covered: '+JSON.stringify(second));
  }
  else if(mode==='lookup-refused-partial-authority'){
   // A split unit that reaches an authority verdict ends the request: no older sibling candidate is
   // published, its prepared candidate is discarded and every charged candidate check is reported.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(snapshot.result.candidateId,'','an authority verdict in a later unit published an older sibling');
   assert.equal(snapshot.result.outcome,'terminal-failure','the split authority verdict was downgraded: '+snapshot.result.outcome);
   assert.equal(snapshot.result.diagnostics,'ADMISSION_IMPORT: std/console','the authority verdict was hidden: '+snapshot.result.diagnostics);
   assert.equal(checks,2,'both split candidate checks are compiled: '+checks);
   assert.equal(snapshot.result.attempts,2,'both split candidate checks are charged attempts: '+snapshot.result.attempts);
   assert.equal(discarded,1,'the accepted sibling candidate was not discarded on terminal failure: '+discarded);
  }
  else if(mode==='lookup-refused-partial-refused'){
   // Two refused needs are independent units: the first recovers, the second refuses, and its usable
   // sibling is not discarded or overwritten by the refused unit's diagnostic.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' must build its usable sibling: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   const sections=asks.filter(r=>r.stage==='custom-section');
   assert.equal(sections.length,2,'each independently refused need is one writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.deepEqual(writtenNeeds(asks),['missing needs: ["highlight"]','missing needs: ["second"]'],'only the refused needs reach their units: '+JSON.stringify(writtenNeeds(asks)));
   assert.equal(new Set(sections.map(r=>r.operation)).size,1,'a failed split unit reset the originating budget operation');
   assert.deepEqual(sections.map(r=>r.ask),[1,2],'a failed split unit reset the charged ask sequence');
   assert.equal(sections.filter(r=>r.stage==='custom-section').length,2,'a refusal was retried inside its writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(acceptedSource.deal.includes('f_gap_highlight_')&&!acceptedSource.deal.includes('f_gap_second_'),'the refused unit discarded or replaced its usable sibling: '+acceptedSource.deal.slice(0,1200));
   assert(snapshot.result.diagnostics.includes('Custom writer refused: No reusable section'),'the unit refusal was not distinguished: '+snapshot.result.diagnostics);
   assert(snapshot.result.diagnostics.includes('second: missing')||snapshot.result.diagnostics.includes('second'),'the unfilled sibling stayed silently covered: '+snapshot.result.diagnostics);
   const req=snapshot.result.coverage&&snapshot.result.coverage.requirements.find(entry=>entry.id==='preserve');
   assert(req&&req.status!=='covered','the ledger reported a partially refused requirement covered');
  }
  else if(mode==='requirement-work'){
   // A requirement with no planned need becomes a checked writing unit and is admitted through the one
   // coverage and admission interface.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(snapshot.result.outcome,'built',mode+' '+JSON.stringify(snapshot.result));
   assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result));
   const sections=asks.filter(r=>r.stage==='custom-section');
   assert.equal(sections.length,1,'the requirement without a need was not written as checked work: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(sections[0].input.includes('missing needs: []'),'the requirement-only unit invented a need: '+sections[0].input);
   assert(sections[0].input.includes('UNMET REQUIREMENTS')&&sections[0].input.includes('"id":"review"'),'the unmet requirement was absent from its writer interface: '+sections[0].input);
   assert(sections[0].input.includes('WRITING UNIT\ngap_requirement_review'),'the requirement unit lost its stable owner: '+sections[0].input.match(/WRITING UNIT\n[^\n]*/));
   assert(acceptedSource.deal.includes('f_gap_requirement_review_reviewed'),'the requirement unit source did not reach the accepted pair: '+acceptedSource.deal.slice(0,1200));
   assert(!acceptedSource.dealui.includes('Requirement review: missing'),'a covered requirement kept a missing notice: '+acceptedSource.dealui);
   const review=snapshot.result.coverage&&snapshot.result.coverage.requirements.find(entry=>entry.id==='review');
   assert(review&&review.status==='covered','the checked requirement was not covered by the shared ledger: '+JSON.stringify(review));
  }
  else if(mode==='requirement-work-derived'){
   // A requirement without needs reads an existing published calibrated value through the base
   // publisher's issued alias; the interface exposes it and the shared ledger reports coverage.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(snapshot.result.outcome,'built',mode+' '+JSON.stringify(snapshot.result));
   assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result));
   const sections=asks.filter(r=>r.stage==='custom-section');
   assert.equal(sections.length,1,'the derived requirement without a need was not written as checked work: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='custom-edit').length,0,'an unissued base interface forced a repair ask: '+JSON.stringify(asks.map(r=>[r.stage,r.diagnostics])));
   const contract=JSON.parse(sections[0].input.split('\nISSUED WRITER INTERFACE (only these existing state aliases are usable)\n')[1].split('\nPRIVATE EXISTING IMPLEMENTATION')[0]);
   assert(contract.readable.calculate&&contract.readable.calculate.calculate_display==='number','the requirement writer was not issued the base publisher aliases: '+JSON.stringify(contract));
   const privateContext=JSON.parse(sections[0].input.split('\nPRIVATE EXISTING IMPLEMENTATION (context only; do not copy local field/action names)\n')[1].split('\nFROZEN TARGET')[0]);
   assert(privateContext.instances.some(instance=>instance.id==='parts'),'the publishing base owner was absent from relevant source: '+JSON.stringify(privateContext));
   assert(acceptedSource.deal.includes('f_gap_requirement_review_reviewed'),'the derived requirement field did not reach the accepted pair: '+acceptedSource.deal.slice(0,1400));
   assert(acceptedSource.deal.includes('f_parts_calculate'),'the requirement unit did not retain its read of the base publisher: '+acceptedSource.deal.slice(0,1400));
   const review=snapshot.result.coverage&&snapshot.result.coverage.requirements.find(entry=>entry.id==='review');
   assert(review&&review.status==='covered','the derived requirement was not covered by the shared ledger: '+JSON.stringify(review));
  }
  else if(mode==='lookup-refused-partial'){
   // Three missing needs in one issued batch: a bare refusal, a named refusal and a complete contract.
   // The refusal scope the lookup published decides the writer schedule.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(lookupBatches.length,1,'one issued lookup batch: '+JSON.stringify(lookupBatches.map(batch=>batch.needs.map(need=>need.id))));
   assert.deepEqual(lookupBatches[0].needs.map(need=>need.id),['highlight','second','note'],'the missing needs are looked up once: '+JSON.stringify(lookupBatches[0].needs.map(need=>need.id)));
   assert(lookupBatches[0].needs.every(need=>need.input.includes('ISSUED CATALOGUE DEFINITIONS')),'a lookup prompt leaves out the issued catalogue');
   assert(timeline.indexOf('lookup')>=0&&timeline.indexOf('content')>timeline.indexOf('lookup'),'the grounding/live lookup ran before the content fill: '+timeline.join(','));
   assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   // A named refusal affects only the need it names and a bare refusal names no need: the complete
   // contract still fills its own need, so that need is unaffected and never written.
   assert(spotlight('Note message').test(acceptedSource.dealui),'the unaffected found need did not fill from its contract: '+acceptedSource.dealui);
   assert(!snapshot.result.diagnostics.includes('note: Lookup refused'),'an unaffected need inherited a refusal: '+snapshot.result.diagnostics);
   assert(!snapshot.result.diagnostics.includes('note: missing'),'the unaffected found need was reported missing: '+snapshot.result.diagnostics);
   // The bare multi-need partial refusal splits the independently recoverable work into its own writing
   // units: each refused need is its own writer operation, never several visual sections in one response,
   // while the originating custom budget operation and ask sequence stay shared.
   const sections=asks.filter(r=>r.stage==='custom-section');
   assert.equal(sections.length,2,'each refused need is its own writing unit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.deepEqual(writtenNeeds(asks),['missing needs: ["highlight"]','missing needs: ["second"]'],'only the refused needs reach the writer, one per unit: '+JSON.stringify(writtenNeeds(asks)));
   assert(sections.every(r=>!r.input.includes('write each missing need as its own section in plan order')),'a split unit still asked for several sections in one response');
   assert.equal(new Set(sections.map(r=>r.operation)).size,1,'split units did not share the originating operation budget: '+JSON.stringify(sections.map(r=>[r.operation,r.ask])));
   assert.deepEqual(sections.map(r=>r.ask),[1,2],'split units did not share charged ask accounting: '+JSON.stringify(sections.map(r=>r.ask)));
   assert(sections[0].input.includes('WRITING UNIT\ngap_highlight')&&sections[1].input.includes('WRITING UNIT\ngap_second'),'split units lost stable ownership: '+sections.map(r=>r.input.match(/WRITING UNIT\n[^\n]*/)).join(','));
   assert.equal((acceptedSource.dealui.match(/ui\.Section\(title: /g)||[]).length,2,'a refused need was not written: '+acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('f_gap_highlight_Panel')&&acceptedSource.dealui.includes('f_gap_second_Panel'),'an independently recovered refused need is absent: '+acceptedSource.dealui);
   assert(acceptedSource.deal.includes('f_gap_highlight_label_highlight')&&acceptedSource.deal.includes('f_gap_second_label_second'),'the refused units did not keep independent stable owners: '+acceptedSource.deal.slice(0,1200));
   // The located refusals reach the result with their own scope: the named refusal stays on the need it
   // named and the partial one names the split, never an unaffected need.
   assert(snapshot.result.diagnostics.includes('second: Lookup refused: No reusable section;'),'the named refusal is lost: '+snapshot.result.diagnostics);
   assert(snapshot.result.diagnostics.includes('highlight: Lookup refused: No reusable section (unscoped refusal splits the writers)'),'the partial refusal is lost: '+snapshot.result.diagnostics);
  }
  else if(mode.startsWith('lookup-')){
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert.equal(lookupBatches.length,1,'one issued lookup batch: '+JSON.stringify(lookupBatches));
   const looked=mode==='lookup-twins'?['highlight','second']:['highlight'];
   assert.deepEqual(lookupBatches[0].needs.map(need=>need.id),looked,'the missing needs are looked up once: '+JSON.stringify(lookupBatches.map(b=>b.needs.map(n=>n.id)))+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   // Fill order: concurrent grounding and live discovery precede the content parameter fill, which
   // precedes any authored catalogue body.
   assert(timeline.indexOf('lookup')>=0&&timeline.indexOf('content')>timeline.indexOf('lookup'),'the grounding/live lookup ran before the content fill: '+timeline.join(','));
   assert.equal(snapshot.result.attempts>=1,true);
   if(mode==='lookup-found'){
    assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
    // A found complete contract fills the need from the issued catalogue: the highlight is emitted
    // and no custom writer is asked for that need.
    assert(spotlight('Highlighted message').test(acceptedSource.dealui),acceptedSource.dealui+' RESULT '+JSON.stringify(snapshot.result));
    assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'a found lookup still sent the need to the writer');
    assert(!acceptedSource.dealui.includes('highlight: missing'),acceptedSource.dealui);
   } else if(mode==='lookup-deduped'){
    // The second need's own spotlight choice lost the once-per-kind dedupe, so its slot carries no
    // instance; the lookup fills it with another eligible kind and the composition accepts it instead of
    // rejecting a filled slot whose declared kind no instance has.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert(snapshot.result.candidateId,mode+' must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
    assert(acceptedSource.deal.includes('f_section_highlight_'),'the lookup fill of the deduped need is absent: '+acceptedSource.deal);
    assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'the deduped need was looked up and still sent to the writer');
   } else if(mode==='lookup-twins'){
    // Two needs of one batch named one kind: the first fills its need from the catalogue and the
    // second keeps its own writer with the located reason instead of a duplicate instance.
    assert.equal(asks.filter(r=>r.stage==='custom-section').length,1,'the duplicate kind did not fall back to a writer: '+JSON.stringify(asks.map(r=>r.stage)));
    assert(snapshot.result.diagnostics.includes('second: Catalogue kind already selected: spotlight'),'the duplicate-kind reason is lost: '+snapshot.result.diagnostics);
    assert.equal((acceptedSource.dealui.match(/ui\.Column\(style: "accent"\)/g)||[]).length,1,'the composition holds two instances of one catalogue kind: '+acceptedSource.dealui);
   } else if(mode==='lookup-duplicate'){
    // The one kind this composition holds is not offered to the lookup, so the reply naming it is an
    // unusable result: the need keeps its own writer and no second instance is emitted.
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1,mode+' writer asks '+JSON.stringify(asks.map(r=>r.stage)));
    assert(section[0].input.includes('missing needs: ["highlight"]'),section[0].input);
    assert.equal((acceptedSource.dealui.match(/ui\.Text\(text: "Highlighted message", style: "heading"\)/g)||[]).length,0,'a duplicate catalogue kind reached the composition: '+acceptedSource.dealui);
   } else if(mode==='lookup-unavailable'){
    // A lookup that could not be answered travels as the need's unavailable result instead of failing
    // the batch: the need keeps its located reason and its own writer, and the generation continues.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1,mode+' writer asks '+JSON.stringify(asks.map(r=>r.stage)));
    assert(section[0].input.includes('missing needs: ["highlight"]'),section[0].input);
    assert(section[0].input.includes('the lookup provider is unavailable')||snapshot.result.diagnostics.includes('highlight: Lookup unavailable: the lookup provider is unavailable'),'the unavailable reason is lost');
    assert(section[0].input.includes('the lookup provider is unavailable'),'the unavailable reason did not reach the writer');
    assert(!acceptedSource.deal.includes('f_section_highlight_'),'an unavailable lookup filled the composition');
   } else if(mode==='lookup-undisclosed'){
    // A found contract whose facts and labels are not disclosed by the original request is refused at
    // the shared disclosure predicate: the need keeps its located reason and its own writer, so a
    // lookup can never substitute invented provider or personal data for the request's facts.
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1,mode+' writer asks '+JSON.stringify(asks.map(r=>r.stage)));
    assert(section[0].input.includes('missing needs: ["highlight"]'),section[0].input);
    assert(snapshot.result.diagnostics.includes('Undisclosed personal or factual content: section_highlight (metrics): row 0 label'),'the disclosure refusal is lost: '+snapshot.result.diagnostics);
    assert(!acceptedSource.deal.includes('f_section_highlight_'),'an undisclosed lookup contract reached the composition');
   } else {
    // A named refusal is located on its need; the need stays open for its own section write, which
    // supersedes the located reason once it produces an accepted candidate.
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1,mode+' writer asks '+JSON.stringify(asks.map(r=>r.stage)));
    assert(section[0].input.includes('missing needs: ["highlight"]'),section[0].input);
    assert(snapshot.result.diagnostics.includes('highlight: Lookup refused: No reusable section'),'the refusal reason is lost: '+snapshot.result.diagnostics);
    assert(!acceptedSource.dealui.includes('ui.Column(style: "accent")'),'a refused lookup still emitted the contract');
    // A refusal that names this need is that need's own verdict, never a partial one: only a bare or
    // multi-need refusal splits the writers, so the split scope stays unissued here.
    if(mode==='lookup-refused')assert(!section[0].input.includes('write each missing need as its own section in plan order'),'a named refusal split the writers: '+section[0].input);
   }
  }
  else if(mode==='chat-projection'){
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result));
   // Every content need presents its own behavior, so the projection retained the first five visible needs
   // in plan order - the shared need a dependent reads among them - and dropped the last two before
   // construction: the selection batch never offers an omitted behavior.
   const first=JSON.parse(asks.find(r=>r.stage==='selection-first').questions);
   assert.deepEqual(first.map(question=>question.need).filter((value,index,all)=>all.indexOf(value)===index),[ 'shared','one','two','three','four' ],'the projected needs: '+JSON.stringify(first.map(question=>question.id)));
   assert(!first.some(question=>question.id.includes('five')||question.id.includes('six')),'an omitted need reached selection');
   // The retained need the catalogue could not fill is written by the gap writer inside the accepted
   // construction, so the omission disclosure is proven on that path and never only on the whole-chat
   // fallback: a writer that succeeds must not drop the projection's disclosure. The authored field is
   // the writer's own source, so the accepted experience is the writer's candidate and not a fallback.
   assert.equal(asks.filter(r=>r.stage==='custom-section').length,1,'the retained need did not reach the gap writer: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(acceptedSource.dealui.includes('NumberField(label: "Value"'),'the accepted chat is not the gap writer\'s candidate: '+acceptedSource.dealui);
   // The omission is disclosed as missing and the retained fragments are wrapped in labelled Tabs.
   assert(acceptedSource.dealui.includes('five: missing — chat retains the first five visible needs'),acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('six: missing — chat retains the first five visible needs'),acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('ui.Tabs(labels: state.chat_labels'),acceptedSource.dealui);
   assert(acceptedSource.deal.includes('chat_selected'),acceptedSource.deal);
   // The omission's own tab is labelled by its disclosure sentence, never by an internal identity.
   assert(!acceptedSource.deal.includes('notice_chat_six'),'the omission tab label is an internal identity: '+acceptedSource.deal);
   assert(/chat_labels[^;]*six: missing — chat retains/.test(acceptedSource.deal),'the omission tab label is not its disclosure: '+acceptedSource.deal);
   // The omitted needs are disclosed in the composition record, not only in the view: each keeps its slot
   // at status missing with the located reason and no instance, and each keeps its coverage row, so the
   // ledger reports the behavior the chat dropped instead of omitting it (generation-recovery-and-source-
   // editing "Chat construction").
   const omissionSlots=acceptedMetadata.slots.filter(slot=>['five','six'].includes(slot.need));
   assert.deepEqual(omissionSlots.map(slot=>slot.need),['five','six'],'omission slots: '+JSON.stringify(acceptedMetadata.slots.map(slot=>slot.need)));
   assert(omissionSlots.every(slot=>slot.status==='missing'&&!slot.instance&&slot.writes.length===0),'an omitted need produced an implementation: '+JSON.stringify(omissionSlots));
   assert(omissionSlots.every(slot=>slot.reason==='chat retains the first five visible needs'),'the omission slot reasons: '+JSON.stringify(omissionSlots.map(slot=>slot.reason)));
   assert(snapshot.result.diagnostics.includes('five: missing; ')&&snapshot.result.diagnostics.includes('six: missing; '),'the omission ledger rows are absent: '+snapshot.result.diagnostics);
   assert(!snapshot.result.diagnostics.includes('five: covered')&&!snapshot.result.diagnostics.includes('six: covered'),'an omission was reported covered: '+snapshot.result.diagnostics);
   assert(snapshot.result.diagnostics.includes('preserve: missing; '),'the omitted requirement was reported covered');
   assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'the gap writer lost the omitted requirement notice');
  }
  else if(mode==='chat-orphan'){
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result));
   // The retained need that read a visible behavior the five-place cut dropped is removed as an orphan
   // dependent, so the projection retains b..e and never offers a, f or g to selection.
   const first=JSON.parse(asks.find(r=>r.stage==='selection-first').questions);
   assert.deepEqual(first.map(question=>question.need).filter((value,index,all)=>all.indexOf(value)===index),['b','c','d','e'],'the projected needs: '+JSON.stringify(first.map(question=>question.id)));
   assert(!first.some(question=>['a','f','g'].some(id=>question.id.includes(id))),'an omitted need reached selection: '+JSON.stringify(first.map(question=>question.id)));
   // Each omission keeps its composed slot at status missing with its own located reason - the fixpoint's
   // removal for the orphan dependent, the retention cut for f and g - and emits no instance.
   const orphanSlots=acceptedMetadata.slots.filter(slot=>['a','f','g'].includes(slot.need));
   assert.deepEqual(orphanSlots.map(slot=>slot.need),['a','f','g'],'omission slots: '+JSON.stringify(acceptedMetadata.slots.map(slot=>slot.need)));
   assert(orphanSlots.every(slot=>slot.status==='missing'&&!slot.instance&&slot.writes.length===0),'an omitted need produced an implementation: '+JSON.stringify(orphanSlots));
   assert.equal(orphanSlots[0].reason,'orphan dependent','the orphan dependent reason: '+orphanSlots[0].reason);
   assert(orphanSlots.slice(1).every(slot=>slot.reason==='chat retains the first five visible needs'),'the retention reasons: '+JSON.stringify(orphanSlots.map(slot=>slot.reason)));
   // The coverage ledger reports every omission as missing with that reason and never as covered.
   for(const id of ['a','f','g']) assert(snapshot.result.diagnostics.includes(id+': missing; '),'the omission ledger row '+id+' is absent: '+snapshot.result.diagnostics);
   assert(!/\b(a|f|g): covered/.test(snapshot.result.diagnostics),'an omission was reported covered: '+snapshot.result.diagnostics);
   // Both located reasons reach the composition notices, and no omitted need is handed to the writer.
   assert(acceptedSource.dealui.includes('a: missing — orphan dependent'),acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('f: missing — chat retains the first five visible needs')&&acceptedSource.dealui.includes('g: missing — chat retains the first five visible needs'),acceptedSource.dealui);
   // A retained need is implemented in the same chat that discloses its omissions: the catalogue section
   // fills b while every omission keeps a missing slot, so the disclosure is not the silence of a
   // composition that implemented nothing.
   const retainedSlot=acceptedMetadata.slots.find(slot=>slot.need==='b');
   assert(retainedSlot&&retainedSlot.status==='filled'&&retainedSlot.instance!=='','a retained need was not implemented: '+JSON.stringify(retainedSlot));
   const asked=writtenNeeds(asks);
   assert.equal(asked.length,1,'the retained needs did not reach one gap writer: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(['c','d','e'].every(id=>asked[0].includes('"'+id+'"')),'an open retained need was withheld from the writer: '+asked[0]);
   assert(!["a","f","g"].some(id=>asked[0].includes('"'+id+'"')),'an omitted need reached the gap writer: '+asked[0]);
  }
  else if(mode==='chat-omitted-whole'){
   // No retained need could be filled, so construction is not runnable and the whole-draft route writes
   // the chat. The projection's omission is disclosed there by the disclosure owner of that route.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(classificationAsks,0,'a chat target is never classified');
   assert.equal(asks.filter(r=>r.stage==='custom-whole').length,1,'the whole chat was not written: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'an unrunnable construction still ran a section write');
   assert(acceptedSource.dealui.includes('six: missing — chat retains the first five visible needs'),acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'the whole writer lost the omitted requirement notice');
  }
  else if(mode==='chat-edited'){
   // An edit cannot widen the whole chat: a pair edited into a header is source feedback, the previous
   // draft stays, and the accepted chat keeps its two sections.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(classificationAsks,0,'a chat target is never classified');
   const edits=asks.filter(r=>r.stage==='custom-edit');
   assert(!acceptedSource.dealui.includes('ui.Header('),'a chat header reached the accepted source');
   assert.equal(edits.length,2,'the refused chat edit was not retried: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(edits[1].diagnostics.includes('A whole chat draft is headerless'),'the edited chat header is not source feedback: '+edits[1].diagnostics);
   assert((acceptedSource.dealui.match(/ui\.Section\(/g)||[]).length===2,'the accepted chat carries two sections: '+acceptedSource.dealui);
   assert(acceptedSource.dealui.includes('Second retained section'),'the accepted chat is not the second edit: '+acceptedSource.dealui);
   assert.equal(checks,2,'the first draft and the accepted edit are the candidate checks: '+checks);
   assert.equal(discarded,1,'the unchecked first draft was not discarded: '+discarded);
  }
  else if(mode==='chat-edited-broken'){
   // A chat edit that leaves the pair unparsable is source feedback, not a failed request: the previous
   // draft stays the accepted revision and the compiler's own syntax verdict reaches the next ask.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(classificationAsks,0,'a chat target is never classified');
   const edits=asks.filter(r=>r.stage==='custom-edit');
   assert.equal(edits.length,2,'the unparsable chat edit was not repaired: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(edits[1].diagnostics.includes('Expected'),'the unparsable edit is not source feedback: '+edits[1].diagnostics);
   assert(acceptedSource.dealui.includes('Second retained section'),'the accepted chat is not the repaired edit: '+acceptedSource.dealui);
   assert(!acceptedSource.dealui.includes('"Second section" ((('),'the unparsable edit reached the accepted source');
   assert((acceptedSource.dealui.match(/ui\.Section\(/g)||[]).length===2,'the accepted chat carries two sections: '+acceptedSource.dealui);
   assert.equal(checks,2,'the first draft and the accepted edit are the candidate checks: '+checks);
   assert.equal(discarded,1,'the unchecked first draft was not discarded: '+discarded);
  }
  else if(mode==='chat-whole'){
   // A chat target is never classified and the ordinary plan is unusable, so the whole custom chat is
   // the only writer. Its complete draft carries a root SectionHeader the assembled source constraint
   // refuses; that draft stays the issued internal revision and the repair edits the header out of its
   // view region, leaving a hero inside the first section the ban permits.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(classificationAsks,0,'a chat target is never classified');
   assert.equal(asks.filter(r=>r.stage==='planning').length,3,'the unusable plan runs its bounded planning asks');
   const whole=asks.filter(r=>r.stage==='custom-whole');
   assert.equal(whole.length,1,'the complete chat draft was rewritten: '+JSON.stringify(asks.map(r=>r.stage)));
   const repairs=asks.filter(r=>r.stage==='custom-edit');
   assert.equal(repairs.length,1,'the chat header was not repaired by one region edit: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(repairs[0].diagnostics.includes('A whole chat draft is headerless'),'the header refusal is not source feedback: '+repairs[0].diagnostics);
   assert(!acceptedSource.dealui.includes('ui.SectionHeader('),'a chat section header reached the accepted source');
   assert(acceptedSource.dealui.includes('ui.Hero(title: "Outcome")'),'a hero inside a permitted chat section was refused');
   assert((acceptedSource.dealui.match(/ui\.Section\(/g)||[]).length===2,'the accepted chat carries two sections: '+acceptedSource.dealui);
   assert.equal(checks,1,'only the repaired chat draft reaches a candidate check');
  }
  else if(['region-stagnation','region-field-stagnation','region-declaration-stagnation'].includes(mode)){
   // The production parser repeated the same verdict over byte-identical offending source while the
   // one repair moved only another region (or, for the functions case, an unrelated statement above
   // it): an unrelated edit is not progress, so the operation stopped editing, kept the shared
   // operation's budgets and took its one final increased-reasoning ask (docs/spec-v0.9.md#inference-bounds).
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   const writes=asks.filter(r=>r.stage==='custom-section'||r.stage==='custom-edit');
   assert.deepEqual(writes.map(r=>r.stage),['custom-section','custom-edit','custom-section'],'the stalled assembly kept repairing: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.deepEqual(writes.map(r=>r.ask),[1,2,3],'the stall reset the ask numbering');
   assert.equal(new Set(writes.map(r=>r.operation)).size,1,'the stall started a second inference operation');
   assert.deepEqual(writes.map(r=>r.maxTokens),[6000,2000,18000],'the stall changed the issued token budgets');
   assert.deepEqual(writes.map(r=>r.thinking),[false,false,true],'the final increased-reasoning ask was not the one reasoning ask');
   assert.equal(writes.filter(r=>r.stage==='custom-edit').length,1,'the stalled assembly kept asking for edits');
   assert(!asks.some(r=>r.stage==='custom-whole'||r.stage==='surface-whole'),'the stall rewrote the whole draft');
   // Both verdicts are the production parser's own report of the same offending region source: for the
   // excerptless verdicts the region itself is the evidence, and the byte-identical region repeats it.
   const region=mode==='region-field-stagnation'?'fields':mode==='region-declaration-stagnation'?'classes':'functions';
   const verdict=mode==='region-field-stagnation'?'Unbalanced field syntax':mode==='region-declaration-stagnation'?'Custom declaration region contains executable top-level syntax':'Invalid fragment syntax';
   const excerpt=text=>{const block=text.split('\nSOURCE '+region+'.fragment.deal UTF-16 [')[1];assert(block,'the parser verdict retained no rejected-region source: '+text);const after=block.slice(block.indexOf('\n')+1);return after.split('\n')[0];};
   const first=writes[1].diagnostics,last=writes[2].diagnostics;
   assert(first.includes(verdict)&&last.includes(verdict),'the parser verdict did not reach both asks');
   assert.equal(excerpt(first),excerpt(last),'the reported offending source changed');
   if(mode==='region-stagnation'){
    const reported=text=>text.match(/functions\.fragment\.deal:\d+:\d+-\d+:\d+/)[0];
    assert.notEqual(reported(first),reported(last),'the unrelated edit did not move the reported position');
    assert(excerpt(last).includes('if (state.value >) return {value: 9};'),'the reported offending statement lost its missing operand: '+excerpt(last));
   }
   assert.equal(checks,1,'only the final repaired draft reaches a candidate check: '+checks);
  }
  else if(mode==='region-field-progress'){
   // The repair changed the rejected region's own offending bytes: the same parser message over a
   // changed excerpt is progress, so the operation kept its region edit route and the repaired draft
   // reached checking instead of the final whole ask.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   const writes=asks.filter(r=>r.stage==='custom-section'||r.stage==='custom-edit');
   assert.deepEqual(writes.map(r=>r.stage),['custom-section','custom-edit','custom-edit'],'a changed offending field source was mistaken for stagnation: '+JSON.stringify(asks.map(r=>r.stage)));
   assert.deepEqual(writes.map(r=>r.maxTokens),[6000,2000,2000],'the field repair changed the issued token budgets');
   assert.deepEqual(writes.map(r=>r.thinking),[false,false,false],'the field repair escalated without a stall');
   const excerpt=text=>{const block=text.split('\nSOURCE fields.fragment.deal UTF-16 [')[1];const after=block.slice(block.indexOf('\n')+1);return after.split('\n')[0];};
   assert(writes[1].diagnostics.includes('Unbalanced field syntax')&&writes[2].diagnostics.includes('Unbalanced field syntax'),'the field verdict did not reach both asks');
   assert.notEqual(excerpt(writes[1].diagnostics),excerpt(writes[2].diagnostics),'a changed offending field source was mistaken for stagnation');
   assert.equal(checks,1,'only the repaired draft reaches a candidate check: '+checks);
  }
  else if(mode.startsWith('region-')){
   // A complete, nontruncated draft whose only defect is invalid syntax is repaired by localized region
   // edits against the issued internal revision: one write, then region-bound edits, never a rewrite.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='custom-section').length,1,mode+' rewrote the complete draft: '+JSON.stringify(asks.map(r=>r.stage)));
   assert(!asks.some(r=>r.stage==='custom-whole'),mode+' entered whole writing');
   assert.equal(asks.filter(r=>r.stage==='custom-edit').length,mode==='region-repair'?1:mode==='region-feedback-progress'?3:2,mode+' region edits '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(checks,1,'only the repaired draft reaches a candidate check: '+checks);
   assert(acceptedSource.deal.includes('f_gap_'),'the repaired section reached the accepted source');
   assert(acceptedSource.deal.includes('> 9'),'the localized functions repair reached the accepted source');
   const retainedText=[...acceptedSource.dealui.matchAll(/ui\.Text\(text: ("(?:[^"\\]|\\.)*")/g)].map(match=>JSON.parse(match[1]));
   assert(retainedText.includes('Retained authored text 😀'),'a working region was lost');
  }
  else if(mode==='selection-first-empty'){
   // An unusable first selection batch settles nothing: its empty reply is retried exactly once, the
   // second batch carries the ownership decision it never answered, and the catalogue section that
   // decision admits reaches assembly instead of being refused as unchecked ownership.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='selection-first').length,2,'the empty first batch was not retried exactly once');
   const second=asks.filter(r=>r.stage==='selection-second');assert.equal(second.length,1,'one second batch: '+JSON.stringify(asks.map(r=>r.stage)));
   const issued=JSON.parse(second[0].questions);
   const ownership=issued.filter(q=>q.id.startsWith('ownership_'));
   assert.equal(ownership.length,3,'the second batch did not carry every unanswered ownership decision: '+JSON.stringify(issued.map(q=>q.id)));
   assert(ownership.every(q=>q.decision==='ownership'&&q.threshold===0.2),'a carried ownership decision lost its category or threshold: '+JSON.stringify(ownership));
   assert.equal(issued.filter(q=>q.id==='items').length,1,'the second batch did not carry the unsettled implementation choice exactly once');
   assert(acceptedSource.deal.includes('f_section_items_'),'the ownership the second batch settled did not admit its checklist section: '+acceptedSource.deal.slice(0,2000));
   assert(acceptedSource.deal.includes('f_section_summary_summary'),'the accepted reader section did not reach assembly: '+acceptedSource.deal.slice(0,2000));
   assert(!acceptedSource.dealui.includes('items: missing')&&!acceptedSource.dealui.includes('choice: missing'),'a settled catalogue section was disclosed missing: '+acceptedSource.dealui);
   assert(!snapshot.result.diagnostics.includes('Content ownership unchecked'),'a settled ownership decision was judged unchecked: '+snapshot.result.diagnostics);
   assert.equal(checks,1);
  }
  else if(mode==='selection-first-empty-parts'){
   // The real-data decisions are first-batch questions too: an unusable first batch moves the live read's
   // and the text generation's own real-data question into the second batch, and the provider parts the
   // second batch selects are emitted from the answers that batch settled.
   assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
   assert(snapshot.result.candidateId,mode+' '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));
   assert.equal(asks.filter(r=>r.stage==='selection-first').length,2,'the empty first batch was not retried exactly once');
   const second=asks.filter(r=>r.stage==='selection-second');assert.equal(second.length,1,'one second batch: '+JSON.stringify(asks.map(r=>r.stage)));
   const issued=JSON.parse(second[0].questions);
   assert.equal(issued.filter(q=>q.decision==='real-data').length,2,'the second batch did not carry both unanswered real-data decisions: '+JSON.stringify(issued.map(q=>q.id)));
   assert(issued.filter(q=>q.decision==='real-data').every(q=>q.threshold===0.35),'a carried real-data decision lost its threshold');
   assert(acceptedSource.deal.includes('await f_parts_provider_scalar_0.read()'),'the live read the second batch settled emitted no call: '+acceptedSource.deal.slice(0,2000));
   assert(/await f_parts_textProvider_text_0\.generate\(prompt, 80(?:\.0)?\)/.test(acceptedSource.deal),'the text section the second batch settled emitted no call: '+acceptedSource.deal.slice(0,2000));
   assert.equal(checks,1);
  }
  else if(mode.startsWith('structural-')||['ordinary','repair','catalogue','catalogue-empty','catalogue-pair','catalogue-sections','catalogue-readonly','catalogue-readonly-empty','catalogue-undisclosed','catalogue-refused','recovery-reader','recovery-addition','catalogue-owned','catalogue-owned-unchecked','catalogue-owned-fabricated','catalogue-authored-minority','owned-alignment','scalar-read','provider-text','text-generation','text-generation-sections','mixed','partial','units-rejected'].includes(mode)) {
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId||mode==='structural-authority',mode+' '+JSON.stringify(snapshot.result));assert(checks>=1);
    assert(!asks.some(r=>r.stage==='custom-whole'),'Runnable ordinary result must never enter whole writing: '+mode+' '+JSON.stringify(asks.map(r=>r.stage)));
    if(mode==='repair'){
     assert.equal(checks,2);assert.equal(snapshot.result.attempts,2,'a failed check plus an accepted repair is two attempts');assert.equal(asks.filter(r=>r.stage==='assembled-edit').length,1);
     // A repaired pair is no longer the composition's deterministic projection, so the result carries
     // no reproducible composition record while its requirements, evidence, answers and provenance stay.
     assert.equal(typeof snapshot.result.composition,'object');assert.equal(Object.keys(snapshot.result.composition).length,0,'a repaired candidate persisted a stale composition record');
     assert(Array.isArray(snapshot.result.requirements)&&snapshot.result.requirements.length>0,'a repaired candidate lost its requirement record');
     assert(snapshot.result.provenance&&Array.isArray(snapshot.result.provenance.entries),'a repaired candidate lost its provenance');
    }
    if(mode==='ordinary'){
     assert.equal(snapshot.result.outcome,'built');assert.equal(checks,1);assert.equal(snapshot.result.attempts,1,'candidate checks are counted as attempts');assert.deepEqual(asks.map(r=>r.stage),['planning','requirement-review','selection-first','selection-second','coverage']);
     // Generation provenance is emitted beside the accepted source independently of the optional
     // reproducible composition record.
     assert(Array.isArray(snapshot.result.requirements)&&snapshot.result.requirements.some(r=>r.id==='preserve'),'the generation result lost the authoritative requirement record');
     assert(snapshot.result.evidence&&snapshot.result.evidence.requestId&&Array.isArray(snapshot.result.evidence.factIds),'the generation result lost its evidence provenance');
     assert(Array.isArray(snapshot.result.answers),'the generation result lost its resolved answers');
     assert(snapshot.result.provenance&&Array.isArray(snapshot.result.provenance.entries)&&snapshot.result.provenance.entries.length>0,'the generation result lost its full requirement provenance');
     assert(typeof snapshot.result.composition==='string'&&snapshot.result.composition.includes('"screen"'),'the generation result lost its reproducible composition record');
    }
    if(mode==='catalogue'){assert(asks.some(r=>r.stage==='content'));assert(asks.some(r=>r.stage==='alignment'));
     // Alignment round one offered the reader the accepted checklist already publishes, at the
     // nonlive-alignment threshold copied from the decision table, and only that reader: the need's
     // standalone kinds belong to the standalone round and are never merged into the reader question.
     const round=alignmentQuestions[0];assert.deepEqual(round.map(q=>q.id),['align_summary']);
     assert.equal(round[0].decision,'nonlive-alignment');assert.equal(round[0].threshold,0.5);
     assert(round[0].options.some(o=>o.id==='cat_summary_list_summary'),'the satisfied reader is offered');
     assert(!round[0].options.some(o=>o.id==='cat_summary_note'),'a standalone kind was merged into the reader question');
     assert(acceptedSource.deal.includes('f_section_summary_summary'),'the accepted reader reached assembly connected');
     // The catalogue selection button binds the disclosed label and consumes the number payload.
     assert(acceptedSource.dealui.includes('ui.Button(text: "Alpha", onClick: action app.f_section_choice_Select {value: "Alpha", rank: payload})'),acceptedSource.dealui);
     assert(/export\s+class\s+f_section_choice_Select\s*\{\s*value\s*:\s*string\s*;\s*rank\s*:\s*number\s*;\s*\}/.test(acceptedSource.deal),acceptedSource.deal);}
    if(mode==='catalogue-pair'){
     // One plan carries the two documented publisher/reader pairs. Both publishers - master_list with
     // its optional query reader and itinerary with its optional start/deadline readers - are deferred to
     // the placement step, so the accepted pair proves they reserved their publications before any reader
     // connected and that both required readers resolved the publisher's issued source.
     assert(asks.some(r=>r.stage==='content'));
     assert.equal(alignmentAsks,0,'a selected pair was re-asked by alignment: '+JSON.stringify(alignmentQuestions));
     assert(!asks.some(r=>r.stage.startsWith('custom')),'a covered pair entered the writer: '+JSON.stringify(asks.map(r=>r.stage)));
     assert(acceptedSource.deal.includes('f_section_items_items')&&acceptedSource.deal.includes('f_section_items_selected'),'the master_list publication reserved no items/selected source: '+acceptedSource.deal.slice(0,2000));
     assert(acceptedSource.deal.includes('f_section_stops_done')&&acceptedSource.deal.includes('f_section_stops_total'),'the itinerary publication reserved no done/total source: '+acceptedSource.deal.slice(0,2000));
     assert(acceptedSource.deal.includes('state.f_section_items_items')&&acceptedSource.deal.includes('state.f_section_items_selected'),'the detail reader did not read the selected row of its publisher: '+acceptedSource.deal.slice(0,4000));
     assert(acceptedSource.deal.includes('state.f_section_stops_done')&&acceptedSource.deal.includes('state.f_section_stops_total'),'the summary reader did not read the published completion: '+acceptedSource.deal.slice(0,4000));
     assert(acceptedSource.deal.includes('let widened: string = item.label.toLowerCase()'),'the authored rowMatches body did not reach the composed pair: '+acceptedSource.deal.slice(0,4000));
    }
    if(mode==='catalogue-empty'){assert(asks.some(r=>r.stage==='content'));
     // The two composition-time empty-row notices are emitted unconditionally with their message.
     assert(acceptedSource.dealui.includes('ui.Text(text: "No disclosed facts", style: "muted")'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Text(text: "No disclosed items", style: "muted")'),acceptedSource.dealui);}
    if(mode==='catalogue-sections'){assert(asks.some(r=>r.stage==='content'));
     // The fact sections bind their declared pack container and keep the label and value roles apart.
     assert(acceptedSource.dealui.includes('ui.MetricGroup() {'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Stat(label: "first", value: "items")'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Stat(label: "second", value: "done")'),acceptedSource.dealui);
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),acceptedSource.dealui);}
    if(mode==='catalogue-readonly'){assert(asks.some(r=>r.stage==='content'));
     // Every read-only section is emitted against the shipped pack and seeds its disclosed content.
     assert(acceptedSource.dealui.includes('ui.Table(headers: state.f_section_table_headers, columns: 3.0) {'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.TableRow(cells: state.f_section_table_row_0)'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.TimelineItem(title: "Standup", subtitle: "daily", trailing: "09:30")'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Sparkline(series: state.f_section_bars_series, maximum: 10.0, categories: state.f_section_bars_categories, bars: true, minimum: 0.0)'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Sparkline(series: state.f_section_trend_series, maximum: 3.0, categories: state.f_section_trend_categories, minimum: (-3.0))'),acceptedSource.dealui);
     // Check decoded seed values, not the printer's array spacing or numeric spelling.
     const row=acceptedSource.deal.match(/\bf_section_table_row_1\s*:\s*(\[[^\n]*?\])/);
     assert(row,'the table row seed is absent');
     assert.deepEqual(JSON.parse(row[1]),['Food','2.5','sh"q\\b\n\u{1F600}\u0001end']);
     assert(/\bf_section_trend_series\s*:\s*\[\s*(?:-2(?:\.0)?|\(-2(?:\.0)?\))\s*,\s*0\.25\s*,\s*3(?:\.0)?\s*\]/.test(acceptedSource.deal),acceptedSource.deal);}
    if(mode==='catalogue-readonly-empty'){assert(asks.some(r=>r.stage==='content'));
     // Empty sections compile as their explanation alone: no container with missing children, no picture.
     for(const notice of ['No disclosed rows','No disclosed entries','No disclosed points'])assert(acceptedSource.dealui.includes('ui.Text(text: "'+notice+'", style: "muted")'),acceptedSource.dealui);
     assert(!acceptedSource.dealui.includes('ui.Table(')&&!acceptedSource.dealui.includes('ui.Timeline(')&&!acceptedSource.dealui.includes('ui.Sparkline('),acceptedSource.dealui);
     assert(!acceptedSource.deal.includes('f_section_table_')&&!acceptedSource.deal.includes('f_section_rail_')&&!acceptedSource.deal.includes('f_section_bars_'),'an empty section seeds no state');}
    if(mode==='catalogue-undisclosed'){
     // The predicate at its single production call site refuses the whole instance: the authored
     // highlight compiles, the fabricated cell never reaches the source, and the need stays open.
     assert(!acceptedSource.dealui.includes('ui.Table(')&&!acceptedSource.deal.includes('f_section_table_'),acceptedSource.dealui);
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),acceptedSource.dealui);
     assert(!acceptedSource.dealui.includes('invented')&&!acceptedSource.deal.includes('invented'),'the fabricated cell never reaches the compiled source');
     assert(asks.some(r=>r.stage.startsWith('custom')),'the undisclosed need stayed open for custom writing');
     // The obligation the refused fill had reserved reopens from the composition the stage really placed:
     // the recovery batch offers the need's remaining eligible kinds, never the kind that failed for it
     // and never a kind a placed instance already holds, so an unusable first choice suppresses no
     // eligible resolution (spec-v0.9 "Mechanism resolution and bindings").
     const reopened=alignmentQuestions.flat().filter(question=>question.id==='align_table');
     assert.equal(reopened.length,1,'the failed obligation was not reopened: '+JSON.stringify(alignmentQuestions));
     assert(!reopened[0].options.some(option=>option.id==='cat_table_data_table'),'the kind that failed for its own obligation was offered again');
     assert(reopened[0].options.length>2,'the reopened obligation was offered no alternative: '+JSON.stringify(reopened[0].options));
     assert(!reopened[0].options.some(option=>option.id==='cat_table_spotlight'),'a kind a placed instance holds was offered again');
     // The refused need keeps its located reason in the shipped notice, not a generic coverage gap.
     assert(acceptedSource.dealui.includes('table: missing — Undisclosed personal or factual content: section_table (data_table): row 1 cell 2'),acceptedSource.dealui);}
    if(mode==='recovery-reader'){
     // A selected publisher's fill was refused, so its reader has no publisher to connect: neither
     // obligation is fulfilment, and the recovery batch resolves both from the composition that really
     // exists. It offers the failed publisher's remaining kinds, the failed reader's remaining standalone
     // kinds, and a reader only a placed publisher enables - never the kind that failed for its own
     // obligation and never a kind a placed instance holds (spec-v0.9 "Mechanism resolution and
     // bindings": reopen needs after failed implementation or placement).
     const reopened=alignmentQuestions.flat();
     assert.deepEqual(reopened.map(q=>q.id),['align_items','align_summary'],'the failed publisher and its reader were not reopened: '+JSON.stringify(alignmentQuestions));
     const items=reopened.find(q=>q.id==='align_items');const summary=reopened.find(q=>q.id==='align_summary');
     assert(!items.options.some(o=>o.id==='cat_items_checklist'),'the kind that failed for its own obligation was offered again: '+JSON.stringify(items.options));
     assert(!items.options.some(o=>o.id==='cat_items_spotlight'),'a kind a placed instance holds was offered again: '+JSON.stringify(items.options));
     assert(!summary.options.some(o=>o.id==='cat_summary_list_summary'),'the reader kind that failed placement was offered again: '+JSON.stringify(summary.options));
     assert(!summary.options.some(o=>o.id==='cat_summary_progress_line'),'a reader was offered with no placed publisher: '+JSON.stringify(summary.options));
     assert(summary.options.some(o=>o.id==='cat_summary_metrics'),'the reader was offered no standalone alternative: '+JSON.stringify(summary.options));
     // The fabricated-quote need beside them is rejected before any stage implements it, so the recovery
     // pass offers it no kind a failed reservation released and no section for its asserted wording ships:
     // the same refusal the ordinary alignment stage applies holds on the recovery route.
     assert(!reopened.some(q=>q.id==='align_refused'),'a rejected need was reopened from a released kind: '+JSON.stringify(alignmentQuestions));
     assert(!acceptedSource.deal.includes('f_section_refused_'),'a section for fabricated request wording reached the source: '+acceptedSource.deal.slice(0,1500));
     assert(acceptedSource.dealui.includes('refused: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),acceptedSource.dealui);
     // The unplaceable reader keeps its located reason, and the sibling that was really implemented keeps
     // its own instance and content.
     assert(acceptedSource.dealui.includes('summary: missing — Required reader port has no publisher: done'),acceptedSource.dealui);
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),'a surviving sibling lost its ownership: '+acceptedSource.dealui.slice(0,1500));
    }
    if(mode==='recovery-addition'){
     // The second batch implemented the need, so the addition decision the first batch's settled set
     // produced decides an addition the later batch made unnecessary: its refusal cannot withhold the
     // recovery of the failed implementation, which reaches the writer with its located failure evidence.
     const writes=asks.filter(r=>r.stage==='custom-section');
     assert.equal(writes.length,1,'the failed implementation did not reach the writer: '+JSON.stringify(asks.map(r=>r.stage)));
     const written=(writes[0].input.match(/missing needs: (\[[^\]]*\])/)||[''])[0];
     assert(written.includes('"table"'),'the failed implementation was withheld from the writer: '+written);
     assert(acceptedSource.dealui.includes('table: missing — Undisclosed personal or factual content: section_table (data_table): row 1 cell 2'),acceptedSource.dealui);
     const reopened=alignmentQuestions.flat().filter(q=>q.id==='align_table');
     assert.equal(reopened.length,1,'the failed obligation was not reopened: '+JSON.stringify(alignmentQuestions));
     assert(!reopened[0].options.some(o=>o.id==='cat_table_data_table'),'the kind that failed for its own obligation was offered again');
    }
    if(mode==='catalogue-refused'){
     // A decoded-parameter refusal (here a row that does not match its headers) reaches the shipped notice
     // under the instance identity instead of a generic coverage gap, and the refused instance seeds no
     // state while the other filled instance still assembles.
     assert(acceptedSource.dealui.includes('table: missing — Catalogue instance table: Catalogue columns match headers'),acceptedSource.dealui);
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),'the other filled instance still assembles');
     assert(asks.some(r=>r.stage==='custom-section'),'the refused need stays open for its own section write');}
    if(mode==='scalar-read'){
     // The scalar-read emitter's Load button carries the current sequence and consumes the number payload.
     assert(asks.length>0&&asks[0].input.includes('COMPILER PROVIDER DECLARATIONS\n// host/probe\nexport function read(): Promise<number>;'),'the planning prompt carries the declared provider declaration');
     assert(acceptedSource.dealui.includes('ui.Button(text: "Load Scalar", value: state.f_parts_scalar_0_sequence, onClick: action app.f_parts_Load_scalar_0 {sequence: payload})'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Text(text: state.f_parts_scalar_0_notice_display)'),acceptedSource.dealui);
     // The status text is a derived value that states expired evidence instead of the reply's message, so
     // the result it accompanies is displayed stale and never reported as current.
     assert(/export\s+function\s+f_parts_notice_scalar_0\s*\(\s*state\s*:\s*AppState\s*\)\s*:\s*string\b/.test(acceptedSource.deal)&&acceptedSource.deal.includes('Provider evidence expired; load again'),acceptedSource.deal);
     assert(/export\s+class\s+f_parts_Load_scalar_0\s*\{\s*sequence\s*:\s*number\s*;\s*\}/.test(acceptedSource.deal),acceptedSource.deal);}
    if(mode==='provider-text'){
     // Both provider parts of the owner compose into one instance: the live read's Load control and the
     // text section's own generate control render side by side, each dispatches through its own emitted
     // effect and provider module, and the whole instance emits the Session import exactly once.
     assert.equal((acceptedSource.dealui.match(/ui\.Button\(/g)||[]).length,2,'each provider section renders its own one button: '+acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Button(text: "Load Scalar", value: state.f_parts_scalar_0_sequence, onClick: action app.f_parts_Load_scalar_0 {sequence: payload})'),'the live read section renders no Load control: '+acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Button(text: state.f_parts_text_0_label_display, value: state.f_parts_text_0_sequence, onClick: action app.f_parts_Generate_text_0 {sequence: payload})'),'the text section renders no generate control: '+acceptedSource.dealui);
     assert(acceptedSource.deal.includes('export function f_parts_start_scalar_0(')&&acceptedSource.deal.includes('export function f_parts_start_text_0('),'both sections emit their press reducer: '+acceptedSource.deal.slice(0,2000));
     assert(acceptedSource.deal.includes('await f_parts_provider_scalar_0.read()'),'the live read section dispatches no provider call');
     assert(/await f_parts_textProvider_text_0\.generate\(prompt, 80(?:\.0)?\)/.test(acceptedSource.deal),'the text section dispatches no provider call');
     assert.equal((acceptedSource.deal.match(/import \* as f_parts_session from "embedding\/session";/g)||[]).length,1,'the composition imports the Session more than once: '+acceptedSource.deal.slice(0,600));
     assert.equal((acceptedSource.deal.match(/session\.epoch\("host\/text"\)/g)||[]).length,3,'the text section re-reads the live permission epoch before its call and before its reply');
     assert(acceptedSource.deal.includes('session.granted("host/probe")'),'the live read section reads no live module grant');
     assert(asks[0].input.includes('// host/probe\nexport function read(): Promise<number>;'),'the planning prompt carries the declared provider declaration');
     assert(asks[0].input.includes('// host/text\nexport function generate(arg0: string, arg1: number): Promise<string>;'),'the planning prompt carries the declared text-generation declaration');
    }
    if(mode.startsWith('text-generation')){
     // The runtime text-generation capability is bound as an ordinary issued action: one button per
     // section, an editable prompt, the waiting/result status and the produced text, and the disclosure
     // is the declared contract the planning prompt carries.
     assert(asks.length>0&&asks[0].input.includes('// host/text\nexport function generate(arg0: string, arg1: number): Promise<string>;'),'the planning prompt carries the declared text-generation declaration: '+asks[0].input.slice(0,600));
     assert.equal((acceptedSource.dealui.match(/ui\.Button\(/g)||[]).length,mode==='text-generation'?1:2,'each text section renders exactly one button');
     assert(acceptedSource.dealui.includes('ui.TextField(label: "Prompt", value: state.f_parts_text_0_draft, onChange: action app.f_parts_Change_text_0 {value: payload})'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Button(text: state.f_parts_text_0_label_display, value: state.f_parts_text_0_sequence, onClick: action app.f_parts_Generate_text_0 {sequence: payload})'),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('ui.Text(text: state.f_parts_text_0_status)'),acceptedSource.dealui);
     // The answer is authoritative state, so it persists; the cache, the counter and the Session reading
     // are runtime resources of the owner, issued once for the composition.
     assert(/  f_parts_text_0_reply: string;\n/.test(acceptedSource.deal),acceptedSource.deal);
     for(const name of ['textNow','textCacheKeys','textCacheTexts','textCacheAt','textCacheUsed','textDispatch'])assert(new RegExp('  f_parts_'+name+': ').test(acceptedSource.deal),name+' is not emitted as the owner\'s composition-scope runtime field');
     assert(!/  f_parts_text_0_cachePrompt: /.test(acceptedSource.deal),'the answer cache is issued per section instead of once for the owner');
     assert(!/  f_parts_text_0_dispatch: /.test(acceptedSource.deal),'the rolling counter is issued per section instead of once for the owner');
     // The accepted invocation - its action, its pending marker and the press sequence that correlates
     // its reply - is admission state and a pending effect, never authoritative business state: the
     // emitted projection excludes it and a restore starts idle.
     assert(!/  f_parts_textConsent: string;\n/.test(acceptedSource.deal),'the section keeps a sticky consent flag instead of deciding each press from the live Session facts');
     const ownerRoles=Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root,'build/v08-cutover/composed-executable/js/admission.json'),'utf8')).composition.owners.map(owner=>[owner.name,owner.role]));
     for(const name of ['f_parts_text_0_action','f_parts_text_0_pending','f_parts_text_0_sequence'])assert.equal(ownerRoles[name],'runtime',name+' is emitted as authoritative business state');
     for(const name of ['f_parts_text_0_draft','f_parts_text_0_reply','f_parts_text_0_code','f_parts_text_0_outcome','f_parts_text_0_status'])assert.equal(ownerRoles[name],'authoritative',name+' left the persisted business state');
     // The emitted sections look their answers up in that one list by the policy identity.
     assert.equal((acceptedSource.deal.match(/textHit\(state, key, now\)/g)||[]).length,mode==='text-generation'?1:2,'each section looks its answer up in one owner cache');
     assert.equal((acceptedSource.deal.match(/textRequests\(state, now\)/g)||[]).length,mode==='text-generation'?1:2,'each section counts against the owner\'s one rolling window');
     // The identity the lookup and the store use carries the live authority scope - the permission
     // epoch, the grant, the Session lifetime and the provider consent of the press - not the constant
     // module, so an answer produced under a permission or consent scope that no longer holds is never
     // reused.
     assert(acceptedSource.deal.includes('textScope(epoch, granted, lifetime, consent)'),'the emitted press does not capture the provider consent scope: '+acceptedSource.deal);
     assert(/textIdentity\(scope, "host\/text\/generate", state\.f_parts_text_0_draft, 80(?:\.0)?\)/.test(acceptedSource.deal),'the emitted lookup carries no live authority scope and capability of the binding: '+acceptedSource.deal);
     assert(/textIdentity\(action\.scope, "host\/text\/generate", action\.prompt, 80(?:\.0)?\)/.test(acceptedSource.deal),'the emitted store carries no authority scope the call was admitted under');
     assert(/start_text_0\(state: AppState, action: f_parts_Generate_text_0, epoch: number, lifetime: string, granted: boolean, classification: string, consent: string\)/.test(acceptedSource.deal),'owner reducer must receive captured authority as typed inputs');
     // The emitted operation is wired to the Session's own live facts: the grant, the permission epoch,
     // the Session lifetime and the host's classification are read before the call and again before the
     // reply is admitted, exactly as the sibling provider part's emitted admission reads them.
     assert(acceptedSource.deal.includes('import * as f_parts_session from "embedding/session";'),'the emitted part imports no live Session facts: '+acceptedSource.deal.slice(0,600));
     assert.equal((acceptedSource.deal.match(/session\.epoch\("host\/text"\)/g)||[]).length,mode==='text-generation'?3:6,'each section re-reads the live permission epoch before its call and before its reply');
     assert(acceptedSource.deal.includes('session.lifetime()'),'the emitted part reads no live Session lifetime');
     assert(acceptedSource.deal.includes('session.granted("host/text")'),'the emitted part reads no live module grant');
     assert(acceptedSource.deal.includes('session.classification("host/text", "generate")'),'the emitted part reads no host classification of the disclosed function');
     assert(acceptedSource.deal.includes('session.consent("host/text")'),'the emitted part reads no live provider consent');
     assert.equal((acceptedSource.deal.match(/session\.consent\("host\/text"\)/g)||[]).length,mode==='text-generation'?3:6,'each section re-reads the live provider consent before reuse, before its call and before its reply');
     if(mode==='text-generation-sections'){
      // The two sections of one owner keep their own business state and share the owner's bookkeeping.
      assert(/  f_parts_text_1_reply: string;\n/.test(acceptedSource.deal),acceptedSource.deal);
      assert.equal((acceptedSource.deal.match(/  f_parts_textCacheKeys: /g)||[]).length,1,'the owner answer cache is issued more than once');
      assert(acceptedSource.dealui.includes('ui.Button(text: state.f_parts_text_1_label_display, value: state.f_parts_text_1_sequence, onClick: action app.f_parts_Generate_text_1 {sequence: payload})'),acceptedSource.dealui);
      const ownerRuntime=JSON.parse(fs.readFileSync(path.join(root,'build/v08-cutover/composed-executable/js/admission.json'),'utf8')).composition.runtime;
      assert.equal(ownerRuntime.filter(name=>['f_parts_textNow','f_parts_textCacheKeys','f_parts_textCacheTexts','f_parts_textCacheAt','f_parts_textCacheUsed','f_parts_textDispatch'].includes(name)).length,6,'the composed manifest declares the owner\'s six shared runtime fields');
      assert(!ownerRuntime.some(name=>name.startsWith('f_parts_text_0_cache')||name.startsWith('f_parts_text_1_cache')||name==='f_parts_text_1_dispatch'),'the composed manifest still scopes the cache or counter per section');
     }
     // Both windows are decided on the host millisecond reading the Session publishes into that field,
     // not a separate wall-clock read: the emitted reducer reads the published
     // reading for the press and the completion stores the answer at the reading of its completion.
     assert(acceptedSource.deal.includes('let now: number = state.f_parts_textNow;'),'the press does not decide the windows from the published host reading');
     assert(acceptedSource.deal.includes('action.text, state.f_parts_textNow)'),'the completion is not stored at the published host reading');
     assert.equal((acceptedSource.deal.match(/\bDate\s*\.\s*now\s*\(/g)||[]).length,1,'only initialization may read Date.now in this fixture');
     assert(/function initialState\(\): AppState \{\s*let capturedTime: number = Date\.now\(\)/.test(acceptedSource.deal),'initialization captures one wall-clock reading');
     assert(acceptedSource.deal.includes('export class f_parts_TextNow {'),'the owner issues no reading action for the Session');
     assert(acceptedSource.dealui.includes('ui.Ticker(id: "text_now", intervalMs: 1000.0, running: false, onTick: action app.f_parts_TextNow {now: payload})'),acceptedSource.dealui);
     if(mode==='text-generation'){
      // The reading carrier is issued composition metadata the Session binding resolves from the tree.
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'build/v08-cutover/composed-executable/js/admission.json'),'utf8')).composition.readings,['text_now'],'the composed manifest issues the owner\'s Session reading carrier');
     }
     assert(/text\.length >= 1(?:\.0)?/.test(acceptedSource.deal)&&/text\.length <= 2000(?:\.0)?/.test(acceptedSource.deal),'the emitted prompt bound is the specification 2000 UTF-16 units: '+acceptedSource.deal.slice(0,4000));
     assert(acceptedSource.deal.includes('let prompt: string = state.f_parts_text_0_draft;'),'the emitted effect does not carry the pressed prompt');
     assert(/await f_parts_textProvider_text_0\.generate\(prompt, 80(?:\.0)?\)/.test(acceptedSource.deal),'the emitted effect calls the disclosed capability');
     assert.equal((acceptedSource.deal.match(/\.generate\(/g)||[]).length,mode==='text-generation'?1:2,'the emitted part issues exactly one call per section: no retry loop');}
    if(mode==='catalogue-owned'){
     // A user-owned section the request quotes exactly is evidenced and covered: the section assembles,
     // no writer is asked for a covered need, and no unchecked or missing disclosure reaches the source.
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),acceptedSource.dealui);
     assert(!acceptedSource.dealui.includes('owned: unchecked')&&!acceptedSource.dealui.includes('owned: missing'),'a user-owned section with an exact request quote was disclosed as unproven: '+acceptedSource.dealui);
     assert(!snapshot.result.diagnostics.includes('no exact quote evidence'),snapshot.result.diagnostics);
     assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'a covered user-owned section still sent its need to the writer');}
    if(mode==='catalogue-owned-unchecked'){
     // A section with no request quote keeps its disclosed content and its instance, and its need is
     // disclosed unchecked instead of rejected as a validated missing gap.
     assert(spotlight('Highlighted message').test(acceptedSource.dealui),acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('owned: unchecked — Content or action need has no exact quote evidence'),acceptedSource.dealui);
     assert(!snapshot.result.diagnostics.includes('owned: missing'),'an absent request quote was reported as a validated gap: '+snapshot.result.diagnostics);
     assert(snapshot.result.diagnostics.includes('preserve: unchecked;'),'unchecked quote evidence was lost from the original requirement verdict: '+snapshot.result.diagnostics);
     assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'unchecked original requirement was not disclosed: '+acceptedSource.dealui);
     assert.equal(asks.filter(r=>r.stage==='custom-section').length,0,'a need with an absent quote was handed to a writer');}
    if(mode==='catalogue-owned-fabricated'){
     // A nonempty quote the frozen request never contains is fabricated evidence: the section never
     // assembles, the need keeps the located reason, and no writer may implement the rejected need.
     assert(!acceptedSource.deal.includes('f_section_owned_')&&!spotlight('Highlighted message').test(acceptedSource.dealui),'a section with a fabricated request quote reached the composition');
     assert(acceptedSource.dealui.includes('owned: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),acceptedSource.dealui);
     assert(!writtenNeeds(asks).some(v=>v.includes('"owned"')),'the rejected need was handed to the writer: '+JSON.stringify(writtenNeeds(asks)));}
    if(mode==='catalogue-authored-minority'){
     // Request-quote evidence is not an ownership decision: the same fabricated quote is refused for a
     // section the initial batch selected with an authored winning answer, and the user probability the
     // alignment rule reads cannot make fabricated request wording real either.
     assert(!acceptedSource.deal.includes('f_section_owned_')&&!spotlight('Highlighted message').test(acceptedSource.dealui),'a section with a fabricated request quote reached the composition: '+acceptedSource.dealui);
     assert(acceptedSource.dealui.includes('owned: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),acceptedSource.dealui);
     assert(!writtenNeeds(asks).some(v=>v.includes('"owned"')),'the rejected need still sent its need to the writer: '+JSON.stringify(writtenNeeds(asks)));}
    if(mode==='owned-alignment'){
     // A need whose quote the frozen request never contains is rejected before alignment: the stage is
     // never asked for it, so it instantiates nothing and keeps the located reason instead of being
     // resolved by any ownership answer.
     assert.equal(alignmentQuestions.length,0,'a rejected need was offered to alignment: '+JSON.stringify(alignmentQuestions.map(round=>round.map(q=>q.id))));
     assert(!acceptedSource.deal.includes('f_section_aligned_')&&!spotlight('Highlighted message').test(acceptedSource.dealui),'an alignment-owned section with a fabricated quote reached the composition');
     assert(acceptedSource.dealui.includes('aligned: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),acceptedSource.dealui);
     assert(!writtenNeeds(asks).some(v=>v.includes('"aligned"')),'the rejected aligned need was handed to the writer: '+JSON.stringify(writtenNeeds(asks)));}
    if(mode.startsWith('structural-')){
     // The selector issues one structural-edit batch from the issued record and the validated coverage
     // gap: the applicable issued kinds beside `unavailable`, at the specification's threshold and
     // budget. The repair is the production record-to-source rebuild, so its compile is the composed
     // pair the assembler emitted from the edited record, never bytes a fixture supplied.
     const batches=asks.filter(r=>r.stage==='structural-edit');
     assert.equal(batches.length,1,'the selector issues exactly one structural-edit batch: '+JSON.stringify(asks.map(r=>r.stage)));
     assert.equal(batches[0].maxTokens,4000,'the structural edit uses its declared budget');
     const issued=JSON.parse(batches[0].questions);
     assert.equal(issued.length,1,'one structural question per validated gap: '+JSON.stringify(issued));
     assert.equal(issued[0].id,'structural_facts');assert.equal(issued[0].decision,'structural-edit');
     assert.equal(issued[0].threshold,0.6,'the structural-edit threshold is the issued 0.6');
     assert(issued[0].options.some(option=>option.id==='kind_spotlight'),'the applicable issued kind was not offered');
     assert.equal(issued[0].options.at(-1).id,'unavailable','the selector could not retain the assembled composition');
     assert.equal(asks.filter(r=>r.stage==='content').length,(mode==='structural-repair'||mode==='structural-check-failed'||mode==='structural-refused-addition'||mode==='structural-authority')?2:1,'only an accepted structural edit fills its replacement: '+JSON.stringify(asks.map(r=>r.stage)));
     if(mode==='structural-repair'||mode==='structural-refused-addition'){
      // The accepted repair replaced the section in the record, the assembler rebuilt the pair from that
      // record, and the checked rebuild became the candidate: one check, one attempt.
      assert.equal(checks,1,'the structural rebuild is compiled once: '+checks);
      assert.equal(snapshot.result.attempts,1,'the structural rebuild check is one attempt: '+snapshot.result.attempts);
      assert(acceptedSource.deal.includes('export class AppState'),'the accepted pair is not assembled source');
      assert(spotlight('Highlighted message').test(acceptedSource.dealui),'the rebuilt pair is not the selected replacement section: diagnostics='+JSON.stringify(snapshot.result.diagnostics)+' '+acceptedSource.dealui.slice(0,600));
      assert(!acceptedSource.deal.includes('f_section_facts_values'),'the section the edit replaced survived in the accepted pair');
      assert(!asks.some(r=>r.stage.startsWith('custom')),'an accepted structural edit also wrote a custom section');
      if(mode==='structural-refused-addition'){
       // The same record flow with one difference: the second batch refused the writer's addition for
       // the gap need. That refusal may withhold the writer, but it never withdraws the judge's validated
       // gap, so the authorized structural repair still runs and commits.
       assert(snapshot.result.diagnostics.includes('structural edit committed'),'a refused addition withdrew the validated gap repair: '+snapshot.result.diagnostics);
       assert(!acceptedSource.dealui.includes('notice_facts'),'the repaired gap was still disclosed as missing: '+acceptedSource.dealui);
      }
     }else if(mode==='structural-authority'){
      // A repair candidate rejected by an authority verdict ends the request as itself: it authorizes no
      // further writer, no fallback partial and no source feedback.
      assert.equal(checks,1,'the authority verdict checked the repaired candidate once: '+checks);
      assert.equal(snapshot.result.candidateId,'','an authority-rejected repair published a candidate');
      assert.equal(snapshot.result.outcome,'terminal-failure','an authority repair verdict was downgraded: '+snapshot.result.outcome);
      assert.equal(snapshot.result.diagnostics,'ADMISSION_IMPORT: std/console','the authority verdict was hidden: '+snapshot.result.diagnostics);
      assert(!asks.some(r=>r.stage.startsWith('custom')),'an authority verdict authorized writer repair: '+JSON.stringify(asks.map(r=>r.stage)));
      assert.equal(snapshot.result.attempts,1,'the rejected repair check was not charged: '+snapshot.result.attempts);
     }else if(mode==='structural-check-failed'){
      // The rebuilt pair compiled and was checked, and the check refused it: that candidate check is an
      // attempt even though nothing was committed, and the writer's own check is added to it.
      assert.equal(checks,2,'the failed structural rebuild and the writer candidate are both compiled: '+checks);
      assert.equal(snapshot.result.attempts,2,'a failed structural candidate check was not counted as an attempt: '+snapshot.result.attempts);
      assert(compiledPairs[0].includes('Highlighted message'),'the first candidate check was not the rebuilt replacement section');
      assert(!compiledPairs[1].includes('Highlighted message'),'the writer checked the replacement the structural edit already refused');
      assert(asks.some(r=>r.stage.startsWith('custom')),'a refused structural check did not fall back to the writer: '+JSON.stringify(asks.map(r=>r.stage)));
      assert(!spotlight('Highlighted message').test(acceptedSource.dealui),'a refused structural rebuild was committed');
     }else{
      // A refused structural choice edits nothing: the replacement section is never filled or compiled,
      // and the missing behavior still reaches the writer that owns it.
      const customAsk=asks.find(r=>r.stage.startsWith('custom'));
      assert(customAsk,'a refused structural edit did not fall back to writing: '+JSON.stringify(asks.map(r=>r.stage)));
      assert(!acceptedSource.dealui.includes('Highlighted message'),'a refused structural edit was committed');
      assert.equal(checks,1,'a refused structural choice compiled a replacement: '+checks);
      assert.equal(snapshot.result.attempts,1,'only the writer candidate check is an attempt: '+snapshot.result.attempts);
     }
    }
    if(mode==='mixed'){assert(asks.some(r=>r.stage==='custom-section'));assert(acceptedSource.deal.includes('f_parts_value'));assert(acceptedSource.deal.includes('f_gap_Change'));
     assert(acceptedSource.dealui.includes('When(has(state.f_gap_row.entry))'),'the admitted view lost the qualified presence predicate');
     // No alignment answer added a publisher, so the reader round is never issued.
     assert.equal(alignmentAsks,1,'a stage that added no publisher issued a later round: '+JSON.stringify(alignmentQuestions));}
    if(mode==='units-rejected'){assert(acceptedSource.dealui.includes('notice_wrong_scale'));assert(!acceptedSource.deal.includes('f_parts_wrong_scale:'));assert(acceptedSource.deal.includes('f_parts_calculate:'));}
    if(mode==='partial'){assert(acceptedSource.dealui.includes('notice_extra'));assert(acceptedSource.deal.includes('f_parts_value'));}
   }
   else if(mode==='quote-gap'){
    // The gap writer's success return used to discard the request-quote refusal with the composition it was
    // recorded on. The rejected need keeps its located reason in the result and in the pair the writer ships,
    // and it is never handed to the writer that implements the need beside it.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert(snapshot.result.candidateId,mode+' did not build: '+JSON.stringify(snapshot.result));
    const section=asks.filter(r=>r.stage==='custom-section');assert.equal(section.length,1,'the gap writer was not asked for the remaining need: '+JSON.stringify(asks.map(r=>r.stage)));
    const written=JSON.parse(section[0].input.match(/missing needs: (\[[^\]]*\])/)[1]);
    assert(!written.includes('forged'),'a need whose quote the request never contains was handed to the gap writer: '+JSON.stringify(written));
    assert(written.includes('extra'),'the authorized need no longer reaches the writer: '+JSON.stringify(written));
    assert(acceptedSource.dealui.includes('forged: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the written pair shipped no disclosure of the refused need: '+acceptedSource.dealui);
    assert(snapshot.result.diagnostics.includes('forged: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the refused need kept no located diagnostic: '+snapshot.result.diagnostics);
    assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'the custom partial lost its visible requirement gap notice: '+acceptedSource.dealui);
   }
   else if(mode==='quote-whole'){
    // An unusable second batch leaves no composition, so the whole-writing fallback writes the request
    // against the plan. Request-quote evidence is applied there too: the fabricated need is absent from the
    // plan the writer receives and disclosed with its located reason, and the exactly quoted need beside it
    // is still written.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    assert(snapshot.result.candidateId,mode+' did not build: '+JSON.stringify(snapshot.result));
    assert(checks>0,'the fallback candidate was not checked');
    const whole=asks.filter(r=>r.stage==='custom-whole');
    assert.equal(whole.length,1,'the whole-writing fallback did not write the candidate: '+JSON.stringify(asks.map(r=>r.stage)));
    const written=whole[0].input.split('\nCURRENT PLAN\n')[1].split('\nRESOLVED ANSWERS')[0];
    const projected=JSON.parse(written);
    assert(!projected.needs.some(n=>n.id==='transfer'),'a need whose quote the request never contains reached the whole writer: '+written);
    assert(projected.requirements[0].needs.includes('transfer'),'the refused need lost its original requirement link');
    assert(acceptedSource.dealui.includes('Requirement preserve: missing or unchecked original behavior'),'the refused need lost its requirement notice');
    assert(written.includes('"submit"'),'the exactly quoted need was dropped from the whole writer plan: '+written);
    assert(snapshot.result.diagnostics.includes('transfer: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the refused need kept no located diagnostic: '+snapshot.result.diagnostics);
    assert(acceptedSource.dealui.includes('transfer: missing — Content or action quote is not exact request, answer or identified disclosed fact evidence'),'the fallback shipped no disclosure of the refused need: '+acceptedSource.dealui);
    assert(written.includes('"note"'),'the need with no exact quote was dropped from the whole writer plan: '+written);
    assert(acceptedSource.dealui.includes('note: unchecked — Content or action need has no exact quote evidence'),'the fallback shipped no unchecked disclosure for the need with no exact quote: '+acceptedSource.dealui);
    assert(snapshot.result.diagnostics.includes('note: unchecked — Content or action need has no exact quote evidence'),'the need with no exact quote was reported covered: '+snapshot.result.diagnostics);
    assert(!snapshot.result.diagnostics.includes('submit:'),'the exactly quoted need was disclosed as unproven: '+snapshot.result.diagnostics);
   }
   else if(mode==='whole-bindings'){assertWholeBindings(asks,snapshot,acceptedSource,acceptedMetadata);}
   else if(mode==='structured-chain'){assert.equal(snapshot.error,null,'structured-chain '+JSON.stringify(snapshot.error));assert(snapshot.result.candidateId,'structured-chain must build: '+JSON.stringify(snapshot.result)+' stages '+JSON.stringify(asks.map(r=>r.stage)));assert(acceptedSource.deal.includes('await f_whole_loadMenu(state, action)')||acceptedSource.deal.includes('await f_whole_menu'),'the menu effect did not reach assembly');assert(/host\/catalogue/.test(acceptedSource.deal),'the emitted pair lost its provider import');assert(acceptedSource.deal.includes('await f_whole_catalogue.quote(state.f_whole_items)')&&acceptedSource.deal.includes('effect_f_whole_LoadQuote'),'the quote effect did not reach assembly');assert(acceptedMetadata.operations.some(o=>o.id==='quote'&&o.dependencies.includes('f_whole_items')),'the quote operation did not depend on its constructed basket field: '+JSON.stringify(acceptedMetadata.operations));assert(acceptedMetadata.operations.some(o=>o.id==='quote'&&o.dependencies.includes('f_whole_summary_ready')),'the quote operation did not depend on the derived support companion its effect reads: '+JSON.stringify(acceptedMetadata.operations));assert(acceptedMetadata.operations.some(o=>o.id==='menu'),'the menu operation is absent');assert(snapshot.result.admission&&snapshot.result.admission.status==='covered','fresh generation did not carry its bound candidate admission: '+JSON.stringify(snapshot.result.admission));}
   else if(mode==='empty-length'||mode==='empty-stop'){
    // An absent response ends this writing operation; assembled repair has its own accounting.
    assert.equal(snapshot.error,null,mode+' '+JSON.stringify(snapshot.error));
    // The assembled edit is a new candidate revision: it is re-judged with the same coverage policy
    // before acceptance instead of inheriting the pre-repair assessment.
    assert.deepEqual(asks.map(r=>r.stage),['planning','requirement-review','selection-first','selection-second','alignment','coverage','custom-section','assembled-edit','coverage'],'an absent response dispatched further asks: '+JSON.stringify(asks.map(r=>r.stage)));
    const sections=asks.filter(r=>r.stage==='custom-section');
    assert.equal(sections.length,1,'the absent response was continued inside the writing operation: '+JSON.stringify(asks.map(r=>r.stage)));
    assert.equal(sections[0].ask,1,'the absent response reset the operation accounting');
    assert.equal(sections[0].maxTokens,6000,'the absent response changed the issued section budget');
    assert.equal(sections[0].thinking,false,'the absent response escalated to increased reasoning');
    assert.equal(asks.filter(r=>r.stage==='custom-edit').length,0,'an absent response authorized a repair: '+JSON.stringify(asks.map(r=>r.stage)));
    const assembled=asks.filter(r=>r.stage==='assembled-edit');
    assert.equal(assembled.length,1,'the assembled repair did not run once: '+JSON.stringify(asks.map(r=>r.stage)));
    assert.equal(assembled[0].ask,1,'the assembled repair did not start its own ask accounting');
    assert.notEqual(assembled[0].operation,sections[0].operation,'the assembled repair reused the stopped writing operation');
    assert(snapshot.result.candidateId,'an absent writing response left the request unbuilt: '+JSON.stringify(snapshot.result));
   }
   else if(mode.startsWith('journey-')){assert.equal(snapshot.error,null,'journey generation failed: '+JSON.stringify(snapshot.error));assert.equal(snapshot.result.candidateId,'checked-'+checks,'journey candidate did not build');assert.equal(asks.some(r=>r.stage==='custom-whole'),true,'journey did not write its whole candidate');}
   else{assert.equal(snapshot.error,null);assert.equal(snapshot.result.candidateId,'checked-2');assert.equal(snapshot.result.attempts,2,'candidate checks are counted as attempts');assert.equal(checks,2);assert(editSeen);assert.deepEqual(asks.map(r=>r.stage),['planning','requirement-review','selection-first','selection-second','alignment','custom-whole','custom-edit','coverage']);}
   return {asks:asks.map(({operation,stage,ask,maxTokens,thinking,diagnostics})=>({operation,stage,ask,maxTokens,thinking,diagnostics})),checks,attempts:snapshot.result?snapshot.result.attempts:undefined};
  }
  for(const request of JSON.parse(vm.runInContext('dealCapabilities.take()',context))){
   let value,error;
   switch(request.module){
    case 'embedding/lookup':{
     // One issued batch: production DEAL dispatched the concurrent lookup before awaiting a reply. The
     // stage, budget, reasoning policy and operation identity are compiled DEAL's, never the adapter's.
     assert.equal(request.function,'find');const batch=request.args[0];lookupBatches.push(batch);timeline.push('lookup');
     assert.equal(batch.stage,'lookup');assert.equal(batch.maxTokens,6000);assert.equal(batch.thinking,false);
     assert(/^issued-\d+$/.test(batch.operation),'the batch carries an issued operation identity: '+batch.operation);
     assert.equal(batch.asks,1,'the first lookup batch starts at its first ask');
     const needs=batch.needs;assert(needs.length>0,'a lookup batch carries needs');
     for(const item of needs){
      const charged=batch.asks+needs.indexOf(item);assert(charged>0,'lookup asks are charged');
      // The issued catalogue travels with every lookup: the model can only name an issued kind.
      assert(item.input.includes('ISSUED CATALOGUE DEFINITIONS'),'a lookup prompt leaves out the issued catalogue');
      // The prompt carries its own result shape and the issued definitions: no other stage's schema.
      for(const row of [
        'LookupReply { need: string; status: found; contracts: LookupContract[]; reason?: string }',
        'LookupReply { need: string; status: unavailable; reason?: string }',
        'LookupReply { need: string; status: refused; refusal: string; needs?: string[]; reason?: string }',
        'LookupContract { kind: string; content: string }',
      ])assert(item.input.includes(row),'lookup prompt omits: '+row);
      assert(!item.input.includes('SelectionAnswer')&&!item.input.includes('SECTION CONTRACTS'),'a lookup prompt carries a competing selection schema');
      // A kind this composition already holds is not issued for any need, so the model is never offered
      // a kind that could duplicate an instance.
      if(mode==='lookup-duplicate'){
       const kinds=item.input.split('ISSUED KINDS FOR THIS NEED (data)\n')[1].split('\nISSUED CATALOGUE DEFINITIONS')[0];
       assert(!kinds.includes('spotlight'),'a held kind was offered to the lookup: '+kinds);
       assert(kinds.includes('checklist'),'the eligible kinds are offered to the lookup: '+kinds);
      }
     }
     const results=needs.map(item=>{
      if(mode==='lookup-found')return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'spotlight',content:JSON.stringify({message:'Highlighted message'})}]}),finish:'stop',refusal:''};
      // The one kind this composition already holds is never offered again, so a reply naming it is an
      // unusable result for that need: the need keeps its own writer instead of a duplicate instance.
      if(mode==='lookup-duplicate')return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'spotlight',content:JSON.stringify({message:'Highlighted message'})}]}),finish:'stop',refusal:''};
      // The held kind is not offered, so the reply names another eligible kind and fills the need whose
      // selection the once-per-kind rule dropped.
      if(mode==='lookup-deduped')return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'checklist',content:JSON.stringify({items:[]})}]}),finish:'stop',refusal:''};
      // Both needs of one batch name the same kind: the first fills its need, the second keeps its writer.
      if(mode==='lookup-twins')return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'spotlight',content:JSON.stringify({message:'Highlighted '+item.id})}]}),finish:'stop',refusal:''};
      if(mode==='lookup-undisclosed')return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'metrics',content:JSON.stringify({values:[{label:'Invented label',value:'invented value'}]})}]}),finish:'stop',refusal:''};
      if(mode==='lookup-unavailable')return {need:item.id,content:'',finish:'',refusal:'',unavailable:'the lookup provider is unavailable'};
      if(mode==='lookup-refused')return {need:item.id,content:JSON.stringify({need:item.id,status:'refused',refusal:'No reusable section',needs:[item.id]}),finish:'stop',refusal:''};
      // A bare refusal names no need, so no need inherits it as its own verdict; a named refusal names
      // exactly one need and affects only that need; the third reply carries a complete contract.
      if(mode.startsWith('lookup-refused-partial')&&item.id==='highlight')return {need:item.id,content:JSON.stringify({need:item.id,status:'refused',refusal:'No reusable section'}),finish:'stop',refusal:''};
      if(mode.startsWith('lookup-refused-partial')&&item.id==='second')return {need:item.id,content:JSON.stringify({need:item.id,status:'refused',refusal:'No reusable section',needs:['second']}),finish:'stop',refusal:''};
      if(mode.startsWith('lookup-refused-partial'))return {need:item.id,content:JSON.stringify({need:item.id,status:'found',contracts:[{kind:'spotlight',content:JSON.stringify({message:'Highlighted message'})}]}),finish:'stop',refusal:''};
      return {need:item.id,content:JSON.stringify({need:item.id,status:'unavailable'}),finish:'stop',refusal:''};
     });
     value=JSON.stringify({results});break;
    }
    case 'embedding/construction-identity':value='issued-'+(++issued);break;
    case 'embedding/policy-data':
     if(request.function==='catalogJson')value=JSON.stringify(request.args[0]);
     else if(request.function==='capabilityDeclarations'){assert.deepEqual(request.args[0],contracts);const reply=request.args[0].map(c=>'// '+c.module+'\n'+declaration(c)).join('\n');if(productionPrompt)assert.equal(reply,productionPrompt,'the capability declarations equal the production host text');value=reply;}
     else if(request.function==='sha256')value=crypto.createHash('sha256').update(request.args[0]).digest('hex');
     else throw Error('Unexpected policy data');break;
    case 'embedding/inference':{
     const r=request.args[0];asks.push(r);timeline.push(r.stage);
     // Every stage prompt retains the original request and the disclosed facts; the stage schema is
     // its own. A prompt that dropped either would be a silent compliance gap, so the assertion is
     // unconditional and names the stage that broke it.
     assert(r.input.includes(frozenIntent),'the ask retains the original request: '+r.stage);
     assert(r.input.includes('FACTS (data)'),'the ask retains the disclosed facts: '+r.stage);
     if(r.stage!=='classification'&&r.stage!=='catalogue-body')assert(r.input.includes('SPECIFICATION'));assert(r.ask>=1);
     if(['selection-first','selection-second','alignment','coverage','question-review','structural-edit'].includes(r.stage)) {
      assert(JSON.parse(r.questions).length>0,'Missing typed questions');
      assert(!r.input.includes('\nISSUED QUESTIONS\n'),'Duplicated typed questions in context');
     } else assert.equal(r.questions,'');
     if(mode==='failure'||mode==='construction-failure'&&r.stage==='selection-first'){error={code:'PROVIDER_HTTP',message:'Original provider failure'};break;}
     if(['fallback-read','misleading-partial'].includes(mode)&&r.stage==='custom-edit'){value={content:'',finish:'stop',refusal:''};break;}
     if(['retained','retained-delegated','retained-operation-failure'].includes(mode)&&r.stage==='custom-edit') {
      if(mode==='retained-operation-failure')error={code:'PROVIDER_HTTP',message:'No partial fallback on infrastructure failure'};
      else value={content:'',finish:'stop',refusal:''};break;
     }
     if(['repeated','retained-admission-failure'].includes(mode)&&r.stage==='custom-edit') {
      const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'label: "Value"',replace:'label: "Edited value"'}]}),finish:'stop',refusal:''};break;
     }
     if(syntaxModes.includes(mode)&&r.stage==='custom-whole'){
      // The first whole draft and the stagnation route's final increased-reasoning whole ask both retain
      // the offending source, so the repeated diagnostic is still the same constraint.
      assert.equal(r.maxTokens,r.thinking?24000:8000,mode+' whole write budget: '+r.ask);
      value={content:regions,finish:'stop',refusal:''};break;
     }
     if(syntaxModes.includes(mode)&&r.stage==='custom-edit'){
      const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
      assert.equal(r.maxTokens,2000);
      // The exact report the prior check returned is the repair's diagnostics, not a rewritten summary.
      const family=mode==='syntax-nonsyntax'?'type.mismatch':mode==='syntax-contract'?'UI2001':mode==='syntax-view'?'UI1007':'syntax.expected-token';
      assert(r.diagnostics.includes('"reason":"'+family+'"'),'the '+family+' diagnostic did not reach the repair: '+r.diagnostics);
      const editIndex=asks.filter(ask=>ask.stage==='custom-edit').length;
      // The progress mode repairs the statement its check reported, so the repeated diagnostic is over
      // changed offending source. Every other mode renames source the diagnostic did not report: a .deal
      // local declared above the reported place for the DEAL family, which moves the reported insertion
      // offset at end of file while leaving the place and the reported statement byte-identical, and a
      // view label for the Deal UI family. The fresh name each time keeps every edit applicable.
      const labels=['Value','Amount','Total','Sum','Figure','Result'];
      const locals=['capturedTime','capturedSeconds','capturedMillis','capturedNanos'];
      const local=position=>'let '+locals[position]+': number = Date.now';
      let file='deal',search,replace;
      if(mode==='syntax-progress'){
       search=editIndex===1?'{f_whole_value: 3}':'{f_whole_value: 4}';
       replace=editIndex===1?'{f_whole_value: 4}':'{f_whole_value: 5}';
      } else if(family.startsWith('UI')){file='dealui';search='label: "'+labels[editIndex-1]+'"';replace='label: "'+labels[editIndex]+'"';}
      else {search=local(editIndex-1);replace=local(editIndex);}
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file,search,replace}]}),finish:'stop',refusal:''};break;
     }
     if(['store-reducer','assembly-imports'].includes(mode)&&r.stage==='coverage') {
      const questions=JSON.parse(r.questions);const missed=q=>q.id==='coverage_calculate';value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:missed(q)?'missing':'covered',probabilities:q.options.map(o=>({id:o.id,p:o.id==='covered'?missed(q)?0:1:o.id==='missing'?missed(q)?1:0:0}))}))}),finish:'stop',refusal:''};break;
     }
     if(mode==='misleading-partial'&&r.stage==='coverage'){
      const questions=JSON.parse(r.questions);
      value={content:JSON.stringify({answers:questions.map(q=>{const selected=q.id==='coverage_calculate'?'misleading':'covered';assert(q.options.some(o=>o.id===selected));return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
     }
     if(['retained','retained-delegated','repeated','retained-operation-failure','retained-admission-failure'].includes(mode)&&r.stage==='coverage') {
      const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:q.id==='coverage_calculate'?'missing':'covered',probabilities:q.options.map(o=>({id:o.id,p:o.id==='covered'?q.id==='coverage_calculate'?0:1:o.id==='missing'?q.id==='coverage_calculate'?1:0:0}))}))}),finish:'stop',refusal:''};break;
     }
     if(mode==='budget' && r.stage==='custom-edit'){
      assert.equal(r.maxTokens,4000);if(r.ask>2){assert(r.diagnostics.includes('EDIT REJECTED'));assert(r.diagnostics.includes('Zero validated behavioral coverage'));}
      value={content:'invalid exact edit',finish:'stop',refusal:''};break;
     }
     if(mode==='budget' && r.stage==='custom-whole' && r.ask>1){value={content:'invalid fragment',finish:'stop',refusal:''};break;}
     if(mode==='budget' && r.stage==='coverage'){value={content:JSON.stringify({answers:JSON.parse(r.questions).map(q=>({id:q.id,selected:'missing',probabilities:q.options.map(o=>({id:o.id,p:o.id==='missing'?1:0}))}))}),finish:'stop',refusal:''};break;}
     if(mode==='catalogue-body-rejected'&&r.stage==='assembled-edit'){value={content:'',finish:'stop',refusal:''};break;}
     if((mode==='chat-edited'||mode==='chat-edited-broken')&&r.stage==='coverage'){
      // The first accepted chat draft leaves behavior unchecked, so the writer is preferred an edit; the
      // second judgment covers it and ends the operation with the edited pair.
      const questions=JSON.parse(r.questions);const round=asks.filter(ask=>ask.stage==='coverage').length;
      value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:round===1?'missing':'covered',probabilities:q.options.map(o=>({id:o.id,p:o.id==='covered'?round===1?0:1:o.id==='missing'?round===1?1:0:0}))}))}),finish:'stop',refusal:''};break;
     }
     if(mode==='chat-edited-broken'&&r.stage==='custom-edit'){
      // The first edit leaves the view unparsable. The compiler's syntax verdict is a located source
      // diagnostic for the next ask, so the previous draft stays and the request still builds.
      const marker='\nCURRENT ISSUED SOURCE REVISION\n';const revision=JSON.parse(r.input.split(marker)[1].split('\nReturn only ')[0]);
      const editIndex=asks.filter(ask=>ask.stage==='custom-edit').length;editSeen=true;
      if(editIndex===1){
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'text: "Second section"',replace:'text: "Second section" ((('}]}),finish:'stop',refusal:''};break;}
      assert(r.diagnostics.includes('Expected'),'the unparsable edited chat is not source feedback: '+r.diagnostics);
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'text: "Second section"',replace:'text: "Second retained section"'}]}),finish:'stop',refusal:''};break;
     }
     if(mode==='chat-edited'&&r.stage==='custom-edit'){
      // The first edit inserts a header into the whole chat: the shape rule refuses it as source
      // feedback and the previous draft stays. The second edit is accepted and keeps two sections.
      const marker='\nCURRENT ISSUED SOURCE REVISION\n';const revision=JSON.parse(r.input.split(marker)[1].split('\nReturn only ')[0]);
      const editIndex=asks.filter(ask=>ask.stage==='custom-edit').length;editSeen=true;
      if(editIndex===1){
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'ui.Section(title: "Two") {',replace:'ui.Header(title: "Chat outcome")\n    ui.Section(title: "Two") {'}]}),finish:'stop',refusal:''};break;}
      assert(r.diagnostics.includes('A whole chat draft is headerless'),'the edited chat header is not source feedback: '+r.diagnostics);
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'text: "Second section"',replace:'text: "Second retained section"'}]}),finish:'stop',refusal:''};break;
     }
     if(r.stage==='catalogue-body'){
      // One authoring ask per catalogue instance with two repairs; the driver returns a compiling body
      // or an over-bound one it never repairs.
      catalogueBodyAsks.push(r);assert.equal(r.maxTokens,2000);assert.equal(r.thinking,false);assert.equal(r.questions,'');
      // The abandoned mode writes a class after the closing brace *inside* the issued region, so the
      // body classifier - not the region parser - is what classifies it as source outside the hole.
      // The published-pair mode authors `master_list`'s declared rowMatches hole, so the composed pair
      // carries the issued body instead of the compiling default beside the reader it feeds.
      if(mode==='catalogue-pair')assert(r.input.includes('"id":"rowMatches"'),'the issued rowMatches hole is not in the prompt: '+r.input.slice(-600));
      if(mode.startsWith('catalogue-body-two')){
       // Two independently authored hole bodies, each with a stable source marker so the causal probe
       // can observe which body reverts and which authored sibling stays in the accepted source.
       const timerBody='<body hole="whenFinished">let timerAuthoredMarker: number = 1; if (timerAuthoredMarker < 0) { return state; } return {running: false};</body>';
       const rowsBody='<body hole="rowMatches">let rowAuthoredMarker: string = item.label; let widened: string = rowAuthoredMarker.toLowerCase(); if (!widened.includes(state.query.toLowerCase())) { return false; } return true;</body>';
       value={content:r.input.includes('"id":"whenFinished"')?timerBody:rowsBody,finish:'stop',refusal:''};break;
      }
      value={content:mode==='catalogue-pair'?'<body hole="rowMatches">let widened: string = item.label.toLowerCase(); if (!widened.includes(state.query.toLowerCase())) { return false; } return true;</body>':mode==='catalogue-body-abandoned'?'<body hole="whenFinished">return {running: false};</body><body hole="whenFinished">return {running: true};</body>':mode==='catalogue-body-reverted'?'<body hole="whenFinished">'+'x'.repeat(601)+'</body>':'<body hole="whenFinished">return {running: false};</body>',finish:'stop',refusal:''};
     }
     else if(r.stage==='classification'){
      // One ask at the ordinary section budget, one call, never retried, before any plan dispatch.
      classificationAsks++;assert.equal(r.ask,1);assert.equal(r.maxTokens,6000);assert.equal(r.thinking,false);assert.equal(r.questions,'');
      assert(r.input.includes('\nFROZEN TARGET\n'+frozenTarget+'\n'));assert(r.input.includes('draw freely'));
      if(mode==='classified-whole'||mode==='classified-whole-gap')value={content:JSON.stringify({classification:'whole',reason:'One complete Surface'}),finish:'stop',refusal:''};
      else if(mode==='classified-part'||mode==='classified-part-gap')value={content:JSON.stringify({classification:'part',reason:'One scene'}),finish:'stop',refusal:''};
      else if(mode==='classified-none')value={content:JSON.stringify({classification:'none',reason:'Ordinary flow'}),finish:'stop',refusal:''};
      else if(mode==='classified-unusable')value={content:'{not a classification',finish:'stop',refusal:''};
      else throw Error('Unexpected classification ask in '+mode);
     }
     else if(r.stage==='surface-whole'){
      surfaceAsks++;assert.equal(r.maxTokens,14000);assert(r.input.includes('one complete Surface'));
      if(mode==='classified-whole'||mode==='classified-whole-gap')assert(r.input.includes('\nAUTHORITATIVE REQUIREMENTS (data)\n')&&r.input.includes('"id":"surface"'),'the whole Surface writer did not receive the reviewed requirement record: '+r.input.slice(-900));
      value={content:authoredRegions,finish:'stop',refusal:''};
     }
     else if(r.stage==='requirement-review'){
      // The independent review of the full requested outcome: one bounded ask whose prompt carries the
      // compiled declaration. The driver restates the plan's own requirements, so it adds nothing here.
      requirementReviews++;assert.equal(r.ask,1);assert.equal(r.maxTokens,6000);assert.equal(r.thinking,false);assert.equal(r.questions,'');
      assert(r.input.startsWith('Review the complete requested outcome'),'the review prompt lost its subject: '+r.input.slice(0,160));
      assert(r.input.includes('RequirementReview { requirements: Requirement[] }'),'the review prompt lost the declared reply schema');
      if(mode==='classified-whole'||mode==='classified-whole-gap')assert(r.input.includes('\nCURRENT PLAN\nnull'),'the whole Surface review required a plan: '+r.input.slice(-200));
      const current=JSON.parse(r.input.split('\nCURRENT PLAN\n')[1]);
      value={content:JSON.stringify({requirements:current?current.requirements:(mode==='classified-whole'||mode==='classified-whole-gap')?[{id:'surface',text:'Draw the requested Surface',sources:['request'],needs:[]}]:[]}),finish:'stop',refusal:''};
     }
     else if(r.stage==='planning'){assert(r.input.includes('\nFROZEN TARGET\n'+frozenTarget+'\n'));value={content:mode==='chat-whole'||mode==='chat-edited'||mode==='chat-edited-broken'?'{"title":"Unusable':JSON.stringify(chosenPlan),finish:'stop',refusal:''};}
     else if(['selection-first','selection-second'].includes(r.stage)) {
      const questions=JSON.parse(r.questions);
      const reads=mode==='fallback-read'||mode==='scalar-read'||mode==='provider-text'||mode==='selection-first-empty-parts';const writes=mode.startsWith('text-generation')||mode==='provider-text'||mode==='selection-first-empty-parts';
      if(mode==='fallback-read'&&r.stage==='selection-second'){value={content:'{\"answers\":[{}]}',finish:'stop',refusal:''};}
      else if((mode==='selection-first-empty'||mode==='selection-first-empty-parts')&&r.stage==='selection-first'){value={content:'',finish:'stop',refusal:''};}
      else if((mode==='selection-empty'||mode==='quote-whole'||mode==='whole-bindings'||mode==='structured-chain'||mode.startsWith('journey-'))&&r.stage==='selection-second'){value={content:'',finish:'stop',refusal:''};}
      else {
      const answers=questions.map(q=>{let selected='unavailable';
       // The settled-trigger case selects the clock and the entries list it is raised from, and answers the
       // second batch's events question with the trigger each action need was left open for, so the
       // production construction route settles a clock end and a row tap before it reserves any slot.
       if(mode==='trigger-settled'&&['calculate','timer','rows'].includes(q.id)){const pick=q.id==='calculate'?'part_calculate':q.id==='timer'?'clock_timer':'entries_rows';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       if(mode==='trigger-settled'&&['events_clocked','events_taps'].includes(q.id)){const pick=q.id==='events_clocked'?'countdown_end_timer':'row_tap_rows';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       // The covered-section mode leaves its need unsettled in the first batch and selects its input part
       // in the second, so an addition is decided for a need the coverage judge accepts as covered.
       if(mode==='decisions-covered-need'&&q.id==='edit'){const pick=r.stage==='selection-second'?'input_edit':'unavailable';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       // The refused-addition gap mode leaves its catalogue need unsettled in the first batch and still
       // selects it in the second, so the judge's validated gap is what authorizes its repair.
       // The recovery modes. `recovery-addition` leaves its need unsettled in the first batch and
       // selects it in the second, so the addition decision the first batch's settled set produced
       // decides an addition the second batch made unnecessary. `recovery-reader` selects a publisher
       // whose fill is refused and the reader only that publisher could serve.
       if(mode==='recovery-addition'&&(q.id==='table'||q.id==='watch')){const pick=q.id==='watch'?'cat_watch_spotlight':(r.stage==='selection-second'?'cat_table_data_table':'unavailable');return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       if(mode==='recovery-reader'&&['items','summary','refused','watch'].includes(q.id)){const pick={items:'cat_items_checklist',summary:'cat_summary_list_summary',refused:'cat_refused_note',watch:'cat_watch_spotlight'}[q.id]||'unavailable';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       if(mode==='structural-refused-addition'&&q.id==='facts'){const pick=r.stage==='selection-second'?'cat_facts_metrics':'unavailable';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       // The ownership answer per case: a user winner, or an authored winner beside a user probability in
       // [0.2,0.5) that only the alignment rule reads as user-owned.
       if(q.id.startsWith('ownership_')&&['catalogue-owned','catalogue-owned-unchecked','catalogue-owned-fabricated'].includes(mode))return {id:q.id,selected:'user',probabilities:q.options.map(o=>({id:o.id,p:o.id==='user'?1:0}))};
       if(q.id.startsWith('ownership_')&&['catalogue-authored-minority','owned-alignment'].includes(mode))return {id:q.id,selected:'authored',probabilities:q.options.map(o=>({id:o.id,p:o.id==='user'?0.4:0.6}))};
       // The second batch's binding, deadline, multistep and addition decisions: each answers at its own
       // table threshold, and one decisions mode refuses a single need's decision so the consumer's
       // located refusal is observed end to end.
       if(q.id.startsWith('addition_')){const low=(mode==='decisions-addition'&&q.id==='addition_refused')||mode==='decisions-covered-need'||mode==='structural-refused-addition'||mode==='recovery-addition';const pick=low?'unavailable':mode==='decisions-addition'&&q.id==='addition_allowed'?'existing':'added';return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       if(q.id.startsWith('multistep_')){const low=mode==='decisions-multistep'&&q.id==='multistep_second';return {id:q.id,selected:low?'unavailable':'preserve',probabilities:q.options.map(o=>({id:o.id,p:o.id===(low?'unavailable':'preserve')?1:0}))};}
       if(q.id.startsWith('deadline_')){const low=mode==='decisions-deadline'&&q.id==='deadline_refused';return {id:q.id,selected:low?'unavailable':'preserve',probabilities:q.options.map(o=>({id:o.id,p:o.id===(low?'unavailable':'preserve')?1:0}))};}
       if(q.id.startsWith('binding_')){const pick=mode==='decisions-binding'&&q.id==='binding_refused'?'unavailable':q.options[0].id;return {id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?1:0}))};}
       // The issued input alternative places the parts implementation the scheduled operation's time
       // source is raised from.
       if((mode==='decisions-deadline'||mode==='decisions-binding'||mode==='decisions-addition'||mode==='decisions-quote-exact'||mode==='decisions-quote-fabricated')&&q.id==='edit')selected='input_edit';
       // The chained-calculation mode selects each figure part; the refused chain is refused by its own
       // multistep decision, not by its implementation answer.
       if(mode==='decisions-multistep'&&['base','total','other','second'].includes(q.id))selected='part_'+q.id;
       if(mode==='chat-projection'&&q.id==='shared'||mode==='chat-projection'&&/^(one|two|three|four|five)$/.test(q.id))selected='cat_'+q.id+'_spotlight';else if(mode==='chat-orphan'&&/^(b|c|d|e)$/.test(q.id))selected='cat_'+q.id+'_spotlight';else if(mode.startsWith('catalogue-body-two')&&q.id==='timed')selected='cat_timed_timer';else if(mode.startsWith('catalogue-body-two')&&q.id==='rows')selected='cat_rows_master_list';else if(mode.startsWith('catalogue-body')&&q.id==='timed')selected='cat_timed_timer';else if(mode==='lookup-deduped'&&q.id==='note')selected='cat_note_spotlight';else if(mode==='lookup-deduped'&&q.id==='highlight')selected='cat_highlight_spotlight';else if(mode.startsWith('lookup-')&&!mode.startsWith('lookup-refused-partial')&&q.id==='note')selected=mode==='lookup-duplicate'?'cat_note_spotlight':'cat_note_note';else if(reads&&q.id.startsWith('real_'))selected='read';else if(reads&&q.id==='read')selected='scalar_0';else if(writes&&q.id.startsWith('generate_'))selected='generate';else if(writes&&q.id==='write')selected='text_0';else if(mode==='text-generation-sections'&&q.id==='note')selected='text_1';else if(q.id.startsWith('ownership_'))selected='authored';else if((mode.startsWith('catalogue-owned')||mode==='catalogue-authored-minority')&&q.id==='owned')selected='cat_owned_spotlight';else if((mode.startsWith('catalogue-owned')||mode==='catalogue-authored-minority'||mode==='owned-alignment')&&q.id==='calculate')selected='part_calculate';else if(q.id.startsWith('formula_'))selected='formula';else if(q.id.startsWith('units_'))selected=mode==='units-rejected'&&q.id==='units_wrong_scale'?'unavailable':'preserved';else if(mode==='classified-part'&&q.id==='calculate')selected='part_calculate';else if(mode==='classified-part-gap'&&q.id==='calculate')selected='part_calculate';else if(mode==='units-rejected')selected='part_'+q.id;else if(mode.startsWith('events')&&q.id==='calculate')selected='part_calculate';else if(mode==='events-open'&&q.id==='events_log')return {id:q.id,selected:'button',probabilities:q.options.map(o=>({id:o.id,p:0.2}))};else if(mode.startsWith('events')&&q.id==='events_log')selected=mode==='events-custom'||mode==='events-written'?'unavailable':'button';else if(mode==='catalogue-readonly')selected={table:'cat_table_data_table',rail:'cat_rail_timeline',bars:'cat_bars_bar_chart',trend:'cat_trend_trend_chart',facts:'cat_facts_metrics',details:'cat_details_key_facts'}[q.id]||'unavailable';else if(mode.startsWith('alignment')&&q.id==='calculate')selected='part_calculate';else if(mode==='catalogue-readonly-empty')selected={table:'cat_table_data_table',rail:'cat_rail_timeline',bars:'cat_bars_bar_chart'}[q.id]||'unavailable';else if(mode==='catalogue-undisclosed')selected={table:'cat_table_data_table',watch:'cat_watch_spotlight'}[q.id]||'unavailable';else if(['ordinary','gap-ownership','repair','assembled-recovery'].includes(mode)||mode.startsWith('requirement-work')||mode.startsWith('admission-')||(['store-reducer','assembly-imports'].includes(mode)&&q.id==='calculate')||['mixed','partial','truncated','quote-gap','empty-length','empty-stop'].includes(mode)&&q.id==='calculate'||mode.startsWith('region-')&&q.id==='calculate')selected='part_calculate';else if(mode==='alignment-separate'&&q.id==='items')selected='cat_items_checklist';else if(mode==='alignment-separate'&&q.id==='choice')selected='cat_choice_actions';else if((mode==='catalogue'||mode==='selection-first-empty')&&q.id==='items')selected='cat_items_checklist';else if((mode==='catalogue'||mode==='selection-first-empty')&&q.id==='choice')selected='cat_choice_actions';else if(mode==='catalogue-pair')selected={items:'cat_items_master_list',details:'cat_details_detail_view',stops:'cat_stops_itinerary',summary:'cat_summary_list_summary'}[q.id]||'unavailable';else if(mode==='catalogue-empty'&&q.id==='items')selected='cat_items_checklist';else if(mode==='catalogue-empty'&&q.id==='facts')selected='cat_facts_metrics';else if(mode==='catalogue-sections'&&q.id==='facts')selected='cat_facts_metrics';else if(mode.startsWith('structural-')&&q.id==='facts')selected='cat_facts_metrics';else if(mode==='catalogue-sections'&&q.id==='watch')selected='cat_watch_spotlight';else if(mode==='catalogue-sections'&&q.id==='details')selected='cat_details_key_facts';else if(mode==='catalogue-refused'&&q.id==='table')selected='cat_table_data_table';else if(mode==='catalogue-refused'&&q.id==='watch')selected='cat_watch_spotlight';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};});      value={content:JSON.stringify({answers}),finish:'stop',refusal:''};
      }
     }
     else if(r.stage==='alignment') {
      // One batch per round, one question per open need, armed by the issued candidates only. The
      // driver serves the mechanism and records what production policy asked; every admission and
      // ordering assertion lives with the packaged receipt below.
      const questions=JSON.parse(r.questions);
      const round=alignmentAsks;alignmentAsks++;alignmentQuestions.push(questions);
      if(mode==='alignment-stop'){value={content:'',finish:'stop',refusal:''};break;}
      const picks={};
      if(mode==='catalogue'||mode==='selection-first-empty') picks.align_summary={id:'cat_summary_list_summary',p:1};
      // The aligned section of the alignment-owned case is a standalone candidate for the one need no
      // initial batch filled.
      if(mode==='owned-alignment') picks.align_aligned={id:'cat_aligned_spotlight',p:1};
      // The alignment modes answer the standalone round first; the checklist accepted there publishes
      // done/total, so the summary need reaches the reader only in the third round.
      if(['alignment-rounds','alignment-once'].includes(mode)&&round===0){picks.align_items={id:'cat_items_checklist',p:1};picks.align_extra={id:'cat_extra_metrics',p:mode==='alignment-rounds'?0.5:1};}
      if(mode==='alignment-once'&&round===0)picks.align_notes={id:'cat_notes_metrics',p:1};
      if(mode==='alignment-rounds'&&round===1)picks.align_summary={id:'cat_summary_list_summary',p:1};
      // The split reader case answers the reader round unavailable, so the need is still open when the
      // standalone round that owns its standalone kinds is issued; the 0.5 nonlive answer admits one.
      if(mode==='alignment-separate'&&round===1)picks.align_summary={id:'cat_summary_metrics',p:0.5};
      // The live need's own section is admitted at exactly the copied 0.65 live-alignment threshold.
      if(mode==='alignment-live')picks.align_meter={id:'cat_meter_reading_status',p:0.65};
      const answers=questions.map(q=>{
       const pick=picks[q.id];
       if(!pick) return {id:q.id,selected:'unavailable',probabilities:q.options.map(o=>({id:o.id,p:o.id==='unavailable'?1:0}))};
       const rest=(1-pick.p)/(q.options.length-1);
       return {id:q.id,selected:pick.id,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick.id?pick.p:rest}))};
      });
      value={content:JSON.stringify({answers}),finish:'stop',refusal:''};
     }
     else if(r.stage==='content') {const sections=mode.startsWith('catalogue-owned')||mode==='catalogue-authored-minority'?[{need:'owned',parameters:{message:'Highlighted message'}}]:mode==='owned-alignment'?[{need:'aligned',parameters:{message:'Highlighted message'}}]:mode.startsWith('structural-')?(asks.filter(a=>a.stage==='content').length===1?[{need:'facts',parameters:{values:[{label:'first',value:'items'}]}}]:[{need:'facts',parameters:{message:'Highlighted message'}}]):mode==='chat-projection'||mode==='chat-orphan'?JSON.parse(r.input.split('\nISSUED DEFINITIONS\n')[1].split('\nFill only issued parameters')[0]).map(entry=>({need:entry.need,parameters:{message:'Message '+entry.need}})):mode.startsWith('catalogue-body-two')?[{need:'timed',parameters:{presets:[{label:'Timer',seconds:60}]}},{need:'rows',parameters:{items:[{id:'first',label:'First item'},{id:'second',label:'Second item'}]}}]:mode.startsWith('catalogue-body')?[{need:'timed',parameters:{presets:[{label:'Timer',seconds:60}]}}]:mode.startsWith('lookup-')?[{need:'note',parameters:mode==='lookup-duplicate'||mode==='lookup-deduped'||mode.startsWith('lookup-refused-partial')?{message:'Note message'}:{text:'Note message'}}]:mode==='catalogue-pair'?[{need:'items',parameters:{title:'Disclosed rows',items:[{id:'first',label:'First item'},{id:'second',label:'Second item'}]}},{need:'details',parameters:{}},{need:'stops',parameters:{stops:[{id:'a',label:'First stop',minutes:15},{id:'b',label:'Second stop',minutes:30}]}},{need:'summary',parameters:{}}]:mode==='catalogue-refused'?[{need:'table',parameters:{headers:['Item','Amount','Note'],rows:[['Rent','40']]}},{need:'watch',parameters:{message:'Highlighted message'}}]:mode==='catalogue-readonly'?[{need:'table',parameters:{title:'Disclosed table',headers:['Item','Amount','Note'],rows:[['Rent','40','paid'],['Food','2.5',escapedCell]]}},{need:'rail',parameters:{title:'Disclosed rail',rows:[{minute:570,title:'Standup',detail:'daily'},{minute:600,title:'Review'}]}},{need:'bars',parameters:{points:[{label:'Mon',value:0},{label:'Tue',value:2.5},{label:'Wed',value:10}],maximum:10}},{need:'trend',parameters:{points:[{label:'a',value:-2},{label:'b',value:0.25},{label:'c',value:3}],minimum:-3,maximum:3}},{need:'facts',parameters:{values:[{label:'first',value:'items'}]}},{need:'details',parameters:{items:[{label:'second',value:'done'}]}}]:mode==='catalogue-readonly-empty'?[{need:'table',parameters:{title:'Empty table',headers:['Item','Amount','Note'],rows:[]}},{need:'rail',parameters:{title:'Empty rail',rows:[]}},{need:'bars',parameters:{title:'Empty bars',points:[],maximum:4}}]:mode==='catalogue-undisclosed'?[{need:'table',parameters:{title:'Fabricated table',headers:['Item','Amount','Note'],rows:[['Rent','40','paid'],['Food','2.5','invented']]}},{need:'watch',parameters:{message:'Highlighted message'}}]:mode==='recovery-addition'?[{need:'table',parameters:{title:'Fabricated table',headers:['Item','Amount','Note'],rows:[['Rent','40','paid'],['Food','2.5','invented']]}},{need:'watch',parameters:{message:'Highlighted message'}}]:mode==='recovery-reader'?JSON.parse(r.input.split('\nISSUED DEFINITIONS\n')[1].split('\nFill only issued parameters')[0]).map(entry=>({need:entry.need,parameters:entry.need==='items'?{title:'Disclosed checklist',items:[{id:'first',label:'Invented item'}]}:entry.need==='watch'?{message:'Highlighted message'}:{}})):mode==='catalogue-sections'?[{need:'facts',parameters:{title:'Facts',subtitle:'Disclosed',values:[{label:'first',value:'items'}]}},{need:'watch',parameters:{message:'Highlighted message'}},{need:'details',parameters:{items:[{label:'second',value:'done'}]}}]:mode==='catalogue-empty'?[{need:'items',parameters:{items:[]}},{need:'facts',parameters:{values:[]}}]:mode==='alignment-separate'?[{need:'items',parameters:{title:'Disclosed checklist',items:[{id:'first',label:'First item'},{id:'second',label:'Second item',done:true}]}},{need:'summary',parameters:{values:[{label:'first',value:'items'}]}},{need:'choice',parameters:{labels:['Alpha','Beta']}}]:(mode.startsWith('alignment'))?alignmentFill(mode):[{need:'items',parameters:{title:'Disclosed checklist',items:[{id:'first',label:'First item'},{id:'second',label:'Second item',done:true}]}},{need:'summary',parameters:{}},{need:'choice',parameters:{labels:['Alpha','Beta']}}];value={content:JSON.stringify({sections}),finish:'stop',refusal:''};}
     else if(r.stage==='custom-section'){
      // An absent response carries no draft to continue, regardless of the stop reason.
      if(mode==='empty-length'||mode==='empty-stop'){value={content:'',finish:mode==='empty-length'?'length':'stop',refusal:''};break;}
      if(mode.startsWith('lookup-refused-partial')){
       // Each independently refused need is its own writer call with one unmet need and stable owner.
       assert.equal(r.maxTokens,6000,mode+' section tokens');assert(r.input.includes('Write only a custom section'));
       const needMatch=r.input.match(/missing needs: \["([^"]+)"\]/);assert(needMatch,'a split unit prompt carries no single need: '+r.input);
       assert(r.input.includes('WRITING UNIT\ngap_'+needMatch[1]),'a split unit prompt lost its stable owner');
       if((mode==='lookup-refused-partial-refused'&&needMatch[1]==='second')||(mode==='lookup-refused-partial-first-refused'&&needMatch[1]==='highlight')){value={content:'',finish:'stop',refusal:'No reusable section'};break;}
       value={content:splitNeedRegions(needMatch[1]==='highlight'?'Highlight':'Second'),finish:'stop',refusal:''};break;
      }
      if(mode.startsWith('requirement-work')){
       assert.equal(r.maxTokens,6000);assert(r.input.includes('Write only a custom section'));
       assert(r.input.includes('UNMET REQUIREMENTS')&&r.input.includes('"id":"review"'),'a requirement with no need was not issued as checked work: '+r.input);
       value={content:mode==='requirement-work-derived'?requirementDerivedRegions:requirementRegions,finish:'stop',refusal:''};break;
      }
      if(mode==='decisions-addition'){value={content:regions,finish:'stop',refusal:''};break;}
      if(mode.startsWith('decisions-')){
       // The writer is asked only for a need whose addition the second batch authorized; this mode ends on
       // the assembled composition, so its pair is the one the request actually issued.
       value={content:'',finish:'stop',refusal:''};break;
      }
      if(mode.startsWith('region-')){
       // One complete, nontruncated section draft whose only defect is invalid syntax in one region.
       if(['region-stagnation','region-field-stagnation','region-declaration-stagnation'].includes(mode)&&r.ask===3){
        // The stalled assembly takes its one final increased-reasoning ask, carries the repeated parser
        // verdict the repair made no progress on, and writes the repaired complete section.
        assert.equal(r.maxTokens,18000,'the final increased-reasoning section ask: '+r.maxTokens);
        assert.equal(r.thinking,true,'the final ask was not the increased-reasoning one');
        const verdict=mode==='region-field-stagnation'?'Unbalanced field syntax':mode==='region-declaration-stagnation'?'executable top-level syntax':'Invalid fragment syntax';
        assert(r.diagnostics.includes(verdict),'the final reasoning ask lost the repeated parser diagnostic: '+r.diagnostics);
        value={content:regions,finish:'stop',refusal:''};break;
       }
       assert.equal(r.maxTokens,6000,mode+' section tokens');assert.equal(asks.filter(a=>a.stage==='custom-section').length,1,'the invalid draft was rewritten');
       const first=mode==='region-field-stagnation'||mode==='region-field-progress'?unbalancedFieldRegions:mode==='region-declaration-stagnation'?executableTopLevelRegions:invalidConditionRegions;
       value={content:first,finish:'stop',refusal:''};break;
      }
      if(mode==='truncated'){
       const count=asks.filter(a=>a.stage==='custom-section').length;
       assert.equal(r.maxTokens,count===1?6000:8000);
       value={content:count===1?regions.split('</view>')[0]:regions,finish:count===1?'length':'stop',refusal:''};break;
      }
      if(mode==='gap-ownership'){
       // One section write; the composer's unissued-field verdict then keeps that complete draft as the
       // internal region revision the repair edits.
       const count=asks.filter(a=>a.stage==='custom-section').length;
       assert.equal(count,1,'the complete section draft was rewritten');
       value={content:'<classes></classes><fields></fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View {ui.Column(){When(state.calculate_ready){ui.NumberText(value: state.need_calculate_display)}}}</view>',finish:'stop',refusal:''};break;
      }
      assert.equal(r.maxTokens,['classified-part','classified-part-gap'].includes(mode)?7000:6000,mode+' custom-section tokens '+r.ask+' '+r.diagnostics);assert(r.input.includes('Write only a custom section'));value={content:['classified-part','classified-part-gap'].includes(mode)?sceneRegions:mode==='store-reducer'?storeRegions:mode==='assembly-imports'?importRegions:['partial','units-rejected','catalogue-undisclosed','catalogue-refused','catalogue-owned-fabricated','owned-alignment','recovery-reader','recovery-addition'].includes(mode)||mode.startsWith('events')||mode.startsWith('alignment')?'':mode==='mixed'?presenceRegions:regions,finish:'stop',refusal:''};}
     else if(r.stage==='assembled-edit') {
      if(mode==='assembled-recovery'&&r.ask===1){value={content:'```json\n{}\n```',finish:'stop',refusal:''};break;}
      const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nRepair only ')[0]);assert.equal(r.maxTokens,2000);
      // A numeric input publishes its committed typed value beside its editable draft under the same issued
      // label, so the edit names the draft control it renames instead of a label that now occurs twice.
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'TextField(label: "Value"',replace:'TextField(label: "Repaired value"'}]}),finish:'stop',refusal:''};}
     else if(r.stage==='custom-whole'){assert.equal(r.maxTokens,8000,r.diagnostics);
      if(mode==='misleading-partial'){
       value={content:regions.replace('Retained authored text 😀','Confirmed double: 29'),finish:'stop',refusal:''};break;
      }
      if(mode==='fallback-read'){
       // Exercise the fallback handoff and issued binding metadata independently of mounting a
       // provider effect. This draft leaves the read visibly unavailable; it never claims a result.
       value={content:authoredRegions.replace('Retained authored text 😀','Scalar not loaded'),finish:'stop',refusal:''};break;
      }
      if(mode.startsWith('journey-')){value={content:mode==='journey-budget'?budgetJourneyRegions:mode==='journey-departure'?departureJourneyRegions:mode==='journey-food'?foodJourneyRegions:equipmentJourneyRegions,finish:'stop',refusal:''};break;}
      if(mode==='structured-chain'){
       // Two requested operations are issued over the fields the whole draft declares: the quote operation
       // consumes the basket field the menu completion writes, so its argument source is issued before
       // the writer receives it and its dependency set follows that field.
       assert(r.input.includes('ISSUED OPERATION BINDINGS'),'the structured writer was given no issued operation: '+r.input.slice(0,6000));
       assert(r.input.includes('{"need":"menu","module":"host/catalogue","operation":"list","arguments":[]}'),'the menu operation binding is absent: '+r.input.slice(0,6000));
       assert(r.input.includes('{"need":"quote","module":"host/catalogue","operation":"quote","arguments":[{"parameter":"items","stateField":"items","type":"string"}]}'),'the quote operation lost its constructed argument source: '+r.input.slice(0,6000));
       value={content:structuredChainRegions,finish:'stop',refusal:''};break;}
      if(mode==='whole-bindings'){
       // The whole-writing route has no composition and no parts owner, so the operation is issued over the
       // state field the draft itself declares: the writer is given that binding as data before it writes.
       assert(r.input.includes('ISSUED OPERATION BINDINGS'),'the whole writer was given no issued operation: '+r.input.slice(0,6000));
       assert(r.input.includes('{"need":"record","module":"demo/facts","operation":"write","arguments":[{"parameter":"value","stateField":"value","type":"number"}]}'),'the issued operation does not name the field its argument reads: '+r.input.slice(0,6000));
       assert(r.input.includes('UNISSUED OPERATIONS (no operation is admitted for these; call no contract function for them)\n[]'),'an expressible operation was reported unissued: '+r.input.slice(0,6000));
       value={content:wholeBindingRegions,finish:'stop',refusal:''};break;} 
      if(mode==='ui-location'){
       value={content:authoredRegions.replace('ui.Text(text: "Retained authored text 😀")','ui.NumberText(value: state.value.toString())'),finish:'stop',refusal:''};break;
      }
      if(mode==='retained-delegated'){
       value={content:'<classes></classes><fields>value: number = 3;</fields><functions></functions><view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export view Panel(state: app.AppState): View { ui.Text(text: "Retained authored text 😀") }</view>',finish:'stop',refusal:''};break;
      }
      if(mode==='payload-feedback'){value={content:authoredRegions.replace('{value: payload}','{value: 3}'),finish:'stop',refusal:''};break;}
      if(mode.startsWith('format-')){
       const malformedView=authoredRegions.slice(0,authoredRegions.indexOf('<view>'))+'<view>import * as app from "./experience"; import * as ui from "./platform.dealui-pack"; export function Panel(state: app.AppState): View { return <ui.Column><ui.Text text="Wrong JSX" /></ui.Column>; }</view>';
       const wrapped=mode==='format-fences'?'```deal\n'+authoredRegions+'\n```':mode==='format-prose'?'The four regions are below.\n'+authoredRegions:authoredRegions.replace(/<view>[\s\S]*<\/view>/,'<view></view>');
       value={content:r.ask===1?wrapped:malformedView,finish:'stop',refusal:''};break;
      }
      if(mode==='syntax-guidance'){
       value={content:authoredRegions.replace('return {value: action.value};','let pending: number = ; return {value: action.value};'),finish:'stop',refusal:''};break;
      }
      // A chat target's whole draft is headerless and at most two sections; the first attempt carries a
      // root section header the rule refuses, so the assembled source constraint authorizes the compact
      // repair into the headerless two-section draft with a hero inside its first section.
      value={content:mode==='chat-whole'?(r.ask===1?chatSectionHeaderRegions:chatRegions):(mode==='chat-edited'||mode==='chat-edited-broken')?chatRegions:(mode==='truncated'&&r.ask===1?authoredRegions.split('</view>')[0]:authoredRegions),finish:mode==='truncated'&&r.ask===1?'length':'stop',refusal:''};}
     else if(r.stage==='custom-edit'){
      if(mode==='ui-location'){
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'view',search:'state.value.toString()',replace:'state.value'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='payload-feedback'){
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'value: 3.0',replace:'value: payload'}]}),finish:'stop',refusal:''};break;
      }
      if(mode.startsWith('format-')){
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       const edits=[{file:'view',search:revision.regions.view,replace:writerExample(r.input)},
        {file:'classes',search:'export class Change {value: number;}',replace:'export class Change {value: number;} export class Row {id: string; label: string;}'},
        {file:'fields',search:'value: number = 3;',replace:'value: number = 3; row: Record<string, string> = {}; rows: Row[] = [{id: "r1", label: "First row"}];'},
        {file:'functions',search:'return {value: action.value};',replace:'return {value: action.value, row: state.row, rows: state.rows};'}];
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits}),finish:'stop',refusal:''};break;
      }
      if(mode==='syntax-guidance'){
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'let pending: number = ; ',replace:''}]}),finish:'stop',refusal:''};break;
      }
      const marker='\nCURRENT ISSUED SOURCE REVISION\n';const revision=JSON.parse(r.input.split(marker)[1].split('\nReturn only ')[0]);
      assert.equal(r.maxTokens,mode==='lookup-refused-partial-best-edit'?4000:2000);
      if(mode==='region-stagnation'){
       // The repair edits authored source elsewhere in the functions region: the statement the production
       // parser reports is byte-identical, so the same excerpt repeats at a moved line/column and UTF-16
       // offset - the no-progress case the operation must stop on instead of asking again.
       assert(r.diagnostics.includes('Invalid fragment syntax'),'the region draft syntax verdict is not source feedback: '+r.diagnostics);
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),'the retained draft was not the internal region revision');
       const form=regionForm(invalidConditionRegions);
       assert.deepEqual(revision.regions,form,'the internal draft is not the exact region set');
       assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(form)).digest('hex'),'the internal digest does not bind the ordered {classes,fields,functions,view} form');
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'export function change(',replace:'export function shifted(): number { return 1; } export function change('}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='chat-whole'){
       // The root section header the chat target refuses is edited out of the view region, and the
       // retained text becomes the two compact sections the target admits: both edits are disjoint in
       // that region, and the accepted chat keeps its hero inside the first section.
       assert(r.diagnostics.includes('A whole chat draft is headerless'),'the header refusal is not source feedback: '+r.diagnostics);
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),'the retained chat draft was not the internal region revision');
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'view',search:'ui.SectionHeader(title: "Chat outcome")',replace:''},{file:'view',search:'ui.Text(text: state.shown)',replace:'ui.Section(title: "One"){ui.Hero(title: "Outcome")ui.Text(text: state.shown)}ui.Section(title: "Two"){ui.Text(text: "Second section")}'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='gap-ownership'){
       // The internal draft named a field the composer does not issue; one localized view-region
       // replacement repairs it without rewriting the working regions.
       assert(r.diagnostics.includes('Unissued AppState field: need_calculate_display'),'the unissued field is not source feedback: '+r.diagnostics);
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),'the retained draft was not the internal region revision');
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'view',search:'state.need_calculate_display',replace:'state.calculate_display'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='region-field-stagnation'||mode==='region-declaration-stagnation'){
       // The repair edits authored source in another region: the rejected region's bytes, and the
       // parser's retained excerpt of them, are unchanged - the no-progress case the operation must
       // stop on instead of issuing another region edit.
       const region=mode==='region-field-stagnation'?'fields':'classes';
       const verdict=mode==='region-field-stagnation'?'Unbalanced field syntax':'Custom declaration region contains executable top-level syntax';
       assert(r.diagnostics.includes(verdict),'the region draft syntax verdict is not source feedback: '+r.diagnostics);
       assert(r.diagnostics.includes('SOURCE '+region+'.fragment.deal UTF-16 ['),'the excerptless verdict retained no rejected-region source: '+r.diagnostics);
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),'the retained draft was not the internal region revision');
       const form=regionForm(mode==='region-field-stagnation'?unbalancedFieldRegions:executableTopLevelRegions);
       assert.deepEqual(revision.regions,form,'the internal draft is not the exact region set');
       assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(form)).digest('hex'),'the internal digest does not bind the ordered {classes,fields,functions,view} form');
       const edit=mode==='region-field-stagnation'?{file:'view',search:'Retained authored text 😀',replace:'Unrelated retained text 😀'}:{file:'functions',search:'export function change(',replace:'export function shifted(): number { return 1; } export function change('};
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[edit]}),finish:'stop',refusal:''};break;
      }
      if(mode==='region-feedback-progress'){
       // Captured Food failure: an accepted edit fixes the old error but exposes a new one;
       // a rejected ambiguous edit must retain the NEW revision's diagnostic, not resurrect the old one.
       const prior=asks.filter(a=>a.stage==='custom-edit').length;
       const first=regionForm(invalidConditionRegions);
       const advanced={...first,fields:'value: number = 3;}',functions:first.functions.replace('state.value >)','state.value > 9)')};
       const current=prior===1?first:advanced;
       assert.deepEqual(revision.regions,current,'rejected edit changed the issued regions');
       assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(current)).digest('hex'));
       if(prior===1){
        assert(r.diagnostics.includes('Invalid fragment syntax'));
        value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'state.value >)',replace:'state.value > 9)'},{file:'fields',search:first.fields,replace:advanced.fields}]}),finish:'stop',refusal:''};break;
       }
       assert(r.diagnostics.includes('Unbalanced field syntax'),'current revision diagnostic lost: '+r.diagnostics);
       assert(!r.diagnostics.includes('Invalid fragment syntax'),'fixed diagnostic resurrected: '+r.diagnostics);
       if(prior===2){
        assert(advanced.functions.split('value').length>2);
        value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'value',replace:'changed'}]}),finish:'stop',refusal:''};break;
       }
       assert.equal(prior,3);
       assert(r.diagnostics.includes('Ambiguous edit search'),'exact edit rejection was lost');
       assert(r.diagnostics.includes('Edit 1 in region functions'),'the failed region and edit ordinal were lost: '+r.diagnostics);
       assert(r.diagnostics.includes('CURRENT SOURCE REVISION'),'the rejection was not located to the current revision: '+r.diagnostics);
       assert(r.diagnostics.includes('Unbalanced field syntax')&&!r.diagnostics.includes('Invalid fragment syntax'),'the rejection resurrected a stale revision diagnostic: '+r.diagnostics);
       assert.deepEqual(revision.regions,advanced,'a rejected edit changed the current issued regions');
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'fields',search:advanced.fields,replace:first.fields}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='region-field-progress'){
       // The repair changes the rejected region's own offending bytes: the same parser message over a
       // changed excerpt is progress, so the next ask is another region edit, never the final whole ask.
       assert(r.diagnostics.includes('Unbalanced field syntax'),'the field draft syntax verdict is not source feedback: '+r.diagnostics);
       assert(r.diagnostics.includes('SOURCE fields.fragment.deal UTF-16 ['),'the excerptless verdict retained no rejected-region source: '+r.diagnostics);
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),'the retained draft was not the internal region revision');
       const prior=asks.filter(a=>a.stage==='custom-edit').length;
       const current=prior===1?regionForm(unbalancedFieldRegions):{...regionForm(unbalancedFieldRegions),fields:'value: number = 4;}'};
       assert.deepEqual(revision.regions,current,mode+' ask '+r.ask+': the internal draft is not the exact region set');
       assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(current)).digest('hex'),mode+' ask '+r.ask+': the internal digest does not bind the ordered {classes,fields,functions,view} form');
       const edit=prior===1?{file:'fields',search:'value: number = 3;}',replace:'value: number = 4;}'}:{file:'fields',search:'value: number = 4;}',replace:'value: number = 4;'};
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[edit]}),finish:'stop',refusal:''};break;
      }
      if(mode.startsWith('region-')){
       // An internal draft is issued as its four regions, and the digest binds exactly that ordered form.
       assert(Object.hasOwn(revision,'regions')&&!Object.hasOwn(revision,'source'),mode+': the internal draft was issued as an assembled pair');
       const form=regionForm(invalidConditionRegions);
       const prior=asks.filter(a=>a.stage==='custom-edit').length;
       // The still-invalid mode's second edit changes the statement the parser reports, so the repeated
       // diagnostic is progress: the next ask is issued against that edited draft.
       const advanced={...form,functions:form.functions.replace('if (state.value >) return {value: 9};','if (state.value <) return {value: 8};')};
       const current=mode==='region-invalid'&&prior===2?advanced:form;
       assert.deepEqual(revision.regions,current,mode+' ask '+r.ask+': the internal draft is not the exact region set');
       assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(current)).digest('hex'),mode+' ask '+r.ask+': the internal digest does not bind the ordered {classes,fields,functions,view} form');
       if(mode==='region-repair'){
        assert(r.diagnostics.includes('Invalid fragment syntax'),'the region draft syntax verdict is not source feedback: '+r.diagnostics);
        value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'if (state.value >) return {value: 9};',replace:'if (state.value > 9) return {value: 9};'}]}),finish:'stop',refusal:''};break;
       }
       if(prior===1){
        // An accepted region edit that leaves the draft unparsable keeps it the issued internal draft.
        value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'if (state.value >) return {value: 9};',replace:'if (state.value <) return {value: 8};'}]}),finish:'stop',refusal:''};break;
       }
       assert(r.diagnostics.includes('Invalid fragment syntax'),'the still-invalid draft is not source feedback: '+r.diagnostics);
       // The localized repair of the statement the parser kept reporting reaches the accepted source.
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'functions',search:'if (state.value <) return {value: 8};',replace:'if (state.value > 9) return {value: 9};'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-best-edit'){
       // A non-progress edit is accepted once, then coverage repeats the same gap; best retention must
       // keep its own earlier source and its own empty replay list, never this discarded edit.
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'Highlight message',replace:'Highlight message UnitEditMarker'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-edited'){
       // The first split unit accepts one localized pair edit; the later unit must keep its marker.
       const revision=JSON.parse(r.input.split('\nCURRENT ISSUED SOURCE REVISION\n')[1].split('\nReturn only ')[0]);
       assert(r.diagnostics.includes('FIXTURE_CHECK: retain exact pair and revise highlight label'),'the first unit repair did not receive its check diagnostic: '+r.diagnostics);
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'Highlight message',replace:'Highlight message HighlightRepairedMarker'}]}),finish:'stop',refusal:''};break;
      }
      if(mode==='edit-recovery'&&r.ask===2){value={content:'```json\n{}\n```',finish:'stop',refusal:''};break;}
      if(mode==='edit-recovery'&&r.ask===3){
       // A localized multi-edit failure: the first valid edit must not apply when the second search is
       // rejected, and the rejection names the failed region, ordinal and exact reason at this revision.
       value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'Retained authored text',replace:'Blocked edit'},{file:'deal',search:'not present in source',replace:'x'}]}),finish:'stop',refusal:''};break;}
      assert(r.diagnostics.includes('FIXTURE_CHECK: retain exact pair and revise label'),mode+' ask '+r.ask+': '+r.diagnostics);assert.equal(revision.digest,crypto.createHash('sha256').update(JSON.stringify(revision.source)).digest('hex'));editSeen=true;
      // Match the exact issued text prefix; the printer may encode the supplementary character.
      value={content:JSON.stringify({revision:revision.revision,digest:revision.digest,edits:[{file:'dealui',search:'Retained authored text',replace:'Corrected authored text'}]}),finish:'stop',refusal:''};
     }else if(mode.startsWith('structural-')&&r.stage==='coverage'){
      // The coverage judge is the validated gap: the accepted `missing` verdict on the section that
      // implements the need is what authorizes a structural repair. The rebuilt candidate is re-judged
      // after the edit and must carry its own fresh covered verdict for the exact new revision.
      const round=asks.filter(ask=>ask.stage==='coverage').length;
      const missingNeed=q=>round===1&&q.id==='coverage_facts';
      const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>{const selected=missingNeed(q)?'missing':'covered';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};
     }else if(mode.startsWith('structural-')&&r.stage==='structural-edit'){
      // The selector answers at the structural-edit threshold; `unavailable` retains the composition.
      const questions=JSON.parse(r.questions);const accepting=mode==='structural-repair'||mode==='structural-check-failed'||mode==='structural-refused-addition'||mode==='structural-authority';const pick=accepting?'kind_spotlight':'unavailable';const confidence=accepting?1:0;
      const rest=q=>pick?0:(q.options.length>1?1/(q.options.length-1):0);
      value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:pick,probabilities:q.options.map(o=>({id:o.id,p:o.id===pick?confidence:rest(q)}))}))}),finish:'stop',refusal:''};
     }else if(r.stage==='question-review'){
      // The review admits the one blocking question at the inclusive threshold; the host then cancels it.
      const questions=JSON.parse(r.questions);assert.equal(r.maxTokens,2000);
      value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:'ask',probabilities:q.options.map(o=>({id:o.id,p:o.id==='ask'?0.9:0.1}))}))}),finish:'stop',refusal:''};
     }else if(r.stage==='coverage'){
      if(mode.startsWith('requirement-work')){
       // An authoritative requirement with no need is missing until the writer's source carries it.
       const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>{let selected='covered';if(q.id==='requirement_review')selected=r.input.includes('f_gap_requirement_review_')?'covered':'missing';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-edited'){
       // The edited first unit's marker is what makes its behavior covered in the judged source.
       const questions=JSON.parse(r.questions);const marker=r.input.includes('HighlightRepairedMarker');value={content:JSON.stringify({answers:questions.map(q=>{let selected='covered';if(q.id==='highlight'||q.id==='coverage_highlight')selected=marker?'covered':'missing';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-best-edit'){
       // The same coverage gap persists across the accepted edit, so best retention keeps D0.
       const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>{let selected=(q.id==='highlight'||q.id==='coverage_highlight')?'missing':'covered';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-refused'){
       // The refused sibling stays visibly missing while the independently written one is judged on its own.
       const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>{let selected=(q.id==='second'||q.id==='coverage_second')?'missing':'covered';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
      }
      if(mode==='lookup-refused-partial-first-refused'){
       // The earlier unit failed; its need stays visibly missing while the later independent unit is judged on its own.
       const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>{let selected=(q.id==='highlight'||q.id==='coverage_highlight')?'missing':'covered';return {id:q.id,selected,probabilities:q.options.map(o=>({id:o.id,p:o.id===selected?1:0}))};})}),finish:'stop',refusal:''};break;
      }
      if((mode==='gap-ownership'||FRAGMENT_FAULTS.has(mode))&&asks.filter(a=>a.stage==='coverage').length===1){
       const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:q.id==='coverage_calculate'?'missing':'covered',probabilities:q.options.map(o=>({id:o.id,p:o.id==='covered'?q.id==='coverage_calculate'?0:1:o.id==='missing'?q.id==='coverage_calculate'?1:0:0}))}))}),finish:'stop',refusal:''};break;
      }
      const missed=q=>mode==='fallback-read'?q.id!=='coverage_calculate':mode==='decisions-covered-need'&&q.id==='requirement_preserve'||mode==='classified-whole-gap'&&q.id==='requirement_surface';
      const questions=JSON.parse(r.questions);value={content:JSON.stringify({answers:questions.map(q=>({id:q.id,selected:missed(q)?'missing':'covered',probabilities:q.options.map(o=>({id:o.id,p:o.id===(missed(q)?'missing':'covered')?1:0}))}))}),finish:'stop',refusal:''};}
     else throw Error('Unexpected inference stage: '+r.stage);break;
    }
    case 'embedding/questions':{
     // The host placement answers the admitted question; here the human cancels it.
     assert.equal(request.function,'ask');assert(request.args[0]);assert(JSON.parse(request.args[1]).id,'the compiled question identity');
     value={optionId:null,text:null,cancelled:true};break;
    }
    case 'embedding/fragment-syntax':{
     // The host classifies a mechanism failure exactly as the packaged generator does: only a diagnostic
     // the mechanism evidences about the supplied fragment source is repair feedback, and every other
     // failure keeps its own fault classification instead of reaching the writer as diagnostics.
     const closure=Object.fromEntries(contracts.map(c=>[c.module+'.d.deal',declaration(c)]));
     const injection=fragmentInjection(mode,request,closure,asks);
     try { value=await syntaxTransport().invoke(request.function,injection.input,injection.modules); }
     catch(failure){
      // The harness's transport states the responsibility the packaged generator reads: only a failure
      // it evidences as a diagnostic about the supplied fragment source is source repair feedback.
      if(failure.syntaxDiagnostic){error={code:'FRAGMENT_SYNTAX',message:failure.message};break;}
      error={code:'FRAGMENT_FAULT',message:failure.message||String(failure)};
     }
     break;
    }
    case 'embedding/checker':{
     if(request.function==='finish'){checkingContext=null;value=null;break;}
     if(request.function==='discard'){discarded++;checkingContext=null;value=null;break;}
     if(request.function==='step') {
      if(request.args[1]==='start') {
       isolatedStarts++;
       checkingContext=vm.createContext({rendererContract:rendererContract(frozenTarget)});
       for(const name of ['sandbox.js','persisted-copy.js','text-pattern.js','renderer-admission.js','checking-session.js'])vm.runInContext(fs.readFileSync(path.join(assets,'embedding/bindings',name),'utf8'),checkingContext);
       if(contracts.length)vm.runInContext('configureDealCapabilities('+JSON.stringify(contracts)+')',checkingContext);
       const executable=path.join(stage,'../composed-executable/js');const modules={};
       function load(dir){for(const n of fs.readdirSync(dir)){const f=path.join(dir,n);if(fs.statSync(f).isDirectory())load(f);else if(n.endsWith('.js'))modules[path.relative(executable,f)]=fs.readFileSync(f,'utf8');}}load(executable);
       checkingContext.sources=modules;vm.runInContext(`openChecking(Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)])),'experience_entry.js')`,checkingContext);
      }
      checkingContext.args=request.args;value=JSON.parse(vm.runInContext('checkingStep(args[1],args[2],JSON.parse(args[3]))',checkingContext));break;
     }
     assert.equal(request.function,'compile');checks++;compiledPairs.push(request.args[0]+request.args[1]);fs.writeFileSync(path.join(stage,'experience.deal'),request.args[0]);fs.writeFileSync(path.join(stage,'experience.dealui'),request.args[1]);fs.writeFileSync(path.join(stage,'metadata.json'),request.args[2]);
     // Scripted source rejections test policy scheduling, not compiler correctness. Do not compile a
     // valid app merely to replace its verdict with a fabricated rejection afterwards. Actual parser
     // failures (region/UI/guidance/payload cases) still reach the real syntax/compiler boundary.
     let scriptedRejection=null;
     if(syntaxModes.includes(mode)){
      const report=syntaxCheck(mode,checks,request.args[0],request.args[1]);
      if(!report.accepted)scriptedRejection=report;
     } else if(mode==='structural-check-failed'&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'FIXTURE_CHECK: the rebuilt record did not check'};
     else if(mode==='structural-authority'&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'ADMISSION_IMPORT: std/console'};
     else if(mode==='catalogue-body-recheck-failed'){
      if(checks===1){
       // A compiler-proven origin inside the authored body: only a runtime envelope locating the
       // body reverts it to its compiling default. The composed function's own emitted value is
       // the origin, not another occurrence of the same field text elsewhere in the source.
       const src=request.args[0];const fn=src.indexOf('function f_section_timed_whenFinished');assert(fn>=0,'the authored body function is not in the composed source');
       const at=src.indexOf('f_section_timed_running: false',fn);assert(at>fn,'the authored body value is not in its composed function');
       const before=src.slice(0,at);const line=before.split('\n').length;const column=at-before.lastIndexOf('\n');
       scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_EXECUTION: '+JSON.stringify({version:2,runtime:{file:'src/experience.deal',line,column,message:'the authored body traps on its first frame'}})};
      }else scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_EXECUTION: the reverted composition still traps'};
     }
     else if(mode==='catalogue-body-authority'&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_PROVIDER: provider access during checking'};
     else if(mode==='lookup-refused-partial-edited'&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'FIXTURE_CHECK: retain exact pair and revise highlight label'};
     else if(mode==='catalogue-body-two-set'){
      // The rejection's runtime origin is inside the row body, so the row body reverts; the recheck
      // still carries the timer body and is still rejected. The ported rule reverts only the
      // origin-located body: there is no whole-set probe.
      if(request.args[0].includes('rowAuthoredMarker'))scriptedRejection={accepted:false,candidateId:'',diagnostics:originEnvelope(request.args[0],'rowAuthoredMarker','the authored row body reached a provider')};
      else if(request.args[0].includes('timerAuthoredMarker'))scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_PROVIDER: the persisted authored body reached a provider'};
     }
     else if(mode==='lookup-refused-partial-authority'&&checks===2)scriptedRejection={accepted:false,candidateId:'',diagnostics:'ADMISSION_IMPORT: std/console'};
     else if(mode==='catalogue-body-two-revert'&&request.args[0].includes('rowAuthoredMarker'))scriptedRejection={accepted:false,candidateId:'',diagnostics:originEnvelope(request.args[0],'rowAuthoredMarker','the authored row body trapped')};
     else if(mode==='catalogue-body-two-none')scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_PROVIDER: unrelated provider access'};
     else if(mode==='catalogue-body-rejected'&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'CHECK_EXECUTION: the authored body traps on its first frame'};
     else if(['repair','assembled-recovery'].includes(mode)&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'FIXTURE_CHECK: source repair required'};
     else if(['edit-recovery','success'].includes(mode)&&checks===1)scriptedRejection={accepted:false,candidateId:'',diagnostics:'FIXTURE_CHECK: retain exact pair and revise label'};
     if(scriptedRejection){value=scriptedRejection;break;}
     // The composer receives each declared provider declaration, exactly as the compiler writes them.
     const modules=providerDeclarations(contracts),lines=[];let index=0;
     for(const [module,text] of Object.entries(modules)){const file='provider-'+(index++)+'.d.deal';fs.writeFileSync(path.join(stage,file),text+'\n');lines.push(module+'='+file);}
     fs.writeFileSync(path.join(stage,'providers.txt'),lines.length?lines.join('\n')+'\n':'');
     try {
      const compiled=cp.execFileSync('python3',['tests/tools/compile-pair.py',stage,classpath,frozenTarget,String(request.args[3])],{encoding:'utf8',stdio:['ignore','pipe','pipe'],env:await compilerEnv()});
      console.log(compiled.trim());
     } catch(failure) {
      if(mode!=='payload-feedback'||checks!==1)throw failure;
      const message=String(failure.stderr);assert(message.includes('PAYLOAD_UNCONSUMED'),message);
      value={accepted:false,candidateId:'',diagnostics:JSON.stringify([{stage:'ui',code:'PAYLOAD_UNCONSUMED',message}])};break;
     }
     acceptedSource={deal:request.args[0],dealui:request.args[1]};acceptedMetadata=JSON.parse(request.args[2]);
     // Keep the composed pair the emitters produced so the runtime items drive real emitted source.
     if(RETAINED.has(mode)){const kept=path.join(root,'build/v08-cutover/emitted',mode);fs.rmSync(kept,{recursive:true,force:true});fs.cpSync(path.join(root,'build/v08-cutover/composed-executable'),kept,{recursive:true});
      // The runtime item refuses a stale pair; its recorded digest is written once every mode passed.
      emitted.push(kept);}
     value=mode==='ui-location'||mode==='payload-feedback'||mode==='syntax-guidance'||mode.startsWith('format-')?{accepted:true,candidateId:'checked-guidance',diagnostics:''}:syntaxModes.includes(mode)?{accepted:true,candidateId:'checked-'+checks,diagnostics:''}:mode==='catalogue-body-authority'||mode==='catalogue-body-rejected'?{accepted:true,candidateId:'checked-'+checks,diagnostics:''}:['misleading-partial','retained','retained-delegated','repeated','retained-operation-failure','retained-admission-failure'].includes(mode)?{accepted:true,candidateId:'retained-'+checks,diagnostics:''}:['repair','assembled-recovery'].includes(mode)?{accepted:checks===2,candidateId:checks===2?'repaired':'',diagnostics:'FIXTURE_CHECK: source repair required'}:['fallback-read','gap-ownership','truncated','ordinary','catalogue','selection-first-empty','selection-first-empty-parts','catalogue-empty','catalogue-pair','catalogue-sections','catalogue-readonly','catalogue-readonly-empty','catalogue-undisclosed','catalogue-refused','catalogue-owned','catalogue-owned-unchecked','catalogue-owned-fabricated','catalogue-authored-minority','owned-alignment','scalar-read','provider-text','whole-bindings','structured-chain','text-generation','text-generation-sections','mixed','partial','units-rejected'].includes(mode)||mode.startsWith('events')||mode==='trigger-settled'||mode.startsWith('classified-')||mode.startsWith('region-')||mode.startsWith('alignment-')||mode.startsWith('recovery-')||mode.startsWith('structural-')||mode==='lookup-found'||mode==='lookup-refused'||mode==='lookup-refused-partial'||mode==='lookup-refused-partial-refused'||mode==='lookup-refused-partial-first-refused'||mode.startsWith('lookup-refused-partial')||mode==='lookup-undisclosed'||mode==='lookup-deduped'||mode.startsWith('catalogue-body')||mode.includes('decisions-')||mode==='quote-whole'||mode==='quote-gap'||mode==='chat-projection'||mode==='chat-orphan'||mode==='chat-omitted-whole'||mode==='chat-whole'||mode==='chat-edited'||mode==='chat-edited-broken'||mode.startsWith('requirement-work')||mode.startsWith('journey-')?{accepted:true,candidateId:'checked-'+checks,diagnostics:''}:mode==='budget'?{accepted:true,candidateId:'discard-me',diagnostics:''}:{accepted:checks===2,candidateId:checks===2?'checked-2':'',diagnostics:checks===1?'FIXTURE_CHECK: retain exact pair and revise label':''};     value.manifest=JSON.parse(fs.readFileSync(path.join(stage,'../composed-executable/js/admission.json'),'utf8'));
     // A declared frozen provider module is part of the permitted import surface: the composed
     // manifest of the provider mode imports it and lists it among its providers, and that candidate
     // is admitted.
     if(hasFacts){assert(value.manifest.imports.includes('demo/facts'),'the composed manifest does not import the operation the whole draft dispatches');assert.deepEqual(value.manifest.providers,['demo/facts'],'the composed manifest does not declare the disclosed provider module');}
     else if(hasText&&hasProvider){assert(value.manifest.imports.includes('host/text')&&value.manifest.imports.includes('host/probe'),'the composed manifest imports both declared provider modules');assert.deepEqual([...value.manifest.providers].sort(),['host/probe','host/text'],'the composed manifest declares both provider modules');}
     else if(mode.startsWith('journey-')&&contracts.length){assert(value.manifest.imports.includes(contracts[0].module),'the journey manifest imports its disclosed provider module');assert.deepEqual(value.manifest.providers,[contracts[0].module],'the journey manifest declares its provider module');}
     else if(hasCatalogue){assert(value.manifest.imports.includes('host/catalogue'),'the composed manifest imports the declared catalogue module');assert.deepEqual(value.manifest.providers,['host/catalogue'],'the composed manifest declares the catalogue module');}
     else if(hasText){assert(value.manifest.imports.includes('host/text'),'the composed manifest imports the declared text-generation module');assert.deepEqual(value.manifest.providers,['host/text'],'the composed manifest declares the text-generation module');}
     else if(hasProvider){assert(mode.startsWith('decisions-')||value.manifest.imports.includes('host/probe'),'the composed manifest imports the declared provider module');assert.deepEqual([...value.manifest.providers].sort(),mode==='decisions-binding'?['host/alternate','host/probe']:['host/probe'],mode==='decisions-binding'?'the composed manifest declares both disclosed provider modules':'the composed manifest declares the provider module');}
     // Admission controls mutate only the compiled manifest the production checker path consumes; the
     // first attempt carries the injected defect and the repaired attempt carries the real one.
     if(mode==='retained-admission-failure'&&checks===2){
      value.manifest.imports=[...value.manifest.imports,'std/console'];
     }
     if(mode.startsWith('admission-')&&checks===1){
      if(mode==='admission-imports')value.manifest.imports=[...value.manifest.imports,'std/console'];
      else if(mode==='admission-digest')value.manifest.packDigests=[value.manifest.issuedPackDigest.replace(/^./,'0')];
      else if(mode==='admission-version')value.manifest.packVersions=[String(Number(value.manifest.issuedPackVersion)+1)];
      else if(mode==='admission-permitted')value.manifest.imports=['embedding/graphics'];
      value={accepted:true,candidateId:'admit-1',diagnostics:'',manifest:value.manifest};
     }
     break;
    }
    default:throw Error('Legacy or unissued mechanism reached: '+request.module);
   }
   context.reply=error?{id:request.id,ok:false,error}:{id:request.id,ok:true,value};vm.runInContext('dealCapabilities.deliver([reply])',context);
  }
 }
 throw Error('Production generation did not settle');
}
const MODES=[['regionFeedbackProgress','region-feedback-progress'],['uiLocation','ui-location'],['fragmentContextFault','fragment-context-fault'],['fragmentCompilerFault','fragment-compiler-fault'],['fragmentTransportFault','fragment-transport-fault'],['retainedDelegated','retained-delegated'],['payloadFeedback','payload-feedback'],['formatFences','format-fences'],['formatProse','format-prose'],['formatEmpty','format-empty'],['syntaxGuidance','syntax-guidance'],['gapOwnership','gap-ownership'],['regionInvalid','region-invalid'],['regionRepair','region-repair'],['regionStagnation','region-stagnation'],['regionFieldStagnation','region-field-stagnation'],['regionDeclarationStagnation','region-declaration-stagnation'],['regionFieldProgress','region-field-progress'],['editRecovery','edit-recovery'],['assembledRecovery','assembled-recovery'],['truncated','truncated'],['emptyLength','empty-length'],['emptyStop','empty-stop'],['retained','retained'],['misleadingPartial','misleading-partial'],['repeated','repeated'],['syntaxStagnation','syntax-stagnation'],['syntaxProgress','syntax-progress'],['syntaxNonsyntax','syntax-nonsyntax'],['syntaxView','syntax-view'],['syntaxContract','syntax-contract'],['retainedOperationFailure','retained-operation-failure'],['retainedAdmissionFailure','retained-admission-failure'],['unitsRejected','units-rejected'],['ordinary','ordinary'],['selectionEmpty','selection-empty'],['fallbackRead','fallback-read'],['selectionFirstEmpty','selection-first-empty'],['selectionFirstEmptyParts','selection-first-empty-parts'],['repair','repair'],['admissionImports','admission-imports'],['admissionDigest','admission-digest'],['admissionVersion','admission-version'],['admissionPermitted','admission-permitted'],['catalogue','catalogue'],['catalogueEmpty','catalogue-empty'],['cataloguePair','catalogue-pair'],['catalogueSections','catalogue-sections'],['catalogueReadonly','catalogue-readonly'],['catalogueReadonlyEmpty','catalogue-readonly-empty'],['catalogueUndisclosed','catalogue-undisclosed'],['catalogueRefused','catalogue-refused'],['catalogueOwned','catalogue-owned'],['catalogueOwnedUnchecked','catalogue-owned-unchecked'],['catalogueOwnedFabricated','catalogue-owned-fabricated'],['catalogueAuthoredMinority','catalogue-authored-minority'],['ownedAlignment','owned-alignment'],['recoveryReader','recovery-reader'],['recoveryAddition','recovery-addition'],['alignmentRounds','alignment-rounds'],['alignmentSeparate','alignment-separate'],['alignmentOnce','alignment-once'],['alignmentStop','alignment-stop'],['alignmentLive','alignment-live'],['structuralRepair','structural-repair'],['structuralDeclined','structural-declined'],['structuralCheckFailed','structural-check-failed'],['structuralRefusedAddition','structural-refused-addition'],['structuralAuthority','structural-authority'],['scalarRead','scalar-read'],['providerText','provider-text'],['wholeBindings','whole-bindings'],['structuredChain','structured-chain'],['journeyBudget','journey-budget'],['journeyDeparture','journey-departure'],['journeyFood','journey-food'],['journeyEquipment','journey-equipment'],['textGeneration','text-generation'],['textGenerationSections','text-generation-sections'],['mixed','mixed'],['partial','partial'],['events','events'],['eventsCustom','events-custom'],['eventsWritten','events-written'],['eventsOpen','events-open'],['triggerSettled','trigger-settled'],['decisionsBinding','decisions-binding'],['decisionsDeadline','decisions-deadline'],['decisionsQuoteExact','decisions-quote-exact'],['decisionsQuoteFabricated','decisions-quote-fabricated'],['quoteWhole','quote-whole'],['quoteGap','quote-gap'],['decisionsMultistep','decisions-multistep'],['decisionsAddition','decisions-addition'],['decisionsCoveredNeed','decisions-covered-need'],['classifiedWhole','classified-whole'],['classifiedWholeGap','classified-whole-gap'],['classifiedPart','classified-part'],['classifiedPartGap','classified-part-gap'],['classifiedNone','classified-none'],['classifiedUnusable','classified-unusable'],['classifiedChat','classified-chat'],['requirementWork','requirement-work'],['requirementWorkDerived','requirement-work-derived'],['lookupFound','lookup-found'],['lookupRefused','lookup-refused'],['lookupRefusedPartial','lookup-refused-partial'],['lookupRefusedPartialRefused','lookup-refused-partial-refused'],['lookupRefusedPartialFirstRefused','lookup-refused-partial-first-refused'],['lookupRefusedPartialEdited','lookup-refused-partial-edited'],['lookupRefusedPartialAuthority','lookup-refused-partial-authority'],['lookupRefusedPartialBestEdit','lookup-refused-partial-best-edit'],['lookupUndisclosed','lookup-undisclosed'],['lookupUnavailable','lookup-unavailable'],['lookupDuplicate','lookup-duplicate'],['lookupDeduped','lookup-deduped'],['lookupTwins','lookup-twins'],['chatProjection','chat-projection'],['chatOrphan','chat-orphan'],['chatOmittedWhole','chat-omitted-whole'],['chatWhole','chat-whole'],['chatEdited','chat-edited'],['chatEditedBroken','chat-edited-broken'],['catalogueBody','catalogue-body'],['catalogueBodyAbandoned','catalogue-body-abandoned'],['catalogueBodyAuthority','catalogue-body-authority'],['catalogueBodyReverted','catalogue-body-reverted'],['catalogueBodyRejected','catalogue-body-rejected'],['catalogueBodyRecheckFailed','catalogue-body-recheck-failed'],['catalogueBodyTwoRevert','catalogue-body-two-revert'],['catalogueBodyTwoNone','catalogue-body-two-none'],['catalogueBodyTwoSet','catalogue-body-two-set'],['storeReducer','store-reducer'],['assemblyImports','assembly-imports'],['success','success'],['failure','failure'],['constructionFailure','construction-failure'],['budget','budget']];// A seam control breaks one production rule and reruns this item to observe that rule's assertion.
// `--mode=<name>` runs only the named modes, so a control pays for the rule it breaks instead of the
// whole matrix; an unfiltered run stays the gate item and is the only one that records pair digests.
const supplied=process.argv.slice(2);
const requested=supplied.filter(argument=>argument.startsWith('--mode=')).map(argument=>argument.slice('--mode='.length));
(async()=>{
 const unknownArguments=supplied.filter(argument=>!argument.startsWith('--mode='));
 if(unknownArguments.length)throw Error('Unknown argument: '+unknownArguments.join(','));
 const unknown=requested.filter(name=>!MODES.some(([,mode])=>mode===name));
 if(unknown.length)throw Error('Unknown generation mode: '+unknown.join(','));
 // Selected runs may inspect retained cases, but never authorize downstream pair digests.
 // Their copied output lacks generation.sha256 until the complete matrix passes.
 const chosen=requested.length?MODES.filter(([,mode])=>requested.includes(mode)):MODES;
 const receipt={};for(const [key,mode] of chosen){
  const started=process.hrtime.bigint();console.log('generation mode start: '+mode);
  receipt[key]=await run(mode);
  console.log('generation mode passed: '+mode+' elapsed='+Number(process.hrtime.bigint()-started)/1e9+'s');
 }
 await closeTransport();
 if(requested.length){console.log('packaged generation entry: modes '+chosen.map(([,mode])=>mode).join(',')+' passed');return;}
 for(const kept of emitted)fs.writeFileSync(path.join(kept,'generation.sha256'),bundleDigest);
 fs.writeFileSync(path.join(stage,'receipt.json'),JSON.stringify(receipt,null,2));
 // One request-wide accumulator: every completed candidate check is exactly one attempt and no
 // fallback, repair or retained draft resets the count.
 for(const [name,value] of Object.entries(receipt))if(value.attempts!==undefined)assert.equal(value.attempts,value.checks,name+': attempts must count candidate checks');
 console.log('packaged generation entry: compiled construction, exact repair, actual check accounting and operational failure propagation passed');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
 if(transport)await closeTransport();
 if(compiler)assert.equal(await compiler.close(),0,'compiler worker exit');
}).catch(error=>{console.error(error);process.exitCode=1;});
