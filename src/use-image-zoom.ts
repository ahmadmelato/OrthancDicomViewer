import { ref } from 'vue'

type Point = { clientX: number; clientY: number }

export function useImageZoom() {
  const zoom = ref(1),
    x = ref(0),
    y = ref(0)
  const pointers = new Map<number, Point>()
  const clamp = (value: number) => Math.max(0.5, Math.min(4, value))

  function resetZoom() {
    pointers.clear()
    zoom.value = 1
    x.value = y.value = 0
  }

  function magnify(delta: number) {
    const next = clamp(zoom.value + delta)
    const ratio = next <= 1 ? 0 : next / zoom.value
    x.value *= ratio
    y.value *= ratio
    zoom.value = next
  }

  function start(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return
    const surface = e.currentTarget as HTMLElement
    surface.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
  }

  function move(e: PointerEvent) {
    const old = pointers.get(e.pointerId)
    if (!old) return
    pointers.set(e.pointerId, e)
    const dx = e.clientX - old.clientX,
      dy = e.clientY - old.clientY
    const other = [...pointers.values()].find(p => p !== e)
    if (other) {
      const distance = (p: Point) =>
        Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY)
      const before = distance(old)
      if (before < 1) return
      const next = clamp((zoom.value * distance(e)) / before)
      const ratio = next / zoom.value
      const bounds = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const mx = (old.clientX + other.clientX - bounds.width) / 2 - bounds.left
      const my = (old.clientY + other.clientY - bounds.height) / 2 - bounds.top
      x.value = mx + dx / 2 + (x.value - mx) * ratio
      y.value = my + dy / 2 + (y.value - my) * ratio
      zoom.value = next
    } else if (zoom.value > 1) {
      x.value += dx
      y.value += dy
    }
    const surface = e.currentTarget as HTMLElement
    const limit = (value: number, size: number) => {
      const max = (size * Math.max(0, zoom.value - 1)) / 2
      return max === 0 ? 0 : Math.min(max, Math.max(-max, value))
    }
    x.value = limit(x.value, surface.clientWidth)
    y.value = limit(y.value, surface.clientHeight)
  }

  function end(e: PointerEvent) {
    pointers.delete(e.pointerId)
  }

  return { zoom, x, y, magnify, resetZoom, start, move, end }
}
