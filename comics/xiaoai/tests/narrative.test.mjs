import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {MODULE,readJson} from '../content.mjs';
import {validateComposition,storyboardDigest,requireStoryboardConfirmation,verifyApprovalArtifact,compileNarrativePrompt,displayTextScript,displayTextMarkdown} from '../narrative.mjs';
import {renderComic} from '../render.mjs';

const layout=()=>readJson(path.join(MODULE,'config/layout.v0.2.json'));
function content(){return {columnId:'xiaoai-treatment-journey',schemaVersion:2,issue:99,title:'漫画组件工程测试',scriptVersion:'S1',boardVersion:'B1',artwork:{file:'art.png'},summary:'保持画面清楚\n文字服务叙事',confirmation:{status:'pending'},panels:Array.from({length:6},(_,i)=>({heading:`第${i+1}格故事`,scene:'同一人物在具体场景中表达一个观点',intent:'一个解释任务',blocks:i===0?[{id:'caption',kind:'caption',box:[20,70,450,50],role:'caption',runs:[{text:'关键条件'},{text:'需要保留',color:'purple'}]}]:i===1?[{id:'question',kind:'speech',box:[210,70,280,210],role:'speech',runs:[{text:'这是什么意思？'}]}]:i===3?[{id:'report',kind:'prop',box:[320,140,190,50],role:'prop',runs:[{text:'报告项目'}]}]:i===5?[{id:'decision',kind:'callout',box:[270,110,263,241],role:'callout',runs:[{text:'结合具体情况\n'},{text:'由医生判断',color:'green'}]}]:[]}))};}

test('文本脚本只列实际上画文字，保留空格子与准确断行',()=>{
 const c=content(),script=displayTextScript(c),markdown=displayTextMarkdown(c);
 assert.equal(script.panels[0].blocks[0].text,'关键条件需要保留');
 assert.deepEqual(script.panels[2].blocks,[]);
 assert.match(markdown,/\| 3 \| 第3格故事 \| 无 \|/);
 assert.match(markdown,/保持画面清楚<br \/>文字服务叙事/);
 assert.doesNotMatch(markdown,/同一人物在具体场景中表达一个观点/);
});

test('新版副标题必须紧贴本格主标题',async()=>{
 const c=content(),l=await readJson(path.join(MODULE,'config/layout.v0.4.json'));
 assert.throws(()=>validateComposition(c,l),/副标题须紧贴主标题下方/);
 c.panels[0].blocks[0].attachToHeading=true;
 c.artwork={file:'composed.png',sourceFile:'source.png',crops:Array.from({length:6},()=>({box:[0,0,520,410]}))};
 assert.equal(validateComposition(c,l),true);
});

