import test from "node:test";
import assert from "node:assert/strict";
import {
  wholePicture, adjustCrop, fitSize, rotateCrop, selectedPixels, questionPrompt, supportsPhoto, readPhoto
} from "../src/lib/photo-question.ts";

test("full photo stays intact, crop uses source coordinates instead of screen pixels", () => {
  assert.deepEqual(selectedPixels(wholePicture(), 1260, 2100), {x:0,y:0,width:1260,height:2100});
  const a = adjustCrop(wholePicture(),"nw",.2,.1,300,500);
  const b = adjustCrop(a,"se",-.3,-.4,300,500);
  assert.deepEqual(selectedPixels(b, 1200, 2000), {x:240,y:200,width:600,height:1000});
  assert.deepEqual(selectedPixels(rotateCrop(b), 2000, 1200), {x:800,y:240,width:1000,height:600});
  const original = [1,2,3,4].reduce(rotateCrop,b);
  assert.deepEqual(selectedPixels(original,1200,2000),selectedPixels(b,1200,2000));
});

test("dragging across or outside the canvas cannot invert the crop or lose the selection", () => {
  const a = adjustCrop(wholePicture(), "ne",-3,8,300,400);
  assert.deepEqual(selectedPixels(a,300,400), {x:0,y:364,width:36,height:36});
  const moved = adjustCrop(a,"move",5,-5,300,400);
  assert.deepEqual(selectedPixels(moved,300,400), {x:264,y:0,width:36,height:36});
  for (const grip of ["sw","se","ne","nw","move"]) {
    for (const d of [-56,-.2,.35,20]) {
      const c = adjustCrop(a, grip, d, d, 300,400);
      assert(c.left >= 0 && c.right <= 1 && c.left < c.right);
      assert(c.top >= 0 && c.bottom <= 1 && c.top < c.bottom);
    }
  }
});

test("question upload fits large portrait photos without enlarging screenshots", () => {
  assert.deepEqual(fitSize(3024,4032,2048), {width:1536,height:2048});
  assert.deepEqual(fitSize(750,400,2048), {width:750,height:400});
  assert.throws(() => fitSize(0,100,2048));
});

test("input validation rejects empty, non-photo and oversized inputs before decoding", async () => {
  for (const [type,size] of [["image/svg+xml",8],["text/plain",26],["image/jpeg",0],["image/jpeg",26*1024*1024]]) {
    await assert.rejects(readPhoto({type,size,name:"not-a-photo.jpg"}), /请选择|24 MB/);
  }
});

test("only an explicitly text-only model blocks photo input", () => {
  assert.equal(supportsPhoto(["text"]), false);
  for (const input of [undefined,[],["text","image"],["IMAGE"]]) assert.equal(supportsPhoto(input), true);
});

test("prompts distinguish explanation, guidance and answer while keeping the user's note", () => {
  assert.match(questionPrompt("steps",""), /分步/);
  assert.match(questionPrompt("hint",""), /不要给最终答案/);
  assert.match(questionPrompt("answer","  仅第3题 "), /不展开解题过程[\s\S]+补充要求：仅第3题$/);
  assert.match(questionPrompt("answer",""), /不要猜题/);
  assert.doesNotMatch(questionPrompt("steps"," "), /补充要求/);
});
