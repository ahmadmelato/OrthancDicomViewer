import { expect, it } from 'vitest'
import { useImageZoom } from './use-image-zoom'

it('anchors a pinch, continues panning with one finger and handles cancellation', () => {
  const surface = {
    clientWidth: 400,
    clientHeight: 400,
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 50, top: 20, width: 400, height: 400 }),
  }
  const point = (pointerId: number, clientX: number) =>
    ({
      pointerId,
      clientX,
      clientY: 220,
      button: 0,
      currentTarget: surface,
    }) as unknown as PointerEvent
  const z = useImageZoom()
  z.start(point(1, 150))
  z.start(point(2, 250))
  z.move(point(2, 350))
  expect(z.zoom.value).toBe(2)
  expect(z.x.value).toBe(100)
  z.end(point(2, 350))
  z.move(point(1, 130))
  expect(z.x.value).toBe(80)
  z.end(point(1, 130))
  z.move(point(1, 150))
  expect(z.x.value).toBe(80)
  z.start(point(1, 130))
  z.start(point(2, 330))
  z.move(point(2, 230))
  expect(z.zoom.value).toBe(1)
  expect(z.x.value).toBe(0)
})
