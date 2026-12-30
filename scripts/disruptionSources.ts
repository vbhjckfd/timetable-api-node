// Checks the places Lviv announces transport changes and says whether the
// disruptions monitor (.github/workflows/disruptions-monitor.yml) has news to
// read. A quiet run ends here, before any model is asked.
//
// Run: node scripts/disruptionSources.ts <state.json> <out dir>
// Writes <out dir>/sources.md and <out dir>/routes.txt for the model, updates
// state.json, and appends changed=true|false to $GITHUB_OUTPUT when set.
// A source that fails or changes its layout throws, so the job fails loudly;
// only a Google News rate limit is let through, as a warning.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** ZAXID.NET's running list of road works in Lviv; updated in place. */
export const ZAXID_URL =
  "https://zaxid.net/grafiki_remontiv_vulits_u_lvovi_yak_obyihati_karta_aktualni_remonti_dorig_u_lvovi_n1639867";
/** city-adm.lviv.ua blocks scripts with a bot check; Google News lists its news by title. */
export const CITY_NEWS_URL = "https://news.google.com/rss/search?q=site:city-adm.lviv.ua&hl=uk&gl=UA&ceid=UA:uk";
const ROUTES_URL = "https://api.lad.lviv.ua/routes.json";

/** Enough to cover several weeks of city news, so an item is never reported twice. */
const MAX_SEEN = 300;

export interface NewsItem {
  title: string;
  link: string;
  published: string;
}

export interface MonitorState {
  zaxidModified: string;
  seen: string[];
}

/**
 * The article's last update, from the page's NewsArticle JSON-LD, and its text,
 * from the page itself: the JSON-LD `articleBody` leaves out headings and lists,
 * and lists are where the detours of each route are.
 */
export function zaxidArticle(html: string): { modified: string; body: string } {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const article = [data].flat().find((x: any) => x?.["@type"] === "NewsArticle") as any;
    if (article?.dateModified) {
      return { modified: String(article.dateModified), body: zaxidBody(html) };
    }
  }
  throw new Error("zaxid.net: no NewsArticle with dateModified on the page");
}

/** The text of `<div id="newsSummary">`, one line per paragraph, heading or list item. */
function zaxidBody(html: string): string {
  const clean = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
  const start = clean.search(/<div\b[^>]*\bid="newsSummary"/);
  let depth = 0;
  let end = -1;
  if (start >= 0) {
    for (const m of clean.slice(start).matchAll(/<(\/?)div\b[^>]*>/g)) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        end = start + m.index;
        break;
      }
    }
  }
  const body = clean
    .slice(start, end)
    .replace(/\s+/g, " ")
    .replace(/<li\b[^>]*>/g, "\n- ")
    .replace(/<\/(?:p|li|ul|ol|div|h\d)>|<br\b[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((line) => decode(line).replace(/\s+/g, " "))
    .filter(Boolean)
    .join("\n");
  if (end < 0 || !body) throw new Error("zaxid.net: no text in #newsSummary on the page");
  return body;
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();

export function rssItems(xml: string): NewsItem[] {
  if (!/<rss[\s>]/.test(xml)) throw new Error("city news: the feed is not RSS");
  const tag = (item: string, name: string) => decode(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? "");
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => ({
    title: tag(item, "title"),
    link: tag(item, "link"),
    published: tag(item, "pubDate"),
  }));
}

/** What is new since the last run: the page changed, or news not seen before. */
export function nextState(
  prev: MonitorState | null,
  current: { modified: string; items: NewsItem[] },
): { changed: boolean; fresh: NewsItem[]; state: MonitorState } {
  const seen = new Set(prev?.seen ?? []);
  const fresh = current.items.filter((i) => !seen.has(i.link));
  const changed = prev?.zaxidModified !== current.modified || fresh.length > 0;
  return {
    changed,
    fresh,
    state: {
      zaxidModified: current.modified,
      seen: [...fresh.map((i) => i.link), ...(prev?.seen ?? [])].slice(0, MAX_SEEN),
    },
  };
}

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "lad.lviv.ua disruptions monitor" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`, { cause: res.status });
  return res.text();
}

/**
 * City news from Google News. GitHub's shared runner IPs get rate-limited now and
 * then: that run goes on without city news, which stays unseen for the next one.
 */
export async function cityNews(): Promise<NewsItem[]> {
  let feed: string;
  try {
    feed = await get(CITY_NEWS_URL);
  } catch (err) {
    if (!(err instanceof Error) || err.cause !== 429) throw err;
    console.log(`::warning::City news skipped this run: ${err.message}`);
    return [];
  }
  return rssItems(feed);
}

async function main(statePath: string, outDir: string) {
  const [zaxidHtml, items, routesJson] = await Promise.all([get(ZAXID_URL), cityNews(), get(ROUTES_URL)]);
  const zaxid = zaxidArticle(zaxidHtml);
  const prev: MonitorState | null = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : null;
  const { changed, fresh, state } = nextState(prev, { modified: zaxid.modified, items });

  mkdirSync(outDir, { recursive: true });
  const routes = (JSON.parse(routesJson) as { short_name: string; type: string; long_name: string }[])
    .map((r) => `${r.short_name}\t${r.type}\t${r.long_name}`)
    .join("\n");
  writeFileSync(join(outDir, "routes.txt"), `${routes}\n`);
  writeFileSync(
    join(outDir, "sources.md"),
    [
      `# ZAXID.NET: road works in Lviv`,
      `${ZAXID_URL}`,
      `Updated ${zaxid.modified}${prev?.zaxidModified === zaxid.modified ? " (unchanged since the last run)" : ""}`,
      ``,
      zaxid.body,
      ``,
      `# Lviv City Council news new since the last run (titles only; the site blocks scripts)`,
      ...(fresh.length ? fresh.map((i) => `- ${i.title} (${i.published}) ${i.link}`) : ["None."]),
      ``,
    ].join("\n"),
  );
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  console.log(`zaxid ${zaxid.modified}, ${fresh.length} new city news item(s), changed=${changed}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

if (import.meta.main) {
  const [statePath, outDir] = process.argv.slice(2);
  if (!statePath || !outDir) {
    console.error("Usage: node scripts/disruptionSources.ts <state.json> <out dir>");
    process.exit(1);
  }
  await main(statePath, outDir);
}
