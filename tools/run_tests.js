// `npm test`: serves the repo on PORT (default 8123) and runs every Playwright
// harness in SUITE one after another. A harness fails when it exits non-zero,
// prints a "[FAIL]" check, or reports page errors — most of the older
// harnesses only print, so their output is what gets judged.
// `npm test -- debug_weapons debug_home` runs a subset.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 8123;
const ORIGIN = `http://localhost:${PORT}`;

// Screenshot-only harnesses (debug_visual*, debug_aimonsite) are kept out:
// they assert nothing, a human reads their PNGs.
const SUITE = [
  "debug_all_modes", "debug_auth", "debug_coach", "debug_crosshair_editor", "debug_history_view",
  "debug_hit_math", "debug_hit_math2", "debug_home", "debug_human_targets", "debug_interaction",
  "debug_m4_flow", "debug_pause_and_edges", "debug_quality_desktop", "debug_quality_web",
  "debug_reaction_and_hits", "debug_recoil", "debug_sensitivity", "debug_session_lifecycle",
  "debug_settings", "debug_stats_persistence", "debug_suggestions", "debug_tracking_switching",
  "debug_tutorial", "debug_weapons", "tune_weapons", "debug_models", "debug_audio", "debug_landing", "debug_hands", "debug_reload", "debug_skins", "debug_i18n", "debug_desktop_shell", "debug_viewmodel_fov", "debug_inspect", "debug_fire_timing", "debug_bots_p4",
];

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json",
  ".glb": "model/gltf-binary", ".ktx2": "image/ktx2", ".ogg": "audio/ogg", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".woff2": "font/woff2",
};

function serve() {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT)) return res.writeHead(403).end();
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, () => resolve(server));
  });
}

function run(name) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, `${name}.js`)], {
      cwd: ROOT,
      env: { ...process.env, AIMONSITE_ORIGIN: ORIGIN },
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => {
      const reasons = [];
      if (code !== 0) reasons.push(`exit ${code}`);
      if (/\[FAIL\]/.test(out)) reasons.push("[FAIL] check");
      // Harnesses print "Page errors: N" or "Total page errors: N", some more than once.
      if (/page errors: 0*[1-9]/i.test(out) || /\[pageerror\]/i.test(out)) reasons.push("page errors");
      resolve({ name, reasons, out });
    });
  });
}

(async () => {
  const only = process.argv.slice(2);
  const unknown = only.filter((n) => !SUITE.includes(n));
  if (unknown.length) {
    console.log(`Unknown test(s): ${unknown.join(", ")}`);
    process.exit(1);
  }
  const names = only.length ? only : SUITE;
  const server = await serve();
  const failed = [];
  for (const name of names) {
    const started = Date.now();
    const { reasons, out } = await run(name);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (process.env.VERBOSE) console.log(out);
    if (reasons.length) {
      failed.push(name);
      console.log(`FAIL ${name} (${secs}s): ${reasons.join(", ")}\n${out.split("\n").filter((l) => /FAIL|Error|error/.test(l)).slice(0, 8).join("\n")}`);
    } else {
      console.log(`ok   ${name} (${secs}s)`);
    }
  }
  server.close();
  console.log(`Tests: ${names.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
})();
