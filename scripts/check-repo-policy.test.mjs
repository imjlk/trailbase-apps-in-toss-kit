import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  SAMPO_ACTION,
  checkAgentsSymlink,
  checkAitRnFrozen,
  checkBunPin,
  checkChangesetCoverage,
  checkChangesetKeys,
  checkConsumerNames,
  checkDocReferences,
  checkDocsChangedTogether,
  checkDocsParity,
  checkForbiddenFiles,
  checkMigrationDocTables,
  checkSampoPin,
  checkUpstreamSdkDependencies,
  checkWebCoreSplit,
  loadConsumerNames,
  packageOwnersFor,
  REPO_ROOT,
  runRepoPolicy,
} from "./check-repo-policy.mjs";

const reader = (contents) => (file) => contents[file] ?? null;

test("docs parity needs matching en/ko filenames and an English twin for -ko.md", () => {
  assert.deepEqual(checkDocsParity(["docs/en/a.md", "docs/ko/a.md", "README.md", "README-ko.md"]), []);
  assert.deepEqual(checkDocsParity(["docs/en/a.md", "docs/en/b.md", "docs/ko/a.md", "docs/ko/c.md", "x/NOTES-ko.md"]), [
    "docs/en/b.md has no docs/ko/b.md",
    "docs/ko/c.md has no docs/en/c.md",
    "x/NOTES-ko.md has no English x/NOTES.md",
  ]);
});

test("a PR changes both languages of a doc", () => {
  const files = ["README.md", "README-ko.md", "AGENTS.md"];
  assert.deepEqual(checkDocsChangedTogether(["docs/en/a.md", "docs/ko/a.md", "README.md", "README-ko.md", "AGENTS.md"], files), []);
  assert.deepEqual(checkDocsChangedTogether(["docs/en/a.md", "README-ko.md", "data/upstream/x-ko.md"], files), [
    "docs/en/a.md changed without docs/ko/a.md",
    "README-ko.md changed without README.md",
  ]);
  assert.deepEqual(checkDocsChangedTogether(["README.md"], files), ["README.md changed without README-ko.md"]);
  assert.deepEqual(checkDocsChangedTogether(["packages/x/CHANGELOG.md"], ["packages/x/CHANGELOG.md", "packages/x/CHANGELOG-ko.md"]), []);
});

test("CLAUDE.md stays a symlink to AGENTS.md", () => {
  assert.deepEqual(checkAgentsSymlink({ mode: "120000", target: "AGENTS.md" }), []);
  assert.match(checkAgentsSymlink({ mode: "100644", target: null })[0], /must be a symlink/);
  assert.match(checkAgentsSymlink({ mode: "120000", target: "docs/x.md" })[0], /must point at AGENTS.md/);
});

test("forbidden files and secret-shaped content fail", () => {
  const files = [
    "a/.DS_Store",
    "certs/client.pem",
    "proxy/tls.KEY",
    ".env",
    ".env.production",
    "templates/x.env.example",
    ".env.example",
    "src/ok.ts",
    "src/leak.ts",
  ];
  const failures = checkForbiddenFiles(
    files,
    reader({
      "src/ok.ts": "const token = process.env.MTLS_PROXY_TOKEN;\n",
      "src/leak.ts": `x\n${"-----BEGIN"} PRIVATE KEY-----\n${"ghp"}_${"a".repeat(36)}\n`,
    }),
  );
  assert.deepEqual(failures, [
    "a/.DS_Store: tracked macOS Finder metadata",
    "certs/client.pem: tracked certificate or private key material",
    "proxy/tls.KEY: tracked certificate or private key material",
    ".env: tracked environment file",
    ".env.production: tracked environment file",
    "src/leak.ts:2: looks like a PEM private key",
    "src/leak.ts:3: looks like a GitHub token",
  ]);
});