test('漫画组件按画面选择，允许没有统一旁白和标签，区域与角色严格校验',async()=>{
 const c=content(),l=await layout();assert.equal(validateComposition(c,l),true);
 const p=compileNarrativePrompt(c,l,'storyboard');assert.equal(p.plan.length,6);assert.equal(p.stage,'storyboard');
 assert.equal(p.plan[2].textAreas.length,0);
 const bad=structuredClone(c);bad.panels[0].blocks[0].box[2]=999;assert.throws(()=>validateComposition(bad,l),/越界/);
 const font=structuredClone(c);font.panels[0].blocks[0].role='invented';assert.throws(()=>validateComposition(font,l),/字体角色/);
});
test('正式绘图与排版需确认当前稿，旧版本、空证据和改动后的示意文件均拒绝',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'xiaoai-gate-'));
 try{
  const c=content(),l=await layout();assert.throws(()=>compileNarrativePrompt(c,l,'final'),/明确确认/);
  const file=path.join(dir,'approved.png'),bytes=Buffer.from('synthetic approval artifact for test only');await writeFile(file,bytes);
  const hash=createHash('sha256').update(bytes).digest('hex');
  c.storyboardPreview={file:'approved.png',sha256:hash};
  c.confirmation={status:'confirmed',by:'user',evidence:'自动测试夹具：确认这一版',scriptVersion:'S1',boardVersion:'B1',digest:storyboardDigest(c,l),previewSha256:hash};
  assert.equal(requireStoryboardConfirmation(c,l),true);assert.equal(await verifyApprovalArtifact(c,l,dir),file);
  const edited=structuredClone(c);edited.panels[0].blocks[0].runs[0].text='已改变';assert.throws(()=>requireStoryboardConfirmation(edited,l),/确认已失效/);
  const brand=structuredClone(c);brand.panels[5].brandMarks=[{box:[10,100,40,15]}];assert.throws(()=>requireStoryboardConfirmation(brand,l),/确认已失效/);
  const changed=structuredClone(l);changed.typography.heading.size+=1;assert.throws(()=>requireStoryboardConfirmation(c,changed),/确认已失效/);
  const noEvidence=structuredClone(c);noEvidence.confirmation.evidence='';assert.throws(()=>requireStoryboardConfirmation(noEvidence,l),/明确确认/);
  await writeFile(file,'changed draft');await assert.rejects(verifyApprovalArtifact(c,l,dir),/文件已改变/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('真实浏览器渲染漫画组件，输出可复现，未确认及溢出不能覆盖PNG',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'xiaoai-narrative-'));
 try{
  const legacyConfig=path.join(MODULE,'config/layout.v0.3.json');
  const browser=await chromium.launch({headless:true});
  try{const page=await browser.newPage({viewport:{width:1080,height:1512}});await page.setContent('<body style="margin:0;background:#b8e4f6"></body>');await page.screenshot({path:path.join(dir,'art.png')});}finally{await browser.close();}
  const c=content(),input=path.join(dir,'content.json'),output=path.join(dir,'comic.png');c.panels[0].heading='短标题';c.panels[1].heading='更长的漫画标题';await writeFile(input,JSON.stringify(c));
  const r=await renderComic({input,output,configFile:legacyConfig,stage:'storyboard'});assert.equal(r.report.ok,true);assert.equal(r.report.publishReady,false);
  assert.ok(r.report.actualFonts.every(f=>f.isCustomFont||f.glyphCount===0));
  assert.ok(r.report.headingWidths[1].bandWidth>r.report.headingWidths[0].bandWidth);
  assert.equal(r.report.whiteLogo.sha256,'19e4fe62416493dac4591570039773b15240345f1f6a55ba16a73bda459000f9');
  const html=await readFile(r.preview,'utf8');assert.match(html,/viewBox="0 0 1086 490"/);assert.doesNotMatch(html,/filter id="logo-knockout"/);
  const before=await readFile(output);assert.equal(before.readUInt32BE(16),2160);assert.equal(before.readUInt32BE(20),3024);
  await assert.rejects(renderComic({input,output,configFile:legacyConfig,stage:'final'}),/明确确认/);assert.deepEqual(await readFile(output),before);
  const long=structuredClone(c);long.panels[0].blocks[0].runs=[{text:'过长文字'.repeat(100)}];await writeFile(input,JSON.stringify(long));
  await assert.rejects(renderComic({input,output,configFile:legacyConfig,stage:'storyboard'}),/文字溢出/);assert.deepEqual(await readFile(output),before);
  const longHeading=structuredClone(c);longHeading.panels[0].heading='很长的标题'.repeat(20);await writeFile(input,JSON.stringify(longHeading));
  await assert.rejects(renderComic({input,output,configFile:legacyConfig,stage:'storyboard'}),/标题过长/);assert.deepEqual(await readFile(output),before);
  const copied=path.join(dir,'copied');await cp(r.bundle,copied,{recursive:true});await rm(path.join(dir,'art.png'));
  const second=await renderComic({input:path.join(copied,'content.json'),configFile:path.join(copied,'layout.json'),output:path.join(dir,'again.png'),stage:'storyboard'});
  assert.equal(second.report.ok,true);assert.deepEqual(await readFile(second.output),before);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('新版固定斜切分格、标题贴合和仅ICON白标',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'xiaoai-diagonal-'));
 try{
  const browser=await chromium.launch({headless:true});
  try{const page=await browser.newPage({viewport:{width:1080,height:1512}});await page.setContent('<body style="margin:0;background:#b8e4f6"></body>');await page.screenshot({path:path.join(dir,'source.png')});}finally{await browser.close();}
  const c=content(), input=path.join(dir,'content.json'),output=path.join(dir,'comic.png');
  c.artwork={file:'composed.png',sourceFile:'source.png',crops:Array.from({length:6},()=>({box:[0,0,520,410]}))};
  c.panels[0].blocks[0].attachToHeading=true;
  await writeFile(input,JSON.stringify(c));
  const l=await readJson(path.join(MODULE,'config/layout.v0.4.json'));
  assert.deepEqual(compileNarrativePrompt(c,l).plan[0].textAreas[0].box,[20,61,450,50]);
  const r=await renderComic({input,output,stage:'storyboard'});
  assert.equal(r.report.ok,true);
  assert.equal(r.report.toolVersion,'xiaoai-0.4.1');
  assert.deepEqual(r.report.whiteLogo.viewBox,[0,0,1086,365]);
  const html=await readFile(r.preview,'utf8');assert.match(html,/viewBox="0 0 1086 365"/);
  const composed=await readFile(path.join(dir,'composed.png'));
  const checkBrowser=await chromium.launch({headless:true});
  try{
   const page=await checkBrowser.newPage();
   const sample=await page.evaluate(async ({url,top,bottom})=>{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return [[556,top],[565,top],[575,top],[526,bottom],[535,bottom],[545,bottom]].map(([x,y])=>[...ctx.getImageData(x,y,1,1).data].slice(0,3));},{url:'data:image/png;base64,'+composed.toString('base64'),top:l.panels[0].y+12,bottom:l.panels[0].y+l.panels[0].height-10});
   assert.ok(sample[0][0]<240 && sample[2][0]<240);
   assert.deepEqual(sample[1],[255,255,255]);
   assert.ok(sample[3][0]<240 && sample[5][0]<240);
   assert.deepEqual(sample[4],[255,255,255]);
   await page.setContent(html);
   const [headingBottom,captionTop]=await page.evaluate(()=>[document.querySelector('.frame .heading').getBoundingClientRect().bottom,document.querySelector('.frame .b-caption').getBoundingClientRect().top]);
   assert.equal(captionTop,headingBottom);
   assert.equal(await page.locator('.number').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 207, 0)');
   assert.equal(await page.locator('.masthead-bg').count(),1);
  }finally{await checkBrowser.close();}
  const tooLong=structuredClone(c);tooLong.title='放疗为什么需要安排这么多次以及每一次究竟有何不同？';await writeFile(input,JSON.stringify(tooLong));
  await assert.rejects(renderComic({input,output,stage:'storyboard'}),/主标题一行放不下，请调整标题文本/);
  const copied=path.join(dir,'copied');await cp(r.bundle,copied,{recursive:true});await rm(path.join(dir,'source.png'));
  const again=await renderComic({input:path.join(copied,'content.json'),configFile:path.join(copied,'layout.json'),output:path.join(dir,'again.png'),stage:'storyboard'});
  assert.equal(again.report.ok,true);
  assert.deepEqual(await readFile(again.output),await readFile(output));
 }finally{await rm(dir,{recursive:true,force:true});}
});
