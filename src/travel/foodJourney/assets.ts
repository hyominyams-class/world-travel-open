import type {FoodId} from '../fieldGuide';
import type {Serving} from './catalog';

type Model={url:string;length:number;bitten?:string};
const reuse:Partial<Record<FoodId,Model>>={
 bungeoppang:{url:'/assets/travel/models/bungeoppang.glb',bitten:'/assets/travel/models/bungeoppang-bitten.glb',length:.15},
 curry:{url:'/assets/singapore/models/curry-puff.glb',bitten:'/assets/singapore/models/curry-puff-bitten.glb',length:.16},
 eg_dates:{url:'/assets/egypt/models/dates-v1.glb',length:.13},
 eg_baladi:{url:'/assets/egypt/models/baladi-v1.glb',length:.16},
 eg_ful:{url:'/assets/egypt/models/ful-v1.glb',length:.21},
};
export const servingAsset=({food,stop}:Serving):Model=>reuse[food]??{
 url:'/assets/travel/food-3d/'+stop.slice(0,2)+'/'+food+'-v1.glb',length:0,
};
