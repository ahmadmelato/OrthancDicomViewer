<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { date, type Study } from './orthanc'
  const props = defineProps<{ studies: Study[] }>()
  defineEmits(['refresh'])
  const search = ref(''),
    day = ref('')
  function studyLink(study: Study) {
    return study.studyUID
      ? { path: '/dicom/viewer', query: { StudyInstanceUIDs: study.studyUID } }
      : '/dicom/viewer/' + study.id
  }
  const rows = computed(() => {
    return props.studies.filter(
      s =>
        (!day.value || received(s.receivedAt).slice(0, 10) === day.value) &&
        ((s.patientName || '') + ' ' + s.title + ' ' + s.id + ' ' + date(s.date))
          .toLowerCase()
          .includes(search.value.trim().toLowerCase())
    )
  })
  const pageSize = 50
  const page = ref(1)
  const pages = computed(() => Math.ceil(rows.value.length / pageSize))
  const visible = computed(() =>
    rows.value.slice((page.value - 1) * pageSize, page.value * pageSize)
  )
  watch([search, day, () => props.studies], () => {
    page.value = 1
  })
  function received(value?: string) {
    const parts = value?.match(/^(\d{8})T(\d{2})(\d{2})(\d{2})/)
    return parts ? date(parts[1] ?? '') + ' ' + parts[2] + ':' + parts[3] + ':' + parts[4] : '—'
  }
  function clearFilters() {
    search.value = ''
    day.value = ''
  }
</script>
<template>
  <div class="worklist">
    <header>
      <strong>Dicom<span>View</span></strong
      ><small>● &nbsp; Orthanc</small>
    </header>
    <main>
      <div class="title">
        <h1>
          Studies <span>{{ rows.length }}</span>
        </h1>
        <button @click="$emit('refresh')">↻ &nbsp; Refresh</button>
      </div>
      <div class="filters">
        <input
          type="search"
          v-model="search"
          placeholder="Search patient name, description or study ID"
          aria-label="Search studies"
        />
        <input type="date" v-model="day" aria-label="Received date" title="Received date" />
        <button @click="clearFilters">Clear</button>
      </div>
      <div class="table">
        <div class="columns">
          <span>Received ↓</span><span>Patient name</span><span>Description</span
          ><span>Study ID</span><span>Series</span><span />
        </div>

        <RouterLink v-for="s in visible" :key="s.id" class="row" :to="studyLink(s)">
          <time
            >{{ received(s.receivedAt) }}<small>Study: {{ date(s.date) || '—' }}</small></time
          ><strong dir="auto">{{ s.patientName || '—' }}</strong
          ><span class="description">{{ s.title }}</span
          ><code :title="s.id">{{ s.id.slice(0, 8) }}</code
          ><span>{{ s.count }}</span
          ><b>Open ›</b>
        </RouterLink>
        <p v-if="!rows.length">No matching studies</p>
      </div>
      <nav v-if="pages > 1" aria-label="Study pages">
        <button :disabled="page === 1" @click="page--">‹ Previous</button>
        <span aria-live="polite"
          >Page {{ page }} of {{ pages
          }}<small
            >{{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, rows.length) }} /
            {{ rows.length }}</small
          ></span
        >
        <button :disabled="page === pages" @click="page++">Next ›</button>
      </nav>
    </main>
  </div>
</template>
<style scoped>
  nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-top: 18px;
    text-align: center;
  }
  nav small {
    display: block;
    font-size: 12px;
    margin-top: 3px;
  }
  nav button {
    padding: 8px;
  }
  nav button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .worklist {
    min-height: 100dvh;
    background: #101318;
    color: #b9c4d0;
  }
  header,
  .title,
  .filters {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  header {
    height: 62px;
    padding: 0 4%;
    background: #171c22;
    border-bottom: 1px solid #2a323c;
    font-size: 21px;
    color: white;
  }
  header span,
  .row b {
    color: #ecb537;
  }
  small {
    font-size: 13px;
    color: #78caba;
  }
  main {
    margin: auto;
    width: min(92%, 1350px);
    padding: 32px 0;
  }
  h1 {
    color: #eff4fa;
    font-size: 25px;
    margin: 0;
  }
  h1 span {
    color: #98a9bb;
    font-size: 16px;
    margin-left: 6px;
  }
  button,
  input {
    background: #1c232b;
    color: inherit;
    border: 1px solid #343f4b;
    border-radius: 5px;
    padding: 10px 14px;
    font: inherit;
    min-width: 0;
  }
  button {
    cursor: pointer;
  }
  .filters {
    margin: 24px 0;
    flex-wrap: wrap;
  }
  input[type='search'] {
    flex: 1 1 280px;
  }
  .table {
    border: 1px solid #2b3440;
    border-radius: 7px;
    overflow: hidden;
  }
  time small {
    display: block;
    color: #98a9bb;
  }
  .columns,
  .row {
    display: grid;
    grid-template-columns: minmax(155px, 1fr) 2fr 1.6fr minmax(76px, 1fr) 0.6fr 64px;
    align-items: center;
    gap: 14px;
    padding: 16px 20px;
  }
  .columns {
    background: #202832;
    font-size: 13px;
  }

  .row {
    background: #151a20;
    text-decoration: none;
    color: inherit;
    border-top: 1px solid #28303a;
  }
  .row:hover,
  .row:focus-visible,
  button:hover {
    background: #23303d;
    color: white;
  }
  .description {
    overflow-wrap: anywhere;
  }
  .row strong {
    color: #e2e9f1;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .row b {
    text-align: right;
    font-weight: 500;
  }
  p {
    text-align: center;
  }
  @media (max-width: 720px) {
    .columns,
    .row {
      grid-template-columns: 1fr 60px 50px;
      gap: 8px;
      padding: 12px;
    }
    .columns span:nth-child(2),
    .columns span:nth-child(3),
    .columns span:nth-child(4),
    code {
      display: none;
    }
    .description {
      grid-row: 3;
      grid-column: 1/-1;
      font-size: 12px;
    }
    .row strong {
      grid-row: 2;
      grid-column: 1/-1;
    }
  }
</style>
