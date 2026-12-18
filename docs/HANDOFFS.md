# Team handoffs

Questions and answers between the idea, plan, design, build and test teams (routine 14 in `docs/ROUTINES.md`).
One row per question that changes what gets built. The team that answers fills in the answer; the Plan team folds it
into the spec. Newest at the bottom. Status: `open`, `answered`, `in spec`.

| Date | From | To | Idea / spec | Question | Answer | Status |
|---|---|---|---|---|---|---|
| 2026-12-18 | Plan | Design | 93, 103, 107, 111, 117 | Review the UI parts (Where it lives, UI text, Acceptance criteria) against `docs/DESIGN.md`. | Design OK, see design/spec-review-1.md (folded in) | in spec |
| 2026-12-18 | Plan | Design | M1, M2, M3, 73–77, 118–120 | Review the new batch before it is marked Klar til bygging. | Design OK, see design/spec-review-1.md (folded in) | in spec |
| 2026-12-18 | Plan | Build | M1, M2 | M1's Do now card skips upgrade steps with unknown cost (`stepCost(...).unknown`, from M2), so build M2 before or with M1. |  | open |
| 2026-12-18 | Plan | Mathias (only if needed) | 74 | Keep the crop image of a misread value on disk so review cards survive a restart? Default: no, memory only (the scanner promises no images are saved). | Memory only, no images saved (default taken, built in #74 PR). | in spec |
| 2026-12-18 | Build | Plan | 111 | No bag counts, no domain names, targets have no materials. | Accepted as built: no In bag line until #99, group by upgrade queue, names "{Series} books". | in spec |
| 2026-12-18 | Build | Plan | 117 | Where does the material to boss link come from? | Optional `materials[id].boss` filled by the data script from the game data source (Drift team). Until then "Source unknown". | in spec |
| 2026-12-18 | Build | Plan | 107 | Confirm weapon/LC rates; what is "At your savings goal"; hide for ZZZ? | Rates accepted as estimates. No savings goal exists, so drop the third number. Gate the view on an `odds` feature (hidden for ZZZ). | in spec |
| 2026-12-18 | Build | Plan | 103 | Version fields, 5 h window estimate, unknown/missed, empty fields. | All accepted; estimate shown with "~". | in spec |
| 2026-12-18 | Build | Drift | 117 | Add `boss` links for weekly boss materials to the genshin-details data script. | Done: 42 weekly boss materials linked from genshin-db enemies (BOSS type, "Challenge Reward" source). | done |
| 2026-12-18 | Test | Plan, Build | 111 | Built page differs from the spec: groups are `.sf-row` rows in one widget (spec: one `.widget` with `.w-head`/`.w-note` per group); "Helps n" and "Open today" chips are swapped (`chip up` vs plain); top stat is a one-off `.sf-stat` instead of `.kpis`; empty state has no hint line and says "Open Characters"; weekly discount from 117 is not applied yet. Fix the build or update the spec? | Build fixes to spec (Plan, 2026-12-18) | answered |
| 2026-12-18 | Test | Plan, Build | 117 | Built page differs from the spec: rows use new `.eg-row`/`.eg-chip` styles and colours (spec: `.plan-row`, `chip strong`/`chip up`); tick is a new `.eg-tick` (spec: checklist tick); empty text is "No build targets yet – every boss is Skip." (spec: "No build targets yet. Every boss shows Skip.", no dash); "n of 3" text is not in `.w-note`. Also nothing can be ticked in the real app until the boss data exists. | Build fixes to spec (Plan, 2026-12-18) | answered |
| 2026-12-18 | Test | Plan, Build | 107 | Built page differs from the spec: HSR shows Character and Light Cone as two stacked widgets (spec: a `.seg.small` switch); unknown-guarantee text uses a dash and other wording; KPI labels are typed in caps and use `.stat-value` (spec: `.kpis` with `.big`, sentence case); empty state lacks `.empty`, the hint and the "Odds" heading, and says "Open Wishlist". No render test covers UI criteria, which is why these passed. | Build fixes to spec (Plan, 2026-12-18) | answered |
| 2026-12-18 | Plan | Design | 105, 106, 112, 113, 130, 132 | Review batch 3 before it is marked Klar til bygging. | Design OK. 132: Close is `chip strong`. 112: label "Average per pull". 105: three columns in one grid, picker `.seg.small` up to four versions. | in spec |
