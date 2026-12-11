(function(){
 var theme='light';
 try{var saved=localStorage.getItem('learnspace.appearance');if(saved==='dark')theme='dark';}catch(e){}
 document.documentElement.dataset.theme=theme;
 document.documentElement.style.colorScheme=theme;
 var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',theme==='dark'?'#151a18':'#f7f8f2');
})();
