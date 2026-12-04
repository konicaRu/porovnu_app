export const ROOT = import.meta.env.BASE_URL;
export const PERSONAL = /\/personal\/(?:index\.html)?$/.test(location.pathname);
export const HOME = ROOT + (PERSONAL ? 'personal/' : '');
export function openTrip(id: string) { location.hash = 'trip=' + encodeURIComponent(id); }