test("Bun is pinned once across mise, packageManager, workflows and Dockerfiles", () => {
  const input = {
    mise: '[tools]\nbun = "1.4.5"\n',
    packageJson: JSON.stringify({ packageManager: "bun@1.4.5" }),
    workflows: { "w1.yml": 'env:\n  BUN_VERSION: "1.4.5"\n', "w2.yml": 'with:\n  bun-version: "1.4.5"\n' },
    dockerfiles: { Dockerfile: "FROM oven/bun:1.4.5-alpine\n" },
  };
  assert.deepEqual(checkBunPin(input), []);
  assert.deepEqual(
    checkBunPin({ ...input, workflows: { ...input.workflows, "w3.yml": "bun-version: 1.4.2\n" }, dockerfiles: { Dockerfile: "FROM oven/bun:1.5.0\n" } }),
    ["w3.yml: Bun 1.4.2 != .mise.toml 1.4.5", "Dockerfile: Bun 1.5.0 != .mise.toml 1.4.5"],
  );
  const reference = "env:\n  BUN_VERSION: \"1.4.5\"\njobs:\n  t:\n    steps:\n      - uses: oven-sh/setup-bun@v2\n        with:\n          bun-version: ${{ env.BUN_VERSION }}\n";
  assert.deepEqual(checkBunPin({ ...input, workflows: { "w4.yml": reference } }), []);
  assert.deepEqual(
    checkBunPin({
      ...input,
      workflows: {
        "w5.yml": "with:\n  bun-version: latest\n",
        "w6.yml": "env:\n  BUN_VERSION: 'canary' # moving\n",
        "w7.yml": "with:\n  bun-version: ${{ env.BUN_VERSION }}\n",
      },
    }),
    [
      "w7.yml: bun-version uses env.BUN_VERSION, which this workflow does not set",
      "w5.yml: Bun latest != .mise.toml 1.4.5",
      "w6.yml: Bun canary != .mise.toml 1.4.5",
    ],
  );
});

test("the Sampo action stays on the pinned SHA and tag", () => {
  const pinned = `      uses: ${SAMPO_ACTION.path}@${SAMPO_ACTION.sha} # ${SAMPO_ACTION.tag}\n`;
  assert.deepEqual(checkSampoPin(pinned), []);
  assert.match(checkSampoPin(`uses: ${SAMPO_ACTION.path}@0123456789abcdef0123456789abcdef01234567 # cargo-sampo-github-action-v0.19.0\n`)[0], /must stay at/);
  assert.match(checkSampoPin("uses: actions/checkout@v7\n")[0], /no Sampo action step/);
});

test("doc references to paths, Rust items and package subpaths must resolve", () => {
  const files = [
    "docs/en/guide.md",
    "docs/en/other.md",
    "templates/runner/README.md",
    "templates/runner/scripts/prepare.mjs",
    "crates/trailbase-guest-common/src/lib.rs",
    "crates/trailbase-guest-common/src/iap_orders.rs",
    "crates/trailbase-guest-common/src/keyring.rs",
  ];
  const ok = [
    "[other](other.md) [anchor](#x) [web](https://example.com) [Repository](../../)",
    "`docs/en/other.md` `templates/runner/` `packages/*/src`",
    "`trailbase_guest_common::iap_orders::mark_iap_order_completed_tx` `trailbase_guest_common::iap_orders::IapStatus::Paid`",
    "`trailbase_guest_common::KeyRing::new` `trailbase_guest_common::keyring::KeyRing`",
    "`@trailbase-apps-in-toss-kit/ait-web` `@trailbase-apps-in-toss-kit/ait-web/ads`",
    "`@trailbase-apps-in-toss-kit/trailbase-runtime/affiliate/{cache,service}` `trailbase-runtime/affiliate/*`",
    "`@trailbase-apps-in-toss-kit/ait-rn/share-reward` was retired.",
  ].join("\n");
  const bad = [
    "[gone](missing.md)",
    "`scripts/removed.mjs`",
    "`trailbase_guest_common::iap_orders::removed_fn`",
    "`trailbase_guest_common::no_such_module`",
    "`trailbase_guest_common::iap_orders::missing_module::mark_iap_order_completed_tx`",
    "`trailbase_guest_common::iap_orders::IapStatus::Refunded`",
    "[outside](../../../elsewhere.md)",
    "`@trailbase-apps-in-toss-kit/ait-web/nope`",
    "`@trailbase-apps-in-toss-kit/unknown`",
  ].join("\n");
  const read = reader({
    "docs/en/guide.md": `${ok}\n${bad}\n`,
    "templates/runner/README.md": "Copy `scripts/prepare.mjs` into the consumer.\n",
  });
  const failures = checkDocReferences({
    files,
    read,
    rustSources: {
      trailbase_guest_common: {
        "lib.rs": "pub mod iap_orders;\npub mod keyring;\npub use keyring::KeyRing;\n",
        "iap_orders.rs": "pub fn mark_iap_order_completed_tx() {}\npub enum IapStatus {\n    Paid,\n}\n",
        "keyring.rs": "pub struct KeyRing;\nimpl KeyRing {\n    pub fn new() -> Self { KeyRing }\n}\n",
      },
    },
    packageExports: {
      "@trailbase-apps-in-toss-kit/ait-web": [".", "./ads"],
      "@trailbase-apps-in-toss-kit/trailbase-runtime": ["./affiliate/cache", "./affiliate/service"],
      "@trailbase-apps-in-toss-kit/ait-rn": [".", "./ads"],
    },
  });
  assert.deepEqual(failures, [
    "docs/en/guide.md:8: link target missing.md does not exist",
    "docs/en/guide.md:14: link target ../../../elsewhere.md does not exist",
    "docs/en/guide.md:9: path scripts/removed.mjs does not exist",
    "docs/en/guide.md:10: trailbase_guest_common::iap_orders::removed_fn: removed_fn is not declared in trailbase_guest_common::iap_orders",
    "docs/en/guide.md:11: trailbase_guest_common::no_such_module: no_such_module is not declared in trailbase_guest_common",
    "docs/en/guide.md:12: trailbase_guest_common::iap_orders::missing_module::mark_iap_order_completed_tx: missing_module is not declared in trailbase_guest_common::iap_orders",
    "docs/en/guide.md:13: trailbase_guest_common::iap_orders::IapStatus::Refunded: Refunded is not a variant or associated item of trailbase_guest_common::iap_orders::IapStatus",
    "docs/en/guide.md:15: @trailbase-apps-in-toss-kit/ait-web/nope is not exported by @trailbase-apps-in-toss-kit/ait-web",
    "docs/en/guide.md:16: @trailbase-apps-in-toss-kit/unknown is not a package in this repo",
  ]);
});

