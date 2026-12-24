const video = document.querySelector('video')
const hitCtx = document.createElement('canvas').getContext('2d')
const stage = document.querySelector('.stage')
const film = document.querySelector('.film')
const svg = document.querySelector('.silhouette')
const line = document.querySelector('#line')
const glow = document.querySelector('#glow')
const shardsGroup = document.querySelector('#shards')
const overlayEl = document.querySelector('.overlay')
const sigStage = document.querySelector('.sig-stage')
const sigLine = document.querySelector('.sig-line')
const linksNav = document.querySelector('.links')
const flagsEl = document.querySelector('.flags')
const trackWrap = document.querySelector('.track-wrap')
const resumeBtn = document.querySelector('.resume-trigger')
const resumeMenu = document.querySelector('#resume-menu')
const quoteEl = document.querySelector('.quote')
const domains = [...document.querySelectorAll('.domain')]
const W = 1080
const H = 1430
const PHI = 1.6180339887
const GOLDEN_ANGLE = 2.3999632297 // radians (~137.5 deg)

const QUOTES = [
  {text: '"A nation is great not by its size alone. It is the will, the cohesion, the stamina, the discipline of its people."', author: 'Lee Kuan Yew'},
  {text: '"And the progeny of the men who built it – the sons of Athens and Rome – have carried their civilization with them to the ends of the Earth."', author: 'Marco Rubio'},
  {text: '"I do not yet know of a man who became a leader as a result of having undergone a leadership course. You learn by doing, and by failing, and by adapting."', author: 'Lee Kuan Yew'},
  {text: '"The best way to predict the future is to invent it."', author: 'Alan Kay'},
  {text: '"We are all in the gutter, but some of us are looking at the stars."', author: 'Oscar Wilde'},
  {text: '"Make no little plans; they have no magic to stir men\'s blood."', author: 'Daniel Burnham'},
  {text: '"Whoever governs Singapore must have that iron in him. Or give it up. This is not a game of cards!"', author: 'Lee Kuan Yew'},
  {text: '"Let us build not for the day, nor for the year, but for the ages."', author: 'John Ruskin'},
  {text: '"When something is important enough, you do it even if the odds are not in your favor."', author: 'Elon Musk'},
  {text: '"It is not the critic who counts; not the man who points out how the strong man stumbles... The credit belongs to the man who is actually in the arena."', author: 'Theodore Roosevelt'},
  {text: '"The society that separates its scholars from its warriors will have its thinking done by cowards and its fighting by fools."', author: 'William Francis Butler'},
  {text: '"By three methods we may learn wisdom: First, by reflection, which is noblest; Second, by imitation, which is easiest; and third by experience, which is the bitterest."', author: 'Confucius'},
  {text: '"Far and away the best prize that life has to offer is the chance to work hard at work worth doing."', author: 'Theodore Roosevelt'}
]

// Size the hairline contour in screen pixels at every viewport size.
new ResizeObserver(([entry])=>{
  if (entry.contentRect.width) film.style.setProperty('--weight', (1.02 * W / entry.contentRect.width)+'px')
}).observe(film)

// Closed quadratic spline through segment midpoints drives both picking and the moonlight stroke.
function spline(p) {
  const mid = (a,b) => (a+b)/2
  let d = 'M'+mid(p.at(-2),p[0])+' '+mid(p.at(-1),p[1])
  for (let i=0; i<p.length; i+=2) {
    const j = (i+2)%p.length
    d += 'Q'+p[i]+' '+p[i+1]+' '+mid(p[i],p[j])+' '+mid(p[i+1],p[j+1])
  }
  return d+'Z'
}

const d = spline(figureContour)
const figurePath = new Path2D(d)
line.setAttribute('d', d)
glow.setAttribute('d', d)

// Build disaggregated line-arc shards along the real contour spline (NO dots/squares).
// Fewer starting points with heavy randomization: sparse curved segments spark alive first, then bridge into the full outline.
const SVG_NS = 'http://www.w3.org/2000/svg'
const totalPts = figureContour.length / 2
const shardNodes = []
{
  const segCount = 42
  const ptsPerSeg = totalPts / segCount
  const mid = (a, b) => (a + b) / 2
  const ptAt = i => {
    const idx = ((i % totalPts) + totalPts) % totalPts
    return [figureContour[idx * 2], figureContour[idx * 2 + 1]]
  }
  for (let s = 0; s < segCount; s++) {
    const startIdx = Math.floor(s * ptsPerSeg)
    const endIdx = Math.floor((s + 1) * ptsPerSeg)
    if (endIdx <= startIdx) continue
    const [x0, y0] = ptAt(startIdx)
    const [xPrev, yPrev] = ptAt(startIdx - 1)
    let segD = 'M' + mid(xPrev, x0).toFixed(1) + ' ' + mid(yPrev, y0).toFixed(1)
    for (let i = startIdx; i < endIdx; i++) {
      const [px, py] = ptAt(i)
      const [nx, ny] = ptAt(i + 1)
      segD += 'Q' + px.toFixed(1) + ' ' + py.toFixed(1) + ' ' + mid(px, nx).toFixed(1) + ' ' + mid(py, ny).toFixed(1)
    }
    const pathEl = document.createElementNS(SVG_NS, 'path')
    pathEl.setAttribute('d', segD)
    shardsGroup.appendChild(pathEl)
    shardNodes.push({el: pathEl, threshold: 0})
  }
  // Shuffle order + skew curve slightly so only a few sparse arcs appear at first, then accelerate into completion
  const order = shardNodes.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  order.forEach((nodeIdx, rank) => {
    const norm = rank / Math.max(1, order.length - 1)
    shardNodes[nodeIdx].threshold = Math.pow(norm, 0.82) * 0.94 + Math.random() * 0.04
  })
}

// Anchor the minute outline zoom on the figure's optical center.
const box = line.getBBox()
if (box.width && box.height) {
  svg.style.transformOrigin = ((box.x + box.width/2)/W*100)+'% '+((box.y + box.height/2)/H*100)+'%'
}

// Human-golden single/pair letter cadence: organic 1-2 glyph ripples (zero chunky multi-char blocks)
function buildHumanSchedule(chars, opts = {}) {
  const len = chars.length
  const baseChar = opts.baseChar ?? 58
  const wordPause = opts.wordPause ?? baseChar * 1.35
  const startDelay = opts.startDelay ?? 0
  const seed = Math.random() * 100
  const times = new Float64Array(len)
  let t = startDelay
  let i = 0
  while (i < len) {
    // Organic 1-2 glyph cadence (mostly singles + gentle pairs, never chunky 3-6 char blocks)
    const pair = (i + 1 < len && Math.random() < (opts.isQuote ? .42 : .5)) ? 2 : 1
    const wave = .78 + .32 * (0.5 + 0.5 * Math.sin(seed + i * GOLDEN_ANGLE))
    const step = Math.max(14, baseChar * wave * (.86 + Math.random() * .26))
    t += step
    for (let k = 0; k < pair && i < len; k++, i++) {
      times[i] = t
    }
    if (i < len && chars[i].textContent.trim() === '') {
      t += wordPause * (.62 + Math.random() * .32)
    }
  }
  return {times, duration: len ? times[len - 1] : startDelay}
}

const renderSignature = createSignature(sigLine)

