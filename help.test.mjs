// The documents say what is really there: every guide, heading, link and picture
// they name exists, and the app shows their text safely and completely.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  addresses,
  find,
  guides,
  markdown,
  sections,
  slug,
  topics,
} from "./assets/help.mjs";
import { build } from "./scripts/wiki.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const read = (file) => readFileSync(join(root, file), "utf8");
const docs = (folder) =>
  readdirSync(join(root, folder))
    .filter((name) => name.endsWith(".md"))
    .map((name) => join(folder, name).replaceAll("\\", "/"));
// docs/alignment is shared with the other apps and has a test of its own.
const documents = [
  ...docs("."),
  ...docs("docs"),
  ...docs("docs/guide"),
  ...docs("docs/help"),
  ...docs("docs/reference"),
];
const library = guides.map((guide) => ({
  guide,
  parts: sections(read("docs/" + guide.file)),
}));

test("every guide is listed once and starts with its own title", () => {
  assert.deepEqual(
    [...docs("docs/help"), ...docs("docs/reference")].sort(),
    guides.map((g) => "docs/" + g.file).sort(),
  );
  assert.equal(new Set(guides.map((g) => g.id)).size, guides.length);
  const icons = read("assets/lucide.min.js");
  for (const { guide, parts } of library) {
    assert.equal(parts[0].title, guide.title, guide.file);
    assert.equal(
      parts.filter((p) => p.level === 1).length,
      1,
      guide.file + " has one title",
    );
    // Two headings with one name can't both be linked to.
    assert.equal(
      new Set(parts.map((p) => p.slug)).size,
      parts.length,
      guide.file + " repeats a heading",
    );
    const name = guide.icon.replace(/(?:^|-)(\w)/g, (_, c) => c.toUpperCase());
    assert.match(icons, new RegExp(`[.,{]${name}[:=]`), guide.icon);
  }
});

test("every page of the app has help that starts at a real heading", () => {
  const [, menu] = read("app.mjs").match(/^const nav = \{(.+?)^\};/ms);
  const pages = [...menu.matchAll(/^ {2}(?:"([^"]+)"|(\w+)):/gm)].map(
    (m) => m[1] ?? m[2],
  );
  assert.ok(pages.length > 20);
  for (const page of pages) {
    if (page === "Help") continue;
    assert.ok(topics[page], page + " has no help");
    const [id, part] = topics[page].split("/");
    const { parts } = library.find((l) => l.guide.id === id) ?? {};
    assert.ok(parts, topics[page]);
    if (part)
      assert.ok(
        parts.some((p) => p.slug === part),
        topics[page],
      );
  }
});

