/**
 * Navigation sidebar bindings.
 *
 * The sidebar is links, so it needs no keyboard model: Tab walks them and the
 * browser activates them. The one behaviour it adds is collapsing to an icon
 * rail, driven by the toggle's `aria-expanded`. The stylesheet reads that same
 * attribute, so the announced state and the drawn state cannot disagree.
 *
 * Collapsing hides labels visually but keeps them as each link's accessible
 * name, so a screen reader hears the same sidebar either way.
 *
 * If focus is inside a part the rail hides (a group label, or a nested link),
 * collapsing would strand it on an invisible element, so focus moves to the
 * toggle first.
 *
 * A sidebar directly in an `.fc-app` frame gets the frame's `.fc-app__scrim`,
 * added just before it unless the page already has one, which opts the frame
 * into a drawer: in a frame too narrow for it (see app.css), the expanded
 * sidebar lies over the page. A drawer closes once a link in it is chosen, on
 * Escape (focus returns to the toggle), when focus moves out of it, so no
 * control behind the scrim is ever focused, and on a click on the scrim. The
 * scrim being laid out is how the binding knows the frame is narrow, so the
 * rule lives in one place, the stylesheet. Without the binding there is no
 * scrim, so the expanded sidebar stays beside the page.
 *
 * In the rail, each link's label becomes its `title`, so a mouse user can read
 * the name the icon stands for. An `fc-tooltip` cannot do this job: the sidebar
 * scrolls, and a scroll container clips an absolutely positioned bubble.
 */

export interface NavOptions {
  /** Called with the new expanded state after a toggle. */
  onToggle?: (expanded: boolean) => void;
}

let uid = 0;

/** The instance `bindNavs` created for each sidebar, which alone may clear its marker. */
const markerOwner = new WeakMap<HTMLElement, FutureCssNav>();

/**
 * The title a binding set on each link for the rail. A title is the binding's
 * only while it still holds that value; anything else the app wrote is kept.
 */
const railTitles = new WeakMap<HTMLElement, string>();

export class FutureCssNav {
  private readonly root: HTMLElement;
  private readonly toggle: HTMLElement | null;
  private readonly options: NavOptions;
  /** The frame's scrim, when the sidebar is a frame's own. */
  private readonly scrim: HTMLElement | null;
  /** Whether this binding added the scrim, and so removes it on destroy. */
  private readonly ownsScrim: boolean;
  private readonly onClick = () => {
    // aria-disabled keeps the toggle focusable, so it still receives clicks.
    if (this.toggle?.getAttribute("aria-disabled") === "true") return;
    this.setExpanded(!this.expanded);
  };

  constructor(root: HTMLElement | string, options: NavOptions = {}) {
    const el = typeof root === "string" ? document.querySelector<HTMLElement>(root) : root;
    if (!el) throw new Error(`FutureCssNav: no element for ${String(root)}`);
    this.root = el;
    this.options = options;
    this.toggle = el.querySelector<HTMLElement>(".fc-nav__toggle");
    const frame = el.parentElement?.classList.contains("fc-app") ? el.parentElement : null;
    let scrim = frame?.querySelector<HTMLElement>(":scope > .fc-app__scrim") ?? null;
    this.ownsScrim = frame !== null && scrim === null && this.toggle !== null;
    if (this.ownsScrim) {
      scrim = el.ownerDocument.createElement("div");
      scrim.className = "fc-app__scrim";
      scrim.setAttribute("aria-hidden", "true");
      el.before(scrim);
    }
    this.scrim = this.toggle ? scrim : null;

    if (this.toggle) {
      if (!el.id) el.id = `fc-nav-${++uid}`;
      if (!this.toggle.hasAttribute("aria-controls")) this.toggle.setAttribute("aria-controls", el.id);
      if (!this.toggle.hasAttribute("aria-expanded")) this.toggle.setAttribute("aria-expanded", "true");
      this.toggle.addEventListener("click", this.onClick);
      el.addEventListener("click", this.onChoose);
      el.addEventListener("keydown", this.onKeydown);
      el.addEventListener("focusout", this.onLeave);
      this.scrim?.addEventListener("click", this.onScrim);
    }
    // Links and labels can change while collapsed, so each link's title is
    // also refreshed as the pointer or focus reaches it, just before it shows.
    el.addEventListener("pointerover", this.onReach);
    el.addEventListener("focusin", this.onReach);
    this.syncTitles();
  }

