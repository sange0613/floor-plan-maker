import { useState } from 'react'
import { Check, Palette } from 'lucide-react'
import WorkbenchPopover from './WorkbenchPopover'

export const COLOR_PRESETS = [
  { id: 'oak', group: '建筑配色', name: '原木奶油', colors: ['#74563E','#AE855F','#CDB08F','#E3D4BD','#F8F1E5'] },
  { id: 'wabi', group: '建筑配色', name: '侘寂灰棕', colors: ['#514943','#837367','#A39483','#C5BBAF','#E8E1D9'] },
  { id: 'ink', group: '建筑配色', name: '东方水墨', colors: ['#202C2A','#50645D','#879B90','#B8C9BC','#EFF0E6'] },
  { id: 'steel', group: '建筑配色', name: '建筑冷灰', colors: ['#263443','#52687B','#879AA9','#B7C5CE','#E7EDF0'] },
  { id: 'red', group: '建筑配色', name: '红黑构成', colors: ['#1D1B1B','#A32725','#DC493A','#BDB6AE','#F7F4EF'] },
  { id: 'bauhaus-classic', group: '包豪斯配色', name: '经典原色', colors: ['#D94B3D', '#F2C94C', '#2F5D8C', '#E8E1D4', '#1E1E1C'] },
  { id: 'bauhaus-kandinsky', group: '包豪斯配色', name: '康定斯基', colors: ['#D83A2E', '#F2B705', '#2364AA', '#F1E6CF', '#20201E'] },
  { id: 'bauhaus-dessau', group: '包豪斯配色', name: '德绍建筑', colors: ['#C84335', '#DDAE32', '#315D80', '#B8B6AC', '#272727'] },
  { id: 'bauhaus-geometry', group: '包豪斯配色', name: '现代几何', colors: ['#E4572E', '#F3A712', '#29335C', '#669BBC', '#F6F1E9'] },
  { id: 'bauhaus-print', group: '包豪斯配色', name: '复古印刷', colors: ['#B83A2D', '#D9A928', '#305C7A', '#D8C9B6', '#403A35'] },
  { id: 'morandi-mist', group: '莫兰迪配色', name: '雾感莫兰迪', colors: ['#A8A29E', '#C9B7AD', '#A9B7AA', '#9AAAB8', '#B7A9BE'] },
  { id: 'morandi-warm', group: '莫兰迪配色', name: '暖陶莫兰迪', colors: ['#B98272', '#D2A58F', '#CDBB9D', '#A9A486', '#806C68'] },
  { id: 'morandi-blue', group: '莫兰迪配色', name: '岩蓝莫兰迪', colors: ['#738A99', '#9FB0B8', '#AAB3A2', '#C5B8AF', '#77747D'] },
  { id: 'morandi-forest', group: '莫兰迪配色', name: '森林莫兰迪', colors: ['#71867A', '#94A28A', '#B2AE91', '#9A8374', '#D0C6B8'] },
  { id: 'neutral-gray', group: '基础配色', name: '黑白灰', colors: ['#FFFFFF', '#D9D9D6', '#9B9B97', '#555854', '#1F2221'] },
]

const PRESET_GROUPS = [...new Set(COLOR_PRESETS.map((preset) => preset.group))]
const GRAYS = [
  ['黑', '#000000'], ['深灰', '#333333'], ['中深灰', '#555555'], ['中灰', '#888888'],
  ['中浅灰', '#AAAAAA'], ['浅灰', '#DDDDDD'], ['白', '#FFFFFF'],
]

export default function FillColorPresets({ color, onChange, open, onOpenChange, onApply, recent }) {
  const [selectedPresetId, setSelectedPresetId] = useState('neutral-gray')
  const selectedPreset = COLOR_PRESETS.find((preset) => preset.id === selectedPresetId) || COLOR_PRESETS[0]

  return (
    <div className={`palette-rail-control ${open ? 'open' : ''}`}>
      <div className="quick-gray-swatches" role="group" aria-label="快捷黑白灰">
        {GRAYS.map(([name, value]) => <button type="button" key={value} style={{ background: value, color: Number.parseInt(value.slice(1, 3), 16) > 150 ? '#303030' : '#fff' }}
          aria-label={`选择${name} ${value}`} aria-pressed={color.toUpperCase() === value} title={`${name} ${value}`} onClick={() => onChange(value)}>
          <span>{name}</span>{color.toUpperCase() === value ? <Check size={12} /> : null}
        </button>)}
      </div>
      <WorkbenchPopover label="更多配色" open={open} onToggle={() => onOpenChange(!open)} onClose={() => onOpenChange(false)} triggerClass="palette-trigger" panelClass="workbench-palette"
        trigger={<><Palette size={19} strokeWidth={1.7} /><span>更多配色</span><i style={{ background: color }} aria-hidden="true" /></>}>
          {recent.length > 0 && <div className="recent-colors">最近使用
            {recent.map(hex => <button type="button" key={hex} title={hex} aria-label={`最近使用 ${hex}`} style={{ background: hex }} onClick={() => onChange(hex)} />)}
          </div>}
          <select aria-label="选择配色方案" value={selectedPresetId} onChange={(event) => setSelectedPresetId(event.target.value)}>
            {PRESET_GROUPS.map((group) => (
              <optgroup label={group} key={group}>
                {COLOR_PRESETS.filter((preset) => preset.group === group).map((preset) => <option value={preset.id} key={preset.id}>{preset.name}</option>)}
              </optgroup>
            ))}
          </select>
          <div className="vertical-preset-swatches" aria-label={`${selectedPreset.name}的5个颜色`}>
          {selectedPreset.colors.map((presetColor) => {
            const active = color.toUpperCase() === presetColor
            return (
              <button
                type="button"
                className={`vertical-preset-swatch ${active ? 'active' : ''}`}
                style={{ background: presetColor }}
                key={presetColor}
                onClick={() => { onChange(presetColor); onOpenChange(false) }}
                aria-pressed={active}
                aria-label={`选择${selectedPreset.name}颜色 ${presetColor}`}
                title={presetColor}
              ><span>{presetColor}</span>
                {active ? <Check size={13} color={['#FFFFFF', '#F6F1E9', '#F1E6CF', '#E8E1D4'].includes(presetColor) ? '#272a2c' : '#fff'} strokeWidth={2.2} /> : null}
              </button>
            )
          })}
          </div>
          <button type="button" className="full-button" onClick={() => onApply(selectedPreset.colors)}>整页换色</button>
      </WorkbenchPopover>
    </div>
  )
}
