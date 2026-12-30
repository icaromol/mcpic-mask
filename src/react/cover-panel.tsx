import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MAX_STRENGTH, MIN_STRENGTH } from "../core/cover/effects";
import type { CoverType } from "../core/cover/types";
import { BLACK, BULLETS, FAKE_PASSWORD, WHITE } from "../ui/operations";
import { useTranslation } from "./i18n";

interface CoverPanelProps {
  type: CoverType;
  color: string;
  label: string;
  replacement: string;
  strength: number;
  textDropped: boolean;
  regionCount: number;
  onChooseType: (type: CoverType) => void;
  onChoose: (color: string) => void;
  onChangeLabel: (text: string) => void;
  onChooseReplacement: (text: string) => void;
  onChangeReplacement: (text: string) => void;
  onChangeStrength: (strength: number) => void;
  onApplyAll: () => void;
}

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

const TEXTS = { bullets: BULLETS, fake: FAKE_PASSWORD } as const;
const textPresets = ["bullets", "fake"] as const;

type TextChoice = (typeof textPresets)[number] | "free";

function choiceOf(color: string): Choice {
  return presets.find((preset) => COLORS[preset] === color) ?? "custom";
}

function textChoiceOf(text: string): TextChoice {
  return textPresets.find((preset) => TEXTS[preset] === text) ?? "free";
}

const selected = (on: boolean) => (on ? "selected" : undefined);

