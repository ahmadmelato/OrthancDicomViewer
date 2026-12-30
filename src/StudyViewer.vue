<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue'
  import { useRoute } from 'vue-router'
  import { createSliceCache } from './slice-cache'
  import { useImageZoom } from './use-image-zoom'
  import { date, get, type Study } from './orthanc'
  const { zoom, x, y, magnify, resetZoom, start, move, end } = useImageZoom()

  const props = defineProps<{ studies: Study[]; id?: string }>()
  const query = useRoute().query.StudyInstanceUIDs
  function resolveStudies(): Study[] {
    if (props.id) return query === undefined ? props.studies.filter(s => s.id === props.id) : []
    const requested = new Set(Array.isArray(query) ? query : [query])
    const matches = props.studies.filter(s => s.studyUID && requested.has(s.studyUID))
    if (
      matches.length !== requested.size ||
      new Set(matches.map(s => s.studyUID)).size !== requested.size
    )
      return []
    if (
      matches.length > 1 &&
      matches.some(s => !s.patientKey || s.patientKey !== matches[0]?.patientKey)
    )
      return []
    return matches
  }
  const selectedStudies = resolveStudies()
  const current = ref(selectedStudies[0])
  type Series = Pick<Study, 'id' | 'title' | 'count'> & {
    number: string
    modality: string
    sample: string
  }
  const series = ref<Series[]>([]),
    active = ref<Series>()
  const slices = ref<string[]>([]),
    index = ref(0),
    mode = ref('auto'),
    invert = ref(false)
  const message = ref('Connecting to Orthanc…'),
    failed = ref(false),
    loading = ref(true)
  const cache = createSliceCache()
  const viewport = ref<HTMLDivElement>()
  const displayed = ref<number>()
  let direction = 1
  onBeforeUnmount(cache.clear)
  watch([slices, index, mode], ([frames, position, preset], [previous, last, oldPreset]) => {
    if (frames !== previous || preset !== oldPreset) {
      cache.clear()
      viewport.value?.replaceChildren()
      displayed.value = undefined
      direction = 1
    } else if (position !== last) direction = Math.sign(position - last)
    failed.value = false
    loading.value = true
    if (!frames[position]) return
    const offsets = [0, 1, -1, 2, -2, 3, 4, -3, 5, 6, 7, 8]
    const urls = offsets
      .map(offset => frames[position + offset * direction])
      .filter(Boolean)
      .map(path => '/api' + path + '/' + preset)
    cache.show(urls, image => {
      loading.value = false
      failed.value = !image
      if (image) {
        viewport.value?.replaceChildren(image)
        displayed.value = position
      } else {
        viewport.value?.replaceChildren()
        displayed.value = undefined
      }
    })
  })

  let version = 0
  onBeforeUnmount(() => {
    version++
  })
  async function loadStudy() {
    if (!current.value) {
      message.value = 'Cannot open link. Check study IDs, access and patient match.'
      return
    }
    const n = ++version
    reset()
    index.value = 0
    active.value = undefined
    series.value = []
    slices.value = []
    message.value = 'Opening study…'
    try {
      const rows = await get<Series[]>('studies/' + current.value.id + '/series')
      if (n !== version) return
      series.value = rows.sort((a, b) => Number(a.number) - Number(b.number))
      const start = series.value.find(s => s.count > 1) ?? series.value[0]
      if (start) await select(start)
      else message.value = 'No image series'
    } catch {
      if (n === version) message.value = 'Could not open study'
    }
  }
  function reset() {
    resetZoom()
    mode.value = 'auto'
    invert.value = false
  }
  async function select(s: Series) {
    if (!current.value) {
      message.value = 'Cannot open link. Check study IDs, access and patient match.'
      return
    }
    const n = ++version
    reset()
    index.value = 0
    active.value = s
    reset()
    slices.value = []
    message.value = 'Opening series…'
    try {
      const frames = await get<string[]>('series/' + s.id + '/ordered-slices')
      if (n !== version) return
      index.value = Math.floor(frames.length / 2)
      slices.value = frames
      message.value = frames.length ? '' : 'No images'
    } catch {
      if (n === version) message.value = 'Could not open series'
    }
  }
  function step(d: number) {
    index.value = Math.max(0, Math.min(slices.value.length - 1, index.value + d))
  }
  const panel = ref('series'),
    hidden = ref(false),
    menu = ref('')
  function toggle(name: string) {
    menu.value = menu.value === name ? '' : name
  }
  function tab(name: string) {
    panel.value = name
    hidden.value = false
    menu.value = ''
  }
  const icons = {
    case: 'M9 5H5v17h14V5h-4M8 6l4-4 4 4ZM10 11a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 19q4-8 8 0',
    images: 'M2 7v14h16M6 3h16v14H6zM8 14l4-5 2 2 3-4 4 7zM9 6h1',
    info: 'M5 2h14v20H5zM8 7h8M8 11h8M8 15h5',
    arrow: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 14l5-5 5 5',
    pointer: 'M3 10L20 3l-7 17-2-8z',
    zoom: 'M16 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 14l8 8M6 9h6M9 6v6',
    grid: 'M2 4h20v16H2zM12 4v16M2 12h20',
    more: 'M5 12h.1M12 12h.1M19 12h.1',
    stack: 'M3 3h12v12H3zM7 18h11V7M10 21h11V10',
  }
  loadStudy()
