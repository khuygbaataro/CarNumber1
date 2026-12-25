/**
 * Recording a short answer in the browser and handing it over as WAV.
 *
 * MediaRecorder gives different containers on different phones — webm/opus
 * on Chrome, mp4/aac on Safari — and a transcription service is entitled to
 * refuse any of them. Rather than find out in production which one it
 * dislikes, every clip is decoded here and re-encoded as the one format
 * every speech service accepts: 16 kHz mono 16-bit PCM.
 *
 * That rate is not a compromise. Speech recognition models are trained at
 * 16 kHz; sending 48 kHz stereo is four times the bytes for no more words.
 * A minute comes to about 1.9 MB, which fits a serverless request body.
 */

/** Past this a person is telling a story, not answering a question. */
export const MAX_SECONDS = 60;

const TARGET_RATE = 16000;

export type Recorder = {
  /** Resolves with the WAV bytes, or null if nothing was captured. */
  stop: () => Promise<Blob | null>;
  /** Drops the clip and releases the microphone. */
  cancel: () => void;
};

export const canRecord = () =>
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof window.MediaRecorder !== 'undefined';

/**
 * Ask for the microphone and start.
 *
 * Throws if the person refuses, which is theirs to do — the form still
 * takes typing.
 */
export const startRecording = async (onStop?: () => void): Promise<Recorder> => {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });

  const rec = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  rec.start();

  // A hard stop, so a forgotten recording cannot run up a bill.
  const guard = setTimeout(() => {
    if (rec.state === 'recording') {
      rec.stop();
      onStop?.();
    }
  }, MAX_SECONDS * 1000);

  const release = () => {
    clearTimeout(guard);
    stream.getTracks().forEach((t) => t.stop());
  };

  return {
    stop: () =>
      new Promise<Blob | null>((resolve) => {
        const finish = async () => {
          release();
          if (!chunks.length) return resolve(null);
          try {
            resolve(await toWav(new Blob(chunks)));
          } catch {
            resolve(null);
          }
        };
        if (rec.state === 'inactive') void finish();
        else {
          rec.onstop = () => void finish();
          rec.stop();
        }
      }),
    cancel: () => {
      release();
      if (rec.state !== 'inactive') rec.stop();
    },
  };
};

/** Decode whatever the browser recorded, then write a plain WAV. */
const toWav = async (blob: Blob): Promise<Blob> => {
  const ctx = new (window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    return encodeWav(downsample(mixToMono(decoded), decoded.sampleRate, TARGET_RATE));
  } finally {
    void ctx.close();
  }
};

const mixToMono = (buf: AudioBuffer): Float32Array => {
  if (buf.numberOfChannels === 1) return buf.getChannelData(0);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c += 1) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < buf.length; i += 1) out[i] += ch[i] / buf.numberOfChannels;
  }
  return out;
};

/**
 * Average the samples that fall in each output step.
 *
 * Averaging rather than picking every nth sample: dropping samples folds
 * the high frequencies back down as noise, which is exactly the part of
 * the signal a recogniser is listening to.
 */
const downsample = (data: Float32Array, from: number, to: number): Float32Array => {
  if (to >= from) return data;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(data.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), data.length);
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += data[j];
    out[i] = end > start ? sum / (end - start) : 0;
  }
  return out;
};

const encodeWav = (samples: Float32Array): Blob => {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(at + i, s.charCodeAt(i));
  };

  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM header length
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true); // bytes per second
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
};
