const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const YAML = require('yaml');

function loadProject() {
  if (!fs.existsSync('project.yaml')) throw new Error('当前目录不是项目规格仓库，缺少 project.yaml');
  const project = YAML.parse(fs.readFileSync('project.yaml', 'utf8'));
  if (!project.repositories || Object.keys(project.repositories).length === 0) {
    throw new Error('project.yaml 的 repositories 为空，先登记业务仓库');
  }
  return project;
}

function layout(project) {
  const workspace = project.workspace ?? {};
  const root = path.resolve(process.cwd(), workspace.root ?? '..');
  return {
    root,
    repos: path.join(root, workspace.repos ?? 'repos'),
    runs: path.join(root, workspace.runs ?? 'runs'),
  };
}

function repositoryPath(project, id) {
  if (!project.repositories[id]) throw new Error(`未知仓库 ID: ${id}`);
  return path.join(layout(project).repos, id);
}

function cloneUrl(slug) {
  if (/^[a-z]+:\/\//.test(slug) || slug.startsWith('git@') || slug.startsWith('/') || slug.startsWith('.')) {
    return slug;
  }
  return `git@github.com:${slug}.git`;
}

function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return { ok: result.status === 0, out: (result.stdout ?? '').trim(), err: (result.stderr ?? '').trim() };
}

function clone(project, ids) {
  const { repos } = layout(project);
  fs.mkdirSync(repos, { recursive: true });
  const targets = ids.length > 0 ? ids : Object.keys(project.repositories);
  for (const id of targets) {
    const destination = repositoryPath(project, id);
    if (fs.existsSync(destination)) {
      console.log(`${id}: 已存在 ${destination}`);
      continue;
    }
    const result = spawnSync('git', ['clone', cloneUrl(project.repositories[id]), destination], { stdio: 'inherit' });
    if (result.status !== 0) throw new Error(`${id}: 克隆失败`);
  }
}

function runPath(project, change, repoId) {
  const workspace = project.workspace ?? {};
  return path.join(layout(project).runs, change, workspace.worktrees ?? '.worktrees', repoId);
}

function ensureWorktree(project, change, id, base) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(change)) throw new Error(`变更名无效: ${change}`);
  const repository = repositoryPath(project, id);
  if (!fs.existsSync(path.join(repository, '.git'))) throw new Error(`${id} 尚未克隆，先执行 spec workspace clone ${id}`);
  const destination = runPath(project, change, id);
  if (fs.existsSync(destination)) {
    console.log(`${id}: 工作树已存在 ${destination}`);
    return;
  }
  if (base) {
    const fetched = git(repository, 'fetch', 'origin', base);
    if (!fetched.ok) throw new Error(`${id}: 拉取 ${base} 失败: ${fetched.err}`);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const args = ['worktree', 'add', '-b', `feat/${change}`, destination];
  args.push(base ? `origin/${base}` : 'HEAD');
  const result = git(repository, ...args);
  if (!result.ok) throw new Error(`${id}: 创建工作树失败: ${result.err}`);
  console.log(`${id}: ${destination} 基于 ${base ? `origin/${base}` : 'HEAD'}`);
}

function status(project, asJson) {
  const rows = [];
  for (const [id, slug] of Object.entries(project.repositories)) {
    const location = repositoryPath(project, id);
    if (!fs.existsSync(path.join(location, '.git'))) {
      rows.push({ id, slug, path: location, state: 'missing' });
      continue;
    }
    const branch = git(location, 'rev-parse', '--abbrev-ref', 'HEAD');
    const head = git(location, 'rev-parse', '--short', 'HEAD');
    const dirty = git(location, 'status', '--porcelain');
    const divergence = git(location, 'rev-list', '--left-right', '--count', 'HEAD...@{upstream}');
    rows.push({
      id,
      slug,
      path: location,
      state: 'present',
      branch: branch.out,
      head: head.out,
      dirty: dirty.out ? dirty.out.split('\n').length : 0,
      ahead_behind: divergence.ok ? divergence.out.replace(/\s+/g, '/') : null,
    });
  }
  if (asJson) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  for (const row of rows) {
    if (row.state === 'missing') {
      console.log(`${row.id.padEnd(12)} missing  ${row.slug}`);
      continue;
    }
    const dirty = row.dirty === 0 ? 'clean' : `${row.dirty} changed`;
    const divergence = row.ahead_behind ? ` ahead/behind ${row.ahead_behind}` : '';
    console.log(`${row.id.padEnd(12)} ${row.branch.padEnd(20)} ${row.head} ${dirty}${divergence}`);
  }
}

function main(args) {
  const [action, ...rest] = args;
  if (!['clone', 'status', 'path', 'worktree'].includes(action)) {
    throw new Error([
      '用法:',
      '  spec workspace clone [ID...]',
      '  spec workspace worktree CHANGE ID [--base BRANCH]',
      '  spec workspace status [--json]',
      '  spec workspace path ID',
    ].join('\n'));
  }
  const project = loadProject();
  if (action === 'clone') return clone(project, rest);
  if (action === 'status') return status(project, rest.includes('--json'));
  if (action === 'worktree') {
    const baseIndex = rest.indexOf('--base');
    const base = baseIndex >= 0 ? rest[baseIndex + 1] : null;
    const ids = (baseIndex >= 0 ? rest.slice(0, baseIndex) : rest).filter((value) => !value.startsWith('--'));
    if (ids.length !== 2) throw new Error('用法: spec workspace worktree CHANGE ID [--base BRANCH]');
    return ensureWorktree(project, ids[0], ids[1], base);
  }
  if (rest.length !== 1) throw new Error('用法: spec workspace path ID');
  console.log(repositoryPath(project, rest[0]));
}

module.exports = { main };
