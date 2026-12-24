<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import {
  MAX_TERM_LENGTH,
  MAX_TERMS,
  type Term,
  type TermMode,
  TOGGLES,
  type Toggle,
} from "../core/detect/categories";
import type { Found } from "../core/detect/find";
import type { OcrLanguage } from "../core/ocr/types";
import { type MessageKey, useTranslation } from "../i18n";
import type { Proposal } from "./proposals";
import ReviewList from "./ReviewList.vue";

const props = defineProps<{ bitmap: ImageBitmap; proposals: Proposal[] }>();

const enabled = defineModel<Toggle[]>("enabled", { required: true });

const emit = defineEmits<{
  running: [running: boolean];
  found: [found: Found[], bitmap: ImageBitmap];
  incomplete: [incomplete: boolean];
  accept: [id: number];
  dismiss: [id: number];
  acceptAll: [];
  dismissAll: [];
  highlight: [id: number | null];
}>();

type Phase =
  | "idle"
  | "loading"
  | "recognizing"
  | "done"
  | "cancelled"
  | "failed";
type Choice = "eng" | "por" | "both";

const KIND_LABELS: Record<Toggle, MessageKey> = {
  secrets: "detect.kinds.secrets",
  email: "detect.kinds.email",
  phone: "detect.kinds.phone",
  "cpf-cnpj": "detect.kinds.cpfCnpj",
  iban: "detect.kinds.iban",
  ip: "detect.kinds.ip",
};

const LANGUAGES: Record<Choice, OcrLanguage[]> = {
  eng: ["eng"],
  por: ["por"],
  both: ["eng", "por"],
};

const PROBLEM_MESSAGES = {
  empty: null,
  "too-long": "detect.terms.errors.tooLong",
  invalid: "detect.terms.errors.invalid",
  "too-complex": "detect.terms.errors.tooComplex",
  limit: "detect.terms.errors.limit",
  duplicate: "detect.terms.errors.duplicate",
} as const;

const { t, locale } = useTranslation();
const terms = ref<Term[]>([]);
const draft = ref("");
const draftMode = ref<TermMode>("text");
const draftError = ref<MessageKey | null>(null);
const termAnnouncement = ref("");
const termInput = ref<HTMLInputElement | null>(null);
const termList = ref<HTMLElement | null>(null);
const phase = ref<Phase>("idle");
const progress = ref(0);
const foundCount = ref(0);
const resultCount = ref(0);
const chosen = ref<Choice | null>(null);
const findButton = ref<HTMLButtonElement | null>(null);
const cancelButton = ref<HTMLButtonElement | null>(null);

// Follows the interface language until the user picks one.
const language = computed<Choice>({
  get: () => chosen.value ?? (locale.value === "pt-BR" ? "por" : "eng"),
  set: (value) => {
    chosen.value = value;
  },
});

const running = computed(
  () => phase.value === "loading" || phase.value === "recognizing",
);

const nothingToLookFor = computed(
  () => enabled.value.length === 0 && terms.value.length === 0,
);

// The matching code, with its regex engine, loads when the first entry is checked or searched.
let adding = false;

// Enter that confirms an IME or dead-key composition (keyCode 229 on some browsers) is not an add.
function onEnter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void addTerm();
}

async function addTerm() {
  const value = draft.value.trim();
  if (value === "" || running.value || adding) return;
  const term: Term = { mode: draftMode.value, value };
  adding = true;
  const { checkTerm } = await import("../core/detect/terms").finally(() => {
    adding = false;
  });
  const problem = checkTerm(term, terms.value);
  if (problem) {
    draftError.value = PROBLEM_MESSAGES[problem];
  } else {
    terms.value = [...terms.value, term];
    // The input may have changed while the matching code was loading.
    if (draft.value.trim() === value) draft.value = "";
    draftError.value = null;
    termAnnouncement.value = t("detect.terms.added", {
      term: value,
      count: terms.value.length,
    });
  }
}

async function removeTerm(index: number) {
  const [removed] = terms.value.slice(index, index + 1);
  if (!removed || running.value) return;
  terms.value = terms.value.filter((_, i) => i !== index);
  termAnnouncement.value = t("detect.terms.removed", {
    term: removed.value,
    count: terms.value.length,
  });
  await nextTick();
  const buttons = termList.value?.querySelectorAll<HTMLButtonElement>("button");
  const next = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
  (next ?? termInput.value)?.focus();
}

const status = computed(() => {
  switch (phase.value) {
    case "loading":
      return t("detect.loading");
    case "recognizing":
      return t("detect.recognizing");
    case "cancelled":
      return t("detect.cancelled");
    case "done":
      if (foundCount.value === 0) return t("detect.none");
      if (resultCount.value === 0) return t("detect.covered");
      return props.proposals.length > 0
        ? t("detect.found", { count: props.proposals.length })
        : t("detect.reviewed");
    default:
      return "";
  }
});

watch(running, (value) => emit("running", value));
watch(
  () => phase.value === "cancelled" || phase.value === "failed",
  (value) => emit("incomplete", value),
);

// The run in progress; a cancelled or superseded run no longer matches and is ignored.
let current: AbortController | null = null;

function stop() {
  current?.abort();
  current = null;
}

function restoreFocus() {
  const active = document.activeElement;
  if (!active || active === document.body) findButton.value?.focus();
}

