import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { BigNumber } from '@/components/ui/BigNumber';
import { Button, Fab } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { PlusIcon, TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Mascot } from '@/components/ui/Mascot';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Row } from '@/components/ui/Row';
import { Tile } from '@/components/ui/Tile';
import { formatINR } from '@/lib/dates';
import { color, size } from '@/theme/theme';

import { glows } from '../test-utils/glows';

// As if this one picture had never been added to the project.
jest.mock('../assets/mascot/celebrating.png', () => {
  throw new Error('Cannot find module');
});

describe('Mascot', () => {
  it('shows the robot', async () => {
    await render(<Mascot mood="happy" />);
    expect(screen.getByTestId('mascot-happy')).toBeOnTheScreen();
  });

  it('renders nothing, without crashing, when its picture is missing', async () => {
    await render(<Mascot mood="celebrating" />);
    expect(screen.toJSON()).toBeNull();
  });

  it('leaves an empty state readable either way', async () => {
    await render(<EmptyState mascot="celebrating" title="Sab ho gaya." />);
    expect(screen.getByText('Sab ho gaya.')).toBeOnTheScreen();
  });
});

describe('BigNumber', () => {
  it('shows the final figure at once under test', async () => {
    await render(<BigNumber value={2570} format={formatINR} />);
    expect(screen.getByText('₹2,570')).toBeOnTheScreen();
    await screen.rerender(<BigNumber value={3000} format={formatINR} />);
    expect(screen.getByText('₹3,000')).toBeOnTheScreen();
  });

  it('shows a dash while the figure is unknown', async () => {
    await render(<BigNumber value={undefined} format={formatINR} />);
    expect(screen.getByText('₹—')).toBeOnTheScreen();
  });
});

describe('controls', () => {
  it.each(['primary', 'ghost'] as const)('a disabled or busy %s button does nothing', async (variant) => {
    const onPress = jest.fn();
    await render(
      <>
        <Button testID="off" variant={variant} label="Save" disabled onPress={onPress} />
        <Button testID="busy" variant={variant} label="Saving" busy onPress={onPress} />
        <Button testID="on" variant={variant} label="Go" onPress={onPress} />
      </>,
    );
    await fireEvent.press(screen.getByTestId('off'));
    await fireEvent.press(screen.getByTestId('busy'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('off')).toBeDisabled();
    expect(screen.getByTestId('busy')).toBeBusy();

    await fireEvent.press(screen.getByTestId('on'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('gives an icon-only button its name', async () => {
    await render(<IconButton icon={TrashIcon} label="Delete chai" onPress={() => {}} />);
    expect(screen.getByLabelText('Delete chai')).toBeOnTheScreen();
  });

  it('marks the chosen chip for screen readers', async () => {
    await render(<Chip testID="chip" label="Food" selected onPress={() => {}} />);
    expect(screen.getByTestId('chip')).toBeSelected();
  });

  it('presses a tile', async () => {
    const onPress = jest.fn();
    await render(
      <Tile testID="tile" tone="pink" onPress={onPress}>
        {null}
      </Tile>,
    );
    await fireEvent.press(screen.getByTestId('tile'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('the main button', () => {
  const press = () => {};

  it('is the only kind of button that glows', async () => {
    await render(<Button label="Save" onPress={press} />);
    expect(glows()).toHaveLength(1);
    await screen.rerender(<Button variant="ghost" label="Cancel" onPress={press} />);
    expect(glows()).toHaveLength(0);
    await screen.rerender(<Fab icon={PlusIcon} label="Add" onPress={press} />);
    expect(glows()).toHaveLength(1);
  });

  it('stops glowing while it cannot be pressed, or when another button is the main one', async () => {
    await render(<Button label="Save" disabled onPress={press} />);
    expect(glows()).toHaveLength(0);
    await screen.rerender(<Button label="Save" busy onPress={press} />);
    expect(glows()).toHaveLength(0);
    await screen.rerender(<Button label="Save" glow={false} onPress={press} />);
    expect(glows()).toHaveLength(0);
  });
});

describe('touch targets', () => {
  it('are at least 48 dp for every kind of control', async () => {
    await render(
      <>
        <Button label="Main" onPress={() => {}} />
        <Button variant="ghost" label="Quiet" onPress={() => {}} />
        <Chip label="Food" selected={false} onPress={() => {}} />
        <IconButton testID="icon" icon={TrashIcon} label="Delete" onPress={() => {}} />
        <Input testID="field" />
      </>,
    );
    expect(size.touch).toBeGreaterThanOrEqual(48);
    for (const label of ['Main', 'Quiet', 'Food']) {
      let node = screen.getByText(label).parent;
      while (node && !StyleSheet.flatten(node.props.style)?.minHeight) node = node.parent;
      expect(StyleSheet.flatten(node!.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
    expect(StyleSheet.flatten(screen.getByTestId('icon').props.style)).toMatchObject({ width: 48, height: 48 });
    expect(StyleSheet.flatten(screen.getByTestId('field').props.style).minHeight).toBeGreaterThanOrEqual(48);
  });

  it('keeps an outline a control needs, at 3:1', async () => {
    await render(<Input testID="field" />);
    expect(StyleSheet.flatten(screen.getByTestId('field').props.style).borderColor).toBe(color.edge);
    await fireEvent(screen.getByTestId('field'), 'focus');
    expect(StyleSheet.flatten(screen.getByTestId('field').props.style).borderColor).toBe(color.gold);
  });
});

describe('ProgressBar', () => {
  it('has a track that shows on the page, so an empty bar is not invisible', async () => {
    await render(<ProgressBar testID="bar" label="Paani" percent={0} tone="green" />);
    expect(StyleSheet.flatten(screen.getByTestId('bar').props.style).backgroundColor).toBe(color.border);
  });
});

describe('Row', () => {
  const rowStyle = () => StyleSheet.flatten(screen.getByTestId('row').props.style);

  it('tints flat while the finger is down, and clears after', async () => {
    await render(
      <Row testID="row" onPress={() => {}}>
        {null}
      </Row>,
    );
    await fireEvent(screen.getByTestId('row'), 'pressIn');
    expect(rowStyle().backgroundColor).toBe(color.raised);
    await fireEvent(screen.getByTestId('row'), 'pressOut');
    expect(rowStyle().backgroundColor).toBeUndefined();
  });
});
