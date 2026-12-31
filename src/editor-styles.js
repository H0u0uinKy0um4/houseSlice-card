export const EDITOR_STYLES = `
  :host {
    display: block;
    color: var(--primary-text-color);
  }
  .editor-root {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 4px 0 8px;
  }
  .section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .section-title {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    color: var(--primary-text-color);
    letter-spacing: 0;
  }
  .section-hint {
    font-size: 12px;
    color: var(--secondary-text-color);
    margin: -4px 0 0;
    line-height: 1.45;
  }
  .divider {
    height: 1px;
    background: var(--divider-color);
    margin: 0;
  }

  /* Buttons */
  .btn {
    appearance: none;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--primary-text-color);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    font-family: inherit;
  }
  .btn:hover { background: rgba(var(--rgb-primary-text-color, 255,255,255), 0.04); }
  .btn-primary {
    color: var(--primary-color);
    border-color: color-mix(in srgb, var(--primary-color) 35%, var(--divider-color));
    background: color-mix(in srgb, var(--primary-color) 8%, transparent);
  }
  .btn-small {
    padding: 6px 10px;
    font-size: 12px;
  }

  /* Structure toggles */
  .toggle-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  .toggle-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--primary-text-color);
    font-size: 14px;
    cursor: pointer;
    user-select: none;
  }
  .toggle-pill input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--primary-color);
    cursor: pointer;
  }
  .toggle-pill.is-off {
    color: var(--secondary-text-color);
  }

  .row {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1;
  }
  .field label {
    font-size: 12px;
    color: var(--secondary-text-color);
    font-weight: 400;
  }
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--mdc-text-field-fill-color, var(--input-fill-color, rgba(255,255,255,0.05)));
    color: var(--primary-text-color);
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    font-family: inherit;
    outline: none;
    min-height: 48px;
  }
  select:focus, textarea:focus {
    border-color: var(--primary-color);
  }
  textarea {
    min-height: 180px;
    resize: vertical;
    font-family: var(--code-font-family, monospace);
    font-size: 12px;
    line-height: 1.45;
  }

  /* Zone blocks */
  .zone-block {
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--ha-card-background, var(--card-background-color));
    overflow: hidden;
  }
  .zone-block-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 16px;
    background: transparent;
  }
  .zone-collapse-btn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
    border: none;
    background: transparent;
    color: inherit;
    padding: 4px 0;
    margin: 0;
    cursor: pointer;
    text-align: left;
    font: inherit;
  }
  .zone-chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--secondary-text-color);
    flex-shrink: 0;
  }
  .zone-block-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .zone-name {
    font-size: 15px;
    font-weight: 500;
    color: var(--primary-text-color);
  }
  .zone-count {
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  .zone-header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }
  .zone-block.is-hidden,
  .room-card.is-hidden {
    opacity: 0.55;
  }
  .auto-hint {
    color: var(--secondary-text-color);
    font-weight: 400;
    font-size: 11px;
  }
  .zone-disabled-note {
    font-size: 12px;
    color: var(--secondary-text-color);
    padding: 0 16px 12px;
    margin-top: -6px;
  }
  .zone-body {
    padding: 0 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty-rooms {
    font-size: 13px;
    color: var(--secondary-text-color);
    padding: 4px 0;
  }

  /* Room cards */
  .room-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .room-card {
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--secondary-background-color, rgba(255,255,255,0.03));
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .room-card-top {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .room-index {
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
    color: var(--primary-color);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
    flex-shrink: 0;
  }
  .room-card-title {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 500;
    color: var(--primary-text-color);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .room-card-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }
  .icon-btn {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .icon-btn:hover:not(:disabled) {
    background: rgba(var(--rgb-primary-text-color, 255,255,255), 0.06);
    color: var(--primary-text-color);
  }
  .icon-btn:disabled {
    opacity: 0.28;
    cursor: default;
  }
  .icon-btn.danger:hover {
    background: rgba(244, 67, 54, 0.12);
    color: var(--error-color, #f44336);
  }
  .icon-btn svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
    display: block;
  }

  .room-fields {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .field-label {
    font-size: 12px;
    color: var(--secondary-text-color);
    margin-bottom: 4px;
    display: block;
  }
  ha-selector, ha-textfield {
    display: block;
    width: 100%;
  }
  .native-input {
    width: 100%;
    box-sizing: border-box;
    background: var(--mdc-text-field-fill-color, var(--input-fill-color, rgba(255,255,255,0.05)));
    color: var(--primary-text-color);
    border: 1px solid var(--outline-color, var(--divider-color));
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    font-family: inherit;
    outline: none;
    min-height: 48px;
  }
  .native-input:focus {
    border-color: var(--primary-color);
  }
  .room-name-input {
    flex: 1;
    min-width: 0;
    min-height: 42px;
    padding: 8px 12px;
  }
  .size-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .size-row-label {
    margin: 0;
    min-width: 34px;
  }
  .size-segments {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }
  .size-seg {
    min-width: 36px;
    height: 32px;
    padding: 0 8px;
    border-radius: 8px;
    border: 1px solid var(--outline-color, var(--divider-color));
    background: transparent;
    color: var(--secondary-text-color);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
  }
  .size-seg:hover {
    background: rgba(var(--rgb-primary-text-color,255,255,255),0.06);
    color: var(--primary-text-color);
  }
  .size-seg.active {
    background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    border-color: color-mix(in srgb, var(--primary-color) 45%, var(--divider-color));
    color: var(--primary-color);
  }

  .yaml-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .yaml-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .yaml-error {
    font-size: 12px;
    color: var(--error-color, #f44336);
    line-height: 1.4;
    min-height: 1.2em;
  }
  .yaml-hint {
    font-size: 12px;
    color: var(--secondary-text-color);
    line-height: 1.4;
    margin-top: 4px;
  }

  @media (max-width: 700px) {
    .room-fields {
      grid-template-columns: 1fr;
      gap: 8px;
    }
  }
`;
