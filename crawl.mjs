// Builds site/issues.json: open issues nobody has grabbed yet.
// Runs in CI every few hours. Visitors never touch the GitHub API for browsing,
// so their rate limits stay as pristine as a fresh `git init`.
import { writeFileSync } from 'node:fs'
import { plog, shutdownLogs } from './posthog-logs.mjs'

export const LANGS = ['JavaScript', 'TypeScript', 'Python', 'Go', 'Rust', 'Java', 'C++', 'C', 'C#',
  'Ruby', 'PHP', 'Kotlin', 'Swift', 'Dart', 'Shell']
const LABELS = '"good first issue","good-first-issue","beginner","easy","help wanted","documentation","docs"'
const MIN_STARS = 300  // below this it's usually someone's homework repo
const PER_REPO = 6     // one repo with 400 open "good first issue"s shouldn't hog the feed
const CHUNK = 25       // repo: qualifiers OR together, and GitHub tolerates this many

// Label names are chaos ("good-first-issue", "Good First Issue 🚀"), so sniff them.
export const kindsOf = labels => {
  const s = labels.join(' ')
  const k = []
  if (/good.?first|beginner|easy|starter|first.?timer|newcomer/i.test(s)) k.push('first')
  if (/help.?wanted/i.test(s)) k.push('help')
  if (/\bdocs?\b|documentation/i.test(s)) k.push('docs')
  return k
}

// "can I work on this?" means someone already called dibs.
// ponytail: regex over the last 5 comments, swap for a classifier if it misfires a lot
const DIBS = /\b(assign (it |this )?(to )?me|i('| a)?m (working|on it)|i('d| would) (like|love) to (work|take|contribute|fix)|can i (work|take|pick)|let me (work|take|try)|i'?ll take (this|it))\b/i
export const isClaimed = comments => comments.some(c => DIBS.test(c.body))
// labels that mean "taken" or "don't bother", whatever the comments say
export const isBusy = labels => labels.some(l => /in.?progress|claimed|assigned|\bwip\b|blocked|on.?hold|duplicate|wont.?fix|won't fix|invalid|stale/i.test(l))

// PRs that mention the issue without "fixes #123" never show up in -linked:pr, so count them here
// nodes can be null: GitHub hides mentions from deleted PRs or private repos
export const openPRs = n => (n.timelineItems?.nodes ?? []).filter(e => e?.source?.state === 'OPEN').length

export const slim = n => {
  const g = n.labels.nodes.map(x => [x.name, x.color])
  return {
    u: n.url,
    t: n.title,
    r: n.repository.nameWithOwner,
    s: n.repository.stargazerCount,
    l: n.repository.primaryLanguage?.name ?? null,
    c: n.comments.totalCount,
    x: n.reactions.totalCount,
    d: n.createdAt.slice(0, 10),
    g,
    k: kindsOf(g.map(x => x[0])),
  }
}

const REPOS = `query($q:String!){ search(type:REPOSITORY, query:$q, first:100){ nodes{... on Repository{nameWithOwner}} } }`
const ISSUES = `query($q:String!,$after:String){
  search(type:ISSUE, query:$q, first:100, after:$after){
    pageInfo{hasNextPage endCursor}
    nodes{... on Issue{
      id url title createdAt
      comments(last:5){totalCount nodes{body}}
      reactions{totalCount}
      labels(first:6){nodes{name color}}
      repository{nameWithOwner stargazerCount isArchived primaryLanguage{name}}
    }}
  }
}`
// second pass, kept issues only: the timeline made the search query heavy enough to 502
const MENTIONS = `query($ids:[ID!]!){ nodes(ids:$ids){ ... on Issue{ id
  timelineItems(itemTypes:[CROSS_REFERENCED_EVENT], last:10){nodes{... on CrossReferencedEvent{source{... on PullRequest{state}}}}}
} } }`

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function gql(query, variables, pick = d => d?.search) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'unclaimed-crawler' },
      body: JSON.stringify({ query, variables }),
    })
    const body = await res.json().catch(() => ({}))
    await sleep(1200) // be the polite crawler you wish to see in the world
    if (res.ok && pick(body.data)) return pick(body.data) // partial data (a deleted issue) is still data
    console.warn(`retry ${attempt}:`, res.status, body.errors?.[0]?.message ?? body.message)
    plog.warn('github_query_retry', { attempt, status: res.status })
    await sleep(20_000 * (attempt + 1)) // secondary rate limits want you to go touch grass
  }
  return null // one flaky query shouldn't sink the whole index
}

