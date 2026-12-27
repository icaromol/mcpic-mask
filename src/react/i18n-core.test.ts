import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "../i18n/locales";
import { createI18n, interpolate, type MessageSchema } from "./i18n-core";

function messages(tree: object): MessageSchema {
  return tree as MessageSchema;
}

const en = messages({
  app: { title: "shotmask" },
  cover: { defaultLabel: "Hidden" },
  operations: { count: "Regions: {count}", selected: "{index} of {total}" },
  only: { english: "Only here" },
});

const ptBR = messages({
  app: { title: "shotmask — pt" },
  cover: { defaultLabel: "Oculto" },
  operations: { count: "Regiões: {count}", selected: "{index} de {total}" },
});

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const root = { lang: "en" };
const page = { documentElement: root, title: "" };
let stored = new Map<string, string>();

beforeEach(() => {
  root.lang = "en";
  page.title = "";
  stored = new Map();
  vi.stubGlobal("document", page);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("interpolate", () => {
  it("fills named values, zero included, and drops the missing ones", () => {
    expect(interpolate("{a}/{b}/{c}", { a: 0, b: "x" })).toBe("0/x/");
  });

  it("leaves a message without placeholders alone", () => {
    expect(interpolate("Plain text")).toBe("Plain text");
  });
});

describe("translating", () => {
  it("answers in English until another language is chosen", () => {
    const i18n = createI18n(en, () => undefined);
    expect(i18n.t("app.title")).toBe("shotmask");
    expect(i18n.t("operations.count", { count: 3 })).toBe("Regions: 3");
  });

  it("falls back to English for a key the language lacks", async () => {
    const i18n = createI18n(en, () => async () => ({ default: ptBR }));
    await i18n.setLocale("pt-BR");
    expect(i18n.t("operations.count", { count: 3 })).toBe("Regiões: 3");
    expect(i18n.t("only.english" as never)).toBe("Only here");
  });

  it("formats numbers for the current language", async () => {
    const i18n = createI18n(en, () => async () => ({ default: ptBR }));
    expect(i18n.n(1234.5)).toBe("1,234.5");
    await i18n.setLocale("pt-BR");
    expect(i18n.n(1234.5)).toBe("1.234,5");
  });
});

describe("setLocale", () => {
  it("loads a language once, then sets lang and title and tells subscribers", async () => {
    const load = vi.fn(async () => ({ default: ptBR }));
    const i18n = createI18n(en, () => load);
    const listener = vi.fn();
    i18n.subscribe(listener);

    expect(await i18n.setLocale("pt-BR")).toBe(true);
    expect(i18n.getLocale()).toBe("pt-BR");
    expect(root.lang).toBe("pt-BR");
    expect(page.title).toBe("shotmask — pt");
    expect(listener).toHaveBeenCalledTimes(1);

    await i18n.setLocale("en");
    await i18n.setLocale("pt-BR");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not load the default language", async () => {
    const loaderOf = vi.fn(() => undefined);
    const i18n = createI18n(en, loaderOf);
    expect(await i18n.setLocale("en")).toBe(true);
    expect(loaderOf).not.toHaveBeenCalled();
    expect(root.lang).toBe("en");
    expect(page.title).toBe("shotmask");
  });

  it("keeps the current language when the file fails to load, and can retry", async () => {
    let fail = true;
    const i18n = createI18n(en, () => async () => {
      if (fail) throw new Error("offline");
      return { default: ptBR };
    });
    const listener = vi.fn();
    i18n.subscribe(listener);

    expect(await i18n.setLocale("pt-BR")).toBe(false);
    expect(i18n.getLocale()).toBe("en");
    expect(root.lang).toBe("en");
    expect(listener).not.toHaveBeenCalled();

    fail = false;
    expect(await i18n.setLocale("pt-BR")).toBe(true);
    expect(i18n.getLocale()).toBe("pt-BR");
  });

  it("applies only the latest of two selections that overlap", async () => {
    const slow = deferred<{ default: MessageSchema }>();
    const i18n = createI18n(en, (locale: Locale) =>
      locale === "pt-BR" ? () => slow.promise : undefined,
    );

    const first = i18n.setLocale("pt-BR");
    const second = i18n.setLocale("en");
    slow.resolve({ default: ptBR });

    expect(await second).toBe(true);
    expect(await first).toBe(false);
    expect(i18n.getLocale()).toBe("en");
    expect(root.lang).toBe("en");
  });
});

describe("default labels", () => {
  it("lists the default label of every loaded language", async () => {
    const i18n = createI18n(en, () => async () => ({ default: ptBR }));
    expect(i18n.defaultLabels()).toEqual(["Hidden"]);
    await i18n.setLocale("pt-BR");
    expect(i18n.defaultLabels().sort()).toEqual(["Hidden", "Oculto"]);
  });
});

describe("the saved language", () => {
  it("is stored by chooseLocale and read back", async () => {
    const i18n = createI18n(en, () => async () => ({ default: ptBR }));
    expect(i18n.savedLocale()).toBeNull();
    expect(await i18n.chooseLocale("pt-BR")).toBe(true);
    expect(stored.get("locale")).toBe("pt-BR");
    expect(i18n.savedLocale()).toBe("pt-BR");
  });

  it("is not stored when the language fails to load", async () => {
    const i18n = createI18n(en, () => async () => {
      throw new Error("offline");
    });
    expect(await i18n.chooseLocale("pt-BR")).toBe(false);
    expect(stored.size).toBe(0);
  });

  it("survives a storage that throws", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    const i18n = createI18n(en, () => async () => ({ default: ptBR }));
    expect(i18n.savedLocale()).toBeNull();
    expect(await i18n.chooseLocale("pt-BR")).toBe(true);
    expect(i18n.getLocale()).toBe("pt-BR");
  });
});
