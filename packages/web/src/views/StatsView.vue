<script setup lang="ts">
import type { ExerciseMode } from "@renshu/shared";
import { computed, onMounted, ref } from "vue";
import { ApiRequestError } from "../api/client";
import { fetchStats, type Stats } from "../api/stats";

const MODE_LABELS: Record<ExerciseMode, string> = {
  romaji_to_kana: "Romaji → kana",
  focus_meaning: "Japanese → meaning",
  writing: "Translation → writing",
};

const stats = ref<Stats | null>(null);
const failure = ref<string | null>(null);

const load = async () => {
  failure.value = null;

  try {
    stats.value = (await fetchStats()).stats;
  } catch (error) {
    failure.value =
      error instanceof ApiRequestError ? error.message : "Could not load. Is the server running?";
  }
};

/** Share of reviews where recall was at least partial. Not a score — a hint about where to look. */
const recallRate = computed(() => {
  const reviews = stats.value?.reviews;
  if (reviews === undefined || reviews.total === 0) return null;

  return Math.round(((reviews.successCount + reviews.partialCount * 0.5) / reviews.total) * 100);
});

onMounted(load);
</script>

<template>
  <h1>Stats</h1>

  <p v-if="failure !== null" class="warning">{{ failure }}</p>
  <p v-else-if="stats === null" class="hint">Loading…</p>

  <template v-else>
    <section class="figures">
      <div class="figure">
        <strong>{{ stats.entries.total }}</strong>
        <span>entries</span>
        <small>{{ stats.entries.custom }} yours · {{ stats.entries.kana }} kana</small>
      </div>
      <div class="figure">
        <strong>{{ stats.cards.active }}</strong>
        <span>cards to practise</span>
        <small v-if="stats.cards.retired > 0">{{ stats.cards.retired }} retired</small>
      </div>
      <div class="figure">
        <strong>{{ stats.reviews.total }}</strong>
        <span>reviews</span>
        <small v-if="recallRate !== null">{{ recallRate }}% recalled</small>
      </div>
      <div class="figure">
        <strong>{{ stats.unseen }}</strong>
        <span>never seen</span>
      </div>
    </section>

    <h2>By mode</h2>
    <div class="scroller">
      <table>
        <thead>
          <tr>
            <th>Mode</th>
            <th>Cards</th>
            <th>Seen</th>
            <th>Reviews</th>
            <th>Got it</th>
            <th>Partly</th>
            <th>No idea</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="mode in stats.byMode" :key="mode.mode" :data-testid="`mode-${mode.mode}`">
            <td>{{ MODE_LABELS[mode.mode] }}</td>
            <td>{{ mode.cards }}</td>
            <td>{{ mode.seen }}</td>
            <td>{{ mode.reviews }}</td>
            <td>{{ mode.successCount }}</td>
            <td>{{ mode.partialCount }}</td>
            <td>{{ mode.failCount }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="hint">
      Every review is kept, so these are recomputable from the ledger rather than being the only
      copy.
    </p>
  </template>
</template>

<style scoped>
.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
}

.figure {
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.figure strong {
  font-size: 1.75rem;
  line-height: 1.1;
}

.figure span {
  font-size: 0.85rem;
  color: var(--muted);
}

.figure small {
  font-size: 0.75rem;
  color: var(--muted);
  opacity: 0.8;
}

h2 {
  font-size: 1rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin-bottom: 0.75rem;
}

/* Wide content scrolls inside its own container; the page body never scrolls sideways. */
.scroller {
  overflow-x: auto;
}

table {
  border-collapse: collapse;
  width: 100%;
  min-width: 34rem;
  font-size: 0.9rem;
}

th,
td {
  text-align: right;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--border);
}

th:first-child,
td:first-child {
  text-align: left;
}

th {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  font-weight: 500;
}

.warning {
  color: var(--accent);
  font-size: 0.9rem;
}

.hint {
  color: var(--muted);
  font-size: 0.85rem;
  margin-top: 1.5rem;
}
</style>
