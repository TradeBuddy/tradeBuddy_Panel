# TradeBuddy — Project Design

> Implementation-aligned design specification for the TradeBuddy frontend.
> Reviewed: 2026-12-01

## 1. Product direction

TradeBuddy is a decision-support workspace for active traders. It helps users move from market discovery to trade decision, monitoring, review, and learning without losing context.

The product should feel like a calm, information-dense trading terminal rather than a promotional finance dashboard:

- Surface actionable information first.
- Make live-data, broker, subscription, and risk states visible.
- Prefer progressive disclosure over crowded screens.
- Keep every recommendation explainable through setup quality, indicators, risk, payoff, and timeline context.
- Treat risk controls and data freshness as first-class product states.

## 2. Experience architecture

### Primary user journeys

```text
Sign in
  → Risk acknowledgement / onboarding
  → Choose plan
  → Connect broker and configure preferences
  → Dashboard
      → Discover: Radar, Market Watch, Option Chain, Calendar
      → Decide: Opportunity detail, entry ticket, strategy/payoff views
      → Monitor: Watchlist, Holdings, Alerts, live attention bar
      → Review: P&L, Day Report, Insights
      → Improve: Guide, backtesting, preferences
```

### Application shells

The app has two role-scoped experiences:

1. **Trader workspace** — dashboard, discovery, trading, monitoring, review, settings, onboarding, and subscription flows.
2. **Admin console** — operational dashboard, users, signals, performance/backtests, configuration, subscriptions, and futures controls.

Admin accounts are redirected to admin routes, while regular users are redirected away from admin routes. This keeps operational controls separate from the trading workflow.

## 3. Global layout

Authenticated desktop pages use a persistent workspace frame:

```text
┌──────────────────┬────────────────────────────────────────────────────┐
│ Brand + nav      │ Sticky top header: breadcrumb, search, status, user │
│                  ├────────────────────────────────────────────────────┤
│ Scrollable nav   │ Attention / locked-trade notifications              │
│                  ├────────────────────────────────────────────────────┤
│ Status + actions │ Page content                                       │
│ Footer           │                                                      │
└──────────────────┴────────────────────────────────────────────────────┘
```

- Sidebar width: `248px` on desktop.
- Top header height: approximately `60px`.
- Sidebar navigation scrolls independently so status and footer actions remain available.
- Main content is capped by page-specific max widths, with generous horizontal gutters.
- On narrow screens, the sidebar becomes a slide-out drawer and the mobile bottom navigation provides fast access to core areas.

Reference implementation: [`src/App.tsx`](src/App.tsx), [`src/components/Navbar.tsx`](src/components/Navbar.tsx), [`src/components/TopHeaderBar.tsx`](src/components/TopHeaderBar.tsx), and [`src/styles.css`](src/styles.css).

### Route access model

| Route family | Auth | Plan | Live data | Broker / setup context |
| --- | --- | --- | --- | --- |
| `/login`, `/pricing` | Public | No | No | No |
| `/onboarding/*` | Required | In progress | Usually no | Setup steps |
| `/`, `/radar`, `/market`, `/instrument/*`, `/option-chain` | Required | Required | Required | Connection may be required for full functionality |
| `/trades`, `/holdings`, `/alerts`, `/pnl`, `/eod-report` | Required | Usually no | Mixed | User account / position context |
| `/preferences`, `/connection`, `/subscription`, `/guide` | Required | No | No or mixed | Configuration context |
| `/futures/*` | Required | Per feature/config | Mixed | Futures module state |
| `/admin/*`, `/backtesting` | Required | Admin role | Mixed | Operational/admin context |

The exact gate composition is implemented in [`src/App.tsx`](src/App.tsx) through `ProtectedRoute`, `RequirePlan`, `LiveDataGate`, `OnboardingRouteGuard`, and role scoping.

### Responsive behavior

| Viewport | Layout behavior |
| --- | --- |
| `> 1200px` | Full sidebar, multi-column dashboards, wide tables and chart/detail layouts |
| `861–1200px` | Full sidebar with tighter content widths; cards and grids may collapse one column |
| `< 861px` | Slide-out sidebar, mobile menu button, stacked content, horizontal table scrolling |
| `< 640px` | Single-column cards, compact page padding, full-width controls, bottom navigation |

Responsive behavior should preserve the same information hierarchy. Reflow is preferred over removing critical content.

