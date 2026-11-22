import { describe, expect, it } from 'vitest';
import { LULU_API, bookLine, canFulfillBook, luluShipments } from '../../supabase/functions/_shared/lulu-rules';
describe('Live printed book fulfillment',()=>{
  it('uses the real Lulu service, not sandbox',()=>expect(LULU_API).toBe('https://api.lulu.com'));
  it('requires paid online US orders',()=>{
    const order={payment_status:'paid',payment_method:'online',country:'US',status:'confirmed'};
    expect(canFulfillBook(order)).toBe(true);
    expect(canFulfillBook({...order,payment_status:'pending'})).toBe(false);
    expect(canFulfillBook({...order,payment_method:'cod'})).toBe(false);
    expect(canFulfillBook({...order,country:'IN'})).toBe(false);
    expect(canFulfillBook({...order,status:'cancelled'})).toBe(false);
  });
  it('sends separate interior and cover PDFs for printed books',()=>{
    const item={id:'item-1',title:'Book',quantity:2,customization:{lulu_book:{pod_package_id:'0600X0900.BW.STD.PB.060UW444.MXX'}}};
    expect(bookLine(item,'https://files.test/interior.pdf','https://files.test/cover.pdf')).toEqual({external_id:'item-1',title:'Book',quantity:2,printable_normalization:{pod_package_id:'0600X0900.BW.STD.PB.060UW444.MXX',interior:{source_url:'https://files.test/interior.pdf'},cover:{source_url:'https://files.test/cover.pdf'}}});
  });
  it('retains each shipment and safe tracking URLs',()=>{
    const result=luluShipments({}, {line_item_statuses:[{line_item_id:1,messages:{tracking_id:'ABC',carrier_name:'UPS',tracking_urls:['https://tracking.test/ABC','javascript:alert(1)']}},{line_item_id:2,messages:{tracking_id:'DEF',tracking_urls:['https://tracking.test/DEF']}}]});
    expect(result).toHaveLength(2);expect(result[0].tracking_urls).toEqual(['https://tracking.test/ABC']);expect(result[1].tracking_number).toBe('DEF');
  });
});