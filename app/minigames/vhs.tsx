import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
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
const UNTANGLE_FORWARD_STEP = 1.2;
const UNTANGLE_BACKWARD_STEP = 0.3;

type VhsPhase = 'tangled' | 'ready' | 'playing' | 'ended';

type VhsSaveState = {
  phase: VhsPhase;
  untangleProgress: number;
  tapePosition: number;
  leftWheel: number;
  rightWheel: number;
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

export default function VhsMinigame() {
  const { team, isMinigameUnlocked, refreshFromSupabase } = useGame();
  const unlocked = isMinigameUnlocked(VHS_MINIGAME_KEY);
  const storageKey = `${VHS_STATE_PREFIX}:${team?.id ?? 'local'}:${VHS_MINIGAME_KEY}`;

  const [phase, setPhase] = useState<VhsPhase>('tangled');
  const [untangleProgress, setUntangleProgress] = useState(0);
  const [tapePosition, setTapePosition] = useState(0);
  const [leftWheel, setLeftWheel] = useState(0);
  const [rightWheel, setRightWheel] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [wheelIsActive, setWheelIsActive] = useState(false);
  const [status, setStatus] = useState('The tape is completely tangled. Turn the wheels.');

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const tangleSlack = useMemo(
    () => clamp((100 - untangleProgress) / 100, 0, 1),
    [untangleProgress]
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
          setPhase(parsed.phase ?? 'tangled');
          setUntangleProgress(parsed.untangleProgress ?? 0);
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
      untangleProgress,
      tapePosition,
      leftWheel,
      rightWheel,
    };

    AsyncStorage.setItem(storageKey, JSON.stringify(stateToSave)).catch((error) => {
      console.warn('Could not save VHS minigame state:', error);
    });
  }, [phase, untangleProgress, tapePosition, leftWheel, rightWheel, loaded, unlocked, storageKey]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const audio = new Audio(VHS_AUDIO_PATH);
    audio.loop = false;
    audio.volume = 0.9;
    audioRef.current = audio;

    audio.onended = () => {
      setPhase('ended');
      setTapePosition(100);
      setStatus('The tape has reached the end. Rewind the wheels back to start to hear it again.');
    };

    return () => {
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase === 'tangled') {
      setStatus('Loose tape is hanging out of the cassette. Turn the reels until it is pulled tight.');
    } else if (phase === 'ready') {
      setStatus('The tape is tight and back on the reels. Press play.');
    } else if (phase === 'playing') {
      setStatus('Playing phone call...');
    } else if (phase === 'ended') {
      setStatus('The tape is at the end. Turn the reels backwards to rewind.');
    }
  }, [phase]);

  function turnForward() {
    setLeftWheel((current) => current + 22);
    setRightWheel((current) => current - 22);

    if (phase === 'tangled') {
      setUntangleProgress((current) => {
        const next = clamp(current + UNTANGLE_FORWARD_STEP, 0, 100);
        if (next >= 100) {
          setPhase('ready');
          setTapePosition(0);
        }
        return next;
      });
      return;
    }

    if (phase === 'ended') {
      setTapePosition((current) => clamp(current + 3, 0, 100));
    }
  }

  function turnBackward() {
    setLeftWheel((current) => current - 22);
    setRightWheel((current) => current + 22);

    if (phase === 'tangled') {
      setUntangleProgress((current) => clamp(current - UNTANGLE_BACKWARD_STEP, 0, 100));
      return;
    }

    if (phase === 'ended') {
      setTapePosition((current) => {
        const next = clamp(current - 5, 0, 100);
        if (next <= 0) {
          setPhase('ready');
        }
        return next;
      });
    }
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
    setUntangleProgress(0);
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
        The tape has spilled out and tangled. Turn the wheels to pull the loose
        tape back into place. When it is tight again, press play to hear the
        phone call.
      </Text>

      <View style={styles.vhsBody}>
        <View style={styles.windowRow}>
          <VhsWheel
            label="Left reel"
            rotation={`${leftWheel}deg`}
            onForward={turnForward}
            onBackward={turnBackward}
            onInteractionStart={() => setWheelIsActive(true)}
            onInteractionEnd={() => setWheelIsActive(false)}
          />

          <View style={styles.tapeWindow}>
            <TapeBetweenReels phase={phase} slack={tangleSlack} />
          </View>

          <VhsWheel
            label="Right reel"
            rotation={`${rightWheel}deg`}
            onForward={turnForward}
            onBackward={turnBackward}
            onInteractionStart={() => setWheelIsActive(true)}
            onInteractionEnd={() => setWheelIsActive(false)}
          />
        </View>

        <View style={styles.labelStrip}>
          <Text style={styles.vhsLabel}>SJOVNABLISK ARCHIVE TAPE</Text>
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
          only plays it after the tape is untangled.
        </Text>
      </View>

      <Pressable style={styles.secondaryButton} onPress={() => router.replace('/')}>
        <Text style={styles.secondaryButtonText}>Leave and return later</Text>
      </Pressable>
    </ScrollView>
  );
}

