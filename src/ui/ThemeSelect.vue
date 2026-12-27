<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { useTranslation } from "../i18n";
import { applyTheme, chooseTheme, theme } from "./theme";
import { isTheme, systemDark, themes } from "./theme-core";

const { t } = useTranslation();
const media = systemDark();

function followSystem() {
  if (theme.value === "system") applyTheme();
}

function onChange(event: Event) {
  const select = event.target as HTMLSelectElement;
  if (!isTheme(select.value)) return;
  chooseTheme(select.value);
}

onMounted(() => media.addEventListener("change", followSystem));
onBeforeUnmount(() => media.removeEventListener("change", followSystem));
</script>

<template>
  <div>
    <label class="visually-hidden" for="theme">{{ t("theme.label") }}</label>
    <select id="theme" :value="theme" @change="onChange">
      <option v-for="option in themes" :key="option" :value="option">
        {{ t(`theme.${option}`) }}
      </option>
    </select>
  </div>
</template>
