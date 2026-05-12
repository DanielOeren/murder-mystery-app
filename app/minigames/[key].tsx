import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useGame } from '../../src/context/GameContext';

type RadioSaveState = {
  fine: number;
  coarse: number;
  radioOn: boolean;
};

const RADIO_MINIGAME_KEY = 'radio';
const RADIO_STATE_PREFIX = 'radioMinigameState';
const MORSE_AUDIO_PATH = '/audio/radio-morse.mp3';

const RADIO_TARGET_FINE = 7.3;
const RADIO_TARGET_COARSE = 42;
const RADIO_FINE_TOLERANCE = 0.4;
const RADIO_COARSE_TOLERANCE = 3;
const KNOB_CENTER = 46;
const KNOB_MOVE_THRESHOLD_RADIANS = 0.12;
const AUDIO_FADE_DURATION_MS = 650;
const AUDIO_FADE_DURATION_SECONDS = AUDIO_FADE_DURATION_MS / 1000;
const MORSE_MAX_VOLUME = 0.85;
const STATIC_MAX_GAIN = 0.12;

const webKnobTouchStyle =
  Platform.OS === 'web'
    ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle)
    : undefined;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function roundToOneDecimal(value: number) {
  return Math.round(value * 10) / 10;
}

function isRadioTuned(fine: number, coarse: number) {
  return (
    Math.abs(fine - RADIO_TARGET_FINE) <= RADIO_FINE_TOLERANCE &&
    Math.abs(coarse - RADIO_TARGET_COARSE) <= RADIO_COARSE_TOLERANCE
  );
}

function getTouchAngle(event: GestureResponderEvent) {
  const { locationX, locationY } = event.nativeEvent;
  return Math.atan2(locationY - KNOB_CENTER, locationX - KNOB_CENTER);
}

function getShortestAngleDelta(currentAngle: number, previousAngle: number) {
  let delta = currentAngle - previousAngle;

  if (delta > Math.PI) {
    delta -= Math.PI * 2;
  }

  if (delta < -Math.PI) {
    delta += Math.PI * 2;
  }

  return delta;
}

export default function MinigameScreen() {
  const { key, clueId } = useLocalSearchParams<{
    key: string;
    clueId?: string;
  }>();

  if (key === RADIO_MINIGAME_KEY) {
    return <RadioMinigame />;
  }

  return <CipherMinigame clueId={clueId} minigameKey={key ?? 'cipher'} />;
}

