import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { confirmThen, errorText, notify } from '../utils/notify';
import { matchLocale, SungLanguage } from './language';

// A trial, on Android only: there the phone itself can turn singing into words. Browsers send the sound to a server.
// The setting lets the web version be tested with made-up speech.
export const canListen = Platform.OS === 'android' || process.env.EXPO_PUBLIC_LISTEN_WEB === '1';

const RESTART_MS = 250;
// Sessions that end this soon, this many times in a row, mean that it does not work here.
const TOO_SHORT_MS = 1500;
const MAX_SHORT = 4;

type Options = {
  language: SungLanguage;
  /** Phrases to expect: the lyrics. */
  phrases: string[];
  /** The best guess first, then the others the phone had. */
  onHeard: (guesses: string[], final: boolean) => void;
};

/**
 * Listens to singing and passes on the words. The sound stays on the phone. For a language the phone cannot do by
 * itself it asks before using the online service. Recognition ends by itself now and then, and is started again.
 */
export function useListening({ language, phrases, onHeard }: Options) {
  const [status, setStatus] = useState<'off' | 'starting' | 'on'>('off');
  const active = useRef(false);
  // Asking for permission takes a while. Meanwhile the button may be tapped again, or the song left.
  const asking = useRef(false);
  const gone = useRef(false);
  const session = useRef<{ lang: string; online: boolean } | null>(null);
  const startedAt = useRef(0);
  const shortOnes = useRef(0);
  const lastError = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ phrases, onHeard });
  latest.current = { phrases, onHeard };

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    if (active.current) {
      active.current = false;
      try {
        Speech.abort();
      } catch {
        // It had already stopped.
      }
    }
    setStatus('off');
  }, []);

  const open = () => {
    if (!active.current || !session.current) return;
    startedAt.current = Date.now();
    Speech.start({
      lang: session.current.lang,
      interimResults: true,
      continuous: true,
      maxAlternatives: 5,
      requiresOnDeviceRecognition: !session.current.online,
      contextualStrings: latest.current.phrases,
    });
  };

  const begin = (lang: string, online: boolean) => {
    if (gone.current) return;
    active.current = true;
    session.current = { lang, online };
    shortOnes.current = 0;
    lastError.current = '';
    setStatus('starting');
    try {
      open();
    } catch (e) {
      stop();
      notify('Could not start listening', errorText(e));
    }
  };

  const start = async () => {
    if (active.current || asking.current) return;
    asking.current = true;
    try {
      const permission = await Speech.requestPermissionsAsync();
      if (!permission.granted) {
        notify(
          'Songbook cannot hear you',
          permission.canAskAgain
            ? 'Following your singing needs the microphone. Tap the button again and allow it.'
            : "Microphone access is off. Turn it on for Songbook in the phone's app settings."
        );
        return;
      }
      if (Platform.OS === 'web') return begin(language.code, true);

      const { locales, installedLocales } = await Speech.getSupportedLocales({}).catch(() => ({ locales: [], installedLocales: [] }));
      const ready = matchLocale(language.code, installedLocales);
      if (ready) return begin(ready, false);

      const offered = matchLocale(language.code, locales);
      if (offered) {
        confirmThen(
          `Download ${language.name}?`,
          `To follow songs in ${language.name}, the phone first has to download that language. After that it works without internet.`,
          'Download',
          () => {
            Speech.androidTriggerOfflineModelDownload({ locale: offered })
              .then((r) =>
                notify(
                  r.status === 'download_success' ? `${language.name} is ready` : 'Download started',
                  r.status === 'download_success' ? 'Tap the microphone to start.' : 'Tap the microphone again when the phone has finished.'
                )
              )
              .catch((e) => notify('Could not download it', errorText(e)));
          }
        );
        return;
      }
      confirmThen(
        `Listen online?`,
        `This phone cannot recognise ${language.name} by itself. If you go on, what the microphone hears is sent to the phone's speech service (usually Google) while you play.`,
        'Listen online',
        () => begin(language.code, true)
      );
    } catch (e) {
      notify('Could not start listening', errorText(e));
    } finally {
      asking.current = false;
    }
  };

  useSpeechRecognitionEvent('start', () => {
    if (active.current) setStatus('on');
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!active.current) return;
    const text = e.results[0]?.transcript ?? '';
    if (!text.trim()) return;
    shortOnes.current = 0;
    latest.current.onHeard([...new Set(e.results.map((r) => r.transcript))].slice(0, 5), e.isFinal);
  });
  useSpeechRecognitionEvent('error', (e) => {
    lastError.current = `${e.message || e.error} (${e.error})`;
  });
  useSpeechRecognitionEvent('end', () => {
    if (!active.current) return;
    shortOnes.current = Date.now() - startedAt.current < TOO_SHORT_MS ? shortOnes.current + 1 : 0;
    if (shortOnes.current >= MAX_SHORT) {
      stop();
      notify('Listening stopped', lastError.current || 'Speech recognition keeps stopping on this phone.');
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try {
        open();
      } catch (e) {
        stop();
        notify('Listening stopped', errorText(e));
      }
    }, RESTART_MS);
  });

  // Let go of the microphone when the song goes away.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop();
    };
  }, [stop]);

  return { status, start, stop };
}
