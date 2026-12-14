import { Platform, useWindowDimensions } from 'react-native';

/** The website layout kicks in on a laptop-sized browser window. */
export function useIsDesktop() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 1024;
}

export type Side = 'sales' | 'purchase';
/** gate = waiting at a stand, taxi / depart = deal in progress (depart is the late stages), landed = completed. */
export type FlightState = 'gate' | 'taxi' | 'depart' | 'landed';
export type Tone = 'amber' | 'cyan' | 'green' | 'grey';
export type Highlight = Side | 'gate' | 'active' | 'landed' | null;

/** One deal, drawn as one aircraft. */
export interface Flight {
  id: string;
  ref: string;
  side: Side;
  state: FlightState;
  label: string;
  tone: Tone;
  title: string;
  detail: string;
  next?: string;
}

export interface Insets { left: number; right: number; top: number; bottom: number }

export interface AirportProps {
  flights: Flight[];
  /** false while another page is open: the scene blurs, dims and stops animating. */
  active: boolean;
  /** Screen space the glass panels cover, so the scene centres itself in what is left. */
  insets: Insets;
  onOpen: (id: string) => void;
}

/** Lets the dashboard panels light up matching aircraft when a figure is hovered. */
export const airportBus: { highlight?: (h: Highlight) => void } = {};

export const TONE: Record<Tone, string> = { amber: '#F2C46D', cyan: '#7FD3EA', green: '#8EE3B4', grey: '#AEBBC9' };
