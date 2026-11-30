import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {ROOT,imageFile} from './files.mjs';
import {resolveIcons} from './content.mjs';

// Generation is performed by GPT's image tool; the renderer consumes original PNGs.
export async function loadPointIcons(points,registry,inputDirectory){
  return Promise.all(points.map(async(point,index)=>{
    if(!point.icon){
      const icon=resolveIcons([point],registry)[0];
      return {...icon,svg:await readFile(path.join(ROOT,'assets/icons',icon.file),'utf8')};
    }
    const {file,meaning,source,viewBox}=point.icon;
    const asset=await imageFile(path.resolve(inputDirectory,file));
    if(asset.mime!=='image/png'||asset.bytes.length<33)throw Error(`知识点${index+1}本期图标须为PNG原文件`);
    const width=asset.bytes.readUInt32BE(16),height=asset.bytes.readUInt32BE(20);
    const box=viewBox??[0,0,width,height];
    if(!width||!height||box[0]+box[2]>width||box[1]+box[3]>height)throw Error(`知识点${index+1}图标viewBox超出PNG画布`);
    const bundleFile=`icons/${asset.sha256}.png`;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}"><image width="${width}" height="${height}" href="${asset.url}"/></svg>`;
    return {id:`per-point-${index+1}`,file,meaning,source,viewBox:box,sha256:asset.sha256,reason:'per-point-asset',bundleFile,asset,svg};
  }));
}
