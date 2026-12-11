const fs = require('node:fs');
const YAML = require('yaml');

const states = new Set(['planning', 'building', 'verifying', 'integrating', 'merging', 'partial', 'closed', 'dropped']);
const mergeStates = new Set(['pending', 'requested', 'queued', 'merged', 'blocked']);

function validate(delivery, options = {}) {
  const errors = [];
  if (!states.has(delivery.state)) errors.push(`state 无效: ${delivery.state}`);

  const repositories = delivery.repositories ?? {};
  const ids = Object.keys(repositories);
  if (ids.length === 0) errors.push('repositories 为空');

  for (const [id, repo] of Object.entries(repositories)) {
    for (const field of ['slug', 'target', 'base_sha', 'branch']) {
      if (!repo[field] && !options.structureOnly) errors.push(`${id}.${field} 未填写`);
    }
    if ((!Array.isArray(repo.required_checks) || repo.required_checks.length === 0) && !options.structureOnly) {
      errors.push(`${id}.required_checks 为空`);
    }
    if (!mergeStates.has(repo.merge_state)) errors.push(`${id}.merge_state 无效: ${repo.merge_state}`);
    for (const dependency of repo.depends_on ?? []) {
      if (!repositories[dependency]) errors.push(`${id}.depends_on 引用了未知仓库: ${dependency}`);
    }
  }

  const order = delivery.merge_order ?? [];
  const duplicated = order.filter((id, index) => order.indexOf(id) !== index);
  for (const id of duplicated) errors.push(`merge_order 重复: ${id}`);
  for (const id of order) {
    if (!repositories[id]) errors.push(`merge_order 含未知仓库: ${id}`);
  }
  for (const id of ids) {
    if (!order.includes(id)) errors.push(`merge_order 缺少仓库: ${id}`);
  }

  const position = new Map(order.map((id, index) => [id, index]));
  for (const [id, repo] of Object.entries(repositories)) {
    for (const dependency of repo.depends_on ?? []) {
      if (position.has(dependency) && position.get(dependency) >= position.get(id)) {
        errors.push(`merge_order 中 ${dependency} 必须排在 ${id} 之前`);
      }
    }
  }

  validateAcyclic(repositories, errors);
  validateApproval(delivery, ids, order, errors);
  return errors;
}

function validateAcyclic(repositories, errors) {
  const visiting = new Set();
  const visited = new Set();
  function visit(id, trail) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`depends_on 存在循环: ${[...trail, id].join(' -> ')}`);
      return;
    }
    visiting.add(id);
    for (const dependency of repositories[id]?.depends_on ?? []) {
      if (repositories[dependency]) visit(dependency, [...trail, id]);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of Object.keys(repositories)) visit(id, []);
}

function validateApproval(delivery, ids, order, errors) {
  if (delivery.state !== 'merging' && delivery.state !== 'closed') return;
  const approval = delivery.approval ?? {};
  if (!approval.actor || !approval.at || !approval.spec_revision) {
    errors.push('进入合并后 approval 必须包含 actor、at、spec_revision');
  }
  if (JSON.stringify(approval.merge_order ?? []) !== JSON.stringify(order)) {
    errors.push('approval.merge_order 必须与 merge_order 一致');
  }
  for (const id of ids) {
    if (!approval.revisions?.[id]) errors.push(`approval.revisions 缺少 ${id}`);
  }
}

function main(file, flag) {
  if (!file) throw new Error('用法: spec validate-delivery <file>');
  const delivery = YAML.parse(fs.readFileSync(file, 'utf8'));
  const errors = validate(delivery, { structureOnly: flag === '--structure-only' });
  if (errors.length > 0) {
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${file} 校验通过`);
}

module.exports = { main, validate };
