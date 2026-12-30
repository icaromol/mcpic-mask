// Two editors on one page, as a host of `./react` would mount them: one with the text props,
// one without.
import { createRoot } from "react-dom/client";
import { MaskEditor } from "../react/mask-editor";

const container = document.getElementById("app");
if (!container) throw new Error("The page has no #app element");

createRoot(container).render(
  <>
    <section data-testid="custom">
      <MaskEditor
        locale="pt-BR"
        linkErrorMessage="Baixe o arquivo e abra ele aqui."
        ocrBase="./ocr-a"
      />
    </section>
    <section data-testid="standard">
      <MaskEditor ocrBase="./ocr-b" />
    </section>
  </>,
);
