// Shared bits for both pages. No framework: the whole app is a JSON file and a for-loop.

// PostHog capture; a no-op under Node (test.mjs) or when the snippet hasn't loaded.
export const track = (event, props) => { try { globalThis.posthog?.capture?.(event, props) } catch {} }

// Outbound clicks (issues, repos, GitHub) are GoatCounter events: one path per link, with unique visitors.
if (globalThis.document) for (const t of ['click', 'auxclick']) addEventListener(t, e => {
  const a = e.target.closest?.('a[href^="http"]')
  if (a && a.host !== location.host) {
    window.goatcounter?.count?.({ path: a.href, title: a.textContent.trim(), event: true })
    const card = a.closest('.card')
    if (card && a.closest('h3')) track('issue_link_clicked', { issue_url: a.href, repo: card.querySelector('.repo')?.textContent, source: 'card' })
    else track('outbound_link_clicked', { link_url: a.href, link_host: a.host, source: a.id === 'go' ? 'surprise_me' : 'page' })
  }
})

// Footer visitor count, from GoatCounter's public counter. Hidden until there's a number.
if (globalThis.document) fetch('https://unclaimed-nyxenn.goatcounter.com/counter/TOTAL.json')
  .then(r => r.ok ? r.json() : null)
  .then(d => {
    const n = +String(d?.count ?? '').replace(/\D/g, ''), el = document.getElementById('visitors')
    if (n && el) el.textContent = ` · ${n.toLocaleString('en')} visitor${n === 1 ? '' : 's'}`
  })
  .catch(() => {})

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

export function filter(issues, { q = '', lang = '', kind = '', sort = 'new' } = {}, shortlist = new Set()) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const out = issues
    .filter(i => (!lang || i.l === lang) && (!kind || (kind === 'saved' ? shortlist.has(i.u) : i.k.includes(kind))) && words.every(w => i.hay.includes(w)))
    .sort(SORTS[sort] ?? SORTS.new)
  if (sort !== 'new') return out
  // round-robin repos so one busy repo can't wallpaper the first page (sort is stable)
  const nth = {}, rank = new Map(out.map(i => [i, nth[i.r] = (nth[i.r] ?? -1) + 1]))
  return out.sort((a, b) => rank.get(a) - rank.get(b))
}

const safeUrl = u => u.startsWith('https://github.com/') ? u : '#'
const hex = c => /^[0-9a-f]{6}$/i.test(c) ? c : '888888'

// Your shortlist lives in this browser only. Lose the browser, lose the list; no accounts, no regrets.
const saveLabel = on => `<span class="popcon"><svg class="pci" viewBox="0 0 24 24" aria-hidden="true"><path class="pc pc-down" d="M6.5 4.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16L12 16.5l-5.5 4z"${on ? ' fill="currentColor"' : ''}/></svg></span>${on ? 'Saved' : 'Save'}`
const readSaved = () => { try { return JSON.parse(localStorage.getItem('saved') || '[]') } catch { return [] } }
export const saved = new Set(readSaved())
export function toggleSave(u) {
  saved.has(u) ? saved.delete(u) : saved.add(u)
  try { localStorage.setItem('saved', JSON.stringify([...saved])) } catch {}
  return saved.has(u)
}

export const tagsOf = i => `<div class="tags">${i.g.slice(0, 3).map(([n, c]) =>
  `<span class="tag"><i style="background:#${hex(c)}"></i>${esc(n)}</span>`).join('')}</div>`
export const metaOf = i => `<div class="meta mono"><span>${ago(i.d)}</span><span>${i.c} comment${i.c === 1 ? '' : 's'}</span>
  <button class="save" type="button" data-u="${esc(i.u)}" aria-pressed="${saved.has(i.u)}" aria-label="Save to shortlist">${saveLabel(saved.has(i.u))}</button></div>`
// Our filters can't see everything (a PR that never says "fixes #123", a claim on Discord),
// so say so on the card whenever there's a hint someone got there first.
// Two tiers so the note stays rare enough to mean something (~9% amber, ~23% grey in practice).
export const BUSY = 5
export const riskOf = i =>
  i.p ? `<p class="risk"><i></i>Might already be taken · ${i.p} open PR${i.p === 1 ? ' mentions' : 's mention'} it</p>`
  : i.c >= BUSY ? `<p class="risk soft"><i></i>Lively thread · skim the ${i.c} comments first</p>`
  : ''
export { safeUrl, compact as short }

// The title link stretches over the whole card; the save button floats above it.
export const card = i => `
<article class="card">
  <div class="card-top">
    <img src="https://github.com/${encodeURIComponent(i.r.split('/')[0])}.png?size=40" alt="" loading="lazy" width="20" height="20">
    <span class="repo">${esc(i.r)}</span>
    <span class="stars" title="${i.s} stars">★ ${compact(i.s)}</span>
  </div>
  <h3><a href="${esc(safeUrl(i.u))}" target="_blank" rel="noopener">${esc(i.t)}</a></h3>
  ${tagsOf(i)}${metaOf(i)}${riskOf(i)}
</article>`

