import { Book } from '@gfazioli/mantine-book';
import { useMatches } from '@mantine/core';
import { MantineDemo } from '@mantinex/demo';
import { BACK_COLOR, Face, FRONT_COLOR, VISIBLE_OVERFLOW, withFaceFile } from './_book-demo-kit';

const code = `
import { Book } from '@gfazioli/mantine-book';
import { useMatches } from '@mantine/core';
import { Face } from './Face';

function Demo() {
  // Two pages of 150px fit a phone, from \`sm\` up there is room for more.
  const size = useMatches({
    base: { width: 150, height: 208 },
    sm: { width: 260, height: 360 },
  });

  return (
    <Book {...size}>
      <Book.Page>
        <Book.Page.Front>
          <Face label="Front A" color="${FRONT_COLOR}" />
        </Book.Page.Front>
        <Book.Page.Back>
          <Face label="Back B" color="${BACK_COLOR}" />
        </Book.Page.Back>
      </Book.Page>
    </Book>
  );
}
`;

function Demo() {
  const size = useMatches({
    base: { width: 150, height: 208 },
    sm: { width: 260, height: 360 },
  });

  return (
    <Book {...size}>
      <Book.Page>
        <Book.Page.Front>
          <Face label="Front A" color={FRONT_COLOR} />
        </Book.Page.Front>
        <Book.Page.Back>
          <Face label="Back B" color={BACK_COLOR} />
        </Book.Page.Back>
      </Book.Page>
    </Book>
  );
}

export const responsive: MantineDemo = {
  type: 'code',
  component: Demo,
  code: withFaceFile(code),
  centered: true,
  overflow: VISIBLE_OVERFLOW,
};
