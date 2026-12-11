import React,{useId} from 'react';
import {useTheme} from './ThemeProvider';

export default function AppearanceControl({onOpen=()=>{}}){
 const {theme,setPreference}=useTheme();
 const maskId=useId().replace(/:/g,'');
 const isDark=theme==='dark';
 const next=isDark?'light':'dark';

 return <div className="appearance-control">
  <button
   type="button"
   className={`appearance-trigger ios-theme-toggle ${isDark?'is-dark':'is-light'}`}
   aria-label={`Change appearance. Current theme: ${theme}. Switch to ${next} mode`}
   aria-pressed={isDark}
   title={isDark?'Dark · Switch to Light':'Light · Switch to Dark'}
   onClick={()=>{onOpen();setPreference(next)}}
  >
   <svg className="ios-theme-icon" viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
    <defs>
     <mask id={`moon-mask-${maskId}`}>
      <rect x="0" y="0" width="24" height="24" fill="white"/>
      <circle className="ios-moon-cut" cx={isDark?15.5:28} cy={isDark?9.5:3} r="6.4" fill="black"/>
     </mask>
    </defs>
    <circle
     className="ios-theme-core"
     cx="12"
     cy="12"
     r={isDark?7.6:4.8}
     fill="currentColor"
     mask={`url(#moon-mask-${maskId})`}
    />
    <g className="ios-sun-rays" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
     <line x1="12" y1="2.3" x2="12" y2="4.2"/>
     <line x1="12" y1="19.8" x2="12" y2="21.7"/>
     <line x1="2.3" y1="12" x2="4.2" y2="12"/>
     <line x1="19.8" y1="12" x2="21.7" y2="12"/>
     <line x1="5.15" y1="5.15" x2="6.5" y2="6.5"/>
     <line x1="17.5" y1="17.5" x2="18.85" y2="18.85"/>
     <line x1="18.85" y1="5.15" x2="17.5" y2="6.5"/>
     <line x1="6.5" y1="17.5" x2="5.15" y2="18.85"/>
    </g>
   </svg>
  </button>
 </div>;
}
