<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Operation } from "../core/cover/types";
import {
  downloadBlob,
  type ExportFormat,
  exportImage,
} from "../export/export";
import { useTranslation } from "../i18n";
import { isEffect } from "./operations";

const props = defineProps<{
  bitmap: ImageBitmap;
  name: string;
  operations: Operation[];
  pending: number;
  detecting: boolean;
  incomplete: boolean;
}>();

const { t } = useTranslation();
const format = ref<ExportFormat>("png");
const confirmed = ref(false);
const exporting = ref(false);
const failed = ref(false);

const formats: ExportFormat[] = ["png", "jpeg", "webp"];
const formatLabels: Record<ExportFormat, "export.formats.png" | "export.formats.jpeg" | "export.formats.webp"> = {
  png: "export.formats.png",
  jpeg: "export.formats.jpeg",
  webp: "export.formats.webp",
};

const hasEffect = computed(() =>
  props.operations.some((operation) => isEffect(operation.cover)),
);
const needsConfirmation = computed(() => props.operations.length > 0);
const canExport = computed(
  () =>
    !exporting.value &&
    props.pending === 0 &&
    !props.detecting &&
    (!needsConfirmation.value || confirmed.value),
);

// A review confirmed before detection ran or proposals changed does not cover what came after.
watch(
  () =>
    [props.bitmap, props.operations, props.detecting, props.pending] as const,
  () => {
    confirmed.value = false;
    failed.value = false;
  },
);

async function runExport() {
  if (!canExport.value) return;
  exporting.value = true;
  failed.value = false;
  try {
    const { blob, fileName } = await exportImage(
      props.bitmap,
      props.name,
      props.operations,
      format.value,
    );
    downloadBlob(blob, fileName);
  } catch {
    failed.value = true;
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <fieldset class="group">
    <legend>{{ t("export.title") }}</legend>
    <p id="review-notice" class="note">
      <strong>{{ t("export.reviewTitle") }}.</strong>
      {{ t("export.reviewNotice") }}
    </p>
    <div class="row">
      <label class="visually-hidden" for="export-format">
        {{ t("export.format") }}
      </label>
      <select id="export-format" v-model="format">
        <option v-for="value in formats" :key="value" :value="value">
          {{ t(formatLabels[value]) }}
        </option>
      </select>
      <button
        type="button"
        class="primary grow"
        aria-describedby="review-notice"
        :disabled="!canExport"
        @click="runExport"
      >
        {{ exporting ? t("export.working") : t("export.button") }}
      </button>
    </div>
    <p v-if="hasEffect" class="note" role="note">
      {{ t("cover.notRedaction") }}
    </p>
    <p v-if="detecting" class="notice" role="status">
      {{ t("export.detecting") }}
    </p>
    <p v-else-if="pending > 0" class="notice" role="status">
      {{ t("export.pending", { count: pending }) }}
    </p>
    <label v-else-if="needsConfirmation" class="confirm">
      <input v-model="confirmed" type="checkbox" />
      <span>{{ t("export.confirm") }}</span>
    </label>
    <p v-else class="notice" role="status">{{ t("export.nothingCovered") }}</p>
    <p v-if="incomplete" class="notice" role="status">
      {{ t("export.incomplete") }}
    </p>
    <p v-if="failed" class="error" role="alert">{{ t("export.error") }}</p>
  </fieldset>
</template>
