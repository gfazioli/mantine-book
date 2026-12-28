/** @jsxRuntime automatic */
import { render, waitFor } from '@testing-library/react';
import { CurlWebglLayer } from './CurlWebglLayer';
import { captureFaceTexture } from './snapshot';

jest.mock('./snapshot');

it('keeps the snapshot copies inert and removes them once both faces are captured', async () => {
  jest.mocked(captureFaceTexture).mockResolvedValue(new Image());
  const layer = (warm: boolean) => (
    <CurlWebglLayer
      width={240}
      height={300}
      active={false}
      fold={null}
      flipped={false}
      curlRadius={80}
      shadowOpacity={0}
      frontContent={<button type="button">Front</button>}
      backContent={<a href="#back">Back</a>}
      warm={warm}
    />
  );

  const { container, rerender } = render(layer(true));
  expect(container.querySelector('button')?.closest('[inert]')).toBeTruthy();
  expect(container.querySelector('a')?.closest('[inert]')).toBeTruthy();
  await waitFor(() => expect(container.querySelector('button, a')).toBeNull());
  expect(captureFaceTexture).toHaveBeenCalledTimes(2);

  rerender(layer(false));
  rerender(layer(true));
  await waitFor(() => expect(captureFaceTexture).toHaveBeenCalledTimes(4));
  expect(container.querySelector('button, a')).toBeNull();
});
