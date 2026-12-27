import { ref } from "vue";
import {
  applyTheme as apply,
  savedTheme,
  saveTheme,
  type Theme,
} from "./theme-core";

export const theme = ref<Theme>(savedTheme());

export function applyTheme() {
  apply(theme.value);
}

export function chooseTheme(chosen: Theme) {
  theme.value = chosen;
  applyTheme();
  saveTheme(chosen);
}
