import test from 'node:test';
import assert from 'node:assert/strict';
import {ContractDispatchCoordinator,contractApprovalWebhook,syncContracts} from '../booking-webhook.mjs';
test('approval endpoint rejects missing or invalid credentials and non-POST requests',async()=>{
 let runs=0;
 const env={CONTRACT_DISPATCH:{},NOTION_TOKEN:'mock',SIGNWELL_API_KEY:'mock'},ctx={waitUntil(){runs++}};
 const url='https://example.invalid/api/contract-approval';
 assert.equal((await contractApprovalWebhook(new Request(url),env,ctx)).status,405);
 assert.equal((await contractApprovalWebhook(new Request(url,{method:'POST'}),env,ctx)).status,401);
 assert.equal((await contractApprovalWebhook(new Request(url,{method:'POST',headers:{'X-Eastern-Approval':'a'.repeat(64)}}),env,ctx)).status,401);
 assert.equal(runs,0);
});
test('scheduler and webhook share a single serialized writer, even with concurrent requests',async()=>{
 const original=globalThis.fetch;
 let active=0,max=0,calls=0;
 globalThis.fetch=async()=>{active++;max=Math.max(max,active);calls++;await new Promise(r=>setTimeout(r,10));active--;return Response.json({results:[],has_more:false})};
 try{
 const c=new ContractDispatchCoordinator({}, {NOTION_TOKEN:'mock',SIGNWELL_API_KEY:'mock',SIGNWELL_MODE:'live'});
 const env={CONTRACT_DISPATCH:{idFromName(n){assert.equal(n,'contract-writer-v1');return n},get(){return {fetch:(u,o)=>c.fetch(new Request(u,o))}}}};
 await Promise.all([syncContracts(env,Date.now(),true),syncContracts(env),syncContracts(env,Date.now(),true)]);
 assert.equal(calls,3);assert.equal(max,1);
 }finally{globalThis.fetch=original}
});
