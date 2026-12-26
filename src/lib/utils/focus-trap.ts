import type { Attachment } from "svelte/attachments";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const trapFocus: Attachment<HTMLElement> = (node) => {
  const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focusable = () => Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));

  // Dialogs whose primary control is a text field should open ready to type.
  const textField = node.querySelector<HTMLElement>("input:not([disabled]), textarea:not([disabled])");
  (textField ?? focusable()[0] ?? node).focus();

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const items = focusable();
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  node.addEventListener("keydown", onKeydown);

  return () => {
    node.removeEventListener("keydown", onKeydown);
    previouslyFocused?.focus();
  };
};
