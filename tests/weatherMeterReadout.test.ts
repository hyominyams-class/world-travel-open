import {expect,it} from 'vitest';
import {createWeatherMeterReadout} from '../src/life/weatherMeterReadout';

it('redraws when the temperature or humidity display changes',()=>{
 const readout=createWeatherMeterReadout();
 expect(readout('ko',20.21,61.1)).toEqual({temperatureText:'20.2°C',humidityText:'61%'});
 expect(readout('ko',20.21,61.1)).toBeUndefined();
 expect(readout('ko',20.22,61.2)).toBeUndefined();
 expect(readout('ko',20.26,61.2)).toEqual({temperatureText:'20.3°C',humidityText:'61%'});
 expect(readout('ko',20.26,61.7)).toEqual({temperatureText:'20.3°C',humidityText:'62%'});
});

it('refreshes labels for every locale change, even when the digits match',()=>{
 const readout=createWeatherMeterReadout();
 const values={temperatureText:'20.2°C',humidityText:'61%'};
 expect(readout('ko',20.2,61)).toEqual(values);
 expect(readout('en',20.2,61)).toEqual(values);
 expect(readout('es',20.2,61)).toEqual({...values,temperatureText:'20,2°C'});
 expect(readout('es',20.2,61)).toBeUndefined();
});
