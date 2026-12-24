// Draw the three words as overlapping groups of tapered ink fragments.
function createSignature(s) {
  const ns = s.namespaceURI,
    rnd = Math.random,
    vary = (a) => 1 + a * (rnd() * 2 - 1)
  const strokes = [
    'M4 79 C8 42 95 -8 68 33 L24 112',
    'M120 6 Q86 44 43 67 C65 60 66 132 173 103',
    'M68 86 C102 69 86 63 75 78 Q57 105 98 78 Q107 68 102 78 C88 115 125 71 118 68 Q112 79 134 73 Q111 108 150 74 L139 94 Q175 54 164 78 Q144 110 193 76',
    'M139 60 l4 -6',
    'M166 51 C196 14 244 44 323 12',
    'M245 28 Q215 65 199 110',
    'M257 76 C254 60 213 107 238 92 L258 73 Q236 111 275 74 L264 94 Q300 54 288 80 Q269 108 319 73',
    'M238 62 L252 52 L259 61',
    'M319 65 C367 58 402 -10 372 20 C355 37 348 95 308 102 C340 80 384 138 458 78',
    'M357 86 C392 69 376 62 364 78 Q345 111 413 69',
    'M365 61 L378 51 L385 60',
  ]
  const seq = []
  // Sample at unit arc length and vary nib width with direction and pressure.
  for (const [j, d] of strokes.entries()) {
    let p = document.createElementNS(ns, 'path')
    p.setAttribute('d', d)
    let l = p.getTotalLength()
    let side = [[], []],
      coords = [],
      pressure = vary(0.07),
      phase = rnd() * 6.28
    for (let i = 0; i <= Math.ceil(l); i++) {
      let a = p.getPointAtLength(i),
        b = p.getPointAtLength(i + 0.7),
        t = Math.atan2(b.y - a.y, b.x - a.x),
        w =
          (0.62 +
            3.6 * Math.max(0, Math.sin(t)) +
            0.55 * Math.abs(Math.sin(t))) *
          (0.19 +
            0.81 * Math.pow(Math.sin(Math.PI * Math.min(1, i / l)), 0.32)) *
          0.83
      if (j === 4) w *= 2
      if (j === 3 || j === 7 || j === 10) w *= 0.77
      const sinT = Math.sin(t),
        cosT = Math.cos(t),
        baseR =
          w *
          pressure *
          (1 + 0.075 * Math.sin(i * 0.061 + phase)) *
          (1 + Math.sin(i * 43 + j) * 0.055)
      const x0 = a.x + baseR * sinT,
        y0 = a.y - baseR * cosT,
        x1 = a.x - baseR * sinT,
        y1 = a.y + baseR * cosT
      side[0].push(x0.toFixed(2) + ',' + y0.toFixed(2))
      side[1].push(x1.toFixed(2) + ',' + y1.toFixed(2))
      coords.push(Math.hypot(x0 - x1, y0 - y1))
    }
    let q = document.createElementNS(ns, 'path')
    seq.push({ q, side, coords, l })
  }

  const pieces = [],
    order = rnd() < 0.65 ? [0, 1, 2] : [0, 2, 1],
    delay = [0, 0.064 * vary(0.14), 0.104 * vary(0.14)]
  for (let [j, { q, side, coords, l }] of seq.entries()) {
    let g = j < 4 ? 0 : j < 8 ? 1 : 2,
      accent = [3, 7, 10].includes(j),
      N = Math.max(1, Math.round(l / (29 * vary(0.19)))),
      end = side[0].length - 1,
      lo = 0
    q.setAttribute(
      'd',
      'M' + side[0].concat(side[1].slice().reverse()).join(' ') + 'Z',
    )
    for (let k = 0; k < N; k++) {
      let hi =
          k === N - 1
            ? end
            : Math.round((end * (k + 1 + (rnd() - 0.5) * 0.52)) / N),
        path = q.cloneNode(false)
      path.removeAttribute('d')
      s.append(path)
      let mass = 0
      for (let z = lo; z < hi; z++) {
        mass += 1 + 0.16 * coords[z]
      }
      let score = accent
        ? 0.76 + 0.24 * rnd()
        : 0.73 * rnd() +
          (0.17 * (k + 0.5)) / N +
          0.1 * (j === 0 || j === 4 || j === 8 ? 0 : 1)
      pieces.push({
        lo,
        hi,
        side,
        path,
        mass,
        score,
        g,
        lastN: -1,
        reverse: rnd() < 0.34,
        span: (0.084 + 0.0026 * (hi - lo)) * vary(0.06),
        bend: (rnd() - 0.5) * 0.16,
      })
      lo = hi
    }
  }
  for (let g = 0; g < 3; g++) {
    let list = pieces
        .filter((p) => p.g === g)
        .sort((a, b) => a.score - b.score),
      sum = list.reduce((a, p) => a + p.mass, 0),
      pos = 0
    for (let p of list) {
      p.rank = delay[order[g]] + (pos / sum) * (1 - delay[order[g]])
      pos += p.mass
    }
  }
  // Distribute starts by ink coverage to keep the visible pace even.
  pieces.sort((a, b) => a.rank - b.rank)
  let total = pieces.reduce((a, p) => a + p.mass, 0),
    used = 0
  for (let p of pieces) {
    p.at = (0.83 * used) / total
    used += p.mass
  }
  let scale = Math.max(...pieces.map((p) => p.at + p.span))
  for (let p of pieces) {
    p.at /= scale
    p.span /= scale
  }

  return function renderSignature(u) {
    if (u >= 1) {
      s.replaceChildren(
        ...seq.map(({ q }) => {
          q.style.opacity = 1
          return q
        }),
      )
      return
    }
    // Bridge gaps with the full brush shape during the final 35%.
    if (u > 0.65)
      for (const { q } of seq) {
        if (!q.parentNode) s.prepend(q)
        q.style.opacity = 0.22 * ((u - 0.65) / 0.35) ** 2
      }
    for (let p of pieces) {
      if (p.done || u < p.at) continue
      let t = Math.min(1, (u - p.at) / p.span),
        r = t + p.bend * Math.sin(Math.PI * t),
        n = Math.ceil((p.hi - p.lo) * r)
      if (n !== p.lastN) {
        p.lastN = n
        let a = p.reverse ? p.hi - n : p.lo,
          b = p.reverse ? p.hi : p.lo + n,
          s0 = p.side[0],
          s1 = p.side[1],
          d = 'M' + s0[a]
        for (let i = a + 1; i <= b; i++) d += ' ' + s0[i]
        for (let i = b; i >= a; i--) d += ' ' + s1[i]
        p.path.setAttribute('d', d + 'Z')
      }
      p.path.style.opacity = Math.min(1, t * 3.2)
      p.done = t >= 1
    }
  }
}
