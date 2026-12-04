'use client';

import { RawHtmlSection } from '../common/RawHtmlSection';

const HTML = "<!-- Modal: Select Kachi for Chalan -->\n    <div class=\"modal-overlay\" id=\"select-chalan-modal\">\n      <div class=\"modal-box\" style=\"max-width: 440px;\">\n        <div class=\"modal-header\">\n          <span>চালানের জন্য কাঁচি নির্বাচন</span>\n          <button type=\"button\" class=\"modal-close-x\" onclick=\"closeChalanSelectorModal()\">✕</button>\n        </div>\n        <div class=\"modal-body\">\n          <p style=\"font-size: 13.5px; color: #475569; margin-bottom: 6px;\">\n            যে কাঁচির বিক্রয় চালান প্রস্তুত করতে চান তা নির্বাচন করুন:\n          </p>\n          <div id=\"chalan-modal-kachi-list\" style=\"display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto;\"></div>\n        </div>\n        <div class=\"modal-footer\">\n          <button type=\"button\" class=\"btn btn-secondary\" onclick=\"closeChalanSelectorModal()\">বন্ধ করুন</button>\n        </div>\n      </div>\n    </div>";

export function ChalanModals() {
  return <RawHtmlSection html={HTML} />;
}
