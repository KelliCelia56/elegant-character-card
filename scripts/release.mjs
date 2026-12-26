import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const read = (path) => readFileSync(path, "utf8");
const version = process.argv[2];
const tag = `v${version}`;
const current = JSON.parse(read("package.json")).version;
const versionFiles = ["package.json", "package-lock.json", "src/ecc-studio.html", "README.md"];

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.env.npm_config_dry_run === "true") {
  fail("如需预演，请在 GitHub Actions 中手动运行 publish.yml。");
}
if (process.argv.length !== 3 || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version)) {
  fail("请指定正式版本号，例如 npm run release -- 0.3.1");
}
if (git("branch", "--show-current") !== "main" || git("status", "--porcelain")) {
  fail("请先切换到 main，并提交或收起工作区的改动。");
}

const existingTag = git("tag", "--list", tag);
if (existingTag) {
  // 网络中断后允许重推同一提交，禁止移动已有标签。
  if (version !== current || git("rev-list", "-1", tag) !== git("rev-parse", "HEAD")) {
    fail(`标签 ${tag} 已存在，且与当前版本或提交不一致。`);
  }
} else {
  if (version.localeCompare(current, "en", { numeric: true }) <= 0) {
    fail(`新版本必须高于 ${current}。`);
  }

  const studio = read("src/ecc-studio.html");
  const badge = (value) => `<span class="status-mono">v${value}</span>`;
  if (!studio.includes(badge(current))) fail("离线编辑器版本与 package.json 不一致。");
  const readme = read("README.md").replaceAll(`/v${current}/src/`, `/${tag}/src/`);

  const args = [process.env.npm_execpath, "version", version, "--no-git-tag-version", "--ignore-scripts"];
  execFileSync(process.execPath, args, { stdio: "inherit" });
  const lock = JSON.parse(read("package-lock.json"));
  if (lock.version !== version || lock.packages[""].version !== version) {
    fail("npm 未同步 package-lock.json，请检查锁文件。");
  }
  writeFileSync("src/ecc-studio.html", studio.replace(badge(current), badge(version)), "utf8");
  writeFileSync("README.md", readme, "utf8");
  git("commit", "-m", `release: ${version}`, "--", ...versionFiles);
  git("tag", "-a", tag, "-m", `ECC ${tag}`);
}

try {
  const push = ["push", "--atomic", "--no-follow-tags", "origin", "main", `refs/tags/${tag}`];
  execFileSync("git", push, { stdio: "inherit" });
} catch {
  fail(`推送失败。本地已创建 ${tag}，解决推送问题后可重试 npm run release -- ${version}。`);
}
console.log(`已推送 ${tag}，请在 GitHub Actions 查看发布结果。`);
console.log("https://github.com/KelliCelia56/elegant-character-card/actions/workflows/publish.yml");
