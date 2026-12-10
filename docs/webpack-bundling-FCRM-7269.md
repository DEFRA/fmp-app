# Chat history: webpack full-bundle change (FCRM-7269)

Commit under discussion: `1684cd7c` "FCRM-7269 fmp-app is now fully built and bundled by webpack"
File: `webpack.config.mjs`

## Q1: Is the increased GitHub build time, with no significant bundle size reduction, expected?

Answer: Yes, plausible (from reading the config; nothing was built or timed).

Why the build is slower:
- The commit added a second webpack compilation (server config) bundling `index.js` and `./server` through Terser.
- Server minimizer uses `keep_fnames: true`, which limits shrinkage and costs minify time.
- Every build now runs both client and server compilations.
- Client config is still heavy: Babel with `target: es5`, Sass, transpiling `@defra/fmp-map` from node_modules, and `magic-comments-loader` on all JS.

Why the bundle is not much smaller:
- Server bundle is not a size saving: bare imports are externals (`commonjs ...`), so only own server code is bundled, and it is extra output.
- Client `splitChunks: { chunks: () => false }` means no shared chunks, so code common to entries (map, core, check-your-details, ...) is duplicated.
- `target: ['web', 'es5']` adds Babel helpers / polyfill-like code.
- Preact aliasing helps, but `IgnorePlugin` only drops `ol`; other large map deps are still bundled.

Suggestions for later:
1. Time each compilation separately (`--stats` / `--profile`); if server dominates, set `minimize: false` for the server.
2. Enable webpack filesystem cache (`cache: { type: 'filesystem' }`) and cache node_modules in GitHub Actions (`actions/cache`).
3. Run client and server configs in parallel (`parallel-webpack` or separate npm scripts).
4. Allow shared chunks across client entries; use `webpack-bundle-analyzer` on `map.js`.
5. Check whether `es5` target is still needed for supported browsers.

## Q2: Decision

User decided to put the change on hold because it did not give the hoped-for benefits.
Options offered: `git revert 1684cd7c`, or move the work to a branch (e.g. `FCRM-7269-bundle`) and reset main.

## Q3: Decision

User chose to revert (`git revert 1684cd7c`) and asked for this history file so the work can be resumed later.

## To resume
Recover the original change with `git show 1684cd7c` (or revert the revert). Start with the filesystem cache, an unminified server build, and client chunk splitting.
