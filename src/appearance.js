export const THEME_KEY='learnspace.appearance';
export const themeChoices=['light','dark'];
export const validTheme=value=>themeChoices.includes(value);
export const resolveTheme=preference=>preference==='dark'?'dark':'light';
export function readThemePreference(storage){try{const value=storage?.getItem(THEME_KEY);return validTheme(value)?value:'light'}catch{return 'light'}}
