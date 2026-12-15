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
    function tick(now) {
      const elapsed = now - start;
      setValue(Math.min(100, elapsed / 36));
      if (elapsed < 4080) frame = requestAnimationFrame(tick);
      else {
        const box = target.current.querySelector('.hero-reveal').getBoundingClientRect();
        setBounds({top: box.top, left: box.left, width: box.width, height: box.height});
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return <motion.div className="tap-entry" aria-hidden="true" initial={false}
    animate={bounds || {top:0,left:0,width:'100vw',height:'100dvh'}}
    transition={{duration:1.05,ease:[.76,0,.24,1]}}
    onAnimationComplete={() => {if (bounds) done.current();}}>
    <div className="tap-counter" style={{opacity: bounds ? 0 : 1}}>
      {[100,10,1].filter(place => value >= place - 1 || place === 1).map(place => <Reel key={place} value={value} place={place}/>)}
    </div>
  </motion.div>;
}
