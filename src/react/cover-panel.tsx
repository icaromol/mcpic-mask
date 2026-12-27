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
const CUSTOM = "#2563eb";

const TEXTS = { bullets: BULLETS, fake: FAKE_PASSWORD } as const;
const textPresets = ["bullets", "fake"] as const;

function choiceOf(color: string): (typeof presets)[number] | "custom" {
  return presets.find((preset) => COLORS[preset] === color) ?? "custom";
}

function textChoiceOf(text: string): (typeof textPresets)[number] | "free" {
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
}: CoverPanelProps) {
  const { t } = useTranslation();
  const effect = type === "pixelate" || type === "blur";
  const choice = choiceOf(color);
  const textChoice = textChoiceOf(replacement);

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
              name="cover-type"
              checked={type === kind}
              readOnly
            />
            {t(`cover.${kind}`)}
          </label>
        ))}
      </div>
      {type === "label" && (
        <label className="field">
          {t("cover.labelText")}
          <input type="text" maxLength={64} value={label} readOnly />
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
                name="cover-replacement"
                checked={textChoice === preset}
                readOnly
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
              name="cover-replacement"
              checked={textChoice === "free"}
              readOnly
            />
            {t("cover.replaceFree")}
          </label>
        </div>
      )}
      {type === "replace" && textChoice === "free" && (
        <label className="field">
          {t("cover.replaceText")}
          <input type="text" maxLength={64} value={replacement} readOnly />
        </label>
      )}
      {effect && (
        <div className="slider">
          <span>
            <label htmlFor="cover-strength">{t("cover.strength")}</label>
            <output htmlFor="cover-strength" aria-hidden="true">
              {strength}%
            </output>
          </span>
          <input
            id="cover-strength"
            type="range"
            min={MIN_STRENGTH}
            max={MAX_STRENGTH}
            step="5"
            value={strength}
            aria-valuetext={`${strength}%`}
            readOnly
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
                name="cover-color"
                checked={choice === preset}
                readOnly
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
                name="cover-color"
                checked={choice === "custom"}
                readOnly
              />
              {t("cover.custom")}
            </label>
            <input
              type="color"
              value={choice === "custom" ? color : CUSTOM}
              aria-label={t("cover.customColor")}
              readOnly
            />
          </div>
        </div>
      )}
      {textDropped && (
        <p className="hint" role="status">
          {t(type === "label" ? "cover.labelDropped" : "cover.replaceDropped")}
        </p>
      )}
      <button type="button" disabled={regionCount === 0}>
        {t("cover.applyAll")}
      </button>
      <p className="hint">{t("cover.hint")}</p>
    </fieldset>
  );
}
