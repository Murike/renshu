<script setup lang="ts">
import type { Entry } from "@renshu/shared";
import { onMounted, ref } from "vue";
import { ApiRequestError } from "../api/client";
import { deleteEntry, listEntries, patchEntry } from "../api/entries";
import RubyText from "../components/RubyText.vue";

const entries = ref<Entry[]>([]);
const search = ref("");
const kind = ref<"" | "kana" | "custom">("custom");
const loading = ref(false);
const failure = ref<string | null>(null);

const editing = ref<string | null>(null);
const draft = ref({ focusAnswer: "", translation: "", focusTranslation: "", tags: "", notes: "" });

const load = async () => {
  loading.value = true;
  failure.value = null;

  try {
    const response = await listEntries({
      ...(search.value.trim() === "" ? {} : { search: search.value.trim() }),
      ...(kind.value === "" ? {} : { kind: kind.value }),
      limit: 100,
    });
    entries.value = response.entries;
  } catch (error) {
    failure.value =
      error instanceof ApiRequestError ? error.message : "Could not load. Is the server running?";
  } finally {
    loading.value = false;
  }
};

const edit = (entry: Entry) => {
  editing.value = entry.id;
  draft.value = {
    focusAnswer: entry.focusAnswer ?? "",
    translation: entry.translation ?? "",
    focusTranslation: entry.focusTranslation ?? "",
    tags: entry.tags.join(", "),
    notes: entry.notes ?? "",
  };
};

/** An emptied field is sent as `null`, which the API treats as "clear" — see api-conventions. */
const orNull = (value: string): string | null => (value.trim() === "" ? null : value.trim());

const save = async (entry: Entry) => {
  failure.value = null;

  try {
    const updated = await patchEntry(entry.id, {
      focusAnswer: orNull(draft.value.focusAnswer),
      translation: orNull(draft.value.translation),
      focusTranslation: orNull(draft.value.focusTranslation),
      tags: draft.value.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
      notes: orNull(draft.value.notes),
    });

    entries.value = entries.value.map((row) => (row.id === entry.id ? updated.entry : row));
    editing.value = null;
  } catch (error) {
    failure.value = error instanceof ApiRequestError ? error.message : "Could not save.";
  }
};

const remove = async (entry: Entry) => {
  // Deleting an entry takes its cards and their whole review history with it, unlike retiring a card.
  if (!window.confirm(`Delete “${entry.sourceText}” and its practice history?`)) return;

  try {
    await deleteEntry(entry.id);
    entries.value = entries.value.filter((row) => row.id !== entry.id);
  } catch {
    failure.value = "Could not delete.";
  }
};

onMounted(load);
</script>

<template>
  <h1>Your entries</h1>

  <section class="filters">
    <input
      v-model="search"
      type="text"
      placeholder="Search Japanese, reading, romaji or translation"
      data-testid="search"
      @keyup.enter="load"
    />
    <select v-model="kind" data-testid="kind" @change="load">
      <option value="custom">My content</option>
      <option value="kana">Kana deck</option>
      <option value="">Everything</option>
    </select>
    <button type="button" data-testid="reload" @click="load">Search</button>
  </section>

  <p v-if="failure !== null" class="warning">{{ failure }}</p>
  <p v-if="loading" class="hint">Loading…</p>
  <p v-else-if="entries.length === 0" class="hint" data-testid="empty">
    Nothing here yet. Register something on the Register screen.
  </p>

  <ul class="entries">
    <li v-for="entry in entries" :key="entry.id" class="entry">
      <RubyText :segments="entry.segments" :focus="entry.focus" />

      <p class="meta">
        <span>{{ entry.romaji }}</span>
        <span v-if="entry.translation !== null">· {{ entry.translation }}</span>
        <span v-if="entry.tags.length > 0" class="tags">· {{ entry.tags.join(", ") }}</span>
      </p>

      <template v-if="editing === entry.id">
        <div class="editor">
          <label class="field">
            <span>The answer</span>
            <input v-model="draft.focusAnswer" type="text" />
          </label>
          <label class="field">
            <span>Translation</span>
            <input v-model="draft.translation" type="text" />
          </label>
          <label class="field">
            <span>Focus translation</span>
            <input v-model="draft.focusTranslation" type="text" />
          </label>
          <label class="field">
            <span>Tags</span>
            <input v-model="draft.tags" type="text" />
          </label>
          <label class="field">
            <span>Notes</span>
            <input v-model="draft.notes" type="text" />
          </label>
          <p class="hint">
            Emptying a field clears it. Removing a translation retires that exercise but keeps its
            history.
          </p>
          <div class="row">
            <button type="button" :data-testid="`save-${entry.id}`" @click="save(entry)">
              Save
            </button>
            <button type="button" @click="editing = null">Cancel</button>
          </div>
        </div>
      </template>

      <div v-else class="row">
        <button type="button" :data-testid="`edit-${entry.id}`" @click="edit(entry)">Edit</button>
        <button type="button" :data-testid="`delete-${entry.id}`" @click="remove(entry)">
          Delete
        </button>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.filters {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

.filters input {
  flex: 1 1 18rem;
}

input,
select {
  border: 1px solid var(--border);
  border-radius: 0.35rem;
  background: var(--bg);
  color: var(--fg);
  font: inherit;
  padding: 0.5rem;
}

.entries {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.entry {
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 1rem;
}

.meta {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
  font-size: 0.85rem;
  color: var(--muted);
  margin: 0.5rem 0 0.75rem;
}

.tags {
  font-style: italic;
}

.editor {
  border-top: 1px dashed var(--border);
  margin-top: 0.75rem;
  padding-top: 0.75rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin-bottom: 0.6rem;
  max-width: 26rem;
}

.field > span {
  font-size: 0.8rem;
  color: var(--muted);
}

.row {
  display: flex;
  gap: 0.5rem;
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