function makeShuffledOrder(len) {
  const order = new Uint16Array(len)
  for (let i = 0; i < len; i++) order[i] = i
  for (let i = len - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = order[i]
    order[i] = order[j]
    order[j] = tmp
  }
  return order
}

// Wrap words in .wd so lines never break mid-word; pure 1-glyph spans keep randomized reveal delicate and fluid
function makeTrack(el, textOverride, opts = {}) {
  const text = textOverride ?? el.dataset.text ?? ''
  const frag = document.createDocumentFragment()
  const chars = []
  let lastWord = null
  const lines = text.split('\n')
  lines.forEach((ln, lineIdx)=>{
    if (lineIdx > 0) {
      frag.appendChild(document.createElement('br'))
      lastWord = null
    }
    const tokens = ln.split(/(\s+)/)
    tokens.forEach(tok=>{
      if (!tok) return
      if (/^\s+$/.test(tok)) {
        const sp = document.createElement('span')
        sp.className = 'ch'
        sp.textContent = '\u00a0'
        frag.appendChild(sp)
        chars.push(sp)
      } else {
        const wd = document.createElement('span')
        wd.className = 'wd'
        for (const ch of tok) {
          const span = document.createElement('span')
          span.className = 'ch'
          span.textContent = ch
          wd.appendChild(span)
          chars.push(span)
        }
        frag.appendChild(wd)
        lastWord = wd
      }
    })
  })
  const ember = document.createElement('span')
  ember.className = 'ember'
  ember.setAttribute('aria-hidden', 'true')
  if (lastWord) lastWord.appendChild(ember)
  else frag.appendChild(ember)
  if (opts.author) {
    const authEl = document.createElement('span')
    authEl.className = 'quote-author'
    for (const ch of ('— ' + opts.author)) {
      const span = document.createElement('span')
      span.className = 'ch'
      span.textContent = ch === ' ' ? '\u00a0' : ch
      authEl.appendChild(span)
      chars.push(span)
    }
    frag.appendChild(authEl)
  }
  el.textContent = ''
  el.appendChild(frag)
  const sched = buildHumanSchedule(chars, opts)
  return {
    el,
    chars,
    order: makeShuffledOrder(chars.length),
    ember,
    times: sched.times,
    duration: sched.duration,
    elapsed: 0,
    count: 0,
    isQuote: !!opts.isQuote,
    startDelay: opts.startDelay ?? 0
  }
}

// Tracks: quote (1st) -> Kevin Tân Lê (2nd) -> Physical & Digital (3rd) -> bottom-right links (4th)
const quoteTrack = makeTrack(quoteEl, '', {
  startDelay: 0,
  isQuote: true
})
const domainTitleTracks = domains.map((dom, i) =>
  makeTrack(dom.querySelector('.domain-title'), undefined, {
    startDelay: i === 0 ? 0 : 180,
    baseChar: 72,
    wordPause: 130
  })
)
// Strictly 3 visible rows max per domain, rotating 1 line at a time out of phase (strongest items first).
const DOMAIN_STATS = [
  {
    items: [
      'Motion & Layout · 4.9\u00a0★',
      'Floor & SLA Ops · 4.8\u00a0★',
      'Tires & Lube · 4.6\u00a0★',
      'Applied Physics · 3.6\u00a0★',
      'Live Composure · 3.4\u00a0★',
      'Wiring & Crimping · 3.2\u00a0★',
      'Auto Diagnostics · 3.1\u00a0★'
    ],
    interval: 4.2,
    offset: 0
  },
  {
    items: [
      'AI Workflows · 4.3\u00a0★',
      'no_std Rust · 4.2\u00a0★',
      'TCP MITM · Rust · 4.1\u00a0★',
      'Exact Rewrites · 4.0\u00a0★',
      'Linux & Net · 3.9\u00a0★',
      'Fleet Scripting · 3.8\u00a0★',
      'PhysX / MuJoCo · 3.3\u00a0★',
      'Market Bots · 3.2\u00a0★'
    ],
    interval: 3.6,
    offset: 1.8
  }
]

const MAX_STAT_ROWS = 3
const detailTracks = domains.map((dom, idx) => {
  const cfg = DOMAIN_STATS[idx]
  const container = dom.querySelector('.domain-details')
  container.textContent = ''
  const slots = []
  for (let s = 0; s < MAX_STAT_ROWS; s++) {
    const row = document.createElement('span')
    row.className = 'stat-row'
    container.appendChild(row)
    slots.push({
      el: row,
      text: cfg.items[s],
      track: makeTrack(row, cfg.items[s], {
        startDelay: 120 + s * 95,
        baseChar: 28,
        wordPause: 60
      }),
      phase: 'in', // 'in' | 'out' | 'wait'
      pause: 0
    })
  }
  const moreWrap = document.createElement('span')
  moreWrap.className = 'stat-more'
  const moreInner = document.createElement('span')
  moreInner.className = 'stat-more-inner'
  moreWrap.appendChild(moreInner)
  container.appendChild(moreWrap)

  const state = {
    dom,
    titleTrack: domainTitleTracks[idx],
    items: cfg.items,
    moreInner,
    lastSlot: -1,
    lastRetired: '',
    interval: cfg.interval,
    timer: cfg.interval + cfg.offset,
    slots,
    allRevealed: false,
    hovering: false,
    expanded: false
  }

  function settleSlot(slot) {
    slot.phase = 'in'
    slot.pause = 0
    const tr = slot.track
    if (tr.count < tr.chars.length) {
      tr.elapsed = tr.duration
      for (let c = 0; c < tr.chars.length; c++) {
        tr.chars[c].classList.add('on')
      }
      tr.count = tr.chars.length
    }
    tr.ember.classList.remove('typing', 'show')
  }

  function syncDropdownExtras() {
    const visible = new Set(state.slots.map(s => s.text))
    const extras = state.items.filter(item => !visible.has(item))
    state.moreInner.textContent = ''
    for (let i = 0; i < extras.length; i++) {
      const span = document.createElement('span')
      span.className = 'stat-extra'
      span.textContent = extras[i]
      state.moreInner.appendChild(span)
    }
  }
  syncDropdownExtras()

  function setExpanded(on) {
    if (on && !state.allRevealed) return
    if (on === state.expanded) return
    state.expanded = on
    if (on) {
      // Snap any mid-transition slot to its complete revealed state before computing dropdown extras
      for (let s = 0; s < state.slots.length; s++) settleSlot(state.slots[s])
      syncDropdownExtras()
      dom.classList.add('expanded')
    } else {
      dom.classList.remove('expanded')
    }
  }
  state.setExpanded = setExpanded

  let lastEnterAt = 0
  dom.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'touch') {
      state.hovering = true
      lastEnterAt = performance.now()
      setExpanded(true)
    }
  })
  dom.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'touch') {
      state.hovering = false
      setExpanded(false)
    }
  })
  dom.addEventListener('click', e => {
    e.stopPropagation()
    if (state.expanded && performance.now() - lastEnterAt < 250) return
    setExpanded(!state.expanded)
  })

  return state
})
document.addEventListener('click', e => {
  if (!e.target.closest('.domain')) {
    detailTracks.forEach(d => {
      d.hovering = false
      d.setExpanded(false)
    })
  }
})
const secondaryTracks = [quoteTrack, ...domainTitleTracks]

let lastQuoteIndex = -1

