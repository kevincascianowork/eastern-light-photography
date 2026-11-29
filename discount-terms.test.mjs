import test from 'node:test';
import assert from 'node:assert/strict';
import {discountTerms} from './discount-terms.mjs';
const text=x=>({rich_text:[{plain_text:x}]}),num=x=>({number:x});
const offer=(description='10% off agreed project total',gross=200,saved=20,net=180)=>({'Discount code':text('WELCOME10'),'Discount status':text('Applied'),'Discount terms':text(description),'Price before discount':num(gross),'Discount amount':num(saved),'Final project price':num(net)});
test('no offer preserves existing approval rules',()=>assert.deepEqual(discountTerms({}),{valid:true,discount:null}));
test('pending, inconsistent, and manipulated offers block contracts',()=>{
 for(const p of [{ 'Discount status':text('Pending')},offer('10% off agreed project total',200,10,190),offer('10% off agreed project total',200,20,179),offer('invalid',200,20,180)])assert.equal(discountTerms(p).valid,false);
});
test('percentage and fixed discount agreement figures are exact',()=>{
 assert.deepEqual(discountTerms(offer()),{valid:true,discount:{code:'WELCOME10',terms:'10% off agreed project total',before:200,amount:20}});
 assert.equal(discountTerms(offer('$25.00 off agreed project total',200,25,175)).valid,true);
 assert.equal(discountTerms(offer('12.5% off agreed project total',199.99,25,174.99)).valid,true);
});
