import scoreUrl from '../../assets/sounds/yil-tantana.m4a';
import ringUrl from '../../assets/sounds/medal-jarang.m4a';

const VOLUME = 0.8;
const URLS = { score: scoreUrl, ring: ringUrl };
type Track = keyof typeof URLS;

export interface StarSound {
  load: () => void;
  /** Yozuv kech yuklansa ham harakat bilan bir joydan davom etadi */
  play: (track: Track, from?: number) => void;
  setMuted: (muted: boolean) => void;
  /** Ohista o'chadi */
  stop: () => void;
}

/** Yozuvlar manbasi: assets/sounds/MANBALAR.md. Ovoz chiqmasa ham sahifa ishlayveradi. */
export function createStarSound(): StarSound {
  let audio: { ctx: AudioContext; master: GainNode } | null = null;
  let muted = false;
  const buffers: Partial<Record<Track, Promise<AudioBuffer | null>>> = {};

  const fetchBuffer = async (track: Track): Promise<AudioBuffer | null> => {
    try {
      const reply = await fetch(URLS[track]);
      return reply.ok ? await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await reply.arrayBuffer()) : null;
    } catch {
      return null;
    }
  };
  const bufferOf = (track: Track) => (buffers[track] ??= fetchBuffer(track));

  const open = () => {
    if (audio) return audio;
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      audio = { ctx, master };
    } catch { /* brauzerda ovoz yo'q */ }
    return audio;
  };

  return {
    load: () => { void bufferOf('score'); void bufferOf('ring'); },
    play: (track, from = 0) => {
      const current = open();
      if (!current) return;
      current.ctx.resume().catch(() => {});
      const began = performance.now();
      void bufferOf(track).then((buffer) => {
        if (!buffer || audio !== current) return;
        const source = current.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(current.master);
        source.start(0, from + (performance.now() - began) / 1000);
      });
    },
    setMuted: (value) => {
      muted = value;
      audio?.master.gain.setTargetAtTime(muted ? 0 : VOLUME, audio.ctx.currentTime, 0.05);
    },
    stop: () => {
      if (!audio) return;
      const { ctx, master } = audio;
      audio = null;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
      window.setTimeout(() => { ctx.close().catch(() => {}); }, 600);
    },
  };
}