</script>
<template>
  <svg width="0" height="0" style="position: absolute">
    <defs><path v-for="(d, k) in icons" :id="k" :key="k" :d="d" /></defs>
  </svg>
  <main :class="{ hidden }" @keydown.esc="menu = ''" @click.self="menu = ''">
    <div class="rail">
      <button title="Study details" @click="tab('info')">
        <svg viewBox="0 0 24 24"><use href="#case" /></svg>
      </button>
      <div class="steps">
        <button title="Previous slice" :disabled="!index" @click="step(-1)">
          <svg viewBox="0 0 24 24"><use href="#arrow" /></svg>
        </button>
        <button title="Next slice" :disabled="index >= slices.length - 1" @click="step(1)">
          <svg style="transform: rotate(180deg)" viewBox="0 0 24 24"><use href="#arrow" /></svg>
        </button>
      </div>
    </div>
    <header>
      <span class="modality">
        {{ active?.modality === 'MR' ? 'MRI' : active?.modality || 'Studies' }}
      </span>
      <button
        title="Reset view"
        @click="
          () => {
            reset()
            menu = ''
          }
        "
      >
        <svg viewBox="0 0 24 24" fill="currentColor"><use href="#pointer" /></svg>
      </button>
      <button title="Zoom" :class="{ on: menu === 'zoom' }" @click="toggle('zoom')">
        <svg viewBox="0 0 24 24"><use href="#zoom" /></svg>
      </button>
      <button
        title="Toggle series panel"
        @click="
          () => {
            hidden = !hidden
            menu = ''
          }
        "
      >
        <svg viewBox="0 0 24 24"><use href="#grid" /></svg>
      </button>
      <button title="Image settings" @click="toggle('settings')">
        <svg viewBox="0 0 24 24" style="stroke-width: 2.6"><use href="#more" /></svg>
      </button>
    </header>
    <aside v-show="!hidden">
      <nav>
        <button
          v-for="name in ['series', 'info']"
          :key="name"
          :title="name"
          :class="{ on: panel === name }"
          @click="tab(name)"
        >
          <svg viewBox="0 0 24 24"><use :href="name === 'series' ? '#images' : '#info'" /></svg>
        </button>
      </nav>
      <div v-if="selectedStudies.length > 1" class="study-picker">
        <label for="study">Studies · {{ selectedStudies.length }}</label>
        <select id="study" v-model="current" @change="loadStudy()">
          <option v-for="(study, i) in selectedStudies" :key="study.id" :value="study">
            {{ i + 1 }} · {{ date(study.date) }} · {{ study.title }} · {{ study.count }} series
          </option>
        </select>
      </div>
      <div v-if="panel === 'series'" :key="current?.id" class="cards">
        <button
          v-for="s in series"
          :key="s.id"
          :class="{ active: s.id === active?.id }"
          :title="s.title + ' · ' + s.count"
          @click="
            () => {
              select(s)
              menu = ''
            }
          "
        >
          <img loading="lazy" alt="" :src="'/api/instances/' + s.sample + '/frames/0/thumb'" />
          <svg viewBox="0 0 24 24"><use href="#stack" /></svg>
          <span>{{ s.title }}</span>
        </button>
      </div>
      <section v-else>
        <strong dir="auto">{{ current?.patientName || '—' }}</strong>
        <p v-if="current?.title && current.title !== 'Untitled study'" dir="auto">
          {{ current.title }}
        </p>
        <p>{{ date(current?.date || '') }} · {{ series.length }} series</p>
        {{ active?.title }} · {{ displayed === undefined ? '–' : displayed + 1 }} /
        {{ slices.length }}
        <p>Scroll to browse · Pinch to zoom · Drag to pan</p>
        Educational review only
      </section>
    </aside>
    <div
      class="screen"
      tabindex="0"
      @click="menu = ''"
      @wheel.prevent="step(Math.sign($event.deltaY))"
      @keydown.down.prevent="step(1)"
      @keydown.up.prevent="step(-1)"
    >
      <div
        class="surface"
        v-show="displayed !== undefined"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @lostpointercapture="end"
      >
        <div
          ref="viewport"
          class="viewport"
          :style="{
            transform: 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')',
            filter: invert ? 'invert(1)' : '',
          }"
        />
      </div>
      <div v-if="message || failed">
        {{ message || 'Image unavailable' }}
        <button v-if="current" @click="loadStudy()">Retry</button>
      </div>
      <small v-else-if="loading">Loading {{ index + 1 }}…</small>
      <input
        v-if="slices.length > 1"
        v-model.number="index"
        type="range"
        aria-label="Slice"
        :title="index + 1 + ' / ' + slices.length"
        min="0"
        :max="slices.length - 1"
      />
    </div>
    <footer>
      <span> {{ current?.title }} &nbsp; · &nbsp; {{ date(current?.date || '') }} </span>
    </footer>
    <div v-if="menu" class="popup" :class="menu">
      <template v-if="menu === 'zoom'"
        ><button @click="magnify(-0.25)">−</button>{{ Math.round(zoom * 100) }}%<button
          @click="magnify(0.25)"
        >
          +
        </button></template
      >
      <template v-if="menu === 'settings'">
        <select aria-label="Window preset" v-model="mode">
          <option value="auto">Default window</option>
          <option value="lung">Lung</option>
          <option value="bone">Bone</option>
          <option value="brain">Brain</option>
          <option value="soft">Soft tissue</option>
        </select>
        <button :class="{ on: invert }" @click="invert = !invert">Invert</button
        ><button @click="reset">Reset view</button>
      </template>
    </div>
  </main>
