# GitHub: coding tasks by phone

Call Vardaan, say what you want changed in your code, and hang up. Vardaan hands the work to a
coding agent in your GitHub repository, calls you back when the pull request is ready, and merges
it only when you say yes.

```
You: "Fix the login redirect loop on Safari, I'm heading out."
  ↓  Vardaan opens an issue in your repo addressed to @claude
  ↓  The Claude Code GitHub Action works on a new branch
  ↓  Vardaan opens the pull request (if the agent didn't) and phones you
Vardaan: "The code changes are done. 3 files changed. Should I merge it?"
You: "Yes."  →  merged
```

## 1. Install the coding agent in your repository

Vardaan uses [Claude Code's GitHub Action](https://github.com/anthropics/claude-code-action).
The quickest way to install it is to run `/install-github-app` in Claude Code inside the repo.
To do it by hand instead:

1. Install the Claude GitHub App on the repository: https://github.com/apps/claude
2. Add a repository secret `ANTHROPIC_API_KEY` (Settings → Secrets and variables → Actions).
3. Add `.github/workflows/claude.yml`:

```yaml
name: Claude Code
on:
  issues:
    types: [opened, assigned]
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

jobs:
  claude:
    if: |
      (github.event_name == 'issues' && contains(github.event.issue.body, '@claude')) ||
      (github.event_name != 'issues' && contains(github.event.comment.body, '@claude'))
    runs-on: ubuntu-latest
    permissions:
      contents: write
      issues: write
      pull-requests: write
      id-token: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

## 2. Create a token for Vardaan

Create a **fine-grained personal access token** (GitHub → Settings → Developer settings →
Fine-grained tokens) for **only that repository**, with:

| Permission | Access | Why |
|---|---|---|
| Contents | Read and write | Read branches, merge approved pull requests |
| Issues | Read and write | Open the issue for the coding agent |
| Pull requests | Read and write | Open and merge the pull request |
| Actions | Read | Know when the agent's run has finished |

## 3. Connect it in Vardaan

Dashboard → **Integrations** → **GitHub** → **Set up**. Paste the repository (`owner/name`) and the
token, then press **Connect**. Vardaan checks that the token can write to the repository before
saving it. The token stays on the server and is never shown again.

## 4. Optional: instant call-backs

Vardaan checks running jobs every 30 seconds while the app runs, and whenever the dashboard is open.
To be told the moment the agent finishes, even with the dashboard closed on Cloudflare Workers, add a
webhook to the repository (Settings → Webhooks):

- Payload URL: `https://<your-vardaan-domain>/api/github/webhook`
- Content type: `application/json`
- Secret: any long random string, also set as `GITHUB_WEBHOOK_SECRET` in Vardaan
- Events: Pushes, Pull requests and Workflow runs

## Database

On Cloudflare D1, apply the new migration once:

```
npx wrangler d1 migrations apply vardaan-db --remote
```

## Safety

- Vardaan never merges without your explicit yes, on the dashboard or on a call.
- The coding agent only works on a new branch; your default branch changes only when you merge.
- Disconnect any time from Integrations. Vardaan forgets the token at once.
