import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { useTranslate } from "../i18n/LanguageProvider";

export type OpeningPreview = {
  place: string;
  image: string | undefined;
  arrival: string;
  people: string[];
  actions: { id: string; label: string }[];
};

export function GuideOpeningPreview({
  opening,
  scrollable = false,
}: {
  opening: OpeningPreview;
  /** A box that scrolls by itself, with the keyboard too. Beside the writing field. */
  scrollable?: boolean;
}) {
  const t = useTranslate();
  return (
    <div
      className="guide-opening-preview"
      {...(scrollable
        ? { "data-scrollable": "", tabIndex: 0, role: "region", "aria-label": t("cgPlayerPreview") }
        : {})}
    >
      {opening.image && <img className="guide-opening-image" src={opening.image} alt="" />}
      {opening.place && <p className="guide-opening-place">{opening.place}</p>}
      {opening.arrival.trim() ? (
        <p className="guide-opening-text">{opening.arrival}</p>
      ) : (
        <p className="guide-muted">{t("cgPreviewEmpty")}</p>
      )}
      {opening.people.length > 0 && (
        <p>{t("cgPreviewPeople", { names: opening.people.join(", ") })}</p>
      )}
    </div>
  );
}

export function GuideOpeningDialog({
  opening,
  close,
}: {
  opening: OpeningPreview;
  close: () => void;
}) {
  const t = useTranslate();
  return (
    <Modal title={t("cgPreviewOpening")} onClose={close} bare>
      <article className="guide-opening-dialog">
        <header>
          <h2>{t("cgPlayerPreview")}</h2>
          <Button onClick={close}>{t("cgBackToWriting")}</Button>
        </header>
        <GuideOpeningPreview opening={opening} />
        <h3>{t("cgPreviewActions")}</h3>
        {opening.actions.length ? (
          <ul>
            {opening.actions.map(({ id, label }) => (
              <li key={id}>{label}</li>
            ))}
          </ul>
        ) : (
          <p className="guide-muted">{t("cgPreviewNoActions")}</p>
        )}
      </article>
    </Modal>
  );
}
