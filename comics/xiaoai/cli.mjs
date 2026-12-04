import {parseArgs} from 'node:util';
import {writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {loadInput} from './content.mjs';
import {compilePrompt} from './prompt.mjs';
import {renderComic} from './render.mjs';
import {checkDestination} from '../../src/files.mjs';

try {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {input: {type: 'string'}, output: {type: 'string'}, config: {type: 'string'}, diagnostic: {type: 'boolean', default: false}}});
  const mode = positionals[0] || 'render';
  if (!values.input || !values.output) throw Error('用法：node comics/xiaoai/cli.mjs plan|preview|render --input content.json --output output/file.png [--diagnostic] [--config layout.json]');
  if (!['plan', 'preview', 'render'].includes(mode)) throw Error('未知命令');
  if (mode === 'plan') {
    const {content, config, inputFile} = await loadInput(values.input, values.config);
    const result = compilePrompt(content, config);
    const destination = await checkDestination(values.output, [inputFile]);
    await mkdir(path.dirname(destination), {recursive: true}); await writeFile(destination, JSON.stringify(result, null, 2) + '\n');
    const promptFile = destination.replace(/\.json$/i, '') + '.prompt.txt'; await checkDestination(promptFile, [inputFile]); await writeFile(promptFile, result.prompt + '\n');
    console.log(JSON.stringify({plan: destination, prompt: promptFile, references: result.references}, null, 2));
  } else {
    if (mode === 'render' && !values.output.toLowerCase().endsWith('.png')) throw Error('render输出必须以.png结尾');
    const result = await renderComic({input: values.input, output: values.output, configFile: values.config, diagnostic: values.diagnostic, previewOnly: mode === 'preview'});
    console.log(JSON.stringify({output: result.output, preview: result.preview, report: result.reportFile, bundle: result.bundle, ok: result.report.ok}, null, 2));
  }
} catch (error) {console.error(error.message); process.exitCode = 1;}
