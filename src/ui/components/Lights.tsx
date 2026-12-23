// Os cinco semáforos da partida. Acendem um a um e apagam-se todos ao mesmo tempo.
import { useEffect, useState } from 'react';

export function Lights({ loop = false }: { loop?: boolean }) {
  return <div className="lights" data-loop={loop} aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i}><b style={{ animationDelay: `${i * (loop ? 0.6 : 0.22)}s` }} /><b style={{ animationDelay: `${i * (loop ? 0.6 : 0.22)}s` }} /></i>)}</div>;
}

/** Abertura curta, uma vez por arranque; um clique ou uma tecla salta-a. */
export function Intro({ enabled }: { enabled: boolean }) {
  const [show, setShow] = useState(() => enabled && !sessionStorage.getItem('intro') && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!show) return;
    sessionStorage.setItem('intro', '1');
    const close = () => setShow(false);
    const t = setTimeout(close, 2100);
    addEventListener('keydown', close);
    return () => { clearTimeout(t); removeEventListener('keydown', close); };
  }, [show]);
  if (!show || !enabled) return null;
  return <div className="intro" onClick={() => setShow(false)}><Lights /><img src="./brand/f1e-wordmark.svg" alt="F1 Engineer" /></div>;
}
