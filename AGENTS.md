# AGENTS.md

Notes for agents (and humans) working in this repo.

## Repo layout

- `airwave/` — the Exact app (漫游电台 / Roam Radio; internal codename and bundle ID `com.clothpath.airwave` stay `airwave`). `app.contract` view, `app.ts` logic, `app.forma` design tokens, `strings/{zh,en}.json` locales, `app.test.contract` tests.
- `exact.mjs` (inside `airwave/`) is a wrapper over the Exact SDK checkout named by `EXACT` (default `../.extern/exact`, gitignored, machine-specific).
- Toolchain on this Mac: bun at `~/.bun/bin/bun` (also `~/.bun-1.4.2`, `.tools/bun`), node/npx at `~/.local/bin`.

## Common commands

Run from `airwave/`:

```sh
bun exact.mjs verify            # web verify (tests + findings)
EXACT=$(python3 ../scripts/mobile-sdk.py) bun exact.mjs verify android    # needs home access (~/.gradle); ~80 s
bun run android --run     # build + install on the connected device
bun exact.mjs web-build         # build web bundle to target/web-dist
```

Android development builds and Android test drives using the pinned mobile SDK default to the `debug` variant (`com.clothpath.airwave.debug`). Release APKs and the Play AAB use the base application ID.

## Deploy (web → Cloudflare Pages)

Pushes to main that change the app, website or its screenshots trigger
[store-site.yml](.github/workflows/store-site.yml). The Mac runner builds the
Exact player with `host.web.base=/app/` and publishes it together with `site/`
to one Pages project, `clothpath-radio`. The domain root is the product website
and <https://radio.clothpath.com/app> opens the player.

- Runner: `lizhuo-macbook-exact`, installed at `~/runners/actions-runner-exact`,
  label `macos`, registered to this repo only (the other runners on this Mac
  belong to PodParrot / FuseBar / PhotoFind).
- The runner is installed as a per-user launch agent. Check it with
  `cd ~/runners/actions-runner-exact && ./svc.sh status` after login.
  The `airwave-store-mac` label selects this machine for native releases.
- The workflow sets `EXACT=/Users/lizhuo/owork/e-asr/.extern/exact` because the
  SDK checkout is gitignored and lives outside the runner workspace.
- Wrangler auth is the user's OAuth login (`~/Library/Preferences/.wrangler`).
  No `CLOUDFLARE_API_TOKEN` secret is needed as long as the runner runs as `lizhuo`.

**Manual fallback.**

```sh
EXACT=/Users/lizhuo/owork/e-asr/.extern/exact scripts/build-store-site.sh
(cd site && npx --yes wrangler@4.169.0 pages deploy ../airwave/target/store-site --branch main)
```

## Known constraints

- `airwave/package.json` has zero dependencies; do not commit a `bun.lock`
  (bun deletes the empty lockfile and `--frozen-lockfile` fails on a stale one —
  this broke the first deploy).
- `bun exact.mjs deploy` (OTA update stream) cannot publish to the https origin
  in `app.json` (`deploy.channels.prod` is read-only in v1); it needs a writable
  directory origin. The native OTA channel is currently NOT published.
