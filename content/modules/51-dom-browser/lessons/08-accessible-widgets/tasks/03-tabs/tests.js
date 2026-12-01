const tab = (id) => must($(`#tab-${id}`), `Немає #tab-${id}.`);
const state = () =>
  $$('[role="tab"]').map((t) => [t.id.replace('tab-', ''), t.getAttribute('aria-selected'), t.tabIndex, !isHidden(document.getElementById(t.getAttribute('aria-controls')))]);
const expectSelected = (id) => {
  expect(state(), `Вибрана має бути «${id}»: aria-selected, tabindex 0 і видима панель лише в неї`).toEqual(
    ['about', 'specs', 'reviews'].map((name) => [name, String(name === id), name === id ? 0 : -1, name === id]),
  );
  expect(document.activeElement?.id, 'Фокус має бути на вибраній вкладці').toBe(`tab-${id}`);
};

describe('tabs', () => {
  it('a click selects a tab', async () => {
    await click(tab('specs'));
    expectSelected('specs');
  }, 'select(tab): aria-selected, tabindex, hidden панелей і tab.focus().');

  it('ArrowRight moves to the next tab', async () => {
    await press('ArrowRight', document.activeElement);
    expectSelected('reviews');
  }, 'keydown на tablist: (index + 1) % tabs.length.');

  it('ArrowRight on the last tab wraps to the first', async () => {
    await press('ArrowRight', document.activeElement);
    expectSelected('about');
  }, 'По колу: з останньої — на першу.');

  it('ArrowLeft on the first tab wraps to the last', async () => {
    await press('ArrowLeft', document.activeElement);
    expectSelected('reviews');
  }, '(index - 1 + tabs.length) % tabs.length.');

  it('Home and End jump to the first and the last tab', async () => {
    await press('Home', document.activeElement);
    expectSelected('about');
    await press('End', document.activeElement);
    expectSelected('reviews');
  }, 'Home → 0, End → tabs.length - 1.');

  it('other keys do nothing', async () => {
    await press('a', document.activeElement);
    expectSelected('reviews');
  }, 'Реагуй лише на стрілки, Home і End.');
});
