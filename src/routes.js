export function routeForPath(pathname){
 if(pathname==='/login')return 'login';
 if(pathname==='/register')return 'register';
 if(pathname==='/forgot-password')return 'forgot';
 if(pathname==='/reset-password')return 'reset';
 if(pathname==='/verify-email')return 'verify';
 if(pathname==='/invite')return 'invite';
 if(pathname==='/app'||pathname.startsWith('/app/'))return 'app';
 return 'landing';
}