## 4. Navigation model

Trader navigation is grouped by user intent:

| Group | Destinations | Purpose |
| --- | --- | --- |
| Discover | Radar, Market Watch, Option Chain, Calendar | Find opportunities and understand market context |
| My trading | Watchlist, Holdings, Alerts | Manage active decisions and positions |
| Review | P&L, Day Report, Insights | Evaluate performance and behavior |
| Settings | Connection, Preferences, Subscription, Guide | Configure access, risk, and learning |

Navigation links may include live badges for unseen radar setups and unread alerts. Connection and subscription links carry state-aware status treatments such as Active, Offline, Expired, or renewal warning.

The top header repeats only the current workspace context and provides:

- Breadcrumb-like section and page title.
- Page or symbol quick search.
- Market-open and live-feed status.
- Alert and utility actions.
- User/profile controls.

## 5. Visual language

### Tone

The visual language is precise, restrained, and operational. It uses compact typography, clear borders, tabular numbers, status pills, and blue action emphasis. Information hierarchy should be visible through spacing and contrast, not decoration.

### Typography

The current font system is intentionally compact and technical:

| Usage | Font | Weight / treatment | Notes |
| --- | --- | --- | --- |
| Entire application | `Space Grotesk` | 400–800 | Current `--app-font` |
| Fallback | Arial, Helvetica, sans-serif | Browser fallback | Keeps layout stable if the preferred font is unavailable |
| Page titles | Space Grotesk | 700–800, tight tracking | Strong, short titles; avoid long marketing headlines |
| Section titles | Space Grotesk | 700–800 | Usually `14–18px` in dense screens |
| Body copy | Space Grotesk | 400–500 | `13–15px`, comfortable line height |
| Labels / metadata | Space Grotesk | 600–800 | Often uppercase with `0.08–0.14em` tracking |
| Price and P&L values | Space Grotesk or monospace utility | 700–800, tabular numerals | Align values vertically and make sign visible |

The stylesheet contains alternate font candidates for future evaluation: Montserrat, IBM Plex Sans, Plus Jakarta Sans, Manrope, DM Sans, Outfit, Inter, Onest, and Sora. Only one application font should be active at a time.

#### Recommended type scale

| Token | Size | Typical use |
| --- | ---: | --- |
| Display | 28–32px | Login or high-level marketing emphasis only |
| H1 | 24–28px | Page title |
| H2 | 18–22px | Main panel or opportunity title |
| H3 | 15–18px | Card and section title |
| Body | 14px | Default page copy |
| Compact body | 12–13px | Tables, metadata, supporting copy |
| Caption | 10–11px | Status labels, timestamps, microcopy |

Use a line height of approximately `1.35–1.55` for body text and `1.1–1.25` for headings. Avoid using more than three type sizes in a single card.

### Color tokens

| Role | Light theme | Dark theme |
| --- | --- | --- |
| App background | `#eaeff7` | `#0f1115` |
| Main surface | `#ffffff` | `#171b24` |
| Alternate surface | `#f4f7fc` | `#131720` |
| Strong surface / input | — | `#12151c` |
| Border | `#cfd8e6` | `#272c38` |
| Strong border | `#9fb0c8` | `#363d4d` |
| Primary action | `#2962ff` | `#2962ff` |
| Primary hover / dark text | `#1d4ed8` | `#60a5fa` |
| Primary soft | `#e6efff` | `rgba(41,98,255,.14)` |
| Main text | `#0f172a` | `#eef1f6` |
| Muted text | `#475569` | `#98a2b3` |
| Faint text | `#64748b` | `#6c7689` |
| Profit / healthy | `#059669` | `#10b981` |
| Profit soft | `#d1fae5` | `#0c2e27` |
| Loss / destructive | `#e11d48` | `#f23645` |
| Loss soft | `#ffe4e6` | `rgba(242,54,69,.15)` |
| Warning | `#b45309` / `#d97706` | `#f59e0b` |
| Warning soft | `#fef3c7` | `rgba(245,158,11,.15)` |

#### Color usage rules

- Blue means navigation, focus, selection, and the primary next action.
- Emerald means healthy connection, profit, live/qualified state, or completed progress.
- Amber means warning, pending confirmation, expiring access, or incomplete setup.
- Rose means loss, danger, invalidation, destructive action, or a broken connection.
- Slate/neutral means no-trade, stale, disabled, unavailable, or informational state.
- Never use profit green to imply that a trade is guaranteed; it only describes observed state or system status.
- Use soft fills behind status content and stronger color for the text/icon/border. Avoid large saturated blocks.

