#!/usr/bin/env node
'use strict';
// Execute the actual compiled live-need countdown, not the printer's numeric spelling.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]),sources={};
(function walk(dir){for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())walk(file);else if(name.endsWith('.js'))sources[path.relative(base,file)]=fs.readFileSync(file,'utf8');}})(base);
const context=vm.createContext({sources});
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js','utf8'),context);
vm.runInContext(`const factories=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,new Function('require','module','exports','process','console',source)]));
const {entry:app}=dealLoad(factories,'experience.js');
globalThis.check=()=>{
 let state=app.initialState.$f();
 const result=[state.f_parts_remaining,state.f_parts_duration_focus,state.f_parts_duration_focus_ready,state.f_parts_remaining_focus];
 state.f_parts_elapsed_focus=250;
 state=app.recompute.$f(state);
 result.push(state.f_parts_remaining_focus);
 return result;
};`,context);
assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('check()',context))),[1,1000,true,1000,750],'one live second must convert to 1000ms and 250ms elapsed must leave 750ms');
console.log('live-need countdown runtime: 1 second -> 1000ms; 250ms elapsed -> 750ms remaining passed');
