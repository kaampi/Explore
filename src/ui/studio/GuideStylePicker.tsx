import { useState } from "react";
import {
  imageStyleById,
  imageStyleExample,
  imageStyleGroups,
  imageStyles,
  type ImageStyle,
} from "../../library/imageStyles";
import { useTranslate, type TranslationKey } from "../i18n/LanguageProvider";
import { Modal } from "../components/Modal";

/** Comic's groups, in Comic's order, with the words for them. A group Explore does not know shows as it is. */
const GROUP_WORDS: Record<string, TranslationKey> = {
  "Stylized Comics": "gsGroup0",
  "Realistic Comics": "gsGroup1",
  "Manga & Japanese Drawing": "gsGroup2",
  "Modern Comics": "gsGroup3",
  Painting: "gsGroup4",
  "Drawing & Print": "gsGroup5",
  "Collage & Graphic Illustration": "gsGroup6",
  Photographic: "gsGroup7",
};

export function useGroupName() {
  const t = useTranslate();
  return (group: string) => (GROUP_WORDS[group] ? t(GROUP_WORDS[group]) : group);
}

/**
 * The style picker: the styles in groups that open one at a time, with large example pictures and the
 * name of each. The chosen style is shown on top with its picture, name and group, and every picture
 * can be enlarged. It has the same layout as Comic's picker for a new album; Explore has its own copy.
 */
export function GuideStylePicker({
  value,
  onChange,
  disabled,
}: {
  value: string | undefined;
  onChange: (style: ImageStyle) => void;
  disabled: boolean;
}) {
  const t = useTranslate();
  const groupName = useGroupName();
  const selected = value ? imageStyleById(value) : undefined;
  const groups = imageStyleGroups();
  const [open, setOpen] = useState<string | undefined>(selected?.group ?? groups[0]);
  const [zoom, setZoom] = useState<ImageStyle>();
  return (
    <div className="guide-styles">
      {selected && (
        <div className="guide-styles__selected" role="status">
          <img src={imageStyleExample(selected.id)} alt="" />
          <div>
            <span className="guide-muted">{t("gsStyleSelected")}</span>
            <strong>{selected.name}</strong>
            <small>{groupName(selected.group)}</small>
          </div>
          <span aria-hidden="true">✓</span>
        </div>
      )}
      {groups.map((group) => {
        const members = imageStyles().filter((style) => style.group === group);
        const isOpen = open === group;
        return (
          <section className="guide-styles__group" key={group}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? undefined : group)}
              >
                <span aria-hidden="true">{isOpen ? "−" : "+"}</span> {groupName(group)}
                <small> · {t("gsStyleCount", { count: members.length })}</small>
              </button>
            </h3>
            {isOpen && (
              <fieldset className="guide-styles__grid">
                <legend className="visually-hidden">{groupName(group)}</legend>
                {members.map((style) => (
                  <div
                    className={`guide-styles__choice${style.id === value ? " is-selected" : ""}`}
                    key={style.id}
                  >
                    <label>
                      <input
                        type="radio"
                        name="setup-style"
                        value={style.id}
                        checked={style.id === value}
                        disabled={disabled}
                        onChange={() => onChange(style)}
                      />
                      <img src={imageStyleExample(style.id)} alt="" loading="lazy" />
                      <strong>{style.name}</strong>
                    </label>
                    <button
                      type="button"
                      className="guide-styles__zoom"
                      aria-label={t("gsStyleEnlarge", { style: style.name })}
                      onClick={() => setZoom(style)}
                    >
                      ⤢
                    </button>
                  </div>
                ))}
              </fieldset>
            )}
          </section>
        );
      })}
      <p className="guide-muted">{t("gsStyleCopy")}</p>
      {zoom && (
        <Modal title={zoom.name} onClose={() => setZoom(undefined)} wide>
          <img className="guide-styles__large" src={imageStyleExample(zoom.id)} alt={zoom.name} />
        </Modal>
      )}
    </div>
  );
}
