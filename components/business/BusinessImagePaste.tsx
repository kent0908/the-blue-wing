"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useLocale} from "@/lib/i18n/client";
import {pasteLabels} from "@/lib/i18n/businessPaste";
import {pasteImage,uploadOriginal} from "@/lib/businessPasteImage";
import type {PastedImage} from "@/lib/businessPasteImage";
import styles from "./BusinessImagePaste.module.css";

type Props={
  canvas?:boolean;register?:boolean;disabled:boolean;capacity:number;
  onBusy:(value:boolean)=>void;
  onImage:(item:PastedImage,at?:{x:number;y:number})=>boolean;
};
export default function BusinessImagePaste(props:Props){
  const t=pasteLabels[useLocale()];
  const root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const controller=useRef<AbortController|null>(null);
  const current=useRef(props);
  const [status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  useLayoutEffect(()=>{current.current=props});
  async function accept(files:File[],at?:{x:number;y:number}){
    const options=current.current;
    if(!files.length||controller.current||options.disabled)return;
    if(files.length>Math.min(12,options.capacity)){setStatus(t.limit);return;}
    const c=new AbortController();controller.current=c;
    setBusy(true);options.onBusy(true);
    let completed=0,stage="decode";
    try{
      for(const file of files){
        stage="decode";setStatus(t.upload+" "+(completed+1)+" / "+files.length);
        const converted=await pasteImage(file);
        c.signal.throwIfAborted();
        stage="upload";
        if(options.register)setStatus(t.register+" "+(completed+1)+" / "+files.length);
        const item=await uploadOriginal(converted,AbortSignal.any([c.signal,AbortSignal.timeout(150000)]),options.register);
        c.signal.throwIfAborted();
        if(current.current.disabled||!current.current.onImage(item,at)){setStatus(t.stored);return;}
        completed++;
        // Commit new selection and model capacity before processing the next file.
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(!c.signal.aborted)setStatus((options.register?t.registered:t.done)+" · "+completed);
    }catch(err){
      const reason=err instanceof Error?err.message:"";
      if(!c.signal.aborted)setStatus((completed?t.done+" · "+completed+" / "+files.length+"　":"")+(stage==="decode"?t.bad:reason==="pending"?t.pending:reason==="registration"?t.failed:t.error));
    }finally{
      if(controller.current===c){controller.current=null;setBusy(false);options.onBusy(false);}
    }
  }
  const receive=useRef(accept);
  useLayoutEffect(()=>{receive.current=accept});
  useEffect(()=>{
    const area=root.current?.closest(props.canvas?"[data-workflow-workspace]":"form");
    if(!area)return;
    function paste(e:ClipboardEvent){
      if(e.defaultPrevented||document.querySelector("dialog[open]")||current.current.disabled)return;
      const target=e.target;
      if(target instanceof Element&&target!==document.body&&target!==document.documentElement&&!area?.contains(target))return;
      if(target instanceof Element&&target.closest("input,select,[contenteditable=true]"))return;
      const images=Array.from(e.clipboardData?.files??[]).filter(f=>f.type.startsWith("image/"));
      if(images.length){e.preventDefault();void receive.current(images);}
    }
    function drag(e:Event){
      if(!(e instanceof DragEvent)||!e.dataTransfer?.types.includes("Files")||document.querySelector("dialog[open]"))return;
      e.preventDefault();
      if(e.type==="drop")void receive.current(Array.from(e.dataTransfer.files),{x:e.clientX,y:e.clientY});
    }
    document.addEventListener("paste",paste);
    area.addEventListener("dragover",drag);area.addEventListener("drop",drag);
    return ()=>{
      if(controller.current){controller.current.abort();controller.current=null;current.current.onBusy(false);}
      document.removeEventListener("paste",paste);
      area.removeEventListener("dragover",drag);area.removeEventListener("drop",drag);
    };
  },[props.canvas]);
  async function read(){
    if(!navigator.clipboard?.read){input.current?.click();return;}
    try{
      const files:File[]=[];
      for(const item of await navigator.clipboard.read()){
        const mime=item.types.find(type=>["image/png","image/jpeg","image/webp"].includes(type));
        if(mime)files.push(new File([await item.getType(mime)],"image",{type:mime}));
      }
      if(!root.current)return;
      if(!files.length)setStatus(t.denied);else await accept(files);
    }catch{if(root.current)setStatus(t.denied);}
  }
  return <div ref={root} className={styles.tools} data-paste-images="">
    <input ref={input} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/avif,image/bmp" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void accept(files)}}/>
    <button type="button" disabled={busy||props.disabled} onClick={()=>void read()} aria-keyshortcuts="Control+V Meta+V">{t.paste}</button>
    <button type="button" disabled={busy||props.disabled} onClick={()=>input.current?.click()}>{t.pick}</button>
    <small role="status" data-progress={!!status}>{status||(props.register?t.seedance:t.hint)}</small>
  </div>;
}