#### Authentication palette

Login and authentication surfaces use a darker blue identity palette independent of the workspace surface tokens:

| Token | Value | Use |
| --- | --- | --- |
| `--auth-ink` | `#07162f` | Deep authentication background |
| `--auth-ink-soft` | `#102a55` | Secondary authentication panel |
| `--auth-blue` | `#79a8ff` | Soft accent and focus |
| `--auth-blue-bright` | `#3f78ff` | Primary authentication action |
| `--auth-muted` | `#8ca4c9` | Supporting copy |
| `--auth-on-ink` | `#f4f7ff` | Primary text on auth surfaces |
| `--auth-warning` | `#f7bd75` | Risk or warning copy |

#### Semantic Tailwind RGB tokens

The Tailwind theme mirrors the CSS variables with RGB channels so opacity utilities remain available:

```text
surface       255 255 255       dark: 23 27 36
surface-alt   244 247 252       dark: 19 23 32
surface-sunken 234 239 247      dark: 15 17 21
border        207 216 230       dark: 39 44 56
border-strong 159 176 200       dark: 54 61 77
ink           15 23 42          dark: 238 241 246
ink-muted     71 85 105         dark: 152 162 179
ink-faint     100 116 139       dark: 108 118 137
profit        5 150 105         dark: 16 185 129
loss          225 29 72         dark: 242 54 69
warn          180 83 9          dark: 245 158 11
```

Design tokens live in [`src/styles.css`](src/styles.css), with semantic Tailwind mappings in [`tailwind.config.js`](tailwind.config.js).

### Shape, depth, and density

- Small radii: `4px` for compact controls, `6px` for standard controls, `8px` for panels, and `12–20px` for featured cards and prompts.
- Use thin borders and restrained shadows to define hierarchy.
- Prefer grouped cards and panels over floating card stacks.
- Use blue for interaction and navigation; reserve green, amber, and rose for meaning-bearing states.
- Keep financial tables dense, but give action areas more padding and stronger separation.

### Spacing system

Use a 4px base rhythm, with the most common spacing values below:

| Token | Value | Use |
| --- | ---: | --- |
| 1x | 4px | Icon-to-label or badge internals |
| 2x | 8px | Compact control gaps |
| 3x | 12px | Card internals and small stacks |
| 4x | 16px | Standard card padding and grid gaps |
| 5x | 20px | Section separation |
| 6x | 24px | Page and major panel separation |
| 8x | 32px | Hero/auth spacing and large page gutters |

Page layouts should generally use `16–32px` horizontal padding depending on viewport width. Mobile pages should start at `16px` and avoid nested padding that makes dense tables unusable.

### Elevation and borders

| Level | Treatment | Use |
| --- | --- | --- |
| Flat | Surface + `1px` border | Tables, list rows, standard inputs |
| Raised | `--shadow-sm` | Cards, buttons, status widgets |
| Floating | `--shadow-md` | Menus, dialogs, prominent prompts |
| Dark raised | Dark-theme black translucent shadow | Drawer, modal, overlay |

Default shadows:

```css
--shadow-sm: 0 2px 6px rgba(15, 23, 42, .06), 0 1px 2px rgba(15, 23, 42, .04);
--shadow-md: 0 14px 30px rgba(15, 23, 42, .09);
```

Dark mode increases shadow depth because borders are intentionally subtle.

### Component patterns

#### Buttons

- Primary: blue filled, white text, bold label, rounded `8–12px`.
- Secondary: surface-colored with a border and text emphasis.
- Tertiary: text/link treatment for low-risk navigation.
- Destructive: rose fill or rose border only when the action is genuinely destructive.
- Icon-only: square touch target with tooltip/accessible label.
- Disabled: lower contrast and no hover treatment; do not use disabled styling for loading if the action is still in progress.

#### Cards and panels

- Use a visible heading row and optional right-side action.
- Keep status or freshness near the data it qualifies.
- Use left accent borders sparingly for high-priority state panels.
- Keep panel content aligned to a consistent grid.

#### Tables

- Use compact header labels with muted text.
- Right-align numeric columns.
- Use tabular numerals for prices, quantities, percentage, P&L, and timestamps.
- Keep row actions discoverable without overwhelming the data.
- On mobile, use horizontal overflow or a stacked card equivalent; never silently hide critical columns.

