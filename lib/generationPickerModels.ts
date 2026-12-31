/** The general composer supports images, videos and chat completions.
 * Keep embedding/ASR/TTS models in vendor/admin catalogues and dedicated
 * integrations, rather than offering them as chat-completion models.
 */
import { getKlingVideoModel } from "./klingVideo";
import { getMiniMaxVideoModel } from "./minimaxVideo";
import { studioVideo } from "./studioVideo";
export function isRetiredGenerationModel(id: string): boolean {
  return /(?:^|[-_. ])happy[-_ ]?horse(?:[-_. ]|\d|$)/i.test(id);
}
export function isGenerationPickerModel(id: string): boolean {
  if (isRetiredGenerationModel(id)) return false;
  if (studioVideo(id) || /^kling-image-4\.0(?:-long)?$/.test(id)) return true;
  // Keep unreviewed aliases out of the generic fallback.
  if (/^(?:(?:nsfw|siraya)-)*(?:magi-2|seedance-2\.6(?:-flash)?|happywan(?:-prime)?)$/i.test(id)) return false;
  if (/(?:^|-)spicy(?:-|$)|^gemini-omni(?:-|$)|^wan3\.0-video(?:-prime)?-pro$/i.test(id)) return false;
  if (/^(?:(?:NSFW|SIRAYA)-)*kling(?:-|$)/i.test(id)) return !!getKlingVideoModel(id);
  if (/^(?:(?:NSFW|SIRAYA)-)*minimax-h3(?:-|$)/i.test(id)) return !!getMiniMaxVideoModel(id);
  return !/(?:^|[-_/])(?:embedding|asr|tts)(?:$|[-_/])/i.test(id);
}
