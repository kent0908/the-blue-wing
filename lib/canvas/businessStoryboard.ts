import { compilePlan, type PlannerCatalog } from "./workflowAgent";
import type { BusinessGeneration, BusinessModel, BusinessSubmission } from "../../components/business/types";

export type CastPortrait = {uploadId:string;name:string};
export type Shot = { scene: string; camera: string; seconds: number; useCast?:boolean };
export const MAX_SHOTS = 8;

export function splitScenes(text: string) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function storyboard(name: string, look: string, shots: Shot[], image: string, video: string, ratio: string, catalog: PlannerCatalog, cast?:CastPortrait) {
  if (!shots.length || shots.length > MAX_SHOTS || !image || !video) throw Error("invalid");
  const steps = shots.flatMap(({scene,camera,seconds},i) => {
    if (!scene.trim() || !camera.trim() || scene.length > 600) throw Error("invalid");
    const prompt = [look.trim(), scene.trim()].filter(Boolean).join("\n");
    return [
      {kind:"image", prompt, model:image, ratio},
      {kind:"video", prompt:prompt+"\n"+camera.trim(), model:video, ratio, seconds, from:2*i+1}
    ];
  });
  const draft=compilePlan(JSON.stringify({name,steps}),catalog,true);
  if(cast){
    const {nodes,edges}=draft.graph;
    let index=0;
    if(shots.every(s=>s.useCast===false)) throw Error("invalid");
    for(const node of nodes){
      node.x+=380;
      if(node.type==="image"&&shots[index++].useCast!==false)edges.push({id:"cast"+node.id,fromNode:"cast",fromPort:"out",toNode:node.id,toPort:"image"});
    }
    nodes.unshift({id:"cast",type:"loadImage",x:64,y:72,width:286,data:{items:[],businessItems:[{
      uploadId:cast.uploadId,name:cast.name,src:"/api/business/provider-assets/uploads/"+cast.uploadId+"/preview"
    }]}});
  }
  return draft;
}

export function frameParameters(model:BusinessModel, id:string, motion:string, seconds:number, resolution:string, sound:boolean):BusinessSubmission["parameters"] {
  return {
    model:model.id,mode:"image-to-video",prompt:motion.trim(),seconds,resolution,
    aspect_ratio:model.aspectRatios?.includes("adaptive")?"adaptive":"16:9",
    referenceGenerationIds:[id],referenceOrder:["generated:"+id],
    ...(model.supportsAudio?{generate_audio:!!model.nativeAudioOnly||sound}:{})
  };
}

// The existing server resolver accepts only the first still of a private business output.
// It re-checks ownership, key, currently stored bytes and the target model on submission.
export function eligibleStills(jobs: BusinessGeneration[], model: BusinessModel) {
  const mimes = model.dedicatedVideo?.referenceImageRules?.mimeTypes;
  return jobs.filter(job => {
    const url=job.images?.[0]?.url;
    if (job.kind!=="image" || job.status!=="completed" || job.nsfw || !url?.startsWith("/api/business/media/")) return false;
    const [scope,file] = url.split("/").slice(-2);
    if(scope!=="standard" || !file.startsWith(job.id+"-") || !/\.(jpg|png|webp)$/.test(file)) return false;
    return !mimes || mimes.includes(file.endsWith(".jpg")?"image/jpeg":file.endsWith(".png")?"image/png":"image/webp");
  });
}
