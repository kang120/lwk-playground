import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { THEME_KEY, applyTheme, readThemePreference, resolveTheme, saveThemePreference } from '../src/theme.js';

test('manual appearance survives reload and overrides the device preference', () => {
  const values=new Map(), storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  assert.equal(resolveTheme(readThemePreference(storage), true), 'dark');
  saveThemePreference(storage,'light');
  assert.equal(values.get(THEME_KEY),'light');
  assert.equal(resolveTheme(readThemePreference(storage), true),'light');
  saveThemePreference(storage,'dark');
  assert.equal(resolveTheme(readThemePreference(storage), false),'dark');
});

test('blocked or outdated storage does not prevent changing appearance in this session', () => {
  const blocked={getItem:()=>{throw new Error('Unavailable');},setItem:()=>{throw new Error('Full');}};
  assert.equal(readThemePreference(blocked),null);
  assert.equal(readThemePreference({getItem:()=> 'old-value'}),null);
  assert.equal(resolveTheme(readThemePreference(blocked),false),'light');
  assert.doesNotThrow(()=>saveThemePreference(blocked,'dark'));
  const chrome={}, document={documentElement:{dataset:{},style:{}},querySelector:()=>chrome};
  applyTheme(document,'dark');
  assert.equal(document.documentElement.dataset.theme,'dark');
  assert.equal(document.documentElement.style.colorScheme,'dark');
  assert.equal(chrome.content,'#111827');
  applyTheme(document,'light');
  assert.equal(chrome.content,'#ffffff');
});

test('the real page selects the right theme before styles and React load', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const bootstrap=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(bootstrap);
  for(const [saved,systemDark,expected] of [['dark',false,'dark'],['light',true,'light'],[null,true,'dark'],[null,false,'light'],['old-value',true,'dark'],['blocked',true,'dark']]){
    const document={documentElement:{dataset:{},style:{}},querySelector:()=>({})};
    vm.runInNewContext(bootstrap,{
      document,
      localStorage:{getItem:()=>{if(saved==='blocked')throw new Error('Denied');return saved;}},
      window:{matchMedia:()=>({matches:systemDark})},
    });
    assert.equal(document.documentElement.dataset.theme,expected);
    assert.equal(document.documentElement.style.colorScheme,expected);
  }
});
