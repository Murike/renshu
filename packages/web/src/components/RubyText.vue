<script setup lang="ts">
import type { FocusRange, Segment } from "@renshu/shared";

const props = defineProps<{
  segments: readonly Segment[];
  /** Highlighted when given — used to show which part of the sentence is the focus. */
  focus?: FocusRange | null;
}>();

const inFocus = (index: number): boolean =>
  props.focus != null && index >= props.focus.start && index < props.focus.end;
</script>

<template>
  <span class="ruby-text">
    <!-- Real <ruby> rather than positioned spans: it is what the element is for, it survives
         copy-paste, and screen readers handle it. -->
    <ruby v-for="(segment, index) in segments" :key="index" :class="{ focused: inFocus(index) }">
      {{ segment.text }}
      <rt>{{ segment.reading ?? "" }}</rt>
    </ruby>
  </span>
</template>

<style scoped>
.ruby-text {
  font-size: var(--jp-size);
  line-height: 2.1;
}

ruby {
  ruby-position: over;
}

rt {
  font-size: 0.45em;
  color: var(--muted);
}

.focused {
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  border-radius: 0.15em;
}
</style>
