const tablist = document.querySelector<HTMLElement>('[role="tablist"]');
if (!tablist) throw new Error('Немає [role="tablist"]');
const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

const select = (tab: HTMLButtonElement): void => {
  tabs.forEach((t) => {
    const selected = t === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls') ?? '');
    if (panel) panel.hidden = !selected;
  });
  tab.focus();
};

const neighbour: Record<string, (index: number) => number> = {
  ArrowRight: (index) => (index + 1) % tabs.length,
  ArrowLeft: (index) => (index - 1 + tabs.length) % tabs.length,
  Home: () => 0,
  End: () => tabs.length - 1,
};

tablist.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const tab = event.target.closest<HTMLButtonElement>('[role="tab"]');
  if (tab) select(tab);
});

tablist.addEventListener('keydown', (event) => {
  const move = neighbour[event.key];
  const index = tabs.indexOf(event.target as HTMLButtonElement);
  if (!move || index === -1) return;
  event.preventDefault();
  const next = tabs[move(index)];
  if (next) select(next);
});
