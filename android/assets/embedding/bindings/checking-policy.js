"use strict";
// Transport for the same compiled policy used by construction; never inference.
globalThis.startCheckingPolicy = function(factories, source, candidateId = null, composition = "") {
  globalThis.protocolDeclarations = {...protocolDeclarations,...generationDeclarations};
  const {entry} = dealLoad(factories,'isolated-check.js');
  let done=false,result=null,error=null;
  globalThis.checkingPolicySnapshot=()=>JSON.stringify({done,result,error});
  // A supplied or saved source carries its persisted optional reproducible composition when one is
  // available; without it admission runs its import and pack checks only.
  const operation=candidateId === null ? entry.run.$f(source.deal,source.dealui,composition||"",false,"") : entry.prepare.$f(candidateId);
  operation.then(value=>{result=protocolPlain(value);done=true;}).catch(value=>{error={code:value.code||'CHECK_FAILED',message:value.message||String(value)};done=true;});
  return '';
};
