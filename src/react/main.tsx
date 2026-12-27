import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { resolveLocale } from "../i18n/locales";
import { AppShell } from "./app-shell";
import { savedLocale, setLocale } from "./i18n";
import "../ui/landing.css";
import "../ui/style.css";

const container = document.getElementById("app");
if (!container) throw new Error("The page has no #app element");

await setLocale(resolveLocale(savedLocale(), navigator.languages));
// Rendered at once, so the listener for system theme changes exists as soon as the page has loaded.
flushSync(() => createRoot(container).render(<AppShell />));
