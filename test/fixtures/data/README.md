# Old data files (migration fixtures)

Each file here is an `atlas-data.json` as an older Atlas version saved it. `test/migrate.test.cjs`
loads every file through the store on every PR, so a new version can never break data that people
already have.

Rules:
- Never edit or delete a fixture. They are frozen copies of what real installs have on disk.
- When the shape of `atlas-data.json` changes (a new top-level key, a renamed or restructured field),
  add a new fixture named `<version>-<what>.json` with the new shape. The test
  "the newest fixture has every key the store knows" fails until you do.
- Use made-up but realistic values. No personal data.