function rebuildTrackSchedule(t, opts) {
  const sched = buildHumanSchedule(t.chars, opts)
  t.order = makeShuffledOrder(t.chars.length)
  t.times = sched.times
  t.duration = sched.duration
  t.elapsed = 0
  t.count = 0
}

// Lock .overlay strictly to the rendered cathedral image bounds (.film)
// so popup text always stays inside the image and never gets clipped by .film's mask.
function syncOverlayToFilm() {
  const r = film.getBoundingClientRect()
  if (!r.width || !r.height) return
  overlayEl.style.left = r.left.toFixed(1) + 'px'
  overlayEl.style.top = r.top.toFixed(1) + 'px'
  overlayEl.style.width = r.width.toFixed(1) + 'px'
  overlayEl.style.height = r.height.toFixed(1) + 'px'
}

function getBounds() {
  const r = overlayEl.getBoundingClientRect()
  return (r.width && r.height) ? r : {left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight}
}

function getSafePockets() {
  const b = getBounds()
  const compact = b.width < 460 || b.height < 560
  const dWidth = Math.round(b.width * (compact ? .42 : .44)) + 'px'
  const qCenterWidth = Math.round(b.width * (compact ? .82 : .72)) + 'px'
  const qOffCenterWidth = Math.round(b.width * (compact ? .74 : .62)) + 'px'
  const lx = compact ? 3.5 : 8
  const rx = compact ? 96.5 : 92
  domains.forEach(dom => {
    dom.style.setProperty('--d-width', dWidth)
    dom.style.maxWidth = dWidth
  })
  // Mobile-only reduced lowest card height; desktop keeps its original vertical band untouched
  const ys = compact ? [45.5, 51.0, 56.5] : [39.5, 46.0, 52.5, 58.0]
  const qSlots = compact
    ? [
        {x:50, y:19.5, align:'center', width:qCenterWidth},
        {x:50, y:22.5, align:'center', width:qCenterWidth},
        {x:45, y:20.0, align:'center', width:qOffCenterWidth},
        {x:55, y:20.0, align:'center', width:qOffCenterWidth}
      ]
    : [
        {x:50, y:14.8, align:'center', width:qCenterWidth},
        {x:50, y:18.0, align:'center', width:qCenterWidth},
        {x:42, y:15.2, align:'center', width:qOffCenterWidth},
        {x:42, y:18.4, align:'center', width:qOffCenterWidth},
        {x:58, y:15.2, align:'center', width:qOffCenterWidth},
        {x:58, y:18.4, align:'center', width:qOffCenterWidth}
      ]
  return {
    left: ys.map(y => ({x:lx, y, align:'left'})),
    right: ys.map(y => ({x:rx, y, align:'right'})),
    quote: qSlots,
    fallback: {
      quote: {x:50, y:compact ? 21.0 : 15.2, align:'center', width:qCenterWidth},
      d0: {x:lx, y:compact ? 45.5 : 41.0, align:'left'},
      d1: {x:rx, y:compact ? 56.0 : 55.0, align:'right'}
    }
  }
}

function applySlot(el, slot, jx = 0, jy = 0) {
  el.classList.remove('align-left', 'align-right', 'align-center')
  el.classList.add('align-' + slot.align)
  el.style.left = (slot.x + jx).toFixed(2) + '%'
  el.style.top = (slot.y + jy).toFixed(2) + '%'
  if (slot.width) {
    el.style.setProperty('--q-width', slot.width)
    el.style.maxWidth = slot.width
  }
}

function rectsOverlap(a, b, pad) {
  return !(
    a.right + pad <= b.left ||
    a.left >= b.right + pad ||
    a.bottom + pad <= b.top ||
    a.top >= b.bottom + pad
  )
}

function withinBounds(r, bounds, pad) {
  return (
    r.left >= bounds.left + pad &&
    r.top >= bounds.top + pad &&
    r.right <= bounds.right - pad &&
    r.bottom <= bounds.bottom - pad
  )
}

function measureValidLayout() {
  const b = getBounds()
  const pad = b.width < 460 ? 6 : 10
  const edgePad = b.width < 460 ? 6 : 8
  const rQ = quoteEl.getBoundingClientRect()
  const r0 = domains[0].getBoundingClientRect()
  const r1 = domains[1].getBoundingClientRect()
  const rS = sigStage.getBoundingClientRect()
  const rL = linksNav.getBoundingClientRect()
  const rT = trackWrap ? trackWrap.getBoundingClientRect() : null
  const items = [rQ, r0, r1]
  if (!items.every(r => withinBounds(r, b, edgePad))) return false
  if (rT && rQ.top < rT.bottom + pad) return false
  if (rectsOverlap(rQ, r0, pad)) return false
  if (rectsOverlap(rQ, r1, pad)) return false
  if (rectsOverlap(r0, r1, pad)) return false
  for (let i = 0; i < items.length; i++) {
    if (rectsOverlap(items[i], rS, pad)) return false
    if (rectsOverlap(items[i], rL, pad)) return false
  }
  return true
}

function sizeQuoteForSlot(text, slot) {
  const t = Math.max(0, Math.min(1, (text.length - 35) / 130))
  const curve = Math.pow(t, .82)
  const sizeDvh = (slot.align === 'center' ? 2.35 - curve * .58 : 2.15 - curve * .52).toFixed(2)
  const sizeVw = (3.35 - curve * .65).toFixed(2)
  quoteEl.style.setProperty('--q-size', sizeDvh + 'dvh')
  quoteEl.style.setProperty('--q-size-m', sizeVw + 'vw')
}

function projectRect(b, w, h, slot, jx = 0, jy = 0) {
  const cx = b.left + (slot.x + jx) * 0.01 * b.width
  const cy = b.top + (slot.y + jy) * 0.01 * b.height
  const left = slot.align === 'center' ? cx - w * 0.5 : slot.align === 'right' ? cx - w : cx
  const top = cy - h * 0.5
  return {left, top, right: left + w, bottom: top + h, width: w, height: h}
}

function validProjected(b, rQ, r0, r1, rS, rL, rT) {
  const pad = b.width < 460 ? 6 : 10
  const edgePad = b.width < 460 ? 6 : 8
  if (!withinBounds(rQ, b, edgePad) || !withinBounds(r0, b, edgePad) || !withinBounds(r1, b, edgePad)) return false
  if (rT && rQ.top < rT.bottom + pad) return false
  if (rectsOverlap(rQ, r0, pad) || rectsOverlap(rQ, r1, pad) || rectsOverlap(r0, r1, pad)) return false
  if (rectsOverlap(rQ, rS, pad) || rectsOverlap(r0, rS, pad) || rectsOverlap(r1, rS, pad)) return false
  if (rectsOverlap(rQ, rL, pad) || rectsOverlap(r0, rL, pad) || rectsOverlap(r1, rL, pad)) return false
  return true
}