#### Pills and badges

- Use rounded pills for status, category, segment, and counts.
- Status text should be short and explicit: `Live`, `Stale`, `Qualified`, `Watch`, `No trade`, `Expired`.
- A badge should not be the only carrier of meaning; include accessible text.

#### Dialogs and drawers

- Dialogs are for confirmation, explanation, or focused setup—not for routine browsing.
- Place the title and reason first, then the decision/action area.
- Provide Escape and an explicit close action.
- Keep destructive action visually separated from safe cancellation.

### Iconography

Lucide React is the icon system. Icons should be:

- 14–18px for navigation and compact UI.
- 20–24px for empty states or featured actions.
- Stroke-based, consistent in weight, and paired with text when the action is not obvious.
- Used semantically: radar for discovery, wallet for P&L, link for connection, bell for alerts, shield/warning for risk.

### Motion and interaction

Motion should communicate state, not decorate the terminal:

- Use short `120–180ms` transitions for hover, focus, and surface changes.
- Use a pulse only for live/attention indicators.
- Avoid animated price movement that makes reading difficult.
- Keep modal and drawer transitions fast and interruptible.
- Respect reduced-motion preferences when adding new animations.

## 6. Core screen design

### Dashboard

The dashboard is the daily command center. It should answer, in order:

1. Is the market open and is the live feed healthy?
2. Is the broker connection usable?
3. What requires attention now?
4. Which opportunities are actionable?
5. How are current positions performing?
6. What is the recommended next action?

The page uses compact summary metrics, a recommended-action panel, holdings/attention sections, and radar opportunity previews that link into deeper workflows.

### Radar and opportunity detail

Radar is the primary discovery surface. It supports:

- Live opportunity updates.
- Options/Futures segment switching.
- Filtering, column selection, pagination, and card/table presentation where applicable.
- Signal timelines, setup quality, status labels, and no-trade states.
- Drill-down into an opportunity detail page with strategy, risk, payoff, indicators, and entry actions.

The interface must distinguish between an opportunity that is active, strengthening, watch-only, stale, invalidated, or explicitly no-trade.

### Market, instrument, and option chain views

These screens provide progressively deeper market context:

- Market Watch: scan instruments and price movement.
- Instrument Detail: chart, indicators, drawings, timeframe, and instrument-specific context.
- Option Chain: strikes, open interest, implied-volatility context, and payoff-related analysis.

Charts should remain readable at high information density and preserve user layout/drawing preferences locally.

### Monitoring and review

Watchlist, Holdings, Alerts, P&L, and Day Report form the post-decision loop. Monitoring surfaces should emphasize:

- Position state and unrealized/realized outcomes.
- Attention-required actions.
- Freshness and connection state.
- Clear separation between informational metrics and actions that can change a trade.

### Onboarding and access

Onboarding is a guided setup sequence, not a generic form:

1. Welcome and product expectation.
2. Risk disclaimer acknowledgement.
3. Subscription or plan selection.
4. Upstox/broker connection.
5. Preferences such as risk, instruments, and trading style.
6. Transition to the dashboard once required gates are complete.

Each step should show progress, explain why the information is needed, and provide a safe recovery path. Do not present premium or live-data features as broken when the actual state is “not configured yet.”

### Subscription and pricing

Pricing is an access decision surface. It should clearly distinguish:

- Current plan and access level.
- Trial or renewal status.
- Included features.
- Expiration or days remaining.
- Upcoming plan changes.
- What happens after payment or expiry.

Use blue for the recommended plan/action, amber for expiring access, and neutral/rose for unavailable or failed states. Avoid aggressive urgency language.

### Futures workspace

Futures is a parallel segment with its own radar, stock detail, signals, paper trading, rollover, and backtest workflows. It shares the global shell and status vocabulary with Options, but segment navigation must make the current context obvious.

The Options/Futures switch should behave like a segmented control, with a secondary sub-navigation row for the active segment. Futures-specific controls should not visually overwrite the user’s core trader navigation.

### Admin console

The admin console is operational rather than trader-oriented. Its design priorities are:

- Clear system health and live user visibility.
- Dense tables with filters and pagination.
- Explicit configuration ownership and confirmation.
- Backtest and signal observability.
- Subscription and account management.

