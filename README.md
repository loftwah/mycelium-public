# Operation Mycelium

**We tried to bring Maestro to Fungi. Eight smaller apps reached a private Team. None of the five priority apps passed the full test there.** We stopped on 30 December 2026.

[Read the public postmortem](https://gist.github.com/loftwah/89b0843b6571763422c6401d5784e1ef) · [Browse all 39 cases](issues/README.md) · [Trace the 172 source changes](CHANGES.md) · [Read offline](Maestro-to-Fungi.md)

## What went wrong?

We wanted a friend to open Spin on a phone, share a wheel, play a series, choose a win sound and save a beat. We demonstrated parts of that experience on infrastructure we controlled. We also installed a smaller event tool called Spin Draw on Fungi. We never got the complete original through the same process.

The hosted editor refused more files during a transfer. A Git clone returned 403 and a separate workflow refused repository writes. We continued expanding private builds before proving we could deliver one full product. The observed failures establish what happened with the versions and permissions tested. Whether another supported import route exists remains open.

## Follow a feature from the original to the experiment

| Original | Source from the experiment | Evidence and remaining work |
|---|---|---|
| [Spin](https://spin.loftwah.com/) | [Wheel and soundboard](tools/five/spin/) · [SP-16 and beat storage](tools/five/instruments/) · [Draws](tools/five/authority/) | [Spin](issues/36.md) |
| [Maestro Share](https://composer.loftwah.com/share) | [Gallery](tools/five/catalogue/) · [Review](tools/five/reviews/) · [Artwork boards](tools/five/boards/) | [Share](issues/37.md) |
| [Linkarooie](https://showcase.loftwah.com/) | [Profiles and guestbook integration](tools/five/profiles/) | [Link-in-bio page](issues/40.md) · [Here / there](issues/57.md) |
| [LDraw](https://ldraw.loftwah.com/) | [Drawing and recovery code](tools/five/drawings/) | [LDraw](issues/38.md) |
| [Paperwork](https://paperwork.loftwah.com/) | [PDF experiments](tools/five/forms/) | [Paperwork](issues/39.md) |
| [Your Top Nine](https://composer.loftwah.com/share/experiences/top-nine) | [First poster](top-nine/) · [Later editor work](tools/five/nine/) | [Picture search and export](issues/48.md) |

The [issue register](issues/README.md) preserves the original case numbers, 705 outstanding checklist entries and dated headings for 262 discussion notes. The numbers refer to this archive. Some checks recur across cases. The project is parked. Historical test instructions are included for reference.

## Try the portable checks

Use Node 22.23.4 and npm from the repository root. No Fungi account is needed. The installs retrieve dependencies from npm.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm ci --prefix tools/five/standard --ignore-scripts --no-audit --no-fund
bash check-public.sh
```

The script runs a check for each of the eleven early apps, then tests timing, library recovery, member separation and pairing Spin with Share. The library test uses a small synthetic storage record in place of the original music project. Two catalogue integration tests require the original source and asset fixtures and are outside this command. A pass does not verify a hosted install, phone behaviour or full product equivalence.

## What this snapshot contains

This is a public source snapshot from the end of the trial. It includes implementation code, test code, build scripts, notices, the postmortem and a text archive of the issues. Installation identifiers are examples. Use the portable checks above. Other scripts can depend on the original workspace, services, credentials or assets.

The original Git history, operational logs, raw conversations, account records, packaged releases and media are excluded. Some data files, deployment settings and references were removed or replaced. A full production rebuild requires inputs outside this snapshot. Existing per-directory licences and [third-party notices](tools/five/notices/) are retained. No additional licence is granted for omitted assets.

## What would change the decision?

A documented way to import a private source tree with binary files into the managed Team would be worth testing. The next proof would be one complete Spin installation, used independently from a second device and compared with the original after an update. [Transfer findings](issues/29.md) · [Managed acceptance](issues/41.md) · [Recovery](issues/42.md)
