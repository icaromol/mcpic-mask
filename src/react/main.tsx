import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { resolveLocale } from "../i18n/locales";
import { EditorHeader } from "./editor-header";
import { savedLocale, setLocale } from "./i18n";
import { LandingPage } from "./landing/landing-page";
import { MaskEditor } from "./mask-editor";
import "./landing/landing.css";
import "./site.css";

const container = document.getElementById("app");
if (!container) throw new Error("The page has no #app element");

await setLocale(resolveLocale(savedLocale(), navigator.languages));
// Rendered at once, so the listener for system theme changes exists as soon as the page has loaded.
flushSync(() =>
  createRoot(container).render(
    <MaskEditor
      header={<EditorHeader className="wrap" />}
      landing={(onLoad) => <LandingPage onLoad={onLoad} />}
    />,
  ),
);
