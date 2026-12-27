/** `node --test tools/test_release_models.mjs`: offline, after a build of packages/tilawa-core. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import * as sdk from "../packages/tilawa-core/dist/index.js";
import { checkTag, collect, modelFiles, notes, verify } from "./release_models.mjs";

const temp = () => mkdtempSync(join(tmpdir(), "release-models-test-"));
const spec = (name, data) => ({ name, url: "", bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") });

test("only model tags are accepted, never one that publishes the SDK", () => {
  for (const ok of ["tilawaty-ustaz-v6", "tilawaty-ustaz-v6.1"]) assert.equal(checkTag(ok), ok);
  for (const bad of ["v6", "models-v6", "tilawaty-ustaz-6", "tilawaty-ustaz-v6 --latest", "", undefined]) assert.throws(() => checkTag(bad));
});

test("the SDK's registry gives the three files the app downloads", () => {
  const files = modelFiles(sdk);
  assert.equal(files.length, 3);
  assert.deepEqual(files.slice(0, 2).map((f) => f.name), ["model.onnx", "verifier.onnx"]);
  assert.match(files[2].name, /^ref-.+\.json$/);
  for (const f of files) {
    assert.match(f.url, /^https:\/\//);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.ok(f.bytes > 0);
    assert.ok(notes(files, "0.0.0").includes(f.sha256));
  }
});

test("a file of the wrong size or content stops the release", async () => {
  const good = Buffer.from("model");
  const f = spec("model.onnx", good);
  verify(f, good);
  assert.throws(() => verify(f, Buffer.from("mode")), /bytes/);
  assert.throws(() => verify(f, Buffer.from("medol")), /SHA-256/);
  const [from, to] = [temp(), temp()];
  writeFileSync(join(from, "model.onnx"), "medol");
  await assert.rejects(collect([f], to, from), /SHA-256/);
  assert.equal(existsSync(join(to, "model.onnx")), false);
  writeFileSync(join(from, "model.onnx"), good);
  await collect([f], to, from);
  assert.ok(existsSync(join(to, "model.onnx")));
});
