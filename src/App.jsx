import { useEffect, useRef, useState } from 'react'
import {
  Pencil, Route, Maximize, ChevronLeft, ChevronRight, Crop, Download, Eye, EyeOff, FileText, FolderOpen, History as HistoryIcon,
  LocateFixed, MousePointer2, PaintBucket, Redo2, RotateCcw, RotateCw, Save, ScanLine, Trash2,
  Undo2, Upload, ZoomIn, ZoomOut, Layers, Settings2, X, SlidersHorizontal, MoreHorizontal,
} from 'lucide-react'
import EditorCanvas from './components/EditorCanvas'
import { get, set } from 'idb-keyval'
import { useWorkspace } from './components/useWorkspace'
import RouteStyle from './components/RouteStyle'
import AppearanceSettings from './components/AppearanceSettings'
import FillColorPresets from './components/FillColorPresets'
import FillShadowSettings, { DEFAULT_FILL_SHADOW } from './components/FillShadowSettings'
import WorkbenchPopover from './components/WorkbenchPopover'
import InspectorSection from './components/InspectorSection'
import { normalizeMaterial, quickFillMaterial } from './lib/materials'
import MaterialProperties from './components/MaterialProperties'
import MaterialLayers from './components/MaterialLayers'
import MaterialInteraction from './components/MaterialInteraction'

const loadImage = (url) => new Promise((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = reject
  image.src = url
})
const readDataUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

