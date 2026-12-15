"use strict";
// The compiled state roles of one accepted pair (docs/spec-v0.9.md#source-edits): the class its persistence
// role declares and, per field, the compiled descriptors that make up its exact resolved type. The
// authoritative set is the pair's own projection - the role's `bridgePersistedState` of the issued
// initial state - so the identity a refinement copies by is the compiler's emitted record key and the
// type it compares is the resolved one. A derived or runtime field is not in that projection and is never
// copied; the copy policy reads it on neither side. A live refinement therefore reads both sides from
// these compiler facts, never from a field table a caller supplies.
globalThis.dealStateRoles = function(factories, entryId, appModule) {
  const loaded = dealLoad(factories, entryId, appModule);
  const declared = globalThis.dealDeclaredState(loaded.app, loaded.checkpointSchema);
  if (declared === null) throw Error('PERSISTENCE_ROLES: the pair issues no compiled state declaration');
  const plan = Object.hasOwn(loaded.checkpointSchema.classes, declared) ? loaded.checkpointSchema.classes[declared] : null;
  if (plan === null) throw Error('PERSISTENCE_SCHEMA: the declared state class has no compiled plan');
  const projection = loaded.app.bridgePersistedState.$f(loaded.entry.bridgeInitialState.$f());
  const fields = [];
  for (const key of loaded.rt.objectKeys(projection)) {
    let type = '';
    for (const field of plan) if (field.name === String(key)) type = field.descriptor;
    if (type === '') throw Error('PERSISTENCE_SCHEMA: an authoritative field has no compiled declaration: ' + key);
    fields[fields.length] = {owner: declared, name: String(key), type: type, role: 'authoritative', key: String(key)};
  }
  return JSON.stringify(fields);
};
