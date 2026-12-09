import { describe, expect, it } from "vitest";
import { nextState, rssItems, zaxidArticle } from "../../scripts/disruptionSources.js";

const page = (article) =>
  `<html><head><script type="application/ld+json">{"@type":"Organization","name":"ZAXID.NET"}</script>` +
  `<script type="application/ld+json">${JSON.stringify(article)}</script></head><body></body></html>`;

describe("zaxidArticle", () => {
  it("reads the modified time and text from the NewsArticle JSON-LD", () => {
    const html = page({ "@type": "NewsArticle", dateModified: "2026-12-09T09:10:44+02:00", articleBody: "Ремонт вул. Мазепи" });
    expect(zaxidArticle(html)).toEqual({ modified: "2026-12-09T09:10:44+02:00", body: "Ремонт вул. Мазепи" });
  });

  it("throws when the page has no article, so a layout change fails the run instead of going quiet", () => {
    expect(() => zaxidArticle("<html>Перевірка з'єднання</html>")).toThrow(/NewsArticle/);
  });
});

describe("rssItems", () => {
  it("lists items with decoded titles", () => {
    const xml = `<rss><channel><title>Google Новини</title>
      <item><title>Рух &quot;тролейбусів&quot; &amp; автобусів - Львівська міська рада</title><link>https://news.google.com/a</link><pubDate>Tue, 08 Dec 2026 10:05:44 GMT</pubDate></item>
      <item><title>Інша новина</title><link>https://news.google.com/b</link><pubDate>Mon, 07 Dec 2026 13:46:00 GMT</pubDate></item>
    </channel></rss>`;
    expect(rssItems(xml)).toEqual([
      { title: 'Рух "тролейбусів" & автобусів - Львівська міська рада', link: "https://news.google.com/a", published: "Tue, 08 Dec 2026 10:05:44 GMT" },
      { title: "Інша новина", link: "https://news.google.com/b", published: "Mon, 07 Dec 2026 13:46:00 GMT" },
    ]);
  });

  it("throws on a feed that is not RSS", () => {
    expect(() => rssItems("<html>blocked</html>")).toThrow(/RSS/);
  });
});

describe("nextState", () => {
  const item = (link) => ({ title: link, link, published: "" });

  it("reports a change on the first run", () => {
    const r = nextState(null, { modified: "m1", items: [item("a")] });
    expect(r.changed).toBe(true);
    expect(r.fresh).toEqual([item("a")]);
    expect(r.state).toEqual({ zaxidModified: "m1", seen: ["a"] });
  });

  it("reports no change when the page and the feed are as before", () => {
    const r = nextState({ zaxidModified: "m1", seen: ["a"] }, { modified: "m1", items: [item("a")] });
    expect(r.changed).toBe(false);
    expect(r.fresh).toEqual([]);
  });

  it("reports a change when only the page was updated", () => {
    expect(nextState({ zaxidModified: "m1", seen: ["a"] }, { modified: "m2", items: [item("a")] }).changed).toBe(true);
  });

  it("reports only the news it has not seen, and keeps the seen list bounded", () => {
    const seen = Array.from({ length: 300 }, (_, i) => `old${i}`);
    const r = nextState({ zaxidModified: "m1", seen }, { modified: "m1", items: [item("old0"), item("new")] });
    expect(r.fresh).toEqual([item("new")]);
    expect(r.state.seen[0]).toBe("new");
    expect(r.state.seen).toHaveLength(300);
  });
});
