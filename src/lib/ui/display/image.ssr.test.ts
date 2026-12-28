import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import Image from './Image.svelte';

// Серверный HTML: фото видно без JavaScript — ни прозрачности, ни скелетона поверх.

const imgTag = (body: string) => body.match(/<img\b[^>]*>/)?.[0] ?? '';
const boxTag = (body: string) => body.match(/<div\b[^>]*>/)?.[0] ?? '';

describe('Image server HTML', () => {
  it('shows the photo: no opacity-0, no skeleton', () => {
    const { body } = render(Image, { props: { src: 'https://x/a.jpg', alt: 'A' } });
    expect(imgTag(body)).toContain('src="https://x/a.jpg"');
    expect(imgTag(body)).not.toContain('opacity-0');
    expect(body).not.toContain('animate-pulse');
  });

  it('puts srcset, sizes, width, height and fetchpriority on the <img>, not on the box', () => {
    const { body } = render(Image, {
      props: {
        src: 'https://x/a.jpg',
        srcset: 'a 480w, b 800w',
        sizes: '100vw',
        width: 1080,
        height: 720,
        fetchpriority: 'high',
        loading: 'eager',
        'data-testid': 'photo',
      },
    });
    const attrs = [
      'srcset="a 480w, b 800w"',
      'sizes="100vw"',
      'width="1080"',
      'height="720"',
      'fetchpriority="high"',
    ];
    for (const attr of attrs) {
      expect(imgTag(body)).toContain(attr);
      expect(boxTag(body)).not.toContain(attr);
    }
    expect(imgTag(body)).toContain('loading="eager"');
    // Остальные пропсы по-прежнему уходят на обёртку.
    expect(boxTag(body)).toContain('data-testid="photo"');
    expect(imgTag(body)).not.toContain('data-testid');
  });

  it('omits the new attributes when the props are not passed', () => {
    const { body } = render(Image, { props: { src: 'https://x/a.jpg' } });
    expect(imgTag(body)).not.toMatch(/\s(srcset|sizes|width|height|fetchpriority)=/);
  });

  it('without src renders the error state', () => {
    const { body } = render(Image, { props: { errorText: 'No photo' } });
    expect(body).not.toContain('<img');
    expect(body).toContain('No photo');
  });
});
