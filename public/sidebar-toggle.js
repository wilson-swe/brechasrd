(() => {
  const panel = document.getElementById('navigation');
  const toggle = panel?.querySelector('.sidebar-toggle');
  if (!toggle) return;

  const desktop = matchMedia('(width > 780px)');
  const groups = [...panel.querySelectorAll('nav details')];
  let closedGroups = [];
  const isExpanded = () => toggle.getAttribute('aria-expanded') === 'true';
  const showLabels = () => panel.removeAttribute('data-label-dismissed');

  const setExpanded = (expanded) => {
    if (expanded === isExpanded()) return;
    if (expanded) {
      for (const group of closedGroups) group.open = false;
      closedGroups = [];
    } else {
      closedGroups = groups.filter(group => !group.open);
      for (const group of closedGroups) group.open = true;
    }
    const label = expanded ? 'Plegar panel' : 'Expandir panel';
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    showLabels();
  };

  toggle.addEventListener('click', () => {
    if (desktop.matches) setExpanded(!isExpanded());
  });
  desktop.addEventListener('change', ({ matches }) => {
    if (!matches) setExpanded(true);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !isExpanded()) panel.setAttribute('data-label-dismissed', '');
  });
  panel.addEventListener('focusin', showLabels);
  panel.addEventListener('pointerover', (event) => {
    const control = event.target.closest('a, button');
    if (control && !control.contains(event.relatedTarget)) showLabels();
  });
  toggle.hidden = false;
})();
