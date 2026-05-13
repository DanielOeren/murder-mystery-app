import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useGame } from '../../src/context/GameContext';

const VHS_MINIGAME_KEY = 'vhs';
const VHS_STATE_PREFIX = 'vhsMinigameState';
const VHS_AUDIO_PATH = '/audio/vhs-phone-call.mp3';
const WHEEL_CENTER = 50;
const WHEEL_MOVE_THRESHOLD_RADIANS = 0.12;
const WIRE_TIGHTEN_STEP = 1.45;
const WIRE_LOOSEN_STEP = 0.35;

type VhsPhase = 'tangled' | 'ready' | 'playing' | 'ended';

type VhsSaveState = {
  phase: VhsPhase;
  upperTightness?: number;
  lowerTightness?: number;
  untangleProgress?: number;
  tapePosition: number;
  leftWheel: number;
  rightWheel: number;
};

type Point = {
  x: number;
  y: number;
};

const webWheelTouchStyle =
  Platform.OS === 'web'
    ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle)
    : undefined;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getTouchAngle(event: GestureResponderEvent) {
  const { locationX, locationY } = event.nativeEvent;
  return Math.atan2(locationY - WHEEL_CENTER, locationX - WHEEL_CENTER);
}

function getShortestAngleDelta(currentAngle: number, previousAngle: number) {
  let delta = currentAngle - previousAngle;

  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;

  return delta;
}

function buildSmoothPath(points: Point[]) {
  if (points.length < 2) return '';

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length - 1; i += 1) {
    const previous = points[i - 1] ?? points[i];
    const current = points[i];
    const next = points[i + 1];
    const after = points[i + 2] ?? next;

    const cp1 = {
      x: current.x + (next.x - previous.x) / 6,
      y: current.y + (next.y - previous.y) / 6,
    };
    const cp2 = {
      x: next.x - (after.x - current.x) / 6,
      y: next.y - (after.y - current.y) / 6,
    };

    path += ` C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${next.x} ${next.y}`;
  }

  return path;
}

function makeRuggedWirePath({
  startX,
  endX,
  baseY,
  sag,
  slack,
  yJitter,
  xJitter,
}: {
  startX: number;
  endX: number;
  baseY: number;
  sag: number;
  slack: number;
  yJitter: number[];
  xJitter: number[];
}) {
  const count = yJitter.length;
  const points = Array.from({ length: count }).map((_, index) => {
    const t = index / (count - 1);
    const arch = Math.sin(Math.PI * t);
    const ruggedness = slack * arch;

    return {
      x: startX + (endX - startX) * t + (xJitter[index] ?? 0) * ruggedness,
      y: baseY + sag * arch + (yJitter[index] ?? 0) * ruggedness,
    };
  });

  points[0] = { x: startX, y: baseY };
  points[points.length - 1] = { x: endX, y: baseY };

  return buildSmoothPath(points);
}

