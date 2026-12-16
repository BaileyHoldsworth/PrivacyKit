import { showToast } from './toast';

/** Copy text to the clipboard with toast feedback. Returns success. */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied to clipboard');
    return true;
  } catch {
    showToast('Copy failed. Select the text and copy it manually.', 'error');
    return false;
  }
}

/**
 * Auto-wiring: any <button data-copy-target="#sel"> copies the value (form
 * fields) or textContent (anything else) of the targeted element.
 * BaseLayout calls this once per page.
 */
export function wireCopyButtons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.querySelector<HTMLElement>(btn.dataset.copyTarget!);
      if (!target) return;
      const text =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
          ? target.value
          : (target.textContent ?? '');
      void copyText(text).then((ok) => {
        if (ok) flashCopied(btn);
      });
    });
  });
}

/** Briefly relabel a "Copy" button as "Copied" so feedback lands where the eye is. */
function flashCopied(btn: HTMLElement): void {
  const label = btn.textContent?.trim();
  if (label !== 'Copy' && label !== 'Copied') return;
  window.clearTimeout(Number(btn.dataset.copiedTimer ?? 0));
  btn.textContent = 'Copied';
  btn.dataset.copied = '';
  btn.dataset.copiedTimer = String(
    window.setTimeout(() => {
      btn.textContent = 'Copy';
      delete btn.dataset.copied;
    }, 1400)
  );
}
