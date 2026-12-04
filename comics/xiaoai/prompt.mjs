import path from 'node:path';
import {MODULE, layoutPlan} from './content.mjs';
import {compileNarrativePrompt} from './narrative.mjs';

export function compilePrompt(content, config, mode = 'artwork') {
  if (content.schemaVersion===2) return compileNarrativePrompt(content,config,mode==='final'?'final':'storyboard');
  const refs = [
    ['最终画风：块面、明暗、笔触', 'assets/style/style-master.png'],
    ['身份：五官和发型', 'assets/character/identity-bust.png'],
    ['比例：头身、肩臂、服装', 'assets/character/identity-full-body.png']
  ].map(([role, file], i) => ({image: i + 1, role, file: path.join(MODULE, 'character', file)}));
  const plan = layoutPlan(config);
  for (const [i, panel] of content.panels.entries()) {
    if (panel.bodyPlacement === 'bottom') {
      plan.panels[i].reserveTop = config.panel.headingHeight;
      plan.panels[i].reserveBottom = config.panel.bodyHeight + config.panel.labelHeight;
    }
  }
  const scenes = content.panels.map((p, i) => {
    const box = plan.panels[i];
    return `${i + 1}：${p.scene}\n解释任务：${p.explanation}\n构图框：x=${box.x}, y=${box.y}, w=${box.width}, h=${box.height}。标题预留${config.panel.headingHeight}px；解释文字位于${p.bodyPlacement || 'top'}，预留${config.panel.bodyHeight}px；底部标签预留${config.panel.labelHeight}px。\n所需图标：${p.icons.map(icon => icon.label).join('、') || '无'}。`;
  }).join('\n\n');
  const prompt = `用途：小爱的乳腺癌治疗之旅，六格科普漫画${mode === 'storyboard' ? '示意底图' : '正式无字底图'}。\n` +
    `画幅按${plan.canvas.width}×${plan.canvas.height}设计坐标，两列三行。实际传入以下参考图，逐张分配职责：\n` +
    refs.map(r => `图${r.image}：${r.role}。`).join('\n') +
    '\n同一成年女性：黑色齐下巴侧分短发，亲切五官、短而柔和的下巴、适中头身比、自然下斜肩膀与纤细手臂；白色无袖圆领上衣、深灰及踝裤、黑色包头平底鞋、黑色细腕带仅在自身左腕。不可扩大头部、加宽肩膀、削尖下颌或肌肉化。主角与医生为不同人物。\n' +
    '画风：Stylized Cinematic Action-Comedy Character，以图1为最终依据；干练形状概括、成组光影、有方向的发块和衣褶；保留图1中适度的干刷纸感，避免圆润塑料、随机脏点和密集三角网格。不引入FG-006原示例中的壮硕男子、胡子、动物或车辆。\n' +
    '标题、解释、标签、固定页头logo及社区落款由后期渲染。底图不绘制任何文字、数字、标题条或页脚标识，预留区保持低细节、不放脸和关键解释元素。衣服左胸保留品牌应用位置，不重新发明品牌。不要把文字排版参考变成场景内容。\n' +
    '蓝绿黄紫灰需要出现时优先参考指定Pantone色系，整体和谐优先；人物与环境采用同一绘画语言。医学剖面与射线只作为明确图示，避免把可能风险画成每人必然残留。\n\n' + scenes;
  return {references: refs, plan, prompt};
}
