// buzuz: range step
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const VERSION = "0.3.6";

const LIMITS: [string, number, number][] = [
  ["minute", 0, 59], ["hour", 0, 23], ["day-of-month", 1, 31], ["month", 1, 12], ["day-of-week", 0, 7],
];
const MACROS = new Set(["@yearly", "@annually", "@monthly", "@weekly", "@daily", "@midnight", "@hourly"]);

export interface Finding { n: number; status: "ok" | "warn" | "error"; expr: string; note: string }

export function check(expr: string, n: number): Finding {
  const mk = (status: Finding["status"], note: string): Finding => ({ n, status, expr, note });
  const f = expr.trim().split(/\s+/);
  if (f.length === 1 && f[0].startsWith("@")) {
    if (f[0] === "@reboot") return mk("warn", "@reboot and other macros are not portable across schedulers");
    return MACROS.has(f[0]) ? mk("ok", "macro") : mk("error", `unknown macro ${f[0]}`);
  }
  if (f.length === 6) return mk("warn", "six fields: some implementations reject a seconds field");
  if (f.length !== 5) return mk("error", `expected 5 fields, got ${f.length}`);
  let wrap = false, steps = 0;
  for (let i = 0; i < 5; i++) {
    const [name, lo, hi] = LIMITS[i];
    for (const part of f[i].split(",")) {
      const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
      if (!m) return mk("error", `${name}: cannot parse "${part}"`);
      if (m[2] !== undefined) {
        steps++;
        if (Number(m[2]) === 0) return mk("error", `${name}: step must be at least 1`);
      }
      if (m[1] === "*") continue;
      const [a, b = a] = m[1].split("-").map(Number);
      if (a < lo || b > hi) return mk("error", `${name}: ${m[1]} is outside ${lo}-${hi}`);
      if (a > b) wrap = true;
      else if (m[2] !== undefined && Number(m[2]) > b - a) return mk("warn", `${name}: step ${m[2]} exceeds range ${m[1]}, fires once`);
    }
  }
  if (wrap) return mk("warn", "quiet hours spanning midnight need wrap-around logic");
  if (f[2] !== "*" && f[4] !== "*") return mk("warn", "day-of-month and day-of-week are OR-ed in classic cron, not AND-ed");
  return mk("ok", steps ? "range step ok" : "fields ok");
}

export function run(argv: string[]): number {
  let json = false, stdin = false, strict = false, quiet = false, max = Infinity, file = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--report") { if (argv[i + 1] === "json") { json = true; i++; } }
    else if (a === "--stdin" || a === "-") stdin = true;
    else if (a === "--strict") strict = true;
    else if (a === "--quiet") quiet = true;
    else if (a === "--max") {
      max = Number(argv[++i]);
      if (!Number.isInteger(max) || max < 1) { console.error("buzuz: --max needs a positive integer"); return 2; }
    } else if (a.startsWith("--")) { console.error(`buzuz: unknown flag ${a}`); return 2; }
    else file = a;
  }
  if (!stdin && !file) { console.error("usage: buzuz FILE"); return 2; }
  let text: string;
  try { text = readFileSync(stdin ? 0 : file, "utf8"); }
  catch (e) { console.error(`buzuz: cannot read ${stdin ? "stdin" : file}`); return 2; }
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let bad = false, n = 0;
  for (const row of rows.slice(0, max)) {
    const r = check(row, ++n);
    if (r.status !== "ok") bad = true;
    if (!quiet) console.log(json ? JSON.stringify(r) : `buzuz: expression ${r.n}: ${r.status} - ${r.note}`);
    if (strict && r.status !== "ok") break;
  }
  return bad ? 1 : 0;
}

export function selfTest(): void {
  const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };
  eq(check("*/15 0-6 * * *", 1).status, "ok");
  eq(check("@reboot", 1).status, "warn");
  eq(check("0 22-6 * * *", 1).status, "warn");
  eq(check("0 0 1 * 1", 1).status, "warn");
  eq(check("61 * * * *", 1).status, "error");
  eq(check("* * *", 1).status, "error");
  eq(run([]), 2);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { selfTest(); console.log("self-test ok"); process.exit(0); }
  process.exitCode = run(args);
}