test("consumer names fail in paths, contents and commit messages without echoing the name", () => {
  const failures = checkConsumerNames({
    names: ["sample-consumer", "other.app"],
    files: ["docs/en/a.md", "fixtures/sample_consumer.json", "docs/en/ok.md"],
    read: reader({
      "docs/en/a.md": "intro\nSeen in Sample Consumer last week.\n",
      "fixtures/sample_consumer.json": "{}",
      "docs/en/ok.md": "samples-consumer and xother.app stay allowed\n",
    }),
    commitMessages: [{ sha: "0123456789abcdef", message: "fix: port other-app retry" }],
    texts: { "PR body": "Seen in SAMPLE_CONSUMER." },
  });
  assert.deepEqual(failures, [
    "docs/en/a.md:2: contains consumer name #1",
    "fixtures/sample_consumer.json: path contains consumer name #1",
    "commit 0123456789ab: message contains consumer name #2",
    "PR body contains consumer name #1",
  ]);
  assert.ok(failures.every((failure) => !/sample|other/i.test(failure.replace(/fixtures\/sample_consumer\.json/, ""))));
});

test("consumer names load from the env first, then from .local-consumers.md basenames", () => {
  const root = mkdtempSync(join(tmpdir(), "repo-policy-"));
  assert.deepEqual(loadConsumerNames({ env: {}, root }), { names: [], source: null });
  writeFileSync(
    join(root, ".local-consumers.md"),
    "- Primary: `/work/apps/sample-consumer`\n- Kit: `/work/trailbase-apps-in-toss-kit/`\n- Short: `/w/ab`\n- Again: `/x/sample-consumer`\n",
  );
  assert.deepEqual(loadConsumerNames({ env: {}, root }), { names: ["sample-consumer"], source: ".local-consumers.md" });
  assert.deepEqual(loadConsumerNames({ env: { KIT_CONSUMER_NAME_DENYLIST: "a-app, b-app\nc-app" }, root }), {
    names: ["a-app", "b-app", "c-app"],
    source: "KIT_CONSUMER_NAME_DENYLIST",
  });
});

