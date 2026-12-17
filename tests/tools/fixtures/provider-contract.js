'use strict';
// One declared provider contract shared by the cutover harness, which compiles the declaration it
// implies, and the emitted-runtime item, which serves the same contract through the sandbox
// capability bridge. The declaration text mirrors the production host (CapabilityBindings.declaration).
const typeName = type => type.kind === 'record' ? 'Record<string, unknown>' : type.kind === 'array' ? typeName(type.element) + '[]' : type.kind;
const declaration = contract => contract.functions
  .map(fn => 'export function ' + fn.name + '(' + fn.parameters.map((parameter, index) => 'arg' + index + ': ' + typeName(parameter.type)).join(', ') + '): Promise<' + typeName(fn.result) + '>;')
  .join('\n');
const providerContract = {
  module: 'host/probe',
  description: 'Explicit fixture read',
  version: 1,
  functions: [{name: 'read', description: 'Return fixture value', parameters: [],
               result: {kind: 'number', fields: [], element: null, maximum: 0, minimumNumber: -1000, maximumNumber: 1000}}],
};
// A disclosed text-generation capability: text produced from an editable prompt and an explicit word
// count. The prompt bound is the specification's 2000 UTF-16 units and the word count is 1-300, so the
// issued 80-word request is inside the frozen parameter. The host classifies this call as a read: it
// returns text from a prompt and changes no disclosed state, so the module grant and the owner's consent
// authorize it without a confirmation of a write.
const textContract = {
  module: 'host/text',
  description: 'Runtime text generation',
  version: 1,
  functions: [{name: 'generate', description: 'Generate text for a prompt',
               parameters: [
                 {name: 'prompt', type: {kind: 'string', fields: [], element: null, maximum: 2000, minimumNumber: 0, maximumNumber: 0}},
                 {name: 'words', type: {kind: 'number', fields: [], element: null, maximum: 0, minimumNumber: 1, maximumNumber: 300}}],
               result: {kind: 'string', fields: [], element: null, maximum: 8192, minimumNumber: 0, maximumNumber: 0}}],
};
// The composed-operations fixture contract: the module the composer's own fixtures bind their plan actions
// to, written as the declaration `tests/tools/fixtures/providers/facts.d.deal` states. A composed effect
// performs the provider call itself, so the emitted import must resolve through this checked contract.
const numberDomain = {kind: 'number', fields: [], element: null, maximum: 0, minimumNumber: -1.7976931348623157e308, maximumNumber: 1.7976931348623157e308};
const textDomain = maximum => ({kind: 'string', fields: [], element: null, maximum: maximum, minimumNumber: 0, maximumNumber: 0});
const factsContract = {
  module: 'demo/facts',
  description: 'Test record',
  version: 1,
  functions: [
    {name: 'write', description: 'Record the constructed value', parameters: [{name: 'value', type: numberDomain}], result: numberDomain},
    {name: 'writeText', description: 'Record a constructed label', parameters: [{name: 'label', type: textDomain(8192)}], result: textDomain(8192)},
    {name: 'writeShort', description: 'Record a bounded label', parameters: [{name: 'label', type: textDomain(64)}], result: textDomain(8192)},
    {name: 'writeBounded', description: 'Record a bounded rate', parameters: [{name: 'value', type: {kind: 'number', fields: [], element: null, maximum: 0, minimumNumber: 0, maximumNumber: 100}}], result: numberDomain},
  ],
};
// A structured catalogue reply and a whole-basket quote over a state-built basket text. Both are read
// capabilities: a list returns nested records and a quote returns a structured record, so the emitted
// effect preserves full replies instead of substituting scalars.
const stringDomain = maximum => ({kind: 'string', fields: [], element: null, maximum: maximum, minimumNumber: 0, maximumNumber: 0});
const catalogueRowFields = [
  {name: 'id', type: stringDomain(64), optional: false},
  {name: 'cents', type: numberDomain, optional: false},
];
const catalogueContract = {
  module: 'host/catalogue',
  description: 'Fixture catalogue and whole-basket quote',
  version: 1,
  functions: [
    {name: 'list', description: 'List catalogue rows as structured records', parameters: [],
     result: {kind: 'array', fields: [], element: {kind: 'record', fields: catalogueRowFields, element: null, maximum: 0, minimumNumber: 0, maximumNumber: 0}, maximum: 32, minimumNumber: 0, maximumNumber: 0}},
    {name: 'quote', description: 'Quote the whole basket text', parameters: [{name: 'items', type: stringDomain(8192)}],
     result: {kind: 'record', fields: [{name: 'cents', type: numberDomain, optional: false}], element: null, maximum: 0, minimumNumber: 0, maximumNumber: 0}},
  ],
};
const stringType = maximum => ({kind: 'string', fields: [], element: null, maximum: maximum, minimumNumber: 0, maximumNumber: 0});
const journeyTravel = {module:'host/trip',description:'Simulated vehicle travel',version:1,functions:[{name:'estimate',description:'Estimate travel minutes',parameters:[{name:'distanceKm',type:{kind:'number',fields:[],element:null,maximum:0,minimumNumber:1,maximumNumber:1000}}],result:{kind:'number',fields:[],element:null,maximum:0,minimumNumber:0,maximumNumber:2005}}]};
const pizzaRow={kind:'record',fields:[{name:'id',type:stringType(64),optional:false},{name:'cents',type:numberDomain,optional:false},{name:'vegan',type:{kind:'boolean',fields:[],element:null,maximum:0,minimumNumber:0,maximumNumber:0},optional:false}],element:null,maximum:0,minimumNumber:0,maximumNumber:0};
const windowRow={kind:'record',fields:[{name:'id',type:stringType(64),optional:false},{name:'from',type:stringType(32),optional:false},{name:'until',type:stringType(32),optional:false},{name:'meetsRequirement',type:{kind:'boolean',fields:[],element:null,maximum:0,minimumNumber:0,maximumNumber:0},optional:false},{name:'deliveryCents',type:numberDomain,optional:false}],element:null,maximum:0,minimumNumber:0,maximumNumber:0};
const journeyFood = {module:'host/pizza',description:'Fixture pizza menu and delivery',version:1,functions:[
 {name:'menu',description:'List menu rows',parameters:[],result:{kind:'array',fields:[],element:pizzaRow,maximum:32,minimumNumber:0,maximumNumber:0}},
 {name:'delivery',description:'List delivery windows',parameters:[{name:'requiredBy',type:stringType(8192)}],result:{kind:'array',fields:[],element:windowRow,maximum:8,minimumNumber:0,maximumNumber:0}}]};
