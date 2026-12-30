import {pipeline,env} from "@huggingface/transformers";
import type {Cue} from "@/lib/businessSubtitles";

self.onmessage=async (event:MessageEvent<{mono:Float32Array;language:string}>)=>{
  try{
    env.allowLocalModels=false;
    env.useBrowserCache=true;
    if(env.backends.onnx.wasm)env.backends.onnx.wasm.numThreads=1;
    // Full ORT graph fusion fails on the quantized decoder's scale tensors.
    const {mono,language}=event.data;
    const transcribe=await pipeline("automatic-speech-recognition","onnx-community/whisper-tiny",{device:"wasm",dtype:"q8",session_options:{graphOptimizationLevel:"basic"}});
    const result=await transcribe(mono,{language,return_timestamps:true,chunk_length_s:25,stride_length_s:4,task:"transcribe"});
    const output=Array.isArray(result)?result[0]:result;
    const duration=mono.length/16000,cues:Cue[]=[];
    for(const part of output.chunks??[]){
      const text=part.text.trim();
      const start=Math.max(cues.at(-1)?.end??0,part.timestamp[0]??0);
      const end=Math.min(duration,part.timestamp[1]??duration);
      if(text&&end>start)cues.push({start,end,text});
    }
    if(!cues.length&&output.text.trim())cues.push({start:0,end:duration,text:output.text.trim()});
    self.postMessage(cues);
  }catch(e){console.warn("ASR",e instanceof Error?e.name:"error");self.postMessage([]);}
};