function CipherMinigame({
  clueId,
  minigameKey,
}: {
  clueId?: string;
  minigameKey: string;
}) {
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');

  const { unlockClue } = useGame();

  function checkAnswer() {
    if (answer.trim().toLowerCase() === 'reactor') {
      if (clueId) {
        unlockClue(clueId);
      }

      setFeedback('Correct. Clue unlocked.');

      setTimeout(() => {
        router.replace('/');
      }, 800);
    } else {
      setFeedback('Wrong answer. Try again.');
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Minigame</Text>
      <Text style={styles.title}>{minigameKey}</Text>

      <Text style={styles.text}>Decode the word hidden in the message:</Text>

      <Text style={styles.puzzle}>S F B D U P S</Text>

      <Text style={styles.hint}>Hint: Each letter is shifted one step forward.</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter answer"
        value={answer}
        onChangeText={setAnswer}
        autoCapitalize="none"
      />

      <Pressable style={styles.button} onPress={checkAnswer}>
        <Text style={styles.buttonText}>Submit answer</Text>
      </Pressable>

      {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
    </View>
  );
}

function RadioMinigame() {
  const { team, isMinigameUnlocked, refreshFromSupabase } = useGame();
  const unlocked = isMinigameUnlocked(RADIO_MINIGAME_KEY);
  const storageKey = `${RADIO_STATE_PREFIX}:${team?.id ?? 'local'}:${RADIO_MINIGAME_KEY}`;

  const [fine, setFine] = useState(1.5);
  const [coarse, setCoarse] = useState(12);
  const [radioOn, setRadioOn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Radio is off.');
  const [knobIsActive, setKnobIsActive] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const staticSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const staticGainRef = useRef<GainNode | null>(null);
  const morseFadeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const staticStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tuned = useMemo(() => isRadioTuned(fine, coarse), [fine, coarse]);

  useEffect(() => {
    void refreshFromSupabase();
  }, []);

  useEffect(() => {
    async function loadState() {
      try {
        const saved = await AsyncStorage.getItem(storageKey);

        if (saved) {
          const parsed = JSON.parse(saved) as RadioSaveState;
          setFine(parsed.fine ?? 1.5);
          setCoarse(parsed.coarse ?? 12);
          setRadioOn(parsed.radioOn ?? false);
        }
      } catch (error) {
        console.warn('Could not load radio minigame state:', error);
      } finally {
        setLoaded(true);
      }
    }

    loadState();
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || !unlocked) return;

    const stateToSave: RadioSaveState = {
      fine,
      coarse,
      radioOn,
    };

    AsyncStorage.setItem(storageKey, JSON.stringify(stateToSave)).catch(
      (error) => {
        console.warn('Could not save radio minigame state:', error);
      }
    );
  }, [fine, coarse, radioOn, loaded, unlocked, storageKey]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    audioRef.current = new Audio(MORSE_AUDIO_PATH);
    audioRef.current.loop = true;
    audioRef.current.volume = 0;

    return () => {
      stopMorseAudio();
      stopStaticAudio();
    };
  }, []);

  useEffect(() => {
    if (!unlocked) {
      stopMorseAudio();
      stopStaticAudio();
      return;
    }

    if (!radioOn) {
      setStatusMessage('Radio is off.');
      fadeMorseAudioTo(0, true);
      fadeStaticAudioTo(0, true);
      return;
    }

    if (Platform.OS !== 'web') {
      setStatusMessage('Audio playback is available in the web version of the app.');
      return;
    }

    if (tuned) {
      setStatusMessage('Signal found. Transmission is fading in.');
      void startMorseAudio(0);
      fadeMorseAudioTo(MORSE_MAX_VOLUME);
      fadeStaticAudioTo(0, true);
    } else {
      setStatusMessage('Only static. Keep tuning.');
      startStaticAudio(0);
      fadeStaticAudioTo(STATIC_MAX_GAIN);
      fadeMorseAudioTo(0, true);
    }
  }, [radioOn, tuned, unlocked]);

  function changeFine(delta: number) {
    setFine((current) => roundToOneDecimal(clamp(current + delta, 0, 10)));
  }

  function changeCoarse(delta: number) {
    setCoarse((current) => Math.round(clamp(current + delta, 0, 100)));
  }

  async function startMorseAudio(initialVolume = 0) {
    if (Platform.OS !== 'web') return;

    const audio = audioRef.current;

    if (!audio) return;

    try {
      if (audio.paused) {
        audio.volume = initialVolume;
        audio.currentTime = 0;
        await audio.play();
      }
    } catch (error) {
      console.warn('Could not play Morse audio:', error);
      setStatusMessage('Tap Power again if the browser blocked audio playback.');
    }
  }

  function fadeMorseAudioTo(targetVolume: number, stopWhenSilent = false) {
    if (Platform.OS !== 'web') return;

    const audio = audioRef.current;

    if (!audio) return;

    if (morseFadeIntervalRef.current) {
      clearInterval(morseFadeIntervalRef.current);
      morseFadeIntervalRef.current = null;
    }

    const startVolume = audio.volume;
    const startedAt = Date.now();

    morseFadeIntervalRef.current = setInterval(() => {
      const progress = Math.min(
        (Date.now() - startedAt) / AUDIO_FADE_DURATION_MS,
        1
      );
      audio.volume = startVolume + (targetVolume - startVolume) * progress;

      if (progress >= 1) {
        if (morseFadeIntervalRef.current) {
          clearInterval(morseFadeIntervalRef.current);
          morseFadeIntervalRef.current = null;
        }

        audio.volume = targetVolume;

        if (stopWhenSilent && targetVolume === 0) {
          audio.pause();
          audio.currentTime = 0;
        }
      }
    }, 40);
  }

  function stopMorseAudio() {
    if (Platform.OS !== 'web') return;

    if (morseFadeIntervalRef.current) {
      clearInterval(morseFadeIntervalRef.current);
      morseFadeIntervalRef.current = null;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.volume = 0;
    }
  }

  function getAudioContext() {
    const WebAudioContext =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!WebAudioContext) {
      throw new Error('Web Audio API is not supported in this browser.');
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new WebAudioContext();
    }

    return audioContextRef.current;
  }

  function createNoiseBuffer(audioContext: AudioContext) {
    const bufferSize = audioContext.sampleRate * 2;
    const buffer = audioContext.createBuffer(
      1,
      bufferSize,
      audioContext.sampleRate
    );

    const output = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i += 1) {
      output[i] = Math.random() * 2 - 1;
    }

    return buffer;
  }

  function startStaticAudio(initialGain = STATIC_MAX_GAIN) {
    if (Platform.OS !== 'web') return;

    try {
      if (staticStopTimeoutRef.current) {
        clearTimeout(staticStopTimeoutRef.current);
        staticStopTimeoutRef.current = null;
      }

      if (staticSourceRef.current) return;

      const audioContext = getAudioContext();

      if (audioContext.state === 'suspended') {
        void audioContext.resume();
      }

      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      const filter = audioContext.createBiquadFilter();

      source.buffer = createNoiseBuffer(audioContext);
      source.loop = true;

      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.7;

      gain.gain.value = initialGain;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(audioContext.destination);

      source.start();

      staticSourceRef.current = source;
      staticGainRef.current = gain;
    } catch (error) {
      console.warn('Could not start static audio:', error);
    }
  }

  function fadeStaticAudioTo(targetGain: number, stopWhenSilent = false) {
    if (Platform.OS !== 'web') return;

    const audioContext = audioContextRef.current;
    const gain = staticGainRef.current;

    if (!audioContext || !gain) return;

    if (staticStopTimeoutRef.current) {
      clearTimeout(staticStopTimeoutRef.current);
      staticStopTimeoutRef.current = null;
    }

    const now = audioContext.currentTime;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(
      targetGain,
      now + AUDIO_FADE_DURATION_SECONDS
    );

    if (stopWhenSilent && targetGain === 0) {
      staticStopTimeoutRef.current = setTimeout(() => {
        stopStaticAudio();
      }, AUDIO_FADE_DURATION_MS + 80);
    }
  }

  function stopStaticAudio() {
    if (Platform.OS !== 'web') return;

    if (staticStopTimeoutRef.current) {
      clearTimeout(staticStopTimeoutRef.current);
      staticStopTimeoutRef.current = null;
    }

    try {
      staticSourceRef.current?.stop();
      staticSourceRef.current?.disconnect();
      staticGainRef.current?.disconnect();
    } catch {
      // Ignore cleanup errors.
    } finally {
      staticSourceRef.current = null;
      staticGainRef.current = null;
    }
  }

  function toggleRadio() {
    setRadioOn((current) => !current);
  }

  function resetRadio() {
    setFine(1.5);
    setCoarse(12);
    setRadioOn(false);
    setStatusMessage('Radio reset.');
    AsyncStorage.removeItem(storageKey).catch(() => {});
  }

  const fineRotation = `${fine * 27}deg`;
  const coarseRotation = `${coarse * 2.7}deg`;

  if (!unlocked) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>Locked minigame</Text>
        <Text style={styles.title}>Old Radio</Text>
        <Text style={styles.text}>
          Scan the radio QR code before opening this receiver.
        </Text>
        <Pressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Back to clue board</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.radioPage}
      scrollEnabled={!knobIsActive}
    >
      <Text style={styles.label}>Clue 6</Text>
      <Text style={styles.radioTitle}>Old Radio Receiver</Text>

      <Text style={styles.radioIntro}>
        Tune the old receiver. When both knobs are close to the hidden frequency,
        the static will clear and the Morse transmission will play.
      </Text>

      <View style={styles.radioBody}>
        <View style={styles.speakerPanel}>
          <View style={styles.speakerSlits}>
            {Array.from({ length: 8 }).map((_, index) => (
              <View key={index} style={styles.speakerSlit} />
            ))}
          </View>

          <View style={styles.display}>
            <Text style={styles.displayLabel}>SIGNAL</Text>
            <Text style={styles.displayText}>
              {radioOn ? (tuned ? 'TRANSMISSION' : 'STATIC') : 'OFFLINE'}
            </Text>
          </View>
        </View>

        <View style={styles.dialPanel}>
          <RadioKnob
            label="Fine tuning"
            value={fine.toFixed(1)}
            rotation={fineRotation}
            onDecrease={() => changeFine(-0.1)}
            onIncrease={() => changeFine(0.1)}
            onInteractionStart={() => setKnobIsActive(true)}
            onInteractionEnd={() => setKnobIsActive(false)}
          />

          <RadioKnob
            label="Coarse tuning"
            value={coarse.toString()}
            rotation={coarseRotation}
            onDecrease={() => changeCoarse(-1)}
            onIncrease={() => changeCoarse(1)}
            onInteractionStart={() => setKnobIsActive(true)}
            onInteractionEnd={() => setKnobIsActive(false)}
          />
        </View>

        <View style={styles.frequencyStrip}>
          <Text style={styles.frequencyText}>0</Text>
          <View style={styles.frequencyLine} />
          <Text style={styles.frequencyText}>50</Text>
          <View style={styles.frequencyLine} />
          <Text style={styles.frequencyText}>100</Text>
        </View>

        <Pressable
          style={[styles.powerButton, radioOn ? styles.powerButtonOn : null]}
          onPress={toggleRadio}
        >
          <Text style={styles.powerButtonText}>
            {radioOn ? 'Turn radio off' : 'Power radio'}
          </Text>
        </Pressable>

        <Text style={styles.radioStatus}>{statusMessage}</Text>
      </View>

      <View style={styles.answerCard}>
        <Text style={styles.label}>Transmission</Text>
        <Text style={styles.hint}>
          The app does not check an answer here. This receiver only plays the
          Morse audio when the correct frequency is found.
        </Text>
      </View>

      <Pressable style={styles.secondaryButton} onPress={() => router.replace('/')}>
        <Text style={styles.secondaryButtonText}>Leave and return later</Text>
      </Pressable>

      <Pressable style={styles.secondaryButton} onPress={resetRadio}>
        <Text style={styles.secondaryButtonText}>Reset radio puzzle</Text>
      </Pressable>
    </ScrollView>
  );
}

