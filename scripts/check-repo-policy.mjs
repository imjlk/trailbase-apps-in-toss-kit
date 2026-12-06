#!/usr/bin/env node
// Repository policy checks. Each rule here used to live only as agent-facing
// prose in AGENTS.md or the trailbase-ops skill; keep the rule in code and
// delete the prose instead of restating it.
//
//   node scripts/check-repo-policy.mjs                 # tree checks
//   node scripts/check-repo-policy.mjs --base origin/main
//                                                      # + PR-range checks
//
// Consumer-name denylist: KIT_CONSUMER_NAME_DENYLIST (comma or newline
// separated, set as a repository secret in CI) or, locally, the basenames of
// the checkout paths listed in the ignored .local-consumers.md.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { basename, dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Sampo 0.21+ (action 0.19+) refreshes bun.lock with
// `bun update --lockfile-only --no-save`, which Bun 1.4 does not write, so
// `sampo release` stops before it can prepare the release PR. Action v0.18.0
// installs CLI 0.20.0. Move both together once Bun writes that lockfile.
export const SAMPO_ACTION = {
  path: "bruits/sampo/crates/sampo-github-action",
  sha: "7b4698bc71db6c9f053c68ad6149101e970f304a",
  tag: "cargo-sampo-github-action-v0.18.0",
};
export const SAMPO_WORKFLOW = ".github/workflows/sampo-release.yml";

// Names that ait-rn used to export and the docs still mention while
// explaining their removal.
export const RETIRED_SUBPATHS = new Set(["@trailbase-apps-in-toss-kit/ait-rn/share-reward"]);

const DOC_PATH_PREFIXES = [
  ".github/",
  "bench/",
  "crates/",
  "data/",
  "docs/",
  "fixtures/",
  "packages/",
  "scripts/",
  "services/",
  "skills/",
  "templates/",
];

const RUST_CRATES = {
  trailbase_guest_common: "crates/trailbase-guest-common/src",
  trailbase_toss_identity: "crates/trailbase-toss-identity/src",
};

const FORBIDDEN_FILE_PATTERNS = [
  { pattern: /(^|\/)\.DS_Store$/, reason: "macOS Finder metadata" },
  { pattern: /\.(pem|key|crt|p12|pfx)$/i, reason: "certificate or private key material" },
  { pattern: /(^|\/)\.env(\.[^/]*)?$/, reason: "environment file", allow: /\.example$/ },
];

const SECRET_CONTENT_PATTERNS = [
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, reason: "PEM private key" },
  { pattern: /-----BEGIN [C]ERTIFICATE-----/, reason: "PEM certificate" },
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{36}\b/, reason: "GitHub token" },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{40,}\b/, reason: "GitHub fine-grained token" },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/, reason: "AWS access key id" },
  { pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, reason: "Slack token" },
  { pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/, reason: "Anthropic API key" },
  { pattern: /\bsk-(proj-)?[A-Za-z0-9]{40,}\b/, reason: "OpenAI API key" },
];

// ---------------------------------------------------------------------------
// Tree checks

/** docs/en and docs/ko hold the same filenames; every X-ko.md has an X.md. */
export function checkDocsParity(files) {
  const failures = [];
  const tracked = new Set(files);
  const en = new Set(files.filter((f) => f.startsWith("docs/en/")).map((f) => f.slice("docs/en/".length)));
  const ko = new Set(files.filter((f) => f.startsWith("docs/ko/")).map((f) => f.slice("docs/ko/".length)));
  for (const name of en) if (!ko.has(name)) failures.push(`docs/en/${name} has no docs/ko/${name}`);
  for (const name of ko) if (!en.has(name)) failures.push(`docs/ko/${name} has no docs/en/${name}`);
  for (const file of files) {
    if (!file.endsWith("-ko.md") || file.startsWith("docs/") || file.startsWith("data/upstream/")) continue;
    const english = file.replace(/-ko\.md$/, ".md");
    if (!tracked.has(english)) failures.push(`${file} has no English ${english}`);
  }
  return failures;
}

