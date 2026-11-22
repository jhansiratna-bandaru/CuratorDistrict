import { describe,it,expect } from 'vitest';
import { needsDesignBeforePurchase } from '../lib/purchaseRules';
import { functionErrorMessage } from '../lib/functionError';
describe('Customizable product purchase',()=>{
  it('requires a design for a customizable own-shop product before buying',()=>{
    expect(needsDesignBeforePurchase({storeType:'own',allowCustomDesign:true})).toBe(true);
    expect(needsDesignBeforePurchase({storeType:'own',allowCustomDesign:true},'https://files.test/design.png')).toBe(false);
    expect(needsDesignBeforePurchase({storeType:'own',allowCustomDesign:false})).toBe(false);
    expect(needsDesignBeforePurchase({storeType:'affiliate',allowCustomDesign:true})).toBe(false);
  });
  it('preserves the actual server rejection instead of replacing it with a generic address error',async()=>{
    expect(await functionErrorMessage({context:new Response(JSON.stringify({error:'Upload the required design before checkout.'}))},'Generic failure')).toBe('Upload the required design before checkout.');
    expect(await functionErrorMessage(null,'Fallback')).toBe('Fallback');
  });
});