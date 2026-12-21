# Atlas idea register

All brainstormed feature ideas with their status. Numbers match the idea control panel (claude.ai artifact "Atlas – idékontrollpanel") and the mockups in the project files folder `ideer/`.

**Keep this file updated**: when a PR builds an idea, set its status to `Built (#112)` in the same PR. When Mathias picks, drops or changes an idea, update the row and add the note.

**Rule:** only Mathias decides what gets built. Suggestions from Maya or anyone else are added as proposals (M1, M2, …, see the section below) and never start building work.

Statuses: `Built (#112)` with the first app version that has it · `In progress` · `Picked` (wanted, not built) · `Later` · `Dropped ✕` · `Considered` (Mathias has seen it and did not pick it) · `Not picked` (new, Mathias has not looked at it yet).

**Idea control panel:** the claude.ai artifact "Atlas – idékontrollpanel" (https://claude.ai/artifact/DbKrzPtnJBaN5F2AxNhX6z) is where Mathias steers the ideas (e.g. "D7, fix it" or "build 35"). It shows the same statuses with all mockups and variants. Whenever this file changes (new ideas, Maya proposals, statuses), update that page too; its source is in project files `ideer/side/` (page.json + tpl.html, render with render.py).

## Build waves

Where development stands. The build thread updates this table and the idea rows when PRs merge.

| Wave | Theme | Ideas | State |
|---|---|---|---|
| 0 | Grunnmur | Byggehistorikk og roster-hjelpere (PR 52). | Done (PR 52) |
| A | Samling | 13, 14, 15, 16, 17, 18 | Done |
| B | Planlegging | 1, 2, 3, 4, 5, 6 | Done |
| C | Spilletid | 8, 9, 11, 12 | Done |
| D | Appen | 19, 20, 22, 29, 30 | Done |
| S | Struktur D | Sidemeny per spill, felles Home, varslingsbjelle, Settings › Notifications. | Approved 2026-12-18, next to build |
| E | Hverdag og innsikt | 35, 38, 39, 40, 43, 44, 45, 46, 48, 60, 49, 50, 54 | Not started |
| F | Hall of fame | 58 | Not started |
| G | Star Rail og ZZZ | 61, 62, 63, 64, 65, 66 | Not started |
| H | Nye spill | 67, 68, 69, 70, 71 | Not started |
| I | Skanner og data | 73, 74, 75, 76, 77, 78 | Not started |
| J | Mål og småting | 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90 | Not started |
| K | Spilldashbord og runde 4 | 31, 32, 33, 34, 36, 72, 91–107, 109, 110 | Not started |

Dropped: 7 (Play budget), 108 (Accounts, one account only). Later: 21 (Share cards). Waiting for sign-in: 49, 50, 54 (sharing part).

## App structure: D (approved)

Mathias reviewed concepts A, B and C (mockups in project files `ideer/struktur-A|B|C/`). He liked B2 (Today/Week dashboard), B3/B4 (side menu per game), C4 (notification bell), A3 and A4 (underlined sub-tabs); A2 needs improvement; A1 (text sitemap) was not useful; C3 (cross-game Planner hub) was unclear, because planning belongs per game.

**D combines those** (mockups `ideer/struktur-D/D1–D7`, D5A/D5B = two improved Patch prep designs (D5A picked, cleaned up in D5A2), D7B + D9 = bell and Settings › Notifications, D8B = map of where things live; spec in this section). Mathias 2026-12-18: likes D so far; D5 should be developed further (done: D5A/D5B); original D8 was unclear (replaced by D8B).
**Approved by Mathias 2026-12-18:** D1, D2, D3, D4, D5A, D6, D7B, D8B and D9. All 21 picked round 1 ideas are built (PR 52–77), so structure D (wave S) is next.
- **D5A** (Plan › Patch prep, mockup `D5A2-genshin-plan.png`): one clear headline with the action ("Farm talent books on Thursday"), small status chips (Pulls · on track, Materials · 1 farm day left), one line of explanation, and the day strip up to the patch (he likes the date boxes). No two-colour "Bottleneck" headline. D5B and the original D5 are not used. **Built (#83)**
- **D7B** (bell panel): only the notifications list, filters and "Mark all read", plus a "Notification settings" shortcut at the bottom. No toggles in the panel. **Built (#80)**; the shortcut opens Settings › Notifications (D9).
- **D9** (new, Settings › Notifications): per type a Bell and a Windows toggle (scanner reads, values to check, resets, banners, patch updates, events ending, stamina full), quiet hours, hold while playing, group into one popup, and per-game overrides. All notification settings live here. **Built (#84)**
- **D8B** is a map, not a screen: left column = what is on Home for all games, right column = what is in each game's side menu; the chips are idea numbers.
- One shared **Home** for all games (B2 with Today | Week). Today shows at most three actions (proposal M1), one status line per game, then pinned widgets. Calm when nothing is urgent.
- Every game has its **own workspace and dashboard**: a left side menu (≈200 px) with sections from the genre template (gacha: Play, Account, Pulls, Progress; life-sim: Play, Season, Collect). Pages with several views use underlined sub-tabs (Pulls: Banners | Savings | Pity | Luck; Plan: Upgrades | Patch prep | Goals).
- Planning lives **per game**; cross-game only as summaries on Home.
- Rail: Home, games, "+" add game, Settings. Titlebar: back/forward, Ctrl+K, notification bell (20 + 73), Tracking chip.

Input from Maya (2026-12-18, not a choice): compare the workspaces with one global Today entry, and prototype one journey: open Atlas → see what is urgent → open the right place → mark it done → the row disappears.

## Proposed improvements to existing ideas (Maya and others)

**Fixed rule (Mathias, 2026-12-18):** Maya regularly checks Atlas against this register and sends suggestions. If an idea already exists, she sends a concrete improvement with its idea number. Each suggestion is added here as the next proposal number (M4, M5, …), triaged as below, and the affected idea rows get a note pointing to it. Suggestions never start new building work on their own: only Mathias picks what gets built.

**Recommendations (Mathias, 2026-12-18):** every undecided idea has one recommendation line on the control panel ("Yes", "No" or "Merge with X"). When Mathias says yes or "good" to an idea, the recommendation is followed (e.g. it is merged into X) unless he says otherwise.

**Triage (Mathias, 2026-12-18):** Claude reviews every proposal. One that clearly improves an idea Mathias already approved is passed to the build thread and marked **Taken** ("Maya improvement taken"). Anything else (new or unpicked ideas, priorities, drops) is marked **Waiting for Mathias** with Claude's recommendation. **Covered** means main already does it.


- **M1, Today (44) + Reset lanes (35):** **Taken, built (#154).** show at most three actions drawn from the checklist (4), event rewards (6) and the upgrade plan (16), each with game icon, one reason and a link to the right place. Hide finished items. If nothing is urgent, keep the page calm. Reuse the reset logic; no new countdowns.
- **M2, Patch prep (5) + Savings (1) + Upgrade plan (16):** **Taken, built (#151)** (headline part already built in D5A, PR 83). show the bottleneck, e.g. "Pulls: on track · Materials: farm Thursday". Keep resources you have apart from estimated income. Show "Unknown" when the data is missing, and never count the same reward twice.
- Mockups for M1–M3: project files `ideer/maya/` (M1-reise, M2-flaskehals, M3-lag-til-plan, M4-fortsett, M9-do-first-fra-versions). Rule: every Maya proposal gets its own mockup.
- **M3, Team builder (13) → Build targets (14) → Upgrade plan (16):** **Built (#150).** from a team, pick one character and add its next concrete upgrade to the existing queue. Explain the priority, avoid duplicates, never change the team automatically.
- **M4, Pins and recents (46):** **Covered** by Jump back in (45, PR 90). every game gets its own "Continue where you left off" place. Genshin remembers Pulls › Savings even after you open Star Rail › Relics. Overview stays the fixed start page, with one direct shortcut to the last sub-page (no extra list or tab). If that sub-page was removed, hide the shortcut. Test: switch between two games and check that each game's shortcut points back to the right place. Mockup `ideer/maya/M4-fortsett.png`. **Covered on main** by "Jump back in" in Game overview (45, PR 90), so it is not a separate build proposal (Maya, 2026-12-18).
- **M5, Review of round 7 (123–128):** **Taken** (Mathias 2026-12-18: 123 folded into 96; 124–127 picked with Maya's cautions; 128 dropped). 123 Domain drops belongs inside 96 (no own tab); count rewards against number of runs and never call one domain better after a few tries. 124 Primogem income overlaps 1: balance between sessions shows net, not the source; record unexplained changes as unknown. 125 Daily routine time belongs with 113/101: seeing dailies done does not tell when they started. 126 Cooldowns is the best of the round, but only where it leads to an action in 35/44; show "last confirmed", never guess (the player may have collected on mobile). 127 Event history belongs in 105; unknown is not the same as not completed. 128 Progress per hour: set aside (treats exploration and story as wasted time; data overlaps 124/125). Mathias decides; 123–128 stay Not picked.
- **M6, Player tests:** **Taken** (test scenarios for the build and QA threads). Genshin 111/117: pick two characters and see one useful farm spot, without an extra tab and without treating old bag counts as truth. HSR 1/107: check enough pulls for the next character; keep character and Light Cone pity apart and show an uncertain guarantee as uncertain. ZZZ 35/44/66: open Today and see one relevant reset; never show a task again after it is done.
- **M7, Top five by player value:** **Waiting for Mathias.** Recommendation: yes, use it as the order for the remaining work (strengthen 44, 1, 35; build 111 and 93 early). 1) 44 next useful action across games, 2) 1 save or pull, 3) 111 one farm run helps several characters, 4) 35 don't miss real reset deadlines, 5) 93 what a patch changes for your account. 44, 1 and 35 are already on main: strengthen the flow rather than rebuild. Competitors (Paimon.moe, Star Rail Station, ZZZ's official Signal Search stats) already have wish logs, timelines and planners; Atlas should win by linking what is urgent to the next action, not by more stats pages.
- **M8, Data sources for 5/93/103/104:** **Taken.** official maintenance notices for patches, separate banner notices for phases and event notices for start/end. Genshin https://www.hoyolab.com/accountCenter/postList?id=1015537 · HSR https://www.hoyolab.com/accountcenter/postList?id=172534910 · ZZZ https://zenless.hoyoverse.com/en-us/news. Keep server and time zone; mark a time as estimated until confirmed.
- **M9, Do first from Versions (93A + 103A):** **Taken.** Do first on the game Overview shows at most one unfinished step from the Versions › Update day checklist, linking to the same row. Test: tick maintenance compensation in Versions and it disappears from Overview at once. Mockup `ideer/maya/M9-do-first-fra-versions.png` (for review, not implementation).
- **M10, Who should wear this? (130A) + Artifact inventory (96) + Team builder (13):** **Taken** (130 picked 2026-12-18). Besides the best fit, show who loses the piece: if the artifact was last seen on Yelan and both she and Furina are in the two selected Abyss teams, show "Yelan uses it in team 2" under Furina. Show "unknown owner" when the scan does not confirm ownership. Same card in Gear, no new page, no automatic moving. Test: with both teams selected the conflict shows before the player marks a new owner; removing Yelan from team 2 removes the warning. Mockup `ideer/maya/M10-130A-lagkonflikt.png`.
- **M11, Pull or skip? (135) + Savings (1) + Pull odds (107):** **Taken** (Mathias picked the idea 2026-12-18, so the recommendation is followed). Recommendation: yes, and build it inside Savings (1) instead of a separate verdict. Show a reserve the player chooses in Savings, not a "Pull/Skip" verdict based on guessed reruns (40). Example: 120 pulls − 90 reserved = 30 before you touch the reserve. Test: change the reserve to 110 and 10 are left. Show pity and guarantee separately, and only when they are known. Changes what 135 does, so Mathias decides (Maya, 2026-12-18).
- **M12, Expiring soon (136) + Event rewards (6) + Today view (44):** **Taken** (Mathias picked the idea 2026-12-18, so the recommendation is followed). Recommendation: yes, as part of the existing Today/Week view, no new card. Keep three deadlines apart: play deadline, reward-claim deadline and shop deadline, and show the next relevant action. Test: the event has ended but the shop is open and the player has event currency → "Spend event currency", not "Play the event". Unknown balance → "Check shop" in the details, not a warning about loss. Official example given by Maya (not checked from here, the site is not reachable from the build machine): https://genshin.hoyoverse.com/en/news/detail/9368 (Maya, 2026-12-18).
- **M13, Surplus materials (138) + Bag counts (99) + Upgrade plan (16):** **Taken** (Mathias picked the idea 2026-12-18, so the recommendation is followed). Recommendation: yes. Correct the mockup: Teachings of Freedom become Guide to Freedom, not Ballad (3 Teachings → 1 Guide). Subtract the needs of all active targets before showing how much can be crafted. Test: 86 − 9 − 17 = 60 left over, which gives at most 20 Guides. Unclear or old bag counts → "Scan again". Never craft anything automatically (Maya, 2026-12-18).
- **M14, Double drops (150) + Upgrade plan (16) + Shared farming (111) + Today view (44):** **Taken** (Mathias picked the idea 2026-12-18, so the recommendation is followed). Recommendation: yes, as a ×2 badge instead of an own card (closest to variant 150B). Put the ×2 badge on an existing farm recommendation only when the reward helps an active target. Three attempts is the event's daily cap, not necessarily the number left. Test: three used → normal farm plan; unknown quota → show the event rule but do not count the double gain into the finish date. Official source given by Maya (not checked from here): https://www.hoyolab.com/article/47654970?lang=en-us (Maya, 2026-12-18).
- **M15, Monthly passes (149) + Expiring soon (136) + Today view (44) + Daily check-in reminder (129):** **Taken** (Mathias picked the idea 2026-12-18, so the recommendation is followed). Recommendation: yes. A player needs help collecting what they already paid for, not a nudge to renew. Keep "days left" in Home › Week, but replace the default reminder three days before expiry with one possible action in Home › Today: "Collect today's monthly pass", only when an active pass and an uncollected reward are both confirmed. Keep it apart from the HoYoLAB check-in (129). Test: 2 days left + today's reward collected → no reminder; unknown collection status → only "2 days left" in Week, no claim of loss. Changes what 149 does, so Mathias decides (Maya, 2026-12-18).
- **M16, Restore preview (155):** **Taken** (155 picked 2026-12-18). Maya would prioritise 155 among 154–159. When the player only wants one build back, it must be visible if a full restore also deletes yesterday's sessions. Show "Removed" first with concrete examples, and make "Save today's archive first" available from the preview. An unknown format or an unreadable part stops the whole restore; never show false zeros or write partially. Test: an older backup lacks two new sessions → show both under "Removed"; Cancel changes nothing. (Maya, 2026-12-18).
- **M17, Spoiler covers (159) + Gallery (109) + Story progress (116):** **Dropped** together with 159 (Mathias dropped 159 on 2026-12-18). The player should not have to see the picture to hide it: let them mark it from a neutral card, and use the same cover in the gallery, in search and in any recently-viewed lists in Atlas. Unknown quest status must not open the picture; "Show once" reveals only that one card and saves no new setting. Test: search for the screenshot's spoiler title before the quest is done → no title, thumbnail or hit that gives it away. (Maya, 2026-12-18).
- **M18, Gear conflicts (134) + Team builder (13) + Artifact inventory (96) + Artifact upgrade history (156):** **Taken (Mathias picked #134 in the control panel 2026-12-20).** Recommendation: yes, pick 134 in this narrower form. Make it a check for two teams in the same Abyss setup, not a fixed warning on every team: sharing gear between an exploration team and a boss team is fine, and matching numbers alone do not prove it is the same physical artifact. On Teams (13), show "1 shared artifact" only when the two teams are chosen for the same setup and the inventory (96) confirms the same piece. If the scan cannot tell two identical pieces apart, show "Check gear" for that row, not a red conflict. Use the same piece identity as 156 instead of a new system. Test: one confirmed piece → one conflict; two identical but separate pieces → none; ambiguous scan → no certain conflict. 134 is undecided, so Mathias decides (Maya, 2026-12-18).
- **M19, Atlas storage (163) + Restore preview (155):** **Taken** (163 was picked 2026-12-19; built into spec 163). Maya would prioritise 163 among 160–164, but "Clean up" should only empty cache that Atlas can make again. Backups are not cache: show them separately with date, size and preview (155). A space limit must never automatically remove the last readable copy or the "Before restore" copy. Test: 600 MB cache and one readable backup → quick clean-up frees 600 MB and the backup is untouched. 163 is not picked, so Mathias decides (Maya, 2026-12-18).
- **M20, Tray quick view (164) + Tray panel (19) + Today view (44) + Busy day (144):** **Taken** (164 was picked 2026-12-19; built into spec 164). Do not make a new checklist: with five minutes to spare, the player wants to know what is actually urgent. Show the top confirmed action per game from the same list and in the same order as Today, with a link to the rest. If Busy day (144) is on, the tray must not bring back tasks the player just hid. Test: Genshin is done, Star Rail has one confirmed deadline and ZZZ has unknown status → show only the HSR action; do not say ZZZ is done. 164 is not picked, so Mathias decides (Maya, 2026-12-18).
- **M21, Drive disc goals (ZZZ) (162) + Artifact inventory (96) + Team builder (13):** **Taken** (162 was picked 2026-12-19; built into spec 162). Maya would take it before M22. Sites like Prydwen (https://www.prydwen.gg/zenless/characters/anby-demara, given by Maya, not checked from here) make recommended sets easy to find. Atlas should instead answer "can I use this with the discs I have?". On the same Gear page: show whether the set can be equipped, whether it needs a disc taken from another agent, or whether the scan cannot confirm it. Show only what is missing for the setup the player chose. Test: four matching discs spread over only three slots do not make a finished 4-piece set. Missing scan data does not mean "you do not own it". 162 is not picked, so Mathias decides (Maya, 2026-12-18).
- **M22, When you play (160) + Correct play time (154):** **Taken** (160 was picked 2026-12-19; built into spec 160). Use corrected play time in the heatmap. On Home a minute counts only once even if two games are open. Per game, show that game's own recorded sessions minus time the player marked as away. Test: Genshin 18:00–20:00 with the first hour marked away, and HSR 18:30–19:30, give 90 minutes in total on Home, not 120. 160 is not picked, so Mathias decides (Maya, 2026-12-18).
- **M23, Roster gaps (137A) + Pull or skip? (135):** **Taken** (137 and 135 are picked; this only makes the matrix more honest). From Maya's first check of the ten spot-check characters in PR 316: seven look fine. The key case is Columbina: Prydwen (https://www.prydwen.gg/genshin-impact/characters/columbina, given by Maya, not checked from here) shows she can play on-field with Lauma, although Atlas lists her as Sub DPS and Support. "Hydro Main DPS: Gap" can then sound as if the team lacks something even when it works. Keep the fixed roles, but add one sentence on the page: "Shows usual roles, not team combinations." Never use such a gap alone as a pull reason in 135. Test: with only Columbina and Lauma at level 80, the matrix describes the standard roles with and without Lauma, not whether the team works. An assessment, not an approval of the spot check (Maya, 2026-12-18).
- **M24, Pull or skip? (135) + Pull odds (107) + Pull savings (1):** **Taken** (wording fix on built and picked ideas; passed to the build team). From Maya's QA of PR 281: Savings can say "100% chance to get [name]" for the first character on the wishlist even when that character is not on the banner, and "Estimate" does not explain the caveat. HoYoverse ties the guarantee to the featured character (https://support.hoyoverse.com/hc/en-us/articles/50333940684953-How-does-the-Wish-guarantee-system-work, given by Maya, not checked from here). Show "If [name] is featured: X% with N pulls" instead, also in Odds (107), so the page gives a savings estimate without implying the character can be pulled now. Test: 60 pity, known guarantee and 30 free pulls, with a limited character that is not on the banner → 100% may only be shown under the condition that the character is featured. Checked on main: src/pages/Odds.jsx says "Chance to get {name} with the pulls you have." with no such condition (Maya, 2026-12-18).
- **M25, Exploration progress (71):** **Taken** (honesty fix on a picked idea; passed to the build team for PR 324). From Maya's QA of PR 324: the NTE overview can say "100% Explored", "6 Found / Of 2 tracked" and "0 Left to find" although the district is not finished. Test: 2/2 chests, 4 stories with unknown total and no numbers for landmarks. Show "2 of 2 with a known total" and "4 found without a known total" separately. Mark the percentage and what is left as "known totals only" when numbers are missing. The overview then works even when the player only wants to log one thing, with no extra registration. Checked in the PR: the percentage and Left only count kinds with a known total, while Found adds everything (Maya, 2026-12-18).
- **M26, Busy day (144) + Expiring soon (136) + M12:** **Taken** (consistency fix between two picked ideas; passed to the build team for PRs 280 and 284). From Maya's QA: Busy day filters on the play deadline and can hide something the normal Today view says is urgent. Test once both changes are on main: play ended at 11:00, it is now 12:00. A confirmed unclaimed reward with a claim deadline at 14:00 must be shown. The same goes for a shop that closes at 14:00 when the player has confirmed currency left. Keep the 24-hour window and the same action as Today. Unknown currency stays in the details. Checked in the PRs: src/busyDay.js (PR 280) lists an event only while `open` and `e.end` is within 24 hours, while PR 284 adds the claim and shop stages after `end` (`nextAction` in src/events.js), so those two cases would be dropped (Maya, 2026-12-19).
- **M27, Routine runner (147):** **Taken** (honesty fix on a picked idea; passed to the build team for PR 301). From Maya's QA: a closed game is not a finished daily. Test: close Genshin without ticking anything off. Show a neutral "Closed · 1 task left", not a green "Done". HSR is still next, but nothing is ticked off and no game is started automatically. Checked in the PR: src/round.js writes "Done HH:MM" for status `done` whatever is left, and src/RoundCard.jsx gives it the green chip (Maya, 2026-12-19).
- **M28, Tower of Adversity (Wuthering Waves) (161) + Endgame result reader (100):** **Taken** (Mathias picked 161 on 2026-12-19; follows Claude's recommendation). Keep the Hazard Zone deadline apart from Overdrive, which has one-time rewards. With Record Sync the player wants to know whether a floor has to be played or a reward only has to be claimed. Test: Kuro shows synced stars, but team and reward status have not been read. Show the stars; never guess the team or the Astrite. Sources given by Maya, not checked from here: https://wutheringwaves.kurogames.com/en/main/news/detail/3194 and https://wutheringwaves.kurogames.com/en/main/news/detail/1454 (Maya, 2026-12-19).
- **M29, Multi-select on characters (88):** **Taken** (safety fix on a picked idea; passed to the build team for PR 323). From Maya's QA: keep the selection when the player searches or filters, but show how many selected cards are hidden: "2 selected · 1 hidden by filters". Otherwise a Genshin player can select Amber and Furina, search for Amber and press "Mark as not owned" while only Amber is shown, and both are removed from the collection. Test: select both, search for Amber and check that one hidden card is shown before the action. Clear the search: the text about hidden cards goes away and both are still selected. Same actions as before, no extra dialog. Checked in the PR: the selection in src/pages/Characters.jsx is kept across search, the actions run on every selected id, and the bar in src/pages/SelectBar.jsx only says "N selected" (Maya, 2026-12-19).
- **M30, Expiring soon (136) + Busy day (144) + M12/M26:** **Taken** (ordering fix on picked ideas, a different case from M26; passed to the build team for PR 284). From Maya's QA: a player has confirmed event currency left. The shop closes in 2 hours, but the event can be played for another 72 hours. Do now and Busy day then show no shop deadline, because the play deadline is chosen first. The same happens when the play part is over but an unclaimed reward has 72 hours left. Show "Spend event currency" in the existing row when the shop deadline is the earliest of the actions that are actually possible. Spending must not tick off the reward, and an unknown or empty balance must still not be shown as "Spend". Test both timelines. Checked in the PR: `nextAction` in src/events.js returns play, then claim, then shop in a fixed order, not by the earliest deadline, so the shop row only appears once play and claim are over (Maya, 2026-12-19).
- **M31, Side menu that always fits (166):** **Taken** (Mathias picked 166 in the control panel 2026-12-20; improvement of a picked idea). Maya's first priority among the new ideas: fix navigation that disappears in short windows. Test that the last menu item is visible and can be opened with Tab without scrolling the main page (Maya, 2026-12-19).
- **M32, Data freshness (195) + Footer status line (169B):** **Taken in part** (Mathias picked 195 and 169A in the control panel 2026-12-20; the "Last seen" part is taken, the 169B part falls away because he chose the always-shown status line). Show "Last seen" on the number the player actually uses, with the in-game screen that refreshes it. A player who spent resin on mobile does not want Today to nag from an old number. Use the status line only when something needs action (169B), not a new control page first (Maya, 2026-12-19).
- **M33, Server clocks and day start (194) + Reset lanes (35):** **Taken** (Mathias picked 194 in the control panel 2026-12-20; improvement of a picked idea). Keep the game's reset apart from the player's chosen day start. A session at 02:00 may belong to yesterday in the history, but must never move an event deadline. Warn only for games where the local reset actually moves. Use the deadline in the announcement itself and show the server (Maya, 2026-12-19).
- **M34, Book days (Genshin Impact) (185) + Upgrade plan (16) + Shared farming (111):** **Taken** (Mathias picked 185 in the control panel 2026-12-20; improvement of a picked idea). Answer "What should I farm today?" in Today, from the same material queue. Merge the needs of several characters; show the next open day when the domain is closed, and mark resin as an estimate. Paimon.moe already has its own material planner (named by Maya, not checked from here); Atlas should save the lookup, not copy the whole board (Maya, 2026-12-19).
- **M35, Dual banner planner (Star Rail) (186) + Pull channels and pair planner (ZZZ) (188) + Weapon banner and guarantees (Genshin Impact) (173):** **Taken** (Mathias picked 186, 188 and 173 in the control panel 2026-12-20; improvement of picked ideas). One budget view for character plus signature, but separate rules per channel and game. Show first whether the currency covers the character alone, then what is left to get both. ZZZ: keep Bangboo currency and standard currency out of the pair. Genshin: Capturing Radiance applies to the character banner, not weapons; show what resets, and use the current banner rules and ideas 107 and 135 (Maya, 2026-12-19).
- **M36, Conditions for rounds 15–18 (167, 168, 170–172, 174–184, 187, 189–193):** **Taken** (Mathias picked these ideas in the control panel 2026-12-20; each condition goes with its idea). Each condition applies only if its idea is picked. 174, 184, 191: show scanned SPD and ER apart from the assumed rotation, buffs and Action Advance; the player wants to know whether Sunday acts after the DPS, not an "exact" answer that changes in combat (Fribbels can already filter on minimum speed: https://github.com/fribbels/hsr-optimizer/blob/main/docs/guides/en/stat-score.md, given by Maya, not checked from here). 176, 175, 178, 187: compare the same slot, say who loses the gear (162), and show bag space from the last scan; a partial scan is never grounds for "safe to delete". 167, 168: use the same Today signal, with no false zeros and never hover as the only access. 170, 171: polish after 166. 172: keep confirmed unclaimed apart from unknown (71, M25). 177: reuse 137. 179, 193: use the material queue of 111 and 16. 189: duplicate level belongs with 65. 190: cycle versus one-time reward as in 161 and M28. 180: a net change is not income or spending. 181: show last seen, not an assumed active goal (45). 182: a play session is not a measured chore. 183: missing data does not mean "skipped". 192: reserve ingredients across the recipe queue so the same amount is not promised twice. Gear conflicts (134) is already M18 (Maya, 2026-12-19).
- **M37, Bosses and suggested teams (165):** **Taken** (honesty fix on a picked idea; passed to the build team for PR 366). From Maya's QA: test a recommended element with not a single owned match. A fallback suggestion may be shown, but mark it "No owned match for the recommended element" instead of pretending the team meets the recommendation. HoYoLAB's Lineup Simulator does shared setups with gear well (https://www.hoyolab.com/article/13134244, given by Maya, not checked from here); Atlas should win on explaining what the player can do with what they own. Checked in the PR: `suggestTeam` in src/endgame.js only ranks matching elements first, so four owned characters of other elements are returned as the suggestion with no such note (Maya, 2026-12-19).
- **M38, Official sources for patches, banners and events:** **Taken** (guidance for the weekly data check, routine 2; no change to any feature). Use the deadline in the announcement itself. Sources given by Maya, not reachable from here: Genshin https://www.hoyolab.com/accountCenter/postList?id=1015537, Star Rail https://www.hoyolab.com/accountcenter/postList?id=172534910, ZZZ https://zenless.hoyoverse.com/en-us/news. Showing the server next to a deadline is part of M33 (Maya, 2026-12-19).
- **M39, Reserved Trailblaze Power (Star Rail) (140):** **Taken** (data and test input on a picked idea; passed to the build team for PR 348 and to the weekly data check). From Maya's QA: the official 1.3 notes (https://www.hoyolab.com/article/21261614) say a reserve of 2,400 and +1 per 18 minutes at or above the normal cap, and the 3.0 summary (https://www.hoyolab.com/article/36260996) gives 300 as the normal cap (both given by Maya, not reachable from here). That gives the data check a concrete lookup: read the Reserve text in today's client before "Fill time unknown" is replaced. Model test: 297 normal + 2,398 reserve at 12:00 gives a full normal pool at 12:18 and a full reserve at 12:54 with nothing spent, as an estimate. If an existing screenshot shows more than 300, also test that Atlas does not reject the whole entry, including the reserve. No reason to spend Fuel or Jade to test. Checked in the PR: `reserve.max` and `reserve.minutes` are null in electron/games/hsr.cjs until the data check fills them, the reserve only grows once the normal pool is full (src/stamina.js), and `cleanStamina` returns null for the whole entry when the normal value is above the cap (Maya, 2026-12-19).
- **M40, Pull runway (207) + Savings in all games (148) + Pull or skip? (135) + M35:** **Taken** (Mathias picked 207 in the control panel 2026-12-20; improvement of a picked idea). Show a conflict when two targets in the same game draw on the same balance, not just because the banners start on the same day. After the player reserves 80 of 100 Star Rail pulls for a character, the next Star Rail target starts at 20, while the ZZZ balance is unchanged. Keep the balance now apart from expected income, and show a target without a confirmed banner as "Date unknown", not as a point on the curve. Use the existing Savings as the source; Week can link there (Maya, 2026-12-19).
- **M41, Side menu as a picker in small windows (208) + Side menu that always fits (166) + M31 + Accessibility (89):** **Taken** (Mathias picked 208 and 166 in the control panel 2026-12-20; improvement of picked ideas). Make this two widths of the same menu, not two navigation systems. A player with Atlas in a narrow window next to Star Rail wants to keep the page they are on when they resize. Test from Gear in a short window: cross 1000 px both ways; keep the active page and the open sections. In the narrow view Enter opens the list, Esc closes it and returns focus to the button (Maya, 2026-12-19).
- **M42, Tracking chip menu (211) + Tracking rules (206) + Correct play time (154):** **Taken** (Mathias picked 211 and 206 in the control panel 2026-12-20; improvement of picked ideas). When the player leaves ZZZ open over dinner, pause should stop tracking from that moment, not delete what has already been played. Show "Paused until 19:30" and "Resume now" in the same place. Say whether the pause covers all games, and keep it apart from the scanner. Test: 20 minutes played, one hour paused, 5 minutes played gives 25 minutes recorded, also if Atlas is restarted during the pause. No change to the history without 154 (Maya, 2026-12-19).
- **M43, Star Rail endgame history (64) + Reset lanes (35):** **Taken** (data and honesty fix on picked and built ideas; nothing changes until the date is confirmed. Passed to the weekly data check and the build team). From Maya: when Pure Fiction ends, old scores must still be visible in Endgame, while Today and Reset lanes must not send the player into the game for a new round that does not exist. Idea 64 names Pure Fiction as a fixed mode, and the game module repeats its reset every 42 days with no end date. Have the data check read the exact last deadline in the official patch notes, and keep it apart from the start date of Isee's Odyssey. Developer Radio (https://www.hoyolab.com/article/47788144, given by Maya, not reachable from here) is context, not grounds for guessing a date. Test once the last deadline is confirmed: a saved Pure Fiction score is still shown in 64 after the deadline, but no new Pure Fiction deadline, task or notification is generated in 35 or Today. Do not merge the score history of the two modes. Checked on main: electron/games/hsr.cjs has `{ name: 'Pure Fiction', every: 42, from: '2027-01-11' }` with no end. The reset format now has an optional `until` date for a last cycle (PR #397); it stays unset for Pure Fiction until the data check has confirmed the date (Maya, 2026-12-19).
- **M44, Echo cleanup (203) + Echo loadouts (178) + Disc swap check (176) + Relic bag space (187):** **Taken** (Mathias picked 203, 178, 176 and 187 in the control panel 2026-12-20; improvement of picked ideas). A Wuthering Waves player who wants to clean up fast can read "Safe to feed" as a guarantee, even though Atlas has only seen part of the inventory. Keep the cleanup next to Loadouts as the panel suggests, but label each echo "Cleanup candidate · check in game", with the reason and when it was last seen. Locked, equipped and reserved echoes never appear in the candidate list. When the status has not been read or is out of date, show "Needs checking" instead of treating the echo as free. Example: a weak echo sits in a saved Echo loadouts (178) setup that is not active right now; it must not become a cleanup candidate just because nobody wears it. The same wording rule (candidate, never "safe") is worth reusing in Disc swap check (176) and Relic bag space (187). Proposal only; nothing is built without Mathias (Maya, 2026-12-19).
- **M45, Keyboard jumps between games and pages (212) + Games on break one click away (210) + Import installed games (68):** **Taken** (Mathias picked 212 and 210 in the control panel 2026-12-20; improvement of picked ideas). A player who learns Ctrl+2 for Star Rail must not land in Zenless Zone Zero because a game ahead of it was put on break (210) or a new game was found (68). Keep each number tied to the game, not to its place in the list; when a game is hidden its number stays empty instead of every number shifting. Show the actual numbers while Ctrl is held. The shortcuts only work when Atlas is in focus, never during play, while the player types in a field or while a dialog is open. If fixed assignments are too much for a first version, start with only Alt+Up/Down between pages. Proposal only; nothing is built without Mathias (Maya, 2026-12-19).
- **M46, What's new in Atlas (86):** **Taken** (fix on a picked and built idea; no new function. Passed to the thread that builds the version split in PR #407). From Maya: once the changelog holds several versions, the unread dot must only go away when the player actually sees the notes for the installed version. Checked in the code: `src/pages/WhatsNew.jsx` saves the seen key for the installed version when the page opens (`onSeen(seenKey(state?.app?.version))` in a mount-only effect), also when a direct link shows an older version; the same line is in PR #407. Example: on 0.1.7 Preview the player opens the 0.1.4 notes to look for an older Star Rail change; the dot for 0.1.7 stays until they pick 0.1.7, and then it goes away without closing and reopening the page. The version list and the read marker stay as they are (Maya, 2026-12-19).
- **M47, One Today list (215) + Busy day (144) + Tray quick view (164):** **Taken** (Mathias picked 215 in the control panel 2026-12-20; improvement of a picked idea). From Maya's review of the Home ideas 214–221, her first choice: one Today list answers "what is left before reset?". Show the same task once per game and account, and let Today, Busy day and the tray use the same status. Ticking off the Genshin dailies in Today also removes them from Do now without ticking again, and Star Rail is untouched. Keep Do first at the top (Maya, 2026-12-20).
- **M48, One Coming up list (216) + Expiring soon (136):** **Taken** (Mathias picked 216 in the control panel 2026-12-20; improvement of a picked idea). From Maya's review of the Home ideas 214–221, second choice: one list for deadlines. With more than five rows show "+N before the next 24 h", and never hide the most urgent action under several banner starts. Use the existing play, claim and shop deadlines from Expiring soon (136) (Maya, 2026-12-20).
- **M49, Home without holes (214):** **Taken in part** (Mathias picked 214C, not A in the control panel 2026-12-20; only "Today first in a narrow window" and the same Tab order are taken). From Maya's review of the Home ideas 214–221, third choice: variant A. A fixed main and side column lets the player find the same thing again. In a narrow window Today comes before the rest, and Tab follows the same visible order. She would not pick B if it fills holes by moving the buttons, nor C as all-or-nothing (Maya, 2026-12-20).
- **M50, Event rewards as rows (219):** **Taken** (Mathias picked 219 in the control panel 2026-12-20; improvement of a picked idea). From Maya's review of the Home ideas 214–221, fourth choice: compact rows are good when there are many events, but a row must still say which deadline it is, for example "Play ends tonight · Claim by Sunday". "Claim" must not look as if Atlas has collected the reward when it only opens the game or marks it by hand (Maya, 2026-12-20).
- **M51, Stamina strip at the top (220):** **Taken** (Mathias picked 220 in the control panel 2026-12-20; improvement of a picked idea). From Maya's review of the Home ideas 214–221, fifth choice: a short stamina strip saves scrolling, but Do first must stay visible on a small screen. Show "Last seen" or "Not read" where numbers are missing; an empty number must never look like zero (Maya, 2026-12-20).
- **M52, Favourites inside Games (217) + Empty widgets shrink (218) + Tidy Week tab (221):** **Taken** (Mathias picked 217, 218 and 221 in the control panel 2026-12-20; improvement of picked ideas). From Maya's review of the Home ideas 214–221, smaller conditions. 217: good removal of a duplicate, but do not move the row the player is on the moment they click the star. 218: tell empty, not read and hidden apart; a card hidden on purpose must not come back by itself. 221: show full game names with 1, 3 or 7 games, do not force 3 + 3 (Maya, 2026-12-20).
- **M53, Pages without data (224) + Empty widgets shrink (218) + Data freshness (195):** **Taken in part** (Mathias picked 224B, not C in the control panel 2026-12-20; only the split between the four cases is taken). From Maya, who would take 224C first: one calm line is good, but show an action only when the player can actually do something. Four cases must not look the same: "0" when the number is confirmed; "Not recorded · Add count" when it can be entered; "No recorded sessions" without a button when there is no history; and "Automatic reading not available" when the reader is not supported. Example: a new Star Rail player must not get an "Add count" button on a session chart. Show the last known number with "last seen", not as empty. Empty widgets shrink (218) can reuse the same split on Home, without waking cards the player has hidden (Maya, 2026-12-20).
- **M54, Cleaner page title (222) + Side menu style (223) + Side menu as a picker in small windows (208) + Side menu that always fits (166):** **Taken in part** (Mathias picked 222A and 223A in the control panel 2026-12-20; the 222A part and the selected-page behaviour for 208 and 166 are taken, the 223B part falls away). From Maya, who would take 222A second and wait with 223 until the menu choice is settled: remove only the repeated label, and keep it clear which game and which sub-page the player is on. 223A and 223C do not solve that Pulls has seven tabs; B can, but it should be the same navigation as 208, not an extra menu. Example: Star Rail › Pulls › Savings opened through search must show Savings as selected in both the wide side menu and the narrow picker; resizing the window must not jump back to Banners or scroll the selected item out of view. Proposal only; nothing is built without Mathias (Maya, 2026-12-20).
- **M55, Endgame result reader (100) + Pages without data (224):** **Taken** (honesty fix on a picked and built idea; no new function. Passed to the build team). From Maya, the most important of the two: the Genshin reader for endgame results is off, but the empty view asks the player to open the result summary with the scanner on, which will give no result. Checked in the code: `electron/main.cjs` only registers the `endgame` handler when `ENDGAME_READER` is true (off until real screenshots exist), while `src/pages/EndgameResults.jsx` shows "Open the result summary in the game after a run with the scanner on." whenever the general scanner is on. Keep the discreet empty view and show "Automatic result reading is not available yet" as long as the reader is off. Test: general scanner ON, result reader OFF, no prompt to scan (Maya, 2026-12-20).
- **M56, Multi-select on characters (88), Star Rail portrait cards (PR #425):** **Taken** (safety and accessibility fix on a picked and built idea; the click and Select mode stay as they are. Passed to the build team). From Maya: a player who knows Genshin may click Asta to open details, but in Star Rail the click changes ownership. Checked in the code: in `src/pages/Characters.jsx` a card click runs the `owned` action for games without character details. Show a short confirmation that screen readers also announce: "Asta removed from the collection · Undo". Test that Undo restores only Asta, also when the card has disappeared from the Owned filter (Maya, 2026-12-20).
- **M57, Endgame squad splitter (ZZZ) (229) + Team builder (13) + Drive disc goals (ZZZ) (162):** **Waiting for Mathias** (229 is not picked). Claude's recommendation: yes, build it this way if the idea is picked. Maya would prioritise this one of the three open ideas in round 19. A Zenless Zone Zero player wants to lock the favourite squad and fill the two others with agents that are actually built. Keep confirmed gear conflicts apart from gear that has not been scanned. The official team guide gives general teams; Atlas can show what the player can actually field. Source given by Maya, not checked from here: https://zenless.hoyoverse.com/en-us/news/161728 (Maya, 2026-12-20).
- **M58, World chests (Star Rail) (228) + Exploration progress (71) + Region mastery (Genshin Impact) (172):** **Waiting for Mathias** (228 is not picked). Claude's recommendation: yes, build it this way if the idea is picked. "8/10 last seen on the map" helps the player choose an area, but does not reveal which two chests are missing. Link to the official map instead of guessing. Source given by Maya, not checked from here: https://act.hoyolab.com/sr/app/interactive-map/ (Maya, 2026-12-20).
- **M59, Inter-Knot level (ZZZ) (230):** **Waiting for Mathias** (230 is not picked). Claude's recommendation: yes, build it this way if the idea is picked. On Overview, show the last confirmed level and the next known reward. A countdown from one reading goes wrong when the player takes a day off, and today's Daily Engagement is not confirmed just because the level is known (Maya, 2026-12-20).
- **M60, Specialty runs (Genshin Impact) (225) + Upgrade plan (16) + Shared farming (111) + Book days (Genshin Impact) (185):** **Taken** (improvement of an idea Mathias picked in the control panel 2026-12-20; goes into its spec. No build starts from this while the budget is on pause). Show "12 missing" for the selected plan and link to the route. HoYoLAB already has timers per map marker, so do not guess one clock for a whole region. Source given by Maya, not checked from here: https://www.hoyolab.com/article/5388496 (Maya, 2026-12-20).
- **M61, SP and Break check (Star Rail) (227) + Speed tuning (Star Rail) (174) + Team energy check (Genshin Impact) (184):** **Taken** (improvement of an idea Mathias picked in the control panel 2026-12-20; goes into its spec. No build starts from this while the budget is on pause). Show the first move that lacks Skill Points in an editable opening; a positive average does not help if the team stops before the first generator (Maya, 2026-12-20).
- **M62, Alert rules (235) + Settings › Notifications (D9) + Data freshness (195):** **Taken** (improvement of an idea Mathias picked in the control panel 2026-12-20; goes into its spec. No build starts from this while the budget is on pause). Do not alert about resin at 150 after the quiet hours if it is now 20, and do not let the one-alert-per-day limit remove a real event deadline (Maya, 2026-12-20).
- **M63, Version-day mode (93) + Livestream day (104) + Version recap (105), official sources for patch, banner and event:** **Covered** (the same three sources are already recorded in M38 as guidance for the weekly data check). Genshin https://www.hoyolab.com/accountCenter/postList?id=1015537, Star Rail https://www.hoyolab.com/accountcenter/postList?id=172534910, ZZZ https://zenless.hoyoverse.com/en-us/news (Maya, 2026-12-20).
- **M64, Page gallery at three widths (issue #486, PR #517):** **Taken in part** (QA infrastructure built by Codex, not an idea in this register. The measuring is taken and passed to Codex on issue #486; skipping a run changes what the routine does and waits for the numbers). Follow-up after merge: consider skipping only Monday's full gallery refresh when a successful main gallery from the last five days can still be downloaded. Keep relevant main pushes, manual runs and the required QA. Measure time, reuse and archive size in the first two ordinary runs, without extra runs or assumptions about cost (Maya, 2026-12-20).

## Planlegging og trekk

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 1 | Pull savings | Built (#67) | v0.1.3-preview.62 | Maya M2 (taken). Maya M6, M7. Maya M11 (taken). Maya M24 (taken). |
| 2 | Pity across games | Built (#60) | v0.1.3-preview.62 |  |
| 3 | Stamina and resin plan | Built (#59) | v0.1.3-preview.62 |  |
| 4 | Daily and weekly checklist | Built (#62) | v0.1.3-preview.62 |  |
| 5 | Patch prep | Built (#72) | v0.1.3-preview.62 | Needs 1 and 16. Maya M2 (taken). Maya M8. |
| 6 | Event rewards | Built (#61) | v0.1.3-preview.62 | Maya M12 (taken). |

## Spilletid og vaner

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 7 | Play budget | Dropped ✕ |  | Dropped by Mathias. |
| 8 | Versions tab | Built (#66) | v0.1.3-preview.66 |  |
| 9 | Session journal | Built (#65) | v0.1.3-preview.66 |  |
| 10 | Wind-down | Considered |  |  |
| 11 | How you play | Built (#63) | v0.1.3-preview.62 |  |
| 12 | Compare | Built (#64) | v0.1.3-preview.62 |  |

## Samling, karakterer og lag

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 13 | Team builder | Built (#57) | v0.1.3-preview.62 | Most important group (13–18). Proposed improvement M3. Maya M18 (taken). Maya M21 (taken). Maya M57 (waiting for Mathias). |
| 14 | Build targets | Built (#55) | v0.1.3-preview.62 | Proposed improvement M3. |
| 15 | Roster table | Built (#53) | v0.1.3-preview.62 |  |
| 16 | Upgrade plan | Built (#58) | v0.1.3-preview.62 | Proposed improvements M2 and M3. Maya M13, M14 (taken). Maya M34 (taken). Maya M60 (taken). |
| 17 | Compare builds | Built (#56) | v0.1.3-preview.62 |  |
| 18 | Collection timeline | Built (#54) | v0.1.3-preview.62 |  |

## Appen rundt spillene

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 19 | Tray panel | Built (#69) | v0.1.3-preview.62 | Maya M20 (taken). |
| 20 | Windows notifications | Built (#70) | v0.1.3-preview.62 | Notification centre (bell, C4) comes on top, together with 73. |
| 21 | Share cards | Later |  | Later. |
| 22 | Profile and devices | Built (#71) | v0.1.3-preview.68 |  |
| 23 | Command mode | Considered |  |  |
| 24 | Appearance | Considered |  |  |

## Nye retninger

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 25 | Moments | Considered |  |  |
| 26 | Redeem codes | Considered |  |  |
| 27 | What to play now | Considered |  |  |
| 28 | Game news | Considered |  |  |
| 29 | Atlas achievements | Built (#68) | v0.1.3-preview.69 |  |
| 30 | Timeline | Built (#77) | v0.1.3-preview.73 | Build after 29 and 18. |

## Runde 2 · Mange spill

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 31 | Game shelf | Built (#172) |  |  |
| 32 | Attention shift | Built (#179) |  |  |
| 33 | First 30 days | Built (#180) |  |  |
| 34 | Welcome back | Built (#181) |  |  |
| 35 | Reset lanes | Built (#94) |  | Maya M1 (taken). Maya M6, M7. Maya M33 (taken). Maya M43 (taken). |
| 36 | Played log | Built (#177) |  |  |

## Runde 2 · Dypere innsikt

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 37 | Worth knowing | Considered |  |  |
| 38 | Monthly report | Built (#87) |  |  |
| 39 | Luck report | Built (#86) |  | Needs pull data from 2. |
| 40 | Rerun forecast | Built (#88) |  |  |
| 41 | Roster dust | Considered |  |  |
| 42 | Explore | Considered |  |  |

## Runde 2 · Hverdagsbruk

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 43 | Edit Library layout | Built (#92) |  |  |
| 44 | Today view | Built (#99) |  | Maya M1 (taken). Maya M6, M7. Maya M12, M14 (taken). Maya M15 (taken). Maya M20 (taken). |
| 45 | Game overview redesign | Built (#90) |  | Key numbers, Next up, Jump back in, Compact/Rich per game. |
| 46 | Pins and recents | Built (#95) |  | Maya M4 (covered by Jump back in, 45). |
| 47 | Notes and to-dos | Considered |  |  |
| 48 | Settings with sections | Built (#89) |  |  |

## Runde 2 · Venner (når innlogging kommer)

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 49 | Friends list | Picked |  | Needs sign-in backend. |
| 50 | Friend leaderboard | Picked |  | Needs sign-in backend. |
| 51 | Co-op roster match | Considered |  |  |
| 52 | Shared build file | Considered |  |  |
| 53 | Group goals | Considered |  |  |
| 54 | Sharing and privacy | Built (#98) |  | Local privacy model only (Settings > Privacy); sharing and Delete shared data wait for sign-in. |

## Runde 2 · Moro og stemning

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 55 | Birthdays and anniversaries | Considered |  |  |
| 56 | Today's reading | Considered |  |  |
| 57 | Atlas cards | Considered |  |  |
| 58 | Hall of fame | Built (#112) |  | Mathias liked all three variants 58A, 58B, 58C. Built: game side menu Progress > Hall of fame, Records > Hall of fame, record line on character pages. |
| 59 | Character of the day | Considered |  |  |
| 60 | Codex and soundtrack | Built (#93) |  |  |

## Runde 3 · Star Rail og Zenless

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 61 | Relics and planar ornaments | Built (#371) |  | Mathias picked 61B (roll matrix, "+N" instead of dots). |
| 62 | W-engines and Bangboo | Picked |  |  |
| 63 | Universe progress | Built (#375) |  |  |
| 64 | Star Rail endgame history | Built (#472) |  | Mathias picked 64A (quiet gold accent for zero-cycle clears). Maya M43 (taken). |
| 65 | Eidolon tracker | Built (#365) |  |  |
| 66 | ZZZ endgame and Hollow Zero | Picked |  | Maya M6. |

## Runde 3 · Nye spill og sjangre

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 67 | Add game from template | Built (#309) |  | Mathias is keen: users must be able to add games. |
| 68 | Import installed games | Built (#394) |  | Mathias: "veldig bra", more games. Maya M45 (taken). |
| 69 | Season board | Built (#307) |  |  |
| 70 | Collections | Built (#308) |  | Mathias picked 70A: OCR the Omnidex home page, manual +/- fallback (ideer/detaljer/70-omnidex.md). |
| 71 | Exploration progress | Built (#324) |  | Mathias was lukewarm but wants it included. Maya M25 (taken). Maya M58 (waiting for Mathias). |
| 72 | Home journal | Built (#182) |  |  |

## Runde 3 · Skanneren og dataene dine

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 73 | Scanner activity feed | Built (#157) |  | Add a notification system (shared with 20). |
| 74 | Review misreads | Built (#158) |  |  |
| 75 | Scan my whole roster | Built (#160) |  | Doubles as a status overview of which characters are scanned. |
| 76 | Scanner health | Built (#156) |  |  |
| 77 | Value history and conflicts | Built (#159) |  |  |
| 78 | Export and import | Built (#109) |  |  |

## Runde 3 · Langsiktige mål

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 79 | Goals | Built (#114) |  |  |
| 80 | Roadmap | Built (#334) |  |  |
| 81 | Yearly resolutions | Built (#336) |  |  |
| 82 | Seasons | Built (#251) |  |  |
| 83 | Goal pace | Built (#114) |  |  |
| 84 | Goal templates | Built (#114) |  |  |

## Runde 3 · Små ting som føles bra

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 85 | Keyboard shortcuts page | Built (#110) |  |  |
| 86 | What's new in Atlas | Built (#241) | 0.1.3 | What's new page (design B: versions, highlights, filter, areas) and a footer. Spec docs/specs/86.md. Maya M46 (taken). |
| 87 | Right-click menus | Built (#110) |  |  |
| 88 | Multi-select on characters | Built (#323) |  | Maya M29 (taken). Maya M56 (taken). |
| 89 | Accessibility | Built (#111) |  |  |
| 90 | Startup and running status | Built (#107) |  |  |

## Runde 4 · Dashbord per spill

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 91 | Account overview (gacha) | Built (#176) |  | Variants 91A and 91B. Lives in D: Genshin › Play › Overview. Picked 2026-12-18, variant A unless he says otherwise. |
| 92 | Life-sim overview | Built (#176) |  | Variants 92A and 92B. Lives in D: Petit Planet › Play › Overview. Picked 2026-12-18, variant A unless he says otherwise. |
| 93 | Version-day mode | Built (#139) |  | Variants 93A and 93B. Lives in D: Genshin › Play › Overview (på oppdateringsdagen). Picked 2026-12-18, variant A unless he says otherwise. Maya M7, M8, M9. Maya M63 (covered by M38). |
| 94 | This week in this game | Built (#214) |  | Variants 94A and 94B. Lives in D: Genshin › Play › Overview › This week. Picked 2026-12-18, variant A unless he says otherwise. |

## Runde 4 · Karakterer, dypere

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 95 | Weapon collection | Built (#253) |  | Variants 95A and 95B. Lives in D: Genshin › Account › Gear › Weapons. Picked 2026-12-18, variant A unless he says otherwise. |
| 96 | Artifact inventory | Built (#360) |  | Variants 96A and 96B. Lives in D: Genshin › Account › Gear › Artifacts. Picked 2026-12-18, variant A unless he says otherwise. Maya M5. Maya M18 (taken). Maya M21 (taken). |
| 97 | Notes and tiers | Built (#250) |  | Variants 97A and 97B. Lives in D: Genshin › Account › Characters › Notes. Picked 2026-12-18, variant A unless he says otherwise. |
| 98 | Patch changes for your roster | Built (#173) |  | Variants 98A and 98B. Lives in D: Genshin › Account › Characters › Patch changes. Picked 2026-12-18, variant A unless he says otherwise. |

## Runde 4 · Mer fra skjermen

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 99 | Bag counts from screen | Built (#178) |  | Variants 99A and 99B. Lives in D: Genshin › Progress › Plan › Bag. Picked 2026-12-18, variant A unless he says otherwise. Maya M13 (taken). |
| 100 | Endgame result reader | Built (#351) |  | Variants 100A and 100B. Lives in D: Genshin › Progress › Endgame. Picked 2026-12-18, variant A unless he says otherwise. Maya M28 (taken). Maya M55 (taken). |
| 101 | Commissions and Battle Pass read | Built (#349) |  | Variants 101A and 101B. Lives in D: Genshin › Play › Today og Home › Today. Picked 2026-12-18, variant A unless he says otherwise. Maya M5. |
| 102 | Achievements and map % | Built (#311) |  | Variants 102A and 102B. Lives in D: Genshin › Progress › Achievements. Picked 2026-12-18, variant A unless he says otherwise. |

## Runde 4 · Patch-rytmen

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 103 | Update day | Built (#130) |  | Variants 103A and 103B. Lives in D: Genshin › Play › Versions eller Home › Today. Picked 2026-12-18, variant A unless he says otherwise. Maya M8, M9. |
| 104 | Livestream day | Built (#184) |  | Variants 104A and 104B. Lives in D: Genshin › Play › Versions › Livestream. Picked 2026-12-18, variant A unless he says otherwise. Maya M8. Maya M63 (covered by M38). |
| 105 | Version recap | Built (#144) |  | Variants 105A and 105B. Lives in D: Genshin › Play › Versions › Recap. Picked 2026-12-18, variant A unless he says otherwise. Maya M5. Maya M63 (covered by M38). |
| 106 | Version diary | Built (#147) |  | Variants 106A and 106B. Lives in D: Home › Week. Picked 2026-12-18, variant A unless he says otherwise. |

## Runde 4 · Villkort

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 107 | Pull odds | Built (#129) |  | Variants 107A and 107B. Lives in D: Genshin › Pulls › Odds. Picked 2026-12-18, variant A unless he says otherwise. Maya M6. Maya M11 (taken). Maya M24 (taken). |
| 108 | Accounts | Dropped ✕ |  | Variants 108A and 108B. Lives in D: Kontovelger øverst i spillets sidemeny. Not needed: Mathias has one account. |
| 109 | Gallery | Built (#314) |  | Automatic capture waits for the endgame reader and verified wish images. Variants 109A and 109B. Lives in D: Genshin › Play › Gallery. Picked 2026-12-18 with auto capture: reads your own screenshot folder, plus one screenshot at highlights (5★ pull, endgame result) taken from the screen like the scanner. Can be turned off. Screen only, never memory or network, so it stays within the games\' terms. Maya M17 (dropped with 159). |
| 110 | Breaks and rest days | Built (#255) |  | Variants 110A and 110B. Lives in D: Home › Week og spillets meny. Picked 2026-12-18, variant A unless he says otherwise. |

## Runde 5 · Fra idé-agenten

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 111 | Shared farming | Built (#127) |  | From Claude. Variants 111A–111B. Plan grouped by drop source so one run covers several targets. Lives in D: Genshin › Progress › Plan. Mathias asked if it is multiplayer: no, it is solo farming where one run feeds several of your characters. Picked 2026-12-18: yes, "all these characters need this". Maya M6, M7. Maya M14 (taken). Maya M34 (taken). Maya M60 (taken). |
| 112 | Spending tracker | Built (#143) |  | From Claude. Variants 112A–112B. Manual log of real-money purchases per game and month, optional budget. Lives in D: Genshin › Pulls › Spending. Picked 2026-12-18. Extend with more charts and insight like the Stats page (per month, per game, per purchase type). |
| 113 | Session plan | Built (#145) |  | From Claude. Plan a session before launching; Atlas ticks items off and compares with time played. Lives in D: Genshin › Play › Sessions. Picked 2026-12-18. Most days are the same: remember yesterday's plan and suggest it automatically without nagging; one click to start. Maya M5. |
| 114 | Most used characters | Built (#304) |  | From Claude. Variants 114A–114B. Usage share per character from endgame results and teams. Lives in D: Genshin › Account › Characters › Most used. Picked 2026-12-18. Extend with the scanner: read the party from the right side of the game screen while playing; if portrait matching is unsure, use the names shown there. |
| 115 | In-game overlay | Later |  | From Claude. Variants 115A–115B. Click-through overlay window with resin, session plan and play time. Lives in D: Innstillinger › Overlay (vises over spillet). Good, but wait with it (Later). |
| 116 | Story progress | Built (#252) |  | From Claude. Story quests and hangout endings per character. Lives in D: Genshin › Account › Characters › Story. Picked 2026-12-18. Maya M17 (dropped with 159). |

## Runde 6 · Fra idé-agenten

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 117 | Weekly bosses | Built (#128) |  | From Claude. Weekly boss discounts left and which bosses still drop what your targets need. Lives in D: Genshin › Progress › Endgame. Picked 2026-12-18. Maya M6. |
| 118 | Wasted resin | Built (#153) |  | From Claude. Variants 118A–118B. Resin lost at the cap per day and month, with the usual days. Lives in D: Genshin › Progress › Plan. Picked 2026-12-18. No manual input: computed from scanner resin readings and the regen rate. |
| 119 | Friendship levels | Built (#160) |  | From Claude. Companionship level per character and who is closest to level 10. Lives in D: Genshin › Account › Characters › Friendship. Picked 2026-12-18 with the scan solution: read the friendship level on each character's profile while browsing characters, like Scan whole roster (75). No manual input. |
| 120 | Realm currency | Built (#152) |  | From Claude. Teapot coins vs cap and weekly realm shop purchases. Lives in D: Genshin › Play › Today. Picked 2026-12-18. Data must be right automatically so it never gets annoying (scan the teapot screen, regen from trust rank). |
| 121 | Calendar export | Later |  | From Claude. Variants 121A–121B. Export resets, banners and plan to an .ics calendar file or local feed. Lives in D: Innstillinger › Kalender. Maybe later. |
| 122 | Preload and disk space | Later |  | From Claude. Preload dates, size estimate and free disk space per game. Lives in D: Home › Week. Maybe later. |

## Runde 7 · Fra idé-agenten

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 123 | Domain drops | Built (#360) |  | From Claude. Variants 123A–123B. Log every artifact domain run from the reward screen with luck charts. Lives in D: Genshin › Account › Gear › Domain drops (ny lenke under Gear i sidemenyen). Maya M5: fold into 96 (waiting for Mathias). Picked 2026-12-18: build as part of Artifact inventory (#96), no own tab. |
| 124 | Primogem income | Built (#174) |  | From Claude. Variants 124A–124B. Primogem income by source per version, from scanner readings. Built as the widget Net income by version at the bottom of Pulls › Savings. Maya M5: overlaps 1 (waiting for Mathias). Picked 2026-12-18: build as part of Pull savings (#1); net income, unknown changes as unknown (M5). |
| 125 | Daily routine time | Built (#145) |  | From Claude. How long dailies take per day, from session time and scanner. Lives in D: Genshin › Play › Sessions (egen graf). Maya M5: belongs with 113/101 (waiting for Mathias). Picked 2026-12-18: build as part of Session plan (#113). |
| 126 | Cooldowns | Built (#175) |  | From Claude. Variants 126A–126B. Expeditions, transformer and other cooldowns read from screen. Lives in D: Genshin › Play › Today, og samlet på Home › Today. Maya M5: only with an action in 35/44 (waiting for Mathias). Picked 2026-12-18. Show "last confirmed", never guess (M5). |
| 127 | Event history | Built (#144) |  | From Claude. Completed events and rewards per version with completion chart. Lives in D: Genshin › Play › Versions › Events. Maya M5: belongs in 105 (waiting for Mathias). Picked 2026-12-18: build as part of Version recap (#105); unknown is not "not completed" (M5). |
| 128 | Progress per hour | Dropped ✕ |  | From Claude. Upgrades, primos and resin used per hour of play, weekly trend. Lives in D: Genshin › Play › Sessions › Efficiency. Maya M5: set aside (waiting for Mathias). Dropped 2026-12-18. |

## Runde 8 · Fra idé-agenten

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 129 | Daily check-in reminder | Built (#183) |  | From Claude. Reminder and link for the HoYoLAB daily check-in per game; no login or automation. Source: popular auto check-in tools on Reddit/GitHub. Lives in D: Home › Today (én linje per spill). Picked 2026-12-18. Maya M15 (taken). |
| 130 | Who should wear this? | Built (#146) |  | From Claude. Variants 130A–130B. After a scan, rank which of your characters a new artifact suits. Source: HSR 2.4 relic recommendations (Siliconera). Lives in D: Genshin › Account › Gear › Artifacts. Maya M10 (taken). Picked 2026-12-18 together with M10 (team conflict). |
| 131 | Card collection (TCG) | Later |  | From Claude. Genius Invokation card collection read from the card book. Source: collection trackers like Paimon.moe. Lives in D: Genshin › Account › Collection › Cards. On hold (2026-12-18). |
| 132 | Next cycle readiness | Built (#148) |  | From Claude. Variants 132A–132B. Next endgame lineup vs your built teams before reset. Source: pre-reset planning posts on Reddit. Lives in D: Genshin › Progress › Endgame, og én linje per spill på Home › Week. Picked 2026-12-18 and extended: show which bosses/enemies matter, suggest teams against them, a toggle that also shows characters you do not own, and one click adds such a character to the wishlist / pull plan. |
| 133 | Monthly shop | Later |  | From Claude. Monthly starglitter shop: this month's 4★ and whether a copy helps you. Lives in D: Genshin › Pulls › Shop. Maybe later (Mathias, 2026-12-18). |

## Runde 9 · Fra idé-agenten

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 134 | Gear conflicts | Built (#493) |  | From Claude. Variants 134A–134B. Saved gear per team and warnings when two teams need the same piece. Source: ZZZ loadout requests (ComicBook). Lives in D: Genshin › Account › Teams. Mathias 2026-12-18: did not understand it; card expanded with an example, still undecided. Maya M18 (taken). Picked by Mathias in the control panel 2026-12-20 (variant A), in Maya M18's narrower form as the card recommended. |
| 135 | Pull or skip? | Built (#281) |  | From Claude. Built as a reserve the player sets under Savings, with pity, guarantee and odds shown beside it (spec 135, Maya M11). The original idea was one pull/skip verdict per upcoming banner; that verdict is not built. Source: frequent 'should I pull' posts on Reddit. Lives in D: Genshin › Pulls › Wishlist. Maya M11 (taken). Picked 2026-12-18: build inside Savings (#1) as a reserve the player chooses (Maya M11), with odds from Pull odds (#107). No Pull/Skip verdict. Maya M23 (taken). Maya M24 (taken). Maya M40 (taken). |
| 136 | Expiring soon | Built (#284) |  | From Claude. Things that expire at version or month end across games. Lives in D: Home › Week. Maya M12 (taken). Maya M15 (taken). Picked 2026-12-18, with Maya M12 (play, claim and shop deadlines kept apart). Maya M26 (taken). Maya M30 (taken). Maya M48 (taken). |
| 137 | Roster gaps | Built (#316) |  | Maya improvement taken (M23): clarify usual roles versus team combinations. From Claude. Variants 137A–137B. Element x role matrix of built characters with gaps and banners that fill them. Source: role-based lists on Prydwen. Lives in D: Genshin › Account › Characters › Gaps. Picked 2026-12-18, variant 137A. Maya M23 (taken). |
| 138 | Surplus materials | Built (#313) |  | From Claude. Materials far above any target's need, with conversion suggestions; uses screen bag counts. Lives in D: Genshin › Progress › Plan › Bag. Maya M13 (taken). Picked 2026-12-18: build as a Surplus section on the Bag page (#99), with Maya M13. |

## Runde 10 · Flere spill

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 139 | Echo tuning (Wuthering Waves) | Picked |  | From Claude. Echo tuning log for Wuthering Waves with substat hit rates vs expected. Needs WuWa as a game first. Source: wuwa-optimizer, Mobalytics echo guide. Lives in D: Wuthering Waves › Account › Gear › Echo tuning. Picked 2026-12-18. Needs Wuthering Waves as a game first. |
| 140 | Reserved Trailblaze Power (Star Rail) | Built (#348) |  | From Claude. Shows HSR Trailblaze Power and the reserve pool with when it fills. Lives in D: Honkai: Star Rail › Play › Today. Picked 2026-12-18: build as part of the Stamina plan (#3) for Star Rail. Maya M39 (taken). |
| 141 | Weekly caps (ZZZ) | Built (#384) |  | From Claude. ZZZ weekly limits read from screen. Lives in D: Zenless Zone Zero › Play › Today. Picked 2026-12-18: build as the ZZZ rows in Reset lanes (#35). |
| 142 | Gifts and friends (Petit Planet) | Picked |  | From Claude. Learns villager gift preferences in Petit Planet from on-screen reactions. Lives in D: Petit Planet › Play › Friends. Picked 2026-12-18. No spec yet: waits until the game's gift system is known. |
| 143 | Garage (NTE) | Picked |  | From Claude. NTE car collection and upgrades read from the garage screen. Lives in D: Neverness to Everness › Account › Collection › Garage. Picked 2026-12-18. Spec when the game's garage system is known. |

## Runde 11 · Mindre mas, flere spill

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 144 | Busy day | Built (#280) |  | From Claude. Busy-day switch that keeps only progress-critical tasks across games with total time. Source: PC Gamer 'all gacha'd out'. Lives in D: Home › Today (switch at the top). Picked 2026-12-18: build as a busy-day switch in Today (#44). Maya M20 (taken). Maya M30 (taken). Maya M47 (taken). |
| 145 | Data Bank (Wuthering Waves) | Picked |  | From Claude. WuWa Data Bank level and echoes recorded per class. Lives in D: Wuthering Waves › Account › Collection › Data Bank. Picked 2026-12-18. With Echo tuning (#139) when Wuthering Waves is added. |
| 146 | Agent trust (ZZZ) | Built (#383) |  | From Claude. ZZZ agent trust levels; same page as Friendship (#119). Lives in D: Zenless Zone Zero › Account › Characters › Trust. Picked 2026-12-18: build on the Friendship page (#119), same page for all games. |
| 147 | Routine runner | Built (#301) |  | From Claude. Variants 147A–147B. One-click daily round: launches games in order, shows each game's short list, moves to the next on close. Lives in D: Home › Today ('Start round' button). Picked 2026-12-18 (variant A unless he says otherwise). Maya M27 (taken). |
| 148 | Savings in all games | Built (#279) |  | From Claude. All premium currencies as pulls side by side across games. Source: Gacha Tracker. Lives in D: Home › Week. Picked 2026-12-18: build as a cross-game row on Home, part of Pull savings (#1). Maya M40 (taken). |

## Runde 12 · Små ting som lønner seg

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 149 | Monthly passes | Built (#315) |  | From Claude. Days left on each monthly pass across games, with a collect action for a pass you already have (spec 149, Maya M15). The original 3-day expiry reminder is not built. Lives in D: Home › Week. Maya M15 (taken). Picked 2026-12-18, with Maya M15 (collect action instead of a renewal reminder). |
| 150 | Double drops | Built (#333) |  | From Claude. Variants 150A–150B. Double-drop events with where to spend stamina today based on your plan. Lives in D: Home › Today and the game's Plan. Maya M14 (taken). Picked 2026-12-18: build as a ×2 badge on existing farm recommendations (Maya M14, closest to 150B). |
| 151 | Echo of War (Star Rail) | Built (#347) |  | From Claude. HSR weekly bosses with needs from your targets; same logic as Weekly bosses (#117). Lives in D: Honkai: Star Rail › Progress › Endgame. Picked 2026-12-18: build on the Weekly bosses page (#117), one page for all games. |
| 152 | Garden and crafting (Petit Planet) | Built (#337) |  | From Claude. Life-sim timers (crops, workshop, visitors) shown as clock times. Lives in D: Petit Planet › Play › Today. Picked 2026-12-18: build as Cooldowns (#126) for life-sim. |
| 153 | Luck vs other players | Later |  | From Claude. Compare pull luck with opted-in Atlas users. Needs sign-in. Source: wuwatracker global stats. Lives in D: Genshin › Pulls › Luck. Mathias 2026-12-18: can wait. |

## Runde 13 · Fra Codex

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 154 | Correct play time | Built (#300) |  | From Codex. Left a game running over dinner? On the original session, mark 18:20–19:05 as away and preview the change to daily and weekly totals. Keep the recorded session, notes and tags intact so the correction can be undone. Lives in D: Game › Play › Sessions › Journal. Picked 2026-12-18. Maya M22 (taken). |
| 155 | Restore preview | Built (#302) |  | From Codex. Compare a backup with the current archive before restoring. Show which games, sessions and builds would be added, replaced or removed. Flag unreadable data and let the user cancel without writing anything. Lives in D: Settings › Data › Backups. Picked 2026-12-18 (Maya M16 follows it). Maya M19 (taken). |
| 156 | Artifact upgrade history | Built (#426) |  | From Codex. Follow one artifact from +0 to +20. Pin it and compare recorded substats after each upgrade, even when the wearer changes. Leave missing rolls unknown and ask before linking similar pieces. Extends idea 96. Lives in D: Genshin › Account › Gear. Picked 2026-12-18. Build after Artifact inventory (#96). Maya M18 (taken). |
| 157 | First clear | Built (#431) |  | From Codex. Record attempts against one boss or challenge, including failed runs. After the first win, compare the team and one short change note with the last failed attempt. Count logged attempts only. Lives in D: Game › Progress › Endgame. Picked 2026-12-18: build in the same log as Endgame result reader (#100). |
| 158 | Would I pull again? | Dropped ✕ |  | From Codex. Revisit a character 30 days after a logged pull and record Yes, No or Unsure with an optional private reason. Show past answers when considering a rerun, without guessing from play time. Extends idea 135. Lives in D: Game › Pulls › Reruns. Dropped by Mathias 2026-12-18. |
| 159 | Spoiler covers | Dropped ✕ |  | From Codex. Hide selected screenshots behind a neutral cover until a chosen quest is marked complete. Keep thumbnails and titles hidden in Atlas, allow a one-time reveal and leave original files untouched. Depends on ideas 109 and 116. Lives in D: Genshin › Play › Gallery. Dropped by Mathias 2026-12-18. Maya M17 (dropped with 159). |

## Runde 14 · Utvidelser av sider du har

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 160 | When you play | Built (#367) |  | From Claude. Variants 160A–160B. Weekday × hour heatmap of when you play, from logged sessions in all games. Lives in D: Home › Week and the game's Sessions. Maya M22 (taken). Picked 2026-12-19: variant A (weekday × hour), with a range that also covers the whole year, not just the last 8 weeks. |
| 161 | Tower of Adversity (Wuthering Waves) | Picked |  | From Claude. Tower of Adversity stars per floor, team used and stars/Astrite still open before reset. Lives in D: Wuthering Waves › Endgame. Maya M28 (taken). Picked 2026-12-19. |
| 162 | Drive disc goals (ZZZ) | Picked |  | From Claude. Target drive-disc set and main stats per agent, checked against scanned discs. Lives in D: Zenless Zone Zero › Gear. Maya M21 (taken). Picked 2026-12-19. Maya M57 (waiting for Mathias). |
| 163 | Atlas storage | Built (#368) |  | From Claude. How much disk Atlas uses (thumbnails, backups, scanner cache, data) with a safe clean-up. Lives in D: Settings › Data. Maya M19 (taken). Picked 2026-12-19. |
| 164 | Tray quick view | Built (#362) |  | From Claude. Extends the existing tray panel (idea 19, PR #69), which already shows play time and the next reset; new is the list of what is left today per game. Lives in D: Windows system tray. Maya M20 (taken). Picked 2026-12-19. Maya M47 (taken). |

## Runde 15 · Ønske fra Mathias

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 165 | Bosses and suggested teams | Built (#366) |  | From Claude. Requested by Mathias 2026-12-19: every boss with a suggested team from your owned characters, plus a toggle for strong future pulls that one click adds to the wishlist. Builds on Next cycle readiness (132) and Weekly bosses (117). Lives in D: The game's Endgame page. Picked 2026-12-19 (his own idea). Maya M37 (taken). |

## Runde 16 · Seks idé-agenter, ett tema hver

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 172 | Region mastery (Genshin Impact) | Picked |  | From Claude. Oculi, Statue of the Seven and Reputation per nation, with the primogems still unclaimed. Lives in D: Genshin Impact › Exploration. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. Maya M58 (waiting for Mathias). |
| 173 | Weapon banner and guarantees (Genshin Impact) | Picked |  | From Claude. Epitomized Path, Capturing Radiance and worst-case cost to a guaranteed target weapon. Lives in D: Genshin Impact › Pulls. Maya M35 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 174 | Speed tuning (Star Rail) | Picked |  | From Claude. Checks a team's scanned SPD against its breakpoints and shows the turn order, so you see exactly how much speed is missing. Lives in D: Honkai: Star Rail › Teams. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. Maya M61 (taken). |
| 175 | Light cones (Star Rail) | Picked |  | From Claude. Lists every owned light cone with superimposition and wearer, flags unused 5★ ones and suggests better fits from what you own. Lives in D: Honkai: Star Rail › Gear. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 176 | Disc swap check (ZZZ) | Picked |  | From Claude. Compares each newly scanned Drive Disc with what every agent wears and shows who gains most, or whether it is fodder. Lives in D: Zenless Zone Zero › Gear. Maya M36 (taken). Maya M44 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 177 | Squads with role check (ZZZ) | Picked |  | From Claude. A ZZZ squad builder that checks roles, attribute and faction bonuses and disc readiness for each three-agent team. Lives in D: Zenless Zone Zero › Teams. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 178 | Echo loadouts (Wuthering Waves) | Picked |  | From Claude. Echo loadouts: fill the 12-cost budget from your scanned echoes and see which swap raises crit value or completes a set bonus. Lives in D: Wuthering Waves › Gear. Maya M36 (taken). Maya M44 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 179 | Forte board (Wuthering Waves) | Picked |  | From Claude. Forte board: skill levels, Inherent skills and stat nodes per resonator, plus the materials still missing to finish. Lives in D: Wuthering Waves › Characters. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 180 | Coin ledger (Petit Planet) | Picked |  | From Claude. Track Petit Planet coins earned and spent per day, and see when you can afford each item you're saving for. Lives in D: Petit Planet › Plan. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 181 | Quest trail (NTE) | Picked |  | From Claude. See which NTE quests you left unfinished, with the last objective and a screenshot of where to go next. Lives in D: Neverness to Everness › Exploration. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 182 | Week load | Picked |  | From Claude. Estimates whether you can finish every weekly chore across all games before the reset, based on how long they really took you. Lives in D: Home › Week. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 183 | Habits | Picked |  | From Claude. A year-long heatmap and per-game stats showing how consistently you finish daily routines and which chores you skip most. Lives in D: Home › Habits. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |

## Klient · Runde 1 · App-rammen

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 166 | Side menu that always fits | Built (#471) |  | From Claude (client team). Variants 166A–166B. The game side menu never gets cut off on short windows: sections collapse (remembered per game) and the menu scrolls on its own. Lives in D: Every game › side menu. Maya M31 (taken). Maya M41 (taken). Maya M54 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 167 | Numbers in the side menu | Picked |  | From Claude (client team). Short values next to side-menu items (Today: 2 left, Pulls: 47 pity, Gear: 4 to farm), using the existing count style. Lives in D: Every game › side menu. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 168 | Rail at a glance | Picked |  | From Claude (client team). Rail game icons get a small dot when something is waiting today, and a hover card with name, last played and 2–3 things due. Lives in D: Rail (left strip). Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 169 | Footer status line | Built (#510) |  | From Claude (client team). Variants 169A–169B. Use the empty right side of the footer for health: last backup, data freshness, scanner, new errors (A: always shown; B: only when something needs you). Lives in D: Footer, every page. Maya M32 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 170 | Page name in the top bar on scroll | Picked |  | From Claude (client team). When the banner scrolls away, the top bar shows a small game icon and the page name next to back/forward. Lives in D: Top bar, game pages. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 171 | One side menu everywhere | Picked |  | From Claude (client team). Settings uses the same SideMenu (sections App, Tracking, Your data) and page width as games and Insights instead of its own menu. Lives in D: Settings. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |

## Runde 17 · Seks idé-agenter

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 184 | Team energy check (Genshin Impact) | Picked |  | From Claude. Checks every team member's Energy Recharge against what the rotation needs and shows who falls short and by how much. Lives in D: Genshin Impact › Teams. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. Maya M61 (taken). |
| 185 | Book days (Genshin Impact) | Picked |  | From Claude. A weekly calendar of which talent domains are open each day and which of your characters need them. Lives in D: Genshin Impact › Plan. Maya M34 (taken). Picked by Mathias in the control panel 2026-12-20. Maya M60 (taken). |
| 186 | Dual banner planner (Star Rail) | Built (#475) |  | From Claude. Shows pity and guarantee on both Star Rail banners and what your warps cover if you split them between the character and the Light Cone. Lives in D: Honkai: Star Rail › Pulls. Maya M35 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 187 | Relic bag space (Star Rail) | Picked |  | From Claude. Tracks how full the Star Rail relic bag is, how many Cavern runs fit before it is full, and which relics are safe to salvage. Lives in D: Honkai: Star Rail › Gear. Maya M36 (taken). Maya M44 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 188 | Pull channels and pair planner (ZZZ) | Picked |  | From Claude. Per-channel pity for Agent, W-Engine, Bangboo and Stable, plus a planner for agent + signature engine budget. Lives in D: Zenless Zone Zero › Pulls. Maya M35 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 189 | Mindscapes and cinema (ZZZ) | Picked |  | From Claude. Mindscape level per agent with typical cost to the next one and cinema scenes unlocked. Lives in D: Zenless Zone Zero › Characters. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 190 | Whimpering Wastes and Hologram (Wuthering Waves) | Picked |  | From Claude. Variants 190A–190B. Stars, best time, team and open Astrite for Whimpering Wastes, Hologram Challenge and the Weekly Challenge, with history per cycle. Lives in D: Wuthering Waves › Endgame. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 191 | Rotation sheets (Wuthering Waves) | Picked |  | From Claude. Variants 191A–191B. Per-team rotation sheet with Concerto chain and an Energy Regen check against the stats scanned from the Attributes screen. Lives in D: Wuthering Waves › Teams. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 192 | Recipe and crop planner (Petit Planet) | Picked |  | From Claude. Pick recipes and see missing ingredients, what to plant and when the crops are ready. Lives in D: Petit Planet › Plan. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 193 | Ascension planner (NTE) | Picked |  | From Claude. Set level targets per character and get a farming list of what's missing. Lives in D: Neverness to Everness › Plan. Maya M36 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 194 | Server clocks and day start | Built (#509) |  | From Claude. Variants 194A–194B. Shows each game's real reset times on your clock, lets you set when your day starts, and warns when daylight saving shifts them. Lives in D: Settings › Games › Server & resets. Maya M33 (taken). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 195 | Data freshness | Picked |  | From Claude. Variants 195A–195B. Shows which tracked numbers are fresh or stale and which in-game screen to open to refresh them. Lives in D: Home › Today (and Settings › Tracking for the threshold). Maya M32 (taken in part). Maya M53 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). Maya M62 (taken). |

## Runde 18 · Seks idé-agenter

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 196 | Endgame history (Genshin Impact) | Picked |  | From Claude. Endgame shows a year of Abyss, Theater and Stygian results per cycle, with the team used and clear time. Lives in D: Genshin Impact › Endgame. Picked by Mathias in the control panel 2026-12-20. |
| 197 | Crown of Insight (Genshin Impact) | Picked |  | From Claude. Plan tracks Crowns of Insight in the bag against planned talents, with a queue showing who should get one first. Lives in D: Genshin Impact › Plan. Picked by Mathias in the control panel 2026-12-20. |
| 198 | Trace board (Star Rail) | Picked |  | From Claude. Variants 198A–198B. A per-character page for Star Rail skills and Traces that lists missing nodes and the materials each one needs. Lives in D: Star Rail › Characters. Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 199 | Relic set coverage (Star Rail) | Picked |  | From Claude. A set-by-slot grid of relics you own against what your characters need, with the Cavern run that fills the most gaps. Lives in D: Star Rail › Gear. Picked by Mathias in the control panel 2026-12-20. |
| 200 | Agent upgrade plan (ZZZ) | Picked |  | From Claude. A prioritized per-agent upgrade queue for ZZZ with material have/need and the battery cost of closing each gap. Lives in D: Zenless Zone Zero › Plan. Picked by Mathias in the control panel 2026-12-20. |
| 201 | Hollow Zero run log (ZZZ) | Picked |  | From Claude. A per-run Hollow Zero log with route, boss, squad, clear time and rank, plus squad and Resonia stats. Lives in D: Zenless Zone Zero › Endgame. Picked by Mathias in the control panel 2026-12-20. |
| 202 | Waveplate budget (Wuthering Waves) | Picked |  | From Claude. Plan how to spend Waveplates before the cap, tied to your goals in Plan. Lives in D: Wuthering Waves › Plan. Picked by Mathias in the control panel 2026-12-20. |
| 203 | Echo cleanup (Wuthering Waves) | Picked |  | From Claude. Rank scanned echoes by fit to each resonator and flag the safe ones to feed. Lives in D: Wuthering Waves › Gear. Maya M44 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 204 | Achievements (Petit Planet) | Picked |  | From Claude. Achievement tracker with closest-to-done list, categories and claimable gems. Lives in D: Petit Planet › Collection. Picked by Mathias in the control panel 2026-12-20. |
| 205 | Consoles and modules (NTE) | Picked |  | From Claude. NTE gear page with console sets, active bonuses and swap suggestions. Lives in D: Neverness to Everness › Gear. Picked by Mathias in the control panel 2026-12-20. |
| 206 | Tracking rules | Built (#492) |  | From Claude. Choose what counts as playing time (idle timeout, minimum session, merge gap, launchers) with a 30-day before/after preview. Lives in D: Settings › Tracking rules. Maya M42 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 207 | Pull runway | Built (#512) |  | From Claude. A forecast of pulls available on each wishlist banner date across all games, with conflict warnings. Lives in D: Home › Week. Maya M40 (taken). Picked by Mathias in the control panel 2026-12-20. |

## Klient · Runde 2 · Små vinduer og snarveier

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 208 | Side menu as a picker in small windows | Built (#595) |  | From Claude (client team). Variants 208A–208B. Below 1000 px wide the side menu turns into a picker button (section · page ▾) so content gets the full width. Lives in D: Every game and Insights, narrow windows. Maya M41 (taken). Maya M54 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 209 | Insights and Records in the rail | Picked |  | From Claude (client team). Give Insights and Records their own rail icons under Home so they are one click away from anywhere. Lives in D: Rail (left strip). Picked by Mathias in the control panel 2026-12-20. |
| 210 | Games on break one click away | Picked |  | From Claude (client team). A small +N under the rail games lists games on break (from the shelf) with days since last played. Lives in D: Rail (left strip). Maya M45 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 211 | Tracking chip menu | Picked |  | From Claude (client team). Clicking the Tracking chip opens a small menu: games watched, last session, pause 1 hour / until tomorrow, settings link. Lives in D: Top bar, right side. Maya M42 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 212 | Keyboard jumps between games and pages | Picked |  | From Claude (client team). Ctrl+1–9 jumps to rail games, Ctrl+0 to Home, Alt+Up/Down moves through the side menu; numbers show on rail icons while Ctrl is held. Lives in D: Whole app (shortcuts). Maya M45 (taken). Picked by Mathias in the control panel 2026-12-20. |

## Home · Ryddigere oppsett (Mathias' ønske)

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 214 | Home without holes | Built (#535) |  | From Claude. Variants 214A–214C. Home Today has big empty gaps because tall narrow widgets sit in a simple 3-column grid. A: fixed main column + side column. B: keep S/M/L but pack the grid densely so gaps fill. C: A combined with 215–220 (page about half as long). Lives in D: Home › Today (and Week). Maya M49 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant C). |
| 215 | One Today list | Built (#469) |  | From Claude. Merge Do now, the streak warning, Daily round and Checklist into one Today widget: Do first rows, then the checklist per game, streak as a chip on the game, Start round in the header. Lives in D: Home › Today. Maya M47 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 216 | One Coming up list | Built (#580) |  | From Claude. Merge Next 24 hours and Coming up into one Coming up widget with two parts: Next 24 hours (5 rows + Show more) and Later. Lives in D: Home › Today. Maya M48 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 217 | Favourites inside Games | Built (#534) |  | From Claude. Put the favourite star on each Games row and drop the separate Favourite games widget. All games are listed, favourites first. Lives in D: Home › Today › Games. Maya M52 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 218 | Empty widgets shrink | Built (#573) |  | From Claude. Empty widgets (Pinned characters, Since last time, Recently viewed) collapse to one slim line with a hint and Hide, and grow back when they have content. Lives in D: Home › Today. Maya M52 (taken). Maya M53 (taken in part). Picked by Mathias in the control panel 2026-12-20. |
| 219 | Event rewards as rows | Built (#533) |  | From Claude. Show Event rewards as one compact row per event (name + deadline, reward, Claim); deadlines within 3 days highlighted. Six events take about 260 px instead of 740. Lives in D: Home › Today › Event rewards. Maya M50 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 220 | Stamina strip at the top | Built (#507) |  | From Claude. Move stamina to a slim strip of one small card per game right under the Home header (value, meter, full at, Edit/Set); drop the Stamina widget. Lives in D: Home › Today, under the header. Maya M51 (taken). Picked by Mathias in the control panel 2026-12-20. |
| 221 | Tidy Week tab | Picked |  | From Claude. Week tab: game cards in an even 3 + 3 grid with full names, and the bottom widgets paired so no gaps are left (This week + Daily streak, When you play + Records, Passes + Time off + Wrapped). Lives in D: Home › Week. Maya M52 (taken). Picked by Mathias in the control panel 2026-12-20. |

## Klient · Runde 3 · Sidemeny og sidetittel

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 222 | Cleaner page title | Built (#494) |  | From Claude (client team). Variants 222A–222C. Drop the repeated section label in game page titles (PULLS Pulls): A plain big title, B title and tabs on one row, C title with a one-line number summary. Lives in D: Every game and Insights › page title. Maya M54 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). |
| 223 | Side menu style | Built (#511) |  | From Claude (client team). Variants 223A–223C. Three side-menu styles: A line icons per item, B sub-pages nested under the active page instead of a tab row, C no section labels with dividers and an accent bar on the active item. Lives in D: Every game › side menu. Maya M54 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant A). |

## Design · Pages without data (Mathias' wish)

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 224 | Pages without data | Picked |  | From Claude (design team). Variants 224A–224C. Mathias said pages without data look odd (large "Unknown", "Unknown" plus "Edit" on every row, an empty hole). Applies to every page. In all variants a row without a value is one line with one "Add count" button, and a panel that needs more data shows one muted line. A: the stat row is hidden and one card with one gold action takes its place. B: the stat row stays with a muted dash. C: the stat row becomes one line with an action. Recommended: C. The rule goes into docs/DESIGN.md §4.2 once he has picked. Mockups: project files `design/tomme-tilstander/`. Maya M53 (taken in part). Picked by Mathias in the control panel 2026-12-20 (variant B). |

## Runde 19 – seks idé-agenter (20. des)

| # | Idea | Status | Version | Notes |
|---|---|---|---|---|
| 225 | Specialty runs (Genshin Impact) | Picked |  | From Claude. Shows which local specialties your plan still needs, with 48 h respawn timers per region and a short suggested route. Lives in D: Genshin Impact › Plan. Picked by Mathias in the control panel 2026-12-20. Maya M60 (taken). |
| 226 | Card collection (Genshin Impact TCG) | Picked |  | From Claude. Tracks your Genius Invokation TCG cards, what is missing and how to get it, with progress per set. Lives in D: Genshin Impact › Collection. Picked by Mathias in the control panel 2026-12-20. |
| 227 | SP and Break check (Star Rail) | Picked |  | From Claude. Checks each saved team's Skill Point balance and Break Effect against its target. Lives in D: Honkai: Star Rail › Teams. Picked by Mathias in the control panel 2026-12-20. Maya M61 (taken). |
| 228 | World chests (Star Rail) | Not picked |  | From Claude. Shows chests found and missing per world, read from the map screen. Lives in D: Honkai: Star Rail › Exploration. Maya M58 (waiting for Mathias). |
| 229 | Endgame squad splitter (ZZZ) | Not picked |  | From Claude. Splits your built agents into three non-overlapping Deadly Assault squads and shows the single upgrade that helps most. Lives in D: Zenless Zone Zero › Endgame. Maya M57 (waiting for Mathias). |
| 230 | Inter-Knot level (ZZZ) | Not picked |  | From Claude. Shows your Inter-Knot level, EXP pace, upcoming level rewards and today's Daily Engagement. Lives in D: Zenless Zone Zero › Overview. Maya M59 (waiting for Mathias). |
| 231 | Tacet Field drops (Wuthering Waves) | Picked |  | From Claude. Every Tacet Field run is logged from the reward screen, showing drops per set, cost and main stat, and the Waveplates spent per 5★ echo. Lives in D: Wuthering Waves › Plan. Picked by Mathias in the control panel 2026-12-20. |
| 232 | Resonance chains (Wuthering Waves) | Picked |  | From Claude. Shows each resonator's chain level, what the next node gives and the copies it needs, with ready-to-unlock nodes on top. Lives in D: Wuthering Waves › Characters. Picked by Mathias in the control panel 2026-12-20. |
| 233 | Team coverage (NTE) | Picked |  | From Claude. Shows which elements and roles your NTE roster covers, and the best teams you can build from owned characters. Lives in D: Neverness to Everness › Teams. Picked by Mathias in the control panel 2026-12-20. |
| 234 | Birthdays and festivals (Petit Planet) | Picked |  | From Claude. Lists the next 14 days of birthdays and festivals with a gift and crafting check against your stock. Lives in D: Petit Planet › Plan. Picked by Mathias in the control panel 2026-12-20. |
| 235 | Alert rules | Picked |  | From Claude. Build your own notification rules, like resin at 150 or pity at 70, with quiet hours and a limit of one alert per day. Lives in D: Settings › Alerts. Picked by Mathias in the control panel 2026-12-20. Maya M62 (taken). |
| 236 | Focus time | Picked |  | From Claude. See how much of the time a game was open you actually played, split into open, in focus and active. Lives in D: Insights › Focus time. Picked by Mathias in the control panel 2026-12-20. |
| 237 | Today game cards | Built (#545) |  | From Codex. Place a compact game shelf above daily tasks. Keep the rail and Today and Week controls. Selected by Mathias in the side by side review. [Comparison](design-225/Par-Start.png) |
| 238 | Game shortcuts and play history | Picked |  | From Codex. Part 1 Built (#544). Rich mode shows up to four owned character links and the roster link beside the mode selector. Part 2 awaits Mathias's choice of placement for play time and recent sessions in #485. [Comparison](design-225/Par-Spill.png) |
| 239 | Owned first and Eidolon badges | Picked |  | From Codex. Show owned portraits first in All and display a known Eidolon on the portrait without opening details. Selected by Mathias in the side by side review. [Comparison](design-225/Par-Samling.png) |
| 241 | Tidier Home and game pages | Picked |  | From Claude. One large Do first field and a short game list on Home, a low banner and only the current menu section open on game pages, and one row of key numbers on Overview. Replaces parts of 166, 209, 220 and 237. Part 1 (game pages) Built (#618). Part 2 is Home. Spec docs/specs/241.md. Picked by Mathias from before and after pictures 2026-12-21. |

## Build plan for picked ideas

- **Rule (Mathias, 2026-12-18):** every new page must get a sensible place in the game's side menu (or Home), so it is easy to reach.

Rules for every wave: one parallel agent per idea, each its own PR; new behaviour comes with new tests in `test/` (AGENTS.md); logic in testable modules; no Genshin in shared UI; follow the mockup PNG; screen-only data.

- **Waves 0, A, B (partly), C (11)**: built, see statuses above. Remaining from B: 5 Patch prep (after 1 and 16).
- **Wave C, play time**: 8 Versions tab, 9 Session journal, 12 Compare. Pure functions in `src/time.js` with tests per function.
- **Wave D, app**: 19 Tray panel, 20 + 73 notifications (pure scheduler module, quiet while a game runs), 22 Profile, 29 Achievements (one test per rule), 30 Timeline (after 29, 18).
- **Wave S, structure**: build the chosen concept (A/B/C): navigation, Library/Home, game page grouping. Tests for route/nav helpers in `src/nav.js`. Status: structure D chosen; Home Today/Week (D1–D3) built in #79, rail + bell (D7B) in #80, game workspace side menu (D4, D6) in #81, navigation cleanup (Home = Today/Week, Insights, Records, per-game Collection, Profile in the rail) in this PR.
- **Wave E, round 2 picks**: 35 Reset lanes, 38 Monthly report, 40 Rerun forecast, 39 Luck report, 43 Edit layout (layout store first), 44 Today, 45 Game overview, 46 Pins and recents, 48 Settings sections, 60 Codex. 49/50/54 wait for sign-in (54 local model first).
- **Wave F, Hall of fame**: 58A page per game, 58B across games, 58C records on character pages. Shared `src/records.js` (record log, per-game score) with tests.
- **Wave G, Star Rail and ZZZ**: 61 Relics, 62 W-engines and Bangboo, 63 Universe, 64 HSR endgame (+ zero-cycle), 65 Eidolons, 66 ZZZ endgame. Needs scanner support per game first (one agent: HSR/ZZZ screen layouts + parse fixtures) (scanner support per game: Built (#388), readers stay off until screenshots), then one agent per idea. Tests: parse fixtures, roll counting, zero-cycle flag.
- **Wave H, games**: 67 Game templates, 68 Import installed games (local files only; parser tests with sample vdf/manifests), 69 Season board, 70 Collections (Omnidex OCR), 71 Exploration.
- **Wave I, scanner and data**: 73 Activity feed, 74 Review misreads, 75 Scan whole roster, 76 Scanner health, 77 Value history + conflicts, 78 Export/import (round-trip and merge tests).
- **Wave J, goals and polish**: 79–84 goals, roadmap, resolutions, seasons, pace, templates (shared `src/goals.js`); 85–90 shortcuts, what's new, right-click, multi-select, accessibility, startup/running status.
- **Wave K, picked 2026-12-18 (after S)**: game dashboards 91 Account overview, 92 Life-sim overview, 93 Version-day mode, 94 This week in this game (they fill the D workspace Overview); characters 95 Weapons, 96 Artifact inventory, 97 Notes and tiers, 98 Patch changes; screen reading 99 Bag counts, 100 Endgame results, 101 Commissions and Battle Pass, 102 Achievements and map % (extend the screen-only scanner, parser tests with sample OCR text); patch rhythm 103 Update day, 104 Livestream day, 105 Version recap, 106 Version diary; 107 Pull odds (pure probability module with tests), 109 Gallery (own screenshot folder by timestamp + optional auto screenshot at highlights via the scanner's screen capture; screen only; tests for session matching), 110 Breaks and rest days (streak/notification rules skip break days, tests). From round 2/3: 31 Game shelf, 32 Attention shift, 33 First 30 days, 34 Welcome back, 36 Played log, 72 Home journal. Variant A for round 4 unless Mathias says otherwise.
