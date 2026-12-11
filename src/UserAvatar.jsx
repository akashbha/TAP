import React from 'react';

export function nameInitials(name='User'){
 return (String(name||'User').split(/\s+/).filter(Boolean).map(p=>p[0]).slice(0,2).join('')||'U').toUpperCase();
}

export default function UserAvatar({name='User',avatarUrl='',className='avatar',size=''}){
 const style=size?{width:size,height:size}:undefined;
 return <span className={className} style={style} aria-hidden="true">
  {avatarUrl?<img src={avatarUrl} alt="" className="tap-avatar-img"/>:nameInitials(name)}
 </span>;
}
