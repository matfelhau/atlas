# Instructions for AI assistants (ChatGPT / Codex / Claude)

Before you change anything in this project, read **[DESIGN.md](DESIGN.md)** and follow it. It defines the look (dpm.lol-inspired, minimal, dark), the colour tokens, the reusable components and the data rules.

Short version:
- Keep it minimal and show only necessary info. Reuse the existing CSS classes and tokens in `src/styles.css`.
- Never show live or ticking timers, and never mix demo data with real data.
- Support many games: add games in `electron/games.cjs` and never hard-code Genshin into shared UI.
- Write all UI text in English.
- Verify visually with `npm run shot` and look at `shots/*.png` at both window widths.
