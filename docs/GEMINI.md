# Gemini advisory pilot

Gemini suggests independent QA scenarios for Kontrollrom. It does not see the current implementation, approve PRs, or replace Claude and Codex review. Only the predefined synthetic scenario and instructions go to the Gemini API. No repository content, personal files, prompts from issues or user profiles are included. The runner reads one script from main. The job does not install project dependencies.

## Activation

1. Review and merge the workflow manually. Use a dedicated [AI Studio API key](https://aistudio.google.com/apikey) limited to the Gemini API. Confirm the project quota and billing terms before use. No billing setup is part of this pilot.
2. Add the key as the GitHub Actions repository secret `GEMINI_API_KEY`. Only use this in a repository with trusted workflow editors. Never paste a key into chat, an issue or a commit.
3. In Actions, select Gemini advisory pilot, Run workflow, main. Choose restore for the first run. One run makes one request. There are no scheduled calls or automatic retries.
4. Download the gemini-advice artifact within seven days. Treat the text as untrusted advice. Independently reproduce findings using synthetic data, then route verified issues to Plan or QA through GitHub. Do not execute output.

The other scenarios cover offline sync conflicts and selective profile sharing. The [Interactions API](https://ai.google.dev/gemini-api/docs/interactions) request uses store=false. This is not a contractual guarantee of zero provider retention. Remove the secret or disable the workflow to stop use. A chat session in Gemini is separate and does not automatically receive these reports.

## Direct requests in issue #310

After manual review and deployment of gemini-direct.yml to main, keep #310 open. The repository owner can post a new comment containing only `/gemini G03 sync`. Use a fresh G-number (03 through 999999) for each request. Supported topics are restore, sync and profiles. Edits, reruns, earlier IDs and other authors are ignored. Check the Actions log before requesting a fresh ID after failure, since an API request may already have succeeded.

GitHub Actions checks the command and earlier IDs, sends the selected synthetic scenario to Gemini and posts a bounded plain-text answer as github-actions[bot] in #310. No Codex relay or polling is involved. The model cannot browse the issue or read arbitrary questions. The workflow has repository issues write permission, with its destination fixed in code. Each accepted command can consume API quota. Disable Gemini issue advice in Actions to stop direct requests.