function resolveNonOverlappingLayout(quoteText) {
  syncOverlayToFilm()
  const pockets = getSafePockets()
  const pick = arr => arr[Math.floor(Math.random() * arr.length)]
  const fb = pockets.fallback

  // Single layout measurement pass (eliminates up to 180 forced synchronous layouts per shuffle!)
  sizeQuoteForSlot(quoteText, fb.quote)
  applySlot(quoteEl, fb.quote)
  const b = getBounds()
  const qM = quoteEl.getBoundingClientRect()
  const d0M = domains[0].getBoundingClientRect()
  const d1M = domains[1].getBoundingClientRect()
  const rS = sigStage.getBoundingClientRect()
  const rL = linksNav.getBoundingClientRect()
  const rT = trackWrap ? trackWrap.getBoundingClientRect() : null

  for (let attempt = 0; attempt < 36; attempt++) {
    const qSlot = pick(pockets.quote)
    const swap = Math.random() < .5
    const s0 = swap ? pick(pockets.right) : pick(pockets.left)
    const s1 = swap ? pick(pockets.left) : pick(pockets.right)
    if (Math.abs(s0.y - s1.y) < 10) continue
    const qjx = (Math.random() - .5) * (qSlot.align === 'center' ? 2.4 : 1)
    const qjy = (Math.random() - .5) * 2.4
    const d0jy = (Math.random() - .5) * 2.2
    const d1jy = (Math.random() - .5) * 2.2
    const rQ = projectRect(b, qM.width, qM.height, qSlot, qjx, qjy)
    const r0 = projectRect(b, d0M.width, d0M.height, s0, 0, d0jy)
    const r1 = projectRect(b, d1M.width, d1M.height, s1, 0, d1jy)
    if (validProjected(b, rQ, r0, r1, rS, rL, rT)) {
      sizeQuoteForSlot(quoteText, qSlot)
      applySlot(quoteEl, qSlot, qjx, qjy)
      applySlot(domains[0], s0, 0, d0jy)
      applySlot(domains[1], s1, 0, d1jy)
      return
    }
  }

  // Guaranteed safe fallback strictly on left/right flanks — NEVER center-stack over the cloaked figure!
  applySlot(domains[0], fb.d0)
  applySlot(domains[1], fb.d1)
}

let currentQuoteText = ''

function pickQuote() {
  let idx = Math.floor(Math.random() * QUOTES.length)
  if (idx === lastQuoteIndex && QUOTES.length > 1) idx = (idx + 1) % QUOTES.length
  lastQuoteIndex = idx
  const entry = QUOTES[idx]
  currentQuoteText = entry.text
  // Human-golden sqrt curve: ~1.8s short quotes up to ~3.1s long quotes (unhurried, readable)
  const targetMs = 780 + Math.sqrt(currentQuoteText.length) * 190
  const baseChar = Math.max(20, targetMs / Math.max(1, currentQuoteText.length) * 1.32)
  const rebuilt = makeTrack(quoteEl, currentQuoteText, {
    startDelay: 0,
    baseChar,
    wordPause: baseChar * 1.15,
    punctPause: baseChar * 1.65,
    isQuote: true,
    author: entry.author
  })
  Object.assign(quoteTrack, rebuilt)
}

function scatterLayout() {
  const order = Math.random() < .5 ? [0, 1] : [1, 0]
  domains.forEach((_, i)=>{
    const rank = order[i]
    rebuildTrackSchedule(domainTitleTracks[i], {
      startDelay: rank === 0 ? 0 : 190,
      baseChar: 68,
      wordPause: 120
    })
    detailTracks[i].slots.forEach((slot, s) => {
      rebuildTrackSchedule(slot.track, {
        startDelay: (rank === 0 ? 90 : 210) + s * 95,
        baseChar: 28,
        wordPause: 60
      })
    })
  })
  pickQuote()
  resolveNonOverlappingLayout(currentQuoteText)
}
scatterLayout()

// Re-sync overlay to film bounds and re-verify non-overlap on resize and font load
let resizeTimer = 0
window.addEventListener('resize', ()=>{
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(()=>{
    syncOverlayToFilm()
    if (!measureValidLayout()) resolveNonOverlappingLayout(currentQuoteText)
  }, 60)
})
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(()=>{
    syncOverlayToFilm()
    if (!measureValidLayout()) resolveNonOverlappingLayout(currentQuoteText)
  })
}

const cruise = 1.0 // Native 60fps playback of motion-retimed scene_smooth.mp4 (zero VSync judder)
let held = false
let pinned = false
let hovering = false
let waitForExit = false
let blocked = false

// Unified single-rAF scheduler drives ALL streams at 60-120fps with zero timer thrashing
let sigProgress = 0
let rafId = 0
let lastRafTime = 0
let signatureStart = 0

function advanceTrack(t, dtMs) {
  if (t.count >= t.chars.length) return false
  t.elapsed = Math.min(t.duration, t.elapsed + dtMs)
  let changed = false
  while (t.count < t.chars.length && t.elapsed >= t.times[t.count]) {
    const idx = t.order ? t.order[t.count] : t.count
    t.chars[idx].classList.add('on')
    t.count += 1
    changed = true
  }
  return changed || t.count < t.chars.length
}

function rewindTrack(t, dtMs, rate) {
  if (t.count <= 0) return false
  t.elapsed = Math.max(0, t.elapsed - dtMs * rate)
  while (t.count > 0 && t.elapsed < t.times[t.count - 1]) {
    t.count -= 1
    const idx = t.order ? t.order[t.count] : t.count
    t.chars[idx].classList.remove('on')
  }
  return t.count > 0
}

function syncEmbers() {
  for (let i = 0; i < secondaryTracks.length; i++) {
    const t = secondaryTracks[i]
    const show = t.count > 0 && t.count < t.chars.length
    if (show !== t.ember.classList.contains('typing')) {
      t.ember.classList.toggle('typing', show)
    }
  }
  for (let i = 0; i < detailTracks.length; i++) {
    const d = detailTracks[i]
    for (let s = 0; s < d.slots.length; s++) {
      const tr = d.slots[s].track
      const show = tr.count > 0 && tr.count < tr.chars.length
      if (show !== tr.ember.classList.contains('typing')) {
        tr.ember.classList.toggle('typing', show)
      }
    }
  }
}

function ensureRaf() {
  if (rafId) return
  lastRafTime = performance.now()
  rafId = requestAnimationFrame(tick)
}

// Measured normalized halo light energy around the figure's head across scene_smooth.mp4 (0.0..8.2s)
// Peak bright blip sits at t=0.0s (and rising at t=6.5s..8.2s); shadow trough at t=3.0s..6.0s.
const HALO_SAMPLES = [0.92,0.40,0.45,0.46,0.41,0.20,0.12,0.11,0.14,0.03,0.11,0.11,0.15,0.38,0.46,0.38,0.47]
const VIDEO_DUR = 8.2

function getHaloEnergy() {
  const dur = video.duration && isFinite(video.duration) ? video.duration : VIDEO_DUR
  const t = ((video.currentTime % dur) + dur) % dur
  const pos = (t / dur) * HALO_SAMPLES.length
  const i0 = Math.floor(pos) % HALO_SAMPLES.length
  const i1 = (i0 + 1) % HALO_SAMPLES.length
  const f = pos - Math.floor(pos)
  const ease = f * f * (3 - 2 * f)
  return HALO_SAMPLES[i0] + (HALO_SAMPLES[i1] - HALO_SAMPLES[i0]) * ease
}

