import MaterialThumbnail from './MaterialThumbnail'
import FillColorInput from './FillColorInput'
import { materialName } from '../lib/materials'

export default function MaterialProperties({ material, selection, scope, onScopeChange, onChange, onRemoveTexture, onUse, onDelete }) {
  const textured = material.type !== 'solid'
  const region = selection?.seed != null
  return <div className="material-properties">
    <div className="property-context"><span className="context-dot" />{selection ? region ? '已选区域' : '已选材质图层' : '下一次填充'}</div>
    {textured && <div className="current-material"><MaterialThumbnail material={material} /><strong>{materialName(material)}</strong></div>}
    {selection ? <>
      <label className="material-field">材质范围<select aria-label="材质修改范围" value={region ? scope : 'material'} onChange={event => onScopeChange(event.target.value)} disabled={!region}>
        <option value="region">仅此区域</option><option value="material">同材质全部区域</option>
      </select></label>
    </> : null}
    <FillColorInput color={material.color} onChange={color => onChange({ color })} />
    <label className="field-label" htmlFor="fill-opacity">填充不透明度<output>{material.opacity}%</output></label>
    <input id="fill-opacity" className="slider" type="range" min="0" max="100" value={material.opacity} onChange={event => onChange({ opacity: Number(event.target.value) })} />
    {textured ? <div className="texture-fields">
      <label className="material-field">纹理大小<span className="value-unit"><input aria-label="纹理大小" type="number" min="8" max="240" value={material.size} onChange={event => onChange({ size: Number(event.target.value) })} />px</span></label>
      <input aria-label="纹理大小滑块" className="slider" type="range" min="8" max="240" value={material.size} onChange={event => onChange({ size: Number(event.target.value) })} />
      <label className="material-field">纹理方向<span className="value-unit"><input aria-label="纹理角度" type="number" min="0" max="359" value={material.angle} onChange={event => onChange({ angle: Number(event.target.value) })} />°</span></label>
      <div className="angle-presets">{[0, 45, 90, 135].map(angle => <button type="button" key={angle} aria-pressed={material.angle === angle} onClick={() => onChange({ angle })}>{angle}°</button>)}</div>
      <label className="material-field">纹理颜色<input type="color" value={material.inkColor} aria-label="纹理颜色" onChange={event => onChange({ inkColor: event.target.value.toUpperCase() })} /></label>
      <label className="field-label" htmlFor="texture-opacity">纹理透明度<output>{material.textureOpacity}%</output></label>
      <input id="texture-opacity" className="slider" type="range" min="0" max="100" value={material.textureOpacity} onChange={event => onChange({ textureOpacity: Number(event.target.value) })} />
      <button className="full-button" type="button" onClick={onRemoveTexture}>移除纹理，保留底色</button>
    </div> : null}
    {selection ? <div className="material-selection-actions"><button className="full-button" type="button" onClick={onUse}>用此材质继续填充</button><button className="text-danger" type="button" onClick={onDelete}>{region && scope === 'region' ? '删除此区域填充' : '删除此材质图层'}</button></div> : null}
  </div>
}