// Every address in a document, outside its code.
const links = (text) =>
  [
    ...text
      .replace(/^```.*?^```/gms, "")
      .replace(/`[^`\n]+`/g, "")
      .matchAll(
        /(!?)\[((?:!\[[^\]]*\]\([^)]*\)|[^\]])*)\]\(([^)\s]+)\)|<(img|a|source)\b([^>]*)>/g,
      ),
  ].flatMap(([, picture, words, to, tag, rest]) => {
    if (!tag)
      return [
        { to, alt: picture ? words : undefined },
        // A picture that is itself a link.
        ...links(picture ? "" : words),
      ];
    const value = (name) => rest.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
    return [
      {
        to: value("src") ?? value("srcset") ?? value("href"),
        alt: tag === "img" ? (value("alt") ?? "") : undefined,
      },
    ];
  });

test("every link, heading and picture in the documents exists", () => {
  const headings = {};
  const wrong = [];
  for (const document of documents)
    for (const { to, alt } of links(read(document))) {
      if (alt !== undefined && alt.length < 12)
        wrong.push(`${document}: ${to} needs a description`);
      // An address with a name and nothing in front, such as #top.
      if (!to || /^(https?|mailto):/.test(to)) continue;
      const [file, part] = to.split("#");
      const path = file
        ? relative(root, join(root, dirname(document), decodeURI(file)))
        : document;
      // GitHub's own pages, such as ../../wiki.
      if (path.startsWith("..")) continue;
      if (!existsSync(join(root, path))) wrong.push(`${document}: no ${to}`);
      else if (part) {
        const known = (headings[path] ??= [
          ...sections(read(path)).map((s) => s.slug),
          ...[...read(path).matchAll(/<a (?:id|name)="([^"]+)"/g)].map(
            (m) => m[1],
          ),
        ]);
        if (!known.includes(part)) wrong.push(`${document}: no heading ${to}`);
      }
    }
  assert.deepEqual(wrong, []);
});

test("the wiki has a page for every guide, and each link in it works", () => {
  const wiki = build();
  const name = "bartytime4life/purchasing-manager";
  const home = `https://github.com/${name}/wiki`;
  const from = [...wiki.values()].map(
    (text) => text.match(/^<!-- Made from (\S+)\. /)[1],
  );
  for (const { file } of guides) assert.ok(from.includes("docs/" + file), file);
  const menu = links(wiki.get("_Sidebar")).map(({ to }) => to);
  for (const [page, text] of wiki) {
    assert.match(page, /^[\w-]+$/);
    if (!/^(_|Home$)/.test(page)) assert.ok(menu.includes(`${home}/${page}`));
    assert.doesNotMatch(text, /^> \[!|\[\[/m, page);
    for (const { to } of links(text)) {
      const where = page + ": " + to;
      assert.match(to, /^(https?:|mailto:|#)/, where);
      const [address, part] = to.split("#");
      const other = address.startsWith(home)
        ? address.slice(home.length + 1) || "Home"
        : address
          ? null
          : page;
      if (other) assert.ok(wiki.has(other), where);
      if (other && part)
        assert.ok(
          sections(wiki.get(other)).some((s) => s.slug === part),
          where,
        );
      const [, file] =
        address.match(`/${name}/(?:blob/|tree/)?main/(.+)$`) ?? [];
      if (file) assert.ok(existsSync(join(root, file)), where);
    }
  }
});

test("a guide becomes complete pages with no marks left over", () => {
  for (const guide of guides) {
    const html = markdown(read("docs/" + guide.file), addresses(guide));
    const open = [];
    for (const [, end, tag] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)[^>]*>/g))
      if (end) assert.equal(open.pop(), tag, guide.file);
      else if (!["br", "hr", "img"].includes(tag)) open.push(tag);
    assert.deepEqual(open, [], guide.file);
    const words = html
      .replace(/<(pre|code)>.*?<\/\1>/gs, "")
      .replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(words, /\*\*|\]\(|\[!|`|\|[-:| ]+\||^#+ /m, guide.file);
    // Links go to the guides in the app, to GitHub or to the open web.
    for (const [, to] of html.matchAll(/href="([^"]+)"/g))
      assert.match(to, /^(#Help\/[\w-]+(\/[\w-]+)?|https?:.+)$/, guide.file);
    for (const [, src] of html.matchAll(/src="([^"]+)"/g))
      assert.match(src, /^\/docs\/images\/[\w-]+\.png$/, guide.file);
  }
});

test("text is never treated as part of the page", () => {
  assert.equal(
    markdown('A <script>alert(1)</script> & "more"'),
    "<p>A &#60;script&#62;alert(1)&#60;/script&#62; &#38; &#34;more&#34;</p>",
  );
  assert.doesNotMatch(
    markdown('![x"onerror="y](a"b) [z](c"d)', { link: String, image: String }),
    /"(onerror|b|d)/,
  );
  assert.equal(
    markdown("`<b>` and \\*this\\*"),
    "<p><code>&#60;b&#62;</code> and *this*</p>",
  );
});

test("Markdown keeps its shape", () => {
  assert.equal(
    markdown("1. One\n\n   More\n   - *a*\n2. **Two**"),
    "<ol><li><p>One</p><p>More</p><ul><li><em>a</em></li></ul></li><li><p><strong>Two</strong></p></li></ol>",
  );
  assert.equal(
    markdown("| A | B |\n| --- | --- |\n| `x\\|y` | <kbd>Ctrl</kbd> |"),
    '<div class="scroll"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><code>x|y</code></td><td><kbd>Ctrl</kbd></td></tr></tbody></table></div>',
  );
  assert.match(
    markdown("> [!TIP]\n> Try [this](#a)."),
    /^<div class="callout tip"><strong>.+<\/strong><p>Try <a href="#a">this<\/a>\.<\/p><\/div>$/,
  );
  assert.equal(slug("What's in **a** name, `v2`?"), "whats-in-a-name-v2");
});

test("search leads to the guide that answers", () => {
  const first = (query) => find(query, library)[0]?.guide.id;
  assert.equal(first("uninstall"), "uninstall");
  assert.equal(first("restore a backup"), "backups");
  assert.equal(first("install update"), "install");
  assert.equal(first("I forgot my password"), "people-and-access");
  assert.equal(first("How do I move to a new computer?"), "backups");
  assert.equal(first("connect ledger"), "connect-the-suite");
  assert.equal(first("vendor returns"), "buying");
  assert.deepEqual(find("  ", library), []);
  assert.deepEqual(find("zzzz", library), []);
});

test("the server hands out guides and pictures, and nothing beside them", async () => {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  process.env.PORT = port;
  process.env.PURCHASING_DB = ":memory:";
  delete process.env.PURCHASING_DATA_ROOT;
  const { server } = await import("./server.mjs");
  if (!server.listening) await once(server, "listening");
  // The address is sent as it stands, where fetch would tidy it up.
  const get = async (path) => {
    const sent = request({ host: "127.0.0.1", port, path, agent: false }).end();
    const [answer] = await once(sent, "response");
    answer.resume();
    await once(answer, "end");
    return [answer.statusCode, answer.headers["content-type"]];
  };
  try {
    for (const { file } of guides)
      assert.deepEqual(
        await get("/docs/" + file),
        [200, "text/markdown; charset=utf-8"],
        file,
      );
    assert.deepEqual(await get("/docs/images/overview.png"), [
      200,
      "image/png",
    ]);
    for (const path of [
      "/README.md",
      "/package.json",
      "/api.mjs",
      "/purchasing.sqlite",
      "/docs/alignment/outbox.md",
      "/docs/help/",
      "/docs/help/../../README.md",
      "/docs/help/..%2f..%2fREADME.md",
      "/docs/images/..\\..\\README.md",
      "/docs/images/overview.png/../../../api.mjs",
    ])
      assert.equal((await get(path))[0], 404, path);
  } finally {
    server.close();
  }
});
