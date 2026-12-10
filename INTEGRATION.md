# Integration Guide

Lviv Public Transport API — integration recipes for common AI agent frameworks.

Base URL: `https://api.lad.lviv.ua`  
MCP endpoint: `https://api.lad.lviv.ua/mcp`  
OpenAPI spec: `https://api.lad.lviv.ua/openapi.yaml`  
No API key or authentication required.

---

## MCP (Model Context Protocol)

### Claude Code

```bash
claude mcp add --transport http lviv-timetable https://api.lad.lviv.ua/mcp
```

### Claude Desktop / claude.ai

Open **Settings → Connectors → Add custom connector** and paste `https://api.lad.lviv.ua/mcp`. No authentication is needed.

`claude_desktop_config.json` only takes stdio servers (`command`/`args`), not a `url` — to go through the config file instead, use the stdio entry below.

### ChatGPT

Paid plans (Plus, Pro, Business, Enterprise, Edu), on the web:

1. **Settings → Apps & Connectors → Advanced settings** → turn on **Developer mode**.
2. Back in **Apps & Connectors**, click **Create** (Business/Enterprise/Edu: an admin can also publish it to the whole workspace).
3. Name it (e.g. "Lviv transport"), set the MCP server URL to `https://api.lad.lviv.ua/mcp`, and authentication to **No authentication**.
4. In a chat, enable the connector from the **+** menu and ask, e.g. "When is the next tram at stop 707?"

ChatGPT shows the text and data of each result; whether it draws the `map` / `arrival_list` blocks is up to its UI. Menu names move between ChatGPT releases — if they differ, look for *Developer mode* and *custom connector / app*.

### OpenAI Responses API

```python
from openai import OpenAI

client = OpenAI()
response = client.responses.create(
    model="your-model",
    tools=[{
        "type": "mcp",
        "server_label": "lviv_transport",
        "server_url": "https://api.lad.lviv.ua/mcp",
        "require_approval": "never",  # every tool is read-only
    }],
    input="How do I get from Рясне-1 to Сихівська?",
)
print(response.output_text)
```

### Gemini

- **Gemini Enterprise** — an admin opens the Gemini Enterprise app in the Google Cloud console, goes to **Data stores → Add data store → MCP server** (custom MCP), and enters `https://api.lad.lviv.ua/mcp` with no authentication. Users then pick it as a source in chat.
- **Gemini app (consumer)** — adding a remote MCP server by URL is part of Gemini Spark (Google AI Ultra plan): add a custom connector and paste `https://api.lad.lviv.ua/mcp`.
- **Antigravity CLI and other Gemini-based agents** — register it as a remote (HTTP / streamable HTTP) MCP server with URL `https://api.lad.lviv.ua/mcp`; no headers or key needed.

As with ChatGPT, these menus are new and still moving; the constant is the URL and "no authentication".

### Cursor / Windsurf / other clients with remote MCP support

```json
{
  "mcpServers": {
    "lviv-timetable": {
      "url": "https://api.lad.lviv.ua/mcp"
    }
  }
}
```

### stdio-only clients (including Claude Desktop's config file)

```bash
npx timetable-api-node
```

Or pin the config:

```json
{
  "mcpServers": {
    "lviv-timetable": {
      "command": "npx",
      "args": ["-y", "timetable-api-node"]
    }
  }
}
```

The `npx` entry is a thin stdio proxy — it forwards every request to the live API, so there is no database or config to set up. npx still installs the package's npm dependencies on first run, so expect a short download. Set `MCP_URL` to point it at another deployment (default `https://api.lad.lviv.ua/mcp`).

### MCP Inspector (testing)

```bash
npx @modelcontextprotocol/inspector \
  --transport streamable-http \
  --url https://api.lad.lviv.ua/mcp
```

### MCP tools & arguments

All tools are read-only. Argument names are **exact** — pass them as shown.

| Tool | Arguments | Purpose |
|------|-----------|---------|
| `search_stops` | `query` (string), `limit` (int 1–25, optional) | Stop IDs by name — Ukrainian or English, partial, inflection-tolerant. |
| `get_stops_around_location` | `latitude`, `longitude` (numbers), `radius_meters` (int 50–3000, optional) | Stop IDs near a coordinate, with serving routes. |
| `get_stop_realtime` | `stop_id` (number or digit string), `lowfloor_only` (bool, optional) | Live arrivals at a stop: route, destination, minutes to arrival; `scheduled: true` marks timetable entries. |
| `find_routes_between` | `from_stop_id` or `from_lat` + `from_lng`; `to_stop_id` or `to_lat` + `to_lng`; `depart_at` or `arrive_by` (optional, `"HH:MM"` Lviv time or ISO 8601) | Routes from A to B, direct or with one interchange in a nearby-stop cluster: where to board, transfer and get off, live next departures, and a timetable estimate of when to leave and arrive. |
| `get_route_static` | `route_name` (string, e.g. `"T30"`), `include_shapes` (bool, optional) | Stop lists (both directions), first-stop timetable; polylines on request. |
| `get_route_realtime` | `route_name` (string), `direction` (0 or 1, optional) | Live vehicles on a route with destination and next stop; live gaps and timetable headway per direction. |
| `get_nearby_vehicles` | `latitude`, `longitude` (numbers), `radius_meters`, `route`, `limit`, `lowfloor_only` (optional) | Live vehicles near a coordinate, nearest first. |
| `get_vehicle_info` | `vehicle_id` (string) | One vehicle: route, destination, plate, upcoming stops with names. |
| `get_disruptions` | `route` (string), `stop_id` (optional) | Announced closures, detours and moved stops in force today. Stop, route and trip tools also add a `disruptions` array when one applies — mention it to the user. |
| `get_city_trains` | `station` (name or id), `date`, `after` (all optional) | Suburban trains at railway stations in Lviv and the suburbs a city bus reaches, from a time, with each train's calls in the city and announced changes. Timetable only: no live positions, city tickets not valid. Omit `station` to list the stations. |

