# Compiled DEAL policy

Authority: [spec-v0.9](../docs/spec-v0.9.md); replace conflicting behavior rather than preserving legacy routes, schemas, declarations or guidance.

Implement controller, generation, selection, composition, recovery and observation policy in DEAL. Host calls expose typed mechanisms, not policy shortcuts. Keep request/Session state isolated and carry immutable originating correlation across asynchronous work.

Use checked DEAL semantics and compiler-parsed assembly. Preserve nominal identities, optional absence, typed arrays, borrowed immutability and exact source bytes. Implement stage budgets, ask accounting, admission, restoration and editing directly from the spec; do not restate competing rules here.

Keep operational failures distinct from source diagnostics. Test production-reachable wiring; fixture success, compilation and model confidence do not prove semantic completion.

## Writing DEAL 1.6

Consult the pinned [DEAL 1.6 specification](../dependencies/deal/docs/spec-v1.6.md) and [language reference](../dependencies/deal/skills/write-deal/references/language.md) for syntax and semantics.

- **Data:** Construct nominal values with contextually typed object literals. Supply fields explicitly instead of using constructors, field initializers, or object spread. Use classes instead of tuples and result classes with a status field instead of arbitrary unions. A literal stored into an untyped record or `unknown` is not contextually typed: build it as a typed local (`let e: Evidence = {...}`) first; `as T` asserts an instance, never converts.
- **JSON:** Write `const envelope: Envelope = JSON.parse(raw);` as in [`selection.deal`](selection.deal). A trailing `as Envelope` checks the value without reconstructing it. Import shared classes: identical shapes do not imply identical types.
- **Collections:** Reuse [`decoded.deal`](decoded.deal) to validate and copy into fresh invariant records and arrays. `Array.isArray` does not narrow: assert `readonly unknown[]` after the test. For another mutable element type, reconstruct with `Array.from` using an explicit mapper return type.
- **Narrowing:** Guard nullable locals before nominal identity comparison ([`runActivate`](catalogue.deal)). Calls clear field/index refinements; `await` clears enclosing-function refinements. Recheck as needed.
- **Syntax:** DEAL has no automatic semicolon insertion. Annotate function return types. Parameter annotations may be omitted only in function expressions or arrows with unique contextual parameter types.
- **Async:** Declare `Promise<R>` implementations `async` and await their calls immediately. `Promise<R>` describes a signature, not a value you can store or pass.

## Writing Deal UI

Follow the pinned [Deal UI grammar](../dependencies/deal-ui/docs/deal-ui-framework-design.md#grammar). Declare `export view Name(state: app.AppState): View { ... }`, not JSX or a function. Chain branches with `Else When(...) { ... }`.

Follow the pinned [Deal UI handler rules](../dependencies/deal-ui/docs/deal-ui-framework-design.md#handlers). Handler state and action parameters are borrowed; rebuild modified descendants and their containing objects rather than writing through borrowed references.