async function run() {
  stop();
  const controller = new AbortController();
  const bitmap = props.bitmap;
  current = controller;
  phase.value = "loading";
  progress.value = 0;
  await nextTick();
  cancelButton.value?.focus();
  try {
    const { findSecrets } = await import("../browser/find-secrets");
    const found = await findSecrets(bitmap, {
      languages: LANGUAGES[language.value],
      enabled: [...enabled.value],
      terms: terms.value.map(({ mode, value }) => ({ mode, value })),
      signal: controller.signal,
      onProgress: (update) => {
        if (current !== controller) return;
        phase.value = update.phase;
        progress.value = update.progress;
      },
    });
    if (current !== controller) return;
    emit("found", found, bitmap);
    await nextTick();
    foundCount.value = found.length;
    resultCount.value = props.proposals.length;
    phase.value = "done";
  } catch {
    if (current !== controller) return;
    phase.value = "failed";
  } finally {
    if (current === controller) current = null;
    await nextTick();
    restoreFocus();
  }
}

function cancel() {
  stop();
  phase.value = "cancelled";
  void nextTick().then(restoreFocus);
}

// A new image makes the run and its results stale.
watch(
  () => props.bitmap,
  () => {
    stop();
    phase.value = "idle";
  },
);

onBeforeUnmount(stop);
</script>

<template>
  <fieldset class="group">
    <legend>{{ t("detect.title") }}</legend>
    <p class="hint">{{ t("detect.hint") }}</p>
    <fieldset class="kinds">
      <legend>{{ t("detect.kindsTitle") }}</legend>
      <label v-for="toggle in TOGGLES" :key="toggle">
        <input
          v-model="enabled"
          type="checkbox"
          :value="toggle"
          :disabled="running"
        />
        <span>{{ t(KIND_LABELS[toggle]) }}</span>
      </label>
      <p class="hint">{{ t("detect.kindsHint") }}</p>
    </fieldset>
    <fieldset class="terms">
      <legend>{{ t("detect.terms.title") }}</legend>
      <p class="hint">{{ t("detect.terms.hint") }}</p>
      <div class="field">
        <label for="term-input">{{ t("detect.terms.input") }}</label>
        <input
          id="term-input"
          ref="termInput"
          v-model="draft"
          type="text"
          autocomplete="off"
          spellcheck="false"
          :aria-invalid="draftError !== null"
          :aria-describedby="draftError ? 'term-error' : undefined"
          @input="draftError = null"
          @keydown.enter="onEnter"
        />
      </div>
      <div class="field">
        <label for="term-mode">{{ t("detect.terms.mode") }}</label>
        <select id="term-mode" v-model="draftMode" @change="draftError = null">
          <option value="text">{{ t("detect.terms.modes.text") }}</option>
          <option value="regex">{{ t("detect.terms.modes.regex") }}</option>
        </select>
      </div>
      <p v-if="draftMode === 'regex'" class="hint">
        {{ t("detect.terms.patternHint") }}
      </p>
      <p v-if="draftError" id="term-error" class="error" role="alert">
        {{
          t(draftError, {
            max:
              draftError === "detect.terms.errors.limit"
                ? MAX_TERMS
                : MAX_TERM_LENGTH,
          })
        }}
      </p>
      <button
        type="button"
        :disabled="running || draft.trim() === ''"
        @click="addTerm"
      >
        {{ t("detect.terms.add") }}
      </button>
      <p class="visually-hidden" role="status">{{ termAnnouncement }}</p>
      <ul
        v-if="terms.length > 0"
        ref="termList"
        class="terms-list"
        :aria-label="t('detect.terms.title')"
      >
        <li
          v-for="(term, index) in terms"
          :key="`${term.mode}:${term.value}`"
          @keydown.delete.stop.prevent="removeTerm(index)"
        >
          <span class="term-mode">{{ t(`detect.terms.modes.${term.mode}`) }}</span>
          <code>{{ term.value }}</code>
          <button
            type="button"
            :disabled="running"
            :aria-label="
              t('detect.terms.removeTerm', {
                kind: t(`detect.terms.modes.${term.mode}`),
                term: term.value,
              })
            "
            @click="removeTerm(index)"
          >
            {{ t("detect.terms.remove") }}
          </button>
        </li>
      </ul>
    </fieldset>
    <div class="field">
      <label for="detect-language">{{ t("detect.language") }}</label>
      <select id="detect-language" v-model="language" :disabled="running">
        <option value="eng">{{ t("detect.languages.eng") }}</option>
        <option value="por">{{ t("detect.languages.por") }}</option>
        <option value="both">{{ t("detect.languages.both") }}</option>
      </select>
    </div>
    <div class="row">
      <button
        ref="findButton"
        type="button"
        class="primary grow"
        :disabled="running || nothingToLookFor"
        @click="run"
      >
        {{ t("detect.find") }}
      </button>
      <button v-if="running" ref="cancelButton" type="button" @click="cancel">
        {{ t("detect.cancel") }}
      </button>
    </div>
    <p v-if="nothingToLookFor" class="notice" role="status">
      {{ t("detect.noKind") }}
    </p>
    <progress
      v-if="running"
      :aria-label="status"
      max="100"
      :value="Math.round(progress * 100)"
    ></progress>
    <p class="notice" role="status" data-testid="detect-status">{{ status }}</p>
    <p v-if="phase === 'failed'" class="error" role="alert">
      {{ t("detect.error") }}
    </p>
    <ReviewList
      :proposals="proposals"
      @accept="emit('accept', $event)"
      @dismiss="emit('dismiss', $event)"
      @accept-all="emit('acceptAll')"
      @dismiss-all="emit('dismissAll')"
      @highlight="emit('highlight', $event)"
      @emptied="findButton?.focus()"
    />
  </fieldset>
</template>
