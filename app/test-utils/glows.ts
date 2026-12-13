import { screen } from '@testing-library/react-native';

/**
 * The gold glows drawn right now: behind the orb and the main button. They are hidden from screen
 * readers, so the query has to ask for hidden elements too.
 */
export const glows = () => screen.queryAllByTestId('glow', { includeHiddenElements: true });