let lastHaloStep = -1
let lastBuildStep = -1
let smoothPhase = -1
function syncHaloCss(e, build) {
  // Scope --halo-e strictly to .silhouette SVG (not <main>) so inherited custom properties never invalidate the whole DOM tree.
  if (!revealUnlocked && outlineCharge > 0) {
    const step = Math.round(e * 100)
    if (step !== lastHaloStep) {
      lastHaloStep = step
      svg.style.setProperty('--halo-e', (step * 0.01).toFixed(2))
    }
  } else if (outlineDissolve > 0) {
    const step = Math.round(e * 100)
    if (step !== lastHaloStep) {
      lastHaloStep = step
      svg.style.setProperty('--halo-e', (step * 0.01).toFixed(2))
    }
  }
  // Fine 0.004 quantization (250 steps) keeps 120Hz breathing butter-smooth with minimal style writes
  if (revealUnlocked) {
    const bStep = Math.round(build * 250)
    if (bStep !== lastBuildStep) {
      lastBuildStep = bStep
      quoteEl.style.setProperty('--q-build', (bStep * 0.004).toFixed(3))
    }
  }
}

// Disaggregated outline point-charge state:
// On desktop, hovering charges async points along the full contour (0 -> 1).
// On mobile/touch devices, tapping the minimal play button unlocks video, audio, and reveal together (no instant play).
const isTouchOnly = matchMedia('(hover: none), (pointer: coarse)').matches
const mobilePlayBtn = document.querySelector('.mobile-play')
let outlineCharge = 0
let mobileCharging = false
let revealUnlocked = false
let outlineDissolve = 0 // 0 = active, fades to 0 after brief completion flash
let lastShowHint = null
let lastOutlineOp = ''

// On mobile/touch, park <video> hidden behind poster.jpg until the single custom play button is tapped:
// prevents iOS/Messenger from ever painting a duplicate native play overlay AND avoids idle rAF/video decode drain.
if (isTouchOnly) {
  video.classList.add('mobile-parked')
}

if (mobilePlayBtn) {
  mobilePlayBtn.addEventListener('click', e => {
    e.stopPropagation()
    video.classList.remove('mobile-parked')
    blocked = false
    video.muted = true
    video.playbackRate = cruise
    video.play().catch(() => {})
    if (!audioStarted && !audioMuted) startAudioClock()
    // Queue the organic disaggregated shard-charge -> hairline bridge -> dissolve -> reveal continuity
    mobileCharging = true
    mobilePlayBtn.classList.add('gone')
    setTimeout(() => { mobilePlayBtn.hidden = true }, 600)
    ensureRaf()
  })
}

let shardsDissolved = false
function syncOutlineShards() {
  if (!revealUnlocked) {
    const showHint = !held && outlineCharge <= 0.01
    if (showHint !== lastShowHint) {
      lastShowHint = showHint
      shardsGroup.classList.toggle('hint', showHint)
    }
    for (let i = 0; i < shardNodes.length; i++) {
      const node = shardNodes[i]
      const lit = outlineCharge > node.threshold
      if (lit !== node.el.classList.contains('lit')) {
        node.el.classList.toggle('lit', lit)
      }
    }
    // Faint continuous hairline bridges in as the final 35% of line shards ignite
    const op = (Math.max(0, (outlineCharge - .65) / .35) * .9).toFixed(2)
    if (op !== lastOutlineOp) {
      lastOutlineOp = op
      svg.style.setProperty('--outline-op', op)
    }
    return
  }
  if (lastShowHint !== false) {
    lastShowHint = false
    shardsGroup.classList.remove('hint')
  }
  if (!shardsDissolved) {
    shardsDissolved = true
    shardsGroup.classList.add('dissolve')
  }
  const op = outlineDissolve.toFixed(2)
  if (op !== lastOutlineOp) {
    lastOutlineOp = op
    svg.style.setProperty('--outline-op', op)
  }
}

let prevVideoTime = 0
let loopIndex = 0
let quotePhase = 'in' // 'in' | 'hold' | 'out'
let strikeEnergy = 0
let ignitingEls = []

function triggerStrike(...els) {
  ignitingEls.forEach(el => {
    el.classList.remove('igniting')
    el.style.removeProperty('--strike')
  })
  ignitingEls = els.filter(Boolean)
  strikeEnergy = 1.0
  ignitingEls.forEach(el => {
    el.classList.add('igniting')
    el.style.setProperty('--strike', '1')
  })
}

function decayStrike(dt) {
  if (strikeEnergy <= 0 || !ignitingEls.length) return
  strikeEnergy = Math.max(0, strikeEnergy - dt * 1.15)
  if (strikeEnergy <= .005) {
    strikeEnergy = 0
    ignitingEls.forEach(el => {
      el.classList.remove('igniting')
      el.style.removeProperty('--strike')
    })
    ignitingEls = []
  } else {
    const v = (strikeEnergy * strikeEnergy).toFixed(3)
    ignitingEls.forEach(el => el.style.setProperty('--strike', v))
  }
}

function pickNextQuoteOnly() {
  pickQuote()
  const pockets = getSafePockets()
  const pick = arr => arr[Math.floor(Math.random() * arr.length)]
  const fb = pockets.fallback
  sizeQuoteForSlot(currentQuoteText, fb.quote)
  applySlot(quoteEl, fb.quote)
  // Single layout read instead of up to 120 forced synchronous layouts per quote swap
  const b = getBounds()
  const qM = quoteEl.getBoundingClientRect()
  const r0 = domains[0].getBoundingClientRect()
  const r1 = domains[1].getBoundingClientRect()
  const rS = sigStage.getBoundingClientRect()
  const rL = linksNav.getBoundingClientRect()
  const rT = trackWrap ? trackWrap.getBoundingClientRect() : null
  for (let attempt = 0; attempt < 24; attempt++) {
    const qSlot = pick(pockets.quote)
    const qjx = (Math.random() - .5) * (qSlot.align === 'center' ? 2.4 : 1)
    const qjy = (Math.random() - .5) * 2.4
    const rQ = projectRect(b, qM.width, qM.height, qSlot, qjx, qjy)
    if (validProjected(b, rQ, r0, r1, rS, rL, rT)) {
      sizeQuoteForSlot(currentQuoteText, qSlot)
      applySlot(quoteEl, qSlot, qjx, qjy)
      break
    }
  }
  syncEmbers()
}

let qStrikeEnergy = 0
function triggerQuoteStrike() {
  qStrikeEnergy = 1.0
  quoteEl.style.setProperty('--q-strike', '1')
}

if (revealUnlocked) {
  triggerQuoteStrike()
}
syncOutlineShards()

let revealElapsed = 0 // Elapsed seconds since initial unlock (drives crisp golden first load)
let domainsStruck = false
let sigStruck = false
let linksStruck = false
let quoteHoldElapsed = 0 // Dignified reading dwell (8.0s-11.5s) before graceful moonlight dissolve
const MIN_QUOTE_HOLD = 8.0
const MAX_QUOTE_HOLD = 11.5

