import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdtemp, cp, rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {MODULE, readJson, validateContent} from '../content.mjs';
import {renderComic, verifyCharacter} from '../render.mjs';
import {compilePrompt} from '../prompt.mjs';
import {comicFonts} from '../fonts.mjs';

const example = () => readJson(path.join(MODULE, 'examples/diagnostic.json'));
test('六格、品牌位置和画风参考进入明确的构图计划', async () => {
  const c = await example(), config = await readJson(path.join(MODULE, 'config/layout.v0.1.json'));
  assert.throws(() => validateContent({...c, panels: c.panels.slice(0, 5)}), /六格/);
  assert.throws(() => validateContent({...c, columnId: 'other-column'}), /栏目不匹配/);
  const wrongFont = structuredClone(config); wrongFont.typography.title.family = '未安装字体';
  await assert.rejects(comicFonts(wrongFont, '文字'), /字体未登记/);
  const compiled = compilePrompt(c, config);
  assert.equal(compiled.references.length, 3); assert.equal(compiled.plan.panels.length, 6);
  assert.equal(compiled.plan.panels[4].reserveTop, config.panel.headingHeight);
  assert.equal(compiled.plan.panels[4].reserveBottom, config.panel.bodyHeight + config.panel.labelHeight);
  assert.match(compiled.prompt, /不绘制任何文字/);
  assert.equal(await verifyCharacter(), 'xiaoai-character-v2');
});
test('真实图像随包保存，删除源素材后重渲染，损坏图片拒绝覆盖', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'xiaoai-assets-'));
  try {
    const input = path.join(dir, 'input.json'), output = path.join(dir, 'comic.png');
    const fixture = path.join(dir, 'fixture.png');
    await cp(path.join(MODULE, '../../assets/brand/icon-logo.v1.png'), fixture);
    const c = await example(); c.issue = 1; c.approvals.storyboard = true;
    for (const p of c.panels) {p.art = './fixture.png'; for (const icon of p.icons) icon.file = './fixture.png';}
    await writeFile(input, JSON.stringify(c));
    const first = await renderComic({input, output}); assert.equal(first.report.ok, true);
    const bytes = await readFile(output);
    await writeFile(fixture, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await assert.rejects(renderComic({input, output}), /图片解码失败/);
    assert.deepEqual(await readFile(output), bytes);
    await rm(fixture);
    const second = await renderComic({input: path.join(first.bundle, 'content.json'), output: path.join(dir, 'again.png'), configFile: path.join(first.bundle, 'layout.json')});
    assert.equal(second.report.ok, true); assert.deepEqual(await readFile(second.output), bytes);
  } finally {await rm(dir, {recursive: true, force: true});}
});
test('真实中文字体排版，错误不覆盖PNG，工程包能脱离输入目录重渲染', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'xiaoai-render-'));
  try {
    const input = path.join(dir, 'input.json'), png = path.join(dir, 'comic.png');
    const c = await example();
    c.panels[0].explanation = '<script>原文必须保持</script>';
    await writeFile(input, JSON.stringify(c));
    const first = await renderComic({input, output: png, diagnostic: true});
    assert.equal(first.report.ok, true); assert.equal(first.report.publishReady, false);
    assert.ok(first.report.actualFonts.length > 0); assert.ok(first.report.actualFonts.every(f => f.isCustomFont || f.glyphCount === 0));
    const before = await readFile(png);
    assert.equal(before.readUInt32BE(16), 2160); assert.equal(before.readUInt32BE(20), 2880);
    await assert.rejects(renderComic({input, output: png}), /示意稿尚未明确确认/);
    assert.deepEqual(await readFile(png), before);
    c.title = '超长标题'.repeat(80); await writeFile(input, JSON.stringify(c));
    await assert.rejects(renderComic({input, output: png, diagnostic: true}), /文字溢出/);
    assert.deepEqual(await readFile(png), before);
    await writeFile(input, JSON.stringify(await example()));
    await renderComic({input, output: png, diagnostic: true});
    const moved = path.join(dir, 'copied-bundle'); await cp(first.bundle, moved, {recursive: true}); await rm(input);
    const second = await renderComic({input: path.join(moved, 'content.json'), output: path.join(dir, 'again.png'), configFile: path.join(moved, 'layout.json'), diagnostic: true});
    assert.equal(second.report.ok, true);
  } finally {await rm(dir, {recursive: true, force: true});}
});
