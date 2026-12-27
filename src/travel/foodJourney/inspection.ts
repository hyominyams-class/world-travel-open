import type {FoodId} from '../fieldGuide';
import type {MessageKey} from '../../i18n/catalog';

/** Local XY in the Blender food recipes, before glTF axis conversion.
 * Distance is measured from the top of the food, not the bottom of the tray. */
export interface Ingredient {name:MessageKey;x:number;y:number;height:number;distance:number}
export const ingredients:Partial<Record<FoodId,readonly Ingredient[]>>={
 kr_gimbap:[
  {name:'food.detail.rice',x:.019,y:-.032,height:.045,distance:.124},
  {name:'food.detail.seaweed',x:.031,y:-.028,height:.038,distance:.124},
 ],
 sg_chicken:[
  {name:'food.detail.rice',x:-.037,y:.01,height:.072,distance:.23},
  {name:'food.detail.chicken',x:.042,y:-.018,height:.046,distance:.23},
 ],
 sg_laksa:[
  {name:'food.detail.prawn',x:-.049,y:.045,height:.077,distance:.21},
  {name:'food.detail.noodles',x:.008,y:-.064,height:.065,distance:.21},
 ],
 eg_koshary:[
  {name:'food.detail.pasta',x:.078,y:0,height:.072,distance:.19},
  {name:'food.detail.onion',x:.04,y:.01,height:.096,distance:.19},
 ],
 rw_potato_beans:[
  {name:'food.detail.potato',x:-.036,y:0,height:.047,distance:.22},
  {name:'food.detail.beans',x:.044,y:0,height:.043,distance:.22},
 ],
 ru_cream:[
  {name:'food.detail.cream',x:.058,y:-.018,height:.087,distance:.19},
  {name:'food.detail.berry',x:0,y:0,height:.11,distance:.19},
 ],
};
