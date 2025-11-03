#!/usr/bin/env node
"use strict";

const assert = require("assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const MERGER = path.join(__dirname, "merge-json.js");

function mkTmpDir() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "merge-json-tests-"));
	return dir;
}

function writeJson(filePath, jsonObj, withBom = false) {
	const content = JSON.stringify(jsonObj, null, 2) + "\n";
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

function parseStdoutJson(stdout) {
	try {
		return JSON.parse(stdout);
	} catch (e) {
		assert.fail(`Stdout is not valid JSON: ${e.message}\n---\n${stdout}\n---`);
	}
}

function testShallowMerge(tmp) {
	const a = path.join(tmp, "a.json");
	const b = path.join(tmp, "b.json");
	writeJson(a, { a: "1", b: "2", c: { x: 1 } });
	writeJson(b, { c: { y: 2 }, d: "5" });
	const { code, stdout, stderr } = runMerge([a, b]);
	assert.equal(code, 0, `Expected exit 0, got ${code}. stderr=${stderr}`);
	const out = parseStdoutJson(stdout);
	assert.deepEqual(out, { a: "1", b: "2", c: { y: 2 }, d: "5" }, "shallow merge should overwrite nested object");
}

function testDeepMerge(tmp) {
	const a = path.join(tmp, "a2.json");
	const b = path.join(tmp, "b2.json");
	writeJson(a, { a: { "a.1": "foo", "a.2": { "a.2.1": "bazz" } }, b: "bazz", arr: [1,2] });
	writeJson(b, { a: { "a.2": { "a.2.2": "zzz" } }, c: 123, arr: [9] });
	const { code, stdout, stderr } = runMerge([a, b, "--deep"]);
	assert.equal(code, 0, `Expected exit 0, got ${code}. stderr=${stderr}`);
	const out = parseStdoutJson(stdout);
	assert.deepEqual(out, {
		a: { "a.1": "foo", "a.2": { "a.2.1": "bazz", "a.2.2": "zzz" } },
		b: "bazz",
		c: 123,
		arr: [9] // arrays are replaced, not concatenated
	});
}

function testArraysAreReplaced(tmp) {
	const a = path.join(tmp, "a3.json");
	const b = path.join(tmp, "b3.json");
	writeJson(a, { list: [1, 2, 3] });
	writeJson(b, { list: [4] });
	const { code, stdout } = runMerge([a, b, "--deep"]);
	assert.equal(code, 0);
	const out = parseStdoutJson(stdout);
	assert.deepEqual(out, { list: [4] });
}

function testNonObjectRootErrors(tmp) {
	const a = path.join(tmp, "a4.json");
	const b = path.join(tmp, "b4.json");
	writeRaw(a, "[1,2,3]\n");
	writeJson(b, { ok: true });
	const res1 = runMerge([a, b]);
	assert.equal(res1.code, 3, `Expected exit 3 for non-object root in first file, got ${res1.code}`);

	writeJson(a, { ok: true });
	writeRaw(b, "\"string\"\n");
	const res2 = runMerge([a, b]);
	assert.equal(res2.code, 3, `Expected exit 3 for non-object root in second file, got ${res2.code}`);
}

function testInvalidJsonErrors(tmp) {
	const a = path.join(tmp, "a5.json");
	const b = path.join(tmp, "b5.json");
	writeRaw(a, "{ invalid json\n");
	writeJson(b, { ok: true });
	const res = runMerge([a, b]);
	assert.equal(res.code, 2, `Expected exit 2 for parse error, got ${res.code}`);
}

function testBomHandled(tmp) {
	const a = path.join(tmp, "a6.json");
	const b = path.join(tmp, "b6.json");
	writeJson(a, { x: 1 }, true);
	writeJson(b, { y: 2 }, true);
	const { code, stdout } = runMerge([a, b]);
	assert.equal(code, 0);
	const out = parseStdoutJson(stdout);
	assert.deepEqual(out, { x: 1, y: 2 });
}

function testUnknownThirdArgIsIgnoredForDeep(tmp) {
	const a = path.join(tmp, "a7.json");
	const b = path.join(tmp, "b7.json");
	writeJson(a, { nested: { a: 1 } });
	writeJson(b, { nested: { b: 2 } });
	const { code, stdout } = runMerge([a, b, "--not-deep"]);
	assert.equal(code, 0);
	const out = parseStdoutJson(stdout);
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
	results.push(["invalid JSON causes exit code 2", testInvalidJsonErrors]);
	results.push(["BOM is handled", testBomHandled]);
	results.push(["unknown third arg is treated as shallow", testUnknownThirdArgIsIgnoredForDeep]);

	for (const [name, fn] of results) {
		fn(tmp);
		console.log(`✓ ${name}`);
	}

	console.log("\nAll tests passed\n");
}

main();


