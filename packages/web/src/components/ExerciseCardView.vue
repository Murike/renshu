<script setup lang="ts">
import { GRADES, type Grade, type Script } from "@renshu/shared";
import { computed } from "vue";
import type { ExerciseCard } from "../api/exercise";
import RubyText from "./RubyText.vue";

const props = defineProps<{
  card: ExerciseCard;
  revealed: boolean;
  submitting: boolean;
}>();

defineEmits<{ reveal: []; grade: [Grade] }>();

const ASKS: Record<ExerciseCard["mode"], string> = {
  romaji_to_kana: "Write this in kana",
  focus_meaning: "What does the highlighted part mean?",
  writing: "Write this in Japanese, by hand",
};

/** Shown in the script's own writing, which is quicker to recognise mid-drill than the romaji name. */
const SCRIPT_LABELS: Record<Script, string> = {
  hiragana: "ひらがな",
  katakana: "カタカナ",
};

/**
 * Seeded kana are one card per script, so か and カ share the prompt `ka`. The ask names the script
 * whenever the entry pins one; registered content does not, because its reading is the user's own
 * furigana and may mix scripts.
 */
const ask = computed(() => {
  const prompt = props.card.prompt;
  if (prompt.mode !== "romaji_to_kana" || prompt.script === null) return ASKS[props.card.mode];

  return `Write this in ${prompt.script}`;
});

const GRADE_LABELS: Record<Grade, string> = {
  success: "Got it",
  partial: "Partly",
  fail: "No idea",
};

/** The expected answer, emphasised per mode. The platform never checks it — the user judges. */
const expected = computed(() => {
  switch (props.card.mode) {
    case "romaji_to_kana":
      return { label: "The kana", value: props.card.entry.reading };
    case "focus_meaning":
      return { label: "Meaning of the focus", value: props.card.entry.focusTranslation ?? "—" };
    case "writing":
      return { label: "The Japanese", value: props.card.entry.sourceText };
  }
});

const seen = computed(() => {
  const tally = props.card.tally;
  if (tally === null) return "First time";

  const total = tally.successCount + tally.partialCount + tally.failCount;
  return `Seen ${total}× · ${tally.successCount}/${tally.partialCount}/${tally.failCount}`;
});
</script>

<template>
  <article class="card">
    <header>
      <span class="mode">{{ ask }}</span>
      <span class="tally">{{ seen }}</span>
    </header>

    <div class="prompt">
      <div v-if="card.prompt.mode === 'romaji_to_kana'" class="romaji-prompt">
        <span
          v-if="card.prompt.script !== null"
          class="script"
          data-testid="script-chip"
          :lang="'ja'"
        >
          {{ SCRIPT_LABELS[card.prompt.script] }}
        </span>
        <p class="romaji">{{ card.prompt.romaji }}</p>
      </div>

      <!-- The focus keeps no furigana here: reading it is the exercise. The server strips it. -->
      <RubyText
        v-else-if="card.prompt.mode === 'focus_meaning'"
        :segments="card.prompt.segments"
        :focus="card.prompt.focus"
      />

      <p v-else class="translation">{{ card.prompt.translation }}</p>
    </div>

    <!-- Grading is not merely discouraged before revealing: the buttons do not exist yet. -->
    <button
      v-if="!revealed"
      type="button"
      class="reveal"
      data-testid="reveal"
      @click="$emit('reveal')"
    >
      Reveal <kbd>space</kbd>
    </button>

    <template v-else>
      <section class="answer" data-testid="answer">
        <p class="expected">
          <span class="answer-label">{{ expected.label }}</span>
          <strong>{{ expected.value }}</strong>
        </p>

        <RubyText :segments="card.entry.segments" :focus="card.entry.focus" />

        <dl>
          <dt>Reading</dt>
          <dd>{{ card.entry.reading }}</dd>
          <dt>Romaji</dt>
          <dd>{{ card.entry.romaji }}</dd>
          <template v-if="card.entry.focusAnswer !== null">
            <dt>Your target</dt>
            <dd>{{ card.entry.focusAnswer }}</dd>
          </template>
          <template v-if="card.entry.translation !== null">
            <dt>Translation</dt>
            <dd>{{ card.entry.translation }}</dd>
          </template>
          <template v-if="card.entry.focusTranslation !== null">
            <dt>Focus</dt>
            <dd>{{ card.entry.focusText }} — {{ card.entry.focusTranslation }}</dd>
          </template>
        </dl>
      </section>

      <!-- Three equals, not "correct" plus two apologies. `partial` is the most common honest
           answer and is as easy to hit as the others. -->
      <div class="grades">
        <button
          v-for="(grade, index) in GRADES"
          :key="grade"
          type="button"
          :class="['grade', grade]"
          :disabled="submitting"
          :data-testid="`grade-${grade}`"
          @click="$emit('grade', grade)"
        >
          {{ GRADE_LABELS[grade] }} <kbd>{{ index + 1 }}</kbd>
        </button>
      </div>
    </template>
  </article>
</template>

<style scoped>
.card {
  border: 1px solid var(--border);
  border-radius: 0.6rem;
  padding: 1.5rem;
}

header {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.8rem;
  color: var(--muted);
  margin-bottom: 1.5rem;
}

.prompt {
  min-height: 5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.romaji-prompt {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.script {
  font-size: 0.9rem;
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  border-radius: 1rem;
  padding: 0.1rem 0.7rem;
}

.romaji {
  font-size: 2.25rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
  letter-spacing: 0.02em;
  margin: 0;
}

.translation {
  font-size: 1.5rem;
  margin: 0;
}

.reveal {
  display: block;
  width: 100%;
  margin-top: 1.5rem;
  padding: 0.75rem;
  font-size: 1rem;
}

.answer {
  margin-top: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px dashed var(--border);
  text-align: center;
}

.expected {
  margin: 0 0 0.75rem;
}

.answer-label {
  display: block;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.expected strong {
  font-size: 1.75rem;
}

.answer dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.2rem 1rem;
  margin: 1.25rem 0 0;
  text-align: left;
  font-size: 0.9rem;
}

.answer dt {
  color: var(--muted);
}

.answer dd {
  margin: 0;
}

.grades {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-top: 1.5rem;
}

.grade {
  padding: 0.75rem 0.5rem;
}

.grade.success:hover:not(:disabled) {
  border-color: #3f8f5f;
}

.grade.fail:hover:not(:disabled) {
  border-color: var(--accent);
}

kbd {
  font-size: 0.7rem;
  color: var(--muted);
  border: 1px solid var(--border);
  border-radius: 0.2rem;
  padding: 0 0.25rem;
  margin-left: 0.35rem;
}
</style>
