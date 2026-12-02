import test from 'node:test';
import assert from 'node:assert/strict';
import {trackedStream,signAudit} from '../delivery-audit.mjs';
test('track complete, mismatch, cancellation and source failure independently',async()=>{
 const cases=[['stream_completed',3],['size_mismatch',4]];
 for(const [expected,size] of cases){let terminal=[];const body=trackedStream(new Blob(['abc']).stream(),size,(...args)=>terminal.push(args));assert.equal(await new Response(body).text(),'abc');assert.deepEqual(terminal,[[expected,3]])}
 let outcomes=[];const body=trackedStream(new ReadableStream({pull(c){c.enqueue(new Uint8Array([1]))}}),100,(...args)=>outcomes.push(args));const reader=body.getReader();await reader.read();await reader.cancel();assert.equal(outcomes.length,1);assert.equal(outcomes[0][0],'interrupted');
 outcomes=[];const error=trackedStream(new ReadableStream({pull(c){c.error(Error('storage failure'))}}),4,(...args)=>outcomes.push(args));await assert.rejects(new Response(error).arrayBuffer());assert.deepEqual(outcomes,[['stream_error',0]]);
});
test('audit HMAC detects a changed payload',async()=>{const secret='x'.repeat(64);assert.notEqual(await signAudit(secret,'a'),await signAudit(secret,'b'));assert.equal(await signAudit(secret,'a'),await signAudit(secret,'a'))});