function tick(now) {
  rafId = 0
  const dtMs = Math.min(50, Math.max(0, now - lastRafTime))
  const dt = dtMs / 1000
  lastRafTime = now

  const dur = video.duration && isFinite(video.duration) ? video.duration : VIDEO_DUR
  const curTime = ((video.currentTime % dur) + dur) % dur
  const looped = curTime < prevVideoTime - 1.5
  prevVideoTime = curTime

  const halo = getHaloEnergy()
  // Phase-locked monotonic 120Hz clock: interpolates smoothly between video's 60fps currentTime updates
  const targetPhase = curTime / dur
  if (smoothPhase < 0 || looped) {
    smoothPhase = targetPhase
  } else {
    smoothPhase = (smoothPhase + dt / dur) % 1
    let diff = targetPhase - smoothPhase
    if (diff > 0.5) diff -= 1
    if (diff < -0.5) diff += 1
    if (Math.abs(diff) > 0.005) smoothPhase = (smoothPhase + diff * 0.25 + 1) % 1
  }
  const phase = smoothPhase
  // Continuous C1-smooth halo wave (zero sawtooth snap at t = 0.0s / dur!)
  let qBuild
  if (phase < 0.14) {
    const u = phase / 0.14
    qBuild = 1 - (u * u * (3 - 2 * u))
  } else {
    const u = (phase - 0.14) / 0.86
    qBuild = Math.pow(u, 1.45)
  }
  syncHaloCss(halo, qBuild)
  if (qStrikeEnergy > 0) {
    qStrikeEnergy = Math.max(0, qStrikeEnergy - dt * 0.95)
    quoteEl.style.setProperty('--q-strike', (qStrikeEnergy * qStrikeEnergy).toFixed(3))
  }
  decayStrike(dt)

  // Charge disaggregated line shards on desktop hover OR mobile play-button cue until full outline unlocks the reveal
  if (!revealUnlocked) {
    if (held || mobileCharging) {
      const rate = mobileCharging ? 0.92 : 0.72
      outlineCharge = Math.min(1, outlineCharge + dt * rate)
      if (outlineCharge >= 1) {
        mobileCharging = false
        revealUnlocked = true
        outlineDissolve = 1.0
        revealElapsed = 0
        loopIndex = 0
        triggerQuoteStrike()
      }
    } else if (outlineCharge > 0) {
      outlineCharge = Math.max(0, outlineCharge - dt * .22)
    }
    syncOutlineShards()
    if (!document.hidden) rafId = requestAnimationFrame(tick)
    return
  }

  // Dissolve outline gracefully once full hover achieved (no longer needs to persist)
  if (outlineDissolve > 0) {
    outlineDissolve = Math.max(0, outlineDissolve - dt * .72)
    syncOutlineShards()
  }

  revealElapsed += dt
  // Ongoing quote sync breathes strongly with halo; initial reveal stays brisk & responsive
  const lightPace = loopIndex < 1 ? (0.95 + halo * 0.55) : (0.58 + halo * 1.32)
  const pacedDtMs = dtMs * lightPace
  let dirtyEmbers = false

  if (looped) {
    loopIndex += 1
  }

  // Golden-ratio first-load choreography (~3.5s total arrival, zero dead loop waiting):
  //   0.00s: Quote ignites (1-2 letter disaggregated clusters)
  //   0.55s: Kevin Tân Lê forms in overlapping strokes across bottom center
  //   1.05s: PHYSICAL & DIGITAL ignite together (3-line max, rotating out of phase)
  if (loopIndex === 0) {
    if (quoteTrack.count < quoteTrack.chars.length) {
      const prev = quoteTrack.count
      advanceTrack(quoteTrack, pacedDtMs)
      if (quoteTrack.count !== prev) dirtyEmbers = true
    } else {
      quoteHoldElapsed += dt
    }
  }

  if (revealElapsed >= .55 && sigProgress < 1) {
    if (!sigStruck) {
      sigStruck = true
      signatureStart = now
      triggerStrike(sigLine)
    }
    sigProgress = Math.min(1, (now - signatureStart) / 1900)
    renderSignature(sigProgress)
  }

  // Calm unified fade for bottom frame chrome (links + heritage flags) once Kevin Tân Lê finishes — zero ember bloat
  if (sigProgress >= 1 && !linksStruck) {
    linksStruck = true
    linksNav.classList.add('ready')
    if (flagsEl) flagsEl.classList.add('ready')
  }

  if (revealElapsed >= 1.05) {
    if (!domainsStruck) {
      domainsStruck = true
      triggerStrike(domains[0], domains[1])
    }
    for (let i = 0; i < domainTitleTracks.length; i++) {
      const t = domainTitleTracks[i]
      const d = detailTracks[i]
      if (t.count < t.chars.length) {
        const prev = t.count
        advanceTrack(t, dtMs * 1.15)
        if (t.count !== prev) dirtyEmbers = true
        continue
      }
      if (!d.allRevealed) {
        let doneAll = true
        for (let s = 0; s < d.slots.length; s++) {
          const slot = d.slots[s]
          if (slot.track.count < slot.track.chars.length) {
            const prev = slot.track.count
            advanceTrack(slot.track, dtMs * 1.15)
            if (slot.track.count !== prev) dirtyEmbers = true
            if (slot.track.count < slot.track.chars.length) doneAll = false
          }
        }
        if (doneAll) {
          d.allRevealed = true
          // Flush any pointerenter that arrived before initial reveal completed
          if (d.hovering) d.setExpanded(true)
        }
        continue
      }
      // Freeze all rotation and in-flight slot mutations while hovered/expanded
      if (d.expanded) continue
      d.timer -= dt
      if (d.timer <= 0) {
        // Human-golden jittered interval so both cards feel organic and never lockstep
        d.timer = d.interval * (0.82 + Math.random() * 0.42)
        const slotCandidates = []
        for (let s = 0; s < d.slots.length; s++) {
          if (s !== d.lastSlot && d.slots[s].phase === 'in' && d.slots[s].track.count >= d.slots[s].track.chars.length) {
            slotCandidates.push(s)
          }
        }
        if (slotCandidates.length) {
          const pickIdx = slotCandidates[Math.floor(Math.random() * slotCandidates.length)]
          d.lastSlot = pickIdx
          d.lastRetired = d.slots[pickIdx].text
          d.slots[pickIdx].phase = 'out'
        }
      }
      for (let s = 0; s < d.slots.length; s++) {
        const slot = d.slots[s]
        if (slot.phase === 'out') {
          if (slot.track.count > 0) {
            rewindTrack(slot.track, dtMs, 4.6)
            dirtyEmbers = true
          } else {
            slot.phase = 'wait'
            slot.pause = 0.2
          }
        } else if (slot.phase === 'wait') {
          slot.pause -= dt
          if (slot.pause <= 0) {
            const visible = new Set(d.slots.map(sl => sl.text))
            let pool = d.items.filter(item => !visible.has(item) && item !== d.lastRetired)
            if (!pool.length) pool = d.items.filter(item => !visible.has(item))
            if (!pool.length) pool = d.items
            const nextText = pool[Math.floor(Math.random() * pool.length)]
            slot.text = nextText
            slot.track = makeTrack(slot.el, nextText, {
              startDelay: 0,
              baseChar: 30,
              wordPause: 60
            })
            slot.phase = 'in'
            dirtyEmbers = true
          }
        } else if (slot.phase === 'in' && slot.track.count < slot.track.chars.length) {
          const prev = slot.track.count
          advanceTrack(slot.track, dtMs * 1.1)
          if (slot.track.count !== prev) dirtyEmbers = true
        }
      }
    }
  }

  // Subsequent loops (Loop 1+ once initial load completes): smooth halo-synced quote cycling, zero blank traps!
  if (sigProgress >= 1 && loopIndex >= 1) {
    if (quotePhase === 'hold') {
      quoteHoldElapsed += dt
      const nearBlip = curTime >= dur - 1.35 && quoteHoldElapsed >= MIN_QUOTE_HOLD
      if (nearBlip || quoteHoldElapsed >= MAX_QUOTE_HOLD) {
        quotePhase = 'out'
      }
    }
    if (quotePhase === 'out') {
      if (quoteTrack.count > 0) {
        rewindTrack(quoteTrack, dtMs, 2.1)
        dirtyEmbers = true
      } else {
        pickNextQuoteOnly()
        quotePhase = 'in'
        quoteHoldElapsed = 0
        triggerQuoteStrike()
        dirtyEmbers = true
      }
    } else if (quotePhase === 'in') {
      if (quoteTrack.count < quoteTrack.chars.length) {
        const prev = quoteTrack.count
        advanceTrack(quoteTrack, pacedDtMs)
        if (quoteTrack.count !== prev) dirtyEmbers = true
      } else {
        quotePhase = 'hold'
        quoteHoldElapsed = 0
      }
    }
  }

  if (dirtyEmbers) syncEmbers()
  if (!document.hidden) rafId = requestAnimationFrame(tick)
}

