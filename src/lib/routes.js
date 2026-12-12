export function transformRoutes(routes = [], transform) {
  return routes.map(route => ({ ...route, start: transform(route.start), end: transform(route.end), via: (route.via || []).map(transform) }))
}

export function readRoutes(value) {
  const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
  if (!Array.isArray(value)) return []
  return value.filter(route => route && point(route.start) && point(route.end)).map(route => ({
    start: route.start, end: route.end,
    via: Array.isArray(route.via) ? route.via.filter(point) : [],
    color: /^#[0-9a-f]{6}$/i.test(route.color) ? route.color : '#303030',
    style: ['solid', 'both'].includes(route.style) ? route.style : 'dash',
    gap: Math.max(1, Math.min(150, Number(route.gap) || route.width * 2 || 6)),
    head: Math.max(1, Math.min(300, Number(route.head) || route.width * 4 || 12)),
    radius: Math.max(0, Math.min(500, Number(route.radius) || 0)),
    bend: Number.isFinite(route.bend) ? Math.max(-1, Math.min(1, route.bend)) : 0,
    width: Number.isFinite(route.width) ? Math.max(1, Math.min(50, route.width)) : 3,
  }))
}

export function routePoints(route) {
  return [route.start, ...(route.via || []), route.end]
}

function routePath(route) {
  const points = routePoints(route)
  const line = new Path2D()
  const arrow = new Path2D()
  line.moveTo(...route.start)
  let first = points[1]
  let last = points.at(-2)
  if (points.length === 2) {
    const [x, y] = route.start
    const [ex, ey] = route.end
    first = last = [(x + ex - (ey - y) * route.bend) / 2, (y + ey + (ex - x) * route.bend) / 2]
    line.quadraticCurveTo(...first, ex, ey)
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i]
      const toward = ([px, py]) => {
        const t = Math.min(.5, route.radius / (Math.hypot(px - x, py - y) || 1))
        return [x + (px - x) * t, y + (py - y) * t]
      }
      line.lineTo(...toward(points[i - 1]))
      line.quadraticCurveTo(x, y, ...toward(points[i + 1]))
    }
    line.lineTo(...route.end)
  }
  const tip = ([x, y], [px, py]) => {
    const angle = Math.atan2(y - py, x - px)
    const head = Math.min(route.head ?? route.width * 4, Math.hypot(x - px, y - py) * .9)
    arrow.moveTo(x - head * Math.cos(angle - Math.PI / 6), y - head * Math.sin(angle - Math.PI / 6))
    arrow.lineTo(x, y)
    arrow.lineTo(x - head * Math.cos(angle + Math.PI / 6), y - head * Math.sin(angle + Math.PI / 6))
  }
  tip(route.end, last)
  if (route.style === 'both') tip(route.start, first)
  return { line, arrow }
}

export function hitRoute(ctx, routes, x, y, tolerance) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const index = routes.findLastIndex(route => {
    const { line, arrow } = routePath(route)
    ctx.lineWidth = route.width + 2 * tolerance
    return ctx.isPointInStroke(line, x, y) || ctx.isPointInStroke(arrow, x, y)
  })
  ctx.restore()
  return index
}

export function drawRoutes(ctx, routes = [], highlighted = -1) {
  ctx.save()
  ctx.strokeStyle = '#303030'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [index, route] of routes.entries()) {
    const { width } = route
    const { line, arrow } = routePath(route)
    ctx.strokeStyle = index === highlighted ? '#1371ab' : route.color || '#303030'
    ctx.lineWidth = width
    ctx.setLineDash(route.style === 'solid' ? [] : [width * 3, route.gap ?? width * 2])
    ctx.stroke(line)
    ctx.setLineDash([])
    ctx.stroke(arrow)
  }
  ctx.restore()
}
