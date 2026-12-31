import type { BusinessSeedanceCapability, BusinessSeedanceMode } from "@/lib/businessSeedance";
import type { BusinessDedicatedVideoCapability } from "@/lib/businessDedicatedVideo";
import type { BusinessZImageCapability } from "@/lib/businessZImage";
export type BusinessStatus = "pending" | "approved" | "rejected" | "suspended";
export interface BusinessAccount { id: string; userId: number; companyName: string; useCase: string; status: BusinessStatus; reviewNote: string | null; createdAt: string; updatedAt: string; email?: string }
export interface BusinessAccess { account: BusinessAccount | null; keyConfigured: boolean; encryptionReady: boolean; adultVerified: boolean }
export interface BusinessCredential { id: string; label: string; last4: string; updatedAt: string }
export type BusinessKind = "image" | "video" | "text";
export interface BusinessModel { id: string; displayName: string; modality: BusinessKind; nsfw: boolean; sizes?: string[]; resolutions?: string[]; minSeconds?: number; maxSeconds?: number; supportsReferences: boolean; aspectRatios?: string[]; supportsAudio?: boolean; defaultSeconds?: number; secondsOptions?: number[]; nativeAudioOnly?: boolean; nativeAudioResolutions?: string[]; promptMaxChars?: number; maxReferenceImages?: number; seedance?: BusinessSeedanceCapability }
export interface BusinessGeneration { problemReferences?: {position:number; key:string; type:"image"|"video"|"audio"}[]; id: string; clientRequestId?: string; kind: BusinessKind; model: string; prompt: string; status: "submitting" | "processing" | "completed" | "failed" | "unknown"; nsfw: boolean; images?: { url: string }[]; videoUrl?: string; text?: string; errorCode?: string; createdAt: string; providerRequestId?: string | null; providerHttpStatus?: number | null; submittedAt?: string | null; completedAt?: string | null; durationMs?: number | null; providerCost?: string | null; providerCurrency?: string | null; billingStatus?: "pending" | "matched" | "unavailable"; billingCheckedAt?: string | null; providerBillingOutcome?: string | null; providerDurationMs?: number | null; billingEligibility?: "ready" | "already_matched" | "generation_pending" | "missing_request" | "incomplete_request" }
export interface BusinessGeneration { canRecheck?: boolean; providerTaskId?: string }
export interface BusinessUnavailableModel { id: string; displayName: string; category: "image" | "video" | "text" | "audio" | "embedding" | "avatar" | "tool" | "unknown"; nsfw?: boolean; reason: "dedicated_tool" | "adapter_pending" | "retired" | "unsupported_model" }
export interface BusinessAsset { id: number; name: string; src: string; contentType?: string; size?: number }
export interface BusinessProviderAsset { id: string; name: string; type: "image" | "video" | "audio"; status: string }
export interface BusinessImageControl { key: "quality" | "seed" | "negative_prompt"; kind: "select" | "number" | "text"; options?: string[]; min?: number; max?: number }
export interface BusinessModel { imageControls?: BusinessImageControl[]; maxImageCount?: number; dedicatedVideo?: BusinessDedicatedVideoCapability; zImage?: BusinessZImageCapability }
export interface BusinessProviderAsset { uploadId?: string; storageReady?: boolean; registeredAssetId?: string }
export interface BusinessEditorPrompt { prompt: string; mentions: Record<string, string> }
export interface BusinessReuseSetup {
  parameters: Record<string, string | number | boolean>;
  editor?: BusinessEditorPrompt;
  references: ({ key: string; source: "local"; id: number; asset?: BusinessAsset } | { key: string; source: "upload" | "provider"; asset: BusinessProviderAsset } | { key: string; source: "generated"; id: string })[];
  missingReferences: number;
}
export interface BusinessSubmission { clientRequestId: string; kind: BusinessKind; editor?: BusinessEditorPrompt; parameters: { model: string; prompt: string; size?: string; n?: number; businessAssetIds?: string[]; referenceGenerationIds?: string[]; businessVideoIds?: string[]; businessAudioIds?: string[]; personalVideoIds?: number[]; quality?: string; negative_prompt?: string; seconds?: number; resolution?: string; aspect_ratio?: string; generate_audio?: boolean; prompt_extend?: boolean; watermark?: boolean; max_tokens?: number; assetIds?: number[]; mode?: BusinessSeedanceMode; providerAssets?: { id: string; type: "image" | "video" | "audio" }[]; referenceOrder?: string[]; output_format?: "mp4" | "mov"; seed?: number } }
