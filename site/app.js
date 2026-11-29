// Shared bits for both pages. No framework: the whole app is a JSON file and a for-loop.

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

export const ago = (iso, now = Date.now()) => {
  const d = Math.floor((now - Date.parse(iso)) / 864e5)
  if (d < 1) return 'today'
  if (d < 30) return `${d}d ago`
  if (d < 365) return `${Math.floor(d / 30)}mo ago`
  return `${Math.floor(d / 365)}y ago` // vintage
}

export const compact = n => n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n)

let cached
export const loadIndex = () => cached ??= fetch('issues.json').then(r => {
  if (!r.ok) throw new Error('index missing')
  return r.json()
}).then(idx => {
  for (const i of idx.issues) i.hay = `${i.t} ${i.r} ${i.g.map(g => g[0]).join(' ')}`.toLowerCase()
  return idx
})

const SORTS = {
  new: (a, b) => b.d.localeCompare(a.d),
  stars: (a, b) => b.s - a.s,
  quiet: (a, b) => a.c - b.c || b.d.localeCompare(a.d),
  loved: (a, b) => b.x - a.x,
}

export function filter(issues, { q = '', lang = '', kind = '', sort = 'new' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const out = issues
    .filter(i => (!lang || i.l === lang) && (!kind || i.k.includes(kind)) && words.every(w => i.hay.includes(w)))
    .sort(SORTS[sort] ?? SORTS.new)
  if (sort !== 'new') return out
  // round-robin repos so one busy repo can't wallpaper the first page (sort is stable)
  const nth = {}, rank = new Map(out.map(i => [i, nth[i.r] = (nth[i.r] ?? -1) + 1]))
  return out.sort((a, b) => rank.get(a) - rank.get(b))
}

const safeUrl = u => u.startsWith('https://github.com/') ? u : '#'
const hex = c => /^[0-9a-f]{6}$/i.test(c) ? c : '888888'

export const card = i => `
<a class="card" href="${esc(safeUrl(i.u))}" target="_blank" rel="noopener">
  <div class="card-top">
    <img src="https://github.com/${encodeURIComponent(i.r.split('/')[0])}.png?size=40" alt="" loading="lazy" width="20" height="20">
    <span class="repo">${esc(i.r)}</span>
    <span class="stars" title="${i.s} stars">★ ${compact(i.s)}</span>
  </div>
  <h3>${esc(i.t)}</h3>
  <div class="tags">${i.g.slice(0, 3).map(([n, c]) => `<span class="tag"><i style="background:#${hex(c)}"></i>${esc(n)}</span>`).join('')}</div>
  <div class="meta mono"><span>${ago(i.d)}</span><span>${i.c} comment${i.c === 1 ? '' : 's'}</span>${i.l ? `<span>${esc(i.l)}</span>` : ''}<span class="go">Open ↗</span></div>
</a>`

// Sidebar footer: how stale is the index? Honesty in 11px mono.
export const status = () => loadIndex().then(idx => {
  document.querySelector('.status span').textContent = `Index · ${ago(idx.at) === 'today' ? 'fresh today' : ago(idx.at)}`
}).catch(() => {})

// Scan page: repos → weighted language share. Forks don't count; you didn't write those.
// Some languages live under a bigger roof in the index.
const ALIAS = { 'Jupyter Notebook': 'Python', Vue: 'TypeScript', Svelte: 'TypeScript', HTML: 'JavaScript',
  CSS: 'JavaScript', SCSS: 'JavaScript', 'Objective-C': 'Swift', 'Objective-C++': 'C++' }

export function topLangs(repos, known, now = Date.now()) {
  const score = {}
  for (const r of repos) {
    if (r.fork || !r.language) continue
    const lang = ALIAS[r.language] ?? r.language
    if (!known.has(lang)) continue
    const fresh = now - Date.parse(r.pushed_at) < 365 * 864e5
    score[lang] = (score[lang] ?? 0) + (fresh ? 2 : 1) // recent code counts double
  }
  const total = Object.values(score).reduce((a, b) => a + b, 0)
  return Object.entries(score).sort((a, b) => b[1] - a[1]).map(([lang, s]) => ({ lang, pct: Math.round(100 * s / total) }))
}

// ponytail: crude newcomer guess, refine once people tell us it's wrong
export const isFresh = (user, now = Date.now()) =>
  user.public_repos < 10 || now - Date.parse(user.created_at) < 365 * 864e5
