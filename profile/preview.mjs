// Local preview: the real README.md in light and dark, at the width GitHub gives it on a profile.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4173);
const root = new URL('../', import.meta.url);

const page = (readme) => {
  const theme = (mode) => {
    const body = mode === 'dark' ? readme.replace(/<source [^>]*srcset="([^"]+)"><img src="[^"]+"/g, '<img src="$1"') : readme.replace(/<source [^>]*>/g, '');
    return `<section class="${mode}"><h2>${mode}</h2><article>${body}</article></section>`;
  };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile README preview</title>
<style>*{box-sizing:border-box}body{margin:0;display:flex;flex-wrap:wrap;font:16px/1.5 -apple-system,"Segoe UI",sans-serif}
section{flex:1 1 896px;padding:24px;display:flex;flex-direction:column;align-items:center}h2{font-size:14px;font-weight:600;margin:0 0 12px}
article{width:100%;max-width:846px;padding:24px;border:1px solid;border-radius:6px}article p{margin:0 0 16px}img{max-width:100%;vertical-align:middle}
.light{background:#fff;color:#1f2328}.light article{border-color:#d1d9e0}.dark{background:#0d1117;color:#f0f6fc}.dark article{border-color:#3d444d}</style>
${theme('dark')}${theme('light')}</html>`;
};

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/') {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      return res.end(page(await readFile(new URL('README.md', root), 'utf8')));
    }
    const card = pathname.match(/^\/profile\/cards\/([\w-]+\.svg)$/);
    if (!card) throw new Error('not found');
    const svg = await readFile(new URL(`profile/cards/${card[1]}`, root));
    res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }).end(svg);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}`));