const equipmentRow={kind:'record',fields:[{name:'id',type:stringType(64),optional:false},{name:'cents',type:numberDomain,optional:false},{name:'available',type:numberDomain,optional:false}],element:null,maximum:0,minimumNumber:0,maximumNumber:0};
const quoteRow={kind:'record',fields:[{name:'cents',type:numberDomain,optional:false},{name:'depositCents',type:numberDomain,optional:false},{name:'available',type:{kind:'boolean',fields:[],element:null,maximum:0,minimumNumber:0,maximumNumber:0},optional:false}],element:null,maximum:0,minimumNumber:0,maximumNumber:0};
const journeyEquipment = {module:'host/rental',description:'Fixture rental catalogue and quotes',version:1,functions:[
 {name:'equipment',description:'List rental equipment',parameters:[{name:'from',type:stringType(8192)},{name:'until',type:stringType(8192)}],result:{kind:'array',fields:[],element:equipmentRow,maximum:32,minimumNumber:0,maximumNumber:0}},
 {name:'quote',description:'Quote a whole basket',parameters:[{name:'items',type:stringType(8192)},{name:'from',type:stringType(8192)},{name:'until',type:stringType(8192)}],result:quoteRow}]};
const journeyContracts={departure:journeyTravel,food:journeyFood,equipment:journeyEquipment};
module.exports = {providerContract, textContract, factsContract, catalogueContract, journeyContracts, declaration};
