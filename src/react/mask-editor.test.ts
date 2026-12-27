import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { i18n } from "./i18n";
import { MaskEditor, type MaskEditorProps } from "./mask-editor";

beforeAll(() => {
  vi.stubGlobal("document", { documentElement: {}, title: "" });
});

function render(...editors: MaskEditorProps[]): string[] {
  return editors.map((props) =>
    renderToStaticMarkup(createElement(MaskEditor, props)),
  );
}

// Fetches the Portuguese file, then selects the page's language.
async function pageLanguage(locale: "en" | "pt-BR") {
  await i18n.setLocale("pt-BR");
  await i18n.setLocale(locale);
}

describe("the locale prop", () => {
  it("sets the language of one editor without touching another", async () => {
    await pageLanguage("en");

    const html = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        createElement(MaskEditor, { locale: "pt-BR" }),
        createElement(MaskEditor),
      ),
    );
    const [pinned, plain] = html.split('<div class="mask-editor"').slice(1);

    expect(pinned).toContain('lang="pt-BR"');
    expect(pinned).toContain("Solte uma imagem");
    expect(plain).not.toContain("lang=");
    expect(plain).not.toContain("Solte uma imagem");
    expect(i18n.getLocale()).toBe("en");
  });

  it("wins over the page's language", async () => {
    await pageLanguage("pt-BR");

    const [english, portuguese] = render({ locale: "en" }, { locale: "pt-BR" });

    expect(english).toContain('lang="en"');
    expect(english).not.toContain("Solte uma imagem");
    expect(portuguese).toContain("Solte uma imagem");
  });

  it("follows the page's language when absent", async () => {
    await pageLanguage("pt-BR");

    const [html] = render({});

    expect(html).toContain("Solte uma imagem");
    expect(html).not.toContain("lang=");
  });
});
