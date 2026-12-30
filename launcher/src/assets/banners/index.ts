import heroNightHighway from './hero-night-highway.jpg';
import mapWestCoast from './map-west-coast.jpg';
import mapItaly from './map-italy.jpg';
import mapHirochi from './map-hirochi.jpg';
import mapCustomShutoko from './map-custom-shutoko.jpg';

export const HERO_BANNER: string = heroNightHighway;

export const MAP_BANNERS = {
  west_coast_usa: mapWestCoast,
  italy: mapItaly,
  hirochi_raceway: mapHirochi,
  custom: mapCustomShutoko,
} as const;

export type MapBannerKey = keyof typeof MAP_BANNERS;

export function getMapBanner(mapId: string): string {
  if (mapId in MAP_BANNERS) {
    return MAP_BANNERS[mapId as MapBannerKey];
  }
  return MAP_BANNERS.custom;
}