Every tool result is JSON with three keys — `view`, `data` (the payload), and `ui_blocks` (ordered map/arrival-list rendering hints that point into `data`). Resolve a stop name with `search_stops`, or an address/coordinates with `get_stops_around_location`, before calling stop-based tools.

---

## LangChain (Python)

```python
from langchain_community.agent_toolkits.openapi.toolkit import RequestsToolkit
from langchain_community.utilities.requests import TextRequestsWrapper
from langchain_community.tools.json.tool import JsonSpec
import httpx, yaml

# Load spec
spec_text = httpx.get("https://api.lad.lviv.ua/openapi.yaml").text
spec = JsonSpec(dict_=yaml.safe_load(spec_text), max_value_length=4000)

toolkit = RequestsToolkit(
    requests_wrapper=TextRequestsWrapper(headers={}),
    allow_dangerous_requests=True,
)
tools = toolkit.get_tools()
```

Or use the `NLAToolkit` for natural-language-first access:

```python
from langchain_community.agent_toolkits.openapi.toolkit import OpenAPIToolkit
from langchain_community.utilities.requests import TextRequestsWrapper
from langchain.agents import AgentType, initialize_agent

toolkit = OpenAPIToolkit.from_llm(
    llm=your_llm,
    json_spec=spec,
    requests_wrapper=TextRequestsWrapper(headers={}),
    allow_dangerous_requests=True,
)
agent = initialize_agent(
    toolkit.get_tools(),
    your_llm,
    agent=AgentType.STRUCTURED_CHAT_ZERO_SHOT_REACT_DESCRIPTION,
    verbose=True,
)
agent.run("What buses are arriving at stop 707 in Lviv?")
```

### LangChain (JS/TS)

```typescript
import { OpenApiToolkit } from "langchain/agents/toolkits";
import { ChatOpenAI } from "@langchain/openai"; // or any LLM

const toolkit = await OpenApiToolkit.fromLLM(yourLLM, {
  openApiSpecUrl: "https://api.lad.lviv.ua/openapi.yaml",
});
const tools = toolkit.getTools();
```

---

## LlamaIndex (Python)

```python
from llama_index.tools.openapi import OpenAPIToolSpec
from llama_index.agent.openai import OpenAIAgent

tool_spec = OpenAPIToolSpec(url="https://api.lad.lviv.ua/openapi.yaml")
tools = tool_spec.to_tool_list()

agent = OpenAIAgent.from_tools(tools, verbose=True)
agent.chat("Find stops near latitude 49.84, longitude 24.03")
```

---

## OpenAI GPT Actions / Assistants API

1. Create a new GPT (or Assistant).
2. Under **Actions**, click **Import from URL** and paste:  
   `https://api.lad.lviv.ua/openapi.yaml`
3. Set authentication to **None**.
4. Save and test with: "What trams are running on route T30 right now?"

---

## Vercel AI SDK (JS/TS)

```typescript
import { openapi } from "@ai-sdk/openapi";
import { generateText } from "ai";

const tools = await openapi("https://api.lad.lviv.ua/openapi.yaml");

const { text } = await generateText({
  model: yourModel,
  tools,
  prompt: "When is the next bus at stop 707?",
});
```

---

## n8n

1. Add an **HTTP Request** node.
2. Set method to `GET`, URL to `https://api.lad.lviv.ua/stops/707/timetable`.
3. Connect to an **AI Agent** node (Tools Agent) and pass the response to your LLM.

Or use the built-in **OpenAPI** credential type with spec URL `https://api.lad.lviv.ua/openapi.yaml`.

---

## Direct REST (fetch / curl)

```bash
# Live arrivals at stop 707
curl https://api.lad.lviv.ua/stops/707/timetable

# Stops within 300m of a coordinate
curl "https://api.lad.lviv.ua/closest?latitude=49.8397&longitude=24.0297&radius=300"

# Live vehicles on route T30
curl https://api.lad.lviv.ua/routes/dynamic/T30

# Route static data (stops + polylines)
curl https://api.lad.lviv.ua/routes/static/32A
```

Full endpoint reference: [`/openapi.yaml`](https://api.lad.lviv.ua/openapi.yaml) or [`/llms.txt`](https://api.lad.lviv.ua/llms.txt).