export default function VhsMinigame() {
  const { team, isMinigameUnlocked, refreshFromSupabase } = useGame();
  const unlocked = isMinigameUnlocked(VHS_MINIGAME_KEY);
  const storageKey = `${VHS_STATE_PREFIX}:${team?.id ?? 'local'}:${VHS_MINIGAME_KEY}`;

  const [phase, setPhase] = useState<VhsPhase>('tangled');
  const [upperTightness, setUpperTightness] = useState(0);
  const [lowerTightness, setLowerTightness] = useState(0);
  const [tapePosition, setTapePosition] = useState(0);
  const [leftWheel, setLeftWheel] = useState(0);
  const [rightWheel, setRightWheel] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [wheelIsActive, setWheelIsActive] = useState(false);
  const [status, setStatus] = useState('Two loose tape runs are hanging out of the cassette.');

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const upperSlack = useMemo(
    () => (phase === 'tangled' ? clamp((100 - upperTightness) / 100, 0, 1) : 0),
    [phase, upperTightness]
  );
  const lowerSlack = useMemo(
    () => (phase === 'tangled' ? clamp((100 - lowerTightness) / 100, 0, 1) : 0),
    [phase, lowerTightness]
  );

  useEffect(() => {
    void refreshFromSupabase();
  }, []);

  useEffect(() => {
    async function loadState() {
      try {
        const saved = await AsyncStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved) as VhsSaveState;
          const legacyProgress = parsed.untangleProgress ?? 0;
          setPhase(parsed.phase ?? 'tangled');
          setUpperTightness(parsed.upperTightness ?? legacyProgress ?? 0);
          setLowerTightness(parsed.lowerTightness ?? legacyProgress ?? 0);
          setTapePosition(parsed.tapePosition ?? 0);
          setLeftWheel(parsed.leftWheel ?? 0);
          setRightWheel(parsed.rightWheel ?? 0);
        }
      } catch (error) {
        console.warn('Could not load VHS minigame state:', error);
      } finally {
        setLoaded(true);
      }
    }

    loadState();
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || !unlocked) return;

    const stateToSave: VhsSaveState = {
      phase,
      upperTightness,
      lowerTightness,
      tapePosition,
      leftWheel,
      rightWheel,
    };

    AsyncStorage.setItem(storageKey, JSON.stringify(stateToSave)).catch((error) => {
      console.warn('Could not save VHS minigame state:', error);
    });
  }, [phase, upperTightness, lowerTightness, tapePosition, leftWheel, rightWheel, loaded, unlocked, storageKey]);

  useEffect(() => {
    if (phase === 'tangled' && upperTightness >= 100 && lowerTightness >= 100) {
      setPhase('ready');
      setTapePosition(0);
    }
  }, [phase, upperTightness, lowerTightness]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const audio = new Audio(VHS_AUDIO_PATH);
    audio.loop = false;
    audio.volume = 0.9;
    audioRef.current = audio;

    audio.onended = () => {
      setPhase('ended');
      setTapePosition(100);
      setStatus('The tape has reached the end. Rewind the reels back to start to hear it again.');
    };

    return () => {
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase === 'tangled') {
      if (upperTightness >= 100 && lowerTightness < 100) {
        setStatus('The upper tape run is tight. Turn the right reel to tighten the lower run.');
      } else if (lowerTightness >= 100 && upperTightness < 100) {
        setStatus('The lower tape run is tight. Turn the left reel to tighten the upper run.');
      } else {
        setStatus('The upper and lower tape runs are hanging loose. Turn each reel to pull its tape tight.');
      }
    } else if (phase === 'ready') {
      setStatus('Both tape runs are tight and aligned. Press play.');
    } else if (phase === 'playing') {
      setStatus('Playing phone call...');
    } else if (phase === 'ended') {
      setStatus('The tape is at the end. Turn a reel backwards to rewind.');
    }
  }, [phase, upperTightness, lowerTightness]);

  function turnLeftForward() {
    setLeftWheel((current) => current + 22);

    if (phase === 'tangled') {
      setUpperTightness((current) => clamp(current + WIRE_TIGHTEN_STEP, 0, 100));
      return;
    }

    if (phase === 'ended') {
      rewindTape();
    }
  }

  function turnLeftBackward() {
    setLeftWheel((current) => current - 22);

    if (phase === 'tangled') {
      setUpperTightness((current) => clamp(current - WIRE_LOOSEN_STEP, 0, 100));
      return;
    }

    if (phase === 'ended') {
      rewindTape();
    }
  }

  function turnRightForward() {
    setRightWheel((current) => current + 22);

    if (phase === 'tangled') {
      setLowerTightness((current) => clamp(current + WIRE_TIGHTEN_STEP, 0, 100));
      return;
    }

    if (phase === 'ended') {
      rewindTape();
    }
  }

  function turnRightBackward() {
    setRightWheel((current) => current - 22);

    if (phase === 'tangled') {
      setLowerTightness((current) => clamp(current - WIRE_LOOSEN_STEP, 0, 100));
      return;
    }

    if (phase === 'ended') {
      rewindTape();
    }
  }

  function rewindTape() {
    setTapePosition((current) => {
      const next = clamp(current - 5, 0, 100);
      if (next <= 0) {
        setPhase('ready');
      }
      return next;
    });
  }

  async function playTape() {
    if (phase !== 'ready') return;

    if (Platform.OS !== 'web') {
      setStatus('Audio playback is available in the web version of the app.');
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    try {
      audio.currentTime = 0;
      setPhase('playing');
      await audio.play();
    } catch (error) {
      console.warn('Could not play VHS audio:', error);
      setStatus('Tap Play again if the browser blocked audio playback.');
      setPhase('ready');
    }
  }

  function resetTape() {
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    setPhase('tangled');
    setUpperTightness(0);
    setLowerTightness(0);
    setTapePosition(0);
    setLeftWheel(0);
    setRightWheel(0);
    setStatus('The tape has been reset.');
    AsyncStorage.removeItem(storageKey).catch(() => {});
  }

  if (!unlocked) {
    return (
      <View style={styles.centerPage}>
        <Text style={styles.label}>Locked minigame</Text>
        <Text style={styles.title}>VHS Cassette</Text>
        <Text style={styles.text}>Scan the VHS QR code before opening this tape.</Text>
        <Pressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Back to clue board</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page} scrollEnabled={!wheelIsActive}>
      <Text style={styles.label}>Minigame</Text>
      <Text style={styles.title}>Damaged VHS Cassette</Text>
      <Text style={styles.text}>
        Two tape runs have slipped out across the cassette. Turn the left reel to
        tighten the upper tape and the right reel to tighten the lower tape.
      </Text>

      <View style={styles.vhsBody}>
        <View style={styles.wheelDeck}>
          <View style={styles.windowRow}>
            <VhsWheel
              label="Left reel"
              rotation={`${leftWheel}deg`}
              onForward={turnLeftForward}
              onBackward={turnLeftBackward}
              onInteractionStart={() => setWheelIsActive(true)}
              onInteractionEnd={() => setWheelIsActive(false)}
            />

            <View style={styles.tapeWindow}>
              <Text style={styles.tapeWindowText}>PHONE CALL</Text>
            </View>

            <VhsWheel
              label="Right reel"
              rotation={`${rightWheel}deg`}
              onForward={turnRightForward}
              onBackward={turnRightBackward}
              onInteractionStart={() => setWheelIsActive(true)}
              onInteractionEnd={() => setWheelIsActive(false)}
            />
          </View>

          <View style={styles.tapeOverlayHost} pointerEvents="none">
            <DualTapeOverlay phase={phase} upperSlack={upperSlack} lowerSlack={lowerSlack} />
          </View>
        </View>

        <View style={styles.labelStrip}>
          <Text style={styles.vhsLabel}>ARCHIVE TAPE</Text>
        </View>

        <View style={styles.controlsRow}>
          <Pressable
            style={[styles.playButton, phase !== 'ready' ? styles.disabledButton : null]}
            onPress={() => void playTape()}
            disabled={phase !== 'ready'}
          >
            <Text style={styles.playButtonText}>▶ PLAY</Text>
          </Pressable>
          <Pressable style={styles.resetButton} onPress={resetTape}>
            <Text style={styles.resetButtonText}>Reset</Text>
          </Pressable>
        </View>

        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.label}>Audio file</Text>
        <Text style={styles.hint}>
          Place the phone-call audio at public/audio/vhs-phone-call.mp3. The app
          only plays it after both tape runs are tight.
        </Text>
      </View>

      <Pressable style={styles.secondaryButton} onPress={() => router.replace('/')}>
        <Text style={styles.secondaryButtonText}>Leave and return later</Text>
      </Pressable>
    </ScrollView>
  );
}

