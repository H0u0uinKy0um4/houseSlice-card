export const EDITOR_STYLES = `
  :host {
    display: block;
    color: var(--primary-text-color, #e1e1e1);
    font-family: var(--paper-font-body1_-_font-family, inherit);
  }
  .editor-root {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 4px 0 12px;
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
    font-size: 13px;
    font-weight: 700;
    color: var(--primary-text-color, #e1e1e1);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .section-hint {
    font-size: 11px;
    color: var(--secondary-text-color, #9b9b9b);
    margin: -4px 0 0;
    line-height: 1.4;
  }
  .subsection-title {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--primary-text-color, #e1e1e1);
  }
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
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
    font-size: 11px;
    color: var(--secondary-text-color, #9b9b9b);
    font-weight: 500;
  }
  input[type="text"],
  input[type="number"],
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--ha-card-background, #1c1c1c);
    color: var(--primary-text-color, #e1e1e1);
    border: 1px solid var(--divider-color, rgba(255,255,255,0.18));
    border-radius: 8px;
    padding: 9px 10px;
    font-size: 13px;
    font-family: inherit;
    outline: none;
  }
  input:focus, select:focus, textarea:focus {
    border-color: var(--primary-color, #38bdf8);
  }
  textarea {
    min-height: 180px;
    resize: vertical;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.45;
  }
  .btn {
    appearance: none;
    border: 1px solid var(--divider-color, rgba(255,255,255,0.2));
    background: var(--secondary-background-color, rgba(255,255,255,0.05));
    color: var(--primary-text-color, #e1e1e1);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .btn:hover {
    filter: brightness(1.15);
  }
  .btn-primary {
    background: rgba(56, 189, 248, 0.16);
    border-color: rgba(56, 189, 248, 0.35);
    color: #7dd3fc;
  }
  .btn-danger {
    background: rgba(239, 68, 68, 0.12);
    border-color: rgba(239, 68, 68, 0.3);
    color: #fca5a5;
  }
  .btn-small {
    padding: 6px 10px;
    font-size: 11px;
  }
  .btn-icon {
    width: 34px;
    min-width: 34px;
    padding: 8px 0;
    text-align: center;
    line-height: 1;
  }

  /* Structure toggles */
  .toggle-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .toggle-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid var(--divider-color, rgba(255,255,255,0.18));
    background: rgba(255,255,255,0.03);
    color: var(--primary-text-color, #e1e1e1);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    user-select: none;
  }
  .toggle-pill input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--primary-color, #38bdf8);
    cursor: pointer;
  }
  .toggle-pill.is-off {
    opacity: 0.6;
  }

  /* Room editor */
  .zone-block {
    border: 1px solid var(--divider-color, rgba(255,255,255,0.12));
    border-radius: 12px;
    padding: 12px;
    background: rgba(255,255,255,0.02);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .zone-block-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .zone-block-title {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .zone-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--primary-text-color, #e1e1e1);
  }
  .zone-count {
    font-size: 10px;
    color: var(--secondary-text-color, #9b9b9b);
    background: rgba(255,255,255,0.06);
    padding: 2px 7px;
    border-radius: 999px;
  }
  .zone-disabled-note {
    font-size: 11px;
    color: var(--secondary-text-color, #9b9b9b);
    font-style: italic;
  }
  .room-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .room-row {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(160px, 1.4fr) 96px auto;
    gap: 8px;
    align-items: end;
  }
  .room-row .field { margin: 0; }
  .field-size {
    min-width: 96px;
    max-width: 120px;
  }
  .room-row-actions {
    display: flex;
    align-items: flex-end;
    padding-bottom: 1px;
  }
  .empty-rooms {
    font-size: 12px;
    color: var(--secondary-text-color, #9b9b9b);
    padding: 8px 0 2px;
  }

  .preset-row {
    display: flex;
    gap: 8px;
    align-items: end;
    flex-wrap: wrap;
  }
  .preset-row .field {
    min-width: 220px;
    flex: 1;
  }

  .yaml-header {
    display: flex;
    align-items: center;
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
    font-size: 11px;
    color: #fca5a5;
    line-height: 1.4;
    min-height: 1.4em;
  }
  .yaml-hint {
    font-size: 11px;
    color: var(--secondary-text-color, #9b9b9b);
    line-height: 1.4;
  }
  .divider {
    height: 1px;
    background: var(--divider-color, rgba(255,255,255,0.1));
    margin: 2px 0;
  }

  @media (max-width: 600px) {
    .room-row {
      grid-template-columns: 1fr;
      gap: 6px;
      padding: 8px;
      border: 1px solid rgba(255,255,255,0.06);
      border-radius: 8px;
    }
    .room-row-actions { padding-bottom: 0; }
  }
`;
