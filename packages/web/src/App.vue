<script setup lang="ts">
import { RouterLink, RouterView } from "vue-router";
</script>

<template>
  <header class="app-header">
    <span class="brand">練習</span>
    <nav>
      <RouterLink to="/exercise">Exercise</RouterLink>
      <RouterLink to="/register">Register</RouterLink>
      <RouterLink to="/library">Library</RouterLink>
      <RouterLink to="/stats">Stats</RouterLink>
    </nav>
  </header>

  <main>
    <RouterView />
  </main>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: baseline;
  gap: 2rem;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border);
}

.brand {
  font-size: 1.5rem;
  font-weight: 600;
}

nav {
  display: flex;
  gap: 1.25rem;
}

nav a {
  color: var(--muted);
  text-decoration: none;
}

nav a:hover,
nav a.router-link-active {
  color: var(--fg);
}

main {
  padding: 2rem 1.5rem;
  max-width: 52rem;
  margin: 0 auto;
}
</style>
