<div align="center">

<img src="docs/logo.jpg" width="96" height="96" alt="unclaimed logo: a serif u inside square brackets with an orange orbit">

# unclaimed

**Open source issues nobody has claimed yet.**

[![Live site](https://img.shields.io/badge/live-algorithmicbit.tech%2Funclaimed-1a4cf0?style=flat-square)](https://www.algorithmicbit.tech/unclaimed/)
[![Unclaimed issues](https://img.shields.io/badge/dynamic/json?style=flat-square&color=1a4cf0&label=unclaimed%20issues&query=%24.count&url=https%3A%2F%2Fwww.algorithmicbit.tech%2Funclaimed%2Fstats.json)](https://www.algorithmicbit.tech/unclaimed/)
[![Repos](https://img.shields.io/badge/dynamic/json?style=flat-square&color=091120&label=repos&query=%24.repos&url=https%3A%2F%2Fwww.algorithmicbit.tech%2Funclaimed%2Fstats.json)](https://www.algorithmicbit.tech/unclaimed/)
[![Languages](https://img.shields.io/badge/dynamic/json?style=flat-square&color=091120&label=languages&query=%24.languages&url=https%3A%2F%2Fwww.algorithmicbit.tech%2Funclaimed%2Fstats.json)](https://www.algorithmicbit.tech/unclaimed/)
<br>
[![Crawl & deploy](https://img.shields.io/github/actions/workflow/status/ManasDasri/unclaimed/pages.yml?style=flat-square&label=crawl%20%26%20deploy)](https://github.com/ManasDasri/unclaimed/actions/workflows/pages.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success?style=flat-square)](package.json)
[![Build step](https://img.shields.io/badge/build%20step-none-success?style=flat-square)](site)
[![License](https://img.shields.io/github/license/ManasDasri/unclaimed?style=flat-square)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-1a4cf0?style=flat-square)](#contributing)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/explore-dark.jpg">
  <img src="docs/explore-light.jpg" alt="The unclaimed explore page: a serif headline, a search bar and a grid of languages with issue counts">
</picture>

</div>

Finding a first contribution usually goes like this: you find a "good first issue", open it, and the thread is four people asking "can I work on this?" from two years ago. unclaimed filters those out, so the list you see is issues that are actually up for grabs.

It's for first-timers looking for a docs fix and for people with years of experience who want something meaty in a language they already know.

## Features

|  |  |
|---|---|
| **Explore** | Search and filter the whole index by language, type (first timers, docs, help wanted) and sort order. Every filter lives in the URL, so you can share a view. |
| **Scan my GitHub** | Enter a username. It reads your public repos and stars, works out which languages you actually write, and suggests issues to match, including ones in repos you've already starred. |
| **Shortlist** | Save issues as you browse. They're kept in your browser, nothing is sent anywhere. |
| **Surprise me** | Can't decide? A small slot machine picks a random issue from whatever your filters show. |
| **Keyboard first** | `j` / `k` move between cards, `s` saves, `r` rolls the dice, `/` searches, `[` folds the sidebar. |
| **Light and dark** | Follows your system, with a toggle that remembers your choice. |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/feed-dark.jpg">
  <img src="docs/feed-light.jpg" alt="The issue feed with tabs for issue type, a Surprise me button and an open sort menu">
</picture>

## What counts as "unclaimed"

Every issue in the index passed all of these checks the last time the crawler ran. The rules are all in [`crawl.mjs`](crawl.mjs).

- [x] Open, with no assignee
- [x] No linked pull request
- [x] None of its last 5 comments look like someone calling dibs ("can I work on this", "assign me", "I'm working on it"…)
- [x] No label like `in progress`, `claimed`, `wip`, `blocked` or `wontfix`
- [x] Labelled `good first issue`, `help wanted`, `documentation` or a close variant
- [x] In a non-archived repo with 300+ stars that was pushed to in the last 60 days

To keep one huge project from filling the feed, it takes at most 6 issues per repo per language.

Some signs can't be filtered without throwing away good issues, so cards show them instead:

- **Might already be taken**: an open pull request mentions the issue without formally linking it (no "fixes #123"), so `-linked:pr` can't see it.
- **Lively thread**: the issue has 5 or more comments. Nobody has called dibs, but it's worth a skim.

> [!NOTE]
> It's a heuristic, not a promise. Someone may have claimed an issue on Discord, or five minutes ago. Skim the thread before you start, and say hi to the maintainers.

## How it works

```
GitHub Actions, every 6 hours
  └─ crawl.mjs ── GitHub GraphQL search ──> site/issues.json + site/stats.json
                                                     │
GitHub Pages  ──────────────────────────────────────┘
  └─ your browser downloads one JSON file and filters it locally
```

A few deliberate choices:

- **No backend.** The crawler runs in CI with the workflow's own token, so visitors never touch GitHub's search API or its rate limits. Browsing is instant because filtering happens locally.
- **No framework, no build step, no dependencies.** `site/` is plain HTML, CSS and ES modules. You can read the whole frontend in one sitting.
- **Two-pass crawl.** Searching issues directly mostly returns brand-new personal repos. So it finds active, starred repos first, then searches issues inside them in batches.
- **The scan page stays in your browser.** It makes three unauthenticated GitHub REST calls (profile, repos, stars) straight from your browser. GitHub [allows 60 of those an hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limit-for-unauthenticated-users).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/scan-dark.jpg">
  <img src="docs/scan-light.jpg" alt="The scan page showing a GitHub profile, a language breakdown and suggested issues from starred repos">
</picture>

## Run it locally

You need Node 22+ and the [GitHub CLI](https://cli.github.com/) (or any GitHub token).

```sh
git clone https://github.com/ManasDasri/unclaimed && cd unclaimed
GITHUB_TOKEN=$(gh auth token) npm run crawl   # ~15 min, it's polite to the API
python3 -m http.server -d site 8000           # open http://localhost:8000
npm test                                      # silence means it passed
```

## Project layout

```
crawl.mjs                  the crawler: finds repos, searches issues, filters, writes JSON
test.mjs                   one file of asserts for the logic that can actually break
site/index.html            explore page
site/scan.html             scan page
site/app.js                shared logic: filtering, cards, shortlist, keyboard, theme
site/style.css             all of the styling
.github/workflows/pages.yml  test → crawl → deploy, on push and every 6 hours
```

## Contributing

Yes, there are unclaimed issues here too. Things that would help:

- smarter dibs detection (the regex is in `crawl.mjs`; `test.mjs` has the cases it must pass)
- more languages in the index
- a better newcomer guess on the scan page than "fewer than 10 repos or a younger account"

Open an issue first if it's a big change. Run `npm test` before you push.

## License

[MIT](LICENSE)
