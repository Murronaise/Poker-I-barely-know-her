#!/usr/bin/env node
// Runs the full pre-ship check (tests, lint, build, types) and prints only a
// one-line pass/fail summary per step, plus the failing output if any step
// fails. Keeps a helper's or Claude's own output short: read this script's
// stdout, don't re-run each tool separately and dump its full output.
//
// Usage:  npm run check          (from the repo root or a worktree)
//         npm run check -- --skip-build   (skip the slow build+tsc steps,
//                                          e.g. for a quick lint/test pass)

const { spawnSync } = require("node:child_process");

const skipBuild = process.argv.includes("--skip-build");

const steps = [
  { name: "vitest", cmd: "npx", args: ["vitest", "run"] },
  { name: "eslint", cmd: "npx", args: ["eslint", "src"] },
  ...(skipBuild
    ? []
    : [
        { name: "next build", cmd: "npx", args: ["next", "build", "--webpack"] },
        { name: "tsc", cmd: "npx", args: ["tsc", "--noEmit", "-p", "."] },
      ]),
];

let allOk = true;
for (const step of steps) {
  const start = Date.now();
  const result = spawnSync(step.cmd, step.args, {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const secs = ((Date.now() - start) / 1000).toFixed(1);
  const ok = result.status === 0;
  allOk = allOk && ok;
  console.log(`${ok ? "PASS" : "FAIL"}  ${step.name}  (${secs}s)`);
  if (!ok) {
    const output = (result.stdout || "") + (result.stderr || "");
    // Print only the tail: the useful error is almost always at the end.
    console.log(output.split("\n").slice(-60).join("\n"));
  }
}

console.log(allOk ? "\nAll checks passed." : "\nSome checks FAILED — see output above.");
process.exit(allOk ? 0 : 1);