</template>
<style scoped>
  main {
    height: 100dvh;
    display: grid;
    grid-template-columns: 87px 285px 16px minmax(0, 1fr);
    grid-template-rows: 56px minmax(0, 1fr) 52px;
    padding-right: 16px;
    position: relative;
  }
  button,
  select {
    color: inherit;
    background: none;
    border: none;
    font: inherit;
    cursor: pointer;
    padding: 0;
  }
  button {
    display: grid;
    place-items: center;
  }
  button:hover {
    color: white;
    background: #ffffff08;
  }
  button:disabled {
    opacity: 0.36;
  }
  button svg {
    width: 21px;
    height: 21px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.25;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  use[href='#pointer'],
  use[href='#stack'] {
    fill: currentColor;
  }
  .on,
  .on:hover {
    color: #ecb537;
  }
  header,
  footer,
  .rail,
  .steps,
  nav {
    display: flex;
    align-items: center;
  }
  header,
  footer {
    grid-column: 2/-1;
    justify-content: flex-end;
  }
  header {
    grid-row: 1;
    margin-right: -7px;
  }
  header button,
  .rail button {
    width: 43px;
    height: 44px;
  }
  .modality {
    margin-right: auto;
    color: #89a2ba;
  }
  .rail {
    grid-area: 1/1/-1/2;
    flex-direction: column;
    padding-top: 6px;
    gap: 12px;
  }
  .steps {
    flex-direction: column;
    gap: 14px;
    margin: auto;
    transform: translateY(25px);
  }
  aside,
  .screen {
    border: 1px solid #202225;
    border-radius: 4px;
  }
  aside {
    grid-area: 2/2;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  nav {
    border-bottom: 1px solid #202225;
    min-height: 57px;
  }
  nav button {
    flex: 1;
    height: 100%;
  }
  .study-picker {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 10px 14px;
    color: #ecb537;
  }
  .study-picker select {
    width: 100%;
    padding: 6px;
    background: #202224;
    color: white;
  }
  @media (max-width: 900px) {
    .study-picker {
      flex-direction: row;
      align-items: center;
      padding: 3px 8px;
      font-size: 12px;
      white-space: nowrap;
    }
    .study-picker select {
      min-width: 0;
    }
    .study-picker + .cards button {
      height: min(124px, calc(25dvh - 36px));
    }
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(2, 116px);
    gap: 12px;
    align-content: start;
    padding: 17px;
    overflow: auto;
  }
  .cards button {
    position: relative;
    background: #202224;
    font-size: 11px;
    line-height: 13px;
    height: 156px;
    grid-template-rows: 116px 40px;
    min-width: 0;
  }
  .cards img {
    width: 100%;
    height: 100%;
    background: black;
    object-fit: contain;
  }
  .cards svg {
    position: absolute;
    right: 2px;
    bottom: 42px;
    width: 15px;
    height: 15px;
    color: #bdbabc;
    filter: drop-shadow(0 0 1px black);
  }
  .cards span {
    padding: 0 9px;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .active:after {
    background: #ecb537;
    content: '';
    position: absolute;
    bottom: 30px;
    left: 5px;
    width: 5px;
    height: 5px;
  }
  .cards button:hover {
    background: #303337;
  }
  section {
    padding: 16px;
    overflow: auto;
    overflow-wrap: anywhere;
  }
  .screen {
    grid-area: 2/4;
    background: black;
    position: relative;
    overflow: hidden;
    display: grid;
    place-items: center;
  }
  .hidden .screen {
    grid-column: 2/-1;
  }
  .screen small {
    position: absolute;
    top: 10px;
    left: 12px;
    background: #0009;
    padding: 3px;
    pointer-events: none;
  }
  .surface {
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .surface,
  .viewport {
    position: absolute;
    inset: 0;
  }
  .screen :deep(img) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  input {
    position: absolute;
    right: 10px;
    margin: 0;
    writing-mode: vertical-lr;
    height: calc(100% - 20px);
    width: 8px;
    appearance: none;
    background: #202224;
    border-radius: 6px;
    cursor: pointer;
  }
  input::-webkit-slider-thumb {
    appearance: none;
    height: 5vh;
    width: 6px;
    background: #414447;
    border-radius: 6px;
  }
  input::-moz-range-thumb {
    height: 5vh;
    width: 6px;
    background: #414447;
    border: none;
  }
  footer {
    grid-row: -2;
    color: #3774ad;
    overflow: hidden;
  }
  footer span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .popup {
    position: absolute;
    top: 56px;
    right: 16px;
    max-height: 75dvh;
    overflow: auto;
    background: #191b1e;
    border: 1px solid #33363a;
    box-shadow: 0 10px 32px #0009;
    border-radius: 6px;
    padding: 10px;
  }
  .popup button,
  .popup select {
    display: block;
    padding: 10px;
    text-align: left;
    width: 100%;
  }
  select {
    background: #202224;
  }
  .zoom {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  @media (max-width: 900px) {
    main {
      grid-template-columns: 56px minmax(0, 1fr);
      grid-template-rows: 56px minmax(0, 1fr) 16px min(174px, 25dvh) 55px;
      padding: 0;
    }
    header {
      margin: 0;
    }
    .screen {
      grid-area: 2/2;
    }
    aside {
      grid-area: 4/2;
      justify-content: center;
    }
    nav {
      position: absolute;
      left: 0;
      bottom: 55px;
      width: 56px;
      height: min(174px, 25dvh);
      flex-direction: column;
      border: none;
    }
    nav button {
      width: 100%;
    }
    .cards {
      display: flex;
      padding: 0 17px;
      overflow: auto;
    }
    .cards button {
      flex: 0 0 88px;
      height: min(128px, 23dvh);
      grid-template-rows: minmax(0, 1fr) 40px;
    }
    .steps {
      margin: auto 0;
      transform: translateY(-13vh);
    }
    .hidden .screen {
      grid-row: 2/5;
    }
    input {
      right: 7px;
    }
  }
  @media (max-height: 580px) {
    .steps {
      transform: none;
      gap: 0;
      margin: 0;
    }
    main {
      grid-template-rows: 44px minmax(0, 1fr) 32px;
    }
    .rail {
      gap: 0;
      padding: 0;
    }
  }
  @media (max-height: 580px) and (max-width: 900px) {
    main {
      grid-template-rows: 44px minmax(0, 1fr) 4px 96px 28px;
    }
    nav {
      bottom: 28px;
      height: 96px;
    }
    .cards button {
      height: 88px;
      flex-basis: 70px;
      grid-template-rows: 60px 28px;
    }
    .cards svg {
      bottom: 30px;
    }
    .active:after {
      background: #ecb537;
      bottom: 22px;
    }
  }
</style>
