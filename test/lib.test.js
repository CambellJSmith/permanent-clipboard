"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lib = require("../extension/lib.js");

const s = (text, title = "", id = undefined) => lib.normalizeSnippet({ text, title, id });

test("normalizeSnippets drops junk, keeps text exactly, fixes duplicate ids", () => {
  const list = lib.normalizeSnippets([
    { id: "a", title: "  Sig  ", text: "  Kind regards,\n  Sam  " },
    { id: "a", text: "second" },
    "plain string",
    { text: "   " },
    { title: "no text" },
    null,
    42,
  ]);
  assert.equal(list.length, 3);
  assert.equal(list[0].title, "Sig");
  assert.equal(list[0].text, "  Kind regards,\n  Sam  ");
  assert.notEqual(list[1].id, "a");
  assert.equal(list[2].text, "plain string");
  assert.deepEqual(lib.normalizeSnippets(undefined), []);
});

test("snippetLabel and snippetPreview", () => {
  const titled = s("123 Main Street\nSpringfield", "Home address");
  assert.equal(lib.snippetLabel(titled), "Home address");
  assert.equal(lib.snippetPreview(titled), "123 Main Street Springfield");

  const untitled = s("\n\n  Hello there,\n\nThanks for your email.\nBest");
  assert.equal(lib.snippetLabel(untitled), "Hello there,");
  assert.equal(lib.snippetPreview(untitled), "Thanks for your email. Best");

  const long = s("x".repeat(100));
  assert.equal(lib.snippetLabel(long, 10), "xxxxxxxxx…");
  assert.equal(lib.menuLabel(s("Fish & chips")), "Fish && chips");
});

test("filterSnippets matches every word in title or text", () => {
  const list = [s("123 Main Street", "Home address"), s("Kind regards, Sam", "Signature"), s("Main course: pasta")];
  assert.deepEqual(lib.filterSnippets(list, "main").map((x) => lib.snippetLabel(x)), ["Home address", "Main course: pasta"]);
  assert.deepEqual(lib.filterSnippets(list, "MAIN home").map((x) => lib.snippetLabel(x)), ["Home address"]);
  assert.equal(lib.filterSnippets(list, "  ").length, 3);
  assert.equal(lib.filterSnippets(list, "zzz").length, 0);
});

test("export then import round-trips", () => {
  const list = [s("one", "First"), s("two\nlines")];
  const imported = lib.parseImport(lib.exportJson(list));
  assert.deepEqual(imported.map((x) => [x.title, x.text]), [["First", "one"], ["", "two\nlines"]]);
});

test("parseImport accepts simple arrays and rejects other files", () => {
  assert.deepEqual(lib.parseImport('["a", {"title": "B", "text": "b"}, {"nope": 1}]').map((x) => x.text), ["a", "b"]);
  assert.throws(() => lib.parseImport("hello"), /isn't valid JSON/);
  assert.throws(() => lib.parseImport('{"foo": 1}'), /no list of snippets/);
});

test("mergeSnippets skips duplicate text and clashing ids", () => {
  const existing = [s("one", "", "id1"), s("two", "", "id2")];
  const incoming = [s("two", "", "x"), s("three", "", "id1"), s("three", "", "y"), s("four", "", "z")];
  const { list, added, skipped } = lib.mergeSnippets(existing, incoming);
  assert.deepEqual(list.map((x) => x.text), ["one", "two", "three", "four"]);
  assert.equal(added, 2);
  assert.equal(skipped, 2);
  assert.equal(new Set(list.map((x) => x.id)).size, 4);
});
