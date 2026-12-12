import assert from "node:assert/strict";
import test from "node:test";
import { elicitationFields, initialElicitationValues, elicitationContent, elicitationResult,
  elicitationUrl, parseRawRequestResponse, requestDescription } from "../src/lib/pending-request.ts";

const form = (properties, required = []) => ({mode:"form", requestedSchema:{type:"object",properties,required}});

test("MCP approvals expose required decisions, titles and defaults without auto-submitting", () => {
  const fields=elicitationFields(form({decision:{type:"string", title:"审批决定",enum:["approve","deny"],enumNames:["批准","拒绝"],default:"deny"}},["decision"]));
  assert.deepEqual(fields[0].options,[{value:"approve",label:"批准"},{value:"deny",label:"拒绝"}]);
  assert.deepEqual(initialElicitationValues(fields),{decision:"deny"});
  assert.deepEqual(elicitationContent(fields,{decision:"approve"}),{decision:"approve"});
  assert.throws(()=>elicitationContent(fields,{}),/请填写/);
  assert.throws(()=>elicitationContent(fields,{decision:"invented"}),/有效选项/);
});
test("empty-property confirmation still has a valid explicit accept response", () => {
  const fields=elicitationFields(form({}));
  assert.deepEqual(fields,[]);
  assert.deepEqual(elicitationResult("accept",elicitationContent(fields,{})),{action:"accept",content:{},_meta:null});
});
test("decline and cancel never forward form values", () => {
  for (const action of ["decline","cancel"]) assert.deepEqual(elicitationResult(action,{allow:true}),{action,content:null,_meta:null});
});
test("false, zero and integers retain their protocol types and limits", () => {
  const fields=elicitationFields(form({allow:{type:"boolean"},count:{type:"integer",minimum:0,maximum:3},rate:{type:"number"}},["allow","count"]));
  assert.deepEqual(elicitationContent(fields,{allow:"false",count:"0",rate:"0.5"}),{allow:false,count:0,rate:0.5});
  assert.throws(()=>elicitationContent(fields,{allow:"true",count:"0.1"}),/整数/);
  assert.throws(()=>elicitationContent(fields,{allow:"true",count:"9"}),/范围/);
});
test("titled single-select and multi-select schemas preserve original values", () => {
  const fields=elicitationFields(form({choice:{type:"string",oneOf:[{const:"once",title:"仅一次"}]},paths:{type:"array",items:{type:"string",anyOf:[{const:"a",title:"A"},{const:"b",title:"B"}]},maxItems:1}}));
  assert.deepEqual(elicitationContent(fields,{choice:"once",paths:["a"]}),{choice:"once",paths:["a"]});
  assert.throws(()=>elicitationContent(fields,{paths:["a","b"]}),/选择数量/);
});
test("unsupported schemas are shown in the JSON editor rather than discarded", () => {
  assert.equal(elicitationFields(form({nested:{type:"object",properties:{}}})),null);
  assert.equal(elicitationFields({requestedSchema:null}),null);
  assert.equal(elicitationFields(form({value:{type:"string"}},["missing"])),null);
});
test("external confirmation links reject executable schemes", () => {
  assert.equal(elicitationUrl({mode:"url",url:"https://example.test/confirm"}),"https://example.test/confirm");
  for(const url of ["javascript:alert(1)","data:text/html,hello","not a url"]) assert.equal(elicitationUrl({mode:"url",url}),null);
});
test("fallback rejects empty, invalid and non-object JSON instead of sending empty approval", () => {
  for(const raw of ["", "{", "[]", "null", "true"]) assert.throws(()=>parseRawRequestResponse(raw));
  assert.deepEqual(parseRawRequestResponse('{"action":"decline","content":null}'),{action:"decline",content:null});
  assert.equal(requestDescription({params:{message:"请确认"}}),"请确认");
});
