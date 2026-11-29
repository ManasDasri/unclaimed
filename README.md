# 🌱 unclaimed

Open source issues nobody has grabbed yet.

**[algorithmicbit.tech/unclaimed](https://www.algorithmicbit.tech/unclaimed/)**

Finding a first contribution usually goes like this: you find a "good first issue", read the thread, and find four people asking "can I work on this?" from 2023. unclaimed filters those out for you.

- **Explore**: search and filter thousands of open issues by language, type (first timers, docs, help wanted) and sort order.
- **Scan my GitHub**: enter a username. It reads your public repos and stars and suggests issues in the languages you actually write, plus issues in repos you've already starred.

## What counts as "unclaimed"

Every issue in the index passed all of these checks when the crawler last ran ([`crawl.mjs`](crawl.mjs)):

- open, with no assignee
- no linked pull request
- none of its last 5 comments look like someone calling dibs ("can I work on this", "assign me", "I'm working on it"…)
- labelled `good first issue`, `help wanted`, `documentation` or a close variant
- in a non-archived repo with 300+ stars that was pushed to in the last 60 days

Results are capped at 6 issues per repo per language, so one huge project can't fill the whole feed.

It is a heuristic. Someone might have claimed an issue in Discord, or five minutes ago. Read the thread before you start.

## How it works

```
GitHub Actions (every 6h) ── crawl.mjs ──> site/issues.json ──> GitHub Pages
                                                    │
                       browser filters it locally <─┘
```

- No framework, no build step, no dependencies. `site/` is plain HTML, CSS and JS modules.
- The crawler uses the GitHub GraphQL API with the workflow's own token, so visitors never hit GitHub's search rate limits.
- The scan page makes three unauthenticated GitHub REST calls from your browser. Nothing is sent anywhere else.

## Run it locally

```sh
GITHUB_TOKEN=$(gh auth token) npm run crawl   # ~5 min, writes site/issues.json
python3 -m http.server -d site 8000           # open http://localhost:8000
npm test
```

## Contributing

Yes, there are unclaimed issues here too. Ideas that would help: more languages, smarter dibs detection, better newcomer heuristics on the scan page.
