import { z } from 'zod';
import {readFile,writeFile,mkdir,rename,unlink,stat} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';

import { getFallbackTopCoins } from '../top-coins.fallback.js';
import type { CoinUniverse, TopCoin } from '../types.js';

const coinSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  name: z.string().min(1),
  market_cap_rank: z.number().int().positive().nullable(),
});

const responseSchema = z.array(coinSchema);

export interface CoinUniverseOptions {
  readonly baseUrl: string;
  readonly apiKey: string | undefined;
  readonly limit: number;
  readonly timeoutMs?: number;
  readonly cachePath?: string;
  readonly cacheMaxAgeMs?: number;
}

const cachedUniverseSchema=z.object({
  version:z.literal(1),limit:z.number().int().positive().max(250),loadedAt:z.number().int().positive(),
  coins:z.array(z.object({id:z.string().min(1),symbol:z.string().min(1),name:z.string().min(1),rank:z.number().int().positive()})).min(1).max(250),
});

async function saveUniverseCache(path:string,limit:number,universe:CoinUniverse):Promise<void>{
  const temporary=`${path}.${randomUUID()}.tmp`;
  try{
    await mkdir(dirname(path),{recursive:true});
    await writeFile(temporary,JSON.stringify({version:1,limit,loadedAt:universe.loadedAt,coins:universe.coins}),{flag:'wx'});
    await rename(temporary,path);
  }finally{await unlink(temporary).catch(()=>undefined);}
}

async function readUniverseCache(options:CoinUniverseOptions):Promise<CoinUniverse|undefined>{
  if(!options.cachePath)return;
  try{
    if((await stat(options.cachePath)).size>1_000_000)return;
    const cached=cachedUniverseSchema.parse(JSON.parse(await readFile(options.cachePath,'utf8')));
    const age=Date.now()-cached.loadedAt;
    if(cached.limit<options.limit||age<0||age>(options.cacheMaxAgeMs??24*60*60_000))return;
    if(cached.coins.length>cached.limit||new Set(cached.coins.map(c=>c.symbol.toUpperCase())).size!==cached.coins.length)return;
    return {source:'cache',loadedAt:cached.loadedAt,coins:cached.coins.slice(0,options.limit).map(c=>({...c,symbol:c.symbol.toUpperCase()}))};
  }catch{return;}
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function loadCoinUniverse(options: CoinUniverseOptions): Promise<CoinUniverse> {
  const timeoutMs = options.timeoutMs ?? 10_000;

  try {
    const url = new URL(`${options.baseUrl}/coins/markets`);
    url.searchParams.set('vs_currency', 'usd');
    url.searchParams.set('order', 'market_cap_desc');
    url.searchParams.set('per_page', String(options.limit));
    url.searchParams.set('page', '1');
    url.searchParams.set('sparkline', 'false');

    const headers: Record<string, string> = {
      accept: 'application/json',
      'user-agent': 'Event-Horizon-Market-Scanner/0.1',
    };
    if (options.apiKey) {
      headers['x-cg-demo-api-key'] = options.apiKey;
    }

    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`CoinGecko HTTP ${response.status}`);
    }

    const parsed = responseSchema.parse(await response.json());
    const seen = new Set<string>();
    const coins: TopCoin[] = [];

    for (const coin of parsed) {
      const symbol = coin.symbol.toUpperCase();
      if (seen.has(symbol) || coin.market_cap_rank === null) continue;
      seen.add(symbol);
      coins.push({
        id: coin.id,
        symbol,
        name: coin.name,
        rank: coin.market_cap_rank,
      });
    }

    if (coins.length === 0) {
      throw new Error('CoinGecko вернул пустой список монет.');
    }

    const universe:CoinUniverse={
      coins,
      source: 'coingecko',
      loadedAt: Date.now(),
    };
    if(options.cachePath){
      try{await saveUniverseCache(options.cachePath,options.limit,universe);}
      catch{return {...universe,warning:'Рейтинг загружен, но не удалось сохранить его локальный кеш.'};}
    }
    return universe;
  } catch (error) {
    const cached=await readUniverseCache(options);
    if(cached)return {...cached,warning:`CoinGecko недоступен: ${errorMessage(error)}. Используется сохранённый рейтинг от ${new Date(cached.loadedAt).toISOString()}, ${cached.coins.length} монет; это не свежая загрузка рейтинга.`};
    const coins=getFallbackTopCoins(options.limit);
    return {
      coins,
      source: 'fallback',
      loadedAt: Date.now(),
      warning: `Не удалось обновить CoinGecko: ${errorMessage(error)}. Нет пригодного кеша; встроенный список ${coins.length}/${options.limit} монет.`,
    };
  }
}
