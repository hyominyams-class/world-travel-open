// Emergency release switch. Keep schema and ID validation intact in either build
// so disabling the experience never invalidates a journal or an in-flight detour.
export const foodJourneyEnabled=import.meta.env?.VITE_FOOD_JOURNEY!=='off';
