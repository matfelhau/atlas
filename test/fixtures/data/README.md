# Old data files (migration fixtures)

Each file here is an `atlas-data.json` as an older Atlas version saved it. `test/migrate.test.cjs`
loads every file through the store on every PR, so a new version can never break data that people
already have.

Rules:
- Never edit or delete a fixture. They are frozen copies of what real installs have on disk.
- When the shape of `atlas-data.json` changes (a new top-level key, a renamed or restructured field),
  add a new fixture named `<version>-<what>.json` with the new shape. Only your new or changed keys
  need to be in it; you don't have to copy every other key. Pick any version number above the highest
  on `main`; two PRs using the same number is fine, because the `<what>` part keeps the file names apart.
  The test "every key the store knows is covered by at least one fixture" fails until some fixture
  has your key.
- Add your key to `EMPTY` in `electron/migrate.cjs` on its own line, in alphabetical order, so
  parallel PRs don't edit the same line.
- Use made-up but realistic values. No personal data.
