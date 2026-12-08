/**
 * Dense list binding: keeps each dense headline's truncation declared truly.
 *
 * A dense list cuts each headline to one line with an ellipsis. Whether a
 * given headline is cut depends on the pane's width, the text size and focus
 * (a focused row shows its headline whole), none of which markup knows. This
 * measures each headline and sets `data-fc-truncated="true"` only while its
 * text is cut, removing it when the text fits, so the attribute stays the
 * truth. The full text belongs in the headline's `title` whatever its state.
 */

const HEADLINE = ".fc-list--dense .fc-list__headline";

/** The laid-out width of a headline's own text, without the hidden parts. */
function textWidth(headline: HTMLElement): number {
  const range = document.createRange();
  let width = 0;
  for (const node of headline.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    range.selectNodeContents(node);
    width += range.getBoundingClientRect().width;
  }
  return width;
}

/** Whether a headline's text is cut right now. */
export function isCut(headline: HTMLElement): boolean {
  if (headline.scrollWidth > headline.clientWidth) return true;
  // scrollWidth and clientWidth are rounded to whole pixels, so text a fraction
  // of a pixel too wide ties with its box; compare the fractional widths then.
  const style = getComputedStyle(headline);
  const box =
    headline.getBoundingClientRect().width -
    parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd) -
    parseFloat(style.borderInlineStartWidth) - parseFloat(style.borderInlineEndWidth);
  return textWidth(headline) > box + 0.01;
}

/** Sets or removes one headline's declaration from its measured state. */
export function declare(headline: HTMLElement): void {
  if (isCut(headline)) headline.setAttribute("data-fc-truncated", "true");
  else headline.removeAttribute("data-fc-truncated");
}

/**
 * Binds every dense headline under `root`, now and as the page resizes or
 * focus moves. Returns a function that stops watching.
 */
export function bindDenseLists(root: ParentNode = document): () => void {
  const headlines = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(HEADLINE)];
  const sync = (): void => headlines().forEach(declare);
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null;
  headlines().forEach((headline) => observer?.observe(headline));
  // Focus reveals a whole headline, and leaving it cuts the text again; the
  // style changes with focus, so measure on the next frame.
  const onFocus = (): void => {
    requestAnimationFrame(sync);
  };
  const target = root as unknown as EventTarget;
  target.addEventListener("focusin", onFocus);
  target.addEventListener("focusout", onFocus);
  sync();
  return () => {
    observer?.disconnect();
    target.removeEventListener("focusin", onFocus);
    target.removeEventListener("focusout", onFocus);
  };
}
