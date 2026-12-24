<script setup lang="ts">
import { nextTick, ref } from "vue";
import type { Category } from "../core/detect/categories";
import { type MessageKey, useTranslation } from "../i18n";
import type { Proposal } from "./proposals";

const props = defineProps<{ proposals: Proposal[] }>();

const emit = defineEmits<{
  accept: [id: number];
  dismiss: [id: number];
  acceptAll: [];
  dismissAll: [];
  highlight: [id: number | null];
  emptied: [];
}>();

const { t } = useTranslation();
const list = ref<HTMLElement | null>(null);
const announcement = ref("");

const categoryLabels: Record<Category, MessageKey> = {
  "api-key": "category.apiKey",
  "high-entropy": "category.highEntropy",
  password: "category.password",
  jwt: "category.jwt",
  "private-key": "category.privateKey",
  "connection-string": "category.connectionString",
  card: "category.card",
  email: "category.email",
  phone: "category.phone",
  "cpf-cnpj": "category.cpfCnpj",
  iban: "category.iban",
  ip: "category.ip",
  custom: "category.custom",
};

function label(proposal: Proposal): string {
  return t(categoryLabels[proposal.category]);
}

// Once an item is gone, focus goes to the item that took its place, or out of the list.
async function settle(index: number) {
  await nextTick();
  const buttons = list.value?.querySelectorAll<HTMLButtonElement>(
    "button[data-accept]",
  );
  const next = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
  if (next) next.focus();
  else emit("emptied");
}

function resolve(kind: "accept" | "dismiss", proposal: Proposal) {
  const index = props.proposals.indexOf(proposal);
  const left = props.proposals.length - 1;
  if (kind === "accept") emit("accept", proposal.id);
  else emit("dismiss", proposal.id);
  announcement.value = t(
    kind === "accept" ? "review.accepted" : "review.dismissed",
    { count: left },
  );
  emit("highlight", null);
  void settle(index);
}

function resolveAll(kind: "accept" | "dismiss") {
  announcement.value = t(
    kind === "accept" ? "review.acceptedAll" : "review.dismissedAll",
    { count: props.proposals.length },
  );
  if (kind === "accept") emit("acceptAll");
  else emit("dismissAll");
  emit("highlight", null);
  void settle(0);
}
</script>

<template>
  <div class="review">
    <p class="visually-hidden" role="status" data-testid="review-status">
      {{ announcement }}
    </p>
    <template v-if="proposals.length > 0">
      <p class="count" data-testid="proposal-count">
        {{ t("review.count", { count: proposals.length }) }}
      </p>
      <p class="hint">{{ t("review.hint") }}</p>
      <ul ref="list" class="proposals" :aria-label="t('review.title')">
        <li
          v-for="(proposal, index) in proposals"
          :key="proposal.id"
          @mouseenter="emit('highlight', proposal.id)"
          @mouseleave="emit('highlight', null)"
          @focusin="emit('highlight', proposal.id)"
          @focusout="emit('highlight', null)"
        >
          <span class="proposal-name">{{ index + 1 }}. {{ label(proposal) }}</span>
          <button
            type="button"
            data-accept
            :aria-label="
              t('review.acceptBox', { index: index + 1, category: label(proposal) })
            "
            @click="resolve('accept', proposal)"
          >
            {{ t("review.accept") }}
          </button>
          <button
            type="button"
            :aria-label="
              t('review.dismissBox', { index: index + 1, category: label(proposal) })
            "
            @click="resolve('dismiss', proposal)"
          >
            {{ t("review.dismiss") }}
          </button>
        </li>
      </ul>
      <div class="row">
        <button type="button" class="primary" @click="resolveAll('accept')">
          {{ t("review.acceptAll") }}
        </button>
        <button type="button" @click="resolveAll('dismiss')">
          {{ t("review.dismissAll") }}
        </button>
      </div>
    </template>
  </div>
</template>