function run() {
  if (document.hidden) return
  // On mobile, stay completely idle (0 rAF, 0 video autoplay attempts) until the user taps the single play button
  if (isTouchOnly && !revealUnlocked && !mobileCharging) return
  if (video.paused) {
    video.muted = true
    video.playbackRate = cruise
    video.play().then(()=>{
      blocked = false
    }).catch(err=>{
      if (err.name !== 'AbortError') blocked = true
    })
  }
  ensureRaf()
}

// Hover/click controls only the silhouette outline; reveal runs autonomously synced to the halo blip
function hold() {
  if (!held) {
    held = true
    stage.classList.add('held')
  }
}

function release() {
  if (!held) return
  held = false
  stage.classList.remove('held')
  stage.style.cursor = ''
}

function toggle() {
  if (blocked) {
    blocked = false
    run()
    return
  }
  if (held || pinned) {
    waitForExit = stage.matches(':hover')
    pinned = false
    hovering = false
    release()
  } else {
    pinned = true
    hold()
  }
}

function hit(e) {
  const r = video.getBoundingClientRect()
  if (!r.width || !r.height) return false
  const x = (e.clientX - r.left) * W / r.width
  const y = (e.clientY - r.top) * H / r.height
  return hitCtx.isPointInPath(figurePath, x, y, 'evenodd')
}

stage.onpointermove = e=>{
  if (isTouchOnly || e.pointerType === 'touch') return
  const inside = hit(e)
  stage.style.cursor = held || blocked || inside ? 'pointer' : ''
  if (pinned || blocked) return
  if (waitForExit) {
    if (!inside) waitForExit = false
    return
  }
  if (inside === hovering) return
  hovering = inside
  if (inside) hold()
  else release()
}

stage.onpointerleave = ()=>{
  if (isTouchOnly) return
  waitForExit = false
  stage.style.cursor = ''
  if (hovering && !pinned) {
    hovering = false
    release()
  }
}

stage.onclick = e=>{
  if (isTouchOnly) return
  if (pinned || blocked) toggle()
  else if (hovering || hit(e)) {
    pinned = true
    hold()
  }
}

document.addEventListener('keydown', e=>{
  if (e.key === 'Escape') {
    if (resumeMenu && !resumeMenu.hidden) { setResumeOpen(false); return }
    if (held || pinned) toggle()
  }
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault()
    toggle()
  }
})

// Accessible borderless Resume popout (HTML / PDF / DOCX)
function setResumeOpen(open) {
  if (!resumeBtn || !resumeMenu) return
  resumeBtn.setAttribute('aria-expanded', String(open))
  if (open) {
    resumeMenu.hidden = false
    requestAnimationFrame(() => resumeMenu.classList.add('open'))
  } else {
    resumeMenu.classList.remove('open')
    setTimeout(() => { if (!resumeMenu.classList.contains('open')) resumeMenu.hidden = true }, 240)
  }
}
if (resumeBtn && resumeMenu) {
  resumeBtn.addEventListener('click', e => {
    e.stopPropagation()
    setResumeOpen(resumeMenu.hidden || !resumeMenu.classList.contains('open'))
  })
  document.addEventListener('click', e => {
    if (!e.target.closest('.resume-wrap')) setResumeOpen(false)
  })
}

// Standalone native HTML5 audio clock (zero external dependencies).
// Default: Theory of Machines · Ben Frost (2:00 lift). Hover/tap top-middle label to switch to The Beast (Sicario).
const AUDIO_TRACKS = [
  {src: 'assets/theory-of-machines.mp3', label: 'Theory of Machines · Ben Frost', start: 120},
  {src: 'assets/the-beast.mp3', label: 'The Beast · Jóhann Jóhannsson', start: 0}
]
let trackIdx = 0
let AUDIO_HOOK_SEC = AUDIO_TRACKS[trackIdx].start
const AUDIO_TARGET_VOL = 0.55
const audioEl = document.querySelector('#bg-audio')
const audioToggle = document.querySelector('.audio-toggle')
const nowPlayingEl = document.querySelector('.now-playing')
const trackMenu = document.querySelector('#track-menu')
const legendWrap = document.querySelector('.legend-wrap')
const legendTrigger = document.querySelector('.legend-trigger')
const legendPanel = document.querySelector('#legend-panel')
const audioProgress = document.querySelector('.audio-progress')
const audioProgressFill = document.querySelector('.audio-progress-fill')

function setLegendOpen(open) {
  if (!legendWrap || !legendTrigger || !legendPanel) return
  legendTrigger.setAttribute('aria-expanded', String(open))
  if (open) {
    legendPanel.hidden = false
    requestAnimationFrame(() => legendWrap.classList.add('open'))
  } else {
    legendWrap.classList.remove('open')
    setTimeout(() => { if (!legendWrap.classList.contains('open')) legendPanel.hidden = true }, 240)
  }
}
if (legendWrap && legendTrigger && legendPanel) {
  let legendEnterAt = 0
  legendWrap.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'touch') {
      legendEnterAt = performance.now()
      setLegendOpen(true)
    }
  })
  legendWrap.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'touch') setLegendOpen(false)
  })
  legendTrigger.addEventListener('click', e => {
    e.stopPropagation()
    if (legendWrap.classList.contains('open') && performance.now() - legendEnterAt < 250) return
    setLegendOpen(legendPanel.hidden || !legendWrap.classList.contains('open'))
  })
  document.addEventListener('click', e => {
    if (!e.target.closest('.legend-wrap')) setLegendOpen(false)
  })
}
if (audioEl) {
  audioEl.preload = isTouchOnly ? 'none' : 'metadata'
  audioEl.src = AUDIO_TRACKS[trackIdx].src
}
if (nowPlayingEl) nowPlayingEl.textContent = AUDIO_TRACKS[trackIdx].label

function syncAudioProgress() {
  if (!audioEl || !audioProgress || !audioProgressFill) return
  const dur = audioEl.duration
  const pct = (dur && isFinite(dur) && dur > 0) ? Math.max(0, Math.min(1, audioEl.currentTime / dur)) : 0
  audioProgressFill.style.setProperty('--audio-p', pct.toFixed(4))
  audioProgress.setAttribute('aria-valuenow', String(Math.round(pct * 100)))
}
if (audioEl) {
  audioEl.addEventListener('timeupdate', syncAudioProgress)
  audioEl.addEventListener('loadedmetadata', syncAudioProgress)
  audioEl.addEventListener('seeked', syncAudioProgress)
}
if (audioProgress && audioEl) {
  audioProgress.addEventListener('click', e => {
    e.stopPropagation()
    const r = audioProgress.getBoundingClientRect()
    if (!r.width || !audioEl.duration || !isFinite(audioEl.duration)) return
    const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    audioEl.currentTime = pct * audioEl.duration
    syncAudioProgress()
  })
}

