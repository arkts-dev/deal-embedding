# Embedding

[spec-v0.9](docs/spec-v0.9.md) is the sole authority; code, declarations, schemas, examples, docs and scoped instructions are subordinate — fix conflicts against the spec, never treat implementation as compliance.

Use DEAL v1.6 only: contextual JSON decoding, invariant typed collections, UTF-16 lengths and full source escapes. Remove old compiler workarounds rather than adding compatibility paths.

Keep library builds independent of application source. Native adapters provide mechanisms, not controller/generation/composition/recovery policy. Keep credentials outside source, assets and observations.

Own illustrative demos in demos/ (AAR consumers only), white-box tests in tests/, compiler/library packaging in tools/. Project sources are this repository, DEAL and Deal UI; upstreams are ignored checkouts under dependencies/ pinned in dependencies.lock.json — validate pins before builds, never auto-pull/reset, and match the same pins on absolute overrides. Library build.sh reads no demos/ or tests/.
