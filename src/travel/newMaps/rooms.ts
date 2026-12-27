import type {RoomVolume} from '../../life/roomVolumes';
const rectangle=(x0:number,z0:number,x1:number,z1:number):RoomVolume['polygon']=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
/** Authored visitor facilities. These volumes are shared by scenery, weather, sound and the reducer. */
export const newMapRooms:Readonly<Record<string,readonly RoomVolume[]>>={
 rw_musanze:[{id:'rw_eatery',polygon:rectangle(-24,-37,0,-11),minY:-.1,maxY:4,ceilingY:3.8,kind:'interior',windAttenuation:.95,audioZone:'rw_eatery',entryAnchors:[[-12,0,-11]]}],
 rw_kinigi:[{id:'rw_rain_roof',polygon:rectangle(-18,4,-6,16),minY:-.1,maxY:8,ceilingY:7.6,kind:'roof',windAttenuation:.25,audioZone:'rw_roof',entryAnchors:[[-12,0,16]]}],
 ru_tiksi_town:[{id:'ru_warm_shelter',polygon:rectangle(-23,-24,-3,-3),minY:-.1,maxY:3.5,ceilingY:3.2,kind:'interior',windAttenuation:.97,audioZone:'ru_shelter',entryAnchors:[[-10,0,-3]]}],
};