/** CLAUDE.md stays a symlink to AGENTS.md so both tools read one file. */
export function checkAgentsSymlink({ mode, target }) {
  if (mode !== "120000") return ["CLAUDE.md must be a symlink to AGENTS.md (git mode 120000)"];
  if (target !== "AGENTS.md") return [`CLAUDE.md must point at AGENTS.md, not ${target}`];
  return [];
}

/** No Finder metadata, certificates, keys, env files, or token-shaped strings. */
export function checkForbiddenFiles(files, read) {
  const failures = [];
  for (const file of files) {
    for (const rule of FORBIDDEN_FILE_PATTERNS) {
      if (rule.pattern.test(file) && !(rule.allow && rule.allow.test(file))) {
        failures.push(`${file}: tracked ${rule.reason}`);
      }
    }
    const text = read(file);
    if (text === null) continue;
    for (const rule of SECRET_CONTENT_PATTERNS) {
      const match = rule.pattern.exec(text);
      if (match) failures.push(`${file}:${lineOf(text, match.index)}: looks like a ${rule.reason}`);
    }
  }
  return failures;
}

/** One Bun version across mise, packageManager, CI, and the proxy image. */
export function checkBunPin({ mise, packageJson, workflows, dockerfiles }) {
  const sources = [];
  const miseVersion = /^\s*bun\s*=\s*"([^"]+)"/m.exec(mise)?.[1];
  sources.push([".mise.toml", miseVersion]);
  sources.push(["package.json packageManager", /^bun@(.+)$/.exec(JSON.parse(packageJson).packageManager ?? "")?.[1]]);
  for (const [file, text] of Object.entries(workflows)) {
    for (const m of text.matchAll(/(?:BUN_VERSION|bun-version):\s*"?([0-9][^"\s]*)"?/g)) sources.push([file, m[1]]);
  }
  for (const [file, text] of Object.entries(dockerfiles)) {
    for (const m of text.matchAll(/FROM\s+oven\/bun:([0-9][0-9.]*)/g)) sources.push([file, m[1]]);
  }
  const expected = miseVersion;
  const failures = [];
  if (!expected) failures.push(".mise.toml does not pin bun");
  for (const [file, version] of sources) {
    if (version !== expected) failures.push(`${file}: Bun ${version ?? "(missing)"} != .mise.toml ${expected}`);
  }
  return failures;
}

