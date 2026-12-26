import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
export const OPENROUTER_BASE_URL='https://openrouter.ai/api/v1';
export const isPinnedFreeModel=id=>typeof id==='string' && /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/.test(id);
export function openRouterConfig(env){
 const model=env.EXPRESS_OPENROUTER_MODEL?.trim(),missing=[];
 if(!env.OPENROUTER_API_KEY)missing.push('OPENROUTER_API_KEY');
 if(!model)missing.push('EXPRESS_OPENROUTER_MODEL');
 else if(!isPinnedFreeModel(model))missing.push('openrouter_requires_fixed_free_model');
 return {ready:!missing.length,model:model||null,missing,platform:'OpenRouter',channel:'api',webSearch:false};
}
export async function openRouterModel(env,fetcher=fetch){
 const config=openRouterConfig(env);if(!config.ready)throw Error('provider_not_configured');
 // Public metadata only: no account key is sent to the catalog endpoint.
 const metadata=await fetcher(OPENROUTER_BASE_URL+'/models',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
 if(!metadata.ok)throw Error('model_catalog_unavailable');
 const catalog=await metadata.json();const item=catalog.data?.find(x=>x.id===config.model);
 const prices=item?.pricing;
 if(!item||!prices||!['prompt','completion'].every(k=>Number.isFinite(Number(prices[k]))&&Number(prices[k])===0)||Object.values(prices).some(v=>!Number.isFinite(Number(v))||Number(v)!==0))throw Error('nonzero_or_unknown_pricing');
 if(!item.supported_parameters?.includes('structured_outputs'))throw Error('structured_outputs_unavailable');
 const guardedFetch=async(url,init)=>{
  if(String(url)!==OPENROUTER_BASE_URL+'/chat/completions')throw Error('unexpected_provider_endpoint');
  const body=JSON.parse(init.body);
  body.model=config.model;body.plugins=[];if(item.supported_parameters.includes('reasoning'))body.reasoning={enabled:false};body.provider={allow_fallbacks:false,require_parameters:true,max_price:{prompt:0,completion:0}};
  delete body.models;delete body.route;delete body.web_search_options;delete body.tools;delete body.tool_choice;
  const response=await fetcher(url,{...init,body:JSON.stringify(body)});
  if(response.ok){
   const result=await response.clone().json();
   const canonical=id=>id?.replace(/:free$/,'');
   if(result.model&&canonical(result.model)!==canonical(config.model))throw Error('model_changed');
  }
  return response;
 };
 return createOpenAICompatible({name:'openrouter',apiKey:env.OPENROUTER_API_KEY,baseURL:OPENROUTER_BASE_URL,supportsStructuredOutputs:true,fetch:guardedFetch})(config.model);
}
