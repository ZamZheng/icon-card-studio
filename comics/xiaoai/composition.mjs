import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {ROOT, esc, sha256, imageFile, checkDestination, atomicWrite} from '../../src/files.mjs';
import {MODULE, readJson} from './content.mjs';
import {comicFonts} from './fonts.mjs';
import {verifyCharacter} from './render.mjs';
import {validateComposition, storyboardDigest, verifyApprovalArtifact, blockText, displayTextMarkdown} from './narrative.mjs';
import {fixedPresentation,applyPresentation} from './presentation.mjs';
import {composeDiagonalArtwork} from './artwork.mjs';
import {resolvedBlockBox} from './narrative.mjs';

const rect = b => `left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${b[3]}px`;
const typography = r => `font-family:'${r.family}';font-size:${r.size}px;font-weight:${r.weight};font-style:${r.style || 'normal'};line-height:${r.lineHeight}`;
const css = `*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:'Noto Sans SC';font-synthesis:none;background:#e7ebef}#page{position:relative;overflow:hidden;background:#fff}.art{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}.frame{position:absolute;overflow:visible}.band{position:absolute;display:flex;align-items:center;color:#fff;background:var(--navy);clip-path:polygon(3% 0,100% 0,96% 100%,0 100%)}.masthead{padding:0 36px 0 57px;justify-content:center}.masthead.fixed-ribbon{padding:0;background:transparent;clip-path:none}.masthead-bg{position:absolute;inset:0;width:100%;height:100%;z-index:0}.masthead.fixed-ribbon .copy{width:calc(100% - 2 * var(--title-inset));white-space:nowrap;text-align:center}.heading{left:12px;top:1px;height:54px;gap:14px;padding-right:19px}.number{width:64px;align-self:stretch;flex:none;background:var(--yellow);color:#080808;display:flex;align-items:center;justify-content:center;clip-path:polygon(17% 0,100% 0,83% 100%,0 100%)}.heading-copy{flex:1;margin:0;transform:skewX(-6deg)}.masthead .copy{transform:skewX(-6deg)}.copy{display:block;white-space:pre-line;width:100%;margin:0;position:relative;z-index:2}.text-block{position:absolute;display:flex;align-items:center;justify-content:center;color:var(--black);isolation:isolate}.b-caption{padding:3px 11px 6px;background:var(--paper);border-bottom:4px solid var(--navy);clip-path:polygon(3% 0,100% 0,97% 100%,0 100%)}.b-caption.single-line .copy{white-space:nowrap}.b-speech{padding:21px 18px 31px}.balloon{position:absolute;inset:0;width:100%;height:100%;overflow:visible;z-index:0}.b-tag,.b-note{padding:2px 6px;border:2px solid #fff;border-radius:18px;background:var(--navy);color:white}.b-label{padding:4px 9px;border:2px solid #fff;border-radius:24px;background:var(--purple);color:white}.b-prop{padding:0 3px}.b-callout{padding:12px 14px;background:#fffdf8;clip-path:polygon(5% 0,100% 2%,97% 100%,0 96%)}.leader{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:3}.summary{position:absolute;display:flex;align-items:center;background:linear-gradient(100deg,#711083,#751c9c);color:white;clip-path:polygon(3% 0,97% 0,100% 50%,97% 100%,3% 100%,0 55%);padding:8px 26px 8px 246px}.summary .copy{text-align:center}.summary-logo{position:absolute;left:91px;top:27px;width:170px;height:57px;z-index:3}.signature{position:absolute;display:flex;align-items:center;justify-content:center;gap:13px;color:var(--navy);white-space:nowrap}.signature-mark{width:55px;height:59px;flex:none}.signature-words{white-space:nowrap}.shirt-logo{position:absolute;object-fit:contain;mix-blend-mode:multiply;z-index:4}`;

