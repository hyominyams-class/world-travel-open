import {useState} from 'react';
import {newMapLoading} from './newMapLoading';
import {perfFlag} from '../life/perfFlags';
import { useLocale, type MessageKey } from '../i18n';
import type { Place } from '../life/state';
import { loadingTips, type LoadingTip } from './loadingTips';
import './place-loading.css';

const loadingForPlace:Partial<Record<Place,LoadingTip>>=newMapLoading;

type PlaceLoadingScreenProps = {
  visible?: boolean;
  destinationKey?: MessageKey;
  place?: Place;
  tipIndex?: number;
};


export function PlaceLoadingScreen({ visible = true, destinationKey, place, tipIndex = 0 }: PlaceLoadingScreenProps) {
  const { t } = useLocale();
  const requested = (place && loadingForPlace[place]) || loadingTips[tipIndex] || loadingTips[0];
  const [failed,setFailed]=useState<string|null>(null);
  const city=failed===requested.image?loadingTips[0]:requested;

  return <div
    className={'travel-transition travel-place-loading' + (visible ? ' is-covered' : '')}
    role={visible ? 'status' : undefined}
    aria-live={visible ? 'polite' : undefined}
    aria-busy={visible}
    aria-hidden={!visible}
    inert={!visible}
    data-tip={city.id}
    data-weather={city.weather}
    data-idle={!visible&&perfFlag('loadingIdle')||undefined}
  >
    <picture key={city.image}>
      {city.mobileImage&&<source media="(max-width: 1024px), (pointer: coarse)" srcSet={city.mobileImage} />}
      <img className="travel-place-loading-art" src={city.image} alt="" fetchPriority="high"
        onError={()=>{if(city===requested)setFailed(requested.image);}} />
    </picture>
    <div className="travel-place-loading-shade" aria-hidden="true" />
    <div className="travel-place-loading-brand" aria-hidden="true">{t('travel.loading.brand')}</div>
    <div className="travel-place-loading-copy">
      <span className="travel-place-loading-city">{t(city.city)}</span>
      <h2 className="travel-place-loading-word" aria-hidden="true">{t('travel.loading.word')}</h2>
      <p className="travel-place-loading-status">{t('life.loading')}</p>
      <div className="travel-place-loading-progress" aria-hidden="true"><i /></div>
      <p className="travel-place-loading-destination">{t('travel.loading.destination')} · <strong>{t(destinationKey ?? 'travel.loading.next')}</strong></p>
    </div>
    {city.generated&&<span className="travel-place-loading-credit">{t('travel.loading.generated')}</span>}
    <div className="travel-place-loading-tip"><strong>{t('travel.loading.tipLabel')}</strong><p>{t(city.fact)}</p></div>
  </div>;
}
