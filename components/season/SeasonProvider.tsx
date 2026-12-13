import React, { createContext, useContext } from 'react';
import { ChristmasState, useChristmas } from '../../hooks/useChristmas';
import FrostOverlay from './FrostOverlay';
import SnowEngine from './SnowEngine';

const ChristmasContext = createContext<ChristmasState | null>(null);

export const useChristmasTheme = (): ChristmasState => {
  const value = useContext(ChristmasContext);
  if (!value) throw new Error('useChristmasTheme must be used inside SeasonProvider');
  return value;
};

const SeasonLayer: React.FC<{ state: ChristmasState }> = ({ state }) => {
  if (!state.active) return null;
  return (
    <>
      <FrostOverlay level={state.frost} />
      <SnowEngine level={state.level} />
    </>
  );
};

/** Owns the season state once and renders the visual layers above the app. */
export const SeasonProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const state = useChristmas();
  return (
    <ChristmasContext.Provider value={state}>
      {children}
      <SeasonLayer state={state} />
    </ChristmasContext.Provider>
  );
};