function speechShape(w, h) {
  return `<svg class="balloon" viewBox="0 0 ${w} ${h}"><path d="M${.16*w},${.08*h} C${.42*w},${-.04*h} ${.91*w},${-.01*h} ${.98*w},${.31*h} C${1.05*w},${.64*h} ${.8*w},${.88*h} ${.49*w},${.88*h} C${.34*w},${.9*h} ${.23*w},${.84*h} ${.15*w},${.77*h} L${-.08*w},${.91*h} L${.1*w},${.63*h} C${-.03*w},${.45*h} ${.01*w},${.2*h} ${.16*w},${.08*h} Z" fill="#fffdf8" stroke="#04274b" stroke-width="3"/></svg>`;
}
export async function renderNarrativeComic({input, output, configFile, previewOnly = false, stage = 'storyboard'}) {
  if (!['storyboard', 'final'].includes(stage)) throw Error('stage应为storyboard或final');
  const inputFile = path.resolve(input), c = await readJson(inputFile), directory = path.dirname(inputFile);
  const l = await readJson(configFile || path.join(MODULE, 'config/layout.v0.4.json'));
  validateComposition(c, l);
  const approvedPreview=stage==='final'?await verifyApprovalArtifact(c,l,directory):null;
  if (!c.artwork?.file) throw Error('示意也需要真实无字底图，不能输出空白占位漫画');
  const composed=l.artworkComposition?await composeDiagonalArtwork(c,l,directory):null;
  const art = await imageFile(path.resolve(directory, c.artwork.file));
  const characterVersion = await verifyCharacter();
  const logo = await imageFile(path.join(MODULE, 'character/assets/brand/icon-logo-original.jpg'));
  const presentation=await fixedPresentation(l);
  const signature = await readFile(path.join(ROOT, 'assets/brand/signature.svg'), 'utf8');
  const tracked = [], assets = [art.absolute, logo.absolute, inputFile,...(composed?[composed.sourcePath]:[]),...(presentation?[presentation.logo.absolute]:[]),...(approvedPreview?[approvedPreview]:[])];
  const field = (id, text, html = esc(text)) => {tracked.push({id, text}); return `<span class="copy" data-field="${id}">${html}</span>`;};
  const words = [c.title, c.summary || '', '向光而行 粉红伙伴社区', ...c.panels.flatMap(p => [p.heading, ...p.blocks.map(blockText)]), '123456'];
  const fonts = await comicFonts(l, words.join(''));
  const colors = Object.entries(l.colors).map(([k, v]) => `--${k}:${v}`).join(';');
  let html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>小爱漫画示意</title><style>${fonts.css}\n${css}</style><body><main id="page" style="width:${l.canvas.width}px;height:${l.canvas.height}px;${colors}"><img class="art" src="${art.url}" alt="无字漫画底图">`;
  const ribbon=l.header.ribbon||{slant:0,leftWidth:0,rightWidth:0}, fixedRibbon=!!l.presentation?.headerTitleSingleLine;
  const asym=ribbon?.accentStyle==='asymmetric';
  const leftAccent=asym
    ? `M${ribbon.slant+2} ${Math.round(l.header.height*.05)} L${ribbon.slant+ribbon.leftWidth+8} 0 L${ribbon.leftWidth+1} ${l.header.height} H0 L${Math.round(ribbon.slant*.55)} ${Math.round(l.header.height*.48)} Z`
    : `M${ribbon.slant} 0 H${ribbon.slant+ribbon.leftWidth} L${ribbon.leftWidth} ${l.header.height} H0 Z`;
  const rightAccent=asym
    ? `M${l.header.width-ribbon.rightWidth} 0 H${l.header.width} L${l.header.width-ribbon.slant} ${Math.round(l.header.height*.9)} L${l.header.width-ribbon.slant-ribbon.rightWidth*.68} ${l.header.height} L${l.header.width-ribbon.slant-ribbon.rightWidth+2} ${Math.round(l.header.height*.94)} Z`
    : `M${l.header.width-ribbon.rightWidth} 0 H${l.header.width} L${l.header.width-ribbon.slant} ${l.header.height} H${l.header.width-ribbon.slant-ribbon.rightWidth} Z`;
  const ribbonBg=fixedRibbon?`<svg class="masthead-bg" viewBox="0 0 ${l.header.width} ${l.header.height}" preserveAspectRatio="none" aria-hidden="true"><path d="M${ribbon.slant} 0 H${l.header.width} L${l.header.width-ribbon.slant} ${l.header.height} H0 Z" fill="${l.colors.navy}"/><path d="${leftAccent}" fill="${l.colors.yellow}"/><path d="${rightAccent}" fill="${l.colors.yellow}"/></svg>`:'';
  html += `<header class="band masthead${fixedRibbon?' fixed-ribbon':''}" style="${rect([l.header.x,l.header.y,l.header.width,l.header.height])};${typography(l.typography.title)};text-align:center;${fixedRibbon?`--title-inset:${ribbon.titleInset}px;`:''}">${ribbonBg}${field('main-title', c.title)}</header>`;
  if(!fixedRibbon) html += `<svg style="position:absolute;left:0;top:0;width:${l.canvas.width}px;height:100px;pointer-events:none" viewBox="0 0 ${l.canvas.width} 100"><path d="M18 87 L55 17 L110 10 L66 87Z M1034 10 L1072 10 L1030 80 L1007 87Z" fill="${l.colors.yellow}"/></svg>`;
  for (const [i, p] of c.panels.entries()) {
    const f = l.panels[i], inset = f.headingInset || 0;
    html += `<section class="frame" style="${rect([f.x,f.y,f.width,f.height])}"><header class="band heading" style="left:${12+inset}px;top:${l.presentation?.headingTop ?? 1}px;height:${l.presentation?.headingHeight ?? 54}px;width:${f.headingWidth-inset}px;${typography(l.typography.heading)}"><span class="number" style="${typography(l.typography.number)}">${i+1}</span><div class="heading-copy">${field(`heading-${i}`,p.heading)}</div></header>`;
    for (const b of p.blocks) {
      const [x,y,w,h] = resolvedBlockBox(b,l);
      if (b.leader) html += `<svg class="leader" viewBox="0 0 ${f.width} ${f.height}"><path d="M${x+Math.min(w/3,35)} ${y+h-2} L${b.leader.to[0]} ${b.leader.to[1]}" stroke="white" stroke-width="5"/><path d="M${x+Math.min(w/3,35)} ${y+h-2} L${b.leader.to[0]} ${b.leader.to[1]}" stroke="${l.colors.purple}" stroke-width="3"/><circle cx="${b.leader.to[0]}" cy="${b.leader.to[1]}" r="5" fill="${l.colors.blue}" stroke="white" stroke-width="1.5"/></svg>`;
      const fragments = b.runs.map(r => `<span style="${r.color ? `color:${l.colors[r.color]};` : ''}${r.weight ? `font-weight:${r.weight};` : ''}${r.role ? typography(l.typography[r.role]) : ''}">${esc(r.text)}</span>`).join('');
      html += `<div class="text-block b-${b.kind}${b.singleLine?' single-line':''}" style="${rect([x,y,w,h])};${typography(l.typography[b.role])};${b.fontSize?`font-size:${b.fontSize}px;`:''}text-align:${b.align||'center'};${b.fill?`background:${l.colors[b.fill]};`:''}${b.ink?`color:${l.colors[b.ink]};`:''}${b.rotate ? `transform:rotate(${b.rotate}deg);` : ''}">${b.kind==='speech'?speechShape(w,h):''}${field(`p${i+1}-${b.id}`,blockText(b),fragments)}</div>`;
    }
    for (const mark of p.brandMarks || []) html += `<img class="shirt-logo" src="${logo.url}" alt="ICON" style="${rect(mark.box)};transform:rotate(${mark.rotate||0}deg) skewX(${mark.skew||0}deg)">`;
    html += '</section>';
  }
  if (c.summary) {
    const s = l.summary;
    html += `<section class="summary" style="${rect([s.x,s.y,s.width,s.height])};${typography(l.typography.summary)}"><svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 ${s.width} ${s.height}"><path d="M0 ${s.height*.75} L0 0 L130 0Z" fill="${l.colors.yellow}"/><path d="M${s.width} ${s.height*.45} L${s.width} ${s.height} L${s.width-140} ${s.height}Z" fill="#00a77b"/></svg><svg class="summary-logo" viewBox="0 0 1094 366"><defs><filter id="logo-knockout" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -3 -3 -3 0 9"/><feComponentTransfer><feFuncA type="linear" slope="1.2" intercept="-0.12"/></feComponentTransfer></filter></defs><image href="${logo.url}" width="1094" height="366" filter="url(#logo-knockout)"/></svg>${field('summary',c.summary)}</section>`;
  }
  const s = l.signature;
  html += `<footer class="signature" style="${rect([s.x,s.y,s.width,s.height])};${typography(l.typography.signature)}"><span class="signature-mark">${signature}</span><span class="signature-words">向光而行 <span style="color:${l.colors.communityPink}">粉红伙伴</span>社区</span></footer></main></body></html>`;
  const target = await checkDestination(output, assets), stem = target.replace(/\.(png|html)$/i,'');
  const preview = stem+'.preview.html', reportFile=stem+'.report.json', textScriptFile=stem+'.text-script.md';
  for (const f of [preview,reportFile,textScriptFile]) await checkDestination(f,assets);
  const browser = await chromium.launch({headless:true}); let report,png;
  try {
    const page = await browser.newPage({viewport:{width:l.canvas.width,height:l.canvas.height},deviceScaleFactor:l.canvas.scale});
    await page.route('**/*',r=>r.abort()); await page.setContent(html,{waitUntil:'load'}); await page.evaluate(()=>document.fonts.ready);
    const headingWidths=await applyPresentation(page,l,presentation);
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode()));});
    await atomicWrite(preview,await page.content());
    const checked = await page.evaluate(expected=>{
      const errors=[];
      for(const {id,text} of expected){const e=document.querySelector(`[data-field="${id}"]`);if(!e||e.textContent!==text){errors.push('文字不一致：'+id);continue;}const range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect(), p=(e.closest('.text-block,.band,.summary')||e.parentElement).getBoundingClientRect();if(r.left<p.left-2||r.right>p.right+2||r.top<p.top-2||r.bottom>p.bottom+2)errors.push('文字溢出：'+id);}
      for(const e of document.images)if(!e.complete||!e.naturalWidth)errors.push('图像解码失败');
      const a=document.querySelector('.art'); return {errors,artWidth:a.naturalWidth,artHeight:a.naturalHeight};
    },tracked);
    const expectedRatio=l.canvas.width/l.canvas.height, actualRatio=checked.artWidth/checked.artHeight;
    if(Math.abs(actualRatio/expectedRatio-1)>0.02)checked.errors.push('底图比例与版式不符，请校准后再合成');
    const cdp=await page.context().newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    const doc=await cdp.send('DOM.getDocument');const nodes=await cdp.send('DOM.querySelectorAll',{nodeId:doc.root.nodeId,selector:'[data-field],.signature-words,.number'});const actualFonts=[];
    for(const nodeId of nodes.nodeIds)actualFonts.push(...(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts);
    if(actualFonts.some(f=>f.glyphCount>0&&!f.isCustomFont))checked.errors.push('检测到系统字体回退');
    report={ok:checked.errors.length===0,exportAllowed:checked.errors.length===0,stage,toolVersion:'xiaoai-0.2.0',columnId:c.columnId,layoutVersion:l.version,fontProfile:l.fontProfile,scriptVersion:c.scriptVersion,boardVersion:c.boardVersion,storyboardDigest:storyboardDigest(c,l),characterVersion,visualApproval:'pending',medicalReview:c.medicalReview||'pending_review',publishReady:false,contentIntegrity:!checked.errors.some(x=>x.startsWith('文字不一致')),errors:checked.errors,dimensions:{width:l.canvas.width*l.canvas.scale,height:l.canvas.height*l.canvas.scale},actualFonts:[...new Map(actualFonts.map(f=>[f.postScriptName,f])).values()],artworkSha256:art.sha256,requestedTypography:l.typography};
    report.toolVersion=l.artworkComposition?'xiaoai-0.4.1':'xiaoai-0.3.0';report.headingWidths=headingWidths;
    report.displayTextSha256=sha256(Buffer.from(displayTextMarkdown(c)));
    if(l.artworkComposition)report.artworkComposition=l.artworkComposition;
    report.storyboardApproval=stage==='final'?'confirmed':'pending';
    if(presentation)report.whiteLogo={version:presentation.brand.version,sha256:presentation.logo.sha256,viewBox:presentation.brand.whiteLogo.viewBox};
    if(report.ok&&!previewOnly)png=await page.locator('#page').screenshot({type:'png'});
    if(png && stage==='storyboard') report.previewSha256=sha256(png);
  } finally {await browser.close();}
  await atomicWrite(reportFile,JSON.stringify(report,null,2)+'\n');
  if(!report.ok)throw Error('漫画排版未通过：'+report.errors.join('；')+'。PNG未覆盖。');
  await atomicWrite(textScriptFile,displayTextMarkdown(c));
  if(png)await atomicWrite(target,png);
  const bundle=stem+'.bundle';await mkdir(path.join(bundle,'assets'),{recursive:true});
  const artName=art.sha256+path.extname(art.absolute).toLowerCase();await copyFile(art.absolute,path.join(bundle,'assets',artName));
  const archived=structuredClone(c);archived.artwork.file='./assets/'+artName;
  if(composed){const source=await imageFile(composed.sourcePath);const name=source.sha256+path.extname(source.absolute).toLowerCase();await copyFile(source.absolute,path.join(bundle,'assets',name));archived.artwork.sourceFile='./assets/'+name;}
  if(png && stage==='storyboard') archived.storyboardPreview={file:'comic.png',sha256:sha256(png)};
  if(approvedPreview){await copyFile(approvedPreview,path.join(bundle,'approved-storyboard.png'));archived.storyboardPreview.file='./approved-storyboard.png';}
  await writeFile(path.join(bundle,'content.json'),JSON.stringify(archived,null,2)+'\n');await writeFile(path.join(bundle,'layout.json'),JSON.stringify(l,null,2)+'\n');
  await copyFile(reportFile,path.join(bundle,'report.json'));await copyFile(preview,path.join(bundle,'preview.html'));await copyFile(textScriptFile,path.join(bundle,'text-script.md'));if(png)await copyFile(target,path.join(bundle,'comic.png'));
  return {output:png?target:null,preview,reportFile,textScriptFile,bundle,report};
}