const renderPdfPage = async (pdf, pageNumber) => {
  const page = await pdf.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const targetWidth = 1800
  const maxHeight = 2600
  const renderScale = Math.min(targetWidth / base.width, maxHeight / base.height)
  const viewport = page.getViewport({ scale: renderScale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
  return canvas
}

const loadPdfDocument = async (data) => {
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  return pdfjsLib.getDocument({ data }).promise
}

const imageToDataUrl = (image) => {
  if (!image) return null
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth || image.width
  canvas.height = image.naturalHeight || image.height
  canvas.getContext('2d').drawImage(image, 0, 0)
  return canvas.toDataURL('image/png')
}

const MIN_ZOOM = 10
const MAX_ZOOM = 400
const ZOOM_STEP = 10
const noop = () => {}

export default function App() {
  const [brandName, setBrandName] = useState(() => { try { return localStorage.getItem('floor-plan-custom-name') || '' } catch { return '' } })
  const [editingBrand, setEditingBrand] = useState(false)
  const [brandDraft, setBrandDraft] = useState('')
  const [source, setSource] = useState(null)
  const [documentName, setDocumentName] = useState('住宅平面图 · 示例')
  const [tool, setTool] = useState('bucket')
  const [multiRoute, setMultiRoute] = useState(false)
  const [editNodes, setEditNodes] = useState(false)
  const [recent, setRecent] = useState([])
  const [sheet, setSheet] = useState({})
  const [draft, setDraft] = useState(null)
  const hasEdited = useRef(false)
  const replaceTargets = useRef(null)
  const [batch, setBatch] = useState(0)
  const batchRef = useRef(null)
  const movingRoute = tool === 'route-move'
  const routeToolActive = tool === 'route' || movingRoute
  const [routeLayer, setRouteLayer] = useState({ routes: [], visible: true })
  const [routeIndex, setRouteIndex] = useState(-1)
  const [snapRoute, setSnapRoute] = useState(false)
  const selectedRouteIndex = routeLayer.routes[routeIndex] ? routeIndex : routeLayer.routes.length - 1
  const selectedRoute = routeLayer.routes[selectedRouteIndex]
  const [activeMaterial, setActiveMaterial] = useState(() => normalizeMaterial({ color: '#888888' }))
  const [autoShadow, setAutoShadow] = useState(true)
  const [shadowScope, setShadowScope] = useState('color')
  const [openPopover, setOpenPopover] = useState(null)
  const [selection, setSelection] = useState(null)
  const [scope, setScope] = useState('region')
  const [inspectorTab, setInspectorTab] = useState('properties')
  const [settingsPanel, setSettingsPanel] = useState(null)
  const [inspectorOpen, setInspectorOpen] = useState(() => window.matchMedia('(min-width: 761px)').matches)
  const [lineColor, setLineColor] = useState('#1A1A1A')
  const [lineOpacity, setLineOpacity] = useState(100)
  const [linePosition, setLinePosition] = useState('top')
  const [sensitivity, setSensitivity] = useState(54)
  const [gapSize, setGapSize] = useState(1)
  const [hoverPreview, setHoverPreview] = useState(true)
  const [regionCount, setRegionCount] = useState(0)
  const [background, setBackground] = useState(null)
  const [backgroundName, setBackgroundName] = useState('')
  const [backgroundOpacity, setBackgroundOpacity] = useState(100)
  const [fillLayers, setFillLayers] = useState([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(true)
  const [zoom, setZoom] = useState(100)
  const [autoFit, setAutoFit] = useState(true)
  const [pdfDocument, setPdfDocument] = useState(null)
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [cropRequest, setCropRequest] = useState(null)
  const [activeRatio, setActiveRatio] = useState('free')
  const [historyEntries, setHistoryEntries] = useState([])
  const [currentHistoryId, setCurrentHistoryId] = useState(null)
  const [exportScale, setExportScale] = useState(1)
  const [exportTransparent, setExportTransparent] = useState(false)
  const lineInputRef = useRef(null)
  const projectInputRef = useRef(null)
  const editorRef = useRef(null)
  const workspaceRef = useRef(null)
  const [focusMode, setFocusMode] = useWorkspace(workspaceRef, setZoom, setAutoFit, settingsPanel)
  const cropBarRef = useRef(null)
  const pageProjectsRef = useRef({})
  const pdfDataRef = useRef(null)

  const saveBrandName = () => {
    const name = brandDraft.trim().slice(0, 24)
    setBrandName(name)
    try { if (name) localStorage.setItem('floor-plan-custom-name', name); else localStorage.removeItem('floor-plan-custom-name') } catch { /* The name still works for this session. */ }
    setEditingBrand(false)
  }

  // Closing a popover unmounts its focused inputs without necessarily firing
  // blur. Commit the current edit before the next interaction can start.
  useEffect(() => {
    if (openPopover !== 'shadow') return undefined
    return () => editorRef.current?.endMaterialInteraction()
  }, [openPopover])

  const chooseMaterial = (input) => {
    const value = normalizeMaterial(input)
    setActiveMaterial(value)
    setTool('bucket')
    setCropRequest(null)
    setOpenPopover(null)
    setSelection(null)
    editorRef.current?.clearSelection()
    setInspectorTab('properties')
  }
  const chooseFillColor = color => chooseMaterial({ ...activeMaterial, color, shadow: null })
  const selectedMaterial = fillLayers.find(layer => layer.id === selection?.materialId)
  const shownMaterial = selectedMaterial || activeMaterial
  const editSelectedMaterial = patch => {
    if (selectedMaterial) editorRef.current?.updateMaterial(selectedMaterial.id, patch, { scope: selection?.seed == null ? 'material' : scope, seed: selection?.seed })
    else setActiveMaterial(current => normalizeMaterial({ ...current, ...patch }))
  }
  const quickColor = selectedMaterial?.color || activeMaterial.color
  const colors = [...new Set(fillLayers.map(layer => layer.color))]
  const changePalette = palette => {
    const brightness = hex => parseInt(hex.slice(1,3),16)*.3 + parseInt(hex.slice(3,5),16)*.59 + parseInt(hex.slice(5),16)*.11
    const order = (a,b) => brightness(a) - brightness(b)
    const sorted = [...palette].sort(order)
    const mapping = new Map([...colors].sort(order).map((color, index) => {
      const fraction = colors.length === 1 ? .5 : index / (colors.length - 1)
      return [color, sorted[Math.round(fraction * (sorted.length - 1))]]
    }))
    editorRef.current.changeLayers(layer => ({ color: mapping.get(layer.color) }), '整页换色')
    setOpenPopover(null)
  }
  const effectiveShadowScope = selectedMaterial ? shadowScope : 'color'
  const fillMaterial = quickFillMaterial(activeMaterial, autoShadow, fillLayers, DEFAULT_FILL_SHADOW)
  const sameColorLayers = fillLayers.filter(layer => layer.color === quickColor)
  const sameColorShadow = sameColorLayers.find(layer => layer.shadow)?.shadow || (activeMaterial.color === quickColor ? activeMaterial.shadow : null) || DEFAULT_FILL_SHADOW
  const panelShadow = effectiveShadowScope === 'color' && sameColorLayers.length
    ? sameColorLayers.find(layer => layer.shadow)?.shadow || null
    : selectedMaterial ? selectedMaterial.shadow : fillMaterial.shadow
  const colorShadowOn = sameColorLayers.length ? sameColorLayers.every(layer => layer.shadow && layer.shadow.enabled !== false) : autoShadow
  const editShadow = shadow => {
    if (effectiveShadowScope === 'color') {
      editorRef.current?.setColorShadows(quickColor, shadow)
      if (activeMaterial.color === quickColor) setActiveMaterial(current => normalizeMaterial({ ...current, shadow }))
    } else editSelectedMaterial({ shadow })
  }
  const toggleColorShadow = () => {
    const shadow = { ...sameColorShadow, enabled: !colorShadowOn }
    editorRef.current?.setColorShadows(quickColor, shadow)
    if (activeMaterial.color === quickColor) setActiveMaterial(current => normalizeMaterial({ ...current, shadow }))
    if (!sameColorLayers.length) setAutoShadow(!colorShadowOn)
  }
  const selectLayer = layer => {
    editorRef.current?.clearSelection()
    setSelection({ materialId: layer.id, seed: null })
    setScope('material')
    setInspectorTab('properties')
    setTool('select')
    setInspectorOpen(true)
  }
  useEffect(() => {
    const close = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || batch) return
      if (settingsPanel) setSettingsPanel(null)
      else if (tool !== 'bucket') {
        setCropRequest(null)
        setTool('bucket')
      } else setInspectorOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [settingsPanel, tool, batch])

  useEffect(() => {
    loadImage(`${import.meta.env.BASE_URL}assets/sample-plan.svg`).then(setSource)
  }, [])

  useEffect(() => {
    if (!message) return undefined
    const timer = window.setTimeout(() => setMessage(''), 2800)
    return () => window.clearTimeout(timer)
  }, [message])

  const importLineArt = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pdfData = await readDataUrl(file)
        const data = await file.arrayBuffer()
        const pdf = await loadPdfDocument(data)
        const firstPage = await renderPdfPage(pdf, 1)
        pageProjectsRef.current = {}
        pdfDataRef.current = pdfData
        setPdfDocument(pdf)
        setPage(1)
        setPageCount(pdf.numPages)
        setSource(firstPage)
      } else {
        pageProjectsRef.current = {}
        pdfDataRef.current = null
        setPdfDocument(null)
        setPage(1)
        setPageCount(1)
        const url = URL.createObjectURL(file)
        setSource(await loadImage(url))
        URL.revokeObjectURL(url)
      }
      setDocumentName(file.name)
      setDraft(null)
      setSheet({})
      setAutoFit(true)
      setMessage('')



      setTool('bucket')
    } catch (error) {
      console.error(error)
      setBusy(false)
      setMessage('文件读取失败，请尝试 PDF、PNG 或 JPG')
    }
    event.target.value = ''
  }

  const changePage = async (nextPage) => {
    if (!pdfDocument || busy || nextPage === page || nextPage < 1 || nextPage > pageCount) return
    setBusy(true)
    try {
      const current = editorRef.current?.exportProjectData()
      if (!current) throw new Error('当前页面尚未准备好')
      const saved = pageProjectsRef.current[nextPage]
      if (saved) {
        await editorRef.current.importProjectData(saved, { sensitivity, gapSize })
      } else {
        const nextSource = await renderPdfPage(pdfDocument, nextPage)
        setSource(nextSource)
      }
      pageProjectsRef.current[page] = current
      setPage(nextPage)
      setAutoFit(true)
      setTool('bucket')
      setCropRequest(null)
      setSelection(null)
      setMessage(`第 ${nextPage} / ${pageCount} 页${saved ? ' · 已恢复填色' : ' · 正在识别区域'}`)
    } catch (error) {
      console.error(error)
      setBusy(false)
      setMessage('页面切换失败，当前页面未更改，请重试')
    }
  }

  const importBackground = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    const image = await loadImage(url)
    setBackground(image)
    setBackgroundName(file.name)
    setMessage('背景图片已更换')
    URL.revokeObjectURL(url)
    event.target.value = ''
  }

  const applyBackgroundPreset = async (preset) => {
    try {
      let image
      if (preset.color) {
        const canvas = document.createElement('canvas')
        canvas.width = 8
        canvas.height = 8
        const context = canvas.getContext('2d')
        context.fillStyle = preset.color
        context.fillRect(0, 0, canvas.width, canvas.height)
        image = await loadImage(canvas.toDataURL('image/png'))
      } else {
        image = await loadImage(preset.src)
      }
      setBackground(image)
      setBackgroundName(preset.name)
      setMessage(`背景已切换为「${preset.name}」`)
    } catch (error) {
      console.error(error)
      setMessage('预设背景加载失败，请稍后重试')
    }
  }

  const exportOptions = { scale: exportScale, transparent: exportTransparent, sheet }
  const exportAll = async () => {
    if (batch || busy || !pdfDocument) return
    setBatch(1)
    try {
      const { zipSync } = await import('fflate')
      const files = {}
      for (let number = 1; number <= pageCount; number++) {
        setBatch(number)
        await new Promise(resolve => requestAnimationFrame(resolve))
        let target = editorRef.current
        if (number !== page) {
          target = batchRef.current
          let data = pageProjectsRef.current[number]
          if (!data) {
            const original = await renderPdfPage(pdfDocument, number)
            const blank = document.createElement('canvas')
            data = { width: original.width, height: original.height, source: original.toDataURL(), fill: blank.toDataURL() }
          }
          if (!await target.importProjectData(data, { sensitivity, gapSize })) throw new Error('页面读取失败')
        }
        const png = target.exportPng(exportOptions)
        const bytes = await (await fetch(png)).arrayBuffer()
        files[`第${String(number).padStart(3,'0')}页.png`] = new Uint8Array(bytes)
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }))
      link.download = documentName.replace(/\.pdf$/i, '') + '_全部页面.zip'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setSettingsPanel(null)
      setMessage('全部页面已打包')
    } catch {
      window.alert('批量导出失败，请降低导出尺寸后重试')
    } finally { setBatch(0) }
  }
  const exportArtwork = () => {
    let url
    try {
      url = editorRef.current?.exportPng(exportOptions)
    } catch {
      setMessage('导出失败，请降低导出尺寸后重试')
    }
    if (!url) return
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${documentName.replace(/\.[^.]+$/, '')}${pageCount > 1 ? `_第${page}页` : ''}_填色.png`
    anchor.click()
    setMessage('作品已导出 · PNG')
  }

  const buildProject = (automatic = false) => {
    const editor = editorRef.current?.exportProjectData(automatic)
    if (!editor) return
    return {
      version: 2,
      savedAt: new Date().toISOString(),
      documentName,
      editor,
      ...(pdfDocument && pdfDataRef.current ? { pdf: { data: pdfDataRef.current, currentPage: page, pages: { ...pageProjectsRef.current, [page]: editor } } } : {}),
      settings: {
        fillColor: activeMaterial.color, lineColor, lineOpacity, linePosition, sensitivity, gapSize, hoverPreview,
        backgroundOpacity, activeMaterial, autoShadow, sheet, recent,
      },
      background: background ? { name: backgroundName, data: imageToDataUrl(background) } : null,
    }
  }

  useEffect(() => {
    get('floor-plan-draft').then(saved => { if (saved) setDraft(saved) }).catch(() => setMessage('浏览器无法读取草稿'))
  }, [])

  useEffect(() => {
    if (busy || !currentHistoryId || draft) return
    if (!hasEdited.current && documentName === '住宅平面图 · 示例' && currentHistoryId === 1 && !background && !Object.keys(sheet).length && lineColor === '#1A1A1A' && lineOpacity === 100 && linePosition === 'top') return
    hasEdited.current = true
    const timer = setTimeout(async () => {
      try {
        const project = buildProject(true)
        if (project) await set('floor-plan-draft', project)
      } catch { setMessage('本地草稿保存失败，请手动保存项目') }
    }, 950)
    return () => clearTimeout(timer)
  }, [busy, currentHistoryId, draft, background, backgroundOpacity, lineColor, lineOpacity, linePosition, sheet, page, documentName])

  const saveProject = () => {
    const project = buildProject()
    if (!project) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(project)], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${documentName.replace(/\.[^.]+$/, '')}.weicolor`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMessage('项目已保存，可稍后继续编辑')
  }

  const openProject = async (event, saved) => {
    const file = event?.target.files?.[0]
    if (!file && !saved) return
    setBusy(true)
    try {
      const project = saved || JSON.parse(await file.text())
      if (![1, 2].includes(project.version) || !project.editor) throw new Error('Unsupported project')
      const settings = project.settings || {}
      const restoredBackground = project.background?.data ? await loadImage(project.background.data) : null
      let restoredPdf = null
      if (project.pdf?.data) {
        if (!/^data:[^,]*;base64,/i.test(project.pdf.data)) throw new Error('PDF 数据无效')
        const response = await fetch(project.pdf.data)
        restoredPdf = await loadPdfDocument(await response.arrayBuffer())
        if (!Number.isInteger(project.pdf.currentPage) || project.pdf.currentPage < 1 || project.pdf.currentPage > restoredPdf.numPages) throw new Error('PDF 页码无效')
      }
      const imported = await editorRef.current?.importProjectData(project.editor, {
        ...settings,
        sensitivity: settings.sensitivity ?? 54,
        gapSize: settings.gapSize ?? 1,
      })
      if (!imported) throw new Error('项目缺少线稿或填充数据')
      setDocumentName(project.documentName || file?.name || '草稿')
      setDraft(null)
      setSheet(settings.sheet || {})
      setRecent(Array.isArray(settings.recent) ? settings.recent.slice(0,5).filter(c => /^#[a-f0-9]{6}$/i.test(c)) : [])
      setAutoFit(true)
      pageProjectsRef.current = restoredPdf ? (project.pdf.pages || {}) : {}
      pdfDataRef.current = restoredPdf ? project.pdf.data : null
      setPdfDocument(restoredPdf)
      setPage(restoredPdf ? project.pdf.currentPage : 1)
      setPageCount(restoredPdf ? restoredPdf.numPages : 1)
      setActiveMaterial(normalizeMaterial(settings.activeMaterial || { color: settings.fillColor }))
      setAutoShadow(settings.autoShadow !== false)
      setSelection(null)
      setLineColor(settings.lineColor || '#1A1A1A')
      setLineOpacity(settings.lineOpacity ?? 100)
      setLinePosition(settings.linePosition === 'bottom' ? 'bottom' : 'top')
      setSensitivity(settings.sensitivity ?? 54)
      setGapSize(settings.gapSize ?? 1)
      setHoverPreview(settings.hoverPreview !== false)
      setBackground(restoredBackground)
      setBackgroundName(project.background?.name || '')
      setBackgroundOpacity(settings.backgroundOpacity ?? 100)



      setTool('bucket')
      setMessage(imported.unknownMaterial ? '部分材质类型不支持，已保留底色作为纯色填充' : '项目已打开，可以继续编辑')
    } catch (error) {
      console.error(error)
      setBusy(false)
      setMessage('项目文件无法打开，请确认是 .weicolor 文件')
    }
    if (event) event.target.value = ''
  }

  const currentHistoryIndex = historyEntries.findIndex((entry) => entry.id === currentHistoryId)
  const canUndo = currentHistoryIndex > 0
  const canRedo = currentHistoryIndex >= 0 && currentHistoryIndex < historyEntries.length - 1

  const undo = () => setMessage(editorRef.current?.undo() ? '已撤销上一次修改' : '暂无可撤销操作')
  const redo = () => setMessage(editorRef.current?.redo() ? '已重做下一次修改' : '暂无可重做操作')

  const cropRatios = [
    { id: 'free', label: '自由', ratio: null },
    { id: 'current', label: '原比例', ratio: canvasSize.height ? canvasSize.width / canvasSize.height : null },
    { id: '1:1', label: '1:1', ratio: 1 },
    { id: '4:3', label: '4:3', ratio: 4 / 3 },
    { id: '3:4', label: '3:4', ratio: 3 / 4 },
    { id: '16:9', label: '16:9', ratio: 16 / 9 },
    { id: '9:16', label: '9:16', ratio: 9 / 16 },
    { id: 'a4', label: 'A4', ratio: 210 / 297 },
  ]

  const startCrop = (id, ratio) => {
    setActiveRatio(id)
    setTool('crop')
    setCropRequest({ id, ratio, key: Date.now() })
    setMessage(ratio ? `已按 ${cropRatios.find((item) => item.id === id)?.label} 建立裁剪框` : '拖动画布，自由选择保留区域')
  }

  const centerCanvas = () => {
    const workspace = workspaceRef.current
    if (!workspace || !canvasSize.width || !canvasSize.height) return
    const nextZoom = 200
    setAutoFit(false)
    setZoom(nextZoom)
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      workspace.scrollTo({
        left: Math.max(0, (workspace.scrollWidth - workspace.clientWidth) / 2),
        top: Math.max(0, (workspace.scrollHeight - workspace.clientHeight) / 2),
        behavior: 'smooth',
      })
    }))
    setMessage(`画布已居中 · ${nextZoom}%`)
  }

  useEffect(() => {
    const workspace = workspaceRef.current
    if (!autoFit || !canvasSize.width || !canvasSize.height) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const scale = Math.min(width, height * canvasSize.width / canvasSize.height) / 700
      setZoom(Math.max(1, Math.min(MAX_ZOOM, Math.floor(scale * 100))))
      workspace.scrollTo(0, 0)
    })
    observer.observe(workspace)
    return () => observer.disconnect()
  }, [autoFit, canvasSize.width, canvasSize.height])

  const zoomBy = delta => {
    const workspace = workspaceRef.current
    const paper = workspace.querySelector('.paper-frame')
    if (!paper) return
    const centerX = (workspace.scrollLeft + workspace.clientWidth / 2 - paper.offsetLeft) / paper.offsetWidth
    const centerY = (workspace.scrollTop + workspace.clientHeight / 2 - paper.offsetTop) / paper.offsetHeight
    setAutoFit(false)
    setZoom(value => Math.max(Math.min(value, MIN_ZOOM), Math.min(MAX_ZOOM, value + delta)))
    window.requestAnimationFrame(() => {
      workspace.scrollTo(
        paper.offsetLeft + centerX * paper.offsetWidth - workspace.clientWidth / 2,
        paper.offsetTop + centerY * paper.offsetHeight - workspace.clientHeight / 2,
      )
    })
  }

  useEffect(() => {
    const shortcut = event => {
      if (busy || settingsPanel || openPopover || event.defaultPrevented || event.isComposing) return
      if (event.target.closest('input:not([type=range]):not([type=checkbox]), textarea, [contenteditable]')) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) editorRef.current?.redo()
        else editorRef.current?.undo()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [busy, settingsPanel, openPopover])

  const rotateCanvas = (clockwise) => {
    if (!editorRef.current?.rotate(clockwise)) return
    setTool('bucket')
    setCropRequest(null)
    setMessage(`已向${clockwise ? '右' : '左'}旋转 90° · 填色同步旋转 · 可撤销`)
    window.requestAnimationFrame(() => workspaceRef.current?.scrollTo({ left: 0, top: 0 }))
  }

  const restoreHistory = (id) => {
    if (!editorRef.current?.restoreHistory(id)) return
    setTool('bucket')
    const entry = historyEntries.find((item) => item.id === id)
    setMessage(`已恢复：${entry?.label || '历史状态'}`)
  }

  const appearanceProps = {
    background, backgroundName, backgroundOpacity, lineColor, lineOpacity,
    onBackgroundImport: importBackground,
    onBackgroundPreset: applyBackgroundPreset,
    onBackgroundOpacityChange: setBackgroundOpacity,
    onClearBackground: () => { setBackground(null); setBackgroundName(''); setMessage('背景已清除') },
    onLineColorChange: setLineColor,
    onLineOpacityChange: setLineOpacity,
  }

  return (
    <main className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
      <header className="topbar">
        <div className="brand">
          {editingBrand ? <input className="brand-input" aria-label="自定义左上角名称" maxLength={24} autoFocus value={brandDraft} onChange={event => setBrandDraft(event.target.value)} onBlur={saveBrandName} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.stopPropagation(); setEditingBrand(false) } }} /> :
            <button className="brand-edit" type="button" title="点击修改名称" aria-label="修改左上角名称" onClick={() => { setBrandDraft(brandName); setEditingBrand(true) }}>{brandName || '设置名称'}<Pencil size={13} /></button>}
        </div>
        <div className="document-title"><FileText size={18} strokeWidth={1.7} /><span>{documentName}</span></div>
        <div className="top-actions">
          <button type="button" className="button secondary" title="图纸与导出设置" aria-label="图纸与导出设置" onClick={() => setSettingsPanel('sheet')}><Settings2 size={16}/><span>出图</span></button>
          <button className="button secondary" aria-label="导入线稿" type="button" onClick={() => lineInputRef.current?.click()}><Upload size={17} />导入线稿</button>
          <button className="button secondary" aria-label="保存项目" type="button" onClick={saveProject}><Save size={17} /><span>保存</span></button>
          <button className="button primary" aria-label="导出作品" type="button" onClick={exportArtwork}><Download size={17} />导出作品</button>
          <WorkbenchPopover label="更多操作" open={openPopover === 'more'} onToggle={() => setOpenPopover(value => value === 'more' ? null : 'more')} onClose={() => setOpenPopover(null)} triggerClass="button secondary" panelClass="command-panel header-command-panel" trigger={<><MoreHorizontal size={18} /><span>更多</span></>}>
            <button type="button" aria-label="打开项目" onClick={() => { setOpenPopover(null); projectInputRef.current?.click() }}><FolderOpen size={16} />打开项目</button>
            <button type="button" aria-label="区域识别" onClick={() => { setOpenPopover(null); setSettingsPanel('recognition') }}><ScanLine size={16} />区域识别</button>
            <button type="button" aria-label="画面与画布设置" onClick={() => { setOpenPopover(null); setSettingsPanel('settings') }}><Settings2 size={16} />画面与画布设置</button>
            <button type="button" onClick={() => { setOpenPopover(null); setSettingsPanel('history') }}><HistoryIcon size={16} />历史记录</button>
          </WorkbenchPopover>
        </div>
        <input ref={lineInputRef} hidden type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={importLineArt} />
        <input ref={projectInputRef} hidden type="file" accept=".weicolor,application/json" onChange={openProject} />
      </header>

      <div className={`editor-grid workbench-grid ${inspectorOpen ? 'inspector-open' : ''}`}>
        <aside className="left-panel">
          <nav className="tool-rail workbench-rail" aria-label="绘图工具">
            <div className="fill-mode-buttons" role="group" aria-label="填充方式">
              <button className={`tool-button ${tool === 'bucket' && activeMaterial.type === 'solid' ? 'active' : ''}`} type="button" aria-label="纯色填充" aria-pressed={tool === 'bucket' && activeMaterial.type === 'solid'} onClick={() => chooseMaterial({ ...activeMaterial, type: 'solid', name: '纯色' })}><PaintBucket size={21} strokeWidth={1.7} /><span>纯色</span></button>
              <button className={`tool-button hatch-shortcut ${tool === 'bucket' && activeMaterial.type === 'hatch' ? 'active' : ''}`} type="button" aria-label="45°剖面线" aria-pressed={tool === 'bucket' && activeMaterial.type === 'hatch'} onClick={() => chooseMaterial({ ...activeMaterial, type: 'hatch', name: '45°剖面线', angle: 0, transform: [1, 0, 0, 1, 0, 0], inkColor: '#333333' })}><span className="hatch-symbol" /><span>剖面线</span></button>
              <button className={`tool-button ${routeToolActive ? 'active' : ''}`} type="button" aria-label="绘制动线" aria-pressed={routeToolActive} disabled={busy || !source} onClick={() => { setTool(routeToolActive ? 'bucket' : 'route'); setCropRequest(null); setOpenPopover(null) }}><Route size={19} strokeWidth={1.7} /><span>动线</span></button>
            </div>
            <FillColorPresets recent={recent} onApply={changePalette} color={activeMaterial.color} onChange={chooseFillColor} open={openPopover === 'palette'} onOpenChange={open => setOpenPopover(open ? 'palette' : null)} />
            <div className="quick-shadow-controls">
              <label title="新填色自动使用长投影"><input type="checkbox" aria-label="填色自动加阴影" checked={autoShadow} onChange={event => setAutoShadow(event.target.checked)} /><span>自动阴影</span></label>
              <WorkbenchPopover label="阴影选项" open={openPopover === 'shadow'} onToggle={() => setOpenPopover(value => value === 'shadow' ? null : 'shadow')} onClose={() => setOpenPopover(null)} triggerClass="shadow-options-trigger" panelClass="workbench-shadow" trigger={<><SlidersHorizontal size={15} /><span>选项</span></>}>
                <div className="shadow-target"><span className="layer-swatch" style={{ background: quickColor }} /><strong>{quickColor}</strong><small>{sameColorLayers.length ? '已填区域' : '下一次填充'}</small></div>
                <div className="shadow-quick-actions">
                  <button type="button" aria-label="同色阴影" aria-pressed={colorShadowOn} onClick={toggleColorShadow}>{colorShadowOn ? <Eye size={15} /> : <EyeOff size={15} />}同色阴影{colorShadowOn ? '开' : '关'}</button>
                  <button type="button" aria-label="全部添加阴影" disabled={busy || !fillLayers.length} onClick={() => editorRef.current?.setColorShadows(null, { ...DEFAULT_FILL_SHADOW })}>全部加阴影</button>
                </div>
                <button className="full-button" type="button" onClick={() => editorRef.current.changeLayers(
                  layer => layer.shadow && { shadow: { ...layer.shadow, angle: panelShadow?.angle ?? 33 } }, '统一投影方向'
                )}>统一投影方向 · {panelShadow?.angle ?? 33}°</button>
                <MaterialInteraction onStart={mode => editorRef.current?.beginMaterialInteraction(mode)} onEnd={() => editorRef.current?.endMaterialInteraction()}>
                  <label className="quick-shadow-scope">阴影范围<select aria-label="阴影调整范围" value={effectiveShadowScope} onChange={event => setShadowScope(event.target.value)}>
                    <option value="color">所有同色区域</option><option value="region" disabled={!selectedMaterial}>当前区域 / 材质</option>
                  </select></label>
                  <FillShadowSettings layers={[selectedMaterial || { ...activeMaterial, id: 'pending' }]} shadows={{ [String(selectedMaterial?.id || 'pending')]: panelShadow }} onAdd={() => editShadow({ ...DEFAULT_FILL_SHADOW })} onChange={(_, shadow) => editShadow(shadow)} onRemove={() => editShadow(null)} />
                </MaterialInteraction>
              </WorkbenchPopover>
            </div>
          </nav>
        </aside>

        <section className="preview-pane" aria-label="画布预览区">
          {draft && <div className="draft-bar">
            <span>上次草稿 · {draft.documentName}</span>
            <button type="button" disabled={busy} onClick={() => openProject(null, draft)}>恢复草稿</button>
            <button type="button" onClick={() => setDraft(null)}>继续当前</button>
          </div>}
          <div className="canvas-floating-controls">
            <div className="canvas-history-controls" aria-label="历史操作">
              <button type="button" onClick={undo} disabled={!canUndo} aria-label="撤销"><Undo2 size={17} /></button>
              <button type="button" onClick={redo} disabled={!canRedo} aria-label="重做"><Redo2 size={17} /></button>
              <button type="button" onClick={() => setSettingsPanel('history')} aria-label="历史记录"><HistoryIcon size={16} /></button>
            </div>
            <div className="canvas-view-controls">
              <button type="button" className="canvas-fit-control" aria-pressed={focusMode} title="专注模式 · Tab" onClick={() => setFocusMode(!focusMode)}>{focusMode ? '退出专注' : '专注'}</button>
              <button className="canvas-fit-control fit-view" type="button" onClick={() => setAutoFit(true)} aria-label="完整显示画布" title="完整显示画布"><Maximize size={15} /><span>适合窗口</span></button>
              <button className="canvas-center-control" type="button" onClick={centerCanvas} aria-label="一键居中并放大到200%" title="居中并放大到 200%"><LocateFixed size={16} /><span>居中</span></button>
              <button className="canvas-fit-control" type="button" disabled={busy || !source} onClick={() => rotateCanvas(false)} aria-label="向左旋转90度" title="向左旋转 90°"><RotateCcw size={16} /></button>
              <button className="canvas-fit-control" type="button" disabled={busy || !source} onClick={() => rotateCanvas(true)} aria-label="向右旋转90度" title="向右旋转 90°"><RotateCw size={16} /></button>
              <WorkbenchPopover label="画布工具" open={openPopover === 'canvas'} onToggle={() => setOpenPopover(value => value === 'canvas' ? null : 'canvas')} onClose={() => setOpenPopover(null)} triggerClass="canvas-fit-control" panelClass="command-panel canvas-command-panel" trigger={<><Settings2 size={16} /><span>画布工具</span></>}>
                <button type="button" aria-label="自由裁剪" disabled={busy || !source} onClick={() => { startCrop('free', null); setOpenPopover(null) }}><Crop size={16} />自由裁剪</button>
                <button type="button" aria-label="画布比例" onClick={() => { setSettingsPanel('settings'); setOpenPopover(null) }}><Settings2 size={16} />画布比例与设置</button>
                <button type="button" aria-label="选择区域" aria-pressed={tool === 'select'} onClick={() => { setTool('select'); setCropRequest(null); setOpenPopover(null) }}><MousePointer2 size={16} />选择区域</button>
              </WorkbenchPopover>
              <button className={`canvas-fit-control ${inspectorOpen ? 'active' : ''}`} type="button" aria-label="属性与图层" title="属性与图层" aria-expanded={inspectorOpen} aria-controls="material-inspector" onClick={() => { setOpenPopover(null); setInspectorOpen(value => !value) }}><Layers size={16} /><span>属性 / 图层</span></button>
            </div>
          </div>
          {routeToolActive && <div className="route-controls" role="group" aria-label="动线图层">
            <strong>动线图层</strong>
            {!movingRoute && <button type="button" aria-pressed={multiRoute} onClick={() => setMultiRoute(!multiRoute)}>连续折线</button>}
            {!movingRoute && multiRoute && <button type="button" onClick={() => editorRef.current.stopChain()}>完成</button>}
            {movingRoute && <button type="button" aria-pressed={editNodes} onClick={() => setEditNodes(!editNodes)}>调整节点</button>}
            {!movingRoute && <button type="button" aria-pressed={snapRoute} onClick={() => setSnapRoute(current => !current)}>横平竖直</button>}
            {routeLayer.routes.length > 0 && <button type="button" aria-pressed={movingRoute} disabled={!routeLayer.visible && !movingRoute} onClick={() => setTool(movingRoute ? 'route' : 'route-move')}>{movingRoute ? '返回绘制' : '移动动线'}</button>}
            {selectedRoute && <>
              <select aria-label="选择动线" value={selectedRouteIndex} onChange={event => setRouteIndex(Number(event.target.value))}>
                {routeLayer.routes.map((_, index) => <option key={index} value={index}>动线 {index + 1}</option>)}
              </select>
              {!selectedRoute.via?.length && <>
              <button type="button" onClick={() => editorRef.current?.editRoute(selectedRouteIndex, 0)} aria-pressed={selectedRoute.bend === 0}>直线</button>
              <button type="button" onClick={() => editorRef.current?.editRoute(selectedRouteIndex, 0.55)} aria-pressed={selectedRoute.bend !== 0}>弧线</button>
              <button type="button" disabled={selectedRoute.bend === 0} onClick={() => editorRef.current?.editRoute(selectedRouteIndex, -selectedRoute.bend)}>反转弧向</button>
              </>}
              <WorkbenchPopover label="动线样式" trigger="样式" open={openPopover === 'route'} onToggle={() => setOpenPopover(openPopover === 'route' ? null : 'route')} onClose={() => setOpenPopover(null)} panelClass="route-panel">
                <RouteStyle route={selectedRoute} index={selectedRouteIndex} editor={editorRef} />
              </WorkbenchPopover>
              <button type="button" onClick={() => editorRef.current?.toggleRoutes()}>{routeLayer.visible ? '隐藏图层' : '显示图层'}</button>
              <button type="button" aria-label="删除当前动线" onClick={() => editorRef.current?.editRoute(selectedRouteIndex, null)}><Trash2 size={14} /></button>
            </>}
          </div>}
          <div ref={cropBarRef} className="crop-bar" />
          <div className="workspace" ref={workspaceRef}>
            {message ? <div className={`toast ${busy ? 'busy' : ''}`} role="status"><ScanLine size={17} />{message}</div> : null}
            {source ? (
              <EditorCanvas
              ref={editorRef}
              multiRoute={multiRoute}
              editNodes={editNodes}
              selectedRouteIndex={selectedRouteIndex}
              onPaint={color => setRecent(previous => [color, ...previous.filter(item => item !== color)].slice(0, 5))}
              source={source}
              tool={tool}
              onRouteSelect={setRouteIndex}
              snapRoute={snapRoute}
              onRoutesChange={(routes, visible) => {
                if (routes.length !== routeLayer.routes.length) setRouteIndex(-1)
                setRouteLayer({ routes, visible })
              }}
              fillColor={activeMaterial.color}
              activeMaterial={fillMaterial}
              onSelectionChange={(next) => { if (next?.seed !== selection?.seed) setScope(next?.seed == null ? 'material' : 'region'); setSelection(next) }}
              busy={busy}
              lineColor={lineColor}
              lineOpacity={lineOpacity}
              linePosition={linePosition}
              sensitivity={sensitivity}
              gapSize={gapSize}
              hoverPreview={hoverPreview}
              background={background}
              backgroundOpacity={backgroundOpacity}



              zoom={zoom}
              cropRequest={cropRequest}
              cropBarRef={cropBarRef}
              onRegions={setRegionCount}
              onLayersChange={setFillLayers}
              onMessage={setMessage}
              onBusy={setBusy}
              onCanvasSize={(size) => setCanvasSize(size)}
              onCropApplied={() => { setTool('bucket'); setMessage('裁剪完成，画布与识别区域已更新') }}
              onCropCancel={() => setTool('bucket')}
              onHistoryChange={(entries, activeId) => { setHistoryEntries(entries); setCurrentHistoryId(activeId) }}
              />
            ) : null}
          </div>
        </section>


        <aside id="material-inspector" className={`inspector material-inspector ${inspectorOpen ? 'workbench-open' : ''}`} aria-label="属性与图层面板">
          <div className="inspector-tabs" role="tablist" aria-label="右侧面板">
            <button type="button" role="tab" aria-selected={inspectorTab === 'properties'} onClick={() => setInspectorTab('properties')}>属性</button>
            <button type="button" role="tab" aria-label="图层" aria-selected={inspectorTab === 'layers'} onClick={() => setInspectorTab('layers')}>图层 <small>{fillLayers.length}</small></button>
            <button className="workbench-panel-close" type="button" aria-label="收起属性面板" onClick={() => setInspectorOpen(false)}><X size={16} /></button>
          </div>
          <div className="inspector-body">
          {inspectorTab === 'properties' && <AppearanceSettings {...appearanceProps} compact />}
          <MaterialInteraction onStart={mode => editorRef.current?.beginMaterialInteraction(mode)} onEnd={() => editorRef.current?.endMaterialInteraction()}>
          {inspectorTab === 'properties' ? <>
            <h2 className="sidebar-fill-title">填充颜色</h2>
            {colors.includes(quickColor) && <label className="replace-color">替换全部同色 · {quickColor}
              <input type="color" aria-label="替换全部同色" value={quickColor}
                onFocus={() => {
                  replaceTargets.current = new Set(sameColorLayers.map(layer => layer.id))
                  editorRef.current.beginMaterialInteraction('focus')
                }}
                onBlur={() => {
                  replaceTargets.current = null
                  editorRef.current?.endMaterialInteraction()
                }}
                onChange={event => {
                const color = event.target.value.toUpperCase()
                editorRef.current.changeLayers((layer, id) => (replaceTargets.current?.has(id) ?? (layer.color === quickColor)) && { color }, '替换同色')
                if (activeMaterial.color === quickColor) setActiveMaterial(current => ({ ...current, color }))
              }} />
            </label>}
            <MaterialProperties material={shownMaterial} selection={selectedMaterial ? selection : null} scope={scope} onScopeChange={setScope} onChange={editSelectedMaterial}
              onRemoveTexture={() => editSelectedMaterial({ type: 'solid', name: '纯色' })}
              onUse={() => chooseMaterial({ ...shownMaterial, visible: true, opacity: 100 })}
              onDelete={() => editorRef.current?.deleteMaterial(selectedMaterial.id, { scope: selection?.seed == null ? 'material' : scope, seed: selection?.seed })} />
          </> : <MaterialLayers layers={fillLayers} selectedId={selection?.materialId} onSelect={selectLayer}
              onChange={(id, patch) => editorRef.current?.updateMaterial(id, patch)}
              onDelete={id => editorRef.current?.deleteMaterial(id)}
              linePosition={linePosition} onLinePositionChange={setLinePosition} />}
          </MaterialInteraction>
          </div>
        </aside>
      </div>


      {batch > 0 && <div hidden>
        <EditorCanvas ref={batchRef} zoom={100} lineColor={lineColor} lineOpacity={lineOpacity} linePosition={linePosition}
          background={background} backgroundOpacity={backgroundOpacity} sensitivity={sensitivity} gapSize={gapSize}
          onBusy={noop} onCanvasSize={noop} onRoutesChange={noop} onLayersChange={noop} onRegions={noop} onHistoryChange={noop} onMessage={noop} />
      </div>}
      {settingsPanel === 'sheet' ? <div className="settings-backdrop" onClick={() => !batch && setSettingsPanel(null)}>
        <section className="settings-dialog" role="dialog" aria-modal="true" aria-label="图纸与导出设置" onClick={event => event.stopPropagation()}>
          <div className="panel-title"><strong>图纸与导出</strong><button disabled={!!batch} type="button" aria-label="关闭出图" onClick={() => setSettingsPanel(null)}><X size={16}/></button></div>
          <fieldset className="sheet-options" disabled={busy || !!batch}>
            <label>图像尺寸<select value={exportScale} onChange={e => setExportScale(Number(e.target.value))}>
              <option value="1">原始尺寸</option><option value="2">放大 2 倍</option>
              {[2048,4096,8192].map(size => <option key={size} value={size}>{size/1024}K · 长边 {size} px</option>)}
            </select></label>
            <label>透明背景<input type="checkbox" checked={exportTransparent} onChange={e => setExportTransparent(e.target.checked)} /></label>
            <label>图名<input value={sheet.title || ''} maxLength={60} placeholder="选填" onChange={e => setSheet({ ...sheet, title: e.target.value })} /></label>
            <label>比例尺标注<input value={sheet.scale || ''} maxLength={24} placeholder="如 1:100（按图纸填写）" onChange={e => setSheet({ ...sheet, scale: e.target.value })} /></label>
            <label>指北针<input type="checkbox" checked={!!sheet.north} onChange={e => setSheet({ ...sheet, north: e.target.checked })}/></label>
            {sheet.north && <label>北向顺时针角度<input type="number" value={sheet.angle ?? 0} onChange={e => setSheet({ ...sheet, angle: e.target.value })}/></label>}
            <label>填色图例<input type="checkbox" checked={!!sheet.legend} onChange={e => setSheet({ ...sheet, legend: e.target.checked })}/></label>
            {sheet.legend && colors.map(color => <label key={color}><span style={{ background: color }} className="layer-swatch" />
              <input aria-label={`图例 ${color}`} value={sheet.labels?.[color] || ''} placeholder={color} maxLength={20} onChange={e => setSheet({ ...sheet, labels: { ...sheet.labels, [color]: e.target.value } })} />
            </label>)}
            <small>尺寸按图面长边计算，图签另附在下方。透明导出会忽略底色和背景图，保留白色图签。</small>
            <button className="full-button" type="button" onClick={() => { exportArtwork(); setSettingsPanel(null) }}>导出当前页 PNG</button>
            {pageCount > 1 && <button type="button" className="full-button" onClick={exportAll}>导出全部 {pageCount} 页 ZIP</button>}
          </fieldset>
          {batch > 0 && <p role="status">正在导出第 {batch} / {pageCount} 页</p>}
        </section>
      </div> : settingsPanel === 'recognition' ? <div className="settings-backdrop" onClick={() => setSettingsPanel(null)}>
        <section className="settings-dialog" role="dialog" aria-modal="true" aria-label="区域识别" onClick={event => event.stopPropagation()}>
          <div className="panel-title"><div><strong>区域识别</strong><small>调整线稿的围合识别</small></div><button type="button" aria-label="关闭区域识别" onClick={() => setSettingsPanel(null)}><X size={18} /></button></div>
          <div className="recognition-panel">
            <strong>线稿间隙修复</strong>
            <p className="canvas-help">线条断开时可提高修复强度；过强可能连接相邻线条。</p>
            <div className="export-scale-options" role="group" aria-label="间隙修复强度">
              {[[0, '关闭'], [1, '轻度'], [4, '较强']].map(([value, label]) => <button key={value} type="button" className={gapSize === value ? 'active' : ''} aria-pressed={gapSize === value} onClick={() => setGapSize(value)}>{label}<small>{value} px</small></button>)}
            </div>
            <label className="toggle-row compact"><span><strong>悬停预览</strong><small>填色前高亮围合区域</small></span><input type="checkbox" checked={hoverPreview} onChange={event => setHoverPreview(event.target.checked)} /></label>
            <button className="full-button" type="button" disabled={busy || !source} onClick={() => { editorRef.current?.recognize(); setSettingsPanel(null) }}>重新识别区域</button>
            <p className="canvas-help">选择强度后点击重新识别；已有填色会保留，可撤销。</p>
          </div>
        </section>
      </div> : settingsPanel ? <div className="settings-backdrop" onClick={() => setSettingsPanel(null)}>
        <section className="settings-dialog" role="dialog" aria-modal="true" aria-label={settingsPanel === 'history' ? '历史记录面板' : '画面与画布设置面板'} onClick={event => event.stopPropagation()}>
          <div className="panel-title"><div><strong>{settingsPanel === 'history' ? '历史记录' : '画面与画布设置'}</strong><small>所有修改仍在当前作品中</small></div><button type="button" aria-label="关闭设置面板" onClick={() => setSettingsPanel(null)}><X size={18} /></button></div>
          {settingsPanel !== 'history' ? <div className="mobile-project-actions"><button className="button secondary" type="button" onClick={() => projectInputRef.current?.click()}><FolderOpen size={16} />打开项目</button><button className="button secondary" type="button" onClick={saveProject}><Save size={16} />保存项目</button></div> : null}
          <div className={`settings-content ${settingsPanel === 'history' ? 'history-only' : ''}`}>
          <InspectorSection title="画面设置">
            <AppearanceSettings {...appearanceProps} />
          </InspectorSection>
          <InspectorSection title="画布设置">
            <div className="canvas-size-row">
              <span>当前画布</span>
              <strong>{canvasSize.width || '—'} × {canvasSize.height || '—'} px</strong>
            </div>
            <p className="canvas-help">选择常用比例后，可在画面中拖动重新确定裁剪范围。</p>
            <div className="ratio-grid" aria-label="常用画布比例">
              {cropRatios.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={tool === 'crop' && activeRatio === item.id ? 'active' : ''}
                  onClick={() => { startCrop(item.id, item.ratio); setSettingsPanel(null) }}
                >
                  <span className={`ratio-shape ratio-${item.id.replace(':', '-')}`} />
                  {item.label}
                </button>
              ))}
            </div>
          </InspectorSection>
          <InspectorSection title={`历史记录${historyEntries.length ? ` (${historyEntries.length})` : ''}`}>
            {historyEntries.length ? (
              <div className="history-list">
                {[...historyEntries].reverse().map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={entry.id === currentHistoryId ? 'active' : ''}
                    onClick={() => { restoreHistory(entry.id); setSettingsPanel(null) }}
                    aria-pressed={entry.id === currentHistoryId}
                  >
                    <span className="history-icon"><HistoryIcon size={14} /></span>
                    <span><strong>{entry.label}</strong><small>{entry.time}</small></span>
                  </button>
                ))}
              </div>
            ) : <p className="empty-layer-copy">完成一次填色或裁剪后，这里会生成可恢复的记录。</p>}
          </InspectorSection>
          <InspectorSection title="导出设置" defaultOpen={false}>
            <span className="mini-label">导出清晰度</span>
            <div className="export-scale-options">
              {[1, 2].map((scale) => <button key={scale} type="button" className={exportScale === scale ? 'active' : ''} onClick={() => setExportScale(scale)}>{scale}×<small>{scale === 1 ? '原始尺寸' : '高清放大'}</small></button>)}
            </div>
            <label className="toggle-row"><span><strong>透明背景</strong><small>不输出底色和背景图</small></span><input type="checkbox" checked={exportTransparent} onChange={(event) => setExportTransparent(event.target.checked)} /></label>
            <button className="full-button" type="button" onClick={exportArtwork}><Download size={15} />按当前设置导出</button>
          </InspectorSection>
          <InspectorSection title="识别区域" defaultOpen={false}>
            <div className="recognition-result"><ScanLine size={19} /><span>已识别 <b>{regionCount}</b> 个围合区域</span></div>
            <label className="field-label" htmlFor="sensitivity">线条筛选强度 <output>{sensitivity}%</output></label>
            <input id="sensitivity" className="slider" type="range" min="20" max="90" value={sensitivity} onChange={(event) => setSensitivity(Number(event.target.value))} />
            <label className="field-label" htmlFor="gap-size">防漏小缺口 <output>{gapSize === 0 ? '关闭' : `${gapSize}px`}</output></label>
            <input id="gap-size" className="slider" type="range" min="0" max="12" value={gapSize} onChange={(event) => setGapSize(Number(event.target.value))} />
            <p className="canvas-help">浅灰细线漏色时降低筛选强度；线条有断口时增大防漏值。调整后点击重新识别，已有填色会保留，也可撤销。</p>
            <label className="toggle-row compact"><span><strong>区域悬停预览</strong><small>填色前显示作用范围</small></span><input type="checkbox" checked={hoverPreview} onChange={(event) => setHoverPreview(event.target.checked)} /></label>
            <button className="full-button" type="button" onClick={() => editorRef.current?.recognize()} disabled={busy}><RotateCcw size={16} />{busy ? '识别中…' : '重新识别'}</button>
          </InspectorSection>
          <InspectorSection title="文档" defaultOpen={false}>
            <div className="row page-row"><span>页面 {page} / {pageCount}</span><div className="stepper"><button type="button" aria-label="上一页" onClick={() => changePage(page - 1)} disabled={busy || page <= 1}><ChevronLeft size={16} /></button><span>{page}</span><button type="button" aria-label="下一页" onClick={() => changePage(page + 1)} disabled={busy || page >= pageCount}><ChevronRight size={16} /></button></div></div>
          </InspectorSection>
          </div>
        </section>
      </div> : null}

      <footer className="statusbar">
        <div className="region-status">
          <ScanLine size={16} /><span>{regionCount} 个区域</span>
          <span className="active-tool-status">{busy ? '处理中…' : routeToolActive ? (movingRoute ? '移动动线' : '绘制动线') : tool === 'crop' ? '裁剪' : tool === 'select' ? '选择区域' : activeMaterial.name}</span>
        </div>
        {pageCount <= 1 && <span className="gesture-hint">
          {routeToolActive ? (movingRoute ? '拖动整条动线，开启「调整节点」可单独移动拐点' : multiRoute ? '依次点击添加拐点，点「完成」结束绘制' : '点击起点和终点，或开启「连续折线」')
            : tool === 'bucket' ? '拖动连续填色　·　⌥ / Alt 点击清除　·　空格拖动画布　·　Tab 专注' : '空格拖动画布　·　滚轮缩放　·　双击空白适应窗口'}
        </span>}
        {pdfDocument && pageCount > 1 && (
          <div className="pdf-page-controls" aria-label="PDF 分页">
            <button type="button" aria-label="上一页" disabled={busy || page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft size={16} /></button>
            <label className="page-jump">
              <span>第 {page} / {pageCount} 页</span>
              <select aria-label="跳转到 PDF 页面" disabled={busy} value={page} onChange={event => changePage(Number(event.target.value))}>
                {Array.from({ length: pageCount }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 页</option>)}
              </select>
            </label>
            <button type="button" aria-label="下一页" disabled={busy || page >= pageCount} onClick={() => changePage(page + 1)}><ChevronRight size={16} /></button>
          </div>
        )}
        <div className="zoom-controls">
          <button type="button" onClick={() => zoomBy(-ZOOM_STEP)} aria-label="缩小画布"><ZoomOut size={16} /></button>
          <span>{zoom}%</span>
          <button type="button" onClick={() => zoomBy(ZOOM_STEP)} aria-label="放大画布"><ZoomIn size={16} /></button>
        </div>
      </footer>
    </main>
  )
}
