import type {BusinessModel} from "@/components/business/types";
import type {Locale} from "../i18n/locale";
import {appCopy} from "../i18n/businessApps";
import {toolsCopy} from "../i18n/businessTools";
import type {CanvasEditorRuntime} from "./runtime";

export function appNodes(locale:Locale,models:BusinessModel[]){
  const t=toolsCopy[locale],a=appCopy[locale];
  const result:NonNullable<CanvasEditorRuntime["appNodes"]>=[];
  for(const type of ["text","image","video"] as const){
    const templates=type==="text"?t.textSkills:type==="image"?t.imageSkills:[...t.videoSkills,[a.firstLast,a.transition]];
    templates.forEach(([name,prompt],i)=>{
      const id=i===3?"transition":type+i;
      const slots=type==="text"||id==="image2"?0:id==="transition"?2:1;
      const mode=slots===2?"first-last-frame":"image-to-video";
      const model=models.find(m=>m.modality===type&&!m.nsfw&&(!slots||m.supportsReferences)&&
        (type!=="video"||m.seedance?.modes.includes(mode)));
      result.push({id,type,name,hint:[a[type],slots?type==="image"?(i?a.cast:a.product):a.first+(slots===2?" + "+a.end:""):type==="text"?a.story:a.scene].join(" · "),
        data:{studioApp:id,title:name,prompt,model:model?.id??"",
          ...(type==="text"?{text:""}:type==="image"?{size:model?.sizes?.[0]??""}:{
            mode,seconds:model?.defaultSeconds||5,resolution:model?.nativeAudioResolutions?.[0]??model?.resolutions?.[0]??"",
            aspect_ratio:model?.aspectRatios?.includes("adaptive")?"adaptive":model?.aspectRatios?.[0]??"16:9",
            generate_audio:!!model?.nativeAudioOnly
          })}});
    });
  }
  return result;
}
