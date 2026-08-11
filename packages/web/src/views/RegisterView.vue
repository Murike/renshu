<script setup lang="ts">
import { deriveContent, segmentize, type FocusRange, type Segment } from "@renshu/shared";
import { computed, ref } from "vue";
import { createEntry, type CreatedEntry } from "../api/entries";
import { ApiRequestError } from "../api/client";
import RubyText from "../components/RubyText.vue";
import SegmentEditor from "../components/SegmentEditor.vue";

const pasted = ref("");
const segments = ref<Segment[]>([]);
const focus = ref<FocusRange | null>(null);

const focusAnswer = ref("");
const translation = ref("");
const focusTranslation = ref("");
const tags = ref("");
const notes = ref("");

const saving = ref(false);
const saved = ref<CreatedEntry | null>(null);
const failure = ref<string | null>(null);

/**
 * Derived locally with the same `@renshu/shared` functions the server stores with, so the preview
 * cannot disagree with the stored row and there is no request per keystroke. `POST
 * /api/entries/preview` exposes the same derivation for callers that are not this app.
 */
const derived = computed(() =>
  segments.value.length === 0
    ? null
    : deriveContent(segments.value, focus.value ?? { start: 0, end: segments.value.length }),
);

const unreadCharacters = computed(
  () => derived.value?.warnings.flatMap((warning) => warning.characters) ?? [],
);

const missing = computed(() => {
  const problems: string[] = [];
  if (segments.value.length === 0) problems.push("paste some Japanese");
  if (focus.value === null) problems.push("choose a focus");
  if (focusAnswer.value.trim() === "") problems.push("give the answer");
  if (translation.value.trim() === "") problems.push("translate the sentence");
  if (focusTranslation.value.trim() === "") problems.push("translate the focus");
  return problems;
});

const canSave = computed(() => missing.value.length === 0 && !saving.value);

const takePaste = () => {
  segments.value = segmentize(pasted.value.trim());
  focus.value = null;
  saved.value = null;
};

const reset = () => {
  pasted.value = "";
  segments.value = [];
  focus.value = null;
  focusAnswer.value = "";
  translation.value = "";
  focusTranslation.value = "";
  tags.value = "";
  notes.value = "";
};

const save = async () => {
  const range = focus.value;
  if (range === null) return;

  saving.value = true;
  failure.value = null;

  try {
    saved.value = await createEntry({
      segments: segments.value,
      focus: range,
      focusAnswer: focusAnswer.value.trim(),
      translation: translation.value.trim(),
      focusTranslation: focusTranslation.value.trim(),
      tags: tags.value
        .split(",")
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
      ...(notes.value.trim() === "" ? {} : { notes: notes.value.trim() }),
    });
    reset();
  } catch (error) {
    failure.value =
      error instanceof ApiRequestError ? error.message : "Could not save. Is the server running?";
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <h1>Register content</h1>

  <section>
    <label class="field">
      <span>Paste a word or a sentence</span>
      <textarea
        v-model="pasted"
        rows="2"
        class="jp-input"
        placeholder="今日は暑いです"
        @blur="takePaste"
      />
    </label>
    <button type="button" :disabled="pasted.trim() === ''" @click="takePaste">
      {{ segments.length === 0 ? "Break into symbols" : "Start over from this text" }}
    </button>
  </section>

  <section v-if="segments.length > 0">
    <h2>Readings and focus</h2>
    <SegmentEditor
      :segments="segments"
      :focus="focus"
      @update:segments="segments = $event"
      @update:focus="focus = $event"
    />
  </section>

  <section v-if="derived !== null" class="preview">
    <h2>Preview</h2>
    <RubyText :segments="segments" :focus="focus" />
    <dl>
      <dt>Reading</dt>
      <dd>{{ derived.reading }}</dd>
      <dt>Romaji</dt>
      <dd>{{ derived.romaji }}</dd>
      <dt>Focus</dt>
      <dd>{{ focus === null ? "— not chosen yet —" : derived.focusText }}</dd>
    </dl>
    <p v-if="unreadCharacters.length > 0" class="warning" data-testid="unread-warning">
      No reading yet for {{ unreadCharacters.join(" ") }}. You can save anyway.
    </p>
  </section>

  <section v-if="segments.length > 0">
    <h2>Meaning</h2>
    <label class="field">
      <span>The answer — what you want to be able to produce</span>
      <input v-model="focusAnswer" type="text" class="jp-input" placeholder="あつい" />
    </label>
    <label class="field">
      <span>Translation of the whole text</span>
      <input v-model="translation" type="text" placeholder="It's hot today" />
    </label>
    <label class="field">
      <span>Translation of the focus</span>
      <input v-model="focusTranslation" type="text" placeholder="hot" />
    </label>
    <label class="field">
      <span>Tags, comma separated <em>(optional)</em></span>
      <input v-model="tags" type="text" placeholder="weather, games" />
    </label>
    <label class="field">
      <span>Notes <em>(optional)</em></span>
      <input v-model="notes" type="text" placeholder="from a visual novel" />
    </label>
  </section>

  <section v-if="segments.length > 0" class="actions">
    <button type="button" :disabled="!canSave" data-testid="save" @click="save">
      {{ saving ? "Saving…" : "Save entry" }}
    </button>
    <p v-if="missing.length > 0" class="hint">Still to do: {{ missing.join(", ") }}.</p>
    <p v-if="failure !== null" class="warning">{{ failure }}</p>
  </section>

  <section v-if="saved !== null" class="saved" data-testid="saved">
    <h2>Saved</h2>
    <p>
      <strong>{{ saved.entry.sourceText }}</strong> — {{ saved.entry.romaji }}
    </p>
    <p>Ready to practise as: {{ saved.cards.created.join(", ") }}.</p>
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
  margin-bottom: 0.75rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.75rem;
}

.field > span {
  font-size: 0.85rem;
  color: var(--muted);
}

.field em {
  font-style: normal;
  opacity: 0.7;
}

input,
textarea {
  border: 1px solid var(--border);
  border-radius: 0.35rem;
  background: var(--bg);
  color: var(--fg);
  font: inherit;
  padding: 0.5rem;
}

input:focus,
textarea:focus {
  outline: 1px solid var(--accent);
  border-color: var(--accent);
}

.jp-input {
  font-size: 1.25rem;
}

.preview dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  margin: 1rem 0 0;
  font-size: 0.9rem;
}

.preview dt {
  color: var(--muted);
}

.preview dd {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.warning {
  color: var(--accent);
  font-size: 0.9rem;
}

.hint {
  color: var(--muted);
  font-size: 0.85rem;
}

.actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.saved {
  border-left: 3px solid var(--accent);
  padding-left: 1rem;
}
</style>
