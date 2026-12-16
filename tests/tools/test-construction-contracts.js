#!/usr/bin/env node
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto'),cp=require('child_process');
const base=path.resolve(process.argv[2]),sources={};
function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}}
walk(base);
const declarations={};
for(const source of Object.values(sources))for(const line of source.split('\n')){
 const match=line.match(/\$rt\.loadHost\(\$[A-Za-z0-9]+, (.*), "(embedding[^\"]*)", /);
 if(match)declarations[match[2]]=vm.runInNewContext('('+match[1]+')');
}
const context=vm.createContext({sources,protocolDeclarations:declarations});
for(const name of ['sandbox.js','protocol-host.js'])vm.runInContext(fs.readFileSync(path.resolve('android/assets/embedding/bindings',name),'utf8'),context);
vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)])); const loaded=dealLoad(factories,'checks.js'); loaded.entry.schemas.$f(); loaded.entry.planValues.$f(); const sparseText=[]; sparseText[1]='x'; const holeRefused=loaded.entry.textCollectionRefuses.$f(sparseText); const denseText=loaded.entry.textCollectionRefuses.$f(['a']); const sparseRecords=[]; sparseRecords[1]={id:'a'}; const recordHoleRefused=loaded.entry.recordCollectionRefuses.$f(sparseRecords); let finished=false,failure=null; loaded.entry.edits.$f().then(()=>loaded.entry.planningLimits.$f()).then(()=>{loaded.entry.triggers.$f();return loaded.entry.reviewAdmission.$f();}).then(()=>loaded.entry.requirementAuthority.$f()).then(()=>loaded.entry.selectDecisions.$f()).then(()=>loaded.entry.mechanismResolution.$f()).then(()=>loaded.entry.selectionFallback.$f()).then(()=>loaded.entry.repairAdmission.$f()).then(()=>loaded.entry.classificationRoute.$f()).then(()=>loaded.entry.alignmentRounds.$f()).then(()=>loaded.entry.settlementRecovery.$f()).then(()=>loaded.entry.groundingCases.$f()).then(()=>{loaded.entry.admissionSurface.$f();return loaded.entry.admissionFragments.$f();}).then(()=>finished=true).catch(error=>{failure={code:error.code,message:error.message};finished=true;});`,context);
// A dynamic array that carries a hole is not an invariant collection: the checked decoders refuse it
// rather than reading the hole as an undefined element, while a dense array of the same kind converts.
assert.strictEqual(vm.runInContext('holeRefused',context),true,'Hole in a typed text collection admitted');
assert.strictEqual(vm.runInContext('denseText',context),false,'Dense text collection refused');
assert.strictEqual(vm.runInContext('recordHoleRefused',context),true,'Hole in a typed record collection admitted');
let ids=0,dispatches=0,planningDispatches=0,reviews=0,replans=0,hostQuestions=0,classificationAsks=0,selectionAsks=0,requirementReviews=0,lastStage='';
// The human-question review winners, in the order the fixture's scenarios dispatch them. The driver
// only serves mechanisms; every admission assertion lives in the production policy under test.
const reviewScript=[{winner:'ask',p:0.59},{winner:'ask',p:0.6},{winner:'ask',p:0.75},{winner:'default',p:0.9},{malformed:true},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},
 // The two requirement-authority scenarios that admit a question and answer it with a nondefault option:
 // the first replan keeps the reviewed requirement, the second redefines an authoritative one.
 {winner:'ask',p:0.9},{winner:'ask',p:0.9},
 // The answered-replan scenarios: a free-text value, a manual choice whose option label states the value, a
 // period-terminated value, and one that supplies only a value while the replan also changes an unrelated unit.
 {winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9},{winner:'ask',p:0.9}];
// Host replies for the admitted questions: unanswered, a nondefault option, then the answer-boundary
// cases of the question adapter.
const hostScript=[{optionId:null,text:null,cancelled:false},{optionId:'b',text:null,cancelled:false},{optionId:null,text:null,cancelled:false},{optionId:null,text:null,cancelled:false},{optionId:null,text:'x'.repeat(4096),cancelled:false},
 // A non-BMP character is two UTF-16 units: 2048 astral pairs are 4096 units, 2049 pairs are 4098.
 {optionId:null,text:'\u{1F600}'.repeat(2048),cancelled:false},{optionId:null,text:'\u{1F600}'.repeat(2049),cancelled:false},
 {optionId:null,text:'x'.repeat(4097),cancelled:false},{optionId:null,text:'   ',cancelled:false},{optionId:'b',text:'free text',cancelled:false},{optionId:'zzz',text:null,cancelled:false},{optionId:null,text:null,cancelled:true},{optionId:'a',text:null,cancelled:false},
 // The two requirement-authority answers: each one instructs the replan explicitly.
 {optionId:'b',text:null,cancelled:false},{optionId:'b',text:null,cancelled:false},
 {optionId:null,text:'Set the limit to 12',cancelled:false},{optionId:'twelve',text:null,cancelled:false},
 {optionId:null,text:'Set the limit to 12.',cancelled:false},{optionId:null,text:'Set the limit to 12',cancelled:false}];
const replanPlan={title:'Pick',inputs:[],constants:[],requirements:[{id:'preserve',text:'Keep the request',sources:['request'],needs:[]}],needs:[{id:'body',type:'other',words:'Something useful',reads:[],spec:{}}],questions:[{id:'q9',text:'Still needed?',default:'a',options:[{id:'a',label:'A'},{id:'b',label:'B'}]}]};
// One reply per dispatched Select batch, in the order the fixture runs the selection scenarios. An
// empty first batch is retried once by the policy itself, and the ids below are what each batch must
// issue: the ownership decision an unusable first batch left unanswered has to be carried into the
// second batch, and a usable first batch's ownership decision must never be re-asked there
// in this route.
const selectScript=[
 {stage:'selection-first',ids:['rows','ownership_rows'],empty:true},
 {stage:'selection-first',ids:['rows','ownership_rows'],empty:true},
 {stage:'selection-second',ids:['rows','ownership_rows'],picks:{rows:'cat_rows_metrics',ownership_rows:'authored'}},
 {stage:'selection-first',ids:['ownership_rows'],empty:true},
 {stage:'selection-first',ids:['ownership_rows'],empty:true},
 {stage:'selection-second',ids:['ownership_rows'],picks:{ownership_rows:'authored'}},
 {stage:'selection-first',ids:['rows','ownership_rows'],picks:{rows:'unavailable',ownership_rows:'authored'}},
 {stage:'selection-second',ids:['rows'],picks:{rows:'unavailable'}},
 {stage:'selection-second',ids:['rows','written_formula_rows'],authored:true,picks:{rows:'unavailable',written_formula_rows:'written'},text:'a-b'},
 {stage:'selection-second',ids:['rows','written_formula_rows'],authored:true,picks:{rows:'unavailable',written_formula_rows:'written'}}
];
// One reply per dispatched alignment batch, in the order the fixture runs its scenarios. The driver
// serves the mechanism only: it never decides a round, a threshold or a kind.
const alignmentScript=[
 {pick:{reader:{id:'cat_reader_list_summary',p:0.5}}},
 {pick:{plain:{id:'cat_plain_checklist',p:1},source:{id:'cat_source_master_list',p:1}}},
 {pick:{late:{id:'cat_late_detail_view',p:0.65}}},
 {pick:{reader:{id:'cat_reader_list_summary',p:0.49}}},
 {unanswered:true},
 {pick:{meter:{id:'cat_meter_reading_status',p:0.6}}},
 {pick:{a:{id:'cat_a_metrics',p:1},b:{id:'cat_b_metrics',p:1}}},
 {pick:{reader:{id:'cat_reader_list_summary',p:1}}},
 {unanswered:true},
 // A: the standalone batch of the enabled-reader scenario offers no reader kind, and the round the
 // checklist it accepts enables asks the summary need for exactly the reader it was never offered.
 {ids:['align_items','align_summary'],none:['cat_summary_list_summary'],pick:{items:{id:'cat_items_checklist',p:1}}},
 {ids:['align_summary'],options:{align_summary:['cat_summary_list_summary','unavailable']},pick:{summary:{id:'cat_summary_list_summary',p:1}}},
 // I: the reader round offers only the reader the accepted composition satisfies - the need's
 // standalone kind is not merged into it - so the unavailable answer leaves the need open for its own
 // standalone round, which offers only that kind, and the third round asks it for exactly the reader the
 // checklist accepted there enables.
 {ids:['align_reader'],options:{align_reader:['cat_reader_reading_status','unavailable']}},
 {ids:['align_items','align_reader'],options:{align_reader:['cat_reader_metrics','unavailable']},pick:{items:{id:'cat_items_checklist',p:1}}},
 {ids:['align_reader'],options:{align_reader:['cat_reader_list_summary','unavailable']}}
];
let alignments=0;
// One reply per dispatched classification ask, in the order the fixture runs its scenarios.
const classificationScript=[
 {content:'{"classification":"whole","reason":"One complete drawing Surface"}'},
 {content:'{"classification":"part","reason":"One scene inside an ordinary plan"}'},
 {content:'{"classification":"none","reason":"Ordinary flow"}'},
 {content:'{not a classification'},
 {content:'{"classification":"sketch","reason":"Unknown kind"}'},
 {content:'',refusal:'No drawing intent'},
 {content:''},
 {content:'{"classification":"whole","reason":"Complete chart"}'},
 {error:true},
 {content:'{"classification":"whole","reason":"One complete drawing Surface"}'},
 {content:'{"classification":"whole","reason":"One complete drawing Surface"}'},
 {content:'{"classification":"whole","reason":"Complete calculation"}'},
 {content:'{"classification":"whole","reason":"One complete drawing Surface"}'}
];
(async()=>{
 for(let turn=0;turn<2000;turn++){
  await new Promise(resolve=>setImmediate(resolve));
  const requests=JSON.parse(vm.runInContext('dealCapabilities.take()',context));
  for(const request of requests){
   let reply={id:request.id,ok:true,value:null};
   if(request.module==='embedding/construction-identity')reply.value='revision-'+(++ids);
   else if(request.module==='embedding/policy-data'&&request.function==='sha256')reply.value=crypto.createHash('sha256').update(request.args[0]).digest('hex');
   else if(request.module==='embedding/fragment-syntax'){
    // The compiler's own AST transport: the policy is driven with real fragment facts.
    const classpath=process.env.DEAL_CONTRACT_CLASSPATH||path.resolve('build/embedding-library/classes');
    const result=cp.spawnSync('java',['-cp',classpath,process.env.DEAL_CONTRACT_CLASSPATH?'FragmentMechanisms':'dev.deal.embedding.FragmentMechanisms',request.function],{input:request.args[0],encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);reply.value=result.stdout;
   }
   else if(request.module==='embedding/questions'){
    assert.equal(request.function,'ask');assert(request.args[0]);assert(JSON.parse(request.args[1]).id);
    const answer=hostScript[hostQuestions++];assert(answer,'unscripted host question');reply.value=answer;
   }
   else if(request.module==='embedding/inference'){
    const ask=request.args[0];
    if(ask.stage==='planning'){
     planningDispatches++;
     assert(ask.input.includes('[A-Za-z][A-Za-z0-9_]{0,63}'));
     // The plan response layout is the compiled declaration, so the prompt carries it verbatim instead of
     // assuming the specification defines a plan schema.
     assert(ask.input.includes('Plan { title: string; eyebrow?: string; subtitle?: string; inputs: Input[]; constants: Constant[]; requirements: Requirement[]; needs: Need[]; questions: Question[] }'),'the plan prompt lost its declared schema: '+ask.input.slice(0,400));
     if(planningDispatches>6){
      const part=planningDispatches>8, retry=planningDispatches%2===0;
      assert.equal(ask.ask,retry?2:1);assert.equal(ask.maxTokens,8000);assert.equal(ask.thinking,false);
      assert(ask.input.includes('\nFROZEN CLASSIFICATION\n'+(part?'part':'none')+'\n'));
      if(retry)assert(ask.diagnostics.includes(part?'only one scene need':'scene requires part classification'),ask.diagnostics);
      const need={id:'header',type:!part&&retry?'content':'scene',words:'Show the event context',reads:[],spec:{}};
      const needs=part&&!retry?[need,{...need,id:'extra'}]:[need];
      reply.value={content:JSON.stringify({title:'Event',inputs:[],constants:[],requirements:[],questions:[],needs}),finish:'stop',refusal:''};
     }else{
     const sequence=(planningDispatches-1)%3+1;
     assert.equal(ask.ask,sequence);assert.equal(ask.thinking,sequence===3);assert.equal(ask.maxTokens,sequence===3?24000:8000);
     if(sequence>1){assert(ask.previous);assert(ask.diagnostics);}
     // The plan boundary classifies its own JSON: a fenced and then a truncated document reach the
     // bounded re-plan as the located diagnostic of the previous reply, and an unusable document never
     // escapes the loop as an operational failure.
     if(planningDispatches===2||planningDispatches===3)assert(ask.diagnostics.includes('plan: not a JSON document'),'plan document rejection lost: '+ask.diagnostics);
     if(planningDispatches>3&&sequence>1)assert(ask.diagnostics.includes('Missing field: title'),'plan rejection lost: '+ask.diagnostics);
     reply.value={content:planningDispatches===1?'```json\n{"title":"Fenced"}\n```':planningDispatches===2?'{"title":':planningDispatches===3?'{"title":"Preserved","inputs":[],"constants":[],"requirements":[],"needs":[],"questions":[]}':'{"legacy":[]}',finish:'stop',refusal:''};
     }
    }else if(ask.stage==='question-review'){
     // The independent outcome review is dispatched before any proposed question is reviewed, so the
     // record already holds the requirements the questions are about.
     assert.equal(lastStage,'requirement-review','the question review ran before the independent outcome review');
     lastStage='question-review';
     const script=reviewScript[reviews++];assert(script,'unscripted question review');
     assert.equal(ask.maxTokens,2000);assert(JSON.parse(ask.questions).length>0);assert(!ask.input.includes('\nISSUED QUESTIONS\n'));
     assert(ask.input.startsWith('Review only the proposed human questions.'));
     assert(!ask.input.includes('Construct a Plan')&&!ask.input.includes('closed Plan JSON object'));
     assert(ask.input.includes('ORIGINAL REQUEST\nKeep the request')&&ask.input.includes('CURRENT PLAN\n'));
     // The reply is the declared selection stage, so the prompt and the decoder describe one closed shape.
     assert(ask.input.includes('SelectionReply { answers: SelectionAnswer[] }'),'the question-review prompt lost the declared reply');
     assert(ask.input.includes('SelectionAnswer { id: string; selected: string; probabilities: Probability[]; text?: string }'),'the question-review prompt lost the declared answer fields');
     if(script.malformed){reply.value={content:'{not a review',finish:'stop',refusal:''};}
     else{const issued=JSON.parse(ask.questions);reply.value={content:JSON.stringify({answers:issued.map(question=>({id:question.id,selected:script.winner,probabilities:question.options.map(option=>({id:option.id,p:option.id===script.winner?script.p:Math.round((1-script.p)*1000000)/1000000}))}))}),finish:'stop',refusal:''};}
    }else if(ask.stage==='requirement-review'){
     // The independent review of the full requested outcome: one bounded ask carrying the compiled
     // implementation's own declaration, served here with the reply each fixture request asks for.
     requirementReviews++;lastStage='requirement-review';
     assert.equal(ask.ask,1);assert.equal(ask.maxTokens,6000);assert.equal(ask.thinking,false);assert.equal(ask.questions,'');
     assert(ask.input.startsWith('Review the complete requested outcome'),'the review prompt lost its subject: '+ask.input.slice(0,120));
     assert(ask.input.includes('RequirementReview { requirements: Requirement[] }'),'the review prompt lost the declared reply schema');
     assert(ask.input.includes('Requirement { id: string; text: string; sources: string[]; needs: string[] }'),'the review prompt lost the Requirement declaration');
     assert(ask.input.includes('\nCURRENT PLAN\n'),'the review prompt lost the current decomposition');
     assert(ask.input.includes('\nRESOLVED ANSWERS (data)\n'),'the review prompt lost the retained answers');
     assert(!ask.input.includes('Construct a Plan'),'the review repeated the plan instruction');
     const marker='\nCURRENT PLAN\n';
     const current=JSON.parse(ask.input.split(marker)[1]);
     const held=current?current.requirements:[];
     if(ask.input.includes('REVIEW-MALFORMED'))reply.value={content:'{not a review',finish:'stop',refusal:''};
     else if(ask.input.includes('REVIEW-FABRICATED-SOURCE'))reply.value={content:JSON.stringify({requirements:held.concat([{id:'invented',text:'Invented outcome',sources:['nowhere'],needs:[]}])}),finish:'stop',refusal:''};
     else if(ask.input.includes('REVIEW-CHANGED-MEANING'))reply.value={content:JSON.stringify({requirements:held.map(entry=>({id:entry.id,text:'A different meaning',sources:entry.sources,needs:entry.needs}))}),finish:'stop',refusal:''};
     else if(ask.input.includes('REVIEW-ADD-BUDGET'))reply.value={content:JSON.stringify({requirements:held.concat([{id:'budget',text:'Keep the proposed and committed totals editable',sources:['budget'],needs:[]}])}),finish:'stop',refusal:''};
     else if(ask.input.includes('REVIEW-ADD-OMITTED'))reply.value={content:JSON.stringify({requirements:held.concat([{id:'omitted',text:'Keep the omitted requirement',sources:['request'],needs:[]}])}),finish:'stop',refusal:''};
     else reply.value={content:JSON.stringify({requirements:held}),finish:'stop',refusal:''};
    }else if(ask.stage==='answered-replan'){
     replans++;assert(ask.input.includes('\nRESOLVED ANSWERS (data)\n'));assert(ask.input.includes('Preserve Requirement IDs'));
     const redefined={...replanPlan,requirements:[{id:'preserve',text:'A different meaning',sources:['request'],needs:[]}]};
     // The answered replan applies the value the answer states and re-derives its figure example from it.
     const answeredPlan=unit=>({title:'Keep',inputs:[{id:'limit',label:'Limit',kind:'amount',measure:'money',unit:'EUR',value:12}],constants:[],requirements:[{id:'preserve',text:'Keep the request',sources:['request'],needs:['total']}],needs:[{id:'total',type:'figure',words:'Total',reads:['limit'],spec:{label:'Total',format:'money',unit:unit,formula:'limit - 1',example:{inputs:{limit:12},result:11}}}],questions:[]});
     const applied=ask.input.includes('REVIEW-REPLAN-EVIDENCED')||ask.input.includes('REVIEW-REPLAN-OPTION')||ask.input.includes('REVIEW-REPLAN-PERIOD')||ask.input.includes('REVIEW-REPLAN-UNRELATED');
     if(ask.input.includes('REVIEW-REPLAN-UNRELATED'))reply.value={content:JSON.stringify(answeredPlan('USD')),finish:'stop',refusal:''};
     else if(applied)reply.value={content:JSON.stringify(answeredPlan('EUR')),finish:'stop',refusal:''};
     else reply.value={content:JSON.stringify(ask.input.includes('REVIEW-REPLAN-MEANING')?redefined:replanPlan),finish:'stop',refusal:''};
    }else if(ask.stage==='selection-first'||ask.stage==='selection-second'){
     // The Select batches: the driver serves the mechanism and asserts the issued question set, which
     // is where an unusable first batch's unanswered decisions must reappear.
     const script=selectScript[selectionAsks++];assert(script,'unscripted selection batch');
     assert.equal(ask.stage,script.stage);assert.equal(ask.maxTokens,2000);assert.equal(ask.thinking,false);
     assert(ask.input.includes('SelectionReply { answers: SelectionAnswer[] }'),'the selection prompt lost its declared schema');
     assert(ask.input.includes('SelectionAnswer { id: string; selected: string; probabilities: Probability[]; text?: string }'),'the selection prompt lost the answer declaration');
     const issued=script.authored?JSON.parse(ask.input.split('\nISSUED QUESTIONS\n')[1]):JSON.parse(ask.questions);
     if(script.authored)assert.equal(ask.questions,'','Authored formula was sent to choice-only transport');
     else assert(!ask.input.includes('\nISSUED QUESTIONS\n'));
     assert.deepEqual(issued.map(question=>question.id),script.ids,'the '+script.stage+' batch issued '+JSON.stringify(issued.map(question=>question.id)));
     if(script.empty)reply.value={content:'',finish:'stop',refusal:''};
     else reply.value={content:JSON.stringify({answers:issued.map(question=>{const pick=(script.picks||{})[question.id]||'unavailable';return {id:question.id,selected:pick,probabilities:question.options.map(option=>({id:option.id,p:option.id===pick?1:0})),...(pick==='written'&&script.text?{text:script.text}:{})};})}),finish:'stop',refusal:''};
    }else if(ask.stage==='alignment'){
     const script=alignmentScript[alignments++];assert(script,'unscripted alignment batch');
     assert.equal(ask.maxTokens,2000);
     const issued=JSON.parse(ask.questions);
     if(script.ids)assert.deepEqual(issued.map(question=>question.id),script.ids,'alignment round issued '+JSON.stringify(issued.map(question=>question.id)));
     if(script.options)for(const [id,expected] of Object.entries(script.options))assert.deepEqual((issued.find(question=>question.id===id)||{options:[]}).options.map(option=>option.id),expected,'alignment round offered '+JSON.stringify(issued));
     if(script.none)for(const absent of script.none)assert(!issued.some(question=>question.options.some(option=>option.id===absent)),'alignment round offered '+absent+': '+JSON.stringify(issued));
     if(script.unanswered)reply.value={content:'',finish:'stop',refusal:''};
     else reply.value={content:JSON.stringify({answers:issued.map(question=>{
      const need=question.id.replace(/^align_/,'');const pick=(script.pick||{})[need];
      if(!pick)return {id:question.id,selected:'unavailable',probabilities:question.options.map(option=>({id:option.id,p:option.id==='unavailable'?1:0}))};
      const rest=(1-pick.p)/(question.options.length-1);
      return {id:question.id,selected:pick.id,probabilities:question.options.map(option=>({id:option.id,p:option.id===pick.id?pick.p:rest}))};
     })}),finish:'stop',refusal:''};
    }else if(ask.stage==='classification'){
     // One ask at the ordinary section budget, never retried, with the frozen target and request.
     classificationAsks++;const script=classificationScript[classificationAsks-1];assert(script,'unscripted classification ask');
     assert.equal(ask.ask,1);assert.equal(ask.maxTokens,6000);assert.equal(ask.thinking,false);assert.equal(ask.questions,'');
     assert(ask.input.includes('\nFROZEN TARGET\nscreen\n'));assert(ask.input.includes('draw')||ask.input.includes('sketch'));
     assert(ask.input.includes('Classification { classification: whole|part|none; reason: string }'),'the classification prompt lost its declared reply');
     if(script.error)reply={id:request.id,ok:false,error:{code:'PROVIDER_HTTP',message:'Injected operational failure'}};
     else reply.value={content:script.content,finish:'stop',refusal:script.refusal||''};
    }else{
     dispatches++;assert.equal(ask.ask,dispatches);assert.equal(ask.maxTokens,6000);
     if(dispatches===1)reply={id:request.id,ok:false,error:{code:'PROVIDER_HTTP',message:'Injected operational failure'}};
     else reply.value={content:'ok',finish:'stop',refusal:''};
    }
   }else throw Error('Unexpected mechanism '+request.module+'/'+request.function);
   context.reply=reply;vm.runInContext('dealCapabilities.deliver([reply])',context);
  }
  if(vm.runInContext('finished',context)){
   assert.equal(vm.runInContext('failure',context),null);assert.equal(dispatches,2);assert.equal(planningDispatches,10);assert(ids>=4,'the host issues every construction identity');
   assert.equal(reviews,reviewScript.length,'every review scenario dispatched once');assert.equal(hostQuestions,hostScript.length);assert.equal(replans,10,'only an explicit option or free text answer replans');
   assert.equal(requirementReviews,28,'every independent requirement review dispatched once');
   assert.equal(classificationAsks,classificationScript.length,'every classification scenario asked exactly once');assert.equal(alignments,alignmentScript.length,'every alignment batch dispatched once');
   assert.equal(selectionAsks,selectScript.length,'every selection batch dispatched exactly once');
   console.log('construction contracts: schemas, selection batches with an unusable first batch, ordered alignment rounds, atomic revisions, charged dispatch limits, the events question, human question review and repair admission passed');return;
  }
 }
 throw Error('Contract checks did not settle');
})().catch(error=>{console.error(error);process.exitCode=1;});
