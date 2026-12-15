import React, { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

function Reel({ value, place }) {
  const turns = value / place;
  const integer = Math.floor(turns);
  const fraction = Math.max(0, 1 - (1 - (turns - integer)) * place);
  return <span className="tap-reel"><span style={{transform: `translateY(-${(integer % 10 + fraction) * 1}em)`}}>
    {'01234567890'.split('').map((digit, i) => <b key={i}>{digit}</b>)}
  </span></span>;
}

export default function EntrySurface({ target, onDone }) {
  const [value, setValue] = useState(0);
  const [bounds, setBounds] = useState(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    let frame;
    const start = performance.now();
    let cancelled = false;
    const finish = () => {
      try { sessionStorage.setItem('tap-entry-seen', '1'); } catch {}
      done.current?.();
    };
    const skip = () => { cancelled = true; cancelAnimationFrame(frame); finish(); };
    if (typeof window !== 'undefined' && window.location.hash) { skip(); return undefined; }
    window.addEventListener('hashchange', skip);
    window.addEventListener('tap-entry-skip', skip);
    function tick(now) {
      if (cancelled) return;
      const elapsed = now - start;
      setValue(Math.min(100, (elapsed / 820) * 100));
      if (elapsed < 900) frame = requestAnimationFrame(tick);
      else {
        const box = target.current?.querySelector('.hero-reveal')?.getBoundingClientRect();
        if (!box || !window.innerWidth || !window.innerHeight) { finish(); return; }
        setBounds({
          x: box.left,
          y: box.top,
          scaleX: Math.max(0.05, box.width / window.innerWidth),
          scaleY: Math.max(0.05, box.height / window.innerHeight),
          opacity: 0,
        });
      }
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', skip);
      window.removeEventListener('tap-entry-skip', skip);
    };
  }, [target]);
  return <motion.div className="tap-entry" aria-hidden="true" initial={false}
    animate={bounds || {x:0,y:0,scaleX:1,scaleY:1,opacity:1}}
    transition={{duration:0.45,ease:[.76,0,.24,1]}}
    onAnimationComplete={() => {
      if (bounds) {
        try { sessionStorage.setItem('tap-entry-seen', '1'); } catch {}
        done.current?.();
      }
    }}>
    <div className="tap-counter" style={{opacity: bounds ? 0 : 1}}>
      {[100,10,1].map(place => <span key={place} style={{opacity: value >= place - 1 || place === 1 ? 1 : 0}}><Reel value={value} place={place}/></span>)}
    </div>
  </motion.div>;
}
