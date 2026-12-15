#!/usr/bin/env node
'use strict';
// The one normalizer over the declared Event field domain (docs/spec-v0.9.md#observation: time/elapsed are
// decimal millisecond strings, durationMs is finite and nonnegative, version/sequence/bytes are
// nonnegative integral). This item drives the packaged logging bundle through the shipped sandbox, the
// same way the sink does, and pins the sink's own admission from production source: every emitted event
// defaults to version 0, no -1 survives, and a record the normalizer refuses becomes recording loss
// instead of an event. Recording loss never changes an application outcome.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const assets = path.resolve('build/embedding-library/aar/assets/logging');
const sources = {};
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (fs.statSync(file).isDirectory()) walk(file);
    else if (name.endsWith('.js')) sources[path.relative(assets, file)] = fs.readFileSync(file, 'utf8');
  }
})(assets);
const context = vm.createContext({ sources });
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/sandbox.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('android/assets/embedding/bindings/logging-session.js', 'utf8'), context);
vm.runInContext(`
  const factories = Object.fromEntries(Object.entries(sources).map(([id, source]) => [id, new Function('require','module','exports','process','console', source)]));
  initializeLogger(factories);
  // The sink submits a JSON object literal; these helpers rebuild the same table inside the isolate so
  // the class constructor receives the value it receives in production.
  globalThis.admit = json => normalizeLog(JSON.parse(json));
  globalThis.admitValue = (json, field, raw) => { const value = JSON.parse(json); value[field] = raw; return normalizeLog(value); };
`, context);

// The shape the sink submits: a production event with a message, an operation and no publication version.
const event = {
  trace: 'run', span: 'span', parent: '', stage: 'action', outcome: 'completed', code: '',
  candidate: 'candidate', workspace: 'experience', session: 'session', operation: 'operation',
  target: 'Budget', durationMs: 12, version: 0, sequence: 3, time: '1700000000000', elapsed: '12345',
  capture: false, artifact: '', bytes: 0,
};
function normalized(value) {
  context.submitted = JSON.stringify(value);
  return JSON.parse(vm.runInContext('admit(submitted)', context));
}
function normalizedValue(field, raw) {
  context.submitted = JSON.stringify(event); context.submittedField = field; context.submittedValue = raw;
  return JSON.parse(vm.runInContext('admitValue(submitted, submittedField, submittedValue)', context));
}
function refused(field, change) {
  const record = normalized(Object.assign({}, event, change));
  assert.equal(record.rejected, field, 'the normalizer must classify the offending field: ' + JSON.stringify(change));
  assert.equal(record.schema, undefined, 'a refused record is recording loss, never an event: ' + JSON.stringify(change));
}
function refusedValue(field, raw) {
  const record = normalizedValue(field, raw);
  assert.equal(record.rejected, field, 'the normalizer must refuse the offending field value: ' + String(raw));
  assert.equal(record.schema, undefined, 'a refused record is recording loss, never an event: ' + String(raw));
}

// Every admitted event satisfies the public Event field domain, including a version when none was published.
const admitted = normalized(event);
assert.equal(admitted.schema, 1, 'the admitted record keeps its schema version');
assert.equal(admitted.version, 0, 'an event with no publication version is version 0, never -1');
assert.equal(admitted.sequence, 3, 'the admitted sequence is the submitted integral sequence');
assert.equal(admitted.durationMs, 12, 'the admitted duration is the submitted finite nonnegative duration');
assert.match(admitted.time, /^[0-9]+$/, 'the stored time is a decimal millisecond string');
assert.match(admitted.elapsed, /^[0-9]+$/, 'the stored elapsed is a decimal millisecond string');
assert.ok(Number.isInteger(admitted.version) && admitted.version >= 0, 'the stored version is nonnegative integral');
assert.ok(Number.isInteger(admitted.sequence) && admitted.sequence >= 0, 'the stored sequence is nonnegative integral');
assert.ok(Number.isInteger(admitted.bytes) && admitted.bytes >= 0, 'the stored bytes are nonnegative integral');
assert.ok(Number.isFinite(admitted.durationMs) && admitted.durationMs >= 0, 'the stored durationMs is finite and nonnegative');

// A produced or published snapshot keeps the Session version it correlates with.
assert.equal(normalized(Object.assign({}, event, { stage: 'snapshot', outcome: 'published', version: 7 })).version, 7,
  'a published snapshot event keeps its produced version');
assert.equal(normalized(Object.assign({}, event, { durationMs: 0, sequence: 0, bytes: 0 })).schema, 1,
  'the zero boundary of every integral field is admitted');

// The adversarial record the review reported: every field domain at once, named before any event exists.
const adversarial = Object.assign({}, event,
  { version: -1, sequence: -3, bytes: -1, time: 'not-a-millisecond', elapsed: '-2' });
assert.equal(normalized(adversarial).rejected, 'time', 'a non-millisecond time is refused, not stored');
// Each field's own out-of-domain value is refused by name.
refused('version', { version: -1 });
refused('version', { version: 1.5 });
refusedValue('version', Infinity);
refused('sequence', { sequence: -3 });
refused('sequence', { sequence: 2.5 });
refused('bytes', { bytes: -1 });
refused('bytes', { bytes: 0.5 });
refused('time', { time: 'not-a-millisecond' });
refused('time', { time: '1.5' });
refused('time', { time: '' });
refused('time', { time: '1700000000000ms' });
refused('elapsed', { elapsed: '-2' });
refused('elapsed', { elapsed: '12 ms' });
refused('durationMs', { durationMs: -1 });
refusedValue('durationMs', NaN);
refusedValue('durationMs', Infinity);
refusedValue('durationMs', -Infinity);

// The sink's own admission, pinned from production source: the default version, the dropped-record
// event and the recording-loss classification of a refused record.
const flat = fs.readFileSync('android/src/bindings/EmbeddingLog.kt', 'utf8').replace(/\s+/g, '');
assert.ok(flat.includes('version:Int=0,parentOperation'), 'every event defaults to version 0');
assert.equal(flat.includes('version:Int=-1'), false, 'no event may default to version -1');
assert.equal(flat.includes('put("version",-1)'), false, 'no stored record may carry version -1');
assert.ok(flat.includes('.put("target","").put("durationMs",0).put("version",0)'), 'the dropped-record event carries version 0');
assert.ok(flat.includes('fault("EVENT_INVALID",1)'), 'a record the normalizer refuses is recording loss, appended as no event');
assert.equal(flat.includes('durationMs.coerceIn('), false, 'the sink rewrites no field the normalizer decides');
assert.ok(flat.includes('valrejected=normalized.optString("rejected")'), 'the sink decides the refusal from the one normalizer');
assert.ok(0 <= flat.indexOf('fault("EVENT_INVALID",1)') && flat.indexOf('fault("EVENT_INVALID",1)') < flat.indexOf('file.appendText('), 'the refusal returns before any event is appended');
console.log('logging admission: every event is version 0 without a publication version and the one normalizer refuses ' +
  'an out-of-domain time/elapsed/durationMs/version/sequence/bytes record as recording loss');
