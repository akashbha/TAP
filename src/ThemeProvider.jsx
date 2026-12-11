import React,{createContext,useContext,useEffect,useState} from 'react';
import {THEME_KEY,readThemePreference,resolveTheme,validTheme} from './appearance';

const ThemeContext=createContext({preference:'light',theme:'light',setPreference:()=>{}});
const browserPreference=()=>{try{return readThemePreference(window.localStorage)}catch{return 'light'}};
export function ThemeProvider({children}){
 const [theme,setValue]=useState(()=>typeof window==='undefined'?'light':resolveTheme(browserPreference()));
 useEffect(()=>{const changed=e=>{if(e.key===THEME_KEY||e.key===null)setValue(validTheme(e.newValue)?e.newValue:'light')};window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed)},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#151a18':'#f7f8f2');try{window.localStorage.setItem(THEME_KEY,theme)}catch{}},[theme]);
 const setPreference=value=>{if(validTheme(value))setValue(value)};
 return <ThemeContext.Provider value={{preference:theme,theme,setPreference}}>{children}</ThemeContext.Provider>;
}
export const useTheme=()=>useContext(ThemeContext);
