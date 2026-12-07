export const THEME_KEY='learnspace.appearance';
export const themeChoices=['light','dark','system'];
export const validTheme=value=>themeChoices.includes(value);
export const resolveTheme=(preference,prefersDark)=>preference==='light'||preference==='dark'?preference:prefersDark?'dark':'light';
export function readThemePreference(storage){try{const value=storage?.getItem(THEME_KEY);return validTheme(value)?value:'system'}catch{return 'system'}}