test("ait-rn takes no new subpaths and no RN-only exports", () => {
  const baseMap = { subpaths: { ads: { same: ["showAd"], replaced: { oldAd: "x" }, pending: ["loadAd"] } } };
  const sameMap = { subpaths: { ads: { same: ["showAd", "newShared"], replaced: { oldAd: "x" }, pending: ["loadAd"] } } };
  assert.deepEqual(checkAitRnFrozen({ baseMap, headMap: sameMap, baseExports: [".", "./ads"], headExports: [".", "./ads"] }), []);
  const rnOnly = { subpaths: { ads: { ...baseMap.subpaths.ads, pending: ["loadAd", "rnOnly"] }, extra: { pending: ["x"] } } };
  assert.deepEqual(checkAitRnFrozen({ baseMap, headMap: rnOnly, baseExports: [".", "./ads"], headExports: [".", "./ads", "./extra"] }), [
    "packages/ait-rn/package.json: new subpath ./extra; ait-rn takes no new subpaths, add it to ait-web",
    "data/webview-migration-map.json: new ait-rn export ads:rnOnly is not in ait-web; ait-rn takes bug, security and migration fixes only",
    "data/webview-migration-map.json: new ait-rn export extra:x is not in ait-web; ait-rn takes bug, security and migration fixes only",
  ]);
});

const OWNERS = [
  { key: "cargo/guest-common", prefixes: ["crates/guest-common/src/"] },
  { key: "cargo/identity", prefixes: ["crates/identity/src/"] },
  { key: "npm/@kit/web", prefixes: ["packages/web/src/", "packages/web/bin/"] },
];

test("a PR that changes shipped source adds a changeset naming the package", () => {
  const changesets = { ".sampo/changesets/a.md": "---\nnpm/@kit/web: minor\n---\n\nAdds a thing.\n" };
  assert.deepEqual(checkChangesetCoverage({ changed: ["packages/web/src/a.ts", "packages/web/test/a.test.ts"], changesets, owners: OWNERS }), []);
  assert.deepEqual(checkChangesetCoverage({ changed: ["packages/web/test/a.test.ts", "docs/en/a.md"], changesets: {}, owners: OWNERS }), []);
  assert.deepEqual(checkChangesetCoverage({ changed: ["crates/identity/src/lib.rs", "packages/web/bin/x.mjs"], changesets: {}, owners: OWNERS }), [
    "crates/identity/src/lib.rs changed but no added changeset names cargo/identity; run `sampo add`, or add a `Changeset: none` commit trailer",
    "packages/web/bin/x.mjs changed but no added changeset names npm/@kit/web; run `sampo add`, or add a `Changeset: none` commit trailer",
  ]);
  const fixedGroups = [["cargo/guest-common", "cargo/identity"]];
  const cargo = { ".sampo/changesets/b.md": "---\ncargo/guest-common: patch\n---\n\nFix.\n" };
  assert.deepEqual(checkChangesetCoverage({ changed: ["crates/identity/src/lib.rs"], changesets: cargo, owners: OWNERS, fixedGroups }), []);
  const optOut = [{ sha: "abc", message: "test: rename a fixture\n\nChangeset: none\n" }];
  assert.deepEqual(checkChangesetCoverage({ changed: ["crates/identity/src/lib.rs"], changesets: {}, owners: OWNERS, commitMessages: optOut }), []);
});

test("shipped source, bin and entrypoint scripts belong to their package", () => {
  const files = ["packages/trailbase-runtime/package.json", "crates/trailbase-guest-common/Cargo.toml"];
  const owners = Object.fromEntries(packageOwnersFor(REPO_ROOT, files).map((o) => [o.key, o.prefixes]));
  assert.deepEqual(owners["npm/@trailbase-apps-in-toss-kit/trailbase-runtime"], [
    "packages/trailbase-runtime/src/",
    "packages/trailbase-runtime/bin/",
    "packages/trailbase-runtime/entrypoint/",
  ]);
  assert.deepEqual(owners["cargo/trailbase-guest-common"], ["crates/trailbase-guest-common/src/"]);
});

