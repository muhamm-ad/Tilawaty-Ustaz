#!/usr/bin/env node
/**
 * Publishes the model files the SDK in this checkout expects as a GitHub release of this fork, for Tilawaty to
 * download. Names, sizes and SHA-256 digests come from the SDK's own registry, so nothing is typed by hand: a file that
 * doesn't match stops the release. A published release is never changed: a new model gets a new tag.
 *
 *   (cd packages/tilawa-core && npm ci && npm run build)
 *   node tools/release_models.mjs tilawaty-ustaz-v7 --dry-run
 *   node tools/release_models.mjs tilawaty-ustaz-v7
 *
 * --dry-run     download and check only
 * --from <dir>  take the model files from a folder instead of the SDK's asset host (models built for this fork)
 *
 * See docs/tilawaty-ustaz.md.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO = process.env.GITHUB_REPOSITORY || "muhamm-ad/Tilawaty-Ustaz";
/** Never `v…`: publish.yml publishes the SDK packages on those tags. */
const TAG = /^tilawaty-ustaz-v\d+(\.\d+)*$/;

export function checkTag(tag) {
  if (!TAG.test(tag ?? "")) throw new Error(`The tag must look like tilawaty-ustaz-v7 or tilawaty-ustaz-v7.1, not ${tag ?? "nothing"}`);
  return tag;
}

/** The files an SDK build loads: `{ name, url, bytes, sha256 }`, named as the app looks for them. */
export function modelFiles({ MODEL_REGISTRY, REFERENCE, DEFAULTS }) {
  const lite = MODEL_REGISTRY.tiers.find((t) => t.tier === DEFAULTS.tier);
  const { verifier } = MODEL_REGISTRY;
  if (!lite || !verifier) throw new Error("The SDK's registry changed: update tools/release_models.mjs");
  const files = [
    [lite.base + lite.manifest.file, lite],
    [verifier.base + (verifier.manifest?.file ?? verifier.file), verifier],
    [REFERENCE.path, REFERENCE],
  ].map(([path, { bytes, sha256 }]) => ({ name: basename(path), url: new URL(path, DEFAULTS.assetBase).href, bytes, sha256 }));
  if (new Set(files.map((f) => f.name)).size !== files.length) throw new Error("Two model files share a name");
  return files;
}

export function verify({ name, bytes, sha256 }, data) {
  if (data.length !== bytes) throw new Error(`${name}: ${data.length} bytes, expected ${bytes}`);
  const got = createHash("sha256").update(data).digest("hex");
  if (got !== sha256) throw new Error(`${name}: SHA-256 is ${got}, expected ${sha256}`);
}

/** Puts every file in `dir`, checked; throws at the first that is missing or wrong. */
export async function collect(files, dir, from) {
  for (const f of files) {
    let data;
    if (from) data = readFileSync(join(from, f.name));
    else {
      const res = await fetch(f.url);
      if (!res.ok) throw new Error(`${f.url}: HTTP ${res.status}`);
      data = Buffer.from(await res.arrayBuffer());
    }
    verify(f, data);
    writeFileSync(join(dir, f.name), data);
    console.log(`OK  ${f.name}  ${f.bytes} bytes  ${f.sha256}`);
  }
}

export function notes(files, sdkVersion, from) {
  return [
    from
      ? "Model files built for this fork, based on [Tilawa](https://github.com/yazinsai/tilawa) by yazinsai (MIT)."
      : "Unmodified [Tilawa](https://github.com/yazinsai/tilawa) model files by yazinsai (MIT).",
    "Quran text: [Tanzil Project](https://tanzil.net) (CC BY 3.0). See `LICENSE` and `NOTICE.md`.",
    "",
    `For \`@tilawa/core\` ${sdkVersion}. Files here are never replaced: a new model gets a new release.`,
    "",
    "| File | Bytes | SHA-256 |",
    "|---|---|---|",
    ...files.map((f) => `| \`${f.name}\` | ${f.bytes} | \`${f.sha256}\` |`),
  ].join("\n");
}

function released(tag) {
  try {
    execFileSync("gh", ["api", `repos/${REPO}/releases/tags/${tag}`], { stdio: "pipe" });
    return true;
  } catch (e) {
    if (/HTTP 404/.test(String(e.stderr))) return false;
    throw new Error(`Could not check ${REPO} for ${tag}: ${e.stderr || e.message}`);
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "dry-run": { type: "boolean", default: false }, from: { type: "string" } },
  });
  const tag = checkTag(positionals[0]);
  const dry = values["dry-run"];
  if (!dry && released(tag)) throw new Error(`${tag} is already published. Published files never change: pick a new tag`);
  const sdk = await import(new URL("../packages/tilawa-core/dist/index.js", import.meta.url)).catch((e) => {
    throw new Error(`Build the SDK first: cd packages/tilawa-core && npm ci && npm run build (${e.message})`);
  });
  const files = modelFiles(sdk);
  const dir = mkdtempSync(join(tmpdir(), "ustaz-models-"));
  await collect(files, dir, values.from);
  for (const f of ["LICENSE", "NOTICE.md"]) copyFileSync(join(ROOT, f), join(dir, f));
  if (dry) return console.log(`Dry run: ${tag} was not published. Files are in ${dir}`);
  const paths = [...files.map((f) => f.name), "LICENSE", "NOTICE.md"].map((n) => join(dir, n));
  const title = tag.replace("tilawaty-ustaz", "Tilawaty-Ustaz").replace("-v", " v");
  execFileSync("gh", ["release", "create", tag, ...paths, "-R", REPO, "--target", "main", "--title", title, "--notes", notes(files, sdk.SDK_VERSION, values.from)], { stdio: "inherit" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
