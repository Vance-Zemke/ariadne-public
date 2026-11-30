// Alliance Map theme — bug 103 (7 Nov 2026): the soft storm swirl round the OUTSIDE of a k-space card used to
// sit inside that card's own React Flow node. Every node is its own layer, so a later card's swirl covered the cards
// next to it. Now every swirl is drawn here, in ONE layer at the very back of React Flow's viewport: behind every
// card and every line. Same picture, same place and size as before (40% wider and 70% taller on each side).
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from 'reactflow';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { stormHaloUrl, useStorms } from './allianceStorms';
import classes from './AllianceStormHalos.module.scss';

export const AllianceStormHalos = () => {
  const nodeInternals = useStore(s => s.nodeInternals);
  const { outCommand } = useMapRootState();
  const { hitsFor } = useStorms(outCommand);
  const markRef = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const vp = markRef.current?.closest('.react-flow')?.querySelector<HTMLElement>('.react-flow__viewport') ?? null;
    setLayer(vp);
  }, []);

  const halos: { id: string; x: number; y: number; w: number; h: number; url: string }[] = [];
  nodeInternals.forEach(n => {
    if (Number(n.id) >= 31000000) return; // wormhole systems never get storms
    const hits = hitsFor(String(n.id));
    if (!hits.length) return;
    const p = n.positionAbsolute ?? n.position;
    const w = n.width ?? 0;
    const h = n.height ?? 0;
    halos.push({
      id: n.id,
      x: p.x - 0.4 * w,
      y: p.y - 0.7 * h,
      w: 1.8 * w,
      h: 2.4 * h,
      url: stormHaloUrl(hits[0].storm.type, hits[0].strong),
    });
  });

  return (
    <>
      <div ref={markRef} style={{ display: 'none' }} />
      {layer &&
        halos.length > 0 &&
        createPortal(
          <div className={classes.Layer}>
            {halos.map(s => (
              <div
                key={s.id}
                className={classes.Halo}
                style={{ left: s.x, top: s.y, width: s.w, height: s.h, backgroundImage: `url("${s.url}")` }}
              />
            ))}
          </div>,
          layer,
        )}
    </>
  );
};
