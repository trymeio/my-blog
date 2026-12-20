// app/api/briefing/route.ts
// 日报数据实时接口：由 Edge Function 从 GitHub 仓库取最新 JSON，
// 这样每日新日报不需要重新构建部署（Netlify 免费额度每期只够约 20 次生产部署）。
export const runtime = 'edge';

const RAW_BASE = 'https://raw.githubusercontent.com/trymeio/my-blog/main/data';
// raw.githubusercontent 偶发抽风时的备用源（jsDelivr 会缓存，通常几分钟内同步）
const MIRROR_BASE = 'https://cdn.jsdelivr.net/gh/trymeio/my-blog@main/data';

type Issue = { edition: { date: string }; items: unknown[] };
type Archive = { asOfDate?: string; issues?: Issue[] };

async function readJsonFile(name: string): Promise<unknown | null> {
  for (const base of [RAW_BASE, MIRROR_BASE]) {
    try {
      const res = await fetch(`${base}/${name}`, { cache: 'no-store', headers: { 'User-Agent': 'mmzhw-blog' } });
      if (!res.ok) continue;
      return await res.json();
    } catch {
      /* 换下一个源 */
    }
  }
  return null;
}

function normalize(value: unknown): Issue | null {
  if (!value || typeof value !== 'object') return null;
  const issue = value as Issue;
  if (!issue.edition || typeof issue.edition.date !== 'string') return null;
  if (!Array.isArray(issue.items) || issue.items.length === 0) return null;
  return issue;
}

export async function GET() {
  const [current, archive] = await Promise.all([
    readJsonFile('dailyBriefing.json'),
    readJsonFile('dailyBriefingArchive.json'),
  ]);

  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const candidate of [current, ...((archive as Archive | null)?.issues ?? [])]) {
    const issue = normalize(candidate);
    if (!issue || seen.has(issue.edition.date)) continue;
    seen.add(issue.edition.date);
    issues.push(issue);
  }
  issues.sort((a, b) => b.edition.date.localeCompare(a.edition.date));

  const asOfDate = (archive as Archive | null)?.asOfDate ?? issues[0]?.edition.date ?? null;

  return new Response(JSON.stringify({ asOfDate, issues }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
