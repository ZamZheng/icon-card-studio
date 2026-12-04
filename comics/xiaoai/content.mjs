import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateNarrativeContent, validateNarrativeLayout} from './narrative.mjs';

export const MODULE = fileURLToPath(new URL('./', import.meta.url));
export const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const string = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw Error(`${name}必须是非空文字`);
  return value;
};
export function validateContent(value) {
  if (value?.schemaVersion === 2) return validateNarrativeContent(value);
  if (value?.columnId !== 'xiaoai-treatment-journey') throw Error('栏目不匹配：小爱工具只接受xiaoai-treatment-journey输入');
  if (!value || value.schemaVersion !== 1) throw Error('schemaVersion必须为1');
  if (!Number.isInteger(value.issue) || value.issue < 0) throw Error('期数必须为非负整数，0仅用于调试');
  string(value.title, '主标题');
  if (!Array.isArray(value.panels) || value.panels.length !== 6) throw Error('必须恰好六格');
  for (const [i, panel] of value.panels.entries()) {
    string(panel.heading, `第${i + 1}格标题`);
    string(panel.explanation, `第${i + 1}格解释`);
    string(panel.scene, `第${i + 1}格场景`);
    if (panel.bodyPlacement && !['top', 'bottom'].includes(panel.bodyPlacement)) throw Error('解释位置仅支持top/bottom');
    if (panel.art && typeof panel.art !== 'string') throw Error('art必须为本地图片路径');
    if (!Array.isArray(panel.icons) || panel.icons.length > 3) throw Error('每格icons为0至3项数组');
    for (const icon of panel.icons) {
      string(icon.label, '图标标签');
      if (icon.file && typeof icon.file !== 'string') throw Error('图标file必须为本地路径');
    }
    for (const key of ['focusX', 'focusY']) {
      if (panel[key] !== undefined && (!Number.isFinite(panel[key]) || panel[key] < 0 || panel[key] > 100)) throw Error('裁切焦点必须为0至100');
    }
  }
  if (value.footerNote !== undefined && typeof value.footerNote !== 'string') throw Error('footerNote必须是文字');
  return value;
}
export function validateLayout(c) {
  if (c?.columnId !== 'xiaoai-treatment-journey') throw Error('栏目配置不匹配');
  if (c.fontProfile !== 'xiaoai-fonts-0.1.0') throw Error('未知的小爱字体配置版本');
  const finitePositive = (n, label) => { if (!Number.isFinite(n) || n <= 0) throw Error(`${label}必须为正数`); };
  for (const key of ['width', 'height', 'scale']) finitePositive(c.canvas?.[key], `canvas.${key}`);
  if (c.canvas.width > 2000 || c.canvas.height > 2400 || c.canvas.scale > 3) throw Error('画幅或倍率超出框架上限');
  for (const key of ['margin', 'headerHeight', 'footerHeight', 'gap']) finitePositive(c.page?.[key], `page.${key}`);
  for (const key of ['headingHeight', 'bodyHeight', 'labelHeight', 'padding']) finitePositive(c.panel?.[key], `panel.${key}`);
  if (c.page.headerHeight < 100) throw Error('页头空间不足');
  for (const key of ['title', 'heading', 'body', 'label', 'number', 'footer']) if (!c.typography?.[key]) throw Error(`缺少字体角色${key}`);
  for (const [key, role] of Object.entries(c.typography || {})) {
    finitePositive(role.size, `${key}.size`); finitePositive(role.lineHeight, `${key}.lineHeight`);
  }
  for (const color of Object.values(c.colors || {})) if (!/^#[0-9a-f]{6}$/i.test(color)) throw Error('配置色值必须为六位HEX');
  return c;
}
export function layoutPlan(config) {
  const {canvas, page, panel} = validateLayout(config);
  const width = (canvas.width - 2 * page.margin - page.gap) / 2;
  const height = (canvas.height - page.headerHeight - page.footerHeight - 2 * page.margin - 2 * page.gap) / 3;
  if (width < 200 || height - panel.headingHeight - panel.bodyHeight - panel.labelHeight < 120) throw Error('版式没有足够画面空间');
  return {
    canvas, header: {x: page.margin, y: page.margin, width: canvas.width - 2 * page.margin, height: page.headerHeight},
    panels: Array.from({length: 6}, (_, i) => ({
      number: i + 1, x: page.margin + (i % 2) * (width + page.gap),
      y: page.margin + page.headerHeight + Math.floor(i / 2) * (height + page.gap),
      width, height, reserveTop: panel.headingHeight + panel.bodyHeight, reserveBottom: panel.labelHeight
    })),
    footer: {x: page.margin, y: canvas.height - page.margin - page.footerHeight, width: canvas.width - 2 * page.margin, height: page.footerHeight}
  };
}
export async function loadInput(file, configFile) {
  const absolute = path.resolve(file);
  const content = validateContent(await readJson(absolute));
  const config = await readJson(configFile || path.join(MODULE, content.schemaVersion===2 ? 'config/layout.v0.2.json' : 'config/layout.v0.1.json'));
  return {content, config:content.schemaVersion===2?validateNarrativeLayout(config):validateLayout(config), directory: path.dirname(absolute), inputFile: absolute};
}
