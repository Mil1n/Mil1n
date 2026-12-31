import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const owner = 'Mil1n';
const start = '<!-- showcase:start -->';
const end = '<!-- showcase:end -->';
const validName = /^[A-Za-z0-9._-]+$/;
const escape = text => String(text ?? '').replace(/[&<>|\\\[\]_`]/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '|':'&#124;', '\\':'&#92;', '[':'&#91;', ']':'&#93;', '_':'&#95;', '`':'&#96;'
})[c]).replace(/[\r\n]+/g,' ').slice(0,200);

export function renderPublicActivity(repos) {
  const active = repos.filter(r => r?.owner?.login === owner && r.visibility === 'public' && r.private === false &&
    !r.archived && validName.test(r.name) && r.name !== owner && Number.isFinite(Date.parse(r.pushed_at)));
  active.sort((a,b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at) || a.name.localeCompare(b.name));
  const recent = active.slice(0,8);
  const links = '[All public projects, sorted by activity](https://github.com/Mil1n?tab=repositories&type=public&sort=updated) · [Live app catalog](https://mil1n.github.io/)';
  if (!recent.length) return links;
  return '| Public repository | Language | Last push (UTC) |\n| --- | --- | --- |\n' +
    recent.map(r => '| [' + escape(r.name) + '](https://github.com/' + owner + '/' + encodeURIComponent(r.name) + ') | ' + escape(r.language || '—') + ' | ' + new Date(r.pushed_at).toISOString().slice(0,16).replace('T',' ') + ' |').join('\n') + '\n\n' + links;
}

export function updateReadme(source, repos) {
  const first = source.indexOf(start), last = source.indexOf(end);
  if (first < 0 || last < first || source.indexOf(start, first + 1) >= 0 || source.indexOf(end, last + 1) >= 0) throw Error('Showcase markers invalid');
  return source.slice(0, first + start.length) + '\n' + renderPublicActivity(repos) + '\n' + source.slice(last);
}

export async function listPublic({fetchImpl=fetch, token=process.env.GITHUB_TOKEN}={}) {
  const repos = [];
  for (let page=1; page<=10; page++) {
    // Only the public user-repository endpoint is queried, even with auth.
    // The built-in, short-lived Actions token lifts the anonymous request limit.
    const headers = {Accept:'application/vnd.github+json', 'User-Agent':'Mil1n-public-showcase'};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetchImpl('https://api.github.com/users/' + owner + '/repos?type=owner&per_page=100&page=' + page, {
      headers, redirect:'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      // Only numeric rate headers, never the token, body or arbitrary headers.
      const numberHeader = key => {
        const value = response.headers.get(key);
        return /^\d{1,15}$/.test(value ?? '') ? value : 'unknown';
      };
      throw Error('Public API request failed: ' + response.status +
        ' (rate remaining: ' + numberHeader('x-ratelimit-remaining') +
        ', reset UTC epoch: ' + numberHeader('x-ratelimit-reset') + ')');
    }
    const rows = await response.json();
    if (!Array.isArray(rows)) throw Error('Unexpected public API response');
    repos.push(...rows);
    if (rows.length < 100) return repos;
  }
  throw Error('Public repository pagination limit reached');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repos = await listPublic();
  const original = await readFile(new URL('../README.md',import.meta.url),'utf8');
  const next = updateReadme(original, repos);
  if (next !== original) await writeFile(new URL('../README.md',import.meta.url),next,'utf8');
}
