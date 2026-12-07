import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import postcss from 'postcss';
import {resolveTheme,readThemePreference,THEME_KEY} from '../src/appearance.js';

test('appearance honors explicit choice, follows the system, and tolerates unavailable storage',()=>{
 assert.equal(resolveTheme('light',true),'light');assert.equal(resolveTheme('dark',false),'dark');assert.equal(resolveTheme('system',true),'dark');assert.equal(resolveTheme('system',false),'light');
 assert.equal(readThemePreference({getItem:key=>key===THEME_KEY?'dark':null}),'dark');assert.equal(readThemePreference({getItem:()=>'<script>'}),'system');assert.equal(readThemePreference({getItem:()=>{throw Error('Storage disabled')}}),'system');
});
test('the pre-paint appearance script applies the saved or system theme without relying on React',()=>{
 const source=readFileSync(new URL('../public/theme-init.js',import.meta.url),'utf8');
 for(const [saved,dark,expected] of [['light',true,'light'],['dark',false,'dark'],['system',false,'light'],[null,true,'dark'],['corrupt',false,'light']]){
  const root={dataset:{},style:{}},meta={};runInNewContext(source,{localStorage:{getItem:()=>saved},window:{matchMedia:()=>({matches:dark})},document:{documentElement:root,querySelector:()=>({setAttribute:(k,v)=>meta[k]=v})}});
  assert.equal(root.dataset.theme,expected);assert.equal(root.style.colorScheme,expected);assert.equal(meta.content,expected==='dark'?'#151a18':'#f7f8f2');
 }
 const root={dataset:{},style:{}};runInNewContext(source,{localStorage:{getItem:()=>{throw Error('Blocked')}},window:{matchMedia:()=>{throw Error('Unavailable')}},document:{documentElement:root,querySelector:()=>null}});assert.equal(root.dataset.theme,'dark');
});
const luminance=hex=>{let value=hex.slice(1);if(value.length===3)value=value.split('').map(v=>v+v).join('');return [0,2,4].map(i=>parseInt(value.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((n,c,i)=>n+c*[.2126,.7152,.0722][i],0)};
const contrast=(a,b)=>{const l=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (l[0]+.05)/(l[1]+.05)};
test('core light and dark themes have readable text, status labels, actions and focus indicators',()=>{
 const css=postcss.parse(readFileSync(new URL('../src/appearance.css',import.meta.url),'utf8')),dark={},light={};
 css.walkRules(rule=>{const target=rule.selector===':root,[data-theme="dark"]'?dark:rule.selector==='[data-theme="light"]'?light:null;if(target)rule.walkDecls(d=>{if(d.prop.startsWith('--ls-'))target[d.prop]=d.value})});
 for(const [name,tokens] of [['dark',dark],['light',{...dark,...light}]]){
  for(const fg of ['text','muted'])for(const bg of ['canvas','surface','surface-raised','field'])assert.ok(contrast(tokens[`--ls-${fg}`],tokens[`--ls-${bg}`])>=4.5,`${name}: ${fg} on ${bg}`);
  for(const status of ['accent','success','warning','danger','info','violet'])assert.ok(contrast(tokens[`--ls-${status}-ink`],tokens[`--ls-${status}-soft`])>=4.5,`${name}: ${status} label`);
  assert.ok(contrast(tokens['--ls-on-accent'],tokens['--ls-accent'])>=4.5,`${name}: primary action`);assert.ok(contrast(tokens['--ls-focus'],tokens['--ls-canvas'])>=3,`${name}: focus`);
 }
});