function DualTapeOverlay({
  phase,
  upperSlack,
  lowerSlack,
}: {
  phase: VhsPhase;
  upperSlack: number;
  lowerSlack: number;
}) {
  const activeUpperSlack = phase === 'tangled' ? upperSlack : 0;
  const activeLowerSlack = phase === 'tangled' ? lowerSlack : 0;

  if (Platform.OS === 'web') {
    return React.createElement(
      'svg',
      {
        viewBox: '0 0 440 270',
        preserveAspectRatio: 'none',
        pointerEvents: 'none',
        style: {
          width: '100%',
          height: '270px',
          overflow: 'visible',
          display: 'block',
        },
      },
      React.createElement(RuggedWire, {
        key: 'upper-wire',
        baseY: 64,
        maxSag: 74,
        slack: activeUpperSlack,
        jitter: [0, -18, 12, -16, 20, -10, 14, 0],
        xJitter: [0, 10, -8, 7, -10, 6, -5, 0],
      }),
      React.createElement(RuggedWire, {
        key: 'lower-wire',
        baseY: 164,
        maxSag: 82,
        slack: activeLowerSlack,
        jitter: [0, 14, -12, 18, -16, 11, -9, 0],
        xJitter: [0, -7, 9, -11, 8, -6, 7, 0],
      }),
      React.createElement('circle', { cx: 64, cy: 64, r: 7, fill: '#1f1f1f', stroke: '#f0f0f0', strokeWidth: 2.5 }),
      React.createElement('circle', { cx: 376, cy: 64, r: 7, fill: '#1f1f1f', stroke: '#f0f0f0', strokeWidth: 2.5 }),
      React.createElement('circle', { cx: 64, cy: 164, r: 7, fill: '#1f1f1f', stroke: '#f0f0f0', strokeWidth: 2.5 }),
      React.createElement('circle', { cx: 376, cy: 164, r: 7, fill: '#1f1f1f', stroke: '#f0f0f0', strokeWidth: 2.5 })
    );
  }

  return (
    <View style={styles.fallbackTapeOverlay}>
      <View style={[styles.fallbackWire, { top: 64 + 58 * activeUpperSlack }]} />
      <View style={[styles.fallbackWire, { top: 164 + 64 * activeLowerSlack }]} />
    </View>
  );
}

