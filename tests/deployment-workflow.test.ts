import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const [checks, deploy = ""] = workflow.split("\n  deploy:\n");
const mainPush = "github.event_name == 'push' && github.ref == 'refs/heads/main'";

function assertInOrder(text: string, expected: string[]) {
  let end = 0;
  for (const value of expected) {
    const index = text.indexOf(value, end);
    assert.ok(index >= 0, `Expected next in workflow: ${value}`);
    end = index + value.length;
  }
}

test("PR and manual CI remain read-only and run the Node 24 checks", () => {
  assert.match(checks, /^on:\n  push:\n    branches:\n      - main\n  pull_request:\n  workflow_dispatch:\n/m);
  assert.match(checks, /^permissions:\n  contents: read$/m);
  assert.match(checks, /^          persist-credentials: false$/m);
  assert.match(checks, /^          node-version: '24'$/m);
  assertInOrder(checks, ["run: npm run check", "run: npm test", "run: npm run build", "run: npm run test:e2e"]);
  assert.doesNotMatch(checks, /secrets\.|pull_request_target|pages deploy|CLOUDFLARE_(?:API_TOKEN|ACCOUNT_ID)/);
});

test("only a successful, proven PR merge can publish the preflighted archive from its run", () => {
  assert.ok(deploy.includes(`    if: \${{ ${mainPush} && needs.check.outputs.merged-pr == 'true' }}`));
  assert.match(deploy, /^    needs: check$/m);
  assert.match(checks, /^      merged-pr: \$\{\{ steps\.provenance\.outputs\.matched \}\}$/m);
  assert.match(checks, /^      pull-requests: read$/m);
  const proven = "if: ${{ steps.provenance.outputs.matched == 'true' }}";
  assertInOrder(checks, [
    "run: npm run test:e2e",
    `if: \${{ ${mainPush} }}`,
    "id: provenance",
    "shell: bash",
    "GH_TOKEN: ${{ github.token }}",
    'gh api --paginate "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/pulls"',
    '.merge_commit_sha == $sha',
    '.merged_at != null',
    '.base.ref == "main"',
    '.base.repo.full_name == $repo',
    "::error::Could not confirm this commit as the result of a merged PR to main.",
    "exit 1",
    "matched=true",
    proven,
    "run: node scripts/check-release.mjs",
    proven,
    'tar -czf "$release/pages-dist.tar.gz" dist',
    "sha256sum pages-dist.tar.gz tools/package.json tools/package-lock.json > pages-dist.sha256",
    proven,
    "uses: actions/upload-artifact@",
    "name: ${{ steps.package.outputs.name }}",
    "${{ runner.temp }}/pages-release/pages-dist.tar.gz",
    "${{ runner.temp }}/pages-release/pages-dist.sha256",
    "${{ runner.temp }}/pages-release/tools/package.json",
    "${{ runner.temp }}/pages-release/tools/package-lock.json",
    "if-no-files-found: error",
  ]);
  assert.match(checks, /^      pages-artifact: \$\{\{ steps\.package\.outputs\.name \}\}$/m);
  assertInOrder(deploy, [
    "uses: actions/download-artifact@",
    "name: ${{ needs.check.outputs.pages-artifact }}",
    "sha256sum --check pages-dist.sha256",
    "tar -xzf pages-dist.tar.gz",
    'pages deploy dist --project-name=brechasrd --branch=main',
  ]);
  assert.doesNotMatch(deploy, /actions\/checkout|npm run build|workflow_run|continue-on-error/);
});

test("manual checks and reruns of different main commits cannot cancel release checks", () => {
  assert.match(checks, /^      group: ci-\$\{\{ github\.workflow \}\}-\$\{\{ github\.event_name \}\}-\$\{\{ github\.event_name == 'push' && github\.sha \|\| github\.ref \}\}$/m);
  assert.match(checks, /^      cancel-in-progress: true$/m);
});

test("production deploys queue without replacing pending work and only publish receives Pages secrets", () => {
  assert.match(deploy, /^    environment: production$/m);
  assert.match(deploy, /^    concurrency:\n      group: pages-production\n      queue: max$/m);
  assert.doesNotMatch(workflow, /^concurrency:/m, "workflow-wide cancellation must not interrupt a deploy");
  const [prepare, publish = ""] = deploy.split("\n      - name: Deploy to Cloudflare Pages\n");
  assert.doesNotMatch(prepare, /secrets\.|CLOUDFLARE_(?:API_TOKEN|ACCOUNT_ID)/);
  assertInOrder(prepare, [
    "npm ci --prefix ./tools --ignore-scripts --no-audit --no-fund",
    "GH_TOKEN: ${{ github.token }}",
    'gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main"',
    'if [[ "$main_sha" != "$GITHUB_SHA" ]]; then',
    "main has moved; this run will not deploy.",
    "exit 0",
    "current=true",
  ]);
  assertInOrder(publish, [
    "if: ${{ steps.head.outputs.current == 'true' }}",
    "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
    "CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}",
    'if [[ -z "$CLOUDFLARE_API_TOKEN" || -z "$CLOUDFLARE_ACCOUNT_ID" ]]; then',
    "exit 1",
    '"$RUNNER_TEMP/pages-release/tools/node_modules/.bin/wrangler" pages deploy dist --project-name=brechasrd --branch=main',
  ]);
});

test("the release actions and the shipped Wrangler dependency graph are immutable", () => {
  assert.deepEqual([...checks.matchAll(/^        uses: (\S+)/gm)].map((match) => match[1]), [
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02",
  ]);
  assert.deepEqual([...deploy.matchAll(/^        uses: (.+)$/gm)].map((match) => match[1]), [
    "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093",
  ]);
  assert.match(checks, /git show "\$GITHUB_SHA:\.github\/wrangler-tools\/\$file" > "\$release\/tools\/\$file"/);
  const load = (file: string) => JSON.parse(readFileSync(new URL(`../.github/wrangler-tools/${file}`, import.meta.url), "utf8"));
  const manifest = load("package.json");
  const lock = load("package-lock.json");
  assert.deepEqual(manifest.dependencies, { wrangler: "4.177.0" });
  assert.deepEqual(lock.packages[""].dependencies, manifest.dependencies);
  assert.equal(lock.packages["node_modules/wrangler"].version, "4.177.0");
  for (const [name, pkg] of Object.entries<{ resolved: string; integrity: string }>(lock.packages)) {
    if (name === "") continue;
    assert.match(pkg.resolved, /^https:\/\/registry\.npmjs\.org\//, name);
    assert.match(pkg.integrity, /^sha512-/, name);
  }
});
