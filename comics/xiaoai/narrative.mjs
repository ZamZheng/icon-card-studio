import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

export const COLUMN = 'xiaoai-treatment-journey';
const nonempty = (v, name) => {if (typeof v !== 'string' || !v.trim()) throw Error(`${name}不能为空`);};
const finite = v => typeof v === 'number' && Number.isFinite(v);
const kinds = new Set(['caption', 'speech', 'tag', 'label', 'prop', 'callout', 'note']);
export function blockText(block) {return block.runs.map(run => run.text).join('');}
export function displayTextScript(c) {
  validateNarrativeContent(c);
  return {
    issue: c.issue, scriptVersion: c.scriptVersion, boardVersion: c.boardVersion,
    title: c.title,
    panels: c.panels.map((p, index) => ({number: index + 1, heading: p.heading,
      blocks: p.blocks.map(b => ({id: b.id, kind: b.kind, text: blockText(b)}))})),
    summary: c.summary || '', fixedBrand: ['ICON', '向光而行 粉红伙伴社区']
  };
}
export function displayTextMarkdown(c) {
  const s = displayTextScript(c);
  const rows = s.panels.map(p => `| ${p.number} | ${p.heading.replaceAll('\n','<br />')} | ${p.blocks.length ? p.blocks.map(b => `${b.kind}：${b.text.replaceAll('\n','<br />')}`).join('<br />') : '无'} |`);
  return `# 第${String(s.issue).padStart(3,'0')}期｜画面文本脚本（${s.scriptVersion} / ${s.boardVersion}）\n\n此清单由当期渲染输入生成，只列实际显示的文字；详细叙事和医学依据仍以当期工作台记录为准。修改此清单时，须同步修改渲染输入并重新出图。\n\n主标题：${s.title.replaceAll('\n','<br />')}\n\n| 格 | 小标题 | 其他上画文字 |\n| --- | --- | --- |\n${rows.join('\n')}\n\n页底总结：${s.summary.replaceAll('\n','<br />')}\n\n固定品牌：${s.fixedBrand.join('；')}\n`;
}
export function resolvedBlockBox(block, layout) {
  const box = [...block.box];
  if (block.attachToHeading) box[1] = (layout.presentation?.headingTop ?? 1) + (layout.presentation?.headingHeight ?? 54) + (layout.presentation?.captionGap ?? 0);
  return box;
}
export function validateNarrativeContent(c) {
  if (c?.columnId !== COLUMN || c.schemaVersion !== 2) throw Error('漫画栏目或输入版本不匹配');
  if (!Number.isInteger(c.issue) || c.issue < 1) throw Error('叙事漫画期数应为正整数');
  for (const key of ['title', 'scriptVersion', 'boardVersion']) nonempty(c[key], key);
  if (!Array.isArray(c.panels) || c.panels.length !== 6) throw Error('必须恰好六格');
  if (c.artwork?.crops) {
    if (!c.artwork.sourceFile || !Array.isArray(c.artwork.crops) || c.artwork.crops.length !== 6) throw Error('六格裁切需要源画面和六组坐标');
    for (const [i, crop] of c.artwork.crops.entries()) {
      if (!Array.isArray(crop.box) || crop.box.length !== 4 || !crop.box.every(finite) || crop.box[2] <= 0 || crop.box[3] <= 0) throw Error(`第${i + 1}格源画面裁切坐标不合法`);
      for (const key of ['focusX','focusY']) if (crop[key] !== undefined && (!finite(crop[key]) || crop[key] < 0 || crop[key] > 1)) throw Error(`第${i + 1}格裁切焦点不合法`);
    }
  }
  for (const [index, p] of c.panels.entries()) {
    nonempty(p.heading, `第${index + 1}格标题`); nonempty(p.scene, '场景'); nonempty(p.intent, '解释任务');
    if (!Array.isArray(p.blocks)) throw Error('每格blocks必须为数组，可以为空');
    const ids = new Set();
    for (const b of p.blocks) {
      if (!/^[a-z0-9-]+$/.test(b.id) || ids.has(b.id)) throw Error('文字组件ID重复或不合法'); ids.add(b.id);
      if (!kinds.has(b.kind)) throw Error('未知漫画文字组件');
      if (!Array.isArray(b.box) || b.box.length !== 4 || !b.box.every(finite) || b.box[2] <= 0 || b.box[3] <= 0) throw Error('文字组件区域不合法');
      if (b.attachToHeading && b.kind !== 'caption') throw Error('只有解释条可以紧贴标题');
      if (!Array.isArray(b.runs) || !b.runs.length || b.runs.some(r => typeof r.text !== 'string')) throw Error('富文本片段必须为文字');
      nonempty(blockText(b), '组件文字'); nonempty(b.role, '字体角色');
      if (b.align && !['left', 'center', 'right'].includes(b.align)) throw Error('对齐方式不合法');
      if (b.rotate !== undefined && (!finite(b.rotate) || Math.abs(b.rotate) > 30)) throw Error('组件旋转角度超限');
      if (b.fontSize !== undefined && (!finite(b.fontSize) || b.fontSize < 18 || b.fontSize > 48)) throw Error('组件字号超出范围');
      if (b.singleLine !== undefined && (typeof b.singleLine !== 'boolean' || (b.singleLine && /[\r\n]/.test(blockText(b))))) throw Error('单行组件不能包含换行');
      if (b.leader && (!Array.isArray(b.leader.to) || b.leader.to.length !== 2 || !b.leader.to.every(finite))) throw Error('指示线终点不合法');
    }
  }
  if (c.summary !== undefined && typeof c.summary !== 'string') throw Error('总结必须为文字');
  return c;
}
export function validateNarrativeLayout(l) {
  if (l?.columnId !== COLUMN || l.fontProfile !== 'xiaoai-fonts-0.1.0') throw Error('漫画布局或字体栏目不匹配');
  for (const k of ['width', 'height', 'scale']) if (!finite(l.canvas?.[k]) || l.canvas[k] <= 0) throw Error('画布参数不合法');
  if (l.canvas.width > 2000 || l.canvas.height > 2400 || l.canvas.scale > 3) throw Error('画布超出上限');
  if (!Array.isArray(l.panels) || l.panels.length !== 6) throw Error('布局需要六个分镜区域');
  for (const p of l.panels) {
    if (![p.x, p.y, p.width, p.height].every(finite) || p.x < 0 || p.y < 0 || p.width <= 0 || p.height <= 0 || p.x + p.width > l.canvas.width || p.y + p.height > l.canvas.height) throw Error('分镜区域越界');
  }
  for (const name of ['title', 'heading', 'caption', 'speech', 'tag', 'prop', 'callout', 'small', 'summary', 'signature', 'number']) {
    const r = l.typography?.[name]; if (!r || !finite(r.size) || r.size < 12 || !finite(r.lineHeight) || r.lineHeight <= 0) throw Error(`缺少合法字体角色${name}`);
  }
  for (const value of Object.values(l.colors || {})) if (!/^#[0-9a-f]{6}$/i.test(value)) throw Error('颜色必须为六位HEX');
  if (l.artworkComposition) {
    if (l.artworkComposition.type !== 'diagonal-split' || !finite(l.artworkComposition.tiltPx) || !finite(l.artworkComposition.gapPx) || l.artworkComposition.tiltPx <= 0 || l.artworkComposition.gapPx <= 0) throw Error('斜切构图配置不合法');
    if (l.artworkComposition.tiltPx + l.artworkComposition.gapPx > 60) throw Error('斜切分格边缘过宽');
  }
  if (l.presentation?.profile === 'xiaoai-diagonal-v0.4') {
    if (!l.artworkComposition || !finite(l.presentation.headingTop) || !finite(l.presentation.headingHeight) || !finite(l.presentation.captionGap) || l.presentation.captionGap < 0) throw Error('新版标题贴合设置不完整');
    if (l.presentation.subtitlePlacement !== undefined && l.presentation.subtitlePlacement !== 'below-heading') throw Error('副标题位置配置不合法');
    const logo=l.presentation.summaryLogo;
    if (!logo || ![logo.x,logo.y,logo.width,logo.height].every(finite) || logo.width <= 0 || logo.height <= 0 || logo.x < 0 || logo.y < 0 || logo.x + logo.width > l.summary.width || logo.y + logo.height > l.summary.height) throw Error('新版ICON白标位置不合法');
    if (l.presentation.headerTitleSingleLine) {
      const r=l.header?.ribbon;
      if (!r || ![r.slant,r.leftWidth,r.rightWidth,r.titleInset].every(finite) || r.slant<=0 || r.leftWidth<=0 || r.rightWidth<=0 || r.titleInset<100 || r.titleInset*2>=l.header.width || r.slant+r.leftWidth>=r.titleInset || r.rightWidth+r.slant>=r.titleInset) throw Error('单行页头的固定背景和黄色边条设置不合法');
      if (r.accentStyle !== undefined && !['symmetric','asymmetric'].includes(r.accentStyle)) throw Error('页头黄色边条形状设置不合法');
      if (l.presentation.numberYellowFromPalette!==true || l.colors.yellow.toLowerCase()!=='#ffcf00') throw Error('新版序号栏必须使用锁定的ICON黄色#ffcf00');
    }
  }
  return l;
}
export function validateComposition(c, l) {
  validateNarrativeContent(c); validateNarrativeLayout(l);
  if (l.presentation?.headerTitleSingleLine && /[\r\n]/.test(c.title)) throw Error('主标题必须一行，请调整标题文本');
  for (const [i, p] of c.panels.entries()) for (const b of p.blocks) {
    const [x, y, w, h] = resolvedBlockBox(b,l), frame = l.panels[i];
    if (x < 0 || y < 0 || x + w > frame.width || y + h > frame.height) throw Error(`第${i + 1}格组件${b.id}越界`);
    if (!l.typography[b.role]) throw Error(`未登记字体角色${b.role}`);
    if (l.presentation?.subtitlePlacement === 'below-heading' && b.kind === 'caption' && !b.attachToHeading) throw Error(`第${i + 1}格副标题须紧贴主标题下方`);
    for (const key of ['fill','ink']) if (b[key] && !l.colors[b[key]]) throw Error(`未登记组件颜色${b[key]}`);
    for (const run of b.runs) {
      if (run.color && !l.colors[run.color]) throw Error(`未登记强调色${run.color}`);
      if (run.role && !l.typography[run.role]) throw Error(`未登记片段字体角色${run.role}`);
      if (run.weight && ![400, 500, 700, 900].includes(run.weight)) throw Error('强调字重未登记');
    }
  }
  if (l.artworkComposition && (!c.artwork?.sourceFile || !Array.isArray(c.artwork.crops) || c.artwork.crops.length !== 6)) throw Error('斜切布局需要六格源图裁切');
  for (const [i,p] of c.panels.entries()) for (const mark of p.brandMarks || []) {
    if(l.presentation?.garmentBranding==='costume-integrated')throw Error('当前服装Logo须随人物绘制，不接受浮动品牌覆盖层');
    if (!Array.isArray(mark.box) || mark.box.length!==4 || !mark.box.every(finite) || mark.box[0]<0 || mark.box[1]<0 || mark.box[2]<=0 || mark.box[3]<=0 || mark.box[0]+mark.box[2]>l.panels[i].width || mark.box[1]+mark.box[3]>l.panels[i].height) throw Error('衣服品牌区域不合法');
    for (const key of ['rotate','skew']) if (mark[key]!==undefined && (!finite(mark[key]) || Math.abs(mark[key])>30)) throw Error('品牌变换超限');
  }
  return true;
}
export function storyboardDigest(c, l) {
  const canonical = {
    columnId: c.columnId, issue: c.issue, title: c.title, scriptVersion: c.scriptVersion, boardVersion: c.boardVersion,
    summary: c.summary || '', panels: c.panels.map(({heading, scene, intent, wardrobe, blocks, brandMarks}) => ({heading, scene, intent, wardrobe, blocks, brandMarks})),
    layout: l, references: c.references || [], ...(l.artworkComposition ? {artwork: c.artwork} : {})
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
export function requireStoryboardConfirmation(c, l) {
  const a = c.confirmation;
  if (a?.status !== 'confirmed' || a.by !== 'user' || !a.evidence?.trim()) throw Error('正式绘图前必须取得用户对当前示意的明确确认');
  if (a.scriptVersion !== c.scriptVersion || a.boardVersion !== c.boardVersion || a.digest !== storyboardDigest(c, l)) throw Error('确认已失效：脚本、分镜、文字或布局版本发生变化');
  if (!/^[0-9a-f]{64}$/.test(a.previewSha256 || '')) throw Error('确认缺少对应示意图的文件摘要');
  if (c.storyboardPreview?.sha256 !== a.previewSha256 || !c.storyboardPreview.file) throw Error('确认对应的示意图版本不匹配');
  return true;
}
export async function verifyApprovalArtifact(c, l, directory) {
  requireStoryboardConfirmation(c,l);
  const file=path.resolve(directory,c.storyboardPreview.file), bytes=await readFile(file);
  if(bytes.length>20*1024*1024 || createHash('sha256').update(bytes).digest('hex')!==c.confirmation.previewSha256) throw Error('确认对应的示意图文件已改变');
  return file;
}
export function compileNarrativePrompt(c, l, stage = 'storyboard') {
  validateComposition(c, l);
  if (stage === 'final') requireStoryboardConfirmation(c, l);
  const plan = l.panels.map((frame, i) => ({number: i + 1, ...frame, textAreas: c.panels[i].blocks.map(b => ({id: b.id, kind: b.kind, box: resolvedBlockBox(b,l)}))}));
  const finishedPageStyleMaster = {role: '成品风格母版：仅校准色调、画风质感、人物跨格一致性和版式区位；不得复制医学或故事内容', file: 'comics/xiaoai/character/assets/style/finished-page-style-master.v1.png'};
  const references = [...(c.references || [])];
  if (!references.some(ref => ref.file === finishedPageStyleMaster.file)) references.push(finishedPageStyleMaster);
  const prompt = `用途：小爱乳腺癌科普漫画${stage === 'final' ? '正式无字绘图' : '完整六格示意的无字绘图层'}。\n` +
    '必须实际向图像工具传入references列出的参考图，按职责使用。人物身份与体型依据固定胸像和全身；成品风格母版只校准清透色调、几何质感、人物跨格一致性及文字安全区，不复制其中的故事、场景、医学示意、道具或字。\n' +
    '风格为Stylized Cinematic Action-Comedy Character的本栏目女性版本；干练形体与成组光影。不要因画风强化骨相、加粗肩臂、放大头部；不引入原画廊的壮硕胡子男性、动物或车辆。临床病号服与日常服按各格场景区分，身份不变。\n' +
    '画风：清楚的几何大块面、简约轮廓、成组硬边明暗，细微受控笔触，色块干净均匀。先由当格场景和叙事决定背景：诊室可用窗景、浅蓝与中性浅灰；放疗室可用灰色设备与局部蓝色；微观示意由组织本色主导。清透指光线、空气感和干净的色彩关系，不等于每格铺蓝，也不等于全页灰化；避免粉紫灰或昏黄全局滤镜。保留自然温暖肤色及必要的粉色组织和黄色医学示意；不要阴郁灰蓝、荧光蓝绿或软糯圆润3D效果。\n' +
    '白色日常背心的ICON是固定服装的一部分：左前胸可见时随人物一起绘制，实际传入彩色原始Logo，匹配衣料透视、光照和遮挡；不漏标、不浮在身体外、不盖在背面或皮肤。临床服装按场景，不强迫加同款Logo。\n' +
    '画面承载解释：每格主体与关键医学图示向右下方安排，左上约五分之一保持低细节，给蓝黄主标题及其下方副标题留出连续安全区；不让标题压脸、靶区或主要道具。对照图、对白留白、场景道具和局部放大图随当格任务安排。默认每格只有小标题；对白或解释文字只在画面无法独立说清必要关系时添加，避免六格机械铺满正文。如加解释型副标题，必须紧贴本格主标题下方，不放在画面底部；对白仍可按人物口型放置。预约卡和日程图不得用3至6个大格暗示全部疗程只有3至6次；若以点数示意具体方案，必须按当期医学依据核实，明确它只代表所示方案而非人人通用。不要生成统一的正文栏和底部图标带。除固定背心Logo外，所有文字、标题条、对白外框与固定页脚由后期组件合成；保留完整场景和医学示意，不画伪字或额外品牌。\n' +
    `设计画幅${l.canvas.width}×${l.canvas.height}；按以下分镜及文字安全区绘制，不把人物面部和关键图示放入文字区域。\n\n` +
    c.panels.map((p, i) => `${i + 1}｜${p.heading}\n解释任务：${p.intent}\n具体画面：${p.scene}\n本格服装：${p.wardrobe || '按人物默认设定'}\n文字容器与区域（仅留白，不绘字）：${JSON.stringify(plan[i].textAreas)}`).join('\n\n');
  return {stage, digest: storyboardDigest(c, l), references, plan, prompt};
}
