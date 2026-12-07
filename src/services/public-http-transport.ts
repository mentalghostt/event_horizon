import {AsyncLocalStorage} from 'node:async_hooks';
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGunzip,createInflate,createBrotliDecompress} from 'node:zlib';
import {RequestTimeout} from 'ccxt';

interface Scope {signal:AbortSignal;status?:number;headers?:Record<string,unknown>}
interface ResponseLike {status:number;headers:Record<string,unknown>|{get(name:string):string|null}}
interface RequestParams {signal?:AbortSignal;[key:string]:unknown}
interface TransportClient {
  id:string;timeout:number;
  fetch(url:string,method?:string,headers?:unknown,body?:unknown):Promise<unknown>;
  loadFetchImplementation():Promise<unknown>;
  fetchImplementation?: (url:string,params:RequestParams)=>Promise<ResponseLike>;
  undiciRequest(url:string,params:RequestParams):Promise<ResponseLike>;
  undiciBody(response:{statusCode:number;headers:Record<string,unknown>;body:Readable},binary?:boolean):Promise<unknown>;
  close():Promise<void>;
}
const context=new AsyncLocalStorage<Scope>();
const installed=new WeakSet<object>();
export const PUBLIC_RESPONSE_MAX_BYTES=32*1024*1024;

/** The signal follows CCXT pagination/throttling too: expired work cannot start another HTTP request. */
export function withPublicOperation<T>(signal:AbortSignal|undefined,operation:()=>Promise<T>):Promise<T>{
  if(!signal)return operation();
  signal.throwIfAborted();
  const parent=context.getStore()?.signal;
  return context.run({signal:parent?AbortSignal.any([parent,signal]):signal},operation);
}

/** Instance-local adapter for pinned CCXT. Never installed on private trading clients.
 * CCXT clears its timeout at response headers; ours lasts until body consumption completes.
 * Keep its dispatcher, proxy selection, TLS checks, status handling and exchange parsers.
 */
export function installPublicHttpLifetime(value:object):void{
  if(installed.has(value))return;
  const client=value as TransportClient;
  if(typeof client.fetch!=='function'||typeof client.undiciRequest!=='function'||typeof client.undiciBody!=='function')throw new Error('Unsupported CCXT public transport contract');
  installed.add(value);
  const stopped=new AbortController(),fetch=client.fetch,request=client.undiciRequest,close=client.close;
  let implementation:TransportClient['fetchImplementation'];
  const paramsWithSignal=(params:RequestParams):RequestParams=>{
    const signal=context.getStore()?.signal;
    if(!signal)return params;
    signal.throwIfAborted();
    return {...params,signal:params.signal?AbortSignal.any([params.signal,signal]):signal};
  };
  const capture=(response:ResponseLike):ResponseLike=>{
    const scope=context.getStore();
    if(scope){
      scope.status=response.status;
      const headers=response.headers;
      const after=typeof headers.get==='function'?headers.get('retry-after'):Object.entries(headers).find(([key])=>key.toLowerCase()==='retry-after')?.[1];
      if(after!==undefined&&after!==null)scope.headers={'retry-after':after};
    }
    return response;
  };
  client.undiciRequest=async function(url,params){return capture(await request.call(this,url,paramsWithSignal(params)));};
  client.undiciBody=async function(response,binary=false){
    const encoding=[204,304].includes(response.statusCode)?undefined:response.headers['content-encoding'];
    const inflate=encoding==='gzip'||encoding==='x-gzip'?createGunzip():encoding==='br'?createBrotliDecompress():encoding==='deflate'?createInflate():undefined;
    const chunks:Buffer[]=[];let size=0;
    const sink=new Writable({write(chunk:Buffer,_encoding,done){
      size+=chunk.length;
      if(size>PUBLIC_RESPONSE_MAX_BYTES){done(new Error('Public HTTP response exceeds body size limit'));return;}
      chunks.push(chunk);done();
    }});
    // pipeline propagates a socket/abort failure to the decompressor; plain pipe() does not.
    const signal=context.getStore()?.signal;
    const options=signal?{signal}:{};
    if(inflate)await pipeline(response.body,inflate,sink,options);
    else await pipeline(response.body,sink,options);
    const buffer=Buffer.concat(chunks,size);
    return binary?buffer:buffer.toString('utf8');
  };
  client.fetch=async function(url,method,headers,body){
    const parent=context.getStore()?.signal;
    stopped.signal.throwIfAborted();parent?.throwIfAborted();
    const deadline=new AbortController();
    const timer=setTimeout(()=>deadline.abort(),this.timeout);
    const scope:Scope={signal:AbortSignal.any([stopped.signal,deadline.signal,...(parent?[parent]:[])])};
    try{
      return await context.run(scope,async()=>{
        await this.loadFetchImplementation();
        // Also cover CCXT's native-fetch fallback/custom fetch path without replacing routing.
        if(this.fetchImplementation&&this.fetchImplementation!==implementation){
          const original=this.fetchImplementation;
          implementation=async(url,params)=>capture(await original(url,paramsWithSignal(params)));
          this.fetchImplementation=implementation;
        }
        scope.signal.throwIfAborted();
        const result=await fetch.call(this,url,method,headers,body);
        scope.signal.throwIfAborted();return result;
      });
    }catch(cause){
      const error=scope.signal.aborted?new RequestTimeout(`${this.id}: public HTTP request cancelled or timed out before the complete response (${this.timeout} ms)`):cause;
      if(error instanceof Error&&scope.status!==undefined&&scope.status>=400)Object.assign(error,{httpStatus:scope.status,...(scope.headers?{responseHeaders:scope.headers}:{})});
      throw error;
    }finally{clearTimeout(timer);}
  };
  client.close=async function(){stopped.abort();await close.call(this);};
}
