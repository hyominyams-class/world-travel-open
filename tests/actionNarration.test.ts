import {it,expect} from 'vitest';
import {messages,translate} from '../src/i18n/catalog';
import {koreaSteps} from '../src/travel/story';
import {singaporeSteps} from '../src/travel/singapore/story';
import {egyptSteps} from '../src/travel/egypt/story';
import {egyptStudies} from '../src/travel/egypt/observations';
import {actionNarration,actionStories} from '../src/travel/actionNarrations';
import {placePhotos,foods} from '../src/travel/fieldGuide';
it('attaches context to every authored city action and Egyptian discovery without changing its ID',()=>{
 for(const [country,steps]of [['kr',koreaSteps],['sg',singaporeSteps],['eg',egyptSteps]]as const)for(const step of steps){const before=JSON.stringify(step);expect(actionNarration(country,step),step.id).toBeDefined();expect(JSON.stringify(step)).toBe(before);}
 for(const points of Object.values(egyptStudies))for(const point of points)expect(actionNarration('eg',{id:'eg_sun_shade',observation:point.id}),point.id).toBeDefined();
});
it('gives the Sphinx and limestone separate explanations with a credited actual Sphinx photo',()=>{
 const sphinx=actionNarration('eg',{id:'eg_sun_shade',observation:'eg_sphinx'})!,stone=actionNarration('eg',{id:'eg_sun_shade',observation:'eg_stone'})!;
 expect(sphinx.id).toBe('sphinx');expect(stone.id).toBe('limestone');expect(sphinx.body).not.toBe(stone.body);
 const photo=placePhotos.find(p=>p.id===sphinx.photo)!;expect(photo.creator).toBe('Daniel Mayer');expect(photo.license).toBe('CC BY-SA 4.0');expect(photo.sourcePage).toContain('Great_Sphinx');
 for(const [locale,material,landmark] of [['ko','석회암','스핑크스'],['en','Limestone','Sphinx'],['es','piedra caliza','esfinge']] as const){expect(translate(locale,stone.body)).toContain(material);expect(translate(locale,sphinx.body)).toContain(landmark);expect(translate(locale,stone.body)).not.toBe(translate(locale,sphinx.body));}
});
it('registers every caption in all three languages and resolves each image to its own food or licensed place',()=>{
 for(const entry of Object.values(actionStories)){
  for(const key of [entry.title,entry.body]){expect(messages[key],key).toHaveLength(3);for(const locale of ['ko','en','es']as const)expect(translate(locale,key),key).not.toMatch(/travel\.actionStory|\{\w+\}/);}
  if(entry.photo)expect(placePhotos.some(p=>p.id===entry.photo),entry.id).toBe(true);if(entry.food)expect(foods[entry.food],entry.id).toBeDefined();
 }
});
