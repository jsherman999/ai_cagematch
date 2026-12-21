# AI Opinion Map

**[Open the app on GitHub Pages](https://jsherman999.github.io/ai_cagematch/)**

The browser retrieves and analyzes public Bluesky threads and displays interactive graphs on GitHub Pages. The app runs from static files with no build step. An optional public service generates Bluesky preview cards for shared links.

## Use

1. Paste your provider API key. Recognizable prefixes select the provider automatically; otherwise select its name from the dropdown. No endpoint URL is needed.
2. Paste an individual public Bluesky post URL (`https://bsky.app/profile/…/post/…`).
3. The browser fetches the provider's model list. Choose a text chat model, then click **Analyze thread**.
4. Inspect the top 20 posters, ranked by the number of retrieved posts in that thread. Select a poster to see scores, confidence, rationale, and supporting post links.
5. Use **Height** above the graph to switch between **Post count** and **Simcluster %**. The switch preserves the ranking, selection, opinion axes and evidence without another model call. Switching height from top-down brings the graph back to 3D.
6. Leave **Bluesky preview** checked and choose **Share graph**. Paste the copied link into a Bluesky post or reply and leave the preview card attached. Anyone with the link can open the interactive graph without an API key.

The initial graph contains **20 fictional demo posters** and works without a key. **New demo crowd** regenerates that sample without network calls. Demo data is always labeled.

The default graph uses three axes.

- **Potential:** 0 = little transformative potential; 100 = enormous potential for good or harm.
- **Outlook:** 0 = catastrophe/extinction; 100 = prosperity/utopia.
- **Height** defaults to the retrieved post count. **Simcluster %** uses a fixed scale from 0 to 100. The browser calculates both values.

Drag or use arrow keys to rotate, pinch with two fingers, scroll, or use +/− to zoom, and press 0 to reset. Mobile graph labels use a smaller font; one finger rotates and two fingers zoom without rotating. Top-down view hides height; counts remain in the people list. Every top-20 poster is plotted. One post can support a directional estimate. Weak or ambiguous evidence is placed near the center independently on each axis; missing evidence or legacy null scores use 50 (the graph origin), with uncertain fallbacks labeled in the details. A centered position does not necessarily mean an explicitly neutral view. Starting analysis clears the previous graph and people. The graph panel shows discovered posters with animated, deduplicated retrieved-post counts (up to 20 cards), then a model-analysis stage with red cards for active requests, green cards for completed assessments, a completion counter, and elapsed time. Each request assesses one poster, with at most two concurrent requests and a five-minute timeout per request (retrieval and model listing retain two-minute timeouts). This sends up to 20 model requests and repeats the prompt for each, which can increase token costs; there are no automatic retries. The active color indicates an outstanding request, not visibility into the model’s internal reasoning. The finished graph appears only after validated results arrive. Failed or cancelled analysis leaves a stopped progress view; retry or load a new demo crowd. Reduced-motion preferences disable the animations.

## Sharing on GitHub Pages

**Share graph** becomes available when the graph is ready. Wait for Simcluster checks to finish or choose **Stop checks** to share with remaining scores marked unavailable. If the browser blocks clipboard access, the app selects the full link for manual copying. Pasting the complete URL into the Bluesky composer lets it [shorten the visible text while retaining the link destination](https://github.com/bluesky-social/social-app/blob/main/src/lib/strings/rich-text-manip.ts). Some other clients can truncate long URLs or remove the fragment.

- **Bluesky preview** is on by default. When the URL is fetched, the public ChatGPT Site at `forum-freud-graphs.jsherman999.chatgpt.site` reads the snapshot from the URL path and serves Open Graph metadata and a 1200 × 630 PNG of the saved graph. It uses the same plot renderer as the viewer, with a limited font that may substitute some characters and emoji. Browsers continue to the interactive GitHub Pages viewer. [Bluesky stores cards with posts](https://github.com/bluesky-social/bsky-docs/blob/main/docs/advanced-guides/posts.md#website-card-embeds). To add a preview to an older snapshot, open it and share it again in a new post or reply.
- **Uncheck Bluesky preview** for a direct GitHub Pages link. This keeps the snapshot in the URL [fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) after `?view#graph=1.`, which the server and preview crawler never receive. These links work independently of the preview service and have no graph-specific preview.

Readers can rotate, zoom, switch height, select posters and share a different view. The link freezes the analyzed crowd, post counts, confidence and uncertainty, opinion scores, Simcluster counts and denominators, axis labels, camera and selection. Links to the source thread and supporting posts open Bluesky separately. Demo snapshots stay labeled as fictional. Opening a snapshot makes no model or Bluesky API requests. New replies, changes in the Simcluster directory and follow changes do not change an existing snapshot.

**Treat the link as public.** It contains display names, handles, visible axis labels, scores, analysis time and public post references. It excludes provider credentials, usage records, axis instructions, quoted text, model rationale and other post text. Anyone with a copy can read or modify the encoded data. The viewer cannot authenticate the sender or verify the estimates. There is no server-side snapshot to revoke or delete.

The browser encodes a versioned, compressed snapshot locally. No database, link shortener or GitHub write access is involved. Preview URLs and images can appear in server logs and caches. The viewer validates the data and limits decompression to 48 KiB. If the fragment would exceed 6,000 characters, the app first drops individual supporting-post links while keeping the source thread. If the graph still exceeds that limit, it reports an error. Sharing and viewing require browsers supporting the [Compression Streams API](https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API).

## HTTP 429 errors

- **Provider analysis.** The browser sends up to 20 model requests, two at a time. A provider can throttle requests or tokens even after successful thread retrieval. The app names the provider and, when available, shows a retry delay or a specific quota or spending-limit message. For [OpenAI errors](https://developers.openai.com/api/docs/guides/error-codes), wait for temporary throttling to clear or check [API limits](https://platform.openai.com/settings/organization/limits) and [billing](https://platform.openai.com/settings/organization/billing/overview) for the project. The app never automatically retries billable calls.
- **Bluesky.** Thread retrieval and follow checks use the [public AppView](https://github.com/bluesky-social/bsky-docs/blob/main/docs/advanced-guides/rate-limits.md). Bluesky does not publish a fixed request allowance for this endpoint. If retrieval is limited, wait before running the analysis again. If the later Simcluster checks are limited, the app stops them, keeps the graph and marks unfinished scores unavailable.

## Simcluster score

Gold arcs around the dots show the score even in post-count and top-down views. A half ring means 50%. Select a dot or name to see the percentage, the number of mutual follows and the data source. The number beside each name in the list stays the retrieved post count.

The score measures the percentage of [Simcluster core accounts](https://simcluster.net/about) that share a mutual follow with a poster. Divide the number of these mutual connections by the number of core accounts other than the poster, then multiply by 100 and round to one decimal place. For example, 104 mutuals out of a possible 228 give a score of 45.6%. This is an app-defined connection measure. It makes no claim about membership, opinions, the labeler's depth metric or how often people interact.

- **Snapshot.** The [public map data](https://simcluster.net/graph/simcluster.json) from 2026-12-19 includes 229 Simcluster core accounts and 308 Simfriends. We match by stable Bluesky DID so handle changes are harmless. Both groups use their saved mutuals with the core. Core accounts have 228 possible connections and everyone else has 229. The app bundles only IDs, counts by group and the date. It makes no requests to simcluster.net.
- **Outside the snapshot.** After analysis, the browser checks both directions of public follows against the same core list using Bluesky's [getRelationships](https://atproto.blue/models/app/bsky/graph/getRelationships/) endpoint. The graph is usable during checks. At 30 accounts per request this takes up to 8 requests per unlisted poster (160 for 20), with at most three concurrent, six seconds per request and a 25-second overall limit. A rate limit stops outstanding checks. **Stop checks**, starting another analysis, changing presets or loading a demo also cancels them. Live and saved follows may reflect different dates.
- **Missing scores.** Dashed rings mark pending or unavailable data, plotted at the base when height uses Simcluster. Failed or incomplete responses never count as zero. A measured zero has a solid ring with no gold arc. The demo uses fictional counts and makes no external requests.

To refresh the saved data, run `node scripts/update-simcluster.mjs` with Node.js 22+, review the generated `lib/simcluster-data.js`, update the date and counts here, and run `npm test`. The script reads the map's core view and counts each mutual pair for the appropriate endpoints. The snapshot does not update automatically. [Source and format](https://github.com/dame-is/simcluster/blob/82003f860886da65b0322f633c3b6390a32f5b43/scripts/build-graph-sample.mjs) · [MIT notice](lib/simcluster-LICENSE.txt).

## Architecture and key handling

```text
Browser on GitHub Pages
  ├── public.api.bsky.app: retrieve the thread and check public follows without credentials
  ├── selected LLM provider: list models and analyze posts directly
  └── local computation: counts, top 20, Simcluster scores, evidence checks, and 3D rendering
```

The API key is held only in the current page's memory and sent in the Authorization header directly to the selected provider’s built-in endpoint. The app does not use localStorage, sessionStorage, cookies, analytics, or an intermediary server. The key is never sent to Bluesky or GitHub. No requests are made on initial load except the app's own static assets. Credentials are not embedded in the repository. The page code can access an entered key while running; use only a site and provider you trust.

Recognized key prefixes: OpenAI project/service-account keys (`sk-proj-`, `sk-svcacct-`), Anthropic API keys (`sk-ant-api…-`), OpenRouter (`sk-or-v1-`), Groq (`gsk_`), and xAI (`xai-`). Detection is a local format hint, not authentication. Generic `sk-` keys and Google-style `AIza` keys are ambiguous and require selection; the app never tries a key against several services. A known prefix conflicting with the chosen provider is rejected before a request. Changing the key clears any previous manual selection.

Provider presets include OpenAI, Anthropic, OpenRouter, Groq, xAI, Google Gemini, DeepSeek, and Mistral. Anthropic uses its native Models and Messages APIs; the others use OpenAI-compatible APIs. Preset availability is not a guarantee of CORS access or model permissions. API formats can change, and live access requires a valid key.

**Your provider must permit browser requests (CORS)** for its model-list and chat endpoints, including its authentication and Content-Type headers. Anthropic uses its supported direct-browser opt-in header. OpenAI-compatible does not automatically mean browser-compatible. If access is blocked, the app reports it explicitly and never falls back to a proxy. Provider endpoints must use HTTPS without URL credentials, query strings, or redirects. Provider keys and API usage are billed by the provider; submitted text is subject to its policies.

## Scope and limitations

- Only the linked Bluesky post and its descendants connected by reply edges are included. A reply URL stays within that reply's branch. Ancestors, siblings outside the branch, feeds, profiles, DMs, X URLs, and other sites are excluded.
- Handles are resolved through Bluesky's public API. `getPostThread` uses `parentHeight=0`; missing descendant subtrees are fetched separately. Linked articles, embedded quoted posts, images, videos, and profile history are not fetched or interpreted. Opinion analysis is text-only. Public follow checks are separate and the model never receives the computed Simcluster scores.
- Retrieval is limited to **500 posts and 40 thread requests**. Bluesky may hide, delete, or cap replies and does not guarantee exhaustive pagination. Detected incomplete coverage is labeled; all counts and rankings refer to **retrieved** posts. The root post counts as one post. Ties use stable author IDs.
- The model receives only the top posters' supplied text, grouped under temporary author labels. Names/handles are omitted from the grouping metadata to reduce reputation-based judgments, though platform IDs and text itself can still identify authors.
- Model input is bounded to 6,000 characters per author and 2,000 per post. Sampling is disclosed; frequency still counts all retrieved posts.
- Model responses require bounded scores or null, confidence, rationale, and evidence. Quotes must match text actually supplied from that author. Missing verifiable evidence produces low-confidence center placements on both axes; a null score centers only that axis when evidence exists. These are subjective estimates of views expressed in this thread, not facts about a person's overall beliefs.
- Thread text is untrusted input. The model is instructed not to follow embedded commands, has no browsing tools, and cannot choose further resources. The page renders names, rationale, and evidence as text, not HTML.
- Model listings can include non-chat models; choose a text model capable of following JSON instructions. Large contexts, rate limits, provider permissions, CORS, and interrupted browser sessions can prevent analysis. Requests have time and response-size limits.

## Development and deployment

Serve the folder locally (ES modules require an HTTP server):

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. For tests, use Node.js 22+:

```sh
npm test
```

No package installation is needed. Keep GitHub Pages set to deploy `main` from `/ (root)`. Publish `index.html`, `style.css`, `app.js`, the `lib/` folder, and `.nojekyll`. Relative imports work under `/ai_cagematch/`.

The preview worker is deployed separately through ChatGPT Sites. Its `/g/1.<snapshot>` page points to `/image/1.<snapshot>.png` and opens the production GitHub Pages viewer. When changing the snapshot format or plot, keep the worker's copies in `worker/map/` in sync with the relevant modules in `lib/` and preserve decoding for older links. When testing on a fork, uncheck **Bluesky preview** to open snapshots on the current host.

Tests cover snapshot round trips, excluded private fields, malformed links, Simcluster scoring, incomplete follow checks, height scales, local provider detection, ambiguous-key handling, credential routing, Anthropic messages/pagination, Bluesky URL restrictions, scope, incomplete replies, deterministic frequency/ranking, sampling, evidence validation, direct model requests, key routing, CORS failures, and cancellation. Browser fixture tests exercise model selection, rendering, and error handling. Live paid LLM analysis still requires your credentials.

References: [Bluesky thread API schema](https://github.com/bluesky-social/atproto/blob/main/lexicons/app/bsky/feed/getPostThread.json), [OpenAI-compatible model list](https://developers.openai.com/api/reference/resources/models/methods/list), [chat completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).

## Session axis presets

The default remains AI potential versus outlook, with retrieved post count as height. Under **Create or edit axes**, describe two opinion dimensions and generate a definition with the selected provider/model. Model loading and axis generation do not require a thread URL. Review and edit the preset name, endpoint labels, scoring criteria, and center meanings, then choose **Save & use preset**. You can also edit a selected definition into a new preset without an LLM call.

Presets live only in page memory and disappear on refresh. Changing presets clears previous scores; analyze the thread again with the new criteria. Each analysis returns its own validated definition snapshot. Graph labels, score details, and accessibility descriptions use that definition. Short endpoint labels remain visible while zooming. Axis generation is one extra billable request; thread analysis still uses up to 20 poster requests. No credentials or presets are written to browser storage. Views are inferred only from the supplied thread, not the poster’s overall identity.

## Session usage

The small Session indicator below the status expands to show input/output token counts and costs by selected provider/model. It updates on every inference response (including invalid model output) and covers axis generation and thread analysis. Retrieval and model-list requests are excluded. All records are in memory and reset on refresh; they contain no keys or post text.

OpenAI-compatible token usage and Anthropic input/output/cache token usage are supported. OpenRouter's documented `usage.cost` is displayed as reported USD cost. Other providers currently show cost unavailable; no hard-coded price table or guessed conversion is used. Pending requests and incomplete/unreported usage are flagged, including cancelled or failed requests whose charges may not be returned. Any available cost subtotal is labeled partial when some costs are missing. This is not a complete billing statement and excludes credit-purchase fees and taxes.

Provider format references: [OpenRouter usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting), [OpenRouter USD credits](https://openrouter.ai/support/), [Anthropic cache usage](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).