Admin pages may use the same color tokens, typography, tables, and shell mechanics, but should avoid trader-facing recommendation language. Admin actions require strong confirmation when they affect users, plans, signals, or engine configuration.

### Authentication and risk surfaces

Authentication pages may use the dedicated dark blue auth palette to create a distinct entry boundary. Workspace pages return to the terminal palette after sign-in.

Risk disclaimer screens should be plain, readable, and action-oriented. The acknowledgement action must be explicit, and the interface should not imply that accepting the disclaimer removes trading risk.

## 7. State and feedback design

Every live or gated surface should define these states:

- Loading / skeleton or deferred content.
- Connected and current.
- Disconnected or stale.
- Empty / no matching results.
- Permission or subscription required.
- Authentication expired.
- Risk acknowledgement required.
- Destructive or irreversible action confirmation.

Global cross-page feedback is intentional:

- `AttentionBar` surfaces locked trades that need the user.
- `NotificationCenter` handles live trade/radar notifications.
- `SubscriptionPrompt` handles premium access responses.
- `SocketStatus` exposes live connection health.
- Risk disclaimer and onboarding gates prevent access to dependent workflows before required setup is complete.

## 8. Theme behavior

Dark mode is the default terminal-like experience. Light mode remains a complete, supported theme rather than a simple inversion.

- Theme is applied before first paint to avoid a light flash.
- Theme preference persists in local storage.
- Dark mode uses deep neutral surfaces, low-glare borders, and blue/emerald/amber/rose semantic accents.
- Components must use semantic tokens or theme-aware classes; avoid hard-coded light-only surfaces in new work.

Reference: [`src/features/theme/ThemeProvider.tsx`](src/features/theme/ThemeProvider.tsx).

## 9. Data and state architecture

The frontend is a React + TypeScript + Vite application using:

- React Router for route composition and protected/gated navigation.
- Redux Toolkit for app state.
- RTK Query for HTTP data fetching and cache/tag invalidation.
- WebSockets for market and radar live feeds.
- Lightweight Charts for market visualization.
- Local storage for session persistence, theme, filters, drawings, chart layout, notification history, and today's signal timeline.

The API layer centralizes:

- Bearer-token injection.
- Backend success-envelope unwrapping.
- Normalized API errors.
- 401 session expiry redirects.
- 402 subscription-required events.

References: [`src/app/store.ts`](src/app/store.ts), [`src/api/baseApi.ts`](src/api/baseApi.ts), [`src/features/market/useMarketSocket.ts`](src/features/market/useMarketSocket.ts), and [`src/features/radar/useRadarSocket.ts`](src/features/radar/useRadarSocket.ts).

## 10. Accessibility and responsive rules

- Every icon-only action needs an accessible label.
- Keyboard users must be able to open/close mobile navigation and dismiss dialogs with Escape.
- Status must not be communicated by color alone; pair color with text, icon, or a dot plus label.
- Tables need readable headers and horizontal overflow behavior on small screens.
- Touch targets should remain comfortably tappable, especially in bottom navigation, alerts, and trade actions.
- Desktop breakpoint for the full sidebar layout is approximately `861px`; below it, use drawer navigation and mobile-first stacking.

## 11. Product guardrails

- TradeBuddy is decision support, not a promise of returns.
- Risk disclaimers should remain visible at relevant decision points.
- Never hide stale, disconnected, expired, or subscription-blocked states behind optimistic UI.
- Confirm actions that lock, enter, exit, or materially alter a trade.
- Preserve user context when navigating from a summary card to detail and back.
- Do not add visual emphasis that implies a setup is safer or more certain than its underlying status supports.

## 12. Implementation checklist for new screens

Before adding a page or major component, confirm:

- Which navigation group owns it?
- Is it trader-only, admin-only, or public?
- Does it require authentication, onboarding completion, plan access, broker connection, or live data?
- What are its loading, empty, stale, error, and blocked states?
- Does it work in both themes and at mobile widths?
- Does it use semantic status colors consistently?
- Does it expose an obvious next action and a safe route back?
- Is the behavior covered by a focused component/page test?

## 13. Source of truth

When this document and implementation differ, update the document after confirming the intended product behavior. The current route composition is defined in [`src/App.tsx`](src/App.tsx); global styling and tokens are defined in [`src/styles.css`](src/styles.css); shared navigation and shell behavior are defined in the components linked above.
