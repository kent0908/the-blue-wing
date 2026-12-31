import { BlobSource, Input, MP3, MP4, QTFF, WAVE } from "mediabunny";
import { WAN3_MAX_REFERENCE_SECONDS } from "./businessWan3";

/** Used in the browser and again on the original private Blob before submission. */
export async function inspectWanReferenceVideo(blob: Blob): Promise<number> {
  const input = new Input({ source: new BlobSource(blob), formats: [MP4, QTFF] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("wan_video_invalid");
    const [width, height, duration, stats] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(),
      input.computeDuration(undefined, { skipLiveWait: true }),
      track.computePacketStats(120, { skipLiveWait: true }),
    ]);
    if (!Number.isFinite(duration) || duration < 1 || duration > WAN3_MAX_REFERENCE_SECONDS ||
        Math.min(width, height) < 240 || Math.max(width, height) > 4096 ||
        Math.max(width, height) / Math.min(width, height) > 8 || !(stats.averagePacketRate >= 16)) {
      throw new Error("wan_video_invalid");
    }
    return duration;
  } finally {
    input.dispose();
  }
}

/** Use the bytes, never the name or the browser's MIME hint. Shared by preflight and private storage verification. */
export async function inspectUploadAudio(blob: Blob, limited = false) {
  const input = new Input({ source: new BlobSource(blob), formats: [MP3, WAVE] });
  try {
    const format = await input.getFormat();
    const track = await input.getPrimaryAudioTrack();
    const mp3 = format === MP3;
    if (!track || (!mp3 && format !== WAVE) || !(await track.getCodec())) throw new Error("audio_format_invalid");
    const duration = await input.computeDuration([track], { skipLiveWait: true });
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("audio_format_invalid");
    // Raw MP3 packet timelines include encoder delay and padding. Bound the allowance
    // to two MPEG audio frames (at most 75 ms), only at the upper limit.
    const rate = await track.getSampleRate();
    const padding = mp3 && rate > 0 ? Math.min(.075, (rate > 24000 ? 2304 : 1152) / rate) : 0;
    if (limited && (duration < 1 || duration > WAN3_MAX_REFERENCE_SECONDS + padding + 1e-9))
      throw new Error("wan_audio_invalid");
    return { type: mp3 ? "audio/mpeg" : "audio/wav", duration: limited ? Math.min(duration, WAN3_MAX_REFERENCE_SECONDS) : duration };
  } catch (error) {
    if (error instanceof Error && error.message === "wan_audio_invalid") throw error;
    throw new Error("audio_format_invalid");
  } finally {
    input.dispose();
  }
}

export function audioFilename(name: string, type: string) {
  const stem = name.replace(/\.[^.]+$/, "").trim() || "audio";
  return stem.slice(0, 116) + (type === "audio/mpeg" ? ".mp3" : ".wav");
}
