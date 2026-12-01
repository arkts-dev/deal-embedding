'use strict';
// One JVM per harness, owned/reaped by that harness. Artifact validation remains in compile-pair.py.
const cp=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
module.exports=async function openCompiler(classpath){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'deal-compiler-')),socket=path.join(directory,'worker.sock');
 const child=cp.spawn('java',['-Ddeal.home='+path.resolve(process.env.DEAL_ROOT||'dependencies/deal'),'-cp',classpath,'CompileWorker',socket],{stdio:['pipe','pipe','inherit']});
 let dead=false;
 child.stdin.on('error',()=>{}); // process close/request failure reports a broken owner pipe
 const cleanup=()=>{if(!dead)child.kill('SIGKILL');fs.rmSync(directory,{recursive:true,force:true});};
 process.once('exit',cleanup);
 const exited=new Promise(resolve=>child.once('close',code=>{dead=true;process.removeListener('exit',cleanup);fs.rmSync(directory,{recursive:true,force:true});resolve(code);}));
 try {
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Compiler worker startup timed out'));},15000);
   let text='';
   const fail=error=>{clearTimeout(timer);reject(error);};
   child.once('error',fail);
   child.once('close',code=>fail(Error('Compiler worker exited during startup: '+code)));
   child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{
    text+=chunk;
    if(text==='READY\n'){clearTimeout(timer);resolve();}
    else if(text.includes('\n'))fail(Error('Unexpected compiler startup output: '+text));
   });
  });
 } catch(error){cleanup();await exited;throw error;}
 return {
  env(){if(dead)throw Error('Compiler worker is closed');return {...process.env,DEAL_TEST_COMPILER_SOCKET:socket,DEAL_TEST_COMPILER_PID:String(child.pid)};},
  async close(){if(!dead)child.stdin.end();const timer=setTimeout(()=>child.kill('SIGKILL'),3000);try{return await exited;}finally{clearTimeout(timer);}},
 };
};
