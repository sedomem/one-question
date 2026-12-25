import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';

import type { RevealKind } from '@/lib/reveal';

type Audio = typeof import('expo-audio');

const KEY = 'oq:sound';
const VOLUME = 0.8;
/** Longer than any of the sounds; the native player is freed after it. */
const RELEASE_MS = 4000;
const SOURCES: Record<RevealKind, number> = {
  majority: require('../../assets/sounds/majority.m4a'),
  minority: require('../../assets/sounds/minority.m4a'),
  neutral: require('../../assets/sounds/neutral.m4a'),
};

// ---------- preference (on by default) ----------

let enabled = true;
let touched = false;
const listeners = new Set<() => void>();
let loading: Promise<void> | undefined;

const setLocal = (v: boolean) => {
  enabled = v;
  listeners.forEach((l) => l());
};

const loadPref = () =>
  (loading ??= AsyncStorage.getItem(KEY)
    .then((v) => {
      if (v === '0' && !touched) setLocal(false);
    })
    .catch(() => {}));

const subscribe = (l: () => void) => {
  listeners.add(l);
  loadPref();
  return () => {
    listeners.delete(l);
  };
};

const setSoundPref = (v: boolean) => {
  touched = true;
  setLocal(v);
  AsyncStorage.setItem(KEY, v ? '1' : '0').catch(() => {});
};

export function useSoundPref(): [boolean, (v: boolean) => void] {
  return [useSyncExternalStore(subscribe, () => enabled, () => enabled), setSoundPref];
}

// ---------- playback ----------

let ready: { kind: RevealKind; player: AudioPlayer } | undefined;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

function release() {
  clearTimeout(releaseTimer);
  const old = ready;
  ready = undefined;
  try {
    old?.player.remove();
  } catch {
    /* already gone */
  }
}

/** Creates the player ahead of time so the sound can start on the frame the dot lands. Never throws. */
export async function prepareReveal(kind: RevealKind): Promise<void> {
  try {
    await loadPref();
    if (!enabled || ready?.kind === kind) return;
    // Required here, not at the top: a build without the native module must stay silent, not crash at start-up.
    const audio = require('expo-audio') as Audio;
    // Silent switch / ringer mode wins, and music that is already playing goes on untouched.
    await audio.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    release();
    const player = audio.createAudioPlayer(SOURCES[kind]);
    player.volume = VOLUME;
    ready = { kind, player };
    // Never played (screen left mid-reveal): free it anyway.
    releaseTimer = setTimeout(release, RELEASE_MS);
  } catch {
    /* no sound is a fine outcome */
  }
}

/** Plays once, if the user keeps sounds on. Never throws. */
export function playReveal(kind: RevealKind): void {
  prepareReveal(kind)
    .then(() => {
      if (!enabled || ready?.kind !== kind) return;
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(release, RELEASE_MS);
      ready.player.play();
    })
    .catch(() => {});
}
