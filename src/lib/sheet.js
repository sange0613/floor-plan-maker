export function composeSheet(canvas, engine, scale, sheet = {}) {
  const longEdge = Math.max(canvas.width, canvas.height)
  const ratio = scale > 2 ? scale / longEdge : scale
  const width = Math.max(1, Math.round(canvas.width * ratio))
  const height = Math.max(1, Math.round(canvas.height * ratio))
  const colors = sheet.legend ? [...new Set(engine.layerOrder.map(id => engine.materialState.materials[id])
    .filter(layer => layer?.visible && layer.opacity > 0).map(layer => layer.color))] : []
  const footer = sheet.title || sheet.scale || sheet.north || colors.length
  const output = document.createElement('canvas')
  output.width = width
  output.height = height + (footer ? Math.ceil(width * (.09 + .04 * Math.ceil(colors.length / 6))) : 0)
  const ctx = output.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, width, height)
  if (!footer) return output
  ctx.translate(0, height)
  ctx.scale(width / 1000, width / 1000)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 1000, 100 + colors.length * 40)
  ctx.fillStyle = '#222'
  ctx.fillRect(32, 2, 936, 1)
  ctx.font = '600 24px sans-serif'
  ctx.fillText(sheet.title || '', 32, 54, 560)
  ctx.font = '16px sans-serif'
  ctx.fillText(sheet.scale || '', 640, 52, 230)
  if (sheet.north) {
    ctx.save()
    ctx.translate(934, 45)
    ctx.rotate(Number(sheet.angle || 0) * Math.PI / 180)
    ctx.textAlign = 'center'
    ctx.fillText('N', 0, -18)
    ctx.fill(new Path2D('M0 -14 L10 20 L0 14 L-10 20Z'))
    ctx.restore()
  }
  colors.forEach((color, i) => {
    const x = 32 + i % 6 * 157
    const y = 80 + Math.floor(i / 6) * 40
    ctx.fillStyle = color
    ctx.fillRect(x, y, 30, 22)
    ctx.strokeRect(x, y, 30, 22)
    ctx.fillStyle = '#222'
    ctx.fillText(sheet.labels?.[color] || color, x + 38, y + 17, 110)
  })
  return output
}
