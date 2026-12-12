import MaterialInteraction from './MaterialInteraction'

export default function RouteStyle({ route, index, editor }) {
  const update = patch => editor.current.styleRoute(index, patch)
  const ranges = [
    ['width', '线宽', 50], ['gap', '间距', 150], ['head', '箭头大小', 300],
  ]
  if (route.via?.length) ranges.push(['radius', '圆角半径', 500])
  return <MaterialInteraction onStart={mode => editor.current.beginMaterialInteraction(mode)} onEnd={() => editor.current.endMaterialInteraction()}>
    <div className="route-style">
      <label>颜色<input type="color" value={route.color} onChange={e => update({ color: e.target.value })} /></label>
      <select aria-label="动线线型" value={route.style} onChange={e => update({ style: e.target.value })}>
        <option value="dash">虚线</option><option value="solid">实线</option><option value="both">双向箭头</option>
      </select>
      {ranges.map(([key, name, max]) => <label key={key}>{name}
        <input type="range" min={key === 'radius' ? 0 : 1} max={max} value={route[key]} onChange={e => update({ [key]: Number(e.target.value) })} />
        <output>{Math.round(route[key])}</output>
      </label>)}
    </div>
  </MaterialInteraction>
}
