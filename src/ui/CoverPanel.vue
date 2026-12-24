<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MAX_STRENGTH, MIN_STRENGTH } from "../core/cover/effects";
import type { CoverType } from "../core/cover/types";
import { useTranslation } from "../i18n";
import { BLACK, BULLETS, FAKE_PASSWORD, WHITE } from "./operations";

const props = defineProps<{
  type: CoverType;
  color: string;
  label: string;
  replacement: string;
  strength: number;
  textDropped: boolean;
  regionCount: number;
}>();

const emit = defineEmits<{
  chooseType: [type: CoverType];
  choose: [color: string];
  changeLabel: [text: string];
  chooseReplacement: [text: string];
  changeReplacement: [text: string];
  changeStrength: [strength: number];
  applyAll: [];
}>();

const { t } = useTranslation();
const effect = computed(
  () => props.type === "pixelate" || props.type === "blur",
);
const custom = ref("#2563eb");

const types = [
  "solid",
  "label",
  "hatch",
  "replace",
  "pixelate",
  "blur",
] as const;

const COLORS = { black: BLACK, white: WHITE } as const;
const presets = ["black", "white"] as const;

type Choice = (typeof presets)[number] | "custom";

function choiceOf(color: string): Choice {
  return presets.find((preset) => COLORS[preset] === color) ?? "custom";
}

// Explicit, because a custom colour can equal black or white and must still show as Custom.
const choice = ref<Choice>(choiceOf(props.color));

watch(
  () => props.color,
  (color) => {
    if (choice.value === "custom" && color === custom.value) return;
    choice.value = choiceOf(color);
    if (choice.value === "custom") custom.value = color;
  },
);

const TEXTS = { bullets: BULLETS, fake: FAKE_PASSWORD } as const;
const textPresets = ["bullets", "fake"] as const;

type TextChoice = (typeof textPresets)[number] | "free";

function textChoiceOf(text: string): TextChoice {
  return textPresets.find((preset) => TEXTS[preset] === text) ?? "free";
}

// Explicit like the colour: a free text can equal a preset and must still show as free.
const textChoice = ref<TextChoice>(textChoiceOf(props.replacement));
let typed = props.replacement;

watch(
  () => props.replacement,
  (text) => {
    if (textChoice.value === "free" && text === typed) return;
    textChoice.value = textChoiceOf(text);
  },
);

function chooseText(preset: (typeof textPresets)[number]) {
  textChoice.value = preset;
  emit("chooseReplacement", TEXTS[preset]);
}

function chooseFree() {
  textChoice.value = "free";
  typed = props.replacement;
}

function typeText(event: Event) {
  typed = (event.target as HTMLInputElement).value;
  emit("changeReplacement", typed);
}

function choosePreset(preset: (typeof presets)[number]) {
  choice.value = preset;
  emit("choose", COLORS[preset]);
}

function chooseCustom() {
  choice.value = "custom";
  emit("choose", custom.value);
}

function pickCustom(event: Event) {
  custom.value = (event.target as HTMLInputElement).value;
  chooseCustom();
}
</script>

<template>
  <fieldset class="group">
    <legend>{{ t("editor.cover") }}</legend>
    <div class="segmented wrap-items" role="radiogroup" :aria-label="t('cover.type')">
      <label v-for="kind in types" :key="kind" :class="{ selected: type === kind }">
        <input
          type="radio"
          name="cover-type"
          :checked="type === kind"
          @change="emit('chooseType', kind)"
        />
        {{ t(`cover.${kind}`) }}
      </label>
    </div>
    <label v-if="type === 'label'" class="field">
      {{ t("cover.labelText") }}
      <input
        type="text"
        maxlength="64"
        :value="label"
        @input="emit('changeLabel', ($event.target as HTMLInputElement).value)"
      />
    </label>
    <div
      v-if="type === 'replace'"
      class="segmented wrap-items"
      role="radiogroup"
      :aria-label="t('cover.replaceWith')"
    >
      <label
        v-for="preset in textPresets"
        :key="preset"
        :class="{ selected: textChoice === preset }"
      >
        <input
          type="radio"
          name="cover-replacement"
          :checked="textChoice === preset"
          @change="chooseText(preset)"
        />
        {{ preset === "bullets" ? t("cover.replaceBullets") : TEXTS.fake }}
        <span v-if="preset === 'bullets'" aria-hidden="true">{{ TEXTS.bullets }}</span>
      </label>
      <label :class="{ selected: textChoice === 'free' }">
        <input
          type="radio"
          name="cover-replacement"
          :checked="textChoice === 'free'"
          @change="chooseFree"
        />
        {{ t("cover.replaceFree") }}
      </label>
    </div>
    <label v-if="type === 'replace' && textChoice === 'free'" class="field">
      {{ t("cover.replaceText") }}
      <input type="text" maxlength="64" :value="replacement" @input="typeText" />
    </label>
    <div v-if="effect" class="slider">
      <span>
        <label for="cover-strength">{{ t("cover.strength") }}</label>
        <output for="cover-strength" aria-hidden="true">{{ strength }}%</output>
      </span>
      <input
        id="cover-strength"
        type="range"
        :min="MIN_STRENGTH"
        :max="MAX_STRENGTH"
        step="5"
        :value="strength"
        :aria-valuetext="`${strength}%`"
        @input="emit('changeStrength', Number(($event.target as HTMLInputElement).value))"
      />
    </div>
    <p v-if="effect" class="note" role="note">{{ t("cover.notRedaction") }}</p>
    <div
      v-if="!effect"
      class="segmented wrap-items"
      role="radiogroup"
      :aria-label="t('cover.color')"
    >
      <label
        v-for="preset in presets"
        :key="preset"
        :class="{ selected: choice === preset }"
      >
        <input
          type="radio"
          name="cover-color"
          :checked="choice === preset"
          @change="choosePreset(preset)"
        />
        <span class="swatch" :style="{ background: COLORS[preset] }" aria-hidden="true"></span>
        {{ t(`cover.${preset}`) }}
      </label>
      <div :class="{ selected: choice === 'custom' }">
        <label>
          <input
            type="radio"
            name="cover-color"
            :checked="choice === 'custom'"
            @change="chooseCustom"
          />
          {{ t("cover.custom") }}
        </label>
        <input
          type="color"
          :value="custom"
          :aria-label="t('cover.customColor')"
          @change="pickCustom"
        />
      </div>
    </div>
    <p v-if="textDropped" class="hint" role="status">
      {{ t(type === "label" ? "cover.labelDropped" : "cover.replaceDropped") }}
    </p>
    <button
      type="button"
      :disabled="regionCount === 0"
      @click="emit('applyAll')"
    >
      {{ t("cover.applyAll") }}
    </button>
    <p class="hint">{{ t("cover.hint") }}</p>
  </fieldset>
</template>