function TapeBetweenReels({ phase, slack }: { phase: VhsPhase; slack: number }) {
  if (phase !== 'tangled') {
    return (
      <View style={styles.tapeStage}>
        <View style={styles.leftAnchor} />
        <View style={styles.rightAnchor} />
        <View style={styles.tightTape} />
      </View>
    );
  }

  const knotWidth = 52 + slack * 74;
  const knotHeight = 34 + slack * 50;
  const knotTop = 50 + slack * 34;
  const sideDrop = 26 + slack * 48;
  const looseConnectorWidth = `${32 + (1 - slack) * 24}%`;

  return (
    <View style={styles.tapeStage}>
      <View style={styles.leftAnchor} />
      <View style={styles.rightAnchor} />

      <View style={[styles.reelTapeLeft, { width: looseConnectorWidth }]} />
      <View style={[styles.reelTapeRight, { width: looseConnectorWidth }]} />

      <View
        style={[
          styles.leftHangingTape,
          {
            height: sideDrop,
            transform: [{ rotate: `${-18 - slack * 22}deg` }],
          },
        ]}
      />
      <View
        style={[
          styles.rightHangingTape,
          {
            height: sideDrop,
            transform: [{ rotate: `${18 + slack * 22}deg` }],
          },
        ]}
      />

      <View
        style={[
          styles.hangingKnot,
          {
            width: knotWidth,
            height: knotHeight,
            top: knotTop,
            opacity: 0.35 + slack * 0.65,
          },
        ]}
      >
        <View style={[styles.innerLoop, { transform: [{ rotate: `${26 + slack * 20}deg` }] }]} />
        <View style={[styles.innerLoop, { transform: [{ rotate: `${-34 - slack * 18}deg` }] }]} />
        <View style={[styles.innerLoopSmall, { transform: [{ rotate: `${70 - slack * 30}deg` }] }]} />
      </View>

      <View style={[styles.tightTapeGhost, { opacity: 1 - slack }]} />
    </View>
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
  },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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
    flex: 1.5,
    minHeight: 152,
    borderRadius: 14,
    backgroundColor: '#0f0f0f',
    borderWidth: 3,
    borderColor: '#737373',
    overflow: 'hidden',
  },
  tapeStage: {
    flex: 1,
    minHeight: 152,
    position: 'relative',
  },
  leftAnchor: {
    position: 'absolute',
    left: -2,
    top: 38,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#737373',
    borderWidth: 3,
    borderColor: '#b8b8b8',
  },
  rightAnchor: {
    position: 'absolute',
    right: -2,
    top: 38,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#737373',
    borderWidth: 3,
    borderColor: '#b8b8b8',
  },
  reelTapeLeft: {
    position: 'absolute',
    left: 8,
    top: 46,
    height: 7,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
  },
  reelTapeRight: {
    position: 'absolute',
    right: 8,
    top: 46,
    height: 7,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
  },
  leftHangingTape: {
    position: 'absolute',
    left: '29%',
    top: 48,
    width: 7,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
    transformOrigin: 'top',
  } as ViewStyle,
  rightHangingTape: {
    position: 'absolute',
    right: '29%',
    top: 48,
    width: 7,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
    transformOrigin: 'top',
  } as ViewStyle,
  hangingKnot: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: 44,
    borderWidth: 6,
    borderColor: '#b8b8b8',
    backgroundColor: 'transparent',
  },
  innerLoop: {
    position: 'absolute',
    left: '18%',
    top: '22%',
    width: '64%',
    height: '48%',
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#b8b8b8',
  },
  innerLoopSmall: {
    position: 'absolute',
    left: '32%',
    top: '34%',
    width: '36%',
    height: '30%',
    borderRadius: 24,
    borderWidth: 4,
    borderColor: '#b8b8b8',
  },
  tightTape: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: 72,
    height: 8,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
  },
  tightTapeGhost: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: 72,
    height: 8,
    borderRadius: 8,
    backgroundColor: '#b8b8b8',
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
