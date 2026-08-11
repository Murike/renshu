<script setup lang="ts">
import {
  mergeSegments,
  mergeWithFocus,
  splitWithFocus,
  type FocusRange,
  type Segment,
} from "@renshu/shared";
import { computed, ref } from "vue";

/**
 * Per-symbol furigana with merging. Its contract is written down in the `frontend` skill; the two
 * rules that matter are that a chip is a *grapheme* (never `split("")`), and that any structural
 * change carries the focus range with it via the shared helpers — a merge or split before the focus
 * shifts indices, and moving the focus silently is the bug this component exists to avoid.
 */
const props = defineProps<{
  segments: readonly Segment[];
  focus: FocusRange | null;
}>();

const emit = defineEmits<{
  "update:segments": [Segment[]];
  "update:focus": [FocusRange | null];
}>();

/** One selection concept drives both actions: merge it, or make it the focus. */
const selected = ref<Set<number>>(new Set());

const selectedRange = computed<FocusRange | null>(() => {
  if (selected.value.size === 0) return null;

  const indices = [...selected.value].toSorted((a, b) => a - b);
  const first = indices[0] ?? 0;
  const last = indices[indices.length - 1] ?? 0;

  // Only a contiguous run can be merged or made the focus.
  return last - first + 1 === indices.length ? { start: first, end: last + 1 } : null;
});

const canMerge = computed(() => selectedRange.value !== null && selected.value.size >= 2);
const canSetFocus = computed(() => selectedRange.value !== null);
const isSplittable = (segment: Segment) => [...segment.text].length > 1;

const inFocus = (index: number): boolean =>
  props.focus !== null && index >= props.focus.start && index < props.focus.end;

const toggle = (index: number) => {
  const next = new Set(selected.value);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  selected.value = next;
};

const setReading = (index: number, value: string) => {
  const reading = value.trim();

  emit(
    "update:segments",
    props.segments.map((segment, at) =>
      at === index
        ? // An empty input means "no reading", not an empty one.
          reading === ""
          ? { text: segment.text }
          : { text: segment.text, reading }
        : { ...segment },
    ),
  );
};

const merge = () => {
  const range = selectedRange.value;
  if (range === null || range.end - range.start < 2) return;

  if (props.focus === null) {
    emit("update:segments", mergeSegments(props.segments, range));
  } else {
    const result = mergeWithFocus(props.segments, props.focus, range);
    emit("update:segments", result.segments);
    emit("update:focus", result.focus);
  }

  selected.value = new Set();
};

const split = (index: number) => {
  if (props.focus === null) {
    emit("update:segments", splitWithFocus(props.segments, { start: 0, end: 1 }, index).segments);
  } else {
    const result = splitWithFocus(props.segments, props.focus, index);
    emit("update:segments", result.segments);
    emit("update:focus", result.focus);
  }

  selected.value = new Set();
};

const setFocus = () => {
  if (selectedRange.value === null) return;
  emit("update:focus", selectedRange.value);
  selected.value = new Set();
};

const clearSelection = () => {
  selected.value = new Set();
};
</script>

<template>
  <div class="editor">
    <div class="toolbar">
      <button type="button" data-testid="merge" :disabled="!canMerge" @click="merge">
        Merge selected
      </button>
      <button type="button" data-testid="set-focus" :disabled="!canSetFocus" @click="setFocus">
        Set as focus
      </button>
      <button
        type="button"
        data-testid="clear-selection"
        :disabled="selected.size === 0"
        @click="clearSelection"
      >
        Clear selection
      </button>
      <span v-if="selected.size > 1 && selectedRange === null" class="hint warn">
        Select adjacent symbols to merge them.
      </span>
      <span v-else class="hint">Click symbols to select. Type a reading above any symbol.</span>
    </div>

    <ol class="chips">
      <li
        v-for="(segment, index) in segments"
        :key="index"
        class="chip"
        :class="{ selected: selected.has(index), focused: inFocus(index) }"
      >
        <input
          class="reading"
          type="text"
          :value="segment.reading ?? ''"
          :aria-label="`Reading for ${segment.text}`"
          placeholder="…"
          @input="setReading(index, ($event.target as HTMLInputElement).value)"
        />
        <button
          type="button"
          class="text"
          :aria-pressed="selected.has(index)"
          :data-testid="`chip-${index}`"
          @click="toggle(index)"
        >
          {{ segment.text }}
        </button>
        <button
          v-if="isSplittable(segment)"
          type="button"
          class="split"
          :data-testid="`split-${index}`"
          :aria-label="`Split ${segment.text}`"
          @click="split(index)"
        >
          ⁙
        </button>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.hint {
  color: var(--muted);
  font-size: 0.85rem;
}

.hint.warn {
  color: var(--accent);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  list-style: none;
  margin: 0;
  padding: 0;
}

.chip {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  border: 1px solid var(--border);
  border-radius: 0.4rem;
  padding: 0.25rem;
  background: color-mix(in srgb, var(--fg) 3%, transparent);
}

.chip.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.chip.focused {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}

.reading {
  width: 100%;
  min-width: 3.5rem;
  border: none;
  border-bottom: 1px dashed var(--border);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.8rem;
  text-align: center;
  padding: 0.1rem 0;
}

.reading:focus {
  outline: none;
  border-bottom-color: var(--accent);
  color: var(--fg);
}

.text {
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.6rem;
  line-height: 1.4;
  cursor: pointer;
  padding: 0 0.2rem;
}

.split {
  position: absolute;
  top: -0.5rem;
  right: -0.5rem;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--bg);
  color: var(--muted);
  cursor: pointer;
  font-size: 0.7rem;
  line-height: 1;
  padding: 0.15rem 0.25rem;
}

button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
