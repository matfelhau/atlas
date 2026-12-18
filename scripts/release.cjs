#!/usr/bin/env node
// Release helper for Atlas.
//
//   npm run release                    build, publish to matfelhau/atlas-releases with notes, tag v<version>
//                                      (also what GitHub Actions runs on a pushed v<version> tag)
//   npm run release:notes              print the notes the next release will get (no changes made)
//   npm run release:notes -- 0.1.2     print the notes for an existing version
//   npm run release:sync-notes -- 0.1.2  write those notes into the existing GitHub release
//   node scripts/release.cjs preview-notes <file>   notes for the next Atlas Preview (used by preview.yml)
//
// Notes are built from the commit subjects since the previous v* tag (for Preview: since the
// commit the newest preview release was built from). Merge, release and docs-only commits are
// left out; see electron/release-notes.cjs.

const { execSync, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const { formatNotes, commitFromBody } = require("../electron/release-notes.cjs");

const ROOT = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const publish = pkg.build.publish.find((p) => p.provider === "github");
const OWNER = publish.owner;
const REPO = publish.repo;

function git(...args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function tryGit(...args) {
  try {
    return git(...args);
  } catch {
    return null;
  }
}

function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

const tagFor = (version) => `v${version.replace(/^v/, "")}`;

// The newest v* tag reachable from `ref`, not counting `ref` itself if it is tagged.
function previousTag(ref) {
  return tryGit("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*", `${ref}^`);
}

function commitSubjects(from, to) {
  const range = from ? `${from}..${to}` : to;
  const out = git("log", "--no-merges", "--reverse", "--format=%s", range);
  return out
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !/^release\s+v?\d+\.\d+\.\d+/i.test(s));
}

function buildNotes(version, ref = "HEAD") {
  const prev = previousTag(ref);
  const subjects = commitSubjects(prev, ref);
  return { prev, text: formatNotes(subjects, { since: prev }) };
}

// Notes for a preview build: everything since the commit the newest preview release was built
// from (read from the hidden marker in its body). Without a marker, or when that commit is not in
// this checkout, only the newest commits are listed. The marker for this build is added at the end.
const PREVIEW_FALLBACK = 10;

async function previewNotes(file) {
  const head = git("rev-parse", "HEAD");
  let since = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases?per_page=30`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "atlas-release-script",
        ...(process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {}),
      },
    });
    if (res.ok) {
      // N in x.y.z-preview.N is the workflow run number, which only grows, so it orders previews
      // across base versions too (created_at is the tag commit's date and the same for all).
      const previews = (await res.json())
        .filter((r) => !r.draft && /-preview\.\d+$/.test(r.tag_name))
        .sort((a, b) => Number(b.tag_name.split(".").pop()) - Number(a.tag_name.split(".").pop()));
      for (const r of previews) {
        const sha = commitFromBody(r.body);
        if (sha && tryGit("merge-base", "--is-ancestor", sha, head) !== null) {
          since = sha;
          break;
        }
      }
    }
  } catch {
    // offline or rate-limited: fall back to the newest commits
  }
  const subjects = since
    ? commitSubjects(since, head)
    : git("log", "--no-merges", "--reverse", `-${PREVIEW_FALLBACK}`, "--format=%s", head).split("\n").filter(Boolean);
  const text = formatNotes(subjects, { commit: head });
  if (file) fs.writeFileSync(file, text);
  process.stdout.write(text);
}

async function gh(method, url, body) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) fail("GH_TOKEN is not set.");
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "atlas-release-script",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) fail(`GitHub ${method} ${url} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

async function findRelease(tag) {
  const releases = await gh("GET", `/repos/${OWNER}/${REPO}/releases?per_page=100`);
  return releases.find((r) => r.tag_name === tag) || null;
}

async function syncNotes(version, notes) {
  const tag = tagFor(version);
  const release = await findRelease(tag);
  if (!release) fail(`No release ${tag} found on ${OWNER}/${REPO}.`);
  if ((release.body || "").trim() === notes.trim()) {
    console.log(`Notes on ${tag} are already up to date.`);
    return;
  }
  await gh("PATCH", `/repos/${OWNER}/${REPO}/releases/${release.id}`, { body: notes });
  console.log(`Updated notes on ${release.html_url}`);
}

function buildAndPublish(version, text) {
  const notesFile = path.join("release", `notes-${version}.md`);
  fs.mkdirSync(path.join(ROOT, "release"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, notesFile), text);
  execSync("npx vite build", { cwd: ROOT, stdio: "inherit" });
  execSync(
    `npx electron-builder --win nsis --publish always -c.releaseInfo.releaseNotesFile=${notesFile.replace(/\\/g, "/")}`,
    { cwd: ROOT, stdio: "inherit" },
  );
}

// Two ways in:
// - On your PC, HEAD not tagged yet: build, publish, then tag v<version> and push the tag.
//   The tag push starts the GitHub Actions workflow, which sees the release is already out and only syncs notes.
// - In GitHub Actions on a pushed v<version> tag: build and publish, unless the installer is already published.
async function release() {
  const version = pkg.version;
  const tag = tagFor(version);
  const onTag = (tryGit("tag", "--points-at", "HEAD") || "").split("\n").includes(tag);

  if (!process.env.GH_TOKEN) fail("GH_TOKEN is not set. See docs/DESIGN.md, section 9.");
  if (git("status", "--porcelain")) fail("Commit or stash your changes first; the tag must match what is built.");
  if (!onTag) {
    if (tryGit("rev-parse", "-q", "--verify", `refs/tags/${tag}`))
      fail(`Tag ${tag} already exists on another commit. Bump "version" in package.json first.`);
    if (tryGit("ls-remote", "--tags", "origin", `refs/tags/${tag}`))
      fail(`Tag ${tag} already exists on origin. Bump "version" in package.json first.`);
  }

  const { prev, text } = buildNotes(version);
  console.log(`\nRelease ${tag} (since ${prev || "the first commit"}):\n\n${text}`);

  const existing = await findRelease(tag);
  const installer = `Atlas-Setup-${version}.exe`;
  if (existing && !existing.draft && existing.assets.some((a) => a.name === installer)) {
    if (!onTag) fail(`${tag} is already published on ${OWNER}/${REPO}. Bump "version" in package.json first.`);
    console.log(`${installer} is already published; only syncing notes.`);
  } else {
    buildAndPublish(version, text);
  }

  // electron-builder only writes the notes when it creates the release, so make sure they are there.
  await syncNotes(version, text);

  if (!onTag) {
    git("tag", "-a", tag, "-m", `Atlas ${version}\n\n${text}`);
    git("push", "origin", tag);
    console.log(`\n✔ Released ${tag} and pushed the tag to origin.\n`);
  } else {
    console.log(`\n✔ Released ${tag}.\n`);
  }
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (!cmd) return release();
  if (cmd === "preview-notes") return previewNotes(arg);

  if (cmd === "notes" || cmd === "sync-notes") {
    const version = (arg || pkg.version).replace(/^v/, "");
    const tag = tagFor(version);
    const ref = tryGit("rev-parse", "-q", "--verify", `refs/tags/${tag}`) ? tag : "HEAD";
    if (cmd === "sync-notes" && ref === "HEAD") fail(`Tag ${tag} does not exist in this repo yet.`);
    const { text } = buildNotes(version, ref);
    if (cmd === "notes") return process.stdout.write(text);
    return syncNotes(version, text);
  }

  fail(`Unknown command "${cmd}". Use: (none), notes [version], sync-notes <version>, preview-notes [file].`);
}

main().catch((e) => fail(e.stack || e.message));
