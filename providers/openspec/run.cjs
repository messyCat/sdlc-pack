const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const schema = 'sdlc-feature';
const schemaDir = path.join('openspec', 'schemas', schema);
const schemaSource = path.join(__dirname, '..', '..', 'openspec-schemas', schema);
const projectTemplate = path.join(__dirname, '..', '..', 'templates', 'project-specs');
const deliveryTemplate = path.join(__dirname, '..', '..', 'templates', 'multi-repo-delivery.yaml');

function run(...args) {
  // The pinned package exports dist/index.js and declares bin/openspec.js as its CLI.
  const cli = path.resolve(path.dirname(require.resolve('@fission-ai/openspec')), '../bin/openspec.js');
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function listFiles(root, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(path.join(root, prefix), { withFileTypes: true })) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(root, relative));
    else files.push(relative);
  }
  return files.sort();
}

function syncSchema() {
  const files = listFiles(schemaSource);
  if (fs.existsSync(schemaDir)) {
    const current = listFiles(schemaDir);
    const same = current.length === files.length && files.every((file) =>
      fs.readFileSync(path.join(schemaDir, file)).equals(fs.readFileSync(path.join(schemaSource, file))));
    if (!same) {
      throw new Error(`项目 Schema 与 Pack 不同：${schemaDir}。请审阅差异，用 spec sync-schema --force 覆盖，或手工合并`);
    }
    return;
  }
  for (const file of files) {
    const destination = path.join(schemaDir, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(schemaSource, file), destination);
  }
}

function setDefaultSchema() {
  const configPath = path.join('openspec', 'config.yaml');
  const config = fs.readFileSync(configPath, 'utf8');
  const updated = /^schema:\s*\S+/m.test(config)
    ? config.replace(/^schema:\s*\S+/m, `schema: ${schema}`)
    : `schema: ${schema}\n\n${config}`;
  if (updated !== config) fs.writeFileSync(configPath, updated);
}

function scaffoldProject() {
  for (const file of listFiles(projectTemplate)) {
    const destination = file;
    if (fs.existsSync(destination)) continue;
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(projectTemplate, file), destination);
  }
  const delivery = path.join('templates', 'multi-repo-delivery.yaml');
  if (!fs.existsSync(delivery)) {
    fs.mkdirSync('templates', { recursive: true });
    fs.copyFileSync(deliveryTemplate, delivery);
  }
  recordPackVersion();
}

function recordPackVersion(overwrite = false) {
  const file = 'project.yaml';
  if (!fs.existsSync(file)) return;
  const version = require('../../package.json').version;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inPack = false;
  const updated = lines.map((line) => {
    if (/^pack:\s*$/.test(line)) inPack = true;
    else if (/^\S/.test(line)) inPack = false;
    if (!inPack || !/^\s{2}version:/.test(line)) return line;
    if (overwrite || /^\s{2}version:\s*(null)?\s*(#.*)?$/.test(line)) return `  version: ${version}`;
    return line;
  });
  fs.writeFileSync(file, updated.join('\n'));
}

function setProjectIdentity(name) {
  if (!name) return;
  const file = 'project.yaml';
  if (!fs.existsSync(file)) return;
  const updated = fs.readFileSync(file, 'utf8')
    .replace(/^project:\s*null.*$/m, `project: ${name}`)
    .replace(/^name:\s*null.*$/m, `name: ${name}`);
  fs.writeFileSync(file, updated);
}

function init(projectName) {
  if (!fs.existsSync('openspec')) run('init', '--tools', 'none');
  syncSchema();
  setDefaultSchema();
  scaffoldProject();
  setProjectIdentity(projectName);
  run('schema', 'validate', schema);
}

function main(args) {
  const [action, change, flag] = args;
  if (action === '--version' && args.length === 1) {
    console.log('sdlc-pack ' + require('../../package.json').version + ' / OpenSpec');
    return run('--version');
  }
  if (action === 'validate-delivery') {
    return require('../delivery/validate.cjs').main(change, flag);
  }
  if (action === 'workspace') {
    return require('../workspace/workspace.cjs').main(args.slice(1));
  }
  if (action === 'init' && args.length === 1) return init();
  if (action === 'sync-schema' && (args.length === 1 || (args.length === 2 && args[1] === '--force'))) {
    if (args[1] === '--force') fs.rmSync(schemaDir, { recursive: true, force: true });
    syncSchema();
    recordPackVersion(true);
    return run('schema', 'validate', schema);
  }
  if (!['prepare', 'check', 'archive'].includes(action) || args.length !== 2 ||
      !/^[a-z0-9][a-z0-9-]*$/.test(change)) {
    throw new Error([
      '用法:',
      '  spec init',
      '  spec sync-schema [--force]',
      '  spec {prepare|check|archive} CHANGE',
      '  spec validate-delivery FILE [--structure-only]',
      '  spec workspace init NAME [--dir PATH]',
      '  spec workspace clone [ID...]',
      '  spec workspace worktree CHANGE ID [--base BRANCH]',
      '  spec workspace status [--json]',
      '  spec workspace path ID',
      '  spec workspace doctor [--strict]',
      '  spec --version',
    ].join('\n'));
  }
  if (!fs.existsSync(path.join(schemaDir, 'schema.yaml'))) throw new Error('先运行 spec init');
  if (action === 'check') return run('validate', change, '--strict');
  if (action === 'archive') return run('archive', change);
  if (!fs.existsSync(path.join('openspec', 'changes', change))) {
    run('new', 'change', change, '--schema', schema);
  }
  for (const artifact of ['proposal', 'specs', 'design', 'tasks']) {
    run('instructions', artifact, '--change', change, '--json');
  }
}

module.exports = { main, init };
