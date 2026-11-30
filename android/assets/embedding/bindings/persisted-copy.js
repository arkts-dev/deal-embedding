"use strict";
// Copied authoritative state (spec v0.8 "Source edits" / "Live refinement"). One implementation of the
// copy the refinement hands both the checking isolate and the replacement's own live store, so the tree
// an accepted refinement validates is the tree it mounts.
//
// The record is a JSON object of emitted record key to encoded value: a finite number, string, boolean or
// null is its own encoding, an array is an array of encoded members, and a record is an object whose
// members are encoded. The values JSON cannot carry - absence, a nonfinite number and a signed zero - are
// tagged objects under the one `$deal` key, and a stored object that itself owns that key is escaped as a
// `record` tag, so a stored value can never be read as an encoding.
//
// A copied value carries no DEAL type. It is rebuilt under the descriptor the replacement's compiled
// declaration resolves for the copied field and re-enters through the checkpoint codec, so a list keeps
// its element descriptor, a class its nominal identity and a record its key type; the compiled restore
// then admits the value it was handed instead of refusing a bare carrier. A value the declaration does not
// admit - including absence under a declaration that does not admit it - stays a located rejection.
globalThis.dealTypedCopied = function(rt, codec, classes, digest, descriptor, value) {
  let identity = 0;
  function record(type, member) {
    if (typeof member !== 'object' || Array.isArray(member)) throw Error('a record is expected for ' + type);
    const id = identity++, element = type === 'record[string]' ? 'string' : 'unknown', entries = [];
    for (const name of Object.keys(member)) entries[entries.length] = [name, wire(element, member[name])];
    // The codec reads a record in the issued key order, so the rebuilt entries keep it.
    const order = rt.objectKeys(new Map(entries.map(pair => [pair[0], null])));
    entries.sort((left, right) => order.indexOf(left[0]) - order.indexOf(right[0]));
    return ['record', id, type, entries];
  }
  // The record's encoded value as the JavaScript value it was taken from. Absence is a value, not a
  // missing field: a declared `undefined` must re-enter the codec as its own `['undefined']` tag, never
  // as null and never as a dropped key.
  function decoded(node) {
    if (node === null || typeof node === 'number' || typeof node === 'string' || typeof node === 'boolean') return node;
    if (Array.isArray(node)) { const items = []; for (const item of node) items[items.length] = decoded(item); return items; }
    if (typeof node !== 'object') throw Error('unsupported copied value');
    if (!Object.hasOwn(node, '$deal')) {
      const plain = Object.create(null);
      for (const key of Object.keys(node)) plain[key] = decoded(node[key]);
      return plain;
    }
    if (node.$deal === 'record') {
      if (!Array.isArray(node.fields)) throw Error('a tagged record copy has no fields');
      const plain = Object.create(null);
      for (const pair of node.fields) {
        if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string') throw Error('a tagged record copy has an invalid field');
        plain[pair[0]] = decoded(pair[1]);
      }
      return plain;
    }
    if (Object.keys(node).length !== 1) throw Error('a tagged copied value has extra fields');
    if (node.$deal === 'undefined') return undefined;
    if (node.$deal === 'nan') return NaN;
    if (node.$deal === 'positiveInfinity') return Infinity;
    if (node.$deal === 'negativeInfinity') return -Infinity;
    if (node.$deal === 'negativeZero') return -0;
    throw Error('unknown copied value tag ' + node.$deal);
  }
  function wire(type, member) {
    // Nullability is the descriptor's: `?T` admits null, `!T` and `?!T` admit absence, and `?T` does
    // not. Substituting one nil for the other copies a value the user never held.
    let inner = type, admitsNull = false, admitsUndefined = false;
    if (inner.charAt(0) === '?') {
      admitsNull = true; inner = inner.slice(1);
      if (inner.charAt(0) === '!') { admitsUndefined = true; inner = inner.slice(1); }
    } else if (inner.charAt(0) === '!') {
      admitsUndefined = true; inner = inner.slice(1);
    }
    if (member === null) {
      if (admitsNull || inner === 'null') return ['null'];
      throw Error('null is not a ' + type);
    }
    if (member === undefined) {
      if (admitsUndefined || inner === 'unknown' || inner === 'undefined' || inner === 'void') return ['undefined'];
      throw Error('undefined is not a ' + type);
    }
    if (inner.charAt(0) === '[' && inner.charAt(inner.length - 1) === ']') {
      const element = inner.slice(1, -1);
      if (!Array.isArray(member)) throw Error('a list is expected for ' + type);
      return ['array', identity++, element, member.map(item => wire(element, item))];
    }
    if (inner.charAt(0) === '@') {
      const plan = Object.hasOwn(classes, inner) ? classes[inner] : null;
      if (plan === null) throw Error('no compiled declaration for ' + inner);
      if (typeof member !== 'object' || Array.isArray(member)) throw Error('an instance of ' + inner + ' is expected');
      // A composite identity is claimed before its members, the order the codec reads the wire in.
      const id = identity++, entries = [];
      for (const field of plan) { if (Object.hasOwn(member, field.name)) entries[entries.length] = [field.name, wire(field.descriptor, member[field.name])]; }
      for (const name of Object.keys(member)) {
        let issued = false;
        for (const field of plan) { if (field.name === name) issued = true; }
        if (!issued) throw Error('undeclared field ' + name + ' of ' + inner);
      }
      return ['class', id, inner, entries];
    }
    if (inner === 'record' || inner === 'record[string]') return record(inner, member);
    if (inner === 'unknown') {
      if (Array.isArray(member)) return ['array', identity++, 'unknown', member.map(item => wire('unknown', item))];
      if (typeof member === 'object') return record('record', member);
      return wire(typeof member, member);
    }
    if (inner === 'number') {
      if (typeof member !== 'number') throw Error('a number is expected');
      if (Number.isNaN(member)) return ['nan'];
      if (member === Infinity) return ['positiveInfinity'];
      if (member === -Infinity) return ['negativeInfinity'];
      if (Object.is(member, -0)) return ['negativeZero'];
      return ['number', String(member)];
    }
    if (inner === 'string' || inner === 'boolean') {
      if (typeof member !== inner) throw Error('a ' + inner + ' is expected');
      return [inner, member];
    }
    throw Error('unsupported declared type ' + type);
  }
  return codec.decode({schemaDigest: digest, value: wire(descriptor, decoded(value))}, descriptor);
};
// The replacement's own persisted projection with the copied authoritative record overlaid on it, by
// emitted record key and by the exact resolved type the replacement declares. A field the replacement
// does not persist, a field it declares no type for and a value that does not fit its declaration are
// each a located `PERSISTENCE_SCHEMA` rejection of the replacement, never a silently dropped or
// coerced value. `declared` is the replacement's compiled state plan.
globalThis.dealCopiedProjection = function(rt, app, initial, copiedJson, codec, classes, digest, declared) {
  if (app === null || app === undefined) throw Error('PERSISTENCE_ROLES: a refined candidate needs the replacement\'s issued state roles');
  // The persisted projection is a nominal record the copy may not reach through JSON, so the compiled
  // role's own record is overlaid: a JSON round-trip of the record itself yields `{}`.
  const projection = app.bridgePersistedState.$f(initial);
  if (declared === null) throw Error('PERSISTENCE_SCHEMA: the replacement issues no compiled state declaration');
  const copied = JSON.parse(copiedJson);
  for (const key of Object.keys(copied)) {
    if (!projection.has(key)) throw Error('PERSISTENCE_SCHEMA: copied state names a field the replacement does not persist: ' + key);
    let field = null;
    for (const candidate of declared) if (candidate.name === key) field = candidate;
    if (field === null) throw Error('PERSISTENCE_SCHEMA: copied state names a field the replacement declares no type for: ' + key);
    try { projection.set(key, globalThis.dealTypedCopied(rt, codec, classes, digest, field.descriptor, copied[key])); }
    catch (error) { throw Error('PERSISTENCE_SCHEMA: copied state does not fit the replacement declaration of ' + key + ': ' + (error.message || String(error))); }
  }
  return app.bridgeRestoredState.$f(projection);
};
// The compiled state class a pair's persistence roles declare: its per-field descriptors are the
// resolved types a copied authoritative value must satisfy, and its field names are the emitted
// record keys the proof decision copies by. Null when the pair issues no state declaration.
globalThis.dealDeclaredState = function(app, checkpointSchema) {
  if (app === null || app === undefined) return null;
  const declared = /@[^\s,()\[\]]+/.exec(String(app.bridgePersistedState.$sig || ''));
  if (declared === null) return null;
  return Object.hasOwn(checkpointSchema.classes, declared[0]) ? declared[0] : null;
};
