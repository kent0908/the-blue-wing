export type Cue={start:number;end:number;text:string};
const ms=(seconds:number)=>Math.round(seconds*1000);
export function validCues(cues:Cue[],duration=Infinity) {
  return cues.length>0&&cues.every(({start,end,text},i)=>Number.isFinite(start)&&Number.isFinite(end)&&
    start>=0&&ms(end)>ms(start)&&ms(end)<=ms(duration)&&end<360000&&(!i||ms(start)>=ms(cues[i-1].end))&&
    text.trim()&&!/\n\s*\n/.test(text.trim()));
}
function timestamp(seconds:number){
  const t=ms(seconds),pad=(n:number)=>String(Math.floor(n)).padStart(2,"0");
  return pad(t/3600000)+":"+pad(t/60000%60)+":"+pad(t/1000%60)+","+String(t%1000).padStart(3,"0");
}
export function toSrt(cues:Cue[]){
  if(!validCues(cues))throw Error("invalid cues");
  return cues.map(({start,end,text},i)=>[i+1,timestamp(start)+" --> "+timestamp(end),text.trim()].join("\n")).join("\n\n")+"\n";
}
function readTime(value:string){
  const parts=/^(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value.trim());
  if(!parts)throw Error("invalid time");
  return +parts[1]*3600 + +parts[2]*60 + +parts[3] + +parts[4]/1000;
}
export function parseSrt(s:string):Cue[]{
  const blocks=s.trim().replace(/\r/g,"").split(/\n[ \t]*\n+/);
  if(blocks.length>2000)throw Error("too many cues");
  return blocks.map(block=>{
    const lines=block.split("\n");
    if(/^\d+$/.test(lines[0].trim()))lines.shift();
    const pair=lines.shift()?.split("-->");
    if(pair?.length!==2||!lines.length)throw Error("invalid subtitle");
    return {start:readTime(pair[0]),end:readTime(pair[1]),text:lines.join("\n")};
  });
}
