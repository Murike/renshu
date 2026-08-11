<script setup lang="ts">
import { EXERCISE_MODES, GRADES, type ExerciseMode, type Grade } from "@renshu/shared";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ApiRequestError } from "../api/client";
import { fetchSession, submitReview, type ExerciseCard } from "../api/exercise";
import ExerciseCardView from "../components/ExerciseCardView.vue";
import RubyText from "../components/RubyText.vue";

const MODE_LABELS: Record<ExerciseMode, string> = {
  romaji_to_kana: "Romaji → kana",
  focus_meaning: "Japanese → meaning",
  writing: "Translation → writing",
};

const GRADE_LABELS: Record<Grade, string> = {
  success: "Got it",
  partial: "Partly",
  fail: "No idea",
};

const chosenModes = ref<ExerciseMode[]>([...EXERCISE_MODES]);
const kind = ref<"" | "kana" | "custom">("");
const size = ref(12);

const cards = ref<ExerciseCard[]>([]);
const position = ref(0);
const revealed = ref(false);
const submitting = ref(false);
const failure = ref<string | null>(null);
const graded = ref<{ card: ExerciseCard; grade: Grade }[]>([]);

const phase = computed<"setup" | "running" | "summary">(() => {
  if (cards.value.length === 0) return "setup";
  return position.value >= cards.value.length ? "summary" : "running";
});

const current = computed(() => cards.value[position.value]);

const start = async () => {
  failure.value = null;
  graded.value = [];
  position.value = 0;
  revealed.value = false;

  try {
    const response = await fetchSession({
      modes: chosenModes.value,
      ...(kind.value === "" ? {} : { kind: kind.value }),
      size: size.value,
    });

    cards.value = response.session.cards;
    if (cards.value.length === 0) {
      failure.value = "Nothing to practise with those filters yet. Register something first.";
    }
  } catch (error) {
    failure.value =
      error instanceof ApiRequestError ? error.message : "Could not start. Is the server running?";
  }
};

const reveal = () => {
  revealed.value = true;
};

/**
 * The grade is recorded before moving on, and a failure holds the card rather than advancing — a
 * silently dropped grade is worse than an interruption, because the telemetry is the point.
 */
const grade = async (value: Grade) => {
  const card = current.value;
  if (card === undefined || !revealed.value || submitting.value) return;

  submitting.value = true;
  failure.value = null;

  try {
    await submitReview(card.cardId, value);
    graded.value = [...graded.value, { card, grade: value }];
    position.value += 1;
    revealed.value = false;
  } catch (error) {
    failure.value =
      error instanceof ApiRequestError
        ? `Could not record that: ${error.message}`
        : "Could not record that grade. It has not been saved.";
  } finally {
    submitting.value = false;
  }
};

const restart = () => {
  cards.value = [];
  position.value = 0;
  revealed.value = false;
};

const toggleMode = (mode: ExerciseMode) => {
  chosenModes.value = chosenModes.value.includes(mode)
    ? chosenModes.value.filter((chosen) => chosen !== mode)
    : [...chosenModes.value, mode];
};

const tally = computed(() =>
  GRADES.map((value) => ({
    grade: value,
    count: graded.value.filter((entry) => entry.grade === value).length,
  })),
);

/** What was hard — the reason the telemetry exists. */
const struggled = computed(() => graded.value.filter((entry) => entry.grade !== "success"));

