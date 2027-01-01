# Timetable API Node

<!-- mcp-name: io.github.vbhjckfd/lviv-public-transport -->

[![CI](https://img.shields.io/github/actions/workflow/status/vbhjckfd/timetable-api-node/ci.yml?branch=master&logo=github&label=CI)](https://github.com/vbhjckfd/timetable-api-node/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/vbhjckfd/timetable-api-node/codeql.yml?branch=master&logo=github&label=CodeQL)](https://github.com/vbhjckfd/timetable-api-node/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/vbhjckfd/timetable-api-node?logo=github)](https://github.com/vbhjckfd/timetable-api-node/releases/latest)
[![Last commit](https://img.shields.io/github/last-commit/vbhjckfd/timetable-api-node)](https://github.com/vbhjckfd/timetable-api-node/commits/master)
[![API docs](https://img.shields.io/badge/API_docs-Swagger_UI-85ea2d?logo=swagger&logoColor=black)](https://vbhjckfd.github.io/timetable-api-node/)
[![Node.js](https://img.shields.io/badge/node.js-26-43853d?logo=node.js&logoColor=white)](https://github.com/vbhjckfd/timetable-api-node/blob/master/.nvmrc)
[![License: MIT](https://img.shields.io/github/license/vbhjckfd/timetable-api-node?label=license)](https://github.com/vbhjckfd/timetable-api-node/blob/master/LICENSE)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-listed-6366f1?style=flat-square)](https://registry.modelcontextprotocol.io/v0/servers/io.github.vbhjckfd%2Flviv-public-transport/versions)

Express-based API for Lviv transport timetable data with a read-only MCP endpoint.

Install it in an AI assistant in one click: ChatGPT plugin, Claude directory connector, or the Telegram bot built on top of it.

[![Use in ChatGPT](https://img.shields.io/badge/ChatGPT-plugin-10a37f?logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0yMi4yODE5IDkuODIxMWE1Ljk4NDcgNS45ODQ3IDAgMCAwLS41MTU3LTQuOTEwOCA2LjA0NjIgNi4wNDYyIDAgMCAwLTYuNTA5OC0yLjlBNi4wNjUxIDYuMDY1MSAwIDAgMCA0Ljk4MDcgNC4xODE4YTUuOTg0NyA1Ljk4NDcgMCAwIDAtMy45OTc3IDIuOSA2LjA0NjIgNi4wNDYyIDAgMCAwIC43NDI3IDcuMDk2NiA1Ljk4IDUuOTggMCAwIDAgLjUxMSA0LjkxMDcgNi4wNTEgNi4wNTEgMCAwIDAgNi41MTQ2IDIuOTAwMUE1Ljk4NDcgNS45ODQ3IDAgMCAwIDEzLjI1OTkgMjRhNi4wNTU3IDYuMDU1NyAwIDAgMCA1Ljc3MTgtNC4yMDU4IDUuOTg5NCA1Ljk4OTQgMCAwIDAgMy45OTc3LTIuOTAwMSA2LjA1NTcgNi4wNTU3IDAgMCAwLS43NDc1LTcuMDcyOXptLTkuMDIyIDEyLjYwODFhNC40NzU1IDQuNDc1NSAwIDAgMS0yLjg3NjQtMS4wNDA4bC4xNDE5LS4wODA0IDQuNzc4My0yLjc1ODJhLjc5NDguNzk0OCAwIDAgMCAuMzkyNy0uNjgxM3YtNi43MzY5bDIuMDIgMS4xNjg2YS4wNzEuMDcxIDAgMCAxIC4wMzguMDUydjUuNTgyNmE0LjUwNCA0LjUwNCAwIDAgMS00LjQ5NDUgNC40OTQ0em0tOS42NjA3LTQuMTI1NGE0LjQ3MDggNC40NzA4IDAgMCAxLS41MzQ2LTMuMDEzN2wuMTQyLjA4NTIgNC43ODMgMi43NTgyYS43NzEyLjc3MTIgMCAwIDAgLjc4MDYgMGw1Ljg0MjgtMy4zNjg1djIuMzMyNGEuMDgwNC4wODA0IDAgMCAxLS4wMzMyLjA2MTVMOS43NCAxOS45NTAyYTQuNDk5MiA0LjQ5OTIgMCAwIDEtNi4xNDA4LTEuNjQ2NHpNMi4zNDA4IDcuODk1NmE0LjQ4NSA0LjQ4NSAwIDAgMSAyLjM2NTUtMS45NzI4VjExLjZhLjc2NjQuNzY2NCAwIDAgMCAuMzg3OS42NzY1bDUuODE0NCAzLjM1NDMtMi4wMjAxIDEuMTY4NWEuMDc1Ny4wNzU3IDAgMCAxLS4wNzEgMGwtNC44MzAzLTIuNzg2NUE0LjUwNCA0LjUwNCAwIDAgMSAyLjM0MDggNy44NzJ6bTE2LjU5NjMgMy44NTU4TDEzLjEwMzggOC4zNjQgMTUuMTE5MiA3LjJhLjA3NTcuMDc1NyAwIDAgMSAuMDcxIDBsNC44MzAzIDIuNzkxM2E0LjQ5NDQgNC40OTQ0IDAgMCAxLS42NzY1IDguMTA0MnYtNS42NzcyYS43OS43OSAwIDAgMC0uNDA3LS42Njd6bTIuMDEwNy0zLjAyMzFsLS4xNDItLjA4NTItNC43NzM1LTIuNzgxOGEuNzc1OS43NzU5IDAgMCAwLS43ODU0IDBMOS40MDkgOS4yMjk3VjYuODk3NGEuMDY2Mi4wNjYyIDAgMCAxIC4wMjg0LS4wNjE1bDQuODMwMy0yLjc4NjZhNC40OTkyIDQuNDk5MiAwIDAgMSA2LjY4MDIgNC42NnpNOC4zMDY1IDEyLjg2M2wtMi4wMi0xLjE2MzhhLjA4MDQuMDgwNCAwIDAgMS0uMDM4LS4wNTY3VjYuMDc0MmE0LjQ5OTIgNC40OTkyIDAgMCAxIDcuMzc1Ny0zLjQ1MzdsLS4xNDIuMDgwNUw4LjcwNCA1LjQ1OWEuNzk0OC43OTQ4IDAgMCAwLS4zOTI3LjY4MTN6bTEuMDk3Ni0yLjM2NTRsMi42MDItMS40OTk4IDIuNjA2OSAxLjQ5OTh2Mi45OTk0bC0yLjU5NzQgMS40OTk3LTIuNjA2Ny0xLjQ5OTdaIi8+PC9zdmc+)](https://lad.lviv.ua/chatgpt)
[![Use in Claude](https://img.shields.io/badge/Claude-connector-d97757?logo=claude&logoColor=white)](https://lad.lviv.ua/claude)
[![Use in Telegram](https://img.shields.io/badge/Telegram-@LvivLadBot-26a5e4?logo=telegram&logoColor=white)](https://t.me/LvivLadBot)

[![LightNow capabilities](https://lightnow.ai/badge/io.github.vbhjckfd/timetable-api-node)](https://lightnow.ai/servers/io.github.vbhjckfd/timetable-api-node)
[![vbhjckfd/timetable-api-node MCP server](https://glama.ai/mcp/servers/vbhjckfd/timetable-api-node/badges/score.svg)](https://glama.ai/mcp/servers/vbhjckfd/timetable-api-node)

[![timetable-api-node MCP server](https://glama.ai/mcp/servers/vbhjckfd/timetable-api-node/badges/card.svg)](https://glama.ai/mcp/servers/vbhjckfd/timetable-api-node)

## Requirements

- Node.js 26 (see `.nvmrc`)

## Run locally

```bash
nvm use
npm install
cp .env.dist .env
make import   # first run, and whenever the GTFS feed changes
make start
```

`make import` downloads the static GTFS feed (`gtfs-import-config.json`) and
writes the two stores the server reads: `database/Timetable` (LokiJS: stops,
routes, shapes, first-stop schedules) and `database/gtfs` (SQLite: trips and
calendars). Both are gitignored, so a fresh clone has no data until it runs.
`make import-slim` re-imports only the light tables into SQLite and leaves
`database/Timetable` alone.

### Configuration

All variables are optional; see `.env.dist`.

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `8080` | HTTP port. |
| `VEHICLES_LOCATION_URL` | `https://track.ua-gis.com/gtfs/lviv/vehicle_position` | GTFS-RT vehicle positions feed. |
| `TRIP_UPDATES_URL` | `https://track.ua-gis.com/gtfs/lviv/trip_updates` | GTFS-RT trip updates feed. |
| `MCP_PUBLIC_BASE_URL` | `https://api.lad.lviv.ua` | Base URL used in MCP metadata (icon URL). |
| `NEW_RELIC_LICENSE_KEY` | — | Enables New Relic APM (see [Monitoring](#monitoring)). |
| `NEW_RELIC_APP_NAME`, `NEW_RELIC_LOG_LEVEL` | `timetable-api-node`, `info` | New Relic agent settings. |
| `PULSE_WORKER_URL`, `PULSE_SIGNAL_SECRET` | — | Signal a Pulse worker on each `/stops/:code/timetable` request; both must be set. |
| `MCP_URL` | `https://api.lad.lviv.ua/mcp` | Only for the `timetable-mcp` stdio proxy: the remote endpoint it forwards to. |

## Test

```bash
nvm use && make test
```

## TypeScript

The code is TypeScript and runs straight from the `.ts` sources under Node's
built-in type stripping — there is no build step for the server, the GTFS
import or the scripts. That means only erasable syntax (no `enum`,
`namespace` or parameter properties), `import type` for type-only imports, and
relative imports that name the `.ts` file; `tsconfig.json` enforces all three.

```bash
npm run typecheck   # tsc, no emit
```

`npm run build` emits just `mcp/stdio.js`, the published `bin`: Node does not
strip types inside `node_modules`, so the npm package has to ship JavaScript.
It runs on `npm pack`/`npm publish`; the output is not committed.

`public/stopOverrides.js` is served to browsers as-is, so it stays JavaScript
and is type-checked from its JSDoc.

## Monitoring

New Relic APM, off unless `NEW_RELIC_LICENSE_KEY` is set. It also carries
errors and the custom metrics recorded through `utils/metrics.ts`.

New Relic runs as a preloaded agent, so `npm start` carries the flags:

```bash
node -r dotenv/config -r newrelic --import newrelic/esm-loader.mjs index.ts
```

`dotenv/config` is preloaded first so `.env` is populated before the agent
reads its configuration. The config file is `newrelic.cjs` (the agent is
CommonJS and this project is ESM) and holds no secrets — the key comes from the
environment. `/health` is excluded from transactions via `rules.ignore`.

The account is in the **EU** region; its license key starts with `eu01xx` and
the agent picks the collector from that prefix. Use the 40-character ingest
license key, not an `NRAK-...` user API key.

Cloud Run reads the key from Secret Manager:

```bash
gcloud run services update timetable-api-node --region=europe-north1 --project=timetable-252615 --set-secrets=NEW_RELIC_LICENSE_KEY=new-relic-license-key:latest
```

## MCP Server

This service exposes a public read-only MCP endpoint over Streamable HTTP. It speaks MCP revision **2026-07-28** (stateless: `server/discover`, a per-request `_meta` envelope, cacheable list results) and still serves 2025-era clients that open with `initialize` (2025-11-25 back to 2024-11-05).

- MCP endpoint: `/mcp`
- Server card: `/.well-known/mcp/server-card.json`
- Discovery hint: `/robots.txt` (non-standard comment hint)

Production deployment (see `cloudbuild.yaml` for Cloud Run) serves **REST and MCP** from **[api.lad.lviv.ua](https://api.lad.lviv.ua)**. The main site **[lad.lviv.ua](https://lad.lviv.ua)** is the public transport website (this repo still links there in HTML sitemap and tables for people, not for the API host). Use your own origin when running locally.

### LLM and `/mcp` flow

An MCP client (Claude, Cursor, or the MCP SDK) talks JSON-RPC over **Streamable HTTP** to `POST /mcp`. Tool handlers reuse the same Express actions as the REST API, backed by **LokiJS** timetable data, **GTFS** SQLite (via `gtfs`), and **live GTFS-RT** feeds (for example `track.ua-gis.com`).

```mermaid
graph LR;
  Client[LLM or MCP client] -->|JSON-RPC Streamable HTTP| Mcp["POST /mcp"];
  Mcp --> Tools[Tool handlers];
  Tools --> Actions[Express actions];
  Actions --> Loki[(LokiJS)];
  Actions --> Gtfs[(GTFS SQLite)];
  Actions --> Rt[GTFS-RT upstream];
  Loki --> Actions;
  Gtfs --> Actions;
  Rt --> Actions;
  Actions --> Tools;
  Tools --> Mcp;
  Mcp -->|MCP tool result| Client;
```

### Try the live API

[![MCP server card](https://img.shields.io/badge/MCP-server_card-6366f1?style=flat-square)](https://api.lad.lviv.ua/.well-known/mcp/server-card.json)
[![REST stops.json](https://img.shields.io/badge/REST-stops.json-222?style=flat-square)](https://api.lad.lviv.ua/stops.json)
[![REST routes.json](https://img.shields.io/badge/REST-routes.json-222?style=flat-square)](https://api.lad.lviv.ua/routes.json)

**MCP Inspector (local):** run `npx @modelcontextprotocol/inspector`, then open the UI with transport and server URL prefilled (from the [inspector README](https://github.com/modelcontextprotocol/inspector/blob/main/README.md)):

`http://localhost:6274/?transport=streamable-http&serverUrl=https%3A%2F%2Fapi.lad.lviv.ua%2Fmcp`

<details>
<summary><strong>Postman / curl: call a tool on production</strong></summary>

`POST https://api.lad.lviv.ua/mcp` with `Content-Type: application/json` **and** `Accept: application/json, text/event-stream` — the Streamable HTTP transport rejects a request that does not accept both. The server is stateless: there is no session, so `tools/call` works on its own without an `initialize` first. The response arrives as a single SSE `event: message` frame carrying the JSON-RPC result. This is the 2025-era request shape; a 2026-07-28 request also sends `MCP-Protocol-Version: 2026-07-28` and `Mcp-Method` headers, plus `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` in `params._meta`.

```bash
curl -s https://api.lad.lviv.ua/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_stop_realtime","arguments":{"stop_id":101}}}'
```

Example **`tools/call`** body shape:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "get_stop_realtime",
    "arguments": { "stop_id": 101 }
  }
}
```

Successful tool responses return a **natural-language text summary** inside MCP `content` items (`type: "text"`) — e.g. *"Stop «Площа Ринок»: 6 arrivals. Next: Т02 → «Пасічна» in 3 min."* The full structured payload is in the `structuredContent` field (for schema-aware clients). Each `structuredContent` payload follows one contract:

```json
{
  "view": "transit_realtime",
  "data": { "...": "tool-specific payload" },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.84, 24.03], "zoom": 14, "layers": { "stops": "data.stop", "vehicles": "data.arrivals" } } },
    { "type": "arrival_list", "data": { "source": "data.arrivals" } }
  ]
}
```

`ui_blocks` point into `data` instead of repeating it. A `map` block gives the centre and zoom, and `layers` maps `stops`, `vehicles` and `polylines` to a dot path in the result; every stop and vehicle there has `lat`/`lng`, vehicles also `bearing`. An `arrival_list` block names the arrivals array to render, already sorted by `arrival_minutes` (`null` = no ETA).

</details>

### Exposed tools

All tools are read-only. Stop IDs are the numeric codes on stop signs, returned as strings (`"707"`). Route names are the short names on vehicles (`"Т30"`, `"А1"`); Latin `"T30"`/`"A01"` work too, and a bare number is read as an internal route ID. An unknown route or vehicle returns `isError: true` with a hint on what to pass instead.

| Tool | Arguments | Returns |
|------|-----------|---------|
| `search_stops` | `query` (string, ≥ 2 chars), `limit` (1–25, default 10) | Stops whose Ukrainian or English name contains every query word (inflection-tolerant: `"опера"` finds «Театр опери та балету»; punctuation and Latin look-alike letters are ignored, so `"пл. ринок"` and `"Cихiв"` match), with `routes`. |
| `get_stops_around_location` | `latitude`, `longitude`, `radius_meters` (50–3000, default 500) | Stops near a point, nearest first, with `distance_meters` and `routes`. |
| `get_stop_realtime` | `stop_id`, `lowfloor_only` (default false) | Live arrivals: `route`, `direction` (destination), `vehicle_type`, `arrival_minutes`, vehicle position, `lowfloor`; `scheduled: true` marks timetable entries shown when no vehicle is predicted. |
| `find_routes_between` | `from_stop_id` or `from_lat` + `from_lng`; `to_stop_id` or `to_lat` + `to_lng`; `depart_at` or `arrive_by` (`"HH:MM"` Lviv time or ISO 8601, default now) | Routes within a 300 m walk of each stop end (600 m of a point), best first: direct `options` (`board_stop`, `alight_stop`, `destination`, `stops_count`, walk at each end) and `transfer_options` with exactly one interchange inside a 300 m stop cluster. Each option carries `schedule` (timetable estimate: `leave_at`, per-leg `board_at`/`alight_at`, `arrive_at`, `total_minutes`) and, when planning for now, `next_departures` (live, from the boarding stop). Suspended routes and stops a detour skips are left out; `walk_meters` when the ends are a short walk apart. |
| `get_route_static` | `route_name`, `include_shapes` (default false) | Name, type, colour, stop lists for both directions, first-stop timetable; polylines only on request. |
| `get_route_realtime` | `route_name`, `direction` (0 or 1, optional) | Vehicles on the route with `destination` and `next_stop` (`id`, `name`, ISO `arrival`); `headways` per direction: vehicle count, live `gaps_minutes` front to back, `scheduled_headway_minutes`. |
| `get_nearby_vehicles` | `latitude`, `longitude`, `radius_meters` (100–1000, default 500), `route`, `limit` (1–50, default 15), `lowfloor_only` (default false) | Live vehicles nearest first, with `destination` and `distance_meters`; `total` counts all in range. |
| `get_vehicle_info` | `vehicle_id` | One vehicle: position, route, `destination`, plate, upcoming stops (`id`, `name`, ISO times) not yet passed. |
| `get_disruptions` | `route`, `stop_id` (both optional) | Announced closures, detours (`detour.via` streets) and moved stops in force today. `get_stop_realtime`, `get_route_static`, `get_route_realtime` and `find_routes_between` also add a `disruptions` array when one touches their routes or stops. |
| `get_city_trains` | `station`, `date`, `after` (all optional) | Suburban trains at railway stations in Lviv and the suburbs a city bus reaches: number, route, time, the train's other calls in the city, announced changes. Without `station`, lists the stations. |

<details>
<summary><code>get_stop_realtime</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "stop": { "id": "61", "name": "Площа Ринок", "lat": 49.84146, "lng": 24.03227 },
    "arrivals": [
      {
        "route": "Т02",
        "direction": "Пасічна",
        "vehicle_type": "tram",
        "arrival_minutes": 3,
        "vehicle_id": "2393",
        "lat": 49.83461,
        "lng": 24.01672,
        "bearing": 60
      }
    ],
    "updated_at": "2026-09-23T09:01:21Z"
  },
  "ui_blocks": [
    {
      "type": "map",
      "data": { "center": [49.84146, 24.03227], "zoom": 14, "layers": { "stops": "data.stop", "vehicles": "data.arrivals" } }
    },
    { "type": "arrival_list", "data": { "source": "data.arrivals" } }
  ]
}
```

</details>

<details>
<summary><code>search_stops</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "query": "rynok",
    "stops": [
      {
        "id": "61",
        "name": "Площа Ринок",
        "lat": 49.84146,
        "lng": 24.03227,
        "eng_name": "Rynok square",
        "routes": ["Т01", "Т02"]
      }
    ],
    "updated_at": "2026-09-23T09:36:53Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.84146, 24.03227], "zoom": 14, "layers": { "stops": "data.stops" } } }
  ]
}
```

One stop name usually covers both sides of the street under different IDs; each is returned, and `routes` tells them apart. `get_stops_around_location` returns the same stop objects plus `distance_meters`.

</details>

<details>
<summary><code>find_routes_between</code> — example</summary>

Text summary: *"3 direct routes «Площа Ринок» → «Залізничний вокзал». Best: Т01 towards «Залізничний вокзал», 8 stops, board at «Руська» (137m walk)."*

```json
{
  "view": "transit_realtime",
  "data": {
    "from": { "id": "61", "name": "Площа Ринок", "stop_ids": ["10", "57", "58", "59", "61", "63", "855"] },
    "to": { "id": "118", "name": "Залізничний вокзал", "stop_ids": ["117", "118", "188", "189", "190", "191"] },
    "options": [
      {
        "route": "Т01",
        "vehicle_type": "tram",
        "direction": 0,
        "destination": "Залізничний вокзал",
        "board_stop": { "id": "58", "name": "Руська", "lat": 49.84186, "lng": 24.03408 },
        "alight_stop": { "id": "118", "name": "Залізничний вокзал", "lat": 49.839, "lng": 23.99677 },
        "stops_count": 8,
        "walk_to_board_meters": 137,
        "walk_from_alight_meters": 0
      }
    ],
    "transfer_options": [],
    "map_stops": [
      { "id": "58", "name": "Руська", "lat": 49.84186, "lng": 24.03408, "role": "board" },
      { "id": "118", "name": "Залізничний вокзал", "lat": 49.839, "lng": 23.99677, "role": "alight" }
    ],
    "updated_at": "2026-09-23T09:36:53Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.84043, 24.01543], "zoom": 13, "layers": { "stops": "data.map_stops" } } }
  ]
}
```

Each end covers every stop within a 300 m walk (`stop_ids`): a line's two directions often stop on opposite sides of a street under different names, as here, where Т01 towards the station leaves from «Руська», not «Площа Ринок». Options are ranked by stops plus walking (150 m of walking weighs as one stop), one per route and direction. A direction's last stop counts as a place to get off, not to board.

`transfer_options` hold trips with exactly one interchange, never more. Each has two `legs` (same fields as a direct option, minus the walks) and `transfer_walk_meters`: the interchange may be the same stop (0) or any stop within 300 m of where the first leg ends, so a cluster of stops around a square or junction works as one interchange. A line that already reaches the destination directly is never used as either leg, and a transfer costs as much as 5 extra stops in the ranking. Transfer options are listed (up to 5) when there is no direct route, or when they beat the best direct one. Both lists empty means the trip needs two or more transfers.

`map_stops` is the best trip's stops in riding order (a transfer option when one is listed, since those only appear when they beat every direct one), each with a `role`: `board`, `transfer` (same-stop interchange) or `transfer_alight` + `transfer_board` (walking interchange), and `alight`. The `map` block plots them, centred on the box around all of them (interchange included) with zoom 14–11 by its size.

</details>

<details>
<summary><code>get_route_static</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "route": { "name": "Т30", "long_name": "Університет - Городоцька - вул. Ряшівська", "color": "#EF88AA", "type": "trolleybus" },
    "stops": [
      [
        {
          "id": "101", "name": "Університет", "lat": 49.841, "lng": 24.003,
          "departures": ["05:30", "05:52"],
          "schedule": { "workday": ["05:30", "05:52", "06:10"], "saturday": ["07:00", "07:30"], "sunday": ["07:00"], "weekend": ["07:00", "07:30"] }
        },
        { "id": "707", "name": "Стадіон Сільмаш", "lat": 49.838, "lng": 24.021, "departures": [], "schedule": { "workday": [], "saturday": [], "sunday": [], "weekend": [] } }
      ],
      [
        { "id": "707", "name": "Стадіон Сільмаш", "lat": 49.838, "lng": 24.021, "departures": ["06:00"], "schedule": { "workday": ["06:00"], "saturday": [], "sunday": [], "weekend": [] } }
      ]
    ],
    "updated_at": "2026-09-23T09:01:12Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.841, 24.003], "zoom": 13, "layers": { "stops": "data.stops" } } }
  ]
}
```

`stops[0]` is direction 0 (outbound), `stops[1]` direction 1 (return). `departures` and `schedule` are populated for the **first stop of each direction**; other stops have empty arrays. `schedule.workday` is Monday–Friday, `schedule.saturday` / `schedule.sunday` the two weekend days (they can differ); `schedule.weekend` merges both and is kept for backward compatibility; `departures` keeps today's schedule for backward compatibility. With `include_shapes: true`, `data.shapes` holds one `[lat, lng]` polyline per direction and the map block adds `"polylines": "data.shapes"`.

</details>

<details>
<summary><code>get_route_realtime</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "route_name": "Т01",
    "destinations": ["Залізничний вокзал", "Погулянка"],
    "vehicles": [
      {
        "id": "5907",
        "direction": 0,
        "destination": "Залізничний вокзал",
        "next_stop": { "id": "118", "name": "Залізничний вокзал", "arrival": "2026-09-23T09:35:00.000Z" },
        "lat": 49.83947,
        "lng": 23.99566,
        "bearing": 126,
        "lowfloor": true
      }
    ],
    "updated_at": "2026-09-23T09:32:10Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.83947, 23.99566], "zoom": 13, "layers": { "vehicles": "data.vehicles" } } }
  ]
}
```

`route_name` is the canonical short name whatever form was passed. `direction` indexes `get_route_static`'s `stops` (0 = outbound, 1 = return) and `destinations`. `next_stop` is `null` when the feed has no trip update for the vehicle.

</details>

<details>
<summary><code>get_nearby_vehicles</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "center_lat": 49.8419,
    "center_lng": 24.0316,
    "radius_meters": 500,
    "total": 18,
    "vehicles": [
      {
        "id": "3422",
        "route": "Т01",
        "vehicle_type": "tram",
        "direction": 0,
        "destination": "Залізничний вокзал",
        "lat": 49.84154,
        "lng": 24.03364,
        "bearing": 258,
        "lowfloor": false,
        "distance_meters": 152
      }
    ],
    "updated_at": "2026-09-23T09:32:10Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.8419, 24.0316], "zoom": 15, "layers": { "vehicles": "data.vehicles" } } }
  ]
}
```

</details>

<details>
<summary><code>get_vehicle_info</code> — example</summary>

```json
{
  "view": "transit_realtime",
  "data": {
    "vehicle_id": "5907",
    "route": "Т01",
    "license_plate": "1238",
    "lat": 49.83947,
    "lng": 23.99566,
    "bearing": 126,
    "direction": 0,
    "destination": "Залізничний вокзал",
    "upcoming_stops": [
      { "id": "118", "name": "Залізничний вокзал", "arrival": null, "departure": "2026-09-23T09:35:00.000Z" },
      { "id": "188", "name": "Приміський вокзал", "arrival": "2026-09-23T09:35:49.000Z", "departure": null }
    ],
    "updated_at": "2026-09-23T09:32:10Z"
  },
  "ui_blocks": [
    { "type": "map", "data": { "center": [49.83947, 23.99566], "zoom": 15, "layers": { "vehicles": "data" } } }
  ]
}
```

`route` is the route short name, falling back to the opaque GTFS route ID only when the route is missing from the local data. Either value is accepted as `route_name` by `get_route_static` and `get_route_realtime`. `license_plate` is `null` when the feed has none.

</details>


### Prompts

Reusable instruction templates. `stop_id` is a positive integer or digits-only string.

| Prompt | Arguments | Use case |
|--------|-----------|----------|
| `plan-trip` | `from`, `to` | Routes between two named places (or stop IDs), direct or with one transfer, with live departures from the boarding stop. |
| `route-status` | `route_name` | Where a route's vehicles are right now, by direction. `route_name` supports completion. |
| `transit-map-view` | `stop_id` | Map-first rendering of live vehicles for a stop. |
| `transit-arrival-list` | `stop_id` | Arrival list for a stop, sorted by ETA and grouped by route. |
| `transit-hybrid-view` | `stop_id` | Map block first, arrival-list block second, with ETA values kept consistent across both. |

### Resources and resource templates

In addition to tools, the server exposes MCP **resources** for reference data that doesn't require a tool call:

| URI | Description |
|-----|-------------|
| `timetable://about` | Scope, usage, and data caveats for this server (Markdown) |
| `timetable://reference/tools` | Tools reference table (Markdown) |
| `timetable://reference/prompts` | Prompt templates catalog (Markdown) |
| `timetable://stop/{code}` | Static info for a stop by numeric code — name, coordinates, serving routes (JSON) |
| `timetable://route/{name}` | Static metadata for a route by short name — color, type, stop counts (JSON) |

`{name}` in `timetable://route/{name}` supports `completion/complete` ("t3" → "Т30", "a1" → "А01"). Unknown stops or routes fail with JSON-RPC error `-32602` and `data.uri` (resource not found, per MCP 2026-07-28).

### Security model

- Public read-only (no authentication).
- No mutating tools are exposed.
- `POST /mcp` is rate-limited to **60 requests/min per IP** (in-memory, resets on restart). Excess requests receive HTTP 429 with a JSON-RPC error body.
- Requests carrying `X-Internal-Key` equal to the `INTERNAL_API_KEY` env var (the lad.lviv.ua frontend server) skip every rate limit.
- `robots.txt` is only a best-effort discovery hint and not a protocol contract.

## REST API

All endpoints return JSON. `:code` is a numeric stop code; `:name` is a route short name (e.g. `T1`, `32A`) or numeric external ID.

### Stops

#### `GET /stops.json`

All stops as a JSON array, sorted by code.

- **Response:** array of `{ code, name, eng_name, location: [lat, lng], routes, sign, sign_pdf }`.

(`GET /stops` returns an HTML table instead.)

#### Per-stop route overrides

The upstream route list for a stop is sometimes behind reality. `GET /stops`
applies a stored override to its `Маршрути` column — removed routes shown red and
struck through, added ones green — and hangs the matching `?add=`/`?remove=` on
that row's SVG and PDF links in the `Табличка` (stop sign), `Мапа`
(network poster, `/:code/schema`) and `Панель` (`/:code/panel`) columns, which `offline.lad.lviv.ua` and
`pdf.lad.lviv.ua` both understand.

The route column is always clickable: click a route to drop or restore it, type
one into the `+` box to add it.

Overrides live in the browser's own `localStorage` (see
[`public/stopOverrides.js`](public/stopOverrides.js)), not on a server — no
account to edit through, no cache to purge, an edit applies at once. The trade
is scope: an override is visible only in the browser that made it, not to
anyone else who opens `/stops`.

`/stops.json` reports `sign` and `sign_pdf` without overrides applied.

#### `GET /stops/:code`

Single stop with live realtime timetable. Short-cached (5–10 s).

- **Optional:** `skipTimetableData=1` — omit live arrivals (long-cached response).
- **Response:** `{ code, name, eng_name, latitude, longitude, transfers, timetable }`.

#### `GET /stops/:code/timetable`

Live timetable only for a stop. Short-cached (5–10 s).

- **Response:** array of timetable items.

#### `GET /stops/:code/static`

Static stop info without live data. Long-cached (30 days).

- **Response:** `{ code, name, eng_name, latitude, longitude, transfers }`.

#### `GET /closest?latitude={lat}&longitude={lng}`

Nearby stops — same search as `get_stops_around_location`, for non-MCP clients.

- **Optional:** `radius` — meters, clamped between **50** and **3000** (default **1000**).
- **Response:** JSON array of `{ code, name, latitude, longitude, distance_meters }` (sorted by distance).

### Routes

#### `GET /routes.json`

All routes as a JSON array, sorted by short name.

- **Optional:** `full=1` — raw route objects from the timetable store (trip maps, shapes, departure maps; ~9 MB) instead of the list fields.
- **Response:** array of `{ external_id, short_name, long_name, color, type, stops_by_shape }` (~20 KB). `stops_by_shape` holds stop codes per direction, keyed `"0"` and `"1"`.

(`GET /routes` returns an HTML table, with links to each route's in-vehicle plate as SVG and PDF, and to its key-stops version where the line is long enough to have one.)

#### `GET /routes/static/:name`

Route shape, stop list, and metadata. Long-cached (30 days).

- **Response:** `{ id, color, type, route_short_name, route_long_name, stops: [[dir0…], [dir1…]], shapes }`.
- Each stop object: `{ code, name, loc, transfers, departures, schedule }`.
  - `departures` — today's departure times (HH:MM), populated only for direction 0 first stop. Kept for backward compatibility.
  - `schedule` — `{ workday: string[], saturday: string[], sunday: string[], weekend: string[] }` departure times by day type (`weekend` = Saturday ∪ Sunday, deprecated), populated only for direction 0 first stop.

#### `GET /routes/dynamic/:name`

Live vehicle positions for a route. Short-cached (10 s).

- **Response:** array of `{ id, direction, location: [lat, lng], bearing, speed, lowfloor }`. `speed` is m/s from the GPS unit, or `null` when not reported.

### Vehicles

#### `GET /vehicle/:vehicleId`

Live position and upcoming stop arrivals for one vehicle. Short-cached (5 s).

- **Response:** `{ location: [lat, lng], routeId, bearing, speed, direction, licensePlate, arrivals }`. `speed` is m/s from the GPS unit, or `null` when not reported.

#### `GET /vehicle-by-plate/:plate`

Look up a vehicle ID by its license plate. Short-cached (5 s).

- The plate is matched case-insensitively with spaces and dashes ignored (`BC-1234-AA`, `bc 1234 aa`, and `bc1234aa` are all equivalent).
- **Response:** `{ vehicleId }` — use the returned ID with `GET /vehicle/:vehicleId`.

#### `GET /transport?latitude={lat}&longitude={lng}`

Vehicles within 1 km of a point. Short-cached (10 s).

- **Response:** array of `{ id, route, routeId, direction, vehicle_type, color, location: [lat, lng], bearing, speed, lowfloor }`. `routeId` is usable as `:name` in `/routes/static/:name`; `direction` matches the index into `stops`/`shapes` (0 = outbound, 1 = return, null if unknown). `speed` is m/s or `null`.
- `regional=1` adds the oblast's regional buses that are on a trip and sent a fix in the last 5 minutes, marked `regional: true`. Their `id` and `routeId` work in no other endpoint. When their feed is down the answer has city vehicles only.

#### `GET /disruptions?route={name}&stop={code}&upcoming=1`

Closures, detours and moved stops the city announced that are in force today. The GTFS feed carries none of them. Cached 5 min at the CDN.

- Hand-curated in [`data/disruptions.json`](data/disruptions.json), checked against a schema at startup and in tests; add or edit an entry there and deploy. An entry is served from its `since` day through its `until` day (Kyiv time), so a stale one hides itself.
- `route` (Cyrillic or Latin short name) and `stop` (numeric code) are optional filters; with either, only entries touching it are listed.
- `upcoming=1` also lists entries announced for a later day (`since` after today), for posting a change before it starts.
- **Response:** `{ disruptions, updated_at }`. Each item: `{ id, kind, reason, since, until, until_text, routes, stops, alternatives, detour, note, source, url }`. `kind` is `suspended`, `detour`, `stop_moved` or `stop_closed`; `routes` and `alternatives` are `{ name, id }` (`name` like `Т33`, `id` the Latin form used in lad.lviv.ua URLs); `detour` is `{ via: [streets], skipped_stops: [codes] }` or `null`.

#### `GET /rail?upcoming=1` and `GET /rail/stations/{id}?date={YYYY-MM-DD}`

Suburban trains («Міська електричка») at the railway stations of Lviv and of the suburbs a city bus reaches (Зимна Вода, Підбірці, Зашків, Завадів, Дубляни), only trains with two or more such calls. Not city transport: timetable only, no live positions, city tickets not valid. Cached 5 min at the CDN.

- Timetable scraped from the railway's ElTrain site into [`data/rail.json`](data/rail.json) by `npm run rail:import` (run by hand and commit; the build never calls the railway). The stations are a fixed list in [`scripts/railImport.ts`](scripts/railImport.ts).
- Cancellations and extra trains go in [`data/railOverrides.json`](data/railOverrides.json), checked against a schema at startup; served from `since` through `until` like disruptions.
- `/rail` **response:** `{ stations, changes, timetable_scraped_at }`. Each station: `{ id, name, halt, lat, lng, no_trains }`; `no_trains` is true when no train to board there runs today or later.
- `/rail/stations/{id}` **response:** `{ date, station, calls, changes }`. Each call: `{ number, route, days, arrival, departure, stops, change }`, in time order, only trains to board here (a train whose last call in the zone is this station is left out); `stops` are the train's calls inside the city; `change` is the override id that added it. 404 for a station outside the list.
- `GET /rail/gtfs.zip`: the same timetable as a **GTFS static** feed (agency Львівська залізниця, `route_type` 2), for trip planners such as OpenTripPlanner, MOTIS or Transitous to combine with the city feed. Each trip is the train's part inside the city only; trains with one city stop and trains run «за вказівкою» are left out. Cancellations from `railOverrides.json` become `calendar_dates` removals, extra trains become trips of their own. Built once per process ([`services/railGtfs.ts`](services/railGtfs.ts)); cached 6 h at the CDN. No GTFS-RT: there is no live source for these trains.

#### `GET /stops/{code}/regional?date={YYYY-MM-DD}`

Regional (oblast) buses one can board at a city stop on a day (Lviv calendar date, default today). Timetable only: no live times, and city tickets are not valid. Cached 5 min at the CDN.

- **Response:** `{ code, date, departures }`. Each departure: `{ time, route, route_id, route_name, headsign, carrier, trip_id, boarding }`, in time order. `route` numbers repeat across the oblast, so `route_id` is the key. Buses ending their run at the stop are left out.
- `boarding` is `{ kind, name, meters }`. `kind: "pole"`: the bus stops at this pole. `kind: "station"`: it leaves from the bus station `name`, `meters` away, so a board should say so.
- An empty `departures` means no buses that day; **503** means the running build has no regional timetable. 400 for a malformed date, 404 for an unknown stop.
- The timetable is cut from `track.ua-gis.com/gtfs/loda` at build time ([`scripts/regionalTimetable.ts`](scripts/regionalTimetable.ts), `npm run regional:timetable` locally). A failure there only logs a warning: the city data still ships.
- Stops are matched in [`data/regionalStops.json`](data/regionalStops.json), written by `npm run regional:stops` ([`scripts/regionalStops.ts`](scripts/regionalStops.ts)) from distance and direction of travel. Rerun it when either feed's stops change, review the diff and commit. An entry's `shapes`, when present, are the only `shape_id`s that use that pole. Never match the feeds by stop code: the same code names unrelated stops.

#### `GET /trip?from_stop_id={code}&to_lat={lat}&to_lng={lng}&arrive_by={HH:MM}`

Routes from one place to another, direct or with one interchange: the `find_routes_between` MCP tool over REST, same arguments as query parameters and the same payload. Not cached.

- Each end is a stop code (`from_stop_id`, `to_stop_id`) or a point (`from_lat` + `from_lng`, `to_lat` + `to_lng`). Optional `depart_at` or `arrive_by`: `HH:MM` Lviv time today, or ISO 8601; default now.
- **Response:** `{ from, to, timing, options, transfer_options, map_stops, walk_meters?, disruptions?, updated_at }`. Each option has its legs, walks in metres and a timetable `schedule`; planning for now adds live `next_departures`.
- **Errors:** 400 for a missing, doubled or malformed end or time; 404 for an unknown stop or no stop within walking distance of a point.

### Service and discovery

| Endpoint | Returns |
|----------|---------|
| `GET /health` | `{ status: "ok" }`, or 503 while the timetable store is not loaded. Does not probe the upstream feed. |
| `GET /ping` | `{}` |
| `GET /openapi.yaml` (also `/.well-known/openapi.yaml`) | OpenAPI 3.0 description of the REST API ([browse in Swagger UI](https://vbhjckfd.github.io/timetable-api-node/)). |
| `GET /llms.txt`, `GET /INTEGRATION.md` | LLM-oriented overview and the [integration guide](INTEGRATION.md). |
| `GET /.well-known/ai-plugin.json`, `GET /.well-known/agent.json` | OpenAI plugin manifest and A2A agent card. |
| `GET /server.json`, `GET /smithery.json` | MCP Registry and Smithery manifests. |
| `GET /.well-known/openai-apps-challenge` | Domain-verification token for the ChatGPT plugin directory (package in `openai-plugin/`). |
| `GET /sitemap.xml` | Sitemap of the public `lad.lviv.ua` pages. |

## Deployment

Production runs on Cloud Run (`timetable-api-node`, `europe-north1`, project
`timetable-252615`) behind Cloudflare.

- **Image.** The Dockerfile imports the GTFS feed at build time
  (`gtfs-import.ts`, then `scripts/slim-gtfs-db.ts` empties the SQLite tables
  the server never reads), so every image carries its own data snapshot.
  `last-modified.txt` records the feed's `Last-Modified` header.
- **Cloud Build.** `cloudbuild.yaml` builds, pushes and deploys the image. A
  daily scheduled run sets `_DATA_REFRESH=1` and skips the whole build when
  the upstream `static.zip` is unchanged since the deployed revision.
- **Manual.** `make deploy` builds a `linux/amd64` image, pushes it and deploys
  it. `make smoke` checks a few production endpoints; `make clear-short-cache`,
  `clear-long-cache` and `clear-all-cache` purge Cloudflare by cache tag.
- **npm package.** `make publish` bumps the patch version (which also syncs
  `server.json` and `openapi.yaml`) and pushes the tag; the tag triggers
  `.github/workflows/publish.yml`, which publishes to npm and the MCP Registry.
  The package ships only the `timetable-mcp` stdio proxy.