function RadioKnob({
  label,
  value,
  rotation,
  onDecrease,
  onIncrease,
  onInteractionStart,
  onInteractionEnd,
}: {
  label: string;
  value: string;
  rotation: string;
  onDecrease: () => void;
  onIncrease: () => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
}) {
  const lastAngleRef = useRef<number | null>(null);
  const lastMoveAtRef = useRef(0);

  function handleKnobStart(event: GestureResponderEvent) {
    onInteractionStart?.();
    lastAngleRef.current = getTouchAngle(event);
  }

  function handleKnobMove(event: GestureResponderEvent) {
    const now = Date.now();

    if (now - lastMoveAtRef.current < 50) return;

    const currentAngle = getTouchAngle(event);

    if (lastAngleRef.current === null) {
      lastAngleRef.current = currentAngle;
      return;
    }

    const delta = getShortestAngleDelta(currentAngle, lastAngleRef.current);

    if (Math.abs(delta) < KNOB_MOVE_THRESHOLD_RADIANS) return;

    lastMoveAtRef.current = now;
    lastAngleRef.current = currentAngle;

    if (delta > 0) {
      onIncrease();
    } else {
      onDecrease();
    }
  }

  function handleKnobEnd() {
    lastAngleRef.current = null;
    onInteractionEnd?.();
  }

  return (
    <View style={styles.knobWrap}>
      <Text style={styles.knobLabel}>{label}</Text>

      <View style={styles.knobColumn}>
        <Pressable
          style={styles.knobButton}
          onPress={onIncrease}
          onPressIn={onInteractionStart}
          onPressOut={onInteractionEnd}
        >
          <Text style={styles.knobButtonText}>+</Text>
        </Pressable>

        <View
          style={[styles.knob, webKnobTouchStyle]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={handleKnobStart}
          onResponderMove={handleKnobMove}
          onResponderRelease={handleKnobEnd}
          onResponderTerminate={handleKnobEnd}
        >
          <View
            style={[
              styles.knobPointerTrack,
              {
                transform: [{ rotate: rotation }],
              },
            ]}
          >
            <View style={styles.knobPointer} />
          </View>
          <Text style={styles.knobValue}>{value}</Text>
        </View>

        <Pressable
          style={styles.knobButton}
          onPress={onDecrease}
          onPressIn={onInteractionStart}
          onPressOut={onInteractionEnd}
        >
          <Text style={styles.knobButtonText}>−</Text>
        </Pressable>
      </View>

      <Text style={styles.knobHelp}>Turn knob or tap + / −</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  label: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '700',
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
  },
  text: {
    fontSize: 18,
  },
  puzzle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    textAlign: 'center',
    marginVertical: 12,
  },
  hint: {
    fontSize: 16,
    color: '#666666',
    lineHeight: 22,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cccccc',
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    backgroundColor: 'white',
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
    fontWeight: '700',
  },
  feedback: {
    fontSize: 18,
    fontWeight: '700',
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
    fontWeight: '700',
  },
  radioPage: {
    minHeight: '100%',
    padding: 24,
    gap: 16,
    backgroundColor: '#f1eee6',
  },
  radioTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#21170f',
  },
  radioIntro: {
    fontSize: 17,
    lineHeight: 25,
    color: '#4b4037',
  },
  radioBody: {
    borderRadius: 24,
    padding: 18,
    gap: 18,
    backgroundColor: '#5b4636',
    borderWidth: 6,
    borderColor: '#2f241c',
  },
  speakerPanel: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
  },
  speakerSlits: {
    flex: 1,
    gap: 7,
  },
  speakerSlit: {
    height: 8,
    borderRadius: 10,
    backgroundColor: '#221914',
  },
  display: {
    flex: 1,
    minHeight: 92,
    borderRadius: 12,
    backgroundColor: '#1b120d',
    borderWidth: 2,
    borderColor: '#9f7c50',
    padding: 14,
    justifyContent: 'center',
  },
  displayLabel: {
    color: '#b59b72',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
  },
  displayText: {
    color: '#f5d08a',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 8,
  },
  dialPanel: {
    flexDirection: 'row',
    gap: 18,
    justifyContent: 'space-between',
  },
  knobWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  knobLabel: {
    color: '#f1dfc5',
    fontSize: 14,
    fontWeight: '800',
  },
  knobHelp: {
    color: '#c9b89d',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  knobColumn: {
    alignItems: 'center',
    gap: 8,
  },
  knobButton: {
    width: 44,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#2c211a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobButtonText: {
    color: '#f5d08a',
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 26,
  },
  knob: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#201813',
    borderWidth: 6,
    borderColor: '#8b6a45',
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobPointerTrack: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
  },
  knobPointer: {
    position: 'absolute',
    top: 10,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#f5d08a',
    borderWidth: 1,
    borderColor: '#fff1c2',
  },
  knobValue: {
    color: '#f5d08a',
    fontSize: 18,
    fontWeight: '900',
  },
  frequencyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2a211b',
    borderRadius: 12,
    padding: 12,
  },
  frequencyText: {
    color: '#f5d08a',
    fontSize: 12,
    fontWeight: '800',
  },
  frequencyLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#b5905a',
  },
  powerButton: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#241913',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#8b6a45',
  },
  powerButtonOn: {
    backgroundColor: '#4d1f16',
    borderColor: '#f5d08a',
  },
  powerButtonText: {
    color: '#f5d08a',
    fontSize: 16,
    fontWeight: '900',
  },
  radioStatus: {
    color: '#f1dfc5',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  answerCard: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
});