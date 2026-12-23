import { CARD_BUILD_DATE, CARD_TAG, CARD_VERSION, EDITOR_TAG } from "./constants.js";
import { HouseTempCard } from "./house-temp-card.js";
import { HouseTempCardEditor } from "./house-temp-card-editor.js";

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, HouseTempCard);
}
if (!customElements.get(EDITOR_TAG)) {
  customElements.define(EDITOR_TAG, HouseTempCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: "House Temp Card",
    preview: true,
    description: "2D house cross-section card showing live room temperatures with thermal color coding.",
    documentationURL: "https://github.com/iuarchbtw/houseSlice-card",
  });
}

console.info(
  `%c HOUSE-TEMP-CARD %c v${CARD_VERSION} (${CARD_BUILD_DATE}) `,
  "color: #0b0f14; background: #7dd3fc; font-weight: 700; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #e1e1e1; background: #1c1c1c; font-weight: 600; padding: 2px 6px; border-radius: 0 4px 4px 0;"
);
