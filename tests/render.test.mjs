import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {chromium} from 'playwright';
import {render} from '../src/render.mjs';
import {ROOT} from '../src/files.mjs';
import {validateContent,resolveIcons} from '../src/content.mjs';
let dir,base,logo,portrait;
before(async()=>{
  dir=await mkdtemp(path.join(os.tmpdir(),'icon-card-test-'));base=JSON.parse(await readFile(path.join(ROOT,'examples/content.json'),'utf8'));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
  try{const page=await browser.newPage({viewport:{width:600,height:800}});await page.setContent('<body style="margin:0;background:#7dbcf3"><div style="width:250px;height:300px;background:#f5e2ce;border-radius:50%;margin:170px auto 0"></div>');portrait=path.join(dir,'portrait.png');await page.screenshot({path:portrait});await page.setViewportSize({width:300,height:180});await page.setContent('<body style="margin:0;background:white;color:#005fba;font:bold 50px sans-serif;padding:20px">TEST<br>ASSET</body>');logo=path.join(dir,'logo.png');await page.screenshot({path:logo});}finally{await browser.close();}
});
after(async()=>{await rm(dir,{recursive:true,force:true});});
async function input(data,name='input'){const f=path.join(dir,name+'.json');await writeFile(f,JSON.stringify(data));return f;}
test('四条：真实字体、完整文案、高清PNG和跨目录复现',async()=>{
  const original=await input(base);const output=path.join(dir,'four.png');
  const r=await render({input:original,output,logo,portrait});assert.equal(r.ok,true);assert.equal(r.exportAllowed,true);assert.equal(r.publishReady,false);assert.equal(r.contentIntegrity,true);assert.equal(r.errors.length,0);
  const png=await readFile(output);assert.equal(png.readUInt32BE(16),2160);assert.equal(png.readUInt32BE(20),2700);assert.ok(Object.values(r.actualFonts).flat().every(f=>f.isCustomFont));
  assert.equal(r.renderedTypography.title.size,72);assert.equal(r.renderedTypography.introduction.size,24);assert.equal(r.renderedTypography.pointHeading.size,32);assert.equal(r.layoutPreset.capacity.introductionLines,2);assert.equal(r.layoutPreset.regions.underline.x,133);
  const second=path.join(dir,'recreated.png');await render({input:path.join(r.bundle,'content.json'),logo:path.join(r.bundle,'logo.png'),output:second});assert.deepEqual(await readFile(second),png);
});
test('三条：统一标题、大号三行引导语与放大15%的小标题自动选用，能脱离源目录复现',async()=>{
  const data={...base,points:base.points.slice(0,3),introductionEmphasis:[],introduction:'先把这一次的文字确认。\n再准备相应的人物与图标。\n最后检查完整图面，保存可以复现的材料。'};
  const r=await render({input:await input(data,'three'),output:path.join(dir,'three.png'),logo,portrait});
  assert.equal(r.ok,true);assert.equal(r.icons.length,3);assert.equal(r.layoutPreset.pointCount,3);
  assert.equal(r.renderedTypography.title.size,64);assert.equal(r.renderedTypography.introduction.size,26);assert.equal(r.renderedTypography.introduction.weight,400);assert.equal(r.renderedTypography.pointHeading.size,36.8);assert.equal(r.renderedTypography.pointBody.size,21);
  const intro=r.metrics.find(m=>m.region==='引导语');assert.deepEqual(intro.box,{x:48,y:382,width:580,height:114,right:628,bottom:496});
  assert.equal(r.layoutPreset.capacity.introductionLines,3);assert.equal(r.layoutPreset.regions.underline.y,336);
  assert.equal(r.layoutPreset.rowHeight,148);assert.equal(r.layoutPreset.gap,24);assert.equal(r.metrics.filter(m=>/^知识点\d$/.test(m.region)).length,3);
  const saved=JSON.parse(await readFile(path.join(r.bundle,'content.json'),'utf8'));assert.equal(saved.introduction,data.introduction);
  const second=path.join(dir,'three-recreated.png');await render({input:path.join(r.bundle,'content.json'),logo:path.join(r.bundle,'logo.png'),output:second});assert.deepEqual(await readFile(second),await readFile(r.output));
});
test('三行引导语容量只应用于三要点，超限保留报告并拒绝正式导出',async()=>{
  const intro='第一行。\n第二行。\n第三行。';
  await assert.rejects(render({input:await input({...base,introduction:intro,introductionEmphasis:[]},'four-intro-overflow'),output:path.join(dir,'four-intro-overflow.png'),logo,portrait}),/引导语/);
  await assert.rejects(render({input:await input({...base,points:base.points.slice(0,3),introduction:intro+'\n第四行。',introductionEmphasis:[]},'three-intro-overflow'),output:path.join(dir,'three-intro-overflow.png'),logo,portrait}),/引导语/);
});
test('长正文失败，保留报告并且不覆盖旧PNG',async()=>{const output=path.join(dir,'protected.png');await writeFile(output,'previous-success');const data=structuredClone(base);data.points[0].body='这是一段很长的文字。'.repeat(70);await assert.rejects(render({input:await input(data,'long'),output,logo,portrait}),/排版检查失败/);assert.equal(await readFile(output,'utf8'),'previous-success');const report=JSON.parse(await readFile(path.join(dir,'protected.report.json'),'utf8'));assert.equal(report.exportAllowed,false);assert.ok(report.errors.some(e=>e.region.includes('知识点1')));});
test('长标题不静默缩字或截断',async()=>{await assert.rejects(render({input:await input({...base,title:'标题过长'.repeat(25),titleEmphasis:[]},'title-long'),output:path.join(dir,'title-long.png'),logo,portrait}),/主标题/);});
test('缺少肖像不能正式出图；诊断预览明确标识',async()=>{const i=await input(base,'missing');await assert.rejects(render({input:i,output:path.join(dir,'missing.png')}),/未提供人物肖像/);const r=await render({input:i,output:path.join(dir,'diagnostic.html'),preview:true,diagnostic:true});assert.equal(r.exportAllowed,false);assert.match(await readFile(r.preview,'utf8'),/工程预览 · 品牌资产未齐/);});
test('未知图标拒绝；未知语义明确回退',()=>{assert.throws(()=>resolveIcons([{iconId:'invented'}],{'general-info':{file:'g.svg'}}),/未知iconId/);const r=resolveIcons([{iconSemantic:'未登记概念'}],{'general-info':{file:'g.svg'}});assert.equal(r[0].id,'general-info');assert.match(r[0].reason,/未登记语义/);});
test('审核状态、强调短语和字段严格校验',()=>{assert.throws(()=>validateContent({...base,reviewStatus:'auto-approved'}),/reviewStatus/);assert.throws(()=>validateContent({...base,titleEmphasis:['不存在的短语']}),/原文/);assert.throws(()=>validateContent({...base,design:'replace'}),/未知文案字段/);});
test('HTML按原文显示，不执行脚本',async()=>{const data={...base,title:'<script>坏代码</script>',titleEmphasis:[]};const r=await render({input:await input(data,'literal'),output:path.join(dir,'literal.html'),logo,portrait,preview:true});assert.equal(r.contentIntegrity,true);const html=await readFile(r.preview,'utf8');assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>坏代码</script>'));});
test('输出不能覆盖原稿',async()=>{const i=await input(base,'overwrite');await assert.rejects(render({input:i,output:portrait,logo,portrait}),/不得覆盖输入/);});
test('正文手动换行按满栏自然排，使用与引导语相同的真实400字重',async()=>{
  const data=structuredClone(base);data.points[0].body='一段短文字。\n续接同一段。';
  const r=await render({input:await input(data,'natural-wrap'),output:path.join(dir,'natural-wrap.png'),logo,portrait});
  assert.equal(r.renderedTypography.pointBody.weight,400);assert.equal(r.renderedTypography.introduction.weight,400);
  assert.equal(r.renderedTypography.pointBody.whiteSpace,'normal');
  const m=r.metrics.find(m=>m.region==='知识点1正文');assert.ok(m.textBox.bottom-m.textBox.y<40,'短正文不能被手动换行分为两行');
  const saved=JSON.parse(await readFile(path.join(r.bundle,'content.json'),'utf8'));assert.equal(saved.points[0].body,data.points[0].body);
});
test('按条目提供的PNG图标/图集原文件随包保存，移除源图后可跨目录精确复现',async()=>{
  const atlas=path.join(dir,'generated-atlas.png');await writeFile(atlas,await readFile(portrait));
  const data=structuredClone(base);data.points=data.points.map(({iconId,...point},i)=>({...point,icon:{file:'generated-atlas.png',meaning:`通用工程要点${i+1}`,source:'synthetic browser fixture',viewBox:[i%2*300,Math.floor(i/2)*400,300,400]}}));
  const r=await render({input:await input(data,'generated-icons'),output:path.join(dir,'generated-icons.png'),logo,portrait});
  assert.ok(r.icons.every(i=>i.reason==='per-point-asset'&&i.sha256&&i.meaning&&i.source));
  assert.equal((await readdir(path.join(r.bundle,'icons'))).length,1,'同一图集只保存一份');
  const saved=JSON.parse(await readFile(path.join(r.bundle,'content.json'),'utf8'));assert.match(saved.points[0].icon.file,/^icons\/[a-f0-9]{64}\.png$/);
  assert.deepEqual(await readFile(path.join(r.bundle,saved.points[0].icon.file)),await readFile(atlas));
  await rm(atlas);
  const second=path.join(dir,'generated-icons-reproduced.png');await render({input:path.join(r.bundle,'content.json'),logo:path.join(r.bundle,'logo.png'),output:second});
  assert.deepEqual(await readFile(second),await readFile(r.output));
});
test('本期图标必须声明含义和来源，不接受歧义选择或远程文件',()=>{
  const data=structuredClone(base);delete data.points[0].iconId;data.points[0].icon={file:'icon.png',meaning:'本条语义',source:'image tool'};
  assert.equal(validateContent(data),data);
  assert.throws(()=>validateContent({...data,points:[{...data.points[0],iconId:'general-info'},...data.points.slice(1)]}),/不能.*混用/);
  assert.throws(()=>validateContent({...data,points:[{...data.points[0],icon:{file:'icon.png',source:'image tool'}},...data.points.slice(1)]}),/缺少meaning/);
  assert.throws(()=>validateContent({...data,points:[{...data.points[0],icon:{...data.points[0].icon,file:'https://example.com/icon.png'}},...data.points.slice(1)]}),/不能使用远程URL/);
});
test('图集裁切超出真实画布、损坏的PNG不能静默变成空图标',async()=>{
  const data=structuredClone(base);delete data.points[0].iconId;
  data.points[0].icon={file:portrait,meaning:'工程测试',source:'fixture',viewBox:[500,0,200,300]};
  await assert.rejects(render({input:await input(data,'bad-crop'),output:path.join(dir,'bad-crop.png'),logo,portrait}),/超出PNG画布/);
  const broken=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(broken);broken.writeUInt32BE(100,16);broken.writeUInt32BE(100,20);
  const file=path.join(dir,'broken-icon.png');await writeFile(file,broken);data.points[0].icon={file,meaning:'工程测试',source:'fixture'};
  await assert.rejects(render({input:await input(data,'broken-icon'),output:path.join(dir,'broken-icon-result.png'),logo,portrait}),/图标PNG解码失败/);
});
