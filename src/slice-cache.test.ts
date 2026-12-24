import { expect, it, vi } from 'vitest'
import { createSliceCache } from './slice-cache'

it('uses prefetched frames and ignores late responses after scrolling or switching series', async () => {
  const finish = new Map<string, () => void>()
  const decode = vi.fn(function (this: HTMLImageElement) {
    return new Promise<void>(resolve => finish.set(this.getAttribute('src') ?? '', resolve))
  })
  class TestImage extends Image {
    override decode = decode
  }
  vi.stubGlobal('Image', TestImage)
  try {
    const cache = createSliceCache()
    const draw = vi.fn()
    cache.show(['a', 'b', 'c', 'd'], draw)
    expect(decode).toHaveBeenCalledTimes(3)
    cache.show(['b', 'c', 'a'], draw)
    finish.get('b')?.()
    await Promise.resolve()
    finish.get('a')?.()
    await Promise.resolve()
    expect(draw).toHaveBeenCalledTimes(1)
    expect(draw.mock.calls[0]?.[0].getAttribute('src')).toBe('b')
    cache.show(['a'], draw)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(decode).toHaveBeenCalledTimes(3)
    cache.show(['c'], draw)
    cache.clear()
    finish.get('c')?.()
    await Promise.resolve()
    expect(draw).toHaveBeenCalledTimes(2)
    cache.show(['a'], draw)
    expect(decode).toHaveBeenCalledTimes(4)
  } finally {
    vi.unstubAllGlobals()
  }
})