  /** Whether the sidebar shows its labels. A sidebar with no toggle is always expanded. */
  get expanded(): boolean {
    return this.toggle?.getAttribute("aria-expanded") !== "false";
  }

  /** Expands or collapses the sidebar. A no-op without a toggle. */
  setExpanded(expanded: boolean): void {
    const toggle = this.toggle;
    if (!toggle || expanded === this.expanded) return;
    if (!expanded && this.focusWillBeHidden()) toggle.focus();
    toggle.setAttribute("aria-expanded", String(expanded));
    this.syncTitles();
    this.options.onToggle?.(expanded);
  }

  /**
   * Removes listeners, and releases the bound marker if `bindNavs` gave it to
   * this instance, so the sidebar can be bound again. Safe to call twice. The
   * sidebar keeps its last state.
   */
  destroy(): void {
    this.toggle?.removeEventListener("click", this.onClick);
    this.root.removeEventListener("click", this.onChoose);
    this.root.removeEventListener("keydown", this.onKeydown);
    this.root.removeEventListener("focusout", this.onLeave);
    this.scrim?.removeEventListener("click", this.onScrim);
    if (this.ownsScrim) this.scrim?.remove();
    this.root.removeEventListener("pointerover", this.onReach);
    this.root.removeEventListener("focusin", this.onReach);
    if (markerOwner.get(this.root) === this) {
      markerOwner.delete(this.root);
      // A host may have handed the element to another binding since; its
      // marker is not ours to remove.
      if (this.root.getAttribute("data-fc-bound") === "nav") this.root.removeAttribute("data-fc-bound");
    }
  }

  /** Whether the expanded sidebar lies over the page: its frame is too narrow to share. */
  get drawer(): boolean {
    return this.expanded && this.scrim !== null && getComputedStyle(this.scrim).display !== "none";
  }

  /** Closes a drawer, moving focus that was inside it to the toggle, which stays shown. */
  private closeDrawer(): void {
    if (!this.drawer) return;
    if (this.root.contains(this.root.ownerDocument.activeElement)) this.toggle?.focus();
    this.setExpanded(false);
  }

  private readonly onChoose = (event: Event) => {
    const link = (event.target as Element).closest(".fc-nav__link");
    if (link && this.root.contains(link)) this.closeDrawer();
  };

  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || !this.drawer) return;
    event.preventDefault();
    this.closeDrawer();
  };

  private readonly onScrim = () => this.closeDrawer();

  /** Tab out of a drawer, or focus moved by a script: close it, so the focus is never behind the scrim. */
  private readonly onLeave = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !this.root.contains(next)) this.closeDrawer();
  };

  private readonly onReach = (event: Event) => {
    if (this.expanded) return;
    const link = (event.target as Element).closest<HTMLElement>(".fc-nav__link");
    if (link && this.root.contains(link)) this.titleLink(link);
  };

  private syncTitles(): void {
    for (const link of this.root.querySelectorAll<HTMLElement>(".fc-nav__link")) {
      if (!this.expanded) this.titleLink(link);
      else if (railTitles.has(link)) {
        if (link.getAttribute("title") === railTitles.get(link)) link.removeAttribute("title");
        railTitles.delete(link);
      }
    }
  }

  /** Titles a link with its current label, unless the app gave it a title of its own. */
  private titleLink(link: HTMLElement): void {
    const current = link.getAttribute("title");
    const ours = railTitles.get(link);
    if (current !== null && current !== ours) {
      railTitles.delete(link);
      return;
    }
    const label = link.querySelector(".fc-nav__label")?.textContent?.trim();
    if (label) {
      link.setAttribute("title", label);
      railTitles.set(link, label);
    } else if (ours !== undefined) {
      link.removeAttribute("title");
      railTitles.delete(link);
    }
  }

  private focusWillBeHidden(): boolean {
    const active = this.root.ownerDocument.activeElement;
    if (!active || !this.root.contains(active)) return false;
    return active.closest(".fc-nav__group-label, .fc-nav__list--nested") !== null;
  }
}

/** Binds every `.fc-nav` under `root` that is not already bound. */
export function bindNavs(root: ParentNode = document, options: NavOptions = {}): FutureCssNav[] {
  const bound: FutureCssNav[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(".fc-nav:not([data-fc-bound])")) {
    el.setAttribute("data-fc-bound", "nav");
    const nav = new FutureCssNav(el, options);
    markerOwner.set(el, nav);
    bound.push(nav);
  }
  return bound;
}
