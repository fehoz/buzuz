# buzuz

Need range step for cron schedules without pulling in a framework? buzuz does that one job in plain TypeScript.

buzuz: compact cron utility for range step (typescript)


## Links

- [Releases](https://github.com/fehoz/buzuz/releases) and [wiki](https://github.com/fehoz/buzuz/wiki)

## Usage

```sh
npx buzuz input.cron
```

Or from code:

```ts
import { run } from "./index";

const status = run(["--report", "data.cron"]);
console.log(status);
```

Exit status is 0 when every expression passes, 1 when something needs attention, 2 on bad input.

## Why

Two details cause most bugs here. First, time zones must be explicit or the host clock decides. Second, @reboot and other macros are not portable across schedulers.

## Install

```sh
npm install github:fehoz/buzuz
```

No runtime dependencies. Tested with Node 20+.

## Edge cases it handles

- Quiet hours spanning midnight need wrap-around logic.
- Day-of-month and day-of-week are OR-ed in classic cron, not AND-ed.
- Daylight-saving transitions can skip or repeat a scheduled hour.

## Options

| Flag | What it does |
|---|---|
| `--report json` | print findings as one JSON object per line |
| `--stdin` | read from standard input instead of a file |
| `--strict` | fail on the first problem instead of collecting all of them |
| `--quiet` | print nothing, only set the exit code |
| `--max N` | stop after N expressions |

## Limitations

It does not try to repair every malformed expression; it reports what it cannot handle.

## FAQ

**Why not use a bigger library?**
Use one if you already depend on it. This is for scripts and CI jobs where a single file is easier to audit.

**What about very large inputs?**
It streams expressions where the format allows, so memory stays roughly flat.

**Can it run in CI?**
Yes. The exit codes are the contract; `--report json` gives machine-readable details.


## Contributing

Issues with a minimal failing input are the most useful kind of report.

## Background

Time zones must be explicit or the host clock decides. @reboot and other macros are not portable across schedulers. Quiet hours spanning midnight need wrap-around logic. Day-of-month and day-of-week are OR-ed in classic cron, not AND-ed. Daylight-saving transitions can skip or repeat a scheduled hour. Some implementations accept seconds as a sixth field and others reject it.

## Example report

```
buzuz: expression 1: ok - time zones must be explicit or the host clock decides
buzuz: expression 2: warn - @reboot and other macros are not portable across schedulers
buzuz: expression 3: ok - quiet hours spanning midnight need wrap-around logic
buzuz: expression 4: warn - day-of-month and day-of-week are OR-ed in classic cron, not 
buzuz: expression 5: warn - daylight-saving transitions can skip or repeat a scheduled h
```

## Testing

The test suite feeds each edge case above through the index.ts entry point and compares the report byte for byte with a stored expectation. Add a fixture and an expected report for every bug you fix.

## Design choices

Errors go to stderr and findings to stdout. Findings are sorted so output is stable. There is no configuration file, only flags.

## Changelog

- 0.1.0: first release.
