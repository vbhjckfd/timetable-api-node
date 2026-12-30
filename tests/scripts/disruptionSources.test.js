import { afterEach, describe, expect, it, vi } from "vitest";
import { cityNews, nextState, rssItems, zaxidArticle } from "../../scripts/disruptionSources.js";

const page = (article, body = "") =>
  `<html><head><script type="application/ld+json">{"@type":"Organization","name":"ZAXID.NET"}</script>` +
  `<script type="application/ld+json">${JSON.stringify(article)}</script></head><body>${body}</body></html>`;

describe("zaxidArticle", () => {
  const article = { "@type": "NewsArticle", dateModified: "2026-12-20T09:32:56+02:00", articleBody: "Зокрема: Водночас" };

  it("reads the modified time from the JSON-LD and the text, lists included, from the page", () => {
    const html = page(
      article,
      `<ul><li>До теми</li></ul>
      <div id="newsSummary" class="newsSummary1639867">
        <h3>Вулиця Мазепи</h3>
        <p>Зокрема:</p>
        <div class="media_embed"><div><iframe src="x"></iframe></div></div>
        <ul>
         <li>автобуси № 46 та № 55а — вул. П.&nbsp;Орлика;</li>
         <li>автобуси № 12 &amp; № 34 — <a href="/x">вул. І. Миколайчука</a>.</li>
        </ul>
        <script>var ad = "реклама";</script>
        <p>Водночас автобуси № 7 продовжать курсувати.</p>
      </div>
      <div class="text_error">Якщо Ви виявили помилку</div>`,
    );
    expect(zaxidArticle(html)).toEqual({
      modified: "2026-12-20T09:32:56+02:00",
      body: [
        "Вулиця Мазепи",
        "Зокрема:",
        "- автобуси № 46 та № 55а — вул. П. Орлика;",
        "- автобуси № 12 & № 34 — вул. І. Миколайчука.",
        "Водночас автобуси № 7 продовжать курсувати.",
      ].join("\n"),
    });
  });

  it("throws when the page has no article, so a layout change fails the run instead of going quiet", () => {
    expect(() => zaxidArticle("<html>Перевірка з'єднання</html>")).toThrow(/NewsArticle/);
    expect(() => zaxidArticle(page(article))).toThrow(/newsSummary/);
    expect(() => zaxidArticle(page(article, `<div id="newsSummary"></div>`))).toThrow(/newsSummary/);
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

describe("cityNews", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const respond = (body, status) => vi.stubGlobal("fetch", async () => new Response(body, { status }));

  it("warns and reports no news when Google rate-limits the runner, so the rest of the run goes on", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    respond("Too Many Requests", 429);
    expect(await cityNews()).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^::warning::.*429/));
  });

  it("throws on any other HTTP error", async () => {
    respond("", 503);
    await expect(cityNews()).rejects.toThrow(/HTTP 503/);
  });

  it("lists the news of a good response", async () => {
    respond("<rss><item><title>Новина</title><link>https://news.google.com/a</link></item></rss>", 200);
    expect(await cityNews()).toEqual([{ title: "Новина", link: "https://news.google.com/a", published: "" }]);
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
