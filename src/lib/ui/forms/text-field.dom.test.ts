// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import TextField from './TextField.svelte';

let comp: any = null;
let host: HTMLElement;

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  host?.remove();
});

function render(props: Record<string, unknown>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  comp = mount(TextField, { target: host, props });
  flushSync();
  return host.querySelector('input') as HTMLInputElement;
}

// Скринридер читает ошибку поля, только если input на неё ссылается: у текста ошибки есть id,
// input получает aria-describedby на него и aria-invalid.
describe('TextField: ошибка', () => {
  it('input ссылается на текст ошибки', () => {
    const input = render({ label: 'Email', error: 'Неверный адрес' });
    const ref = input.getAttribute('aria-describedby');
    expect(ref).toBeTruthy();
    expect(document.getElementById(ref!)?.textContent).toBe('Неверный адрес');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('id ошибки строится от id поля', () => {
    const input = render({ id: 'email', error: 'Неверный адрес' });
    expect(input.getAttribute('aria-describedby')).toBe('email-error');
  });

  it('без ошибки ни ссылки, ни aria-invalid', () => {
    const input = render({ label: 'Email' });
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('свои aria-атрибуты консьюмера сильнее', () => {
    const input = render({ error: 'Ошибка', 'aria-describedby': 'hint', 'aria-invalid': 'false' });
    expect(input.getAttribute('aria-describedby')).toBe('hint');
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });
});
