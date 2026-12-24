import { createApp } from 'vue'
import App from './App.vue'
import { createWebHistory } from 'vue-router'
import { viewerRouter } from './viewer-router'
createApp(App).use(viewerRouter(createWebHistory())).mount('#app')
