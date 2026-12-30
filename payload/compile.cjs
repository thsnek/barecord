const { execFileSync } = require("node:child_process");
const { join, dirname } = require("node:path");
const platform = { linux: "linux64-bin", darwin: "osx-bin", win32: "win64-bin" };
const compiler = process.env.HERMESC || join(dirname(require.resolve("hermes-compiler")),
  "hermesc", platform[process.platform], process.platform === "win32" ? "hermesc.exe" : "hermesc");
const output = "dist/barecord.bundle";
require("node:fs").rmSync(output, { force: true });
execFileSync(compiler, ["-O", "-emit-binary", "-out", output, "dist/barecord.js"],
  { stdio: "inherit" });

const fs = require("node:fs");

const bytes = fs.readFileSync(output);
// First 12 bytes of assets/index.android.bundle in Discord 359.24.
if (bytes.subarray(0, 12).toString("hex") !== "c61fbc03c103191f62000000") {
  fs.unlinkSync(output);
  throw new Error("Expected Hermes bytecode version 98 for Discord 359.24");
}