/** The Sampo release action stays on the pinned SHA and tag. */
export function checkSampoPin(workflow) {
  const uses = [...workflow.matchAll(/uses:\s*(bruits\/sampo\/[^@\s]+)@(\S+)(?:\s*#\s*(\S+))?/g)];
  if (uses.length === 0) return [`${SAMPO_WORKFLOW}: no Sampo action step found`];
  const failures = [];
  for (const [, path, ref, tag] of uses) {
    if (path !== SAMPO_ACTION.path || ref !== SAMPO_ACTION.sha || tag !== SAMPO_ACTION.tag) {
      failures.push(
        `${SAMPO_WORKFLOW}: Sampo action must stay at ${SAMPO_ACTION.path}@${SAMPO_ACTION.sha} # ${SAMPO_ACTION.tag} ` +
          `(found ${path}@${ref}${tag ? ` # ${tag}` : ""}); see SAMPO_ACTION in scripts/check-repo-policy.mjs`,
      );
    }
  }
  return failures;
}

/**
 * Repo paths, Rust items, and package subpaths named in agent-facing and
 * product docs must exist, so the text cannot drift from the code silently.
 */
export function checkDocReferences({ files, read, rustSources, packageExports }) {
  const tracked = new Set(files);
  const dirs = new Set();
  for (const file of files) {
    const parts = file.split("/");
    for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join("/"));
  }
  const exists = (p) => tracked.has(p) || dirs.has(p);
  const failures = [];
  for (const file of files.filter(isReferenceDoc)) {
    const text = read(file);
    if (text === null) continue;
    const here = posix.dirname(file);
    const report = (index, message) => failures.push(`${file}:${lineOf(text, index)}: ${message}`);

    for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1].replace(/#.*$/, "");
      if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      const path = posix.normalize(posix.join(here, target)).replace(/\/$/, "");
      if (!exists(path)) report(m.index, `link target ${m[1]} does not exist`);
    }
    for (const m of text.matchAll(/`([^`\s]+)`/g)) {
      const path = m[1].replace(/^\.\//, "").replace(/[:#].*$/, "").replace(/\/$/, "");
      if (!DOC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)) || /[*<>{}$]/.test(path)) continue;
      if (!exists(path) && !exists(posix.join(here, path))) report(m.index, `path ${m[1]} does not exist`);
    }
    for (const m of text.matchAll(/\b(trailbase_guest_common|trailbase_toss_identity)((?:::[A-Za-z_][A-Za-z0-9_]*)+)/g)) {
      const missing = missingRustItem(m[1], m[2].split("::").filter(Boolean), rustSources);
      if (missing) report(m.index, `${m[0]}: ${missing}`);
    }
    for (const m of text.matchAll(/(@trailbase-apps-in-toss-kit\/[a-z0-9-]+)((?:\/[a-z0-9-]+)*)(\/\{[a-z0-9,-]+\})?(\/\*?)?/g)) {
      const [, pkg, sub, braces] = m;
      const exports = packageExports[pkg];
      if (!exports) {
        report(m.index, `${pkg} is not a package in this repo`);
        continue;
      }
      if (!sub && !braces) continue;
      if (RETIRED_SUBPATHS.has(`${pkg}${sub}`)) continue;
      const names = braces ? braces.slice(2, -1).split(",").map((b) => `${sub}/${b}`) : [sub];
      for (const name of names) {
        const key = `.${name}`;
        const prefixOnly = !braces && m[4];
        const ok = prefixOnly ? exports.some((e) => e.startsWith(`${key}/`)) : exports.includes(key);
        if (!ok) report(m.index, `${pkg}${name}${prefixOnly ? "/*" : ""} is not exported by ${pkg}`);
      }
    }
  }
  return failures;
}

function isReferenceDoc(file) {
  if (!/\.(md|mdc|toml|ya?ml)$/.test(file)) return false;
  if (/(^|\/)CHANGELOG\.md$/.test(file)) return false;
  if (file.startsWith("data/upstream/") || file.startsWith(".sampo/changesets/") || file.startsWith(".github/")) return false;
  if (/^(Cargo|rust-toolchain|\.mise)\.toml$|\/Cargo\.toml$/.test(file)) return false;
  return true;
}

function missingRustItem(crate, parts, rustSources) {
  const dir = RUST_CRATES[crate];
  const source = rustSources[crate] ?? "";
  const [module] = parts;
  const declared = (name) => new RegExp(`\\b(?:fn|struct|enum|const|type|trait|static|mod|macro_rules!)\\s+${name}\\b`).test(source);
  const moduleOk = existsSync(join(REPO_ROOT, dir, `${module}.rs`)) || existsSync(join(REPO_ROOT, dir, module, "mod.rs")) || declared(module);
  if (!moduleOk) return `module ${module} does not exist in ${dir}`;
  const item = parts.at(-1);
  if (parts.length > 1 && !declared(item) && !new RegExp(`^\\s*${item}\\b`, "m").test(source)) {
    return `${item} is not declared in ${crate}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Consumer names

/** Consumer app names stay out of tracked files and PR commit messages. */
export function checkConsumerNames({ names, files, read, commitMessages = [] }) {
  const patterns = names.map((name, index) => ({ index, regex: nameRegex(name) }));
  const failures = [];
  for (const file of files) {
    const text = read(file);
    for (const { index, regex } of patterns) {
      if (regex.test(file)) failures.push(`${file}: path contains consumer name #${index + 1}`);
      if (text === null) continue;
      const match = regex.exec(text);
      if (match) failures.push(`${file}:${lineOf(text, match.index)}: contains consumer name #${index + 1}`);
    }
  }
  for (const { sha, message } of commitMessages) {
    for (const { index, regex } of patterns) {
      if (regex.test(message)) failures.push(`commit ${sha.slice(0, 12)}: message contains consumer name #${index + 1}`);
    }
  }
  return failures;
}

function nameRegex(name) {
  const body = name
    .trim()
    .split(/[-_. ]+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[-_. ]?");
  return new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, "i");
}

export function loadConsumerNames({ env = process.env, root = REPO_ROOT } = {}) {
  const fromEnv = (env.KIT_CONSUMER_NAME_DENYLIST ?? "")
    .split(/[\n,]/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (fromEnv.length > 0) return { names: fromEnv, source: "KIT_CONSUMER_NAME_DENYLIST" };
  const local = join(root, ".local-consumers.md");
  if (!existsSync(local)) return { names: [], source: null };
  const kit = new Set([basename(root), "trailbase-apps-in-toss-kit"]);
  const names = [...readFileSync(local, "utf8").matchAll(/`(\/[^`]+)`/g)]
    .map((m) => basename(m[1].replace(/\/+$/, "")))
    .filter((name) => name.length >= 4 && !kit.has(name));
  return { names: [...new Set(names)], source: ".local-consumers.md" };
}

// ---------------------------------------------------------------------------
// PR-range checks

/** A PR that changes one language of a doc changes the other one too. */
export function checkDocsChangedTogether(changed, files) {
  const tracked = new Set(files);
  const set = new Set(changed);
  const failures = [];
  for (const file of changed) {
    let twin = null;
    if (file.startsWith("docs/en/")) twin = `docs/ko/${file.slice(8)}`;
    else if (file.startsWith("docs/ko/")) twin = `docs/en/${file.slice(8)}`;
    else if (file.startsWith("data/upstream/")) continue;
    else if (file.endsWith("-ko.md")) twin = file.replace(/-ko\.md$/, ".md");
    else if (file.endsWith(".md") && (tracked.has(file.replace(/\.md$/, "-ko.md")) || set.has(file.replace(/\.md$/, "-ko.md")))) {
      twin = file.replace(/\.md$/, "-ko.md");
    }
    if (twin && !set.has(twin)) failures.push(`${file} changed without ${twin}`);
  }
  return failures;
}

/**
 * ait-rn is in maintenance mode: no new subpaths, and a new ait-rn runtime
 * export must also exist in ait-web (classified `same` in the migration map).
 */
export function checkAitRnFrozen({ baseMap, headMap, baseExports, headExports }) {
  const failures = [];
  for (const key of headExports) {
    if (!baseExports.includes(key)) {
      failures.push(`packages/ait-rn/package.json: new subpath ${key}; ait-rn takes no new subpaths, add it to ait-web`);
    }
  }
  const known = new Set();
  for (const [subpath, entry] of Object.entries(baseMap.subpaths ?? {})) {
    for (const name of exportNames(entry)) known.add(`${subpath}:${name}`);
  }
  for (const [subpath, entry] of Object.entries(headMap.subpaths ?? {})) {
    const same = new Set(entry.same ?? []);
    for (const name of exportNames(entry)) {
      if (!known.has(`${subpath}:${name}`) && !same.has(name)) {
        failures.push(
          `data/webview-migration-map.json: new ait-rn export ${subpath}:${name} is not in ait-web; ` +
            "ait-rn takes bug, security and migration fixes only",
        );
      }
    }
  }
  return failures;
}

function exportNames(entry) {
  return [...(entry.same ?? []), ...Object.keys(entry.replaced ?? {}), ...(entry.pending ?? []), ...(entry.sdk3 ?? [])];
}

// ---------------------------------------------------------------------------
// Runner

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

function git(args, root) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function readerFor(root) {
  return (file) => {
    const full = join(root, file);
    try {
      if (lstatSync(full).isSymbolicLink()) return null;
      const buffer = readFileSync(full);
      if (buffer.length > 2 * 1024 * 1024 || buffer.includes(0)) return null;
      return buffer.toString("utf8");
    } catch {
      return null;
    }
  };
}

function rustSourcesFor(root, files) {
  const sources = {};
  for (const [crate, dir] of Object.entries(RUST_CRATES)) {
    sources[crate] = files
      .filter((f) => f.startsWith(`${dir}/`) && f.endsWith(".rs"))
      .map((f) => readFileSync(join(root, f), "utf8"))
      .join("\n");
  }
  return sources;
}

function packageExportsFor(root, files) {
  const result = {};
  for (const file of files.filter((f) => /^(packages|services)\/[^/]+\/package\.json$/.test(f))) {
    const pkg = JSON.parse(readFileSync(join(root, file), "utf8"));
    result[pkg.name] = Object.keys(pkg.exports ?? { ".": true });
  }
  return result;
}

export function runRepoPolicy({ root = REPO_ROOT, base = null, env = process.env } = {}) {
  const files = git(["ls-files", "-z"], root).split("\0").filter(Boolean).filter((f) => existsSync(join(root, f)) || lstatExists(join(root, f)));
  const read = readerFor(root);
  const results = [];
  const add = (name, failures, note) => results.push({ name, failures, note });

  add("docs en/ko parity", checkDocsParity(files));
  const [modeLine] = git(["ls-files", "-s", "CLAUDE.md"], root).split("\n");
  const mode = modeLine?.split(/\s+/)[0];
  const target = mode === "120000" ? git(["cat-file", "-p", `:CLAUDE.md`], root).trim() : null;
  add("CLAUDE.md -> AGENTS.md", checkAgentsSymlink({ mode, target }));
  add("no secrets, certs, env files, .DS_Store", checkForbiddenFiles(files, read));
  const workflows = Object.fromEntries(files.filter((f) => f.startsWith(".github/workflows/")).map((f) => [f, read(f) ?? ""]));
  const dockerfiles = Object.fromEntries(files.filter((f) => /(^|\/)Dockerfile$/.test(f)).map((f) => [f, read(f) ?? ""]));
  add("Bun version pin", checkBunPin({ mise: read(".mise.toml") ?? "", packageJson: read("package.json") ?? "{}", workflows, dockerfiles }));
  add("Sampo action pin", checkSampoPin(read(SAMPO_WORKFLOW) ?? ""));
  add(
    "doc references resolve",
    checkDocReferences({ files, read, rustSources: rustSourcesFor(root, files), packageExports: packageExportsFor(root, files) }),
  );

  const { names, source } = loadConsumerNames({ env, root });
  let commitMessages = [];
  if (base) {
    commitMessages = git(["log", "--format=%H%x00%B%x01", `${base}..HEAD`], root)
      .split("\x01")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [sha, message] = entry.split("\0");
        return { sha, message: message ?? "" };
      });
  }
  if (names.length === 0) {
    add("no consumer app names", [], "skipped: set KIT_CONSUMER_NAME_DENYLIST or keep .local-consumers.md");
  } else {
    add("no consumer app names", checkConsumerNames({ names, files, read, commitMessages }), `${names.length} names from ${source}`);
  }

  if (base) {
    const mergeBase = git(["merge-base", base, "HEAD"], root).trim();
    const changed = git(["diff", "--name-only", `${mergeBase}...HEAD`], root).split("\n").filter(Boolean);
    add("docs change in both languages", checkDocsChangedTogether(changed, files));
    const show = (path) => {
      try {
        return git(["show", `${mergeBase}:${path}`], root);
      } catch {
        return null;
      }
    };
    const baseMap = JSON.parse(show("data/webview-migration-map.json") ?? "{}");
    const basePkg = JSON.parse(show("packages/ait-rn/package.json") ?? "{}");
    add(
      "ait-rn maintenance mode",
      checkAitRnFrozen({
        baseMap,
        headMap: JSON.parse(read("data/webview-migration-map.json") ?? "{}"),
        baseExports: Object.keys(basePkg.exports ?? {}),
        headExports: Object.keys(JSON.parse(read("packages/ait-rn/package.json") ?? "{}").exports ?? {}),
      }),
    );
  }
  return results;
}

function lstatExists(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

function parseArgs(argv) {
  const options = { base: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--base") options.base = argv[++i];
    else if (argv[i].startsWith("--base=")) options.base = argv[i].slice("--base=".length);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const results = runRepoPolicy(parseArgs(process.argv.slice(2)));
  let failed = 0;
  for (const { name, failures, note } of results) {
    const status = failures.length === 0 ? "ok  " : "FAIL";
    console.log(`${status} ${name}${note ? ` (${note})` : ""}`);
    for (const failure of failures) console.log(`     - ${failure}`);
    failed += failures.length;
  }
  if (failed > 0) {
    console.error(`\n${failed} repo policy failure(s).`);
    process.exit(1);
  }
}
