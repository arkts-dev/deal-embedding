'use strict';
// Supply the dependencies the upstream synthetic-host runner does not load. Its original lifecycle
// assertions run unmodified, using embedding's real admission verdict and issued pack projections.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'../../..');
let contract;
if(process.env.DEAL_UI_TEST_PACK){
  // Reuse the production projection functions for the exact upstream synthetic pack. The only
  // synthetic input is its authored vocabulary, never a validator stub or a widened real pack.
  const script=`import importlib.util,json,pathlib,sys
spec=importlib.util.spec_from_file_location('pack', 'tools/pack-conformance.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
pack=module.parse_pack(pathlib.Path(sys.argv[1]).read_text());pack['version']=pack['version'] or '1'
print(json.dumps({'target':'screen','declarations':module.declaration_projection(pack),
'constraints':module.constraint_projection(pack,{'constraints':[]}),
'card':{'components':sorted(pack['components']),'events':[],'limits':{'pictures':0,'shapesPerPicture':0,'motions':0,'nativeTimers':0}}}))`;
  contract=JSON.parse(require('child_process').execFileSync('python3',['-c',script,process.env.DEAL_UI_TEST_PACK],{cwd:root,encoding:'utf8'}));
}else contract=require('./renderer-contract.js')('screen');
const seal=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(seal);Object.freeze(value);}return value;};
Object.defineProperty(globalThis,'rendererContract',{
  value:seal(contract),writable:false,configurable:false
});
vm.runInThisContext(fs.readFileSync(path.join(root,'android/assets/embedding/bindings/renderer-admission.js'),'utf8'));
