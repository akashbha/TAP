export function routeForPath(pathname){return pathname==='/login'?'login':pathname==='/app'||pathname.startsWith('/app/')?'app':'landing'}
