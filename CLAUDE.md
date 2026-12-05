# CLAUDE.md

LaLira is a multi-user, Docker-hosted, very simple bookkeeping web app, a sibling of Recall (D:\Programming\LearningPortal) whose architecture and user handling it reuses. How every feature is meant to work is in `docs/spec.md`: read the section for a feature before changing it.

## Deliberate choices (don't "fix" these)

- **Simplicity is key** (the user's words): inline, fast flows over dialogs and extra steps.
- A position is only amount, date and description; the sign decides the direction. No In/Out switch anywhere, no position dialog.
- Amounts are stored as `long` minor units, never floating point. In and out are plain ink; only a negative balance is tinted.
- Email reports show only money in and out per account: never balances, single bookings or notes.
- Backups include every user's accounts as CSV, readable by admins; the user chose this and the Backups page says so.
- Conversion to the main currency is display only; everything stays stored in its own currency.
- Account colors: a fixed palette of 16, no red. Charts are never shown on phones.
- "Account" always means a ledger account; the person's login is a "user" with a Profile page. German UI: formal "Sie", Swiss spelling (ss), Swiss banking terms (Konto, Buchung, Dauerauftrag, Saldo, vorgemerkt, Eingang/Ausgang), «guillemets».
- No open sign-up; no sharing between users in v1 (keep the model open for it). No dedication line on the sign-in page.

## Commands

```
dotnet build LaLira.slnx                   # build everything
dotnet run --project src/LaLira.Web        # run the app locally (port 5336, data in ./data)
dotnet test tests/LaLira.Tests             # unit tests, incl. the German-translation check
dotnet ef migrations add <Name> --project src/LaLira.Core --startup-project src/LaLira.Web --output-dir Data/Migrations
```

## Git

Commit as `geeForceOne <1780268+geeForceOne@users.noreply.github.com>`, never with a real name or Gmail. The repo is public: never rewrite history. Secret here: databases, Data Protection keys, backups, `.env`, local settings.

## Architecture

- Business logic stays reusable by a future Android or iOS app, but this version is web-only: no mobile clients or public APIs until asked (the homepage widget endpoint is the one exception).
- **`LaLira.Core`** never depends on the web UI. Every query is scoped by the user's ID. Long-running methods take an `IProgress<string>?` and a `CancellationToken`; no console or UI I/O in Core.
- **`LaLira.Web`**: Blazor Server, interactive server render mode, prerendering off.
- **Scheduler**: a built-in hosted service (no Hangfire/Quartz) wakes every minute. Each job stores its next due time in the database and each occurrence is booked exactly once (idempotent, safe across crashes and restarts).
- Everything persistent lives under one data directory, the Docker volume `/data`, never in the image; paths come from `Storage__*` environment variables. The container runs on UTC; each user's time zone decides when their jobs run.
- Identity: email and password, email is the UserName; keep it open for external logins later.
- The SMTP password is encrypted with Data Protection; a value that can't be decrypted counts as "not set" and the UI asks for it again.

## Conventions

- **Verify external APIs, don't work from memory.** Check current official docs before coding against a library or service.
- **Shared dialogs.** Reusable, awaitable `ConfirmDialog`, `PromptDialog` and `Toast` components in `Components/Shared/`. Clicking outside a dialog never closes it; Cancel (or Escape where offered) does.
- **Hand-written CSS design system** in `wwwroot/css/app.css`, no component library. It looks and feels like professional accounting software: figures in tabular numerals and right-aligned. Dark-first with a light theme; each user picks Dark (default), Light or System in Settings, rendered as `<html data-theme>`. Responsive at desktop, tablet and phone widths. Every page uses the full page width (`--page-max`); only small controls size to their content.
- **Logo.** A balance line climbing over a ledger's double rule, with a gold coin at the newest value (the "lit dot", like Recall's). It is animated with four motions: draw, roll, tally, flip. The header logo plays one on hover, the sign-in logo plays one on load, and the busy indicator loops. Small sizes get thicker lines and the favicon gets its own simplified drawing. Nothing moves under `prefers-reduced-motion`.
- **Localized everything.** No hard-coded UI or email text. Texts are keyed by their English wording: `T["..."]`, `T["... {0}", x]` and `T.Plural(n, one, many)` (the `Texts` service; Core emails get a `Texts` for the recipient), with German in `src/LaLira.Core/Localization/de.json`. Core throws `InputException`/`NotFoundException` with an English message that pages translate. The test `EveryTextHasAGermanTranslation` fails when a German entry is missing. Numbers and dates are always formatted with the person's region format (`Format`, `Money`), never the server culture; money is stored as `long` cents.
- **Language per request.** `UserCultureProvider` sets the UI culture from the user's language and the culture from their region format; a circuit keeps the cultures it started with, so changing them reloads the page.
- **Dates and times are entered in the region format**: use `DateField` / `TimeField` (text fields parsed by `DateInput`, with the browser's picker behind a calendar button), never a bare `<input type="date">` or `type="time"`, which show the browser's language instead.
- **Table cells are never `display: flex`** (it breaks the row lines); put a `<div class="row-actions">` inside the cell.
- **Migrations are never regenerated or edited once they exist**, not even before the first release: the user's local `./data` database records them by ID. A schema change is always a new migration (2026-10-14: regenerating InitialCreate broke the user's dev database with "table already exists").
- **Gotcha:** numbers written into SVG attributes must use the invariant culture (`FormattableString.Invariant`, `ToString(CultureInfo.InvariantCulture)`); with de-DE formatting "6.2" becomes "6,2" and the shape disappears.
- **Gotcha:** a component callback passed as a plain `Func<...>` (not EventCallback) doesn't re-render the parent; call StateHasChanged after it changes state.
- **Gotcha:** don't name a component parameter `Assets`; it collides with `ComponentBase.Assets` (since .NET 10).
- **Gotcha:** Blazor renders a bool attribute value `true` as an empty attribute and drops it for `false`, so `aria-pressed="@x"` never matches `[aria-pressed="true"]`. Write `aria-pressed="@(x ? "true" : "false")"` (same for aria-expanded and aria-checked).
