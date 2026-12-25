// Roteamento por hash (#/mae/3?aba=prenatal): funciona sem servidor e em qualquer endereço.

import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'mother'; id: number; tab: string | null; report: boolean }
  | { name: 'baby'; id: number; tab: string | null; report: boolean }
  | { name: 'import' }
  | { name: 'data' }
  | { name: 'notfound' };

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  const tab = new URLSearchParams(query).get('aba');
  const id = Number(parts[1]);
  if (parts.length === 0) return { name: 'home' };
  if ((parts[0] === 'mae' || parts[0] === 'bebe') && Number.isInteger(id) && id > 0) {
    const report = parts[2] === 'relatorio';
    return parts[0] === 'mae' ? { name: 'mother', id, tab, report } : { name: 'baby', id, tab, report };
  }
  if (parts[0] === 'importar') return { name: 'import' };
  if (parts[0] === 'dados') return { name: 'data' };
  return { name: 'notfound' };
}

export const href = {
  home: '#/',
  mother: (id: number, tab?: string) => `#/mae/${id}${tab ? `?aba=${tab}` : ''}`,
  baby: (id: number, tab?: string) => `#/bebe/${id}${tab ? `?aba=${tab}` : ''}`,
  motherReport: (id: number) => `#/mae/${id}/relatorio`,
  babyReport: (id: number) => `#/bebe/${id}/relatorio`,
  import: '#/importar',
  data: '#/dados',
};

export function navigate(to: string): void {
  window.location.hash = to;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
