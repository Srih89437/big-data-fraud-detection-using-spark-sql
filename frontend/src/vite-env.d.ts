/// <reference types="vite/client" />

declare module '*.geojson' {
  const geoData: Record<string, unknown>;
  export default geoData;
}

declare module 'polylabel' {
  export default function polylabel(
    polygon: number[][][],
    precision?: number,
    debug?: boolean,
  ): [number, number] & { distance: number };
}
