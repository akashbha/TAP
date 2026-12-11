export function routeForPath(pathname){return pathname==='/login'?'login':pathname==='/register'?'register':pathname==='/app'||pathname.startsWith('/app/')?'app':'landing'}
