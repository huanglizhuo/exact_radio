import { bindGlobeCanvas } from './globe-canvas';

declare const EARTH_URL: string;
const send = (value: string) => window.parent.postMessage(value, '*');
let ticket = '';
let releases = 0;
const globe = bindGlobeCanvas(document.querySelector('canvas')!, EARTH_URL, () => {
  ticket = performance.timeOrigin + '-' + ++releases;
  send('release:' + ticket);
});

window.addEventListener('message', ({ data }) => {
  if (typeof data !== 'string' || !data.startsWith('globe|')) return;
  const [, searching, id, lat, lon, precise, cc, still, dark, aiming, theme, visible, locked] = data.split('|');
  globe?.update({
    searching: searching === 'true',
    stationId: decodeURIComponent(id),
    lat: Number(lat),
    lon: Number(lon),
    hasCoordinates: precise === 'true',
    cc,
    still: still === 'true',
    dark: dark === 'true',
    aiming: aiming === 'true',
    theme,
    visible: visible === 'true',
    locked: locked === 'true',
    onDragStart: () => send('drag'),
    onDragCancel: () => send('cancel'),
    onSettle: (lat, lon) => send(JSON.stringify([ticket, lat, lon])),
  });
});
send('ready');
