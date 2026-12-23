// Validate local documentation. Optionally export to a clean, temporary wiki directory.
import {
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(resolve(root, name), "utf8");
const repo = "https://github.com/bartytime4life/purchasing-manager";
const pages = {
  Home: "Help center",
  Tour: "Client tour",
  Install: "Install and set up",
  Orders: "Buying and approvals",
  Receiving: "Receiving and returns",
  Planning: "Planning and risk",
  Suite: "Connect the suite",
  Recovery: "Backups and updates",
  Uninstall: "Uninstall and reinstall",
  Help: "Troubleshooting",
  History: "Project history",
};
const guides = Object.keys(pages).map((name) => "docs/guide/" + name + ".md");
const links = /(!?\[[^\]\n]*\]\()([^)\n]+)\)/g;
const files = ["README.md", "REFERENCE.md", "CONTRIBUTING.md", ...guides];
assert.deepEqual(
  readdirSync(resolve(root, "docs/guide")).sort(),
  guides.map((f) => posix.basename(f)).sort(),
);
let count = 0;
function target(file, href) {
  const [path, anchor] = href.split("#");
  return [
    path ? posix.normalize(posix.join(posix.dirname(file), path)) : file,
    anchor,
  ];
}
for (const f of files) {
  const content = read(f);
  assert.equal((content.match(/^```/gm) || []).length % 2, 0, f);
  for (const [, , href] of content.matchAll(links)) {
    if (/^https?:/.test(href)) continue;
    const [to, anchor] = target(f, href);
    assert.ok(
      !to.startsWith("../") && existsSync(resolve(root, to)),
      f + " -> " + href,
    );
    if (anchor) {
      const headings = [...read(to).matchAll(/^#+ (.+)$/gm)].map((m) =>
        m[1]
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9 _-]/g, "")
          .replaceAll(" ", "-"),
      );
      assert.ok(headings.includes(anchor), f + " -> " + href);
    }
    count++;
  }
}
console.log(
  files.length + " files checked, " + count + " internal references resolved.",
);
if (process.argv[2]) {
  const dest = resolve(process.argv[2]);
  assert.ok(!existsSync(dest), "Use a new output folder");
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const revision = git("rev-parse", "HEAD");
  assert.equal(
    git(
      "status",
      "--porcelain",
      "--",
      "docs",
      "README.md",
      "REFERENCE.md",
      "CONTRIBUTING.md",
    ),
    "",
    "Commit documentation before exporting",
  );
  mkdirSync(dest);
  const write = (name, content) =>
    writeFileSync(resolve(dest, name + ".md"), content.trim() + "\n");
  for (const [i, f] of guides.entries()) {
    const name = posix.basename(f, ".md");
    const md = read(f).replace(links, (original, start, href) => {
      if (/^https?:/.test(href)) return original;
      const [to, anchor] = target(f, href);
      const url = guides.includes(to)
        ? repo + "/wiki/" + posix.basename(to, ".md")
        : start.startsWith("!")
          ? "https://raw.githubusercontent.com/bartytime4life/purchasing-manager/" +
            revision +
            "/" +
            to
          : repo + "/blob/" + revision + "/" + to;
      return start + url + (anchor ? "#" + anchor : "") + ")";
    });
    const next = Object.keys(pages)[(i + 1) % guides.length];
    write(
      name,
      md +
        "\n\n---\n\n[Help center](" +
        repo +
        "/wiki) · [Next · " +
        pages[next] +
        "](" +
        repo +
        "/wiki/" +
        next +
        ")",
    );
  }
  write(
    "_Sidebar",
    "**PURCHASING MANAGER**\n\n" +
      Object.entries(pages)
        .map(([k, v]) => "- [" + v + "](" + repo + "/wiki/" + k + ")")
        .join("\n") +
      "\n\n[Repository](" +
      repo +
      ")",
  );
  write(
    "_Footer",
    "[Barta AI Solutions LLC](https://bartaaisolutions.com/) · [Guide sources](" +
      repo +
      "/tree/" +
      revision +
      "/docs/guide) · Examples use fictional records.",
  );
}