function syncTrackMenu() {
  if (!trackMenu) return
  trackMenu.textContent = ''
  AUDIO_TRACKS.forEach((tr, i) => {
    if (i === trackIdx) return
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'track-opt'
    btn.setAttribute('role', 'menuitem')
    btn.textContent = tr.label
    btn.addEventListener('click', e => {
      e.stopPropagation()
      selectTrack(i)
      setTrackMenuOpen(false)
    })
    trackMenu.appendChild(btn)
  })
}
syncTrackMenu()

function setTrackMenuOpen(open) {
  if (!trackWrap || !trackMenu || !nowPlayingEl) return
  nowPlayingEl.setAttribute('aria-expanded', String(open))
  if (open) {
    syncTrackMenu()
    trackMenu.hidden = false
    requestAnimationFrame(() => trackWrap.classList.add('open'))
  } else {
    trackWrap.classList.remove('open')
    setTimeout(() => { if (!trackWrap.classList.contains('open')) trackMenu.hidden = true }, 260)
  }
}

function selectTrack(i) {
  if (!audioEl || i === trackIdx) return
  trackIdx = i
  const tr = AUDIO_TRACKS[trackIdx]
  AUDIO_HOOK_SEC = tr.start
  if (nowPlayingEl) nowPlayingEl.textContent = tr.label
  audioEl.src = tr.src
  audioStarted = true
  audioEl.volume = 0
  seekToHook()
  if (audioWanted && !audioMuted) {
    audioEl.muted = false
    audioEl.play().then(() => {
      setAudioUi(true)
      rampVolume(AUDIO_TARGET_VOL, 1600)
    }).catch(() => {})
  } else {
    startAudioClock()
  }
  syncTrackMenu()
}

if (trackWrap && nowPlayingEl) {
  let trackEnterAt = 0
  trackWrap.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'touch') {
      trackEnterAt = performance.now()
      setTrackMenuOpen(true)
    }
  })
  trackWrap.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'touch') setTrackMenuOpen(false)
  })
  nowPlayingEl.addEventListener('click', e => {
    e.stopPropagation()
    if (trackWrap.classList.contains('open') && performance.now() - trackEnterAt < 250) return
    setTrackMenuOpen(trackMenu.hidden || !trackWrap.classList.contains('open'))
  })
  document.addEventListener('click', e => {
    if (!e.target.closest('.track-wrap')) setTrackMenuOpen(false)
  })
}
let audioWanted = false
let audioStarted = false
let audioMuted = false
let volRampRaf = 0

function setAudioUi(playing) {
  if (audioToggle) {
    audioToggle.classList.toggle('is-on', playing)
    audioToggle.setAttribute('aria-pressed', String(playing))
    audioToggle.textContent = playing ? 'Mute' : 'Sound'
  }
  if (nowPlayingEl) {
    nowPlayingEl.classList.toggle('is-on', playing)
  }
  if (audioProgress) {
    audioProgress.classList.toggle('is-on', playing)
  }
}

let pendingSeekFn = null
function rampVolume(target, ms, done) {
  cancelAnimationFrame(volRampRaf)
  volRampRaf = 0
  if (!audioEl) return
  // On iOS/touch devices, HTMLMediaElement.volume is read-only — skip wasted rAF ramp and settle immediately
  if (isTouchOnly) {
    if (done) done()
    return
  }
  const from = audioEl.volume
  const start = performance.now()
  function step(now) {
    const t = Math.min(1, (now - start) / Math.max(1, ms))
    const ease = t * t * (3 - 2 * t)
    audioEl.volume = Math.max(0, Math.min(1, from + (target - from) * ease))
    if (t < 1) volRampRaf = requestAnimationFrame(step)
    else {
      volRampRaf = 0
      if (done) done()
    }
  }
  volRampRaf = requestAnimationFrame(step)
}

function seekToHook() {
  if (!audioEl) return
  if (pendingSeekFn) {
    audioEl.removeEventListener('loadedmetadata', pendingSeekFn)
    pendingSeekFn = null
  }
  const apply = () => {
    pendingSeekFn = null
    try { audioEl.currentTime = AUDIO_HOOK_SEC } catch {}
  }
  if (audioEl.readyState >= 1) apply()
  else {
    pendingSeekFn = apply
    audioEl.addEventListener('loadedmetadata', apply, {once: true})
  }
}

function startAudioClock() {
  if (!audioEl) return
  audioWanted = true
  audioMuted = false
  if (!audioStarted) {
    audioStarted = true
    if (!isTouchOnly) audioEl.volume = 0
    seekToHook()
  }
  audioEl.muted = false
  audioEl.play().then(() => {
    setAudioUi(true)
    rampVolume(AUDIO_TARGET_VOL, 2200)
  }).catch(() => {
    // Browser blocked autoplay before direct user interaction; reset audioStarted so next click seeks to hook cleanly
    audioWanted = false
    audioStarted = false
    setAudioUi(false)
  })
}

function toggleAudio() {
  if (!audioWanted || audioMuted) {
    startAudioClock()
  } else {
    audioMuted = true
    setAudioUi(false)
    rampVolume(0, 360, () => {
      if (audioMuted && audioEl) audioEl.pause()
    })
  }
}

if (audioEl) {
  audioEl.addEventListener('ended', () => {
    if (!audioWanted || audioMuted) return
    audioEl.currentTime = AUDIO_HOOK_SEC
    audioEl.play().catch(() => {})
  })
}

if (audioToggle) {
  audioToggle.addEventListener('click', e => {
    e.stopPropagation()
    toggleAudio()
  })
}

// First explicit click/tap on desktop starts blocked video & standalone audio once, then detaches cleanly
function unlockPlaybackOnce() {
  if (isTouchOnly) return
  document.removeEventListener('pointerdown', unlockPlaybackOnce)
  if (video.paused) {
    blocked = false
    video.muted = true
    video.playbackRate = cruise
    video.play().catch(() => {})
  }
  if (!audioStarted && !audioMuted) startAudioClock()
}
if (!isTouchOnly) document.addEventListener('pointerdown', unlockPlaybackOnce)

// Unified visibilitychange handler: cancels active rAF/ramps on hide and resumes cleanly on return
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(rafId)
    rafId = 0
    cancelAnimationFrame(volRampRaf)
    volRampRaf = 0
    video.pause()
    if (audioEl && audioWanted && !audioMuted) audioEl.pause()
  } else {
    run()
    if (audioEl && audioWanted && !audioMuted) audioEl.play().catch(() => {})
  }
})

video.muted = true
video.playbackRate = cruise
video.addEventListener('loadeddata', ()=>{
  video.playbackRate = cruise
  run()
})
video.addEventListener('play', ()=>{
  video.playbackRate = cruise
})
video.addEventListener('canplay', run)
video.addEventListener('error', ()=>document.querySelector('#error').textContent = 'The film could not load.')
if (video.error) document.querySelector('#error').textContent = 'The film could not load.'
run()
