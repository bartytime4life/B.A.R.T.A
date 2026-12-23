// Turns the guides in docs into wiki pages. On the way it checks every link, heading and
// picture in them, so it also runs on each pull request.
//   node .github/wiki/build.mjs <folder for the pages>
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, posix } from "node:path";

const root = join(import.meta.dirname, "../..");
const name = "bartytime4life/bartytime4life-Shipping---Receiving";
const repo = "https://github.com/" + name;
const out = process.argv[2];
if (!out) throw Error("Name the folder to write the pages to.");

const read = (file) => readFileSync(join(root, file), "utf8");
const guides = readdirSync(join(root, "docs"))
  .filter((f) => f.endsWith(".md"))
  .map((f) => "docs/" + f);
const checkedOnly = [
  "README.md",
  ".github/pictures/README.md",
  ".github/wiki/README.md",
];
const problems = [];

// Lines of a file, with whether each one is code. Links and headings in code don't count.
function* lines(text) {
  let fence = null;
  for (const line of text.split("\n")) {
    const mark = /^\s*(```+|~~~+)/.exec(line)?.[1];
    const code = fence !== null || !!mark;
    if (mark && !fence) fence = mark;
    else if (mark && line.trim() === fence) fence = null;
    yield { line, code };
  }
}

// The same names GitHub gives to headings.
const slug = (heading) =>
  heading
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
const anchors = {};
function anchorsOf(file) {
  if (anchors[file]) return anchors[file];
  const found = new Set();
  for (const { line, code } of lines(read(file))) {
    const heading = !code && /^#{1,6}\s+(.+?)\s*$/.exec(line)?.[1];
    if (!heading) continue;
    const base = slug(heading);
    let id = base;
    for (let n = 1; found.has(id); n++) id = base + "-" + n;
    found.add(id);
  }
  return (anchors[file] = found);
}

const title = (file) => /^# (.+)$/m.exec(read(file))[1];
const pages = new Map([["docs/README.md", "Home"]]);
for (const file of [...guides, "CHANGELOG.md"]) {
  if (pages.has(file)) continue;
  const page = title(file)
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .replace(/\s+/g, "-");
  if ([...pages.values()].some((p) => p.toLowerCase() === page.toLowerCase()))
    problems.push(`${file}: another page is also called ${page}`);
  pages.set(file, page);
}
const address = (file) =>
  repo + "/wiki" + (pages.get(file) === "Home" ? "" : "/" + pages.get(file));

// Where a link in `file` leads from the wiki. Reports one that leads nowhere.
function resolve(file, target) {
  if (/^[a-z]+:/i.test(target)) return target;
  const [path, anchor] = target.split("#");
  const dest = path ? posix.join(posix.dirname(file), path) : file;
  const end = anchor ? "#" + anchor : "";
  if (dest.startsWith("..") || !existsSync(join(root, dest)))
    problems.push(`${file}: ${target} doesn't exist`);
  else if (anchor && !(dest.endsWith(".md") && anchorsOf(dest).has(anchor)))
    problems.push(`${file}: ${target} has no such heading`);
  if (!path) return end;
  if (pages.has(dest)) return address(dest) + end;
  return /\.(png|gif)$/.test(dest)
    ? `https://raw.githubusercontent.com/${name}/main/${dest}`
    : `${repo}/blob/main/${dest}${end}`;
}

function convert(file) {
  const result = [];
  for (const { line, code } of lines(read(file))) {
    if (code) {
      result.push(line);
      continue;
    }
    // Same length, so that positions still fit the line.
    const plain = line.replace(/(`+).+?\1/g, (s) => " ".repeat(s.length));
    if (plain.includes("[["))
      problems.push(`${file}: a wiki reads [[ as a link: ${line.trim()}`);
    let text = "";
    let from = 0;
    for (const m of plain.matchAll(/(?:\]\(|\b(?:src|href)=")([^\s)"]+)/dg)) {
      const [start, end] = m.indices[1];
      text += line.slice(from, start) + resolve(file, m[1]);
      from = end;
    }
    if (/!\[\]\(/.test(plain) || /<img(?![^>]*\balt="[^"]+")/.test(plain))
      problems.push(`${file}: a picture has no description`);
    result.push(text + line.slice(from));
  }
  return result.join("\n");
}

// The wiki shows a page's name above it, so the first heading would be there twice.
const body = (file) => convert(file).replace(/^# .+\n+/, "");
const made = (file, text) =>
  `<!-- Made from ${file}. Change it there, because this page is replaced. -->\n\n${text.trim()}\n`;

const written = {};
for (const [file, page] of pages) written[page] = made(file, body(file));
const welcome = ".github/wiki/welcome.md";
written.Home = made(
  `${welcome} and docs/README.md`,
  convert(welcome) + "\n" + body("docs/README.md"),
);

// The list at the end of the help page is also the menu, without its explanations.
const menu = body("docs/README.md").split("## All the guides")[1];
written._Sidebar = made(
  "docs/README.md",
  `**[Home](${repo}/wiki)**\n\n` +
    [...menu.matchAll(/^(\*\*.+\*\*|- \[[^\]]+\]\([^)]+\))/gm)]
      .map(([line]) => (line.startsWith("**") ? `\n${line}\n` : line))
      .join("\n"),
);
written._Footer = made(
  ".github/wiki/build.mjs",
  `[Front page](${repo}) · [Report a problem](${repo}/issues) · Made from the guides in [docs](${repo}/tree/main/docs). Change them there.`,
);
for (const [file] of pages)
  if (file !== "docs/README.md" && !menu.includes(address(file) + ")"))
    problems.push(`docs/README.md: the list of guides leaves out ${file}`);
for (const file of checkedOnly) convert(file);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
mkdirSync(out, { recursive: true });
for (const [page, text] of Object.entries(written))
  writeFileSync(join(out, page + ".md"), text);
console.log(`${Object.keys(written).length} pages in ${out}`);
