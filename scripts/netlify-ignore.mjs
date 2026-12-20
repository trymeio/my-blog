// scripts/netlify-ignore.mjs
// Netlify 构建忽略脚本：exit 0 = 跳过构建，exit 1 = 正常构建。
// 日报数据现在由 /api/briefing 实时读取，所以“只改了 data/”的提交不需要重新构建，
// 这样每天自动提交日报就不会再吃掉 Netlify 免费额度的生产部署次数。
import { execFileSync } from 'node:child_process';

const base = process.env.CACHED_COMMIT_REF || '';
const head = process.env.COMMIT_REF || '';

// 标准输出方便在部署日志里排查
const log = (msg) => console.log(`[netlify-ignore] ${msg}`);

if (!base || !head) {
  log('缺少 CACHED_COMMIT_REF / COMMIT_REF，按需构建');
  process.exit(1);
}

// 上一次已部署的代码里是否已经有实时接口；没有就必须构建一次把它发上线
const hasRuntimeFeed = (ref) => {
  try {
    execFileSync('git', ['cat-file', '-e', `${ref}:app/api/briefing/route.ts`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

if (!hasRuntimeFeed(base)) {
  log('上次部署的版本还没有 /api/briefing，继续构建');
  process.exit(1);
}

let changed = [];
try {
  changed = execFileSync('git', ['diff', '--name-only', base, head]).toString().trim().split('\n').filter(Boolean);
} catch (error) {
  log(`无法比对提交差异（${error?.message ?? error}），按需构建`);
  process.exit(1);
}

const codeChanged = changed.filter((file) => !file.startsWith('data/'));
if (codeChanged.length === 0) {
  log(`只有日报数据变化（${changed.length} 个文件），跳过构建`);
  process.exit(0);
}

log(`代码有改动：${codeChanged.slice(0, 5).join(', ')}${codeChanged.length > 5 ? ' …' : ''}，继续构建`);
process.exit(1);
