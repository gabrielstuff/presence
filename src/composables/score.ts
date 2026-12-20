import type { Config, MediaKind, Mix } from './config.ts';

type ScoreSettings = Pick<Config['settings'], 'solo' | 'group' | 'speed' | 'mix' | 'restart'> &
  Pick<Config, 'crowd'>;
type SoundFamily = Exclude<MediaKind, 'film'>;
type ReportError = (message: string) => void;

interface Track {
  media: HTMLAudioElement;
  name: string;
  level: number;
  threshold: number;
  attempt?: Promise<void> | null;
  node?: GainNode;
  source?: MediaElementAudioSourceNode;
}

// Integrate the rate, not the current headcount times the entire visit.
// Someone joining a group changes future acceleration without a speed jump.
function progressPerSecond(count: number, { solo, group, crowd }: ScoreSettings) {
  if (!count) return 0;
  const fraction = Math.min(1, (count - 1) / Math.max(1, crowd - 1));
  return (1 - fraction) / solo + fraction / group;
}

export function createScore(onError: ReportError) {
  const sound = soundtrack(onError);
  let lastTime: number | undefined;
  let rate = 0;
  let progress = 0;

  function stop() {
    if (lastTime === undefined) return;
    sound.stop();
    lastTime = undefined;
    progress = 0;
  }

  function tick(now: number, present: boolean, count: number, settings: ScoreSettings) {
    if (!present) {
      stop();
      return 1;
    }

    const elapsed = Math.max(0, now - (lastTime ?? now)) / 1000;
    progress = Math.min(1, progress + elapsed * rate);
    rate = progressPerSecond(count, settings);
    lastTime = now;
    const energy = progress * progress * (3 - 2 * progress);
    sound.update(energy, settings);
    const initial = Math.min(1, Math.max(0.1, settings.speed / 100));
    return initial + (1 - initial) * energy;
  }

  return { tick, stop, setFiles: sound.setFiles, unlock: sound.unlock, mute: sound.mute };
}

// Stream long local recordings rather than decoding all the stems into RAM.
// Each audio element keeps its own normal tempo, independent of the film.
function soundtrack(onError: ReportError) {
  const tracks: Record<SoundFamily, Track[]> = { voice: [], bass: [] };
  let context: AudioContext | undefined;
  let ready = false;
  let muted = false;
  let mix: Mix | undefined;
  let next: SoundFamily = 'voice';
  let current: Track[] = [];

  function play(track: Track) {
    const attempt = track.media.play();
    track.attempt = attempt;
    attempt.catch((error: unknown) => {
      const name = error instanceof Error ? error.name : undefined;
      if (track.attempt !== attempt || name === 'AbortError') return;
      if (name === 'NotAllowedError') {
        onError('Son bloqué. Réactivez le son pour autoriser la lecture.');
      } else {
        onError('Piste audio illisible : ' + track.name);
      }
    });
  }

  // Called directly from a click or file selection. Safari grants media
  // playback per element, including the stems needed on a later visit.
  function unlock() {
    const all = [...tracks.voice, ...tracks.bass];
    if (!all.length) return;
    try {
      context ??= new AudioContext();
      context.resume().catch(() => onError('Réactivez le son pour autoriser la lecture.'));
      for (const track of all) {
        if (!track.node) {
          const gain = context.createGain();
          gain.gain.value = 0;
          gain.connect(context.destination);
          track.source = context.createMediaElementSource(track.media);
          track.source.connect(gain);
          track.node = gain;
        }
        if (track.media.paused) {
          play(track);
          if (muted || !current.includes(track)) track.media.pause();
        }
      }
      ready = true;
    } catch {
      onError('Impossible d’activer le mixage audio dans ce navigateur.');
    }
  }

  function stop() {
    for (const track of current) {
      track.attempt = null;
      track.media.pause();
      if (track.node) {
        track.node.gain.cancelScheduledValues(0);
        track.node.gain.value = 0;
      }
      track.level = 0;
    }
    current = [];
    mix = undefined;
  }

  function setFiles(kind: SoundFamily, files: readonly File[]) {
    stop();
    ready = false;
    for (const track of tracks[kind]) {
      track.attempt = null;
      track.source?.disconnect();
      track.node?.disconnect();
      URL.revokeObjectURL(track.media.src);
      track.media.removeAttribute('src');
      track.media.load();
    }
    tracks[kind] = Array.from(files, (file, index) => {
      const media = new Audio(URL.createObjectURL(file));
      media.loop = true;
      return { media, name: file.name, level: 0, threshold: index / files.length };
    });
    next = 'voice';
  }

  function mute(value: boolean) {
    if (muted === value) return;
    muted = value;
    for (const track of current) {
      if (muted) track.media.pause();
      else play(track);
    }
  }

  function begin(settings: ScoreSettings) {
    stop();
    mix = settings.mix;
    let family = mix;
    if (family === 'alternate') {
      const other: SoundFamily = next === 'voice' ? 'bass' : 'voice';
      family = tracks[next].length ? next : other;
      if (family === next) next = other;
    }
    current = family === 'both' ? [...tracks.voice, ...tracks.bass] : tracks[family];
    for (const track of current) {
      if (settings.restart) track.media.currentTime = 0;
      // Start even silent stems now so later entries keep their recorded alignment.
      play(track);
    }
  }

  function update(energy: number, settings: ScoreSettings) {
    if (!ready || muted || !context) return;
    if (mix !== settings.mix) begin(settings);
    for (const track of current) {
      const level = energy >= track.threshold ? 1 / current.length : 0;
      if (track.node && level !== track.level) {
        track.node.gain.setTargetAtTime(level, context.currentTime, 0.06);
        track.level = level;
      }
    }
  }

  return { setFiles, unlock, mute, stop, update };
}
