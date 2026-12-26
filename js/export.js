import { formatChf } from './planner.js';
import { DEFAULT_SHORTCUT_NAME } from './config.js';

/**
 * Erstellt die formatierte Einkaufsliste für Apple Erinnerungen (1 Zeile = 1 Eintrag).
 */
export function formatShoppingListText(items, options = {}) {
  const { includePrices = true } = options;
  const toBuy = items.filter((item) => !item.done);

  if (toBuy.length === 0) return '';

  const formatLine = (item) => {
    const qty = item.amountLabel ? `${item.amountLabel} ` : '';
    const price = includePrices && item.chf > 0 ? ` (~${formatChf(item.chf)})` : '';
    return `${qty}${item.name}${price}`.trim();
  };

  return toBuy.map(formatLine).join('\n');
}

/**
 * Baut den Apple-Kurzbefehl-URL-Link zum direkten Übergeben der Liste.
 * Auf iPhone/iPad/Mac öffnet dieser Link den Kurzbefehl und übergibt jede Zeile.
 */
export function buildAppleShortcutUrl(text, shortcutName = DEFAULT_SHORTCUT_NAME) {
  const name = encodeURIComponent((shortcutName || DEFAULT_SHORTCUT_NAME).trim());
  const payload = encodeURIComponent(text);
  return `shortcuts://run-shortcut?name=${name}&input=text&text=${payload}`;
}

export async function copyToClipboard(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback unten
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export async function shareShoppingList(text) {
  if (!text) return false;
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Einkaufsliste',
        text
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