function RuggedWire({
  baseY,
  maxSag,
  slack,
  jitter,
  xJitter,
}: {
  baseY: number;
  maxSag: number;
  slack: number;
  jitter: number[];
  xJitter: number[];
}) {
  const d = makeRuggedWirePath({
    startX: 64,
    endX: 376,
    baseY,
    sag: maxSag * slack,
    slack,
    yJitter: jitter,
    xJitter,
  });

  return React.createElement(
    React.Fragment,
    null,
    React.createElement('path', {
      d,
      fill: 'none',
      stroke: '#2f2f2f',
      strokeWidth: 13,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    React.createElement('path', {
      d,
      fill: 'none',
      stroke: '#bdbdbd',
      strokeWidth: 8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    React.createElement('path', {
      d,
      fill: 'none',
      stroke: '#eeeeee',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      opacity: 0.85,
    })
  );
}

function VhsWheel({
  label,
  rotation,
  onForward,
  onBackward,
  onInteractionStart,
  onInteractionEnd,
}: {
  label: string;
  rotation: string;
  onForward: () => void;
  onBackward: () => void;
  onInteractionStart: () => void;
  onInteractionEnd: () => void;
}) {
  const lastAngleRef = useRef<number | null>(null);
  const lastMoveAtRef = useRef(0);

  function handleStart(event: GestureResponderEvent) {
    onInteractionStart();
    lastAngleRef.current = getTouchAngle(event);
  }

  function handleMove(event: GestureResponderEvent) {
    const now = Date.now();
    if (now - lastMoveAtRef.current < 50) return;

    const currentAngle = getTouchAngle(event);
    if (lastAngleRef.current === null) {
      lastAngleRef.current = currentAngle;
      return;
    }

    const delta = getShortestAngleDelta(currentAngle, lastAngleRef.current);
    if (Math.abs(delta) < WHEEL_MOVE_THRESHOLD_RADIANS) return;

    lastAngleRef.current = currentAngle;
    lastMoveAtRef.current = now;

    if (delta > 0) onForward();
    else onBackward();
  }

  function handleEnd() {
    lastAngleRef.current = null;
    onInteractionEnd();
  }

  return (
    <View style={styles.wheelWrap}>
      <Text style={styles.wheelLabel}>{label}</Text>
      <View style={styles.wheelColumn}>
        <Pressable style={styles.wheelButton} onPress={onForward}>
          <Text style={styles.wheelButtonText}>↻</Text>
        </Pressable>
        <View
          style={[styles.wheel, webWheelTouchStyle]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={handleStart}
          onResponderMove={handleMove}
          onResponderRelease={handleEnd}
          onResponderTerminate={handleEnd}
        >
          <View style={[styles.wheelSpokes, { transform: [{ rotate: rotation }] }]}> 
            {Array.from({ length: 6 }).map((_, index) => (
              <View
                key={index}
                style={[
                  styles.wheelSpoke,
                  { transform: [{ rotate: `${index * 60}deg` }] },
                ]}
              />
            ))}
          </View>
        </View>
        <Pressable style={styles.wheelButton} onPress={onBackward}>
          <Text style={styles.wheelButtonText}>↺</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centerPage: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  page: {
    minHeight: '100%',
    padding: 24,
    gap: 16,
    backgroundColor: '#eee9df',
  },
  label: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '800',
  },
  title: {
    fontSize: 34,
    fontWeight: '900',
    color: '#171717',
  },
  text: {
    fontSize: 17,
    color: '#3f3f46',
    lineHeight: 24,
  },
  button: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '800',
  },
  vhsBody: {
    backgroundColor: '#222222',
    borderRadius: 22,
    borderWidth: 8,
    borderColor: '#111111',
    padding: 18,
    gap: 16,
    overflow: 'visible',
  },
  wheelDeck: {
    position: 'relative',
    minHeight: 214,
    overflow: 'visible',
    zIndex: 1,
  },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    position: 'relative',
    zIndex: 1,
  },
  wheelWrap: {
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  wheelLabel: {
    color: '#d6d3d1',
    fontSize: 12,
    fontWeight: '800',
  },
  wheelColumn: {
    alignItems: 'center',
    gap: 8,
  },
  wheelButton: {
    width: 42,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#737373',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelButtonText: {
    color: '#f5d08a',
    fontSize: 20,
    fontWeight: '900',
  },
  wheel: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#111111',
    borderWidth: 6,
    borderColor: '#737373',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  wheelSpokes: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelSpoke: {
    position: 'absolute',
    width: 12,
    height: 62,
    borderRadius: 8,
    backgroundColor: '#3f3f46',
  },
  tapeWindow: {
    flex: 1.35,
    minHeight: 132,
    borderRadius: 14,
    backgroundColor: '#0f0f0f',
    borderWidth: 3,
    borderColor: '#737373',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.92,
  },
  tapeWindowText: {
    color: '#737373',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  tapeOverlayHost: {
    position: 'absolute',
    left: -6,
    right: -6,
    top: 0,
    height: 270,
    zIndex: 20,
    overflow: 'visible',
  },
  fallbackTapeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 270,
  },
  fallbackWire: {
    position: 'absolute',
    left: 18,
    right: 18,
    height: 8,
    borderRadius: 8,
    backgroundColor: '#c7c7c7',
  },
  labelStrip: {
    backgroundColor: '#e7e5e4',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  vhsLabel: {
    color: '#292524',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  playButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#134e4a',
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#525252',
  },
  playButtonText: {
    color: 'white',
    fontWeight: '900',
    fontSize: 16,
  },
  resetButton: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#44403c',
    alignItems: 'center',
  },
  resetButtonText: {
    color: 'white',
    fontWeight: '900',
    fontSize: 16,
  },
  status: {
    color: '#f5d08a',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    fontWeight: '800',
  },
  infoCard: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  hint: {
    fontSize: 15,
    color: '#666666',
    lineHeight: 22,
  },
  secondaryButton: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#e5e5e5',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontSize: 15,
    fontWeight: '800',
  },
});
