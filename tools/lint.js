// Syntax check for every shipped and dev .js file (`npm run lint`).
// The project has no build step or TypeScript, so a parse error would otherwise
// only surface when a browser loads the module. `node --check <file>` silently
// skips files it auto-detects as ES modules (Node 24), so modules are piped
// through `--input-type=module --check` instead.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DIRS = ["core", "tools", "desktop"];
const SKIP = new Set(["node_modules", "vendor", "renderer"]);

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

const files = DIRS.flatMap((d) => walk(path.join(ROOT, d), []));
let failed = 0;
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const isModule = /^\s*(import|export)\b/m.test(source);
  try {
    execFileSync(process.execPath, isModule ? ["--input-type=module", "--check"] : ["--check", file], {
      input: isModule ? source : undefined,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (err) {
    failed++;
    console.log(`FAIL ${path.relative(ROOT, file)}\n${String(err.stderr).split("\n").slice(0, 4).join("\n")}`);
  }
}
console.log(`lint: ${files.length - failed}/${files.length} files parse`);

// T7: the desktop shell is generated from app/index.html; a stale or unbuildable copy fails lint.
try {
  execFileSync(process.execPath, [path.join(__dirname, "build_desktop_shell.js"), "--check"], { stdio: "pipe" });
  console.log("lint: desktop shell up to date");
} catch (err) {
  failed++;
  console.log(`FAIL desktop shell: ${String(err.stdout || "") + String(err.stderr || "")}`.split("\n").slice(0, 3).join("\n"));
}
process.exit(failed ? 1 : 0);
