import { createRouter, type RouterHistory } from 'vue-router'
import StudyList from './StudyList.vue'
import StudyViewer from './StudyViewer.vue'

export function viewerRouter(history: RouterHistory) {
  return createRouter({
    history,
    routes: [
      {
        path: '/',
        redirect: route =>
          /^#\/viewer\/[a-f0-9-]+$/.test(route.hash) ? '/dicom' + route.hash.slice(1) : '/dicom',
      },
      { path: '/dicom', component: StudyList },
      { path: '/dicom/viewer', component: StudyViewer },
      { path: '/dicom/viewer/:id', component: StudyViewer, props: true },
      { path: '/:pathMatch(.*)*', redirect: '/dicom' },
    ],
  })
}
