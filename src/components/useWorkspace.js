import { useEffect, useState } from 'react'

export function useWorkspace(workspaceRef, setZoom, setAutoFit, modal) {
  const [focusMode, setFocusMode] = useState(false)
  useEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace || modal) return
    let drag
    let space = false
    let frame
    const wheel = event => {
      const paper = workspace.querySelector('.paper-frame')
      if (!paper || !event.deltaY || drag) return
      event.preventDefault()
      const bounds = paper.getBoundingClientRect()
      const x = (event.clientX - bounds.left) / bounds.width
      const y = (event.clientY - bounds.top) / bounds.height
      const amount = Math.min(120, Math.abs(event.deltaY) * (event.deltaMode ? 20 : 1))
      const factor = Math.exp(-Math.sign(event.deltaY) * amount * .002)
      setAutoFit(false)
      setZoom(value => Math.max(1, Math.min(400, value + Math.sign(factor-1) * Math.max(1, Math.round(value * Math.abs(factor-1))))))
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = paper.getBoundingClientRect()
        workspace.scrollBy(next.left + next.width*x - event.clientX, next.top + next.height*y - event.clientY)
      })
    }
    const key = event => {
      if (event.target.closest('input, textarea, select, [contenteditable], [role=dialog]')) return
      const pointerButton = event.target.matches('button:not(:focus-visible)')
      if (event.code === 'Tab' && !event.shiftKey && !event.repeat && (event.target === document.body || workspace.contains(event.target) || pointerButton)) {
        event.preventDefault()
        setFocusMode(current => !current)
      }
      if (event.code === 'Space' && (!event.target.closest('button') || pointerButton)) {
        event.preventDefault()
        space = true
        workspace.classList.add('can-pan')
      }
    }
    const reset = () => {
      space = false
      drag = null
      workspace.classList.remove('can-pan', 'panning')
    }
    const release = event => { if (event.code === 'Space') reset() }
    const down = event => {
      if (!space && event.button !== 1) return
      event.stopPropagation()
      event.preventDefault()
      workspace.setPointerCapture(event.pointerId)
      drag = { x: event.clientX + workspace.scrollLeft, y: event.clientY + workspace.scrollTop }
      workspace.classList.add('panning')
    }
    const move = event => {
      if (drag) workspace.scrollTo(drag.x - event.clientX, drag.y - event.clientY)
    }
    const up = () => {
      drag = null
      workspace.classList.remove('panning')
    }
    const fit = event => { if (event.target === workspace) setAutoFit(true) }
    workspace.addEventListener('wheel', wheel, { passive: false })
    workspace.addEventListener('pointerdown', down, true)
    workspace.addEventListener('pointermove', move)
    workspace.addEventListener('lostpointercapture', up)
    workspace.addEventListener('dblclick', fit)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', reset)
    return () => {
      reset()
      cancelAnimationFrame(frame)
      workspace.removeEventListener('wheel', wheel)
      workspace.removeEventListener('pointerdown', down, true)
      workspace.removeEventListener('pointermove', move)
      workspace.removeEventListener('lostpointercapture', up)
      workspace.removeEventListener('dblclick', fit)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', reset)
    }
  }, [modal, workspaceRef, setZoom, setAutoFit])
  return [focusMode, setFocusMode]
}
