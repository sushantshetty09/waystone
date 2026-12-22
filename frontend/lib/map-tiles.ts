import L from "leaflet";

/** Keyless OpenStreetMap tiles. The dark theme is applied in globals.css. */
export function baseTiles(): L.TileLayer {
  return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  });
}
