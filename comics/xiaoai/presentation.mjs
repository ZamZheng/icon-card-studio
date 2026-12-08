import path from 'node:path';
import {imageFile} from '../../src/files.mjs';
import {MODULE, readJson} from './content.mjs';

export const PROFILE='xiaoai-approved-b4';
export const DIAGONAL_PROFILE='xiaoai-diagonal-v0.4';
export async function fixedPresentation(layout) {
  if (!layout.presentation) return null;
  if (![PROFILE,DIAGONAL_PROFILE].includes(layout.presentation.profile)) throw Error('未知的漫画呈现配置');
  const brandFile=layout.presentation.profile===DIAGONAL_PROFILE?'config/brand.v2.json':'config/brand.v1.json';
  const brand=await readJson(path.join(MODULE,brandFile));
  const logo=await imageFile(path.join(MODULE,brand.whiteLogo.file));
  if(logo.sha256!==brand.whiteLogo.sha256) throw Error('固定白色Logo原文件已改变');
  return {brand,logo};
}

// B4 approved presentation. Local text remains editable; scene geometry is per issue.
export async function applyPresentation(page,layout,presentation) {
  if(!presentation)return [];
  return page.evaluate(({brand,logo,frames,diagonal,logoPlacement,headerTitleSingleLine,titleInset,numberYellowFromPalette})=>{
    const style=document.createElement('style');
    style.textContent=`.number{background:${numberYellowFromPalette?'var(--yellow)':'#edc02b'}}.heading{padding-right:26px;gap:14px;clip-path:polygon(10px 0,100% 0,calc(100% - 18px) 100%,0 100%)}.heading-copy{flex:none;white-space:nowrap}.heading .copy{white-space:nowrap}.summary{background:linear-gradient(100deg,#61216e,#692985)}.b-label{background:#6a287f}.b-callout{clip-path:none;background:transparent;padding:25px 16px 25px 24px;justify-content:flex-start;align-items:center;isolation:isolate}.b-callout .copy{width:100%;text-align:left!important;white-space:pre-line;line-height:1.5;font-weight:900}.decision-frame{position:absolute;inset:0;width:100%;height:100%;overflow:visible;z-index:0}.summary-logo{left:${logoPlacement.x}px;top:${logoPlacement.y}px;width:${logoPlacement.width}px;height:${logoPlacement.height}px;overflow:hidden}${diagonal?'.summary{padding-left:260px}':''}`;
    document.head.append(style);
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),widths=[];
    if(headerTitleSingleLine){
      const header=document.querySelector('.masthead'),span=header.querySelector('[data-field="main-title"]'),cs=getComputedStyle(span);
      if(/[\r\n]/.test(span.textContent))throw Error('主标题必须一行，请调整标题文本');
      ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const textWidth=Math.ceil(ctx.measureText(span.textContent).width),safeWidth=header.getBoundingClientRect().width-2*titleInset;
      if(textWidth+12>safeWidth)throw Error('主标题一行放不下，请调整标题文本，不缩字');
    }
    for(const [i,header]of [...document.querySelectorAll('.heading')].entries()){
      const copy=header.querySelector('.heading-copy'),span=copy.querySelector('[data-field]'),cs=getComputedStyle(copy);
      ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const textWidth=Math.ceil(ctx.measureText(span.textContent).width),bandWidth=textWidth+109;
      if(parseFloat(header.style.left)+bandWidth>frames[i].width)throw Error(`第${i+1}格标题过长：请调整文案或版式，不缩字`);
      header.style.width=bandWidth+'px';copy.style.width=(textWidth+5)+'px';
      widths.push({title:span.textContent,textWidth,bandWidth});
    }
    for(const box of document.querySelectorAll('.b-callout')){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('class','decision-frame');svg.setAttribute('viewBox','0 0 276 214');
      svg.innerHTML='<path d="M8 8H270L284 22V214L270 222H8Z" fill="#092942"/><path d="M0 0H262L276 14V200L262 214H0Z" fill="#fffaf0" stroke="#092942" stroke-width="3.5"/><path d="M2 2H8V212H2Z" fill="#6a287f"/><path d="M243 0H262L276 14V34Z" fill="#edc02b"/>';
      box.prepend(svg);
    }
    const old=document.querySelector('.summary-logo');
    if(old){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('class','summary-logo');svg.setAttribute('viewBox',brand.whiteLogo.viewBox.join(' '));
      svg.setAttribute('preserveAspectRatio','xMidYMid meet');
      const original=document.createElementNS('http://www.w3.org/2000/svg','image');
      original.setAttribute('href',logo.url);original.setAttribute('width',brand.whiteLogo.sourceSize[0]);original.setAttribute('height',brand.whiteLogo.sourceSize[1]);
      svg.append(original);old.replaceWith(svg);
    }
    return widths;
  },{brand:presentation.brand,logo:presentation.logo,frames:layout.panels,diagonal:layout.presentation.profile===DIAGONAL_PROFILE,logoPlacement:layout.presentation.summaryLogo||{x:86,y:12,width:184,height:83},headerTitleSingleLine:layout.presentation.headerTitleSingleLine===true,titleInset:layout.header.ribbon?.titleInset||0,numberYellowFromPalette:layout.presentation.numberYellowFromPalette===true});
}
