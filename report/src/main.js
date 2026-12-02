import { createApp } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';
import App from './App.vue';
import './style.css';

import ReportHome from './views/ReportHome.vue';
import SectionView from './views/SectionView.vue';
import PresentationView from './views/PresentationView.vue';
import PrintView from './views/PrintView.vue';

const routes = [
  { path: '/', component: ReportHome },
  { path: '/s/:id', component: SectionView },
  { path: '/website-guide', redirect: '/s/15' },
  { path: '/presentation', component: PresentationView },
  { path: '/print', component: PrintView },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

createApp(App).use(router).mount('#app');
