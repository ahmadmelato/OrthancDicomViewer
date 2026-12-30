<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { date, type Study } from './orthanc'
  const props = defineProps<{ studies: Study[] }>()
  defineEmits(['refresh'])
  const search = ref(''),
    day = ref(''),
    newest = ref(true)
  const selected = ref<Study[]>([])
  function studyLink(items: Study[]) {
    const first = items[0]
    return first?.studyUID
      ? { path: '/dicom/viewer', query: { StudyInstanceUIDs: items.map(s => s.studyUID) } }
      : '/dicom/viewer/' + first?.id
  }
  const rows = computed(() => {
    const matches = props.studies.filter(
      s =>
        (!day.value || date(s.date) === day.value) &&
        ((s.patientName || '') + ' ' + s.title + ' ' + s.id + ' ' + date(s.date))
          .toLowerCase()
          .includes(search.value.trim().toLowerCase())
    )
    return newest.value ? matches : matches.reverse()
  })
  const pageSize = 50
  const page = ref(1)
  const patients = computed(() => {
    const groups = new Map<string, Study[]>()
    for (const study of rows.value) {
      const key = study.patientKey || 'study:' + study.id
      const group = groups.get(key)
      if (group) group.push(study)
      else groups.set(key, [study])
    }
    return Array.from(groups.values())
  })
  const pages = computed(() => Math.ceil(patients.value.length / pageSize))
  const visible = computed(() =>
    patients.value.slice((page.value - 1) * pageSize, page.value * pageSize)
  )
  watch([search, day, newest, () => props.studies], () => {
    page.value = 1
  })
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
          Patients <span>{{ patients.length }}</span>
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
        <input type="date" v-model="day" aria-label="Study date" />
        <RouterLink v-if="selected.length" class="open-selected" :to="studyLink(selected)"
          >Open selected ({{ selected.length }})</RouterLink
        >
        <button v-if="selected.length" @click="selected = []">Deselect all</button>
        <button @click="clearFilters">Clear</button>
      </div>
      <nav v-if="pages > 1" aria-label="Patient pages">
        <button :disabled="page === 1" @click="page--">‹ Previous</button>
        <span aria-live="polite"
          >{{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, patients.length) }} /
          {{ patients.length }}</span
        >
        <button :disabled="page === pages" @click="page++">Next ›</button>
      </nav>
      <div class="table">
        <div class="columns">
          <button @click="newest = !newest">Study date {{ newest ? '↓' : '↑' }}</button
          ><span>Patient name</span><span>Description</span><span>Study ID</span><span>Series</span
          ><span />
        </div>
        <div v-for="group in visible" :key="group[0]?.id" class="patient">
          <div v-for="(s, i) in group" :key="s.id" class="entry">
            <input
              type="checkbox"
              v-model="selected"
              :value="s"
              :aria-label="'Select ' + s.title + ' ' + s.date"
              :disabled="
                !s.studyUID ||
                !s.patientKey ||
                (selected.length > 0 && selected[0]?.patientKey !== s.patientKey)
              "
            />
            <RouterLink class="row" :to="studyLink([s])">
              <time>{{ date(s.date) || '—' }}</time><strong dir="auto">{{
                i === 0 ? s.patientName || '—' : '↳'
              }}</strong
              ><span class="description">{{ s.title }}</span
              ><code :title="s.id">{{ s.id.slice(0, 8) }}</code
              ><span>{{ s.count }}</span
              ><b>Open ›</b>
            </RouterLink>
          </div>
        </div>
        <p v-if="!rows.length">No matching studies</p>
      </div>
    </main>
  </div>
</template>
<style scoped>
  nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-bottom: 18px;
  }
  nav button {
    padding: 8px;
  }
  nav button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .patient + .patient {
    border-top: 1px solid #394654;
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
  .entry {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    background: #151a20;
    align-items: center;
  }
  .entry input {
    accent-color: #ecb537;
    justify-self: end;
    width: 16px;
    height: 16px;
  }
  .open-selected {
    color: #ecb537;
  }
  .table .columns {
    padding-left: 54px;
  }
  .table {
    border: 1px solid #2b3440;
    border-radius: 7px;
    overflow: hidden;
  }
  .columns,
  .row {
    display: grid;
    grid-template-columns: minmax(102px, 1fr) 2fr 1.6fr minmax(76px, 1fr) 0.6fr 64px;
    align-items: center;
    gap: 14px;
    padding: 16px 20px;
  }
  .columns {
    background: #202832;
    font-size: 13px;
  }
  .columns button {
    background: none;
    border: 0;
    text-align: left;
    padding: 0;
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
