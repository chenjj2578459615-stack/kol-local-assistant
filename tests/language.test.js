import test from 'node:test';
import assert from 'node:assert/strict';
import {detectCreatorLanguage} from '../extension/lib/language.js';
import {resultFor} from '../extension/lib/core.js';

const spanish=[
  'Hoy voy a probar esta base de maquillaje frente a la cámara.',
  'Les muestro cómo preparo mi rostro antes de empezar.',
  'Aquí les dejo los pasos para conseguir este maquillaje.',
];
const english=[
  'This is how I prepare my skin for a quick makeup routine.',
  'These are the tools I use when I am getting ready at home.',
];
const works=contents=>contents.map((description,i)=>({id:String(i+1),createdAt:100-i,description}));
const detected=(language,percentage=100)=>({isReliable:true,languages:[{language,percentage}]});
const identify=async text=>spanish.some(value=>value.slice(0,-1)===text)?detected('es-MX'):
  english.some(value=>value.slice(0,-1)===text)?detected('en'):null;

test('语言识别支持主要语言与双语，不将冲突或重复文案当成多个证据',async()=>{
  assert.equal(await detectCreatorLanguage({videos:works([...spanish,english[0]])},identify),'西班牙语');
  assert.equal(await detectCreatorLanguage({videos:works([...spanish,...english])},identify),'西班牙语 / 英语');
  assert.equal(await detectCreatorLanguage({videos:works([spanish[0],spanish[0],english[0]])},identify),'');
});

test('语言在作品少时用明确文案、网页语言标记或主页简介补充',async()=>{
  assert.equal(await detectCreatorLanguage({videos:works([spanish[0]])},identify),'西班牙语');
  assert.equal(await detectCreatorLanguage({videos:[{id:'a',originalLanguage:'pt-BR'}]},identify),'葡萄牙语');
  assert.equal(await detectCreatorLanguage({videos:[],profile:{bio:english[0]}},identify),'英语');
  assert.equal(await detectCreatorLanguage({videos:works(['#makeup @test https://example.test 🔥'])},()=>{assert.fail('标签、提及、链接和表情不构成文本证据');}),'');
  assert.equal(await detectCreatorLanguage({videos:works([spanish[0]])},async()=>({isReliable:false,languages:[{language:'en',percentage:100}]})),'');
  const short=['Un poco de maquillaje','Para todas ustedes','Mira cómo me queda'];
  const detectCombined=async text=>text===short.join(' ')?detected('es'):null;
  assert.equal(await detectCreatorLanguage({videos:works(short)},detectCombined),'西班牙语');
});

test('结果使用手动填写的语言覆盖识别值',()=>{
  const row={handle:'example',detectedLanguage:'英语'};
  assert.equal(resultFor(row,{statsDays:30},Date.now()).language,'英语');
  row.overrides={language:'日语'};
  assert.equal(resultFor(row,{statsDays:30},Date.now()).language,'日语');
});
