'use strict';
// One long-lived syntax-mechanism process for a harness that issues thousands of calls. It is the same
// mechanism entry, one request per line. Each transport owns a bounded compiler-artifact Session;
// reset() begins another generation scope, changed declaration contents replace the Session, and close
// releases it. No admission/assertion verdict is cached. Ordering and failures remain mechanism-owned.
const cp=require('child_process');
module.exports=function openTransport(classpath,className){
 // A loaded gate host can stall a single mechanism call for tens of seconds; retain a finite per-call
 // bound that still catches a hung process without turning host contention into a transport failure.
 const callTimeout=process.env.DEAL_SYNTAX_TIMEOUT_MS===undefined?120000:Number(process.env.DEAL_SYNTAX_TIMEOUT_MS);
 if(!Number.isSafeInteger(callTimeout)||callTimeout<=0)throw Error('Invalid diagnostic syntax timeout');
 const child=cp.spawn('java',['-cp',classpath,className||'FragmentMechanisms','serve'],{stdio:['pipe','pipe','inherit']});
 let text='',waiter=null,closed=false,exitCode=null,reset=true;
 const cleanup=()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');};
 process.once('exit',cleanup);
 child.once('close',()=>process.removeListener('exit',cleanup));
 // A terminal stream or process event fails the call in flight and refuses every later one, so a broken
 // transport reports a failure instead of waiting for a reply that cannot arrive.
 const stop=error=>{
  closed=true;
  if(!waiter)return;
  const settle=waiter;waiter=null;settle.reject(error);
 };
 child.stdout.setEncoding('utf8');
 child.stdout.on('error',stop);
 child.stdin.on('error',stop);
 child.on('error',stop);
 child.on('exit',code=>{exitCode=code;});
 // `close` follows the last reply byte, so a reply written just before the process ended still counts.
 child.on('close',code=>stop(Error('Syntax transport closed before replying (exit '+code+')')));
 child.stdout.on('data',chunk=>{
  text+=chunk;
  for(;;){
   const end=text.indexOf('\n');
   if(end<0)return;
   const line=text.slice(0,end);text=text.slice(end+1);
   if(!waiter)return stop(Error('Unsolicited syntax transport reply: '+line));
   const settle=waiter;waiter=null;
   let reply;
   try{reply=JSON.parse(line);}catch(error){settle.reject(Error('Malformed syntax transport reply: '+line));continue;}
   if(reply&&reply.ok===true&&typeof reply.value==='string')settle.resolve(reply.value);
   else {
    const error=Error(reply&&typeof reply.error==='string'?reply.error:'Syntax transport reply without a value');
    // Only an explicit source diagnostic is repair evidence; framework faults are not source failures.
    error.responsibility=reply&&reply.fault==='source'?'source':reply&&reply.fault==='framework'?'framework':undefined;
    error.syntaxDiagnostic=error.responsibility==='source';
    // Malformed/unclassified replies are transport failures, never typed mechanism decisions.
    error.mechanismReply=error.responsibility!==undefined;
    settle.reject(error);
   }
  }
 });
 return {
  reset(){
   if(closed||waiter)throw Error('Cannot reset an active or closed syntax transport');
   reset=true;
  },
  invoke(functionName,input,modules={}){
   const started=Date.now();
   return new Promise((resolve,reject)=>{
    if(closed)return reject(Error('Syntax transport closed (exit '+exitCode+')'));
    if(waiter)return reject(Error('Syntax transport admits one call at a time'));
    const timer=setTimeout(()=>{const error=Error('Syntax transport call timed out: '+functionName);stop(error);child.kill('SIGKILL');},callTimeout);
    waiter={resolve:value=>{clearTimeout(timer);if(process.env.DEAL_SYNTAX_TIMING)console.error('syntax '+functionName+' bytes='+input.length+' ms='+(Date.now()-started));resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}};
    try{child.stdin.write(JSON.stringify({function:functionName,input,modules,reset})+'\n');reset=false;}
    catch(error){const settle=waiter;waiter=null;settle.reject(error);}
   });
  },
  // Ends the request stream and answers with the exit status the old one-process-per-call entry asserted.
  close(){
   // `exit` may already have fired (even by a signal, where its code is null), so the child's own
   // status fields decide whether waiting for another exit event could still settle this promise.
   if(closed||child.exitCode!==null||child.signalCode!==null)return Promise.resolve(child.exitCode);
   return new Promise(resolve=>{const timer=setTimeout(()=>child.kill('SIGKILL'),3000);child.once('exit',code=>{clearTimeout(timer);exitCode=code;resolve(code);});child.stdin.end();});
  },
 };
};
