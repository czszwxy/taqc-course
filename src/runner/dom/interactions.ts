/**
 * What a check does to the page the way a person would: click, type, choose, press a key, send a form. Every
 * helper fires the same events a browser fires, then waits until the page's handlers (and their promises and
 * setTimeout 0) have finished — so a check can look at the result right away.
 */
export interface PageInteractions {
  click: (el: Element | null) => Promise<void>;
  focus: (el: Element | null) => Promise<void>;
  /** Types character by character: one `input` event per character (like a keyboard), no `change`. */
  type: (el: Element | null, text: string) => Promise<void>;
  /** Replaces the value at once and fires `input` and `change` (like pasting and leaving the field). */
  fill: (el: Element | null, value: string) => Promise<void>;
  clear: (el: Element | null) => Promise<void>;
  /** Picks an option of a <select> by its value. */
  select: (el: Element | null, value: string) => Promise<void>;
  check: (el: Element | null) => Promise<void>;
  uncheck: (el: Element | null) => Promise<void>;
  /** keydown + keyup on the focused element (or `target`); Enter in a text field of a form sends the form. */
  press: (key: string, target?: Element | null) => Promise<void>;
  /** Sends the form like its submit button: validation first, then the `submit` event. */
  submit: (form: Element | null) => Promise<void>;
}

function present(el: Element | null, action: string): Element {
  if (el === null) throw Object.assign(new Error(`${action}: the element was not found (the selector matched nothing).`), { name: 'Missing' });
  return el;
}

/** Sets `value` through the element's own setter — the way a browser does when a person types. */
function setValue(el: Element, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
  if (!setter) throw new Error(`<${el.localName}> has no value to type into.`);
  setter.call(el, value);
}

function valueOf(el: Element): string {
  return String((el as HTMLInputElement).value ?? '');
}

export function createInteractions(win: Window, settle: () => Promise<void>): PageInteractions {
  const doc = win.document;
  const fireInput = (el: Element, data: string | null): void => {
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data, inputType: 'insertText' }));
  };
  const fireChange = (el: Element): void => {
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const toggleTo = async (el: Element | null, checked: boolean, action: string): Promise<void> => {
    const box = present(el, action) as HTMLInputElement;
    if (box.checked !== checked) box.click();
    await settle();
  };

  const fill = async (el: Element | null, value: string): Promise<void> => {
    const field = present(el, 'fill');
    setValue(field, value);
    fireInput(field, value);
    fireChange(field);
    await settle();
  };

  return {
    click: async (el) => {
      (present(el, 'click') as HTMLElement).click();
      await settle();
    },
    focus: async (el) => {
      (present(el, 'focus') as HTMLElement).focus();
      await settle();
    },
    type: async (el, text) => {
      const field = present(el, 'type');
      Array.from(text).forEach((char) => {
        setValue(field, valueOf(field) + char);
        fireInput(field, char);
      });
      await settle();
    },
    fill,
    clear: (el) => fill(el, ''),
    select: (el, value) => fill(el, value),
    check: (el) => toggleTo(el, true, 'check'),
    uncheck: (el) => toggleTo(el, false, 'uncheck'),
    press: async (key, target) => {
      const el = target ?? doc.activeElement ?? doc.body;
      const options = { key, bubbles: true, cancelable: true };
      const proceed = el.dispatchEvent(new KeyboardEvent('keydown', options));
      const form = (el as HTMLInputElement).form;
      // Enter in a one-line field sends its form (implicit submission); in a <textarea> it is just a new line.
      if (proceed && key === 'Enter' && el.localName === 'input' && form) form.requestSubmit();
      el.dispatchEvent(new KeyboardEvent('keyup', options));
      await settle();
    },
    submit: async (form) => {
      (present(form, 'submit') as HTMLFormElement).requestSubmit();
      await settle();
    },
  };
}