test("changesets name real packages with a SemVer bump", () => {
  const packages = new Set(OWNERS.map((owner) => owner.key));
  assert.deepEqual(checkChangesetKeys({ changesets: { "a.md": "---\ncargo/guest-common: minor\nnpm/@kit/web: patch\n---\n\nx\n" }, packages }), []);
  assert.deepEqual(
    checkChangesetKeys({
      changesets: { "a.md": "---\nnpm/@kit/gone: patch\ncargo/identity: huge\n---\n", "b.md": "no front matter\n" },
      packages,
    }),
    ["a.md: npm/@kit/gone is not a package in this repo", 'a.md: cargo/identity has bump "huge"', "b.md: no package entries in the front matter"],
  );
  assert.deepEqual(checkChangesetKeys({ changesets: { "crlf.md": "---\r\ncargo/guest-common: patch\r\n---\r\n\r\nx\r\n" }, packages }), []);
});

test("migration tables list exactly the map's ait-rn subpaths", () => {
  const table = "| ait-rn subpath | WebView path | Gap |\n| --- | --- | --- |\n| `ait-rn/ads` | `ait-web/ads` | None |\n| `ait-rn/old` | - | - |\n";
  assert.deepEqual(checkMigrationDocTables({ mapSubpaths: ["ads"], docs: { "en.md": table.replace(/\| `ait-rn\/old`.*\n/, "") } }), []);
  assert.deepEqual(checkMigrationDocTables({ mapSubpaths: ["ads", "iap"], docs: { "ko.md": table } }), [
    "ko.md: migration table lacks ait-rn/iap",
    "ko.md: migration table lists unknown ait-rn/old",
  ]);
});

test("kit packages take the upstream SDKs as peers or dev dependencies only", () => {
  const ok = { peerDependencies: { "@apps-in-toss/framework": ">=2" }, devDependencies: { "@granite-js/react-native": "1" }, dependencies: { "@apps-in-toss/ait-format": "1" } };
  assert.deepEqual(checkUpstreamSdkDependencies({ "packages/a/package.json": JSON.stringify(ok) }), []);
  const bad = { dependencies: { "@apps-in-toss/web-framework": "3", "@toss/tds-mobile": "1", lodash: "4" } };
  assert.deepEqual(checkUpstreamSdkDependencies({ "packages/b/package.json": JSON.stringify(bad) }), [
    "packages/b/package.json: @apps-in-toss/web-framework in dependencies must be a peer or dev dependency; consumer apps own the SDK version",
    "packages/b/package.json: @toss/tds-mobile in dependencies must be a peer or dev dependency; consumer apps own the SDK version",
  ]);
  const optional = { optionalDependencies: { "@apps-in-toss/framework": "2" } };
  assert.deepEqual(checkUpstreamSdkDependencies({ "packages/c/package.json": JSON.stringify(optional) }), [
    "packages/c/package.json: @apps-in-toss/framework in optionalDependencies must be a peer or dev dependency; consumer apps own the SDK version",
  ]);
});

test("each ait-web feature subpath has an ait-core twin that its module imports", () => {
  const read = reader({
    "packages/ait-web/src/ads.ts": 'import { x } from "@trailbase-apps-in-toss-kit/ait-core/ads";\n',
    "packages/ait-web/src/back.ts": 'export function resolveBackStep() {}\nconst sdk = () => import("@apps-in-toss/web-framework");\n',
    "packages/ait-web/src/share.ts": "export const share = 1;\n",
    "packages/ait-web/src/diagnostics.ts": 'const sdk = () => import("@apps-in-toss/web-framework");\n',
  });
  const webExports = {
    ".": "./src/index.ts",
    "./package.json": "./package.json",
    "./ads": "./src/ads.ts",
    "./back": "./src/back.ts",
    "./share": "./src/share.ts",
    "./diagnostics": "./src/diagnostics.ts",
  };
  assert.deepEqual(checkWebCoreSplit({ webExports, coreExports: { "./ads": "x", "./share": "x" }, read }), [
    "ait-web exports ./back but ait-core has no ./back: put the platform-neutral policy in packages/ait-core and keep only the SDK binding in ait-web (or list a pure SDK binding in WEB_ONLY_SUBPATHS)",
    "packages/ait-web/src/share.ts does not import @trailbase-apps-in-toss-kit/ait-core/share",
  ]);
});

test("the checked-out repository passes its own tree checks", () => {
  const results = runRepoPolicy({ env: { KIT_CONSUMER_NAME_DENYLIST: "" } });
  const failing = results.filter((result) => result.failures.length > 0);
  assert.deepEqual(failing, []);
});
