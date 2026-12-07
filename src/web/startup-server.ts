import {createServer, type Server} from 'node:http';

/** Same listener is handed to DashboardServer: no close/rebind race during warm-up. */
export async function startWarmupServer(host: string, port: number): Promise<Server> {
  const server = createServer((request,response) => {
    let path: string;
    try {path = new URL(request.url ?? '/', 'http://localhost').pathname;}
    catch {response.writeHead(400);response.end();return;}
    response.setHeader('Cache-Control','no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    response.setHeader('X-Frame-Options','DENY');
    if (path === '/health' || path === '/livez' || path === '/ready' || path.startsWith('/api/')) {
      const live = path === '/health' || path === '/livez';
      response.writeHead(live ? 200 : 503,{'Content-Type':'application/json; charset=utf-8','Retry-After':'5'});
      response.end(JSON.stringify({ok:live,phase:'warming',ready:false}));
      return;
    }
    response.writeHead(503,{'Content-Type':'text/html; charset=utf-8','Retry-After':'5','Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    response.end('<!doctype html><html lang="ru"><meta charset="utf-8"><meta http-equiv="refresh" content="5"><title>Запуск бота</title><h1>Бот запускается</h1><p>Загружаются рынки и проверяется сохранённое состояние. Страница обновится автоматически. Торговля пока недоступна.</p></html>');
  });
  server.headersTimeout = 10_000; server.requestTimeout = 15_000; server.keepAliveTimeout = 5000;
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,host,()=>{server.off('error',reject);resolve();});
  });
  return server;
}
