import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import Pagination from './Pagination.svelte';

// Режим ссылок: с `href` пагинация рисует настоящие `<a href>` — краулер без JS доходит до
// каждой страницы. Без `href` разметка прежняя: кнопки и выбор размера страницы.

const href = (p: number) => `/s?page=${p + 1}`;
const labels = { previous: 'Назад', next: 'Вперёд' };

function anchors(body: string) {
  return body.match(/<a\b[^>]*>/g) ?? [];
}

describe('Pagination link mode', () => {
  it('renders page links, aria-current on the current one, prev/next with labels', () => {
    const { body } = render(Pagination, { props: { page: 1, total: 95, perPage: 30, href, labels } });
    for (const n of [1, 2, 3, 4]) expect(body).toContain(`href="/s?page=${n}"`);
    expect(body).not.toContain('href="/s?page=5"');
    const current = anchors(body).filter((a) => a.includes('aria-current="page"'));
    expect(current.length).toBeGreaterThan(0);
    for (const a of current) expect(a).toContain('href="/s?page=2"');
    expect(body).toContain('aria-label="Назад"');
    expect(body).toContain('aria-label="Вперёд"');
    expect(body).toMatch(/<nav\b[^>]*aria-label=/);
    expect(body).not.toContain('<button');
    expect(body).not.toContain('Rows per page');
    expect(body).not.toContain(' of 95');
  });

  it('first page — no previous link', () => {
    const { body } = render(Pagination, { props: { page: 0, total: 95, perPage: 30, href, labels } });
    expect(body).not.toContain('Назад');
    expect(body).toContain('aria-label="Вперёд"');
  });

  it('last page — no next link', () => {
    const { body } = render(Pagination, { props: { page: 3, total: 95, perPage: 30, href, labels } });
    expect(body).toContain('aria-label="Назад"');
    expect(body).not.toContain('Вперёд');
  });

  it('single page — renders nothing', () => {
    const { body } = render(Pagination, { props: { page: 0, total: 20, perPage: 30, href, labels } });
    expect(body).not.toContain('<a');
    expect(body).not.toContain('<nav');
    expect(body).not.toContain('<div');
  });

  it('labels.page names the page links, 1-based', () => {
    const { body } = render(Pagination, {
      props: { page: 0, total: 95, perPage: 30, href, labels: { page: (n: number) => `Страница ${n}` } },
    });
    expect(body).toContain('aria-label="Страница 4"');
    expect(body).toContain('aria-label="Next page"');
  });
});

describe('Pagination button mode', () => {
  it('without href keeps buttons and the page-size selector', () => {
    const { body } = render(Pagination, { props: { page: 1, total: 95, perPage: 30 } });
    expect(body).toContain('<button');
    expect(body).toContain('Rows per page');
    expect(body).toContain('aria-label="Previous page"');
    expect(body).toContain('aria-label="Page 2"');
    expect(body).not.toContain('<a');
  });
});
