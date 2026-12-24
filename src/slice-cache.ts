export function createSliceCache() {
  const ready = new Map<string, HTMLImageElement>()
  const pending = new Set<string>()
  let queue: string[] = []
  let wanted = ''
  let generation = 0
  let bytes = 0
  let display: (image: HTMLImageElement | null) => void

  function remember(url: string, image: HTMLImageElement) {
    ready.set(url, image)
    bytes += image.naturalWidth * image.naturalHeight * 4
    while (ready.size > 1 && (ready.size > 64 || bytes > 96 * 1024 * 1024)) {
      const entry = ready.entries().next()
      if (entry.done) break
      const [oldest, item] = entry.value
      bytes -= item.naturalWidth * item.naturalHeight * 4
      ready.delete(oldest)
    }
  }

  function pump() {
    while (queue.length && pending.size < 3) {
      const url = queue.shift()
      if (!url || ready.has(url) || pending.has(url)) continue
      const epoch = generation
      pending.add(url)
      const image = new Image()
      image.draggable = false
      image.alt = 'DICOM slice'
      image.src = url
      image
        .decode()
        .then(
          () => {
            if (generation !== epoch) return
            remember(url, image)
            if (wanted === url) display(image)
          },
          () => {
            if (generation === epoch && wanted === url) display(null)
          }
        )
        .finally(() => {
          if (generation !== epoch) return
          pending.delete(url)
          pump()
        })
    }
  }

  function show(urls: string[], render: typeof display) {
    display = render
    wanted = urls[0] ?? ''
    queue = urls.slice()
    const hit = ready.get(wanted)
    if (hit) {
      ready.delete(wanted)
      ready.set(wanted, hit)
      display(hit)
    }
    pump()
  }

  function clear() {
    generation++
    ready.clear()
    pending.clear()
    queue = []
    bytes = 0
    wanted = ''
  }
  return { show, clear }
}
