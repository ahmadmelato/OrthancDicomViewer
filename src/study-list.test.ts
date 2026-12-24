import { viewerRouter } from './viewer-router'
import { createMemoryHistory } from 'vue-router'
import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import App from './App.vue'

it('waits for study selection after login and returns to the list', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ status: 401, ok: false })
    .mockResolvedValue({
      ok: true,
      json: async () => [
        { id: 'a', patientName: 'Example Patient', date: '20261201', title: 'Test', count: 1 },
      ],
    })
  vi.stubGlobal('fetch', request)
  const router = viewerRouter(createMemoryHistory())
  const wrapper = mount(App, { global: { plugins: [router] } })
  try {
    await flushPromises()
    expect(wrapper.text()).toContain('Sign in')
    expect(router.currentRoute.value.fullPath).toBe('/dicom')
    await wrapper.get('.retry').trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.screen').exists()).toBe(false)
    await wrapper.get('input[type=search]').setValue('example')
    expect(wrapper.get('.row').text()).toContain('Example Patient')
    request.mockResolvedValueOnce({ ok: true, json: async () => [] })
    await wrapper.get('.row').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/dicom/viewer/a')
    expect(wrapper.find('.worklist').exists()).toBe(false)
    expect(request).toHaveBeenLastCalledWith('/api/studies/a/series')
    expect(wrapper.find('[title="Back to studies"]').exists()).toBe(false)
    router.back()
    await flushPromises()
    expect(wrapper.get('.row').text()).toContain('Test')
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})

it('opens a direct viewer URL after authentication', async () => {
  const router = viewerRouter(createMemoryHistory())
  await router.push('/dicom/viewer/b')
  const request = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 'b', patientName: 'Example Patient', title: 'Direct study', date: '', count: 0 },
      ],
    })
    .mockResolvedValueOnce({ ok: true, json: async () => [] })
  vi.stubGlobal('fetch', request)
  const wrapper = mount(App, { global: { plugins: [router] } })
  try {
    await flushPromises()
    expect(request).toHaveBeenLastCalledWith('/api/studies/b/series')
    expect(wrapper.get('footer').text()).toContain('Direct study')
    await wrapper.get('[title="Study details"]').trigger('click')
    expect(wrapper.get('section strong').text()).toBe('Example Patient')
    expect(wrapper.find('.worklist').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
