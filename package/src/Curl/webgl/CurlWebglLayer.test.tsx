/** @jsxRuntime automatic */
import { MantineProvider } from '@mantine/core';
import { act, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { CurlWebglLayer } from './CurlWebglLayer';
import { captureFaceTexture } from './snapshot';

jest.mock('./snapshot', () => ({
  ...jest.requireActual('./snapshot'),
  captureFaceTexture: jest.fn(),
}));

const capture = jest.mocked(captureFaceTexture);

function Page(props: {
  front: React.ReactNode;
  back: React.ReactNode;
  warm?: boolean;
  flipped?: boolean;
}) {
  const { front, back, warm = true, flipped = false } = props;
  const restSheetRef = useRef<HTMLDivElement>(null);
  return (
    <MantineProvider>
      <div ref={restSheetRef} data-rest>
        {flipped ? back : front}
      </div>
      <CurlWebglLayer
        width={240}
        height={300}
        active={false}
        fold={null}
        flipped={flipped}
        curlRadius={80}
        shadowOpacity={0}
        restSheetRef={restSheetRef}
        backContent={flipped ? front : back}
        warm={warm}
      />
    </MantineProvider>
  );
}

const side = (name: string, color = 'red') => (
  <div style={{ color }}>
    <button type="button">{name}</button>
    <input aria-label={name} />
  </div>
);

/** Lets a change settle, and the pictures that follow be taken. */
const settle = async (ms = 300) => {
  await act(async () => {
    // The observer reports before the clock moves.
    await Promise.resolve();
    jest.advanceTimersByTime(ms);
  });
  await act(async () => {});
};

/** The sides photographed since the last call, `rest` or `copy`. */
const taken = () => {
  const sides = capture.mock.calls.map(([node]) => (node.dataset.rest ? 'rest' : 'copy'));
  capture.mockClear();
  return sides;
};

beforeEach(() => {
  jest.useFakeTimers();
  capture.mockReset().mockImplementation(async () => new Image());
});

afterEach(() => {
  jest.useRealTimers();
});

const mount = async (front = side('Front'), back = side('Back')) => {
  const view = render(<Page front={front} back={back} />);
  await settle();
  return view;
};

it('takes one picture of each side, the one at rest from the live sheet', async () => {
  const { container } = await mount();
  expect(taken()).toEqual(['rest', 'copy']);
  // The side at rest is in the page once, the other one in a copy out of reach.
  const buttons = [...container.querySelectorAll('button')];
  expect(buttons.map((button) => button.textContent)).toEqual(['Front', 'Back']);
  expect(buttons.map((button) => !!button.closest('[inert]'))).toEqual([false, true]);
});

it('takes no picture for a render that changes nothing', async () => {
  const { rerender } = await mount();
  taken();
  for (let i = 0; i < 3; i++) {
    rerender(<Page front={side('Front')} back={side('Back')} />);
    await settle();
  }
  expect(taken()).toEqual([]);
});

it('takes again only the side that changed, once it is still', async () => {
  const { container, rerender } = await mount();
  taken();
  rerender(<Page front={side('Front', 'blue')} back={side('Back')} />);
  rerender(<Page front={side('Front', 'green')} back={side('Back')} />);
  await settle();
  expect(taken()).toEqual(['rest']);

  rerender(<Page front={side('Front', 'green')} back={side('Back', 'blue')} />);
  await settle(500);
  expect(taken()).toEqual(['copy']);

  // What a field holds is not in the markup.
  fireEvent.input(container.querySelector('input')!, { target: { value: 'hello' } });
  await settle(1000);
  expect(taken()).toEqual(['rest']);

  // Nor is how far a box is scrolled, and its event does not bubble.
  const box = container.querySelector('input')!.parentElement!;
  box.scrollTop = 40;
  fireEvent.scroll(box);
  await settle(2000);
  expect(taken()).toEqual(['rest']);
});

it('soon stops following a side that never stays the same', async () => {
  const { rerender } = await mount();
  taken();
  for (let second = 0; second < 30; second++) {
    rerender(<Page front={side(`${second}`)} back={side('Back')} />);
    await settle(1000);
  }
  // After 200, 400 and 800 ms of calm; a longer one never comes.
  expect(taken()).toEqual(['rest', 'rest', 'rest']);
});

it('forgets a change that was undone', async () => {
  const { container } = await mount();
  taken();
  container.querySelector('button')!.setAttribute('data-hovered', 'true');
  container.querySelector('button')!.removeAttribute('data-hovered');
  await settle();
  expect(taken()).toEqual([]);
});

it('takes both sides again when the page has turned', async () => {
  const { rerender } = await mount();
  taken();
  rerender(<Page front={side('Front')} back={side('Back')} flipped />);
  await settle();
  expect(taken()).toEqual(['rest', 'copy']);
});

it('keeps neither the copy nor the pictures of a buried page', async () => {
  const { container, rerender } = await mount();
  taken();
  rerender(<Page front={side('Front')} back={side('Back')} warm={false} />);
  await settle();
  expect(container.querySelectorAll('button')).toHaveLength(1);
  expect(taken()).toEqual([]);
  rerender(<Page front={side('Front')} back={side('Back')} />);
  await settle();
  expect(taken()).toEqual(['rest', 'copy']);
});