// Drilling is repetitive; a mouse round trip per card is the difference between using this daily
// and not.
const onKeydown = (event: KeyboardEvent) => {
  if (phase.value !== "running") return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === " ") {
    event.preventDefault();
    if (!revealed.value) reveal();
    return;
  }

  const shortcut = ["1", "2", "3"].indexOf(event.key);
  const chosen = shortcut === -1 ? undefined : GRADES[shortcut];
  if (chosen !== undefined && revealed.value) {
    event.preventDefault();
    void grade(chosen);
  }
};

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <h1>Practice</h1>

  <section v-if="phase === 'setup'" class="setup">
    <fieldset>
      <legend>Modes</legend>
      <label v-for="mode in EXERCISE_MODES" :key="mode" class="check">
        <input
          type="checkbox"
          :checked="chosenModes.includes(mode)"
          :data-testid="`mode-${mode}`"
          @change="toggleMode(mode)"
        />
        <span>{{ MODE_LABELS[mode] }}</span>
      </label>
    </fieldset>

    <label class="field">
      <span>Content</span>
      <select v-model="kind" data-testid="kind">
        <option value="">Everything</option>
        <option value="kana">Kana only</option>
        <option value="custom">My content only</option>
      </select>
    </label>

    <label class="field">
      <span>Cards in this session</span>
      <input v-model.number="size" type="number" min="1" max="100" />
    </label>

    <button type="button" :disabled="chosenModes.length === 0" data-testid="start" @click="start">
      Start
    </button>
    <p v-if="chosenModes.length === 0" class="hint">Pick at least one mode.</p>
    <p v-if="failure !== null" class="warning" data-testid="setup-failure">{{ failure }}</p>
  </section>

  <section v-else-if="phase === 'running' && current !== undefined">
    <p class="progress" data-testid="progress">Card {{ position + 1 }} of {{ cards.length }}</p>

    <ExerciseCardView
      :card="current"
      :revealed="revealed"
      :submitting="submitting"
      @reveal="reveal"
      @grade="grade"
    />

    <p v-if="failure !== null" class="warning" data-testid="grade-failure">{{ failure }}</p>
    <button type="button" class="quit" @click="restart">Stop this session</button>
  </section>

  <section v-else class="summary" data-testid="summary">
    <h2>Session done</h2>
    <p>{{ graded.length }} card{{ graded.length === 1 ? "" : "s" }} practised.</p>

    <ul class="tally">
      <li v-for="row in tally" :key="row.grade">
        <strong>{{ row.count }}</strong> {{ GRADE_LABELS[row.grade] }}
      </li>
    </ul>

    <template v-if="struggled.length > 0">
      <h2>Worth another look</h2>
      <ul class="struggled">
        <li v-for="entry in struggled" :key="entry.card.cardId">
          <RubyText :segments="entry.card.entry.segments" :focus="entry.card.entry.focus" />
          <span class="detail">
            {{ MODE_LABELS[entry.card.mode] }} — {{ GRADE_LABELS[entry.grade] }}
          </span>
        </li>
      </ul>
      <p class="hint">These come back sooner and more often.</p>
    </template>

    <button type="button" data-testid="again" @click="restart">Practise again</button>
  </section>
</template>

<style scoped>
section {
  margin-bottom: 2rem;
}

h2 {
  font-size: 1rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin: 1.5rem 0 0.75rem;
}

fieldset {
  border: 1px solid var(--border);
  border-radius: 0.4rem;
  margin: 0 0 1rem;
  padding: 0.75rem 1rem 1rem;
}

legend {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.15rem 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 1rem;
  max-width: 18rem;
}

.field > span {
  font-size: 0.85rem;
  color: var(--muted);
}

select,
input[type="number"] {
  border: 1px solid var(--border);
  border-radius: 0.35rem;
  background: var(--bg);
  color: var(--fg);
  font: inherit;
  padding: 0.5rem;
}

.progress {
  font-size: 0.8rem;
  color: var(--muted);
  margin: 0 0 0.75rem;
}

.quit {
  margin-top: 1rem;
  font-size: 0.85rem;
}

.tally {
  display: flex;
  gap: 1.5rem;
  list-style: none;
  padding: 0;
}

.tally strong {
  font-size: 1.5rem;
}

.struggled {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.struggled li {
  border-left: 2px solid var(--accent);
  padding-left: 0.75rem;
}

.detail {
  display: block;
  font-size: 0.8rem;
  color: var(--muted);
}

.warning {
  color: var(--accent);
  font-size: 0.9rem;
}

.hint {
  color: var(--muted);
  font-size: 0.85rem;
}
</style>
