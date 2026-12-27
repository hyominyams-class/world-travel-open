/** Only upload a new meter image when the formatted digits or locale change. */
export function createWeatherMeterReadout(){
 let locale:string|undefined;
 let temperatureFormat:Intl.NumberFormat;
 let humidityFormat:Intl.NumberFormat;
 let previousTemperature:number|undefined,previousHumidity:number|undefined;
 let temperatureText:string|undefined,humidityText:string|undefined;

 return (language:string,temperature:number,humidity:number)=>{
  const languageChanged=locale!==language;
  if(!languageChanged&&Object.is(previousTemperature,temperature)&&Object.is(previousHumidity,humidity))return;
  if(languageChanged){
   locale=language;
   temperatureFormat=new Intl.NumberFormat(language,{minimumFractionDigits:1,maximumFractionDigits:1});
   humidityFormat=new Intl.NumberFormat(language,{maximumFractionDigits:0});
  }
  previousTemperature=temperature;
  previousHumidity=humidity;
  const nextTemperature=temperatureFormat.format(temperature)+'°C';
  const nextHumidity=humidityFormat.format(humidity)+'%';
  if(!languageChanged&&nextTemperature===temperatureText&&nextHumidity===humidityText)return;
  temperatureText=nextTemperature;
  humidityText=nextHumidity;
  return {temperatureText,humidityText};
 };
}
