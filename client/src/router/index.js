import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../views/HomeView.vue')
    },
    {
      path: '/room/:roomId',
      name: 'room',
      component: () => import('../views/RoomView.vue')
    },
    {
      path: '/gallery',
      name: 'gallery',
      component: () => import('../views/GalleryView.vue')
    },
    {
      path: '/gallery/playback/:id',
      name: 'playback',
      component: () => import('../views/PlaybackView.vue')
    }
  ]
})

export default router
