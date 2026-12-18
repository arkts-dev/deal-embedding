# DEAL embedding

[spec-v0.9](docs/spec-v0.9.md) is the sole authority; code, declarations, schemas, examples and docs are subordinate.

## Source map

- `core/`: compiled DEAL policy and composition.
- `api/`: public declarations; reconcile discrepancies with the spec.
- `ui/`: pack, authored fragments, guidance and fixtures.
- `android/`: native mechanisms, bridge assets and rendering; misplaced policy must move to DEAL.
- `demos/`: framework-owned illustrative Android apps and shared demo UI, consuming the public AAR rather than framework implementation sources.
- `tests/`: framework contract/composition/runtime fixtures and Android instrumentation.
- `tools/build-demos.sh`: framework-owned build/packaging orchestration behind `demos/build.sh`.

## Standalone build

`build.sh` requires absolute `OUTPUT_DIR` and explicit `ANDROID_JAR`, `AIDL`, `RUNTIME_CP`; `KOTLIN_HOME` is optional. `DEAL_ROOT` and `DEAL_UI_ROOT` default to the ignored independent checkouts under `dependencies/`; absolute overrides are supported and must match the lock. Library builds do not consume application source.

## Development with demos

This repository owns the framework and illustrative demos. Follow [demos/README.md](demos/README.md) for toolchain, builds and gateway use. Only DEAL and Deal UI are project dependencies: independent ignored checkouts (not submodules, symlinks or shared-object clones), pinned by exact commit and checkout path in `dependencies.lock.json`.

```text
deal-embedding/
  dependencies/deal/
  dependencies/deal-ui/
  dependencies.lock.json
  demos/
  core/
```

Initialize once with `python3 tools/dependencies.py setup`. Existing checkouts are never reset/switched/updated automatically; setup/check fail on revision mismatch or tracked edits. Builds validate pins even on cache hits. Absolute `DEAL_ROOT` / `DEAL_UI_ROOT` overrides are allowed but subject to the same checks. Updating a dependency requires an explicit reviewed lock change; builds never pull master.

```sh
JAVA_OPTS=-Xmx768m bash demos/build.sh calendar vehicle todo organizer rental pizza tests
bash tests/run.sh
```

Demo apps compile separately against the packaged AAR; white-box tests and compiler integration stay in the framework, and standalone library builds consume no demo/test source. Build output, tools and signing material stay ignored under `build/`.