// Save clicks, cursor spotlight, j/k/s keys. One listener each, however many cards.
// Ink floods in from the edge the pointer came through and drains out the edge it leaves by.
const EDGE = { top: ['to bottom', 'inset(0 0 100% 0)'], right: ['to left', 'inset(0 0 0 100%)'], bottom: ['to top', 'inset(100% 0 0 0)'], left: ['to right', 'inset(0 100% 0 0)'] }
function edge(el, e) {
  const r = el.getBoundingClientRect()
  const d = { top: e.clientY - r.top, right: r.right - e.clientX, bottom: r.bottom - e.clientY, left: e.clientX - r.left }
  return Object.keys(d).reduce((a, b) => d[a] <= d[b] ? a : b)
}

export function interact(root, onSave = () => {}) {
  root.addEventListener('pointerover', e => {
    const c = e.target.closest('.card'); if (!c || c.contains(e.relatedTarget)) return
    const [dir, clip] = EDGE[edge(c, e)]
    c.style.setProperty('--ink-dir', dir); c.style.setProperty('--ink-clip', clip)
    c.classList.add('ink-reset'); c.classList.remove('inked'); void c.offsetWidth
    c.classList.remove('ink-reset'); c.classList.add('inked')
  })
  root.addEventListener('pointerout', e => {
    const c = e.target.closest('.card'); if (!c || c.contains(e.relatedTarget)) return
    c.style.setProperty('--ink-clip', EDGE[edge(c, e)][1]); c.classList.remove('inked')
  })
  root.addEventListener('click', e => {
    const b = e.target.closest('.save'); if (!b) return
    const on = toggleSave(b.dataset.u)
    b.setAttribute('aria-pressed', on); b.innerHTML = saveLabel(on)
    track(on ? 'issue_saved' : 'issue_unsaved', { issue_url: b.dataset.u, saved_count: saved.size })
    onSave()
  })
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, select, textarea') || e.target.closest('[role=listbox]')) return
    const links = [...root.querySelectorAll('.card h3 a')], at = links.indexOf(document.activeElement)
    if (e.key === 'j' || e.key === 'k') {
      const next = links[Math.max(0, Math.min(links.length - 1, at + (e.key === 'j' ? 1 : -1)))]
      next?.focus(); next?.closest('.card').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
    if (e.key === 's' && at >= 0) links[at].closest('.card').querySelector('.save').click()
  })
}

// Numbers that tick up instead of teleporting. 600ms of joy.
export function countUp(el, to) {
  const from = Number(el.dataset.n || 0), t0 = performance.now()
  el.dataset.n = to
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to.toLocaleString(); return }
  const tick = t => {
    const k = Math.min(1, (t - t0) / 600), eased = 1 - (1 - k) ** 3
    el.textContent = Math.round(from + (to - from) * eased).toLocaleString()
    if (k < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

// Sidebar footer: how stale is the index? Honesty in 11px mono.
export const status = () => loadIndex().then(idx => {
  document.querySelector('.status span').textContent = `Index · ${ago(idx.at) === 'today' ? 'fresh today' : ago(idx.at)}`
}).catch(() => {})

// Light/dark toggle. Starts from the system, remembers what you picked.
export function theme() {
  const btn = document.getElementById('theme'), root = document.documentElement
  const current = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  const SUN = '<span class="popcon"><svg class="pci" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path class="pc pc-spin" d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg></span>'
  const MOON = '<span class="popcon"><svg class="pci" viewBox="0 0 24 24" aria-hidden="true"><path class="pc pc-sway" d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/></svg></span>'
  const label = () => { btn.innerHTML = current() === 'dark' ? `${SUN}<span class="label">Light</span>` : `${MOON}<span class="label">Dark</span>` }
  btn.addEventListener('click', () => {
    root.dataset.theme = current() === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem('theme', root.dataset.theme) } catch {}
    label()
  })
  label()
}

// Sidebar folds into a rail and springs back. Click the tab or press [ .
export function fold() {
  const root = document.documentElement, btn = document.getElementById('fold')
  const sync = () => {
    const folded = root.classList.contains('folded')
    btn.setAttribute('aria-expanded', !folded)
    btn.setAttribute('aria-label', folded ? 'Expand sidebar' : 'Collapse sidebar')
  }
  const toggle = () => {
    root.classList.add('folding') // only animate on purpose, never on page load
    root.classList.toggle('folded')
    try { localStorage.setItem('folded', root.classList.contains('folded') ? '1' : '0') } catch {}
    sync()
    dispatchEvent(new Event('fold')) // pages that care (the feed) re-fit their rows
  }
  btn.addEventListener('click', toggle)
  addEventListener('keydown', e => { if (e.key === '[' && !e.target.matches('input, select, textarea') && !e.target.closest('[role=listbox]')) toggle() })
  sync()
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
