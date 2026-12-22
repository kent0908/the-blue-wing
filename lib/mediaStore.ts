/**
 * Generated images/videos come back from SIRAYA either as an inline base64
 * data URL, or as a signed URL pointing at the upstream provider's own
 * storage (Volces TOS for Seedance/Seedream) — those signed URLs expire
 * (observed: `X-Tos-Expires=86400`, i.e. 24h). Recording that URL directly
 * into `generations.url` meant every result silently turned into a broken
 * image/video once its signed URL expired — permanently, since there's no
 * way to re-fetch an already-expired link. This re-hosts the bytes to our
 * own Vercel Blob storage right after generation so 生成紀錄 stays valid
 * indefinitely, the same way user-uploaded assets already do.
 *
 * Private, streamed through our own /api/media/[...path] proxy (this
 * project's Blob store is configured private-only — `access:"public"` is
 * rejected outright, verified empirically via a throwaway debug route:
 * "Cannot use public access on a private store"). Ownership is encoded
 * directly in the pathname (`generations/<userId>/...`) so the proxy route
 * can authorize by prefix-matching the caller's own id, no DB lookup needed.
 * Never throws — a persistence failure just falls back to the original
 * (possibly-expiring) URL rather than losing the result.
 */
import { put } from "@vercel/blob";
import { blobConfigured } from "./assets";

/** A provider-only stream cannot be delivered by exposing a private upstream URL. */
export async function storeStudioVideo(response: Response, userId: number) {
  if (!response.ok || !response.body || !/^video\/mp4(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    return null;
  }
  const blob = await put(`generations/${userId}/video-${Date.now()}.mp4`, response.body, {
    access: "private", multipart: true, contentType: "video/mp4", addRandomSuffix: true,
  });
  return `/api/media/${blob.pathname}`;
}

const DATA_URL_RE = /^data:([^;,]+)(?:;charset=[^;,]+)?;base64,([\s\S]+)$/;

export async function persistGeneratedMedia(
  sourceUrl: string,
  opts: { userId: number; kind: "image" | "video"; /** store under generations/<pathPrefix>/ instead of the user's own folder (官方 assets) */ pathPrefix?: string; imageDimensions?:(width:number,height:number)=>void }
): Promise<string> {
  if (!blobConfigured()) return sourceUrl;

  try {
    let body: Buffer | ReadableStream<Uint8Array>;
    let contentType: string;

    const dataMatch = sourceUrl.match(DATA_URL_RE);
    if (dataMatch) {
      contentType = dataMatch[1];
      body = Buffer.from(dataMatch[2], "base64");
    } else {
      const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok || !res.body) {
        await res.body?.cancel();
        return sourceUrl;
      }
      contentType = res.headers.get("content-type") || (opts.kind === "video" ? "video/mp4" : "image/png");
      // Backpressure lets Blob consume progressively instead of buffering the whole movie.
      body = res.body;
    }

    if(opts.imageDimensions && opts.kind==="image"){
      const header:Buffer[]=[];let length=0;
      const observe=async(bytes:Buffer)=>{try{const {default:sharp}=await import("sharp");const m=await sharp(bytes).metadata();if(m.width&&m.height)opts.imageDimensions?.(m.width,m.height);}catch{/* Keep the price pending if dimensions are unavailable. */}};
      if(Buffer.isBuffer(body))await observe(body.subarray(0,262144));
      else body=body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({transform(chunk,controller){if(length<262144){const b=Buffer.from(chunk.subarray(0,262144-length));header.push(b);length+=b.length;}controller.enqueue(chunk);},async flush(){await observe(Buffer.concat(header));}}));
    }
    const ext = contentType.split("/")[1]?.split(";")[0] || (opts.kind === "video" ? "mp4" : "png");
    const blob = await put(`generations/${opts.pathPrefix ?? String(opts.userId)}/${opts.kind}-${Date.now()}.${ext}`, body, {
      access: "private",
      multipart: !dataMatch,
      contentType,
      addRandomSuffix: true,
    });
    return `/api/media/${blob.pathname}`;
  } catch (err) {
    console.error("persistGeneratedMedia failed, keeping original URL:", err);
    return sourceUrl;
  }
}
