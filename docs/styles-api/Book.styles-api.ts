import { BookFactory } from '@gfazioli/mantine-book';
import type { StylesApiData } from '../components/styles-api.types';

export const BookStylesApi: StylesApiData<BookFactory> = {
  selectors: {
    root: 'Book play-zone (twice the page width); the stacked pages live inside it',
    frame:
      'What is in view of a `withCover` book, one page when closed and two when open: carries the inside cover and the focus ring',
    page: 'Positioning wrapper of one page in the stack (z-ordered per page state)',
  },

  vars: {
    root: {
      '--curl-page-width': 'Page width in CSS px (play-zone is twice this)',
      '--curl-page-height': 'Page height in CSS px',
      '--curl-reveal-background':
        'Inside-cover background painted under the whole page stack (transparent by default)',
    },
  },

  modifiers: [
    {
      modifier: 'data-disabled',
      selector: 'root',
      condition: '`disabled` prop is set (drag interaction removed on every page)',
    },
    {
      modifier: 'data-cover',
      selector: 'root',
      condition: '`withCover` prop is set',
    },
  ],
};
