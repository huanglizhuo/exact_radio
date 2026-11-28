# AGENTS.md

Notes for agents (and humans) working in this repo.

## Repo layout

- `airwave/` — the Exact app (漫游电台). `app.contract` view, `app.ts` logic, `app.forma` design tokens, `strings/{zh,en}.json` locales, `app.test.contract` tests.
- `exact.mjs` (inside `airwave/`) is a wrapper over the Exact SDK checkout named by `EXACT` (default `../.extern/exact`, gitignored, machine-specific).
- Toolchain on this Mac: bun at `~/.bun/bin/bun` (also `~/.bun-1.4.2`, `.tools/bun`), node/npx at `~/.local/bin`.

## Common commands

Run from `airwave/`:

```sh
bun exact.mjs verify            # web verify (tests + findings)
bun exact.mjs verify android    # needs home access (~/.gradle); ~80 s
bun exact.mjs android --run     # build + install on the connected device
bun exact.mjs web-build         # build web bundle to target/web-dist
```

## Deploy (web → Cloudflare Pages)

**Automatic (preferred).** Push to `main` with changes under `airwave/**` (or the
workflow file) triggers [.github/workflows/deploy-web.yml](.github/workflows/deploy-web.yml):
build on the Mac self-hosted runner, then
`npx wrangler pages deploy target/web-dist --project-name airwave`.
Live at <https://airwave-76y.pages.dev/>.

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
cd airwave && bun exact.mjs web-build
npx wrangler pages deploy target/web-dist --project-name airwave --commit-dirty=true
```

## Known constraints

- `airwave/package.json` has zero dependencies; do not commit a `bun.lock`
  (bun deletes the empty lockfile and `--frozen-lockfile` fails on a stale one —
  this broke the first deploy).
- `bun exact.mjs deploy` (OTA update stream) cannot publish to the https origin
  in `app.json` (`deploy.channels.prod` is read-only in v1); it needs a writable
  directory origin. The native OTA channel is currently NOT published.
- `scripts/publish-web.sh` (committing `web/` for a git-integrated Pages
  project) predates the direct-upload setup and is not the deploy path anymore.
