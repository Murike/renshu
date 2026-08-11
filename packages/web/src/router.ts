import { createRouter, createWebHistory } from "vue-router";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/exercise" },
    { path: "/register", name: "register", component: () => import("./views/RegisterView.vue") },
    { path: "/exercise", name: "exercise", component: () => import("./views/ExerciseView.vue") },
    { path: "/library", name: "library", component: () => import("./views/LibraryView.vue") },
    { path: "/stats", name: "stats", component: () => import("./views/StatsView.vue") },
  ],
});
