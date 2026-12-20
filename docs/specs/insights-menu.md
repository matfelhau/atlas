# Insights side menu

**Status:** Ready to build · Design decision 2026-12-18 (design/spec-review-5.md) · Built before the seventh Insights view (32, 33, 80, 81)

## What it is
Insights has five views in one tab row today. With Attention shift (#32), First 30 days (#33), Roadmap (#80) and Resolutions (#81) it gets nine, which is too many for one `.tabs` row and breaks at 900 px. Design decision: above six views, Insights uses the same side menu as a game page (sections with pages) in place of a longer tab row. No mockup. The look is the game side menu as it is today.

## Where it lives
Insights (`#/insights`, reached from Home). Only `src/pages/Insights.jsx` changes its frame. Every route stays the same: `#/insights/<view>[/<param>]`. No new page, no new top-level entry, and no change to any game's menu in `src/workspace.js`.

## Data
No data. The menu is built from `INSIGHTS_VIEWS` (keys and labels, unchanged) and a new fixed grouping `INSIGHTS_MENU` in `src/nav.js`:
- Reports: `report` (Monthly report), `wrapped` (Wrapped), `resolutions` (Resolutions).
- Play: `compare` (Compare), `timeline` (Timeline), `shift` (Attention shift), `first30` (First 30 days).
- Ahead: `roadmap` (Roadmap), `pulls` (Pulls).

The grouping lists all nine keys from the start. A key whose view is not built yet (not in `INSIGHTS_VIEWS`) is left out, so 32, 33, 80 and 81 only add their `INSIGHTS_VIEWS` entry and land in the right section.

## Behaviour and edge cases
- Six views or fewer: the `.tabs` row, exactly as today. Seven or more: the side menu and no tab row. The switch is `insightsLayout`, so nothing changes on screen until the seventh view is merged.
- Order inside a section follows `INSIGHTS_MENU`, not the order of `INSIGHTS_VIEWS`.
- A section with no built view is left out. A view missing from `INSIGHTS_MENU` is put last in Ahead so it is never unreachable, and a test fails on it.
- Active state: the link of the current view has the class `on`, exactly one link at a time. `#/insights` and an unknown view open Monthly report (`insightsView`, unchanged), and that link is `on`.
- A route with a parameter (`#/insights/wrapped/2026`, `#/insights/timeline/2025`, `#/insights/report/2026-12`) marks its view as active. Menu links go to `insightsHref(key)` without a parameter, like the tabs today.
- Ctrl K: `search` in `src/nav.js` still builds "Insights: {name}" from `INSIGHTS_VIEWS` and is not changed. Pins and recents (`src/pins.js`), `legacyRedirect` and `railActive` (Insights stays under Home) are not changed.
- Narrow window: the existing `.ws` rules apply (200 px menu column, one column with a scrolling menu row under 760 px). No new CSS.
- The game page looks and behaves as before. Its menu markup only moves into the shared component.

## Files
- `src/nav.js` (pure):
  - `INSIGHTS_MENU = [{ key: 'reports', label: 'Reports', views: ['report', 'wrapped', 'resolutions'] }, { key: 'play', label: 'Play', views: ['compare', 'timeline', 'shift', 'first30'] }, { key: 'ahead', label: 'Ahead', views: ['roadmap', 'pulls'] }]`
  - `INSIGHTS_TABS_MAX = 6`
  - `insightsLayout(views = INSIGHTS_VIEWS)` returns `'menu'` when `views.length > INSIGHTS_TABS_MAX`, else `'tabs'`.
  - `insightsMenu(views = INSIGHTS_VIEWS)` returns `[{ key, label, items: [{ key, label, href, views: [] }] }]`, the same shape as `menuFor` in `src/workspace.js`, with `href` from `insightsHref(key)`.
- New `src/SideMenu.jsx`: `SideMenu({ menu, current, label })`. It is the `nav.ws-menu` block moved out of `src/pages/Game.jsx` unchanged (`.ws-sec`, `.ws-label`, one link per item, `on` for `current` unless the item is `external`, `.ws-count`). `label` is the `aria-label`.
- `src/pages/Game.jsx`: render `<SideMenu menu={menu} current={current} label={`${game.name} sections`} />` in place of the inline block. Same HTML as before.
- `src/pages/Insights.jsx`: new named export `InsightsShell({ view, views = INSIGHTS_VIEWS, children })` (data-free, for the render test) that renders the page head and then either the `.tabs` row or `.ws` with `SideMenu` and a `.ws-body`. The default export `Insights` keeps its props and wraps the current view in it.
- `docs/DESIGN.md` §4 and `src/pages/DesignReference.jsx`: add `SideMenu` (`.ws-menu`) as a shared piece, used by game pages and Insights.
- Tests: `test/nav.test.mjs`, new `test/insights-menu-render.test.mjs`.
- No change to `src/workspace.js`, `src/styles.css`, `src/design.js`, `electron/` or the screenshot routes.

## Data model
Nothing is stored. No store key, IPC call, setting or migration.

## UI text
- Section labels: "Reports", "Play", "Ahead".
- Item labels: the `INSIGHTS_VIEWS` labels ("Monthly report", "Wrapped", "Resolutions", "Compare", "Timeline", "Attention shift", "First 30 days", "Roadmap", "Pulls").
- `aria-label` on the menu: "Insights sections".
- Page head stays "Insights" with the muted "All games". Above the view: the section label and the view label, for example "Reports" and "Monthly report".

## Components
- The menu is the game side menu, reused: `.ws` (grid), `SideMenu` rendering `nav.ws-menu` with `.ws-sec`, `.ws-label` and links, the active link with `on`. The view sits in `.ws-body` under a `.ws-head` with `.ws-crumb` (section) and `h2` (view), like a game page.
- No `.tabs` row for the Insights views in menu layout. Tabs inside a view (for example a year `.seg`) are not touched.
- No new class, button, colour, grey or font size. No `.btn` in the menu.

## Acceptance criteria
- [ ] With the five views of today, Insights looks as before: one `.tabs` row with Monthly report, Compare, Timeline, Wrapped, Pulls, and no side menu.
- [ ] With seven or more views, Insights shows a side menu on the left and no tab row for the views.
- [ ] With all nine views the menu reads Reports (Monthly report, Wrapped, Resolutions), Play (Compare, Timeline, Attention shift, First 30 days), Ahead (Roadmap, Pulls), in that order.
- [ ] Every existing address still opens the same view: `#/insights`, `#/insights/report/2026-12`, `#/insights/compare`, `#/insights/timeline/2025`, `#/insights/wrapped/2026`, `#/insights/pulls`. The old `#/compare`, `#/timeline`, `#/report` and `#/wrapped` still redirect.
- [ ] Exactly one menu link has `on`, the one for the open view, also when the address has a parameter. `#/insights` marks Monthly report.
- [ ] Ctrl K still finds "Insights: Monthly report", "Insights: Compare", "Insights: Timeline", "Insights: Wrapped" and "Insights: Pulls", and each opens its view.
- [ ] The rail still marks Home on every Insights address. (Replaced when #209 is built: Insights and Records then have their own rail links, see `docs/specs/209.md`.)
- [ ] The Insights menu and the game menu use the same classes (`ws-menu`, `ws-sec`, `ws-label`) and look the same. The game page is unchanged.
- [ ] At 900 px wide there is no sideways scrolling.

## Tests
`test/nav.test.mjs`
- Every `INSIGHTS_VIEWS` key is in exactly one `INSIGHTS_MENU` section, and no key is listed twice.
- `insightsLayout`: five and six views give `'tabs'`, seven and nine give `'menu'`.
- `insightsMenu` with today's five views: Reports (report, wrapped), Play (compare, timeline), Ahead (pulls). With all nine: the three sections and order under Data. Each `href` equals `insightsHref(key)`. A view not in the grouping comes last in Ahead. An empty list gives `[]`.
- The existing `insightsView`, `insightsHref`, `legacyRedirect`, `railActive` and `search` cases stay unchanged and pass.

`test/insights-menu-render.test.mjs` (`test/helpers/render.mjs`)
- `SideMenu` with a `menuFor` menu: classes `ws-menu`, `ws-sec`, `ws-label`, one `on` link for `current`, `ws-count` for an item with a count, the `aria-label`, and no `on` on an `external` item.
- `InsightsShell` with five views: has `tabs`, no `ws-menu`, the active tab has `on`.
- `InsightsShell` with nine views and `view: 'roadmap'`: has `ws`, `ws-menu`, `ws-body`, no `tabs`, the three section labels in order, nine links with the `#/insights/<key>` addresses, and `on` only on Roadmap. The crumb reads "Ahead".

Demo data: none needed.

## Accepted proposals
None. Decision by the Design team in `design/spec-review-5.md` (question d).

## Out of scope
New Insights views (they come with 32, 33, 80 and 81). Changing routes, labels or the search. Counts or badges in the Insights menu. Remembering the last Insights view. A side menu for Records or Home.

## Open questions
- When to switch. Default: at seven views, as Design decided ("once Insights passes six views"). Showing the menu already with five is a one-line change of `INSIGHTS_TABS_MAX`.
