// node test.mjs — if this goes quiet, everything passed. Silence is golden.
import assert from 'node:assert/strict'
import { isClaimed, isBusy, kindsOf, openPRs } from './crawl.mjs'
import { esc, filter, topLangs, ago, riskOf } from './site/app.js'

// dibs detection
for (const body of ['Can I work on this?', "I'd like to work on this one", 'please assign this to me', "I'm working on it", "I'll take this"])
  assert.ok(isClaimed([{ body }]), body)
for (const body of ['This is broken on Windows', 'Is anyone working on this?', 'Thanks for the report!'])
  assert.ok(!isClaimed([{ body }]), body)

// busy labels
assert.ok(isBusy(['bug', 'status: in progress']))
assert.ok(isBusy(["won't fix"]))
assert.ok(!isBusy(['good first issue', 'progress bar']))

// label sniffing
assert.deepEqual(kindsOf(['Good First Issue 🚀']), ['first'])
assert.deepEqual(kindsOf(['help wanted', 'docs']), ['help', 'docs'])
assert.deepEqual(kindsOf(['type: bug']), [])
assert.deepEqual(kindsOf(['dockerfile']), []) // not "docs", nice try

// untrusted titles stay text
assert.equal(esc('<img src=x onerror=alert(1)>'), '&#60;img src=x onerror=alert(1)&#62;')

// filtering
const issues = [
  { t: 'Fix typo in README', r: 'a/b', l: 'Go', k: ['docs'], d: '2026-01-02', s: 10, c: 3, x: 0 },
  { t: 'Crash on start', r: 'c/d', l: 'Rust', k: ['first'], d: '2026-01-03', s: 99, c: 0, x: 5 },
].map(i => ({ ...i, hay: `${i.t} ${i.r}`.toLowerCase() }))
assert.deepEqual(filter(issues, { lang: 'Go' }).map(i => i.r), ['a/b'])
assert.deepEqual(filter(issues, { q: 'readme typo' }).map(i => i.r), ['a/b'])
assert.deepEqual(filter(issues, { kind: 'first' }).map(i => i.r), ['c/d'])
assert.deepEqual(filter(issues, { kind: 'saved' }, new Set(['x'])).map(i => i.r), [])
assert.deepEqual(filter(issues, { sort: 'quiet' }).map(i => i.c), [0, 3])
// newest mixes repos: a/b's second issue waits until c/d has had a turn
const mixed = [...issues, { ...issues[1], t: 'c/d again', d: '2026-01-04' }]
assert.deepEqual(filter(mixed).map(i => i.r), ['c/d', 'a/b', 'c/d'])

// language share: forks ignored, aliases folded, recent code counts double
const now = Date.parse('2026-06-01')
const langs = topLangs([
  { language: 'Python', pushed_at: '2026-05-01' },
  { language: 'Jupyter Notebook', pushed_at: '2020-01-01' },
  { language: 'Go', pushed_at: '2020-01-01' },
  { language: 'Rust', pushed_at: '2026-05-01', fork: true },
  { language: 'COBOL', pushed_at: '2026-05-01' },
], new Set(['Python', 'Go', 'Rust']), now)
assert.deepEqual(langs, [{ lang: 'Python', pct: 75 }, { lang: 'Go', pct: 25 }])

assert.equal(ago('2026-05-29', now), '3d ago')

// open PRs that only mention an issue (no "fixes #123") still count as a sign it's taken
const ev = (...states) => ({ timelineItems: { nodes: states.map(state => ({ source: { state } })) } })
assert.equal(openPRs(ev('OPEN', 'MERGED', 'OPEN', 'CLOSED')), 2)
assert.equal(openPRs(ev()), 0)
assert.equal(openPRs({ timelineItems: { nodes: [{}] } }), 0) // cross-ref from an issue, not a PR
assert.equal(openPRs({}), 0)
assert.equal(openPRs({ timelineItems: { nodes: [null, { source: { state: 'OPEN' } }] } }), 1) // GitHub nulls hidden mentions

// the "might be taken" note: an open PR beats a busy thread, a quiet issue gets no note
assert.match(riskOf({ p: 1, c: 9 }), /Might already be taken · 1 open PR mentions it/)
assert.match(riskOf({ p: 2, c: 0 }), /2 open PRs mention it/)
assert.match(riskOf({ c: 5 }), /class="risk soft".*skim the 5 comments/)
assert.equal(riskOf({ c: 4 }), '')
assert.equal(riskOf({ c: 0 }), '')
