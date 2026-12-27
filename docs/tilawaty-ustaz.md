# Tilawaty-Ustaz: what this fork is for

This is a fork of [Tilawa](https://github.com/yazinsai/tilawa) by yazinsai. It gives [Tilawaty](https://www.tilawaty.app), an independent Quran reading app, a place to publish the model files it downloads and to keep engine changes when it needs any. It isn't affiliated with or endorsed by the author of Tilawa.

The engine is unmodified so far. What the fork adds:

| File | Why |
|---|---|
| `README.md` (the part above "Tilawa") | Says this is a fork |
| `docs/tilawaty-ustaz.md` | This page |
| `tools/release_models.mjs`, `tools/test_release_models.mjs` | Checks the model files and publishes them |
| `.github/workflows/release-models.yml` | Runs that script from GitHub |

`README.md` is the only upstream file changed, so syncing the fork stays easy.

## Model releases

The app downloads its models from a release of this repository, not from tilawa.dev. Each release holds `model.onnx`, `verifier.onnx`, the `ref-*.json` reference, `LICENSE` and `NOTICE.md`.

- Tags look like `tilawaty-ustaz-v6`: the number follows Tilawa's model generation, then `.1`, `.2` for later files of the same generation.
- **Never replace a file in a published release, and never delete a release.** App versions already installed check the SHA-256 of what they download, and still need the old files.
- **Never push a tag that starts with `v`.** `publish.yml` runs on those. It is the upstream workflow that publishes the SDK packages.

### When Tilawa ships a new model

1. **Sync fork** on GitHub, and let CI pass.
2. Actions → **Release models** → Run workflow, with the new tag and "Check only" on. It builds the SDK, downloads the files its registry names and checks their size and SHA-256.
3. Run it again with "Check only" off to publish.
4. In the app, change the `@tilawa/core` version and the release address **together**. The SDK only accepts the exact files it was built for.

From a computer, with `gh` signed in:

```bash
(cd packages/tilawa-core && npm ci && npm run build)
node tools/release_models.mjs tilawaty-ustaz-v7 --dry-run
node tools/release_models.mjs tilawaty-ustaz-v7
```

### When this fork has a model of its own

1. In `packages/tilawa-core/src/models-v6.json`, set the new `sha256` and `bytes`, and a new `id` or `version`, in the model's entry and in the `manifest` inside it. Devices cache a model by `id@version`, so the same pair would keep the old file.
2. If the reference changes too, update `src/defaults.ts` and the asset in `packages/tilawa-core/assets/`.
3. Run the SDK's tests, and measure the model on recordings it was not trained on.
4. Publish with `node tools/release_models.mjs <tag> --from <folder>`.
5. The app must then use the SDK built from this fork (`npm pack` in `packages/tilawa-core`), not `@tilawa/core` from npm. Don't publish it under the `@tilawa` name.

Another riwayah needs more than a model file: its own reference text and phonemes, training recordings, and an evaluation by qualified reciters.

## Licence

Tilawa's code and v6 weights are [MIT](../LICENSE): keep `LICENSE` and `NOTICE.md` in the repository, in every model release and in apps that ship them. The Quran text in the reference is Tanzil's (CC BY 3.0) and must not be altered. For a model trained here, add its data sources and their licences to `NOTICE.md`.

Using this engine doesn't make an app open source. Keep app code, keys and users' recordings out of this repository: it is public.

## Contributing back

Fixes that help everyone belong upstream. When opening a pull request from this fork, check the base repository: GitHub and `gh pr create` propose `yazinsai/tilawa` by default. For changes to the fork itself, use `gh pr create -R muhamm-ad/Tilawaty-Ustaz`.
