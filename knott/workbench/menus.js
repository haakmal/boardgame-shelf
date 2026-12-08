// Anchor the String actions menu to its own button, correcting only viewport overflow.
export function anchorMenu(menu, { gutter = 12 } = {}) {
  const doc = menu.ownerDocument || globalThis.document;
  const view = doc?.defaultView || globalThis.window || globalThis;
  function position() {
    if (!menu.open) { menu.style.removeProperty('--menu-left'); return; }
    const popup = menu.querySelector('.menu-popover');
    const viewport = doc?.documentElement?.clientWidth || view.innerWidth;
    if (!popup || !viewport) return;
    const left = menu.getBoundingClientRect().left;
    const width = popup.getBoundingClientRect().width;
    const target = Math.max(gutter, Math.min(left, viewport - width - gutter));
    menu.style.setProperty('--menu-left', `${target - left}px`);
  }
  menu.addEventListener('toggle', position);
  view.addEventListener?.('resize', position);
  const observer = view.ResizeObserver ? new view.ResizeObserver(position) : null;
  observer?.observe(menu);
  if (menu.parentElement) observer?.observe(menu.parentElement);
  position();
  return () => {
    menu.removeEventListener?.('toggle', position);
    view.removeEventListener?.('resize', position);
    observer?.disconnect();
    menu.style.removeProperty('--menu-left');
  };
}
