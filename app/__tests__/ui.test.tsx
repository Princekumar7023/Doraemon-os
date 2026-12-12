import { fireEvent, render, screen } from '@testing-library/react-native';

import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Mascot } from '@/components/ui/Mascot';
import { Tile } from '@/components/ui/Tile';
import { formatINR } from '@/lib/dates';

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
    expect(screen.getByText('₹2,570.00')).toBeOnTheScreen();
    await screen.rerender(<BigNumber value={3000} format={formatINR} />);
    expect(screen.getByText('₹3,000.00')).toBeOnTheScreen();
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
