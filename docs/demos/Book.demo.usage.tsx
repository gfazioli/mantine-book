import { Book } from '@gfazioli/mantine-book';
import { MantineDemo } from '@mantinex/demo';
import {
  BACK_COLOR,
  Face,
  FRONT_COLOR,
  VISIBLE_OVERFLOW,
  withFaceFile,
  usePageSize,
} from './_book-demo-kit';

const code = `
import { Book } from '@gfazioli/mantine-book';
import { Face } from './Face';

function Demo() {
  return (
    <Book width={300} height={420}>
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
  const pageSize = usePageSize(300, 420);
  return (
    <Book {...pageSize}>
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

export const usage: MantineDemo = {
  type: 'code',
  component: Demo,
  code: withFaceFile(code),
  centered: true,
  overflow: VISIBLE_OVERFLOW,
};
