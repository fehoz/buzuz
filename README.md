# buzuz

Need range step for cron schedules without pulling in a framework? buzuz does that one job in plain TypeScript.

buzuz: compact cron utility for range step (typescript)


## Links

- [Releases](https://github.com/fehoz/buzuz/releases) and [wiki](https://github.com/fehoz/buzuz/wiki)

## Install

```sh
npm install github:fehoz/buzuz
```

No runtime dependencies, only Node built-ins. Tested with Node 20+. The whole tool is one file, `src/index.ts`, so you can also copy it into a repository and read it in a few minutes. On Node 22.6 or newer you can run the TypeScript directly:

```sh
node --experimental-strip-types src/index.ts jobs.cron
```

Recent Node releases strip the types by default, so the flag may be unnecessary there.

## Input format

One cron expression per line. Blank lines and lines starting with `#` are skipped. An expression is either five fields (`minute hour day-of-month month day-of-week`), one of the macros `@yearly`, `@annually`, `@monthly`, `@weekly`, `@daily`, `@midnight`, `@hourly`, or `@reboot`. Each field may be `*`, a number, a range `a-b`, an optional step `/n`, or a comma list of those.

Given this `jobs.cron`:

```
# jobs
*/15 0-6 * * *
@reboot
0 22-6 * * *
0 0 1 * 1
61 * * * *
*/90 0-10/20 * * *
@daily
```

## Usage

```sh
npx buzuz jobs.cron
```

Every expression gets one line: its number (counting only real expressions, not comments), a status of `ok`, `warn` or `error`, and a short reason.

```
buzuz: expression 1: ok - range step ok
buzuz: expression 2: warn - @reboot and other macros are not portable across schedulers
buzuz: expression 3: warn - quiet hours spanning midnight need wrap-around logic
buzuz: expression 4: warn - day-of-month and day-of-week are OR-ed in classic cron, not AND-ed
buzuz: expression 5: error - minute: 61 is outside 0-59
buzuz: expression 6: warn - hour: step 20 exceeds range 0-10, fires once
buzuz: expression 7: ok - macro
```

The exit status for that run is 1, because some expressions are not `ok`.

### What counts as a warning

- `@reboot`: it depends on the scheduler and is not portable.
- A range whose start is larger than its end, such as `22-6`. Classic cron rejects it and some schedulers read it as a wrap past midnight.
- A step larger than the range it applies to, such as `0-10/20`. It fires only once, at the start.
- Both day-of-month and day-of-week restricted. Classic cron fires when either matches.
- Six fields. Some implementations accept a seconds field and others do not.

### What counts as an error

- Fewer than five fields or more than six.
- A value outside its field limit (minute 0-59, hour 0-23, day-of-month 1-31, month 1-12, day-of-week 0-7).
- A step of zero, an unparsable part, or an unknown macro.

Month and weekday names such as `JAN` or `MON` are not understood and are reported as unparsable.

## Options

| Flag | What it does |
|---|---|
| `--report json` | print findings as one JSON object per line |
| `--stdin` | read from standard input instead of a file |
| `--strict` | fail on the first problem instead of collecting all of them |
| `--quiet` | print nothing, only set the exit code |
| `--max N` | stop after N expressions |

A lone `-` in place of the file name also reads standard input. `--report` on its own, with no `json` after it, keeps the text format.

### JSON report

```sh
npx buzuz --report json --max 3 jobs.cron
```

```
{"n":1,"status":"ok","expr":"*/15 0-6 * * *","note":"range step ok"}
{"n":2,"status":"warn","expr":"@reboot","note":"@reboot and other macros are not portable across schedulers"}
{"n":3,"status":"warn","expr":"0 22-6 * * *","note":"quiet hours spanning midnight need wrap-around logic"}
```

`--max 3` stops after three expressions. The exit status is still 1 here because two of those three were warnings.

### Strict mode

```sh
npx buzuz --strict jobs.cron
```

```
buzuz: expression 1: ok - range step ok
buzuz: expression 2: warn - @reboot and other macros are not portable across schedulers
```

Output stops right after the first expression that is not `ok`.

## Using it from code

```ts
import { run, check } from "./index";

const status = run(["--report", "json", "jobs.cron"]);
console.log(status);

const one = check("0 22-6 * * *", 1);
console.log(one.status, one.note);
```

`run(argv)` takes the argument list without the node and script names and returns the exit status. It prints to stdout and stderr and never calls `process.exit`. `check(expr, n)` returns a single finding object with `n`, `status`, `expr` and `note`.

## In pipelines

Read from standard input:

```sh
echo '@daily' | npx buzuz -
```

```
buzuz: expression 1: ok - macro
```

In CI, the exit code is the contract. This step fails the job on any warning or error and keeps the details out of the log:

```sh
npx buzuz --quiet deploy/crontab || echo "crontab needs attention"
```

To collect machine-readable output instead, pipe the JSON report into `jq` or any tool that reads one object per line.

## Schedule only, no command

buzuz checks the schedule part. A full crontab line that carries a command after the five fields is read as extra fields. A one-word command looks like a seconds field and gets a warning; a command with arguments is an error:

```sh
echo '0 5 * * * /usr/bin/backup --full' | npx buzuz -
```

```
buzuz: expression 1: error - expected 5 fields, got 7
```

Cut the command off first, for example with `cut -d' ' -f1-5 crontab > schedules.cron`, and then run buzuz on the result. Environment lines such as `MAILTO=ops` need to be removed in the same way. Each remaining line then stands alone as one expression, which keeps the report numbers easy to map back to the source file.

When you want to find out which line of a larger file is at fault, the number in the report is the position among real expressions, so counting skips comments and blank lines. Add `--report json` and read the `expr` field to see the exact text that was checked.

## Exit status

| Code | Meaning |
|---|---|
| 0 | every expression is `ok` (an empty file also gives 0) |
| 1 | at least one `warn` or `error` was found |
| 2 | bad input: no file given, unreadable file, unknown flag, or a bad `--max` value |

## Edge cases it handles

- Quiet hours spanning midnight need wrap-around logic.
- Day-of-month and day-of-week are OR-ed in classic cron, not AND-ed.
- Daylight-saving transitions can skip or repeat a scheduled hour. buzuz does not evaluate times, so it cannot see this; keep time zones explicit in your scheduler.
- An input with only comments and blank lines prints nothing and exits 0.
- Extra whitespace between fields is fine; Windows line endings are accepted.

## Troubleshooting

**`usage: buzuz FILE` and exit 2.** No file name was given. Pass a path, `-`, or `--stdin`.

**`cannot read` and exit 2.** The path does not exist or is a directory. buzuz reports the name it was given.

**`unknown flag`.** Only the flags in the table above are accepted. Flags are not combined, so write `--strict --quiet`, not `-sq`.

**A name like `MON` is an error.** Write the number instead: 1 for Monday.

## Why

Two details cause most bugs here. First, time zones must be explicit or the host clock decides. Second, @reboot and other macros are not portable across schedulers.

## Limitations

It does not try to repair every malformed expression; it reports what it cannot handle. It checks syntax and a handful of portability traps, not whether a schedule fires when you expect.

## FAQ

**Why not use a bigger library?**
Use one if you already depend on it. This is for scripts and CI jobs where a single file is easier to audit.

**What about very large inputs?**
The file is read in one go and checked line by line, so memory grows with the file size. Cron files are small in practice.

**Can it run in CI?**
Yes. The exit codes are the contract; `--report json` gives machine-readable details.

## Testing

The file exports `selfTest()`, which runs with:

```sh
node --experimental-strip-types src/index.ts --self-test
```

It prints `self-test ok` and exits 0 when the checks pass.

## Contributing

Issues with a minimal failing input are the most useful kind of report.

## Design choices

Errors go to stderr and findings to stdout. Findings follow input order so output is stable. There is no configuration file, only flags.

## Changelog

- 0.1.0: first release.