export function CoverPanel({
  type,
  color,
  label,
  replacement,
  strength,
  textDropped,
  regionCount,
  onChooseType,
  onChoose,
  onChangeLabel,
  onChooseReplacement,
  onChangeReplacement,
  onChangeStrength,
  onApplyAll,
}: CoverPanelProps) {
  const { t } = useTranslation();
  const id = useId();
  const effect = type === "pixelate" || type === "blur";
  const [custom, setCustom] = useState("#2563eb");
  // Explicit, because a custom colour can equal black or white and must still show as Custom.
  const [choice, setChoice] = useState<Choice>(() => choiceOf(color));
  const [prevColor, setPrevColor] = useState(color);
  // Explicit like the colour: a free text can equal a preset and must still show as free.
  const [textChoice, setTextChoice] = useState<TextChoice>(() =>
    textChoiceOf(replacement),
  );
  const [prevReplacement, setPrevReplacement] = useState(replacement);
  const typed = useRef(replacement);
  const choose = useRef(onChoose);
  const colorInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    choose.current = onChoose;
  });

  if (color !== prevColor) {
    setPrevColor(color);
    if (!(choice === "custom" && color === custom)) {
      const next = choiceOf(color);
      setChoice(next);
      if (next === "custom") setCustom(color);
    }
  }

  if (replacement !== prevReplacement) {
    setPrevReplacement(replacement);
    if (!(textChoice === "free" && replacement === typed.current)) {
      setTextChoice(textChoiceOf(replacement));
    }
  }

  useEffect(() => {
    if (colorInput.current) colorInput.current.value = custom;
  }, [custom]);

  function chooseText(preset: (typeof textPresets)[number]) {
    setTextChoice(preset);
    onChooseReplacement(TEXTS[preset]);
  }

  function chooseFree() {
    setTextChoice("free");
    typed.current = replacement;
  }

  function choosePreset(preset: (typeof presets)[number]) {
    setChoice(preset);
    onChoose(COLORS[preset]);
  }

  function chooseCustom() {
    setChoice("custom");
    onChoose(custom);
  }

  // The colour picker applies on commit, not on every move of the picker, as a change event does.
  const colorRef = useCallback((element: HTMLInputElement | null) => {
    colorInput.current = element;
    if (!element) return;
    const commit = () => {
      setCustom(element.value);
      setChoice("custom");
      choose.current(element.value);
    };
    element.addEventListener("change", commit);
    return () => element.removeEventListener("change", commit);
  }, []);

  return (
    <fieldset className="group">
      <legend>{t("editor.cover")}</legend>
      <div
        className="segmented wrap-items"
        role="radiogroup"
        aria-label={t("cover.type")}
      >
        {types.map((kind) => (
          <label key={kind} className={selected(type === kind)}>
            <input
              type="radio"
              name={`${id}cover-type`}
              checked={type === kind}
              onChange={() => onChooseType(kind)}
            />
            {t(`cover.${kind}`)}
          </label>
        ))}
      </div>
      {type === "label" && (
        <label className="field">
          {t("cover.labelText")}
          <input
            type="text"
            maxLength={64}
            value={label}
            onChange={(event) => onChangeLabel(event.target.value)}
          />
        </label>
      )}
      {type === "replace" && (
        <div
          className="segmented wrap-items"
          role="radiogroup"
          aria-label={t("cover.replaceWith")}
        >
          {textPresets.map((preset) => (
            <label key={preset} className={selected(textChoice === preset)}>
              <input
                type="radio"
                name={`${id}cover-replacement`}
                checked={textChoice === preset}
                onChange={() => chooseText(preset)}
              />
              {preset === "bullets" ? t("cover.replaceBullets") : TEXTS.fake}
              {preset === "bullets" && (
                <span aria-hidden="true">{TEXTS.bullets}</span>
              )}
            </label>
          ))}
          <label className={selected(textChoice === "free")}>
            <input
              type="radio"
              name={`${id}cover-replacement`}
              checked={textChoice === "free"}
              onChange={chooseFree}
            />
            {t("cover.replaceFree")}
          </label>
        </div>
      )}
      {type === "replace" && textChoice === "free" && (
        <label className="field">
          {t("cover.replaceText")}
          <input
            type="text"
            maxLength={64}
            value={replacement}
            onChange={(event) => {
              typed.current = event.target.value;
              onChangeReplacement(typed.current);
            }}
          />
        </label>
      )}
      {effect && (
        <div className="slider">
          <span>
            <label htmlFor={`${id}strength`}>{t("cover.strength")}</label>
            <output htmlFor={`${id}strength`} aria-hidden="true">
              {strength}%
            </output>
          </span>
          <input
            id={`${id}strength`}
            type="range"
            min={MIN_STRENGTH}
            max={MAX_STRENGTH}
            step="5"
            value={strength}
            aria-valuetext={`${strength}%`}
            onChange={(event) => onChangeStrength(Number(event.target.value))}
          />
        </div>
      )}
      {effect && (
        <p className="note" role="note">
          {t("cover.notRedaction")}
        </p>
      )}
      {!effect && (
        <div
          className="segmented wrap-items"
          role="radiogroup"
          aria-label={t("cover.color")}
        >
          {presets.map((preset) => (
            <label key={preset} className={selected(choice === preset)}>
              <input
                type="radio"
                name={`${id}cover-color`}
                checked={choice === preset}
                onChange={() => choosePreset(preset)}
              />
              <span
                className="swatch"
                style={{ background: COLORS[preset] }}
                aria-hidden="true"
              />
              {t(`cover.${preset}`)}
            </label>
          ))}
          <div className={selected(choice === "custom")}>
            <label>
              <input
                type="radio"
                name={`${id}cover-color`}
                checked={choice === "custom"}
                onChange={chooseCustom}
              />
              {t("cover.custom")}
            </label>
            <input
              ref={colorRef}
              type="color"
              defaultValue={custom}
              aria-label={t("cover.customColor")}
            />
          </div>
        </div>
      )}
      {textDropped && (
        <p className="hint" role="status">
          {t(type === "label" ? "cover.labelDropped" : "cover.replaceDropped")}
        </p>
      )}
      <button type="button" disabled={regionCount === 0} onClick={onApplyAll}>
        {t("cover.applyAll")}
      </button>
      <p className="hint">{t("cover.hint")}</p>
    </fieldset>
  );
}
