#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function findTestFiles(dir) {
	const entries = fs.readdirSync(dir, { withFileTypes: true });
	return entries
		.filter(e => e.isFile() && /-tests\.js$/i.test(e.name) && e.name !== "tests.js")
		.map(e => path.join(dir, e.name))
		.sort();
}

function runTestFile(filePath) {
	console.log(`\n=== Running ${path.basename(filePath)} ===`);
	const res = spawnSync(process.execPath, [filePath], { stdio: "inherit" });
	return res.status === 0;
}

function main() {
	const dir = __dirname;
	const testFiles = findTestFiles(dir);
	if (testFiles.length === 0) {
		console.log("No *-tests.js files found. Nothing to run.");
		process.exit(0);
	}

	const failed = [];
	for (const file of testFiles) {
		const ok = runTestFile(file);
		if (!ok) failed.push(path.basename(file));
	}

	if (failed.length > 0) {
		console.error("\nSome test suites failed:");
		for (const name of failed) console.error(` - ${name}`);
		process.exit(1);
	} else {
		console.log("\nAll test suites passed\n");
		process.exit(0);
	}
}

main();


