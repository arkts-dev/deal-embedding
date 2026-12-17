"use strict";
let generationDone = false, generationResult = null, generationError = null;
globalThis.runGeneration = function(factories, input) {
  // Every host declaration uses the production compiler's ABI inventory.
  globalThis.protocolDeclarations = {...protocolDeclarations, ...generationDeclarations};
  const {rt, entry} = dealLoad(factories, 'generation.js');
  globalThis.protocolUi = dealLoad(factories, 'ui/core.js').entry;
  input.context = protocolRecord('@$external/embedding/GenerationContext',input.context);
  input.capabilities = protocolRecord('[@$external/embedding/CapabilityContract]',input.capabilities);
  entry.generate.$f(entry['GenerationInput$new'](input)).then(value => {
    generationResult = protocolPlain(value); generationDone = true;
  }).catch(error => {
    // The compiled policy classifies a cancelled question by its DEAL error name; the adapter maps that
    // classification and leaves every other compiled failure a generation failure.
    generationError = {code:error.code || (error.name === 'CANCELLED' ? 'CANCELLED' : 'GENERATION_FAILED'),message:error.message || String(error)};
    generationDone = true;
  });
  return '';
};
globalThis.generationSnapshot = () => JSON.stringify({done:generationDone,result:generationResult,error:generationError});
// The compiled accepted-source-replacement route for a live Session: the host supplies the accepted
// replacement pair, the live store supplies its latest authoritative record and both pairs supply their
// compiled state roles. Copy, compatibility, the revision-bound atomic edit and the candidate check with
// the copied record all run in compiled DEAL; this adapter only transports the answer.
let refinementDone = false, refinementResult = null, refinementError = null;
globalThis.runRefinement = function(factories, input) {
  globalThis.protocolDeclarations = {...protocolDeclarations, ...generationDeclarations};
  const {rt, entry} = dealLoad(factories, 'generation.js');
  refinementDone = false; refinementResult = null; refinementError = null;
  const result = input.context && input.context.length > 0 ? entry.refineSourceWithContext.$f(input.target,input.accepted,input.acceptedUi,input.deal,input.dealui,input.metadata,input.before,input.after,input.record,input.requirements||"",input.coverage||"",input.context) : entry.refineSource.$f(input.target,input.accepted,input.acceptedUi,input.deal,input.dealui,input.metadata,input.before,input.after,input.record,input.requirements||"",input.coverage||"");
  result.then(value => {
    refinementResult = protocolPlain(value); refinementDone = true;
  }).catch(error => {
    refinementError = {code:error.code || 'GENERATION_FAILED',message:error.message || String(error)};
    refinementDone = true;
  });
  return '';
};
globalThis.refinementSnapshot = () => JSON.stringify({done:refinementDone,result:refinementResult,error:refinementError});
