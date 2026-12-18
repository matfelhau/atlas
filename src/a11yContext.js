import { createContext, useContext } from 'react';

// Fargeblind-modus for diagrammer ('off' | 'deuteranopia' | 'tritanopia'). Settes i App.
export const ColourBlindContext = createContext('off');
export const useColourBlind = () => useContext(ColourBlindContext);
