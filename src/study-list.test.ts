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

it('opens selected studies, switches series requests and rejects mixed patients', async () => {
  const studies = ['a', 'b', 'c'].map((id, i) => ({
    id,
    studyUID: '1.2.' + i,
    patientKey: i === 2 ? 'other' : 'same',
    title: id,
    date: '20261201',
    count: 1,
  }))
  const request = vi.fn(async (path: string) => ({
    ok: true,
    json: async () => (path === '/api/studies' ? studies : []),
  }))
  vi.stubGlobal('fetch', request)
  const router = viewerRouter(createMemoryHistory())
  const wrapper = mount(App, { global: { plugins: [router] } })
  try {
    await flushPromises()
    expect(wrapper.find('input[type=checkbox]').exists()).toBe(false)
    expect(wrapper.get('.row').attributes('href')).toBe('/dicom/viewer?StudyInstanceUIDs=1.2.0')
    await router.push('/dicom/viewer?StudyInstanceUIDs=1.2.0&StudyInstanceUIDs=1.2.1')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(
      '/dicom/viewer?StudyInstanceUIDs=1.2.0&StudyInstanceUIDs=1.2.1'
    )
    expect(request).toHaveBeenLastCalledWith('/api/studies/a/series')
    const picker = wrapper.get('#study')
    ;(picker.element as HTMLSelectElement).selectedIndex = 1
    await picker.trigger('change')
    await flushPromises()
    expect(request).toHaveBeenLastCalledWith('/api/studies/b/series')
    request.mockClear()
    for (const id of ['1.2.2', '9.9.9']) {
      await router.push('/dicom/viewer?StudyInstanceUIDs=1.2.0&StudyInstanceUIDs=' + id)
      await flushPromises()
      expect(wrapper.text()).toContain('Cannot open link')
      expect(request).not.toHaveBeenCalled()
    }
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})

it('opens a direct 21-study link and loads only the newest study initially', async () => {
  const studies = Array.from({ length: 21 }, (_, i) => ({
    id: 's' + i,
    studyUID: '1.2.' + i,
    patientKey: 'same',
    title: 'Test',
    date: String(20261221 - i),
    count: 1,
  }))
  const request = vi.fn(async (path: string) => ({
    ok: true,
    json: async () => (path === '/api/studies' ? studies : []),
  }))
  vi.stubGlobal('fetch', request)
  const router = viewerRouter(createMemoryHistory())
  await router.push({
    path: '/dicom/viewer',
    query: { StudyInstanceUIDs: studies.map(s => s.studyUID).reverse() },
  })
  const wrapper = mount(App, { global: { plugins: [router] } })
  try {
    await flushPromises()
    expect(wrapper.findAll('#study option')).toHaveLength(21)
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith('/api/studies/s0/series')
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})

it('paginates by 50 independent studies and searches across pages', async () => {
  const studies = Array.from({ length: 51 }, (_, i) => ({
    id: String(i),
    patientKey: 'p' + i,
    receivedAt: '20261230T151520',
    patientName: 'Person ' + i,
    title: 'CT',
    date: '20261201',
    count: 1,
  }))
  if (studies[0]) studies.push({ ...studies[0], id: 'extra', receivedAt: '20261230T141520' })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => studies }))
  )
  const router = viewerRouter(createMemoryHistory())
  const wrapper = mount(App, { global: { plugins: [router] } })
  try {
    await flushPromises()
    expect(wrapper.findAll('.row')).toHaveLength(50)
    expect(wrapper.get('.table + nav').text()).toContain('Page 1 of 2')
    await wrapper.get('nav button:last-child').trigger('click')
    expect(wrapper.findAll('.row')).toHaveLength(2)
    expect(wrapper.get('.row').text()).toContain('Person 50')
    expect(wrapper.text()).toContain('2026-12-30 14:15:20')
    await wrapper.get('input[type=search]').setValue('Person 0')
    expect(wrapper.findAll('.row')).toHaveLength(2)
    expect(wrapper.findAll('.row strong').map(name => name.text())).toEqual([
      'Person 0',
      'Person 0',
    ])
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
