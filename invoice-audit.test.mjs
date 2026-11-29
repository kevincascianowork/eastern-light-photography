import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceReconciliationIssue} from './billing.mjs';
const t=plain_text=>({rich_text:[{plain_text}]});
const row={id:'project',properties:{'Booking UID':t('real-booking'),'Stripe invoice ID':t('in_test'),'Balance invoiced':{number:150},'Invoice base received':{number:50},'Final project price':{number:200},'Payment status':{select:{name:'Deposit paid'}}}};
const invoice={id:'in_test',livemode:true,status:'open',currency:'usd',metadata:{workflow:'lipc_balance_v1',notion_page_id:'project',booking_uid:'real-booking',balance_cents:'15000',base_cents:'5000',final_cents:'20000'},total:15000,amount_paid:0,amount_remaining:15000,amount_paid_out_of_band:0};
test('invoice audit flags mismatches, missed payment webhooks and credit notes without changing state',()=>{
 assert.equal(invoiceReconciliationIssue(row,invoice),'');
 assert.match(invoiceReconciliationIssue(row,{...invoice,livemode:false}),/identity/);
 assert.match(invoiceReconciliationIssue(row,{...invoice,status:'paid',amount_paid:15000,amount_remaining:0}),/Notion payment status differs/);
 assert.match(invoiceReconciliationIssue(row,{...invoice,post_payment_credit_notes_amount:100}),/credit note/);
 assert.match(invoiceReconciliationIssue(row,{...invoice,status:'void'}),/void/);
 assert.match(invoiceReconciliationIssue(row,{...invoice,total:15100}),/total differs/);
});
