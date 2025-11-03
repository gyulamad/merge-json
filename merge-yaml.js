#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const YAML = require("yaml");

function printUsageAndExit() {
	console.error("Usage: node scripts/merge-yaml.js <fileA.yaml> <fileB.yaml> [--deep]");
	process.exit(1);
}

function readYamlFile(filePath) {
	try {
		const absolutePath = path.resolve(process.cwd(), filePath);
		const raw = fs.readFileSync(absolutePath, { encoding: "utf8" });
		// Remove potential BOM
		const content = raw.replace(/^\uFEFF/, "");
		return YAML.parse(content);
	} catch (err) {
		console.error(`Error reading or parsing YAML from ${filePath}: ${err.message}`);
		process.exit(2);
	}
}

function ensurePlainObject(value, name) {
	const isObject = value !== null && typeof value === "object" && !Array.isArray(value);
	if (!isObject) {
		console.error(`${name} must be a YAML mapping (key-value map).`);
		process.exit(3);
	}
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deepMergeObjects(base, override) {
	const result = {};
	// Copy base first
	for (const key of Object.keys(base)) {
		result[key] = base[key];
	}
	// Merge/override from override
	for (const key of Object.keys(override)) {
		const baseVal = result[key];
		const overrideVal = override[key];
		if (isPlainObject(baseVal) && isPlainObject(overrideVal)) {
			result[key] = deepMergeObjects(baseVal, overrideVal);
		} else {
			// For arrays and primitives, use override as-is (no array concat)
			result[key] = overrideVal;
		}
	}
	return result;
}

function main() {
	const args = process.argv.slice(2);
	if (args.length < 2 || args.length > 3) {
		printUsageAndExit();
	}

	const fileA = args[0];
	const fileB = args[1];
	const useDeep = args[2] === "--deep";
	const a = readYamlFile(fileA);
	const b = readYamlFile(fileB);

	ensurePlainObject(a, "First file's root YAML value");
	ensurePlainObject(b, "Second file's root YAML value");

	// Merge with chosen strategy
	const merged = useDeep ? deepMergeObjects(a, b) : Object.assign({}, a, b);

	// Pretty-print YAML with 2 spaces indentation
	const output = YAML.stringify(merged, { indent: 2 });
	process.stdout.write(output.endsWith("\n") ? output : output + "\n");
}

main();


