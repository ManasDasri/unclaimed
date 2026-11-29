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

// The hero drawing: a mess of issues goes in, four gates, a few blue ones come out.
// Seeded so it's the same doodle on every visit, like a good logo.
export function diagram() {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const GATES = [380, 450, 520, 590], MID = 150, N = 44
  const gateNames = ['no assignee', 'no linked pr', 'no dibs', 'active repo']
  const bez = (p, t) => { const u = 1 - t; return u * u * u * p[0] + 3 * u * u * t * p[1] + 3 * u * t * t * p[2] + t * t * t * p[3] }
  let wires = '', bits = '', live = ''
  for (let n = 0; n < N; n++) {
    const y0 = 20 + rnd() * 260, yc = MID - 70 + rnd() * 140
    const survives = n % 11 === 0 ? 4 : Math.floor(rnd() * 4) // how many gates this issue clears
    let d = `M0 ${y0.toFixed(1)} C150 ${y0.toFixed(1)} 230 ${yc.toFixed(1)} ${GATES[0]} ${yc.toFixed(1)}`
    let y = yc
    for (let g = 0; g < survives && g < 3; g++) { y = MID + (y - MID) * .5; d += ` L${GATES[g + 1]} ${y.toFixed(1)}` }
    if (survives === 4) live += `<path class="live" d="M${GATES[3]} ${y.toFixed(1)} C640 ${y.toFixed(1)} 650 ${MID} 700 ${MID}"/>`
    wires += `<path class="wire${survives ? '' : ' dead'}" d="${d}"/>`
    if (n % 2) {
      const t = .15 + rnd() * .6, x = bez([0, 150, 230, GATES[0]], t), by = bez([y0, y0, yc, yc], t)
      bits += `<rect class="bit${rnd() < .12 ? ' b' : ''}" x="${(x - 6).toFixed(1)}" y="${(by - 2.5).toFixed(1)}" width="12" height="5" transform="rotate(${(rnd() * 30 - 15).toFixed(0)} ${x.toFixed(0)} ${by.toFixed(0)})"/>`
    }
  }
  const gates = GATES.map((x, i) => `
    <path class="gate-side" d="M${x} 62 l14 -12 v196 l-14 12z"/>
    <text x="${x - 4}" y="${i % 2 ? 288 : 40}" ${i === 2 ? 'class="k"' : ''}>${gateNames[i]}</text>`).join('')
  const tiles = Array.from({ length: 9 }, (_, i) => {
    const x = 712 + i * 32
    return `<path class="tile${[2, 5, 8].includes(i) ? ' o' : ''}" d="M${x} ${MID + 4} l8 -8 h16 l-8 8z"/>`
  }).join('')
  return `<svg class="diagram" viewBox="0 0 1010 300" role="img" aria-label="Open issues flow through four filters: no assignee, no linked PR, no dibs in the comments, active repo. A few come out the other side.">
    ${wires}${bits}${live}${gates}
    <path class="wire" d="M700 ${MID} H1000"/>${tiles}
    <rect x="994" y="${MID - 6}" width="12" height="12" fill="none" stroke="var(--blue)" stroke-dasharray="2 2"/>
    <text x="0" y="296">open issues</text><text x="700" y="${MID + 30}">unclaimed</text><text x="958" y="${MID - 16}" class="k">you</text>
  </svg>`
}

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