async function reposFor(lang, since) {
  const names = new Set()
  for (const has of ['good-first-issues:>0', 'help-wanted-issues:>0']) {
    const res = await gql(REPOS, { q: `language:"${lang}" stars:>=${MIN_STARS} pushed:>${since} archived:false ${has} sort:stars` })
    res?.nodes.forEach(n => names.add(n.nameWithOwner))
  }
  return [...names]
}

async function main() {
  if (!process.env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN missing. GitHub does not take IOUs.')
  plog.info('crawl_started', { language_count: LANGS.length })
  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10) // dead repos don't review PRs
  const byUrl = new Map(), byId = new Map()
  for (const lang of LANGS) {
    const repos = await reposFor(lang, since)
    const perRepo = {}
    let kept = 0
    for (let i = 0; i < repos.length; i += CHUNK) {
      const scope = repos.slice(i, i + CHUNK).map(r => `repo:${r}`).join(' ')
      const q = `is:issue is:open no:assignee -linked:pr label:${LABELS} ${scope} sort:created-desc`
      let after = null
      for (let p = 0; p < 2; p++) {
        const page = await gql(ISSUES, { q, after })
        if (!page) break
        for (const n of page.nodes) {
          if (!n.url || byUrl.has(n.url) || n.repository.isArchived || isClaimed(n.comments.nodes)) continue
          const r = n.repository.nameWithOwner
          if ((perRepo[r] = (perRepo[r] ?? 0) + 1) > PER_REPO) continue
          const issue = slim(n)
          if (issue.k.length && !isBusy(issue.g.map(g => g[0]))) { byUrl.set(n.url, issue); byId.set(n.id, issue); kept++ }
        }
        if (!page.pageInfo.hasNextPage) break
        after = page.pageInfo.endCursor
      }
    }
    console.log(`${lang.padEnd(10)} ${String(repos.length).padStart(3)} repos  +${kept} issues`)
  }
  // which survivors have an open PR mentioning them? flagged on the card, not dropped:
  // a mention can be unrelated, so the reader gets to decide
  const ids = [...byId.keys()]
  let flagged = 0
  for (let i = 0; i < ids.length; i += 100) {
    for (const n of await gql(MENTIONS, { ids: ids.slice(i, i + 100) }, d => d?.nodes) ?? []) {
      const p = n ? openPRs(n) : 0
      if (p) { byId.get(n.id).p = p; flagged++ } // only set when > 0: most issues don't need the bytes
    }
  }
  console.log(`${flagged} issues have an open PR mentioning them`)
  const issues = [...byUrl.values()].sort((a, b) => b.d.localeCompare(a.d))
  await write({ at: new Date().toISOString(), issues })
}

async function write(idx) {
  writeFileSync('site/issues.json', JSON.stringify(idx))
  // our own star count, fetched here so visitors don't spend their rate limit on vanity
  const me = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY ?? 'ManasDasri/unclaimed'}`, {
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'unclaimed-crawler' },
  }).then(r => r.json()).catch(() => ({}))
  // tiny sidecar so README badges show live numbers instead of ones I typed once and forgot
  writeFileSync('site/stats.json', JSON.stringify({
    stars: me.stargazers_count ?? null,
    count: idx.issues.length,
    repos: new Set(idx.issues.map(i => i.r)).size,
    languages: new Set(idx.issues.map(i => i.l).filter(Boolean)).size,
    at: idx.at,
  }))
  console.log(`wrote ${idx.issues.length} issues. go forth and PR.`)
  plog.info('crawl_completed', { issue_count: idx.issues.length, repo_count: new Set(idx.issues.map(i => i.r)).size })
}

// Code-only deploys reuse the live index instead of re-crawling for 15 minutes.
// Filters still re-run, so a rule change applies to old data too. No live index? Crawl for real.
const LIVE = 'https://unclaimed.nyxenn.xyz/issues.json'
async function reuse() {
  try {
    const idx = await fetch(LIVE).then(r => { if (!r.ok) throw new Error(r.status); return r.json() })
    idx.issues = idx.issues.filter(i => i.k.length && !isBusy(i.g.map(g => g[0])))
    console.log(`reusing live index from ${idx.at}`)
    plog.info('live_index_reused', { issue_count: idx.issues.length })
    await write(idx)
  } catch (e) {
    console.warn(`live index unavailable (${e.message}), crawling instead`)
    plog.warn('live_index_unavailable_crawling_instead')
    await main()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  ;(process.argv.includes('--reuse') ? reuse() : main())
    .catch(e => { plog.error('crawl_failed', { error_type: e?.name ?? 'Error' }); throw e })
    .finally(() => shutdownLogs())
}
