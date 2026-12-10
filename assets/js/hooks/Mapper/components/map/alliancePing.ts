// Alliance Map theme - the message sound (8 Dec 2026): a short chime for "something new to do": a waypoint or the
// destination is reached, or the character moves on to the next part of its route. Off until "Play a sound with
// on-screen messages" is ticked in Map settings, Appearance.
// The sounds are decoded and played by the browser's own sound engine (no <audio> element, no file to fetch).
import { getAllianceAppearance } from './allianceAppearance';
import { PING_SRC, VOICE_AUTOPILOT_SRC, VOICE_WAYPOINT_SRC } from './alliancePingSound';

let ctx: AudioContext | null = null;
let lastAt = 0;
let preview: { stop: () => void } | null = null;
const buffers = new Map<string, Promise<AudioBuffer>>();

const getCtx = () => {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  ctx = Ctor ? new Ctor() : null;
  return ctx;
};

// the sound behind one of our "data:" texts, decoded once
const bufferOf = (c: AudioContext, src: string) => {
  let p = buffers.get(src);
  if (!p) {
    const bin = atob(src.slice(src.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    p = c.decodeAudioData(bytes.buffer);
    buffers.set(src, p);
  }
  return p;
};

// plays the sounds one after the other at this volume (0 to 100)
// rate 2 = twice the pitch (and half as long)
const play = (vol: number, srcs: string[], rate = 1) => {
  let stopped = false;
  let node: AudioBufferSourceNode | null = null;
  const c = getCtx();
  if (c) {
    // a browser keeps sound switched off until the page has been clicked once
    if (c.state === 'suspended') void c.resume();
    const run = async () => {
      for (const src of srcs) {
        const buf = await bufferOf(c, src);
        if (stopped) return;
        await new Promise<void>(done => {
          const n = c.createBufferSource();
          const g = c.createGain();
          g.gain.value = Math.max(0, Math.min(1, vol / 100));
          n.buffer = buf;
          n.playbackRate.value = rate;
          n.connect(g);
          g.connect(c.destination);
          n.onended = () => done();
          node = n;
          n.start();
        });
        if (stopped) return;
      }
    };
    void run().catch(() => undefined);
  }
  return {
    stop: () => {
      stopped = true;
      try {
        node?.stop();
      } catch {
        // it had already ended
      }
    },
  };
};

/** voice: the spoken words that follow the chime, when "Add the spoken words" is ticked: 'waypoint' = "Waypoint
 * reached"; 'autopilot' = the destination, "Autopilot disabled" then "Waypoint reached" */
export const playPing = (voice?: 'waypoint' | 'autopilot') => {
  const a = getAllianceAppearance();
  if (a.msgSound !== 1) return;
  // two things at the same moment give one chime
  const now = Date.now();
  if (now - lastAt < 1500) return;
  lastAt = now;
  const srcs = [PING_SRC];
  // the end of the journey is said as "Autopilot disabled", then "Waypoint reached"
  if (voice === 'waypoint' && a.msgVoice === 1) srcs.push(VOICE_WAYPOINT_SRC);
  if (voice === 'autopilot' && a.msgVoice === 1) srcs.push(VOICE_AUTOPILOT_SRC, VOICE_WAYPOINT_SRC);
  play(a.msgSoundVol, srcs);
};

let lastBubbleAt = 0;
/** the red "!BUBBLED! on your route" warning has come up: the chime at twice its pitch */
export const playBubblePing = () => {
  const a = getAllianceAppearance();
  if (a.msgSound !== 1) return;
  const now = Date.now();
  if (now - lastBubbleAt < 1500) return;
  lastBubbleAt = now;
  play(a.msgSoundVol, [PING_SRC], 2);
};

/** the volume slider is being moved: the chime at that volume (the one before it is cut off) */
export const previewPing = (vol: number) => {
  preview?.stop();
  preview = play(vol, [PING_SRC]);
};
