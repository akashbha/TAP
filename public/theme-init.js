(function(){
 var preference='system',theme='dark';
 try{var saved=localStorage.getItem('learnspace.appearance');if(saved==='light'||saved==='dark'||saved==='system')preference=saved;}catch(e){}
 if(preference==='light'||preference==='dark')theme=preference;
 else try{theme=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}catch(e){}
 document.documentElement.dataset.theme=theme;
 document.documentElement.style.colorScheme=theme;
 var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',theme==='dark'?'#151a18':'#f7f8f2');
})();
