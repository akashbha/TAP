import React,{createContext,useContext,useEffect,useState} from 'react';
import {THEME_KEY,readThemePreference,resolveTheme,validTheme} from './appearance';

const ThemeContext=createContext({preference:'system',theme:'dark',setPreference:()=>{}});
const browserPreference=()=>{try{return readThemePreference(window.localStorage)}catch{return 'system'}};
const systemIsDark=()=>typeof window==='undefined'||!window.matchMedia?true:window.matchMedia('(prefers-color-scheme: dark)').matches;
export function ThemeProvider({children}){
 const [preference,setValue]=useState(()=>typeof window==='undefined'?'system':browserPreference()),[dark,setDark]=useState(systemIsDark);
 const theme=resolveTheme(preference,dark);
 useEffect(()=>{const media=window.matchMedia?.('(prefers-color-scheme: dark)');if(!media)return;const changed=e=>setDark(e.matches);setDark(media.matches);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed)},[]);
 useEffect(()=>{const changed=e=>{if(e.key===THEME_KEY||e.key===null)setValue(validTheme(e.newValue)?e.newValue:'system')};window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed)},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#151a18':'#f7f8f2');try{window.localStorage.setItem(THEME_KEY,preference)}catch{}},[preference,theme]);
 const setPreference=value=>{if(validTheme(value))setValue(value)};
 return <ThemeContext.Provider value={{preference,theme,setPreference}}>{children}</ThemeContext.Provider>;
}
export const useTheme=()=>useContext(ThemeContext);
