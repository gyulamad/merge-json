#!/usr/bin/env node
"use strict";

const assert = require("assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const YAML = require("yaml");

const MERGER = path.join(__dirname, "merge-yaml.js");

function mkTmpDir() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "merge-yaml-tests-"));
	return dir;
}

function writeYaml(filePath, obj, withBom = false) {
	const content = YAML.stringify(obj, { indent: 2 }) + "\n";
	const finalContent = withBom ? "\uFEFF" + content : content;
	fs.writeFileSync(filePath, finalContent, { encoding: "utf8" });
}

function writeRaw(filePath, text) {
	fs.writeFileSync(filePath, text, { encoding: "utf8" });
}

function runMerge(args) {
	const res = spawnSync(process.execPath, [MERGER, ...args], { encoding: "utf8" });
	return {
		code: res.status,
		stdout: res.stdout || "",
		stderr: res.stderr || ""
	};
}

function parseStdoutYaml(stdout) {
	try {
		return YAML.parse(stdout);
	} catch (e) {
		assert.fail(`Stdout is not valid YAML: ${e.message}\n---\n${stdout}\n---`);
	}
}

function testShallowMerge(tmp) {
	const a = path.join(tmp, "a.yaml");
	const b = path.join(tmp, "b.yaml");
	writeYaml(a, { a: "1", b: "2", c: { x: 1 } });
	writeYaml(b, { c: { y: 2 }, d: "5" });
	const { code, stdout, stderr } = runMerge([a, b]);
	assert.equal(code, 0, `Expected exit 0, got ${code}. stderr=${stderr}`);
	const out = parseStdoutYaml(stdout);
	assert.deepEqual(out, { a: "1", b: "2", c: { y: 2 }, d: "5" }, "shallow merge should overwrite nested object");
}

function testDeepMerge(tmp) {
	const a = path.join(tmp, "a2.yaml");
	const b = path.join(tmp, "b2.yaml");
	writeYaml(a, { a: { "a.1": "foo", "a.2": { "a.2.1": "bazz" } }, b: "bazz", arr: [1,2] });
	writeYaml(b, { a: { "a.2": { "a.2.2": "zzz" } }, c: 123, arr: [9] });
	const { code, stdout, stderr } = runMerge([a, b, "--deep"]);
	assert.equal(code, 0, `Expected exit 0, got ${code}. stderr=${stderr}`);
	const out = parseStdoutYaml(stdout);
	assert.deepEqual(out, {
		a: { "a.1": "foo", "a.2": { "a.2.1": "bazz", "a.2.2": "zzz" } },
		b: "bazz",
		c: 123,
		arr: [9] // arrays are replaced, not concatenated
	});
}

function testArraysAreReplaced(tmp) {
	const a = path.join(tmp, "a3.yaml");
	const b = path.join(tmp, "b3.yaml");
	writeYaml(a, { list: [1, 2, 3] });
	writeYaml(b, { list: [4] });
	const { code, stdout } = runMerge([a, b, "--deep"]);
	assert.equal(code, 0);
	const out = parseStdoutYaml(stdout);
	assert.deepEqual(out, { list: [4] });
}

function testNonObjectRootErrors(tmp) {
	const a = path.join(tmp, "a4.yaml");
	const b = path.join(tmp, "b4.yaml");
	writeRaw(a, "- 1\n- 2\n- 3\n");
	writeYaml(b, { ok: true });
	const res1 = runMerge([a, b]);
	assert.equal(res1.code, 3, `Expected exit 3 for non-object root in first file, got ${res1.code}`);

	writeYaml(a, { ok: true });
	writeRaw(b, "just-a-string\n");
	const res2 = runMerge([a, b]);
	assert.equal(res2.code, 3, `Expected exit 3 for non-object root in second file, got ${res2.code}`);
}

function testInvalidYamlErrors(tmp) {
	const a = path.join(tmp, "a5.yaml");
	const b = path.join(tmp, "b5.yaml");
	writeRaw(a, "a: : invalid\n");
	writeYaml(b, { ok: true });
	const res = runMerge([a, b]);
	assert.equal(res.code, 2, `Expected exit 2 for parse error, got ${res.code}`);
}

function testBomHandled(tmp) {
	const a = path.join(tmp, "a6.yaml");
	const b = path.join(tmp, "b6.yaml");
	writeYaml(a, { x: 1 }, true);
	writeYaml(b, { y: 2 }, true);
	const { code, stdout } = runMerge([a, b]);
	assert.equal(code, 0);
	const out = parseStdoutYaml(stdout);
	assert.deepEqual(out, { x: 1, y: 2 });
}

function testUnknownThirdArgIsIgnoredForDeep(tmp) {
	const a = path.join(tmp, "a7.yaml");
	const b = path.join(tmp, "b7.yaml");
	writeYaml(a, { nested: { a: 1 } });
	writeYaml(b, { nested: { b: 2 } });
	const { code, stdout } = runMerge([a, b, "--not-deep"]);
	assert.equal(code, 0);
	const out = parseStdoutYaml(stdout);
	// Should be shallow; nested entirely replaced by second
	assert.deepEqual(out, { nested: { b: 2 } });
}

function main() {
	const tmp = mkTmpDir();
	const results = [];

	results.push(["shallow merge overwrites nested object", testShallowMerge]);
	results.push(["deep merge recurses into objects", testDeepMerge]);
	results.push(["arrays are replaced, not concatenated", testArraysAreReplaced]);
	results.push(["non-object roots cause exit code 3", testNonObjectRootErrors]);
	results.push(["invalid YAML causes exit code 2", testInvalidYamlErrors]);
	results.push(["BOM is handled", testBomHandled]);
	results.push(["unknown third arg is treated as shallow", testUnknownThirdArgIsIgnoredForDeep]);

	for (const [name, fn] of results) {
		fn(tmp);
		console.log(`\u2713 ${name}`);
	}

	console.log("\nAll YAML tests passed\n");
}

main();


