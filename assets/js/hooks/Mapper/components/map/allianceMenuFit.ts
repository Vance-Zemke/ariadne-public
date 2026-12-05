// Alliance Map theme — 5 Dec 2026: right-click menus stay on the screen.
// A menu or side menu that would run off the bottom is moved up; one taller than the screen scrolls inside itself.
// The menus are drawn outside the theme's root element, so the page is watched while the theme is in use.
export const installMenuFit = () => {
  let raf = 0;
  const pass = () => {
    raf = 0;
    const menus = document.querySelectorAll<HTMLElement>('.p-contextmenu');
    if (!menus.length) return;
    const z = 1; // the menus follow "Interface size" through the page's base text size, no zoom of their own
    const vh = window.innerHeight - 4;
    menus.forEach(menu => {
      const r = menu.getBoundingClientRect();
      if (r.height && r.bottom > vh + 1) menu.style.top = `${Math.max(4, r.top - (r.bottom - vh)) + window.scrollY}px`;
      menu.querySelectorAll<HTMLElement>('.p-submenu-list').forEach(sub => {
        if (!sub.offsetParent) return;
        const s = sub.getBoundingClientRect();
        if (!s.height) return;
        if (s.height > vh - 4) {
          const mh = `${Math.floor((vh - 4) / z)}px`;
          if (sub.style.maxHeight !== mh) {
            sub.style.maxHeight = mh;
            sub.style.overflowY = 'auto';
          }
        }
        const shift = Math.min(s.bottom - vh, Math.max(0, s.top - 4));
        if (shift > 1) sub.style.top = `${(parseFloat(sub.style.top) || 0) - shift / z}px`;
      });
    });
  };
  const obs = new MutationObserver(() => {
    if (!raf) raf = requestAnimationFrame(pass);
  });
  obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  return () => {
    obs.disconnect();
    if (raf) cancelAnimationFrame(raf);
  };
};
