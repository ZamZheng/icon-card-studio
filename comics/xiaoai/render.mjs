import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {comicFonts} from './fonts.mjs';
import {ROOT, sha256, esc, imageFile, atomicWrite, checkDestination} from '../../src/files.mjs';
import {MODULE, loadInput, layoutPlan, readJson} from './content.mjs';

const style = role => `font-family:'${role.family}';font-size:${role.size}px;font-weight:${role.weight};font-style:${role.style || 'normal'};line-height:${role.lineHeight}`;
const rect = box => `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
export async function verifyCharacter() {
  const lock = await readJson(path.join(MODULE, 'config/character.lock.json'));
  for (const [file, digest] of Object.entries(lock.files)) {
    if (sha256(await readFile(path.join(MODULE, 'character', file))) !== digest) throw Error(`角色母版被修改：${file}`);
  }
  return lock.version;
}

export async function renderComic({input, output, configFile, diagnostic = false, previewOnly = false, stage = 'storyboard'}) {
  if ((await readJson(path.resolve(input))).schemaVersion===2) {
    const {renderNarrativeComic}=await import('./composition.mjs');
    return renderNarrativeComic({input,output,configFile,previewOnly,stage});
  }
  const {content, config, directory, inputFile} = await loadInput(input, configFile);
  const characterVersion = await verifyCharacter();
  const plan = layoutPlan(config), images = [], missing = [], protectedFiles = [inputFile];
  const loadImage = async (relative, purpose) => {
    const file = path.resolve(directory, relative);
    const image = {...await imageFile(file), inputPath: file, purpose}; protectedFiles.push(image.absolute); images.push(image); return image;
  };
  const pageArt = content.pageArt ? await loadImage(content.pageArt, 'page-art') : null;
  const art = [], icons = [];
  for (const [i, p] of content.panels.entries()) {
    art[i] = p.art ? await loadImage(p.art, `panel-${i + 1}`) : null;
    if (!art[i] && !pageArt) missing.push(`第${i + 1}格缺无字图`);
    icons[i] = [];
    for (const [j, icon] of p.icons.entries()) {
      icons[i][j] = icon.file ? await loadImage(icon.file, `icon-${i + 1}-${j + 1}`) : null;
      if (!icon.file && icon.location !== 'in-art') missing.push(`第${i + 1}格图标「${icon.label}」缺文件或in-art标记`);
    }
  }
  const logo = await imageFile(path.join(ROOT, 'assets/brand/icon-logo.v1.png'));
  const brandIdentity = await readJson(path.join(ROOT, 'assets/brand/identity.v1.json'));
  if (logo.sha256 !== brandIdentity.sha256) throw Error('固定品牌Logo摘要不一致');
  protectedFiles.push(logo.absolute);
  const signature = await readFile(path.join(ROOT, 'assets/brand/signature.svg'), 'utf8');
  const allText = [content.title, content.footerNote || '', '小爱的乳腺癌治疗之旅 · NO.', '向光而行粉红伙伴社区', ...content.panels.flatMap(p => [p.heading, p.explanation, ...p.icons.map(x => x.label)]), '0123456789工程调试非正式漫画第格画面预留工程占位不是正式绘图'].join('');
  const fonts = await comicFonts(config, allText);
  const css = await readFile(path.join(MODULE, 'template.css'), 'utf8');
  const variables = Object.entries(config.colors).map(([key, value]) => `--${key}:${value}`).join(';');
  const tracked = [], field = (id, text, tag = 'span', attributes = '') => {tracked.push({id, text}); return `<${tag} data-field="${id}" ${attributes}>${esc(text)}</${tag}>`;};
  const title = field('title', content.title);
  let html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>小爱漫画排版预览</title><style>${fonts.css}\n${css}</style><body><main id="page" style="width:${config.canvas.width}px;height:${config.canvas.height}px;${variables}">`;
  if (pageArt) html += `<img class="panel-art" src="${pageArt.url}" alt="">`;
  html += `<header class="fixed-header" style="${rect(plan.header)}"><div class="brand-row"><img class="brand-logo" src="${logo.url}" alt="ICON"><span>小爱的乳腺癌治疗之旅 · NO.${String(content.issue).padStart(3, '0')}</span></div><h1 class="main-title" style="height:${config.page.headerHeight - 45 - config.page.gap}px;${style(config.typography.title)}">${title}</h1></header>`;
  for (const [i, p] of content.panels.entries()) {
    const b = plan.panels[i], pc = config.panel;
    html += `<section class="panel" style="${rect(b)};${pageArt && !art[i] ? 'background:transparent' : ''}">`;
    if (art[i]) html += `<img class="panel-art" src="${art[i].url}" style="object-position:${p.focusX ?? 50}% ${p.focusY ?? 50}%" alt="">`;
    if (!art[i] && !pageArt) html += `<div class="placeholder" style="top:${pc.headingHeight + (p.bodyPlacement === 'bottom' ? 12 : pc.bodyHeight + 12)}px;bottom:${pc.labelHeight + (p.bodyPlacement === 'bottom' ? pc.bodyHeight + 12 : 8)}px"><div>第${i + 1}格画面预留<br>工程占位，不是正式绘图</div></div>`;
    html += `<header class="panel-heading" style="height:${pc.headingHeight}px"><span class="panel-number" style="${style(config.typography.number)}">${i + 1}</span>${field(`heading-${i}`, p.heading, 'h2', `class="panel-title" style="${style(config.typography.heading)}"`)}</header>`;
    const position = p.bodyPlacement === 'bottom' ? `bottom:${pc.labelHeight + 6}px` : `top:${pc.headingHeight + 6}px`;
    html += `<div class="explanation" style="${position};height:${pc.bodyHeight}px;${style(config.typography.body)}">${field(`body-${i}`, p.explanation)}</div><div class="labels" style="height:${pc.labelHeight}px;${style(config.typography.label)}">`;
    for (const [j, icon] of p.icons.entries()) html += `<div class="icon-label">${icons[i][j] ? `<img class="icon-image" src="${icons[i][j].url}" alt="">` : ''}${field(`icon-${i}-${j}`, icon.label)}</div>`;
    html += '</div></section>';
  }
  html += `<footer class="signature" style="${rect(plan.footer)};${style(config.typography.footer)}">${content.footerNote ? field('footer-note', content.footerNote, 'p', 'class="footer-note"') : ''}<div class="signature-brand"><span class="signature-mark">${signature}</span><span>向光而行 <span class="community-purple">粉红伙伴</span>社区</span></div></footer>`;
  if (diagnostic) html += '<div class="diagnostic">工程调试 · 非正式漫画</div>';
  html += '</main></body></html>';
  const target = await checkDestination(output, protectedFiles), stem = target.replace(/\.(png|html)$/i, '');
  const preview = stem + '.preview.html', reportFile = stem + '.report.json';
  for (const f of [preview, reportFile]) await checkDestination(f, protectedFiles);
  await atomicWrite(preview, html);
  const browser = await chromium.launch({headless: true});
  let report, png;
  try {
    const page = await browser.newPage({viewport: {width: config.canvas.width, height: config.canvas.height}, deviceScaleFactor: config.canvas.scale});
    await page.route('**/*', route => route.abort());
    await page.setContent(html, {waitUntil: 'load'}); await page.evaluate(() => document.fonts.ready);
    const measurements = await page.evaluate(expected => {
      const failures = [];
      for (const {id, text} of expected) {
        const element = document.querySelector(`[data-field="${id}"]`);
        if (!element || element.textContent !== text) failures.push(`文字不一致：${id}`);
        if (!element) continue;
        const box = element.getBoundingClientRect(), parent = element.parentElement.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(element);
        const ink = range.getBoundingClientRect();
        if (element.scrollWidth > element.clientWidth + 2 || ink.right > parent.right + 2 || ink.bottom > parent.bottom + 2 || ink.left < parent.left - 2 || ink.top < parent.top - 2) failures.push(`文字溢出：${id}`);
        if (box.width <= 0 || box.height <= 0) failures.push(`文字无尺寸：${id}`);
      }
      for (const image of document.images) if (!image.complete || !image.naturalWidth) failures.push('图片解码失败');
      return {failures, fontStatus: document.fonts.status};
    }, tracked);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const doc = await cdp.send('DOM.getDocument');
    const fields = await cdp.send('DOM.querySelectorAll', {nodeId: doc.root.nodeId, selector: '[data-field],.brand-row,.signature-brand,.panel-number,.placeholder div,.diagnostic'});
    const actualFonts = [];
    for (const nodeId of fields.nodeIds) {
      const entry = await cdp.send('CSS.getPlatformFontsForNode', {nodeId});
      actualFonts.push(...entry.fonts);
    }
    if (actualFonts.some(f => f.glyphCount > 0 && !f.isCustomFont)) measurements.failures.push('检测到系统字体回退');
    const errors = [...measurements.failures];
    if (!diagnostic) {
      errors.push(...missing);
      if (content.issue === 0) errors.push('0期仅允许工程调试');
      if (content.approvals?.storyboard !== true) errors.push('示意稿尚未明确确认');
    }
    report = {ok: errors.length === 0, diagnostic, exportAllowed: errors.length === 0, visualApproval: 'pending', medicalReview: content.medicalReview || 'pending_review', publishReady: false,
      toolVersion: 'xiaoai-0.1.0', columnId: config.columnId, fontProfile: config.fontProfile, requestedTypography: config.typography, layoutVersion: config.version, layoutStatus: config.status, characterVersion,
      contentIntegrity: !errors.some(e => e.startsWith('文字不一致')), dimensions: {width: config.canvas.width * config.canvas.scale, height: config.canvas.height * config.canvas.scale},
      errors, warnings: diagnostic ? missing : [], actualFonts: [...new Map(actualFonts.map(f => [f.postScriptName, f])).values()],
      textDigest: sha256(Buffer.from(JSON.stringify(tracked))), assetDigests: [{purpose: 'fixed-logo', sha256: logo.sha256}, ...images.map(x => ({purpose: x.purpose, sha256: x.sha256}))]};
    if (report.ok && !previewOnly) png = await page.locator('#page').screenshot({type: 'png'});
  } finally {await browser.close();}
  await atomicWrite(reportFile, JSON.stringify(report, null, 2) + '\n');
  if (!report.ok) throw Error(`排版未通过：${report.errors.join('；')}。预览与报告已保留，PNG未覆盖。`);
  if (png) await atomicWrite(target, png);
  const bundle = stem + '.bundle'; await mkdir(path.join(bundle, 'assets'), {recursive: true});
  const normalized = structuredClone(content);
  const copyAsset = async relative => {
    const info = images.find(x => x.inputPath === path.resolve(directory, relative));
    const name = info.sha256 + path.extname(info.absolute).toLowerCase();
    await copyFile(info.absolute, path.join(bundle, 'assets', name)); return './assets/' + name;
  };
  if (normalized.pageArt) normalized.pageArt = await copyAsset(normalized.pageArt);
  for (const p of normalized.panels) {if (p.art) p.art = await copyAsset(p.art); for (const icon of p.icons) if (icon.file) icon.file = await copyAsset(icon.file);}
  await writeFile(path.join(bundle, 'content.json'), JSON.stringify(normalized, null, 2) + '\n');
  await writeFile(path.join(bundle, 'layout.json'), JSON.stringify(config, null, 2) + '\n');
  await copyFile(preview, path.join(bundle, 'preview.html')); await copyFile(reportFile, path.join(bundle, 'report.json'));
  if (png) await copyFile(target, path.join(bundle, 'comic.png'));
  return {output: png ? target : null, preview, reportFile, bundle, report};
}
