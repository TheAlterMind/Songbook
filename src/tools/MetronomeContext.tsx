import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getMetronome, saveMetronome } from '../utils/tempo';
import { useClickEngine } from './useClickEngine';

export const MIN_BPM = 40;
export const MAX_BPM = 200;
// 2/4 up to 13/4, which takes in the odd signatures too: 5/4, 7/4, 9/4, 11/4 and 13/4.
export const MIN_BEATS = 2;
export const MAX_BEATS = 13;

export const clampBpm = (n: number) => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(n)));

type MetronomeState = {
  bpm: number;
  setBpm: React.Dispatch<React.SetStateAction<number>>;
  beats: number;
  setBeats: React.Dispatch<React.SetStateAction<number>>;
  running: boolean;
  beat: number; // the beat that last sounded, -1 before the first
  toggle: () => void;
  available: boolean;
};

const Context = createContext<MetronomeState | null>(null);

/** The metronome belongs to the app, not to its screen: it keeps ticking when you go back to a song. */
export function MetronomeProvider({ children }: { children: React.ReactNode }) {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);

  const engine = useClickEngine(
    (n) => setBeat(n),
    () => {
      setRunning(false);
      setBeat(-1);
    }
  );

  // Opens as it was left. A change is saved once it settles, not at every step of a drag.
  const loaded = useRef(false);
  useEffect(() => {
    getMetronome().then((m) => {
      if (m.bpm) setBpm(clampBpm(m.bpm));
      if (m.beats) setBeats(Math.max(MIN_BEATS, Math.min(MAX_BEATS, m.beats)));
      loaded.current = true;
    });
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const timer = setTimeout(() => saveMetronome(bpm, beats), 400);
    return () => clearTimeout(timer);
  }, [bpm, beats]);

  // A changed tempo or bar length reaches the clicks. On a phone that rebuilds the click track, so wait for the
  // value to settle instead of rebuilding for every step of a drag.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => engine.update(bpm, beats), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm, beats, running]);

  const value = useMemo(
    () => ({
      bpm,
      setBpm,
      beats,
      setBeats,
      running,
      beat,
      available: engine.available,
      toggle: () => {
        if (running) {
          engine.stop();
          setRunning(false);
          setBeat(-1);
        } else {
          engine.start(bpm, beats);
          setRunning(true);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bpm, beats, running, beat, engine.available, engine.start, engine.stop]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useMetronome(): MetronomeState {
  const value = useContext(Context);
  if (!value) throw new Error('useMetronome needs a MetronomeProvider above it');
  return value;
}
