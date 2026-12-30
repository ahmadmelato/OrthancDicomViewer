<script setup lang="ts">
  import { ref } from 'vue'
  import { get, type Study } from './orthanc'
  const studies = ref<Study[]>([])
  const message = ref('')
  const connecting = ref(false)
  async function connect() {
    connecting.value = true
    studies.value = []
    message.value = 'Connecting to Orthanc…'
    try {
      studies.value = await get<Study[]>('studies')
      message.value = studies.value.length ? '' : 'No studies found'
    } catch (error) {
      message.value =
        error instanceof Error && error.name === 'Error'
          ? error.message
          : 'Cannot connect to Orthanc'
    } finally {
      connecting.value = false
    }
  }

  connect()
</script>
<template>
  <div v-if="message || connecting" class="status" role="status">
    <p>{{ message }}</p>
    <button v-if="!connecting" class="retry" @click="connect">Retry</button>
  </div>
  <RouterView v-else v-slot="{ Component, route }">
    <component :is="Component" :key="route.fullPath" :studies="studies" @refresh="connect" />
  </RouterView>
</template>
<style>
  * {
    box-sizing: border-box;
    scrollbar-color: #414447 #202224;
    scrollbar-width: thin;
  }
  body {
    margin: 0;
    background: #0e0f11;
    color: #999fa5;
    font:
      14px system-ui,
      sans-serif;
    color-scheme: dark;
  }

  .status {
    padding: 20vh 20px;
    text-align: center;
  }
  .retry {
    padding: 10px 20px;
    cursor: pointer;
  }
</style>
