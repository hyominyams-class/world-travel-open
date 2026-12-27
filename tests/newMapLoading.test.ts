import {it,expect} from 'vitest';import {readFileSync,statSync,existsSync} from 'node:fs';import {createHash} from 'node:crypto';
import {renderToStaticMarkup} from 'react-dom/server';import {createElement} from 'react';
import {newMapLoading} from '../src/travel/newMapLoading';
import {translate} from '../src/i18n/catalog';
import {LocaleProvider} from '../src/i18n';
import {PlaceLoadingScreen} from '../src/travel/PlaceLoadingScreen';

it('ships six distinct responsive artworks with complete provenance and bounded sizes',()=>{
 const ledger=JSON.parse(readFileSync('data/sources/new-map-loading-v2.json','utf8'));
 expect(Object.keys(newMapLoading)).toHaveLength(6);
 for(const art of Object.values(newMapLoading)){
  expect(art.generated).toBe(true);
  const row=ledger.images.find((r:{id:string})=>r.id===art.id);expect(row.prompt.length).toBeGreaterThan(200);
  expect(row.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
  if(existsSync(row.source))expect(createHash('sha256').update(readFileSync(row.source)).digest('hex')).toBe(row.sourceSha256);
  for(const [url,limit]of [[art.image,450000],[art.mobileImage,180000]] as const){
   expect(statSync('public'+url).size).toBeLessThanOrEqual(limit);
   const variant=row.variants.find((v:{path:string})=>v.path==='public'+url);
   expect(createHash('sha256').update(readFileSync('public'+url)).digest('hex')).toBe(variant.sha256);
  }
  for(const locale of ['ko','en','es'] as const){expect(translate(locale,art.city)).not.toBe(art.city);expect(translate(locale,art.fact)).not.toBe(art.fact);expect(translate(locale,'travel.loading.generated')).not.toBe('travel.loading.generated');}
 }
});
it('uses picture source selection rather than preloading the six images',()=>{
 const html=renderToStaticMarkup(createElement(LocaleProvider,{children:createElement(PlaceLoadingScreen,{place:'rw_kigali'})}));
 expect(html).toContain('<picture>');expect(html).toContain('kigali-mobile.webp');expect(html).not.toContain('musanze.webp');
});

it('shows the rotating city name with the destination and a plain tip',()=>{
 const html=renderToStaticMarkup(createElement(LocaleProvider,{children:createElement(PlaceLoadingScreen,{destinationKey:'travel.library',tipIndex:0})}));
 expect(html).toContain('class="travel-place-loading-city">'+translate('en','travel.loading.city.london'));
 expect(html).toContain('travel-place-loading-destination');
 expect(html).not.toContain('<b>');
});
