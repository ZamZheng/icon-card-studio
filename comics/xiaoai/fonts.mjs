import {localFonts} from '../../src/fonts.mjs';

// 原卡片的字体加载器只读复用；本栏目的选择与限制在这里，不修改其他栏目。
const registered = new Map([
  ['Noto Sans SC', {weights: [400, 500, 700, 900], styles: ['normal']}],
  ['Roboto Condensed', {weights: [700], styles: ['normal', 'italic']}]
]);
export async function comicFonts(config, text) {
  if (config.columnId !== 'xiaoai-treatment-journey' || config.fontProfile !== 'xiaoai-fonts-0.1.0') throw Error('小爱字体入口与栏目不匹配');
  for (const [name, role] of Object.entries(config.typography)) {
    const entry = registered.get(role.family);
    if (!entry || !entry.weights.includes(role.weight) || !entry.styles.includes(role.style || 'normal')) throw Error(`小爱字体未登记：${name} / ${role.family} / ${role.weight} / ${role.style || 'normal'}`);
  }
  return localFonts(config, text);
}
