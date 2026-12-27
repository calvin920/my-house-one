(function(){
  var items = document.querySelectorAll('div.conversation-box.notify-im-user-item');
  for (var i=0;i<items.length;i++){
    var t = (items[i].innerText||'').trim();
    if (t.indexOf('话题邀请') >= 0){
      items[i].click();
      return { ok:true, clicked: t.slice(0,80) };
    }
  }
  return { ok:false, found: items.length, texts: Array.prototype.map.call(items, function(e){return (e.innerText||'').trim().slice(0,40);}) };
})()
