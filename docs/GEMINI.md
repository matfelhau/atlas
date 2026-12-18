# Gemini advisory pilot

Gemini suggests independent QA scenarios for Kontrollrom. It does not see the current implementation, approve PRs, or replace Claude and Codex review. The manual pilot sends fixed scenarios. The separate issue queue can also send an explicit synthetic question from the repository owner. The runner reads two scripts from main. The job does not install project dependencies.

## Activation

1. Review and merge the workflow manually. Use a dedicated [AI Studio API key](https://aistudio.google.com/apikey) limited to the Gemini API. Confirm the project quota and billing terms before use. No billing setup is part of this pilot.
2. Add the key as the GitHub Actions repository secret `GEMINI_API_KEY`. Only use this in a repository with trusted workflow editors. Never paste a key into chat, an issue or a commit.
3. In Actions, select Gemini advisory pilot, Run workflow, main. Choose restore for the first run. One run makes one request. This manual workflow runs separately from the queue and does not consume its allowance.
4. Download the gemini-advice artifact within seven days. Treat the text as untrusted advice. Independently reproduce findings using synthetic data, then route verified issues to Plan or QA through GitHub. Do not execute output.

The other scenarios cover offline sync conflicts and selective profile sharing. The [Interactions API](https://ai.google.dev/gemini-api/docs/interactions) request uses store=false. This is not a contractual guarantee of zero provider retention. Remove the secret or disable the workflow to stop use. A chat session in Gemini is separate and does not automatically receive these reports.

## Independent queue in issue #310

Deploy the reviewed Gemini issue queue workflow on main. Keep #310 open and unlocked. The maintainer account matfelhau can post a new comment consisting of one command. Use a fresh G-number (03 through 999999). Examples are illustrative and will not run from this document.

    /gemini G03 ask Hvordan teste at gamle data ikke overskriver en ny profil?
    /gemini G04 restore
    /gemini G05 sync
    /gemini G06 profiles

Use ask for one synthetic question of at most 600 characters. Only the text after ask is sent to Google with the advisory instructions. Use letters, numbers, spaces and simple punctuation. Do not include personal information, code, links, credentials or real profiles. Input checks reduce accidental disclosure but cannot recognize all sensitive text. The other three commands select fixed scenarios. A follow-up needs a new ID and sufficient context, since no conversation history is sent.

GitHub Actions checks for work on an owner command, hourly at minute 17 UTC, or on a manual run from main. The oldest eligible request wins. Other authors, edits, ordinary messages, invalid commands and bot replies do not create tasks. One run handles at most one request. No Codex relay or local desktop process is required. To withdraw a queued request, edit it before reservation. Closing or locking #310 pauses new reservations. Disable the workflow and cancel running jobs for an immediate stop.

The runner lists comments only on #310, posts a reservation and replaces that comment with bounded plain-text advice or a failure notice. It uses repository issues write permission, not delegated account access for the model. Treat replies as unverified suggestions. Do not execute them. Feedback stays in GitHub and does not confer review authority.

Queue limit is three reservations per rolling 24 hours, including failed attempts. Keep the bot comments intact. Editing or deleting them can break deduplication and accounting. This limits requests, not price, manual pilot calls or other API clients. GitHub runner usage may also apply. No automatic retries. If a reservation remains after a runner interruption, inspect the run before choosing a new ID. Do not rerun a completed job to process a new request.
