/**
 * Common modal utilities and global listeners
 */
import { englishToBengaliDigits } from '../../utils/bengali';

export function initGlobalListeners(): void {
  // Real-time automatic transformation of English digits to Bengali digits across all inputs
  document.addEventListener(
    'input',
    function (e) {
      const target = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (!target) return;
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') return;
      if (
        target.type === 'password' ||
        target.type === 'file' ||
        target.type === 'checkbox' ||
        target.type === 'radio' ||
        target.type === 'date' ||
        target.type === 'email' ||
        target.type === 'url' ||
        target.dataset?.noBengaliDigits === 'true' ||
        target.classList.contains('input-qty-rate') ||
        target.classList.contains('input-bira-toka') ||
        (target.id &&
          (target.id.startsWith('qty-input-') ||
            target.id.startsWith('rate-input-') ||
            target.id.includes('username') ||
            target.id.startsWith('boot-') ||
            target.id.startsWith('auth-'))) ||
        Boolean(target.closest('#auth-screen-root, #view-super-admin, #view-users, #arot-user-modal, #arot-account-modal'))
      ) {
        return;
      }

      const val = target.value;
      if (val && /[0-9]/.test(val)) {
        const selStart = target.selectionStart;
        const selEnd = target.selectionEnd;
        const bengaliVal = englishToBengaliDigits(val);
        if (val !== bengaliVal) {
          target.value = bengaliVal;
          if (selStart !== null && selEnd !== null) {
            try {
              target.setSelectionRange(selStart, selEnd);
            } catch {
              // Ignore for inputs that do not support selection range
            }
          }
        }
      }
    },
    true
  );

  // Close Kachi dropdown menus when clicking outside
  document.addEventListener('click', function (e) {
    const target = e.target as HTMLElement | null;
    if (target && !target.closest('.kachi-menu-wrap')) {
      document.querySelectorAll('.kachi-menu-dropdown.active').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('.kachi-menu-btn.active').forEach((el) => el.classList.remove('active'));
    }
    // Close customer autocomplete dropdown when clicking outside
    if (target && !target.closest('.autocomplete-container')) {
      document.querySelectorAll('.autocomplete-dropdown.active').forEach((drop) => {
        drop.classList.remove('active');
      });
    }
  });
}
