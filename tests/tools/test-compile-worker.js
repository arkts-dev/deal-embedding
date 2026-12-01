#!/usr/bin/env node
'use strict';
// Opt-in real compiler equivalence check. Run after composer/catalogue preparation under the build lock.
const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert'),crypto=require('crypto');
const root=process.cwd(),work=path.join(root,'build/compiler-worker/equivalence'),stage=path.join(work,'stage'),output=path.join(work,'composed-executable');
const classpath=path.join(root,'build/v08-cutover/generation-entry/classes')+':'+path.join(root,'build/embedding-library/classes');
const fixtures=[path.join(root,'build/v08-cutover/catalogue-runtime/lists'),path.join(root,'build/v08-cutover/catalogue-runtime/local-timers')];
let worker;
function compile(env){
 fs.rmSync(output,{recursive:true,force:true});
 const args=[root,stage,'screen',path.join(stage,'metadata.json'),'false'];
 const command=env?['python3',['tests/tools/compile-worker-client.py','120',...args]]:['java',['-Ddeal.home='+path.join(root,'dependencies/deal'),'-cp',classpath,'CompileComposer',...args]];
 return cp.spawnSync(...command,{env:env||process.env,encoding:'utf8',timeout:125000});
}
function snapshot(){
 const hashes={};
 function visit(dir){for(const name of fs.readdirSync(dir).sort()){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())visit(file);else hashes[path.relative(output,file)]=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}}
 visit(output);return hashes;
}
(async()=>{
 fs.mkdirSync(work,{recursive:true});worker=await require('./fixtures/compile-worker.js')(classpath);
 const expected=new Map();
 // Alternate distinct source graphs and a failed UI parse in the same worker. Every invocation gets
 // an empty output tree. Compare every emitted byte, including admission, maps and checkpoint schema.
 for(const source of [...fixtures,...fixtures]){
  fs.rmSync(stage,{recursive:true,force:true});fs.cpSync(source,stage,{recursive:true});
  if(!expected.has(source)){
   const fresh=compile();assert.equal(fresh.status,0,fresh.stderr);expected.set(source,snapshot());
  }
  let result=compile(worker.env());assert.equal(result.status,0,result.stderr);assert.deepEqual(snapshot(),expected.get(source));
  const ui=fs.readFileSync(path.join(stage,'experience.dealui'),'utf8');fs.writeFileSync(path.join(stage,'experience.dealui'),'this is not a view {');
  result=compile(worker.env());assert.notEqual(result.status,0);assert(result.stderr.length>0);
  fs.writeFileSync(path.join(stage,'experience.dealui'),ui);
  result=compile(worker.env());assert.equal(result.status,0,result.stderr);assert.deepEqual(snapshot(),expected.get(source));
 }
 console.log('compiler worker: alternating apps and post-rejection recompiles match fresh JVM output byte-for-byte');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
 if(worker)assert.equal(await worker.close(),0);
}).catch(error=>{console.error(error);process.exitCode=1;});
