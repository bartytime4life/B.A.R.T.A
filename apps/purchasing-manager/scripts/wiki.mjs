// Turns the documents into the pages of the GitHub wiki. docs/README.md says which there
// are and in what order, and .github/workflows/wiki.yml runs this after a change on main.
//
//   node scripts/wiki.mjs <folder>
//
// The folder may be a copy of the wiki. Pages that someone wrote there by hand stay.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) =>
  readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const name = "bartytime4life/purchasing-manager";
const repo = "https://github.com/" + name;
const home = "docs/README.md";

// The index: its headings, and the documents in the table under each.
const groups = read(home)
  .split(/^## /m)
  .slice(1)
  .map((part) => ({
    title: part.slice(0, part.indexOf("\n")),
    links: [...part.matchAll(/^\| \[(.+?)\]\((.+?)\)/gm)].map(
      ([, title, to]) => ({ title, file: posix.join("docs", to) }),
    ),
  }));
// What only makes sense next to the code stays there.
const guide = /^(CHANGELOG|docs\/([\w-]+|(help|reference)\/[\w-]+))\.md$/;
const pages = new Map([[home, "Home"]]);
for (const { title, file } of groups.flatMap((group) => group.links))
  if (guide.test(file))
    pages.set(
      file,
      title.replace(/[^\p{L}\p{N} -]/gu, "").replaceAll(" ", "-"),
    );

// Full addresses, because a wiki page has no folder that a short one could start from.
function address(to, file) {
  if (/^(#|\w+:)/.test(to)) return to;
  const [path, heading] = to.split("#");
  const target = posix.join(posix.dirname(file), path);
  const end = heading ? "#" + heading : "";
  if (target === home) return repo + "/wiki" + end;
  if (pages.has(target)) return `${repo}/wiki/${pages.get(target)}${end}`;
  if (target === "README.md") return repo + end;
  if (/\.(png|gif|svg)$/.test(target))
    return `https://raw.githubusercontent.com/${name}/main/${target}`;
  const kind = statSync(join(root, target)).isDirectory() ? "tree" : "blob";
  return `${repo}/${kind}/main/${target}${end}`;
}

function page(file) {
  // The wiki puts the page's name above the text, so the title would be there twice. It
  // isn't said to know the colored notes, so they become plain quotes.
  const text = read(file)
    .replace(/^# .+\n+/, "")
    .replace(
      /^> \[!(\w)(\w+)\]$/gm,
      (_, first, rest) => `> **${first}${rest.toLowerCase()}**\n>`,
    );
  // Every second part is code, which stays as it is.
  return text
    .split(/(^ *```[^]*?^ *```$|`[^`\n]+`)/m)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(
            /(\]\(|\b(?:href|src|srcset)=")([^)"\s]+)/g,
            (_, before, to) => before + address(to, file),
          ),
    )
    .join("");
}

const list = (links) =>
  links.map(([title, to]) => `- [${title}](${to})\n`).join("");

export function build() {
  const made = (from, text) =>
    `<!-- Made from ${from}. Change it there, because this page is replaced. -->\n\n${text.trim()}\n`;
  const result = new Map(
    [...pages].map(([file, title]) => [title, made(file, page(file))]),
  );
  const menu = groups
    .map(({ title, links }) => [
      title,
      links.filter(({ file }) => pages.has(file)),
    ])
    .filter(([, links]) => links.length)
    .map(
      ([title, links]) =>
        `**${title}**\n\n` +
        list(links.map(({ title, file }) => [title, address(file, "")])),
    );
  result.set(
    "_Sidebar",
    made(
      home,
      `### [Purchasing Manager](${repo}/wiki)\n\n${menu.join("\n")}\n**More**\n\n` +
        list([
          ["One-page brief", repo + "/blob/main/docs/brief.pdf"],
          ["Code and downloads", repo],
          ["Report a problem", repo + "/issues"],
        ]),
    ),
  );
  result.set(
    "_Footer",
    made(
      "scripts/wiki.mjs",
      `[Purchasing Manager](${repo}) by [Barta AI Solutions LLC](https://bartaaisolutions.com/#contact). Every record in the pictures is made up. ` +
        `These pages come from the [guides in the repository](${repo}/tree/main/docs), so please change them there.`,
    ),
  );
  return result;
}

const folder = process.argv[2];
if (folder && process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(folder, { recursive: true });
  const result = build();
  // The first wiki had these pages. Their texts are in the guides now.
  const former =
    /^(Help|History|Install|Orders|Planning|Receiving|Recovery|Suite|Tour)\.md$/;
  for (const file of readdirSync(folder)) {
    if (!file.endsWith(".md") || result.has(file.slice(0, -3))) continue;
    const text = readFileSync(join(folder, file), "utf8");
    if (
      text.startsWith("<!-- Made from ") ||
      (former.test(file) && text.includes("/c360b85d1d20"))
    )
      rmSync(join(folder, file));
    else console.log("Not made from a guide, so it stays: " + file);
  }
  for (const [title, text] of result)
    writeFileSync(join(folder, title + ".md"), text);
  console.log(`Wrote ${result.size} pages to ${folder}`);
}
