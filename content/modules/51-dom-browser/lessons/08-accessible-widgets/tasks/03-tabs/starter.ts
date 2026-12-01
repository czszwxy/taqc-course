const tablist = document.querySelector<HTMLElement>('[role="tablist"]');
if (!tablist) throw new Error('Немає [role="tablist"]');
const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

// твій код тут: select(tab), клік і клавіші
