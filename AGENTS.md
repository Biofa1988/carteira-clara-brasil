<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

<!-- AGENT-MEMORY:BEGIN -->
## Architecture rules
- Portfolio math (average price, dividend projections, goals, alert triggers) lives in pure functions in `src/lib/fii.ts` with tests in `src/lib/fii.test.ts`; UI only consumes them — keeps money rules testable.
- User data (assets, transactions, dividends, user_settings, price_alerts) is read/written from the browser Supabase client under RLS scoped to `auth.uid()`; signed-in pages live under `src/routes/_authenticated/` (client-only gate) — no server needed for CRUD.
- Live B3 quotes come only from the `getQuotes` server function (`src/lib/quotes.functions.ts`) calling brapi with the `BRAPI_TOKEN` secret; when the token is missing it returns `configured: false` and the UI falls back to manual price, then average price. Refresh cadence comes from `quoteRefreshMs` in `src/lib/fii.ts` (B3 hours); alert tickers are quoted too.
- Installability is manifest-only (`public/manifest.webmanifest` + icons, install button via `beforeinstallprompt`); no service worker or offline cache — avoids stale previews.
- The app is dark-only; all colors are tokens in `src/styles.css` (no light/dark toggle).
<!-- AGENT-MEMORY:END -->
