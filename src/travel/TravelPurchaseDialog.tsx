import {useState} from 'react';
import {FoodPhoto} from './FieldGuidePanel';
import {CreditCard} from 'lucide-react';
import type {ReactNode} from 'react';
import {useLocale,type MessageKey} from '../i18n';
import type {CountryId} from './countries';
import {foods,orderFoods,regionalFoods} from './fieldGuide';
import {Dialog} from './TravelEntry';
import './travel-purchase.css';

type Purchase = {
 kind:'checkout'|'order'|'umbrella';
 caption:MessageKey;
 price?:{amount:number;currency:'KRW'|'SGD'};
};

const purchases:Partial<Record<string,Purchase>>={
 order:{kind:'checkout',caption:'travel.purchase.tea',price:{amount:4500,currency:'KRW'}},
 snack_order:{kind:'order',caption:'travel.purchase.bungeoppang',price:{amount:2000,currency:'KRW'}},
 umbrella_pick:{kind:'umbrella',caption:'travel.purchase.rain',price:{amount:7000,currency:'KRW'}},
 sg_order:{kind:'checkout',caption:'travel.purchase.singapore',price:{amount:4.5,currency:'SGD'}},
 eg_meal_order:{kind:'order',caption:'travel.purchase.egypt'},
 rw_meal_order:{kind:'order',caption:'travel.purchase.rwanda'},
 ru_meal_order:{kind:'order',caption:'travel.purchase.russia'},
};

export function purchaseForStep(stepId:string):Purchase|undefined {
 return Object.hasOwn(purchases,stepId)?purchases[stepId]:undefined;
}

const palette={sage:'#698d7b',navy:'#324956',sand:'#c3a97b'} as const;
type UmbrellaColor=keyof typeof palette;
const colors=['sage','navy','sand'] as const;
const labels={
 checkout:{title:'travel.purchase.checkout',action:'travel.purchase.pay'},
 order:{title:'travel.purchase.order',action:'travel.purchase.placeOrder'},
 umbrella:{title:'travel.color',action:'travel.purchase.pickUmbrella'},
} as const;

export function TravelPurchaseDialog({purchase,country,stepId,color,onColor,onClose,onConfirm,notice}:{
 purchase:Purchase;country:CountryId;stepId:string;color:UmbrellaColor;onColor(color:UmbrellaColor):void;
 onClose():void;onConfirm():void;notice?:ReactNode;
}){
 const {locale,t}=useLocale();
 const umbrella=purchase.kind==='umbrella';
 const products=umbrella
  ?[{id:'umbrella',image:'/assets/travel/umbrella-purchase-v1.webp',name:'travel.purchase.umbrella' as const}]
  :orderFoods(country,stepId).map(id=>({id,image:foods[id].image,name:id==='tea'?'travel.purchase.peachRooibos' as const:foods[id].name}));
 const regional=regionalFoods.filter(f=>f.country===country);
 const [opened,setOpened]=useState(false);
 const multiple=products.length>1;
 const price=purchase.price&&new Intl.NumberFormat(locale,{style:'currency',currency:purchase.price.currency}).format(purchase.price.amount);
 const summary=<div className="travel-purchase-summary">
  {price&&<strong className="travel-purchase-amount">{price}</strong>}
  <small>{t(purchase.caption)}</small>
 </div>;
 const {title,action}=labels[purchase.kind];

 return <Dialog kind={umbrella?'umbrella':'order'} title={t(title)} onClose={onClose} notice={notice} className="travel-purchase-dialog" layout="game"
  footer={<button className="travel-primary travel-purchase-confirm" type="button" onClick={onConfirm}>
   {purchase.kind==='checkout'&&<CreditCard size={20} aria-hidden="true"/>}{t(action)}
  </button>}>
  <ul role="list" className={'travel-purchase-items'+(multiple?' has-multiple':'')+(!umbrella?' travel-order-photos':'')}>
   {products.map(product=><li key={product.id}>
    <img src={product.image} alt="" width="80" height="80"/>
    <div>
     <strong className="travel-purchase-name">{t(product.name)}</strong>
     {!multiple&&summary}
    </div>
   </li>)}
  </ul>
  {multiple&&summary}
  {!umbrella&&regional.length>0&&<details className="culture-menu" onToggle={event=>setOpened(event.currentTarget.open)}>
   <summary>{t('travel.culture.related')}</summary>
   {opened&&<><p>{t('travel.culture.reference')}</p><div className="travel-field-grid">{regional.map(f=><FoodPhoto key={f.id} id={f.id}/>)}</div></>}
  </details>}
  {umbrella&&<div className="travel-purchase-colors" role="group" aria-label={t('travel.color')}>
   {colors.map(option=><button key={option} type="button" aria-pressed={color===option} onClick={()=>onColor(option)}>
    <span style={{backgroundColor:palette[option]}} aria-hidden="true"/>{t(`travel.color.${option}`)}
   </button>)}
  </div>}
 </Dialog>;
}
