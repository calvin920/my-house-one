(function(){
  var cards = document.querySelectorAll('.article-card');
  if (!cards.length) {
    // 兜底：直接搜包含我们标题的文本
    var body = document.body ? document.body.innerText : '';
    return { count: 0, hasOurTitle: body.indexOf('腾讯Buddy') >= 0, bodySnip: body.slice(0, 200) };
  }
  var out = [];
  for (var i = 0; i < Math.min(cards.length, 5); i++) {
    var c = cards[i];
    var titleEl = c.querySelector('.title') || c.querySelector('[class*="title"]');
    var title = titleEl ? titleEl.innerText.trim() : (c.innerText || '').replace(/\s+/g, ' ').slice(0, 60);
    var statusEl = c.querySelector('[class*="status"]') || c.querySelector('.status');
    var status = statusEl ? statusEl.innerText.trim() : '';
    var href = '';
    var a = c.querySelector('a.image');
    if (a) href = a.getAttribute('href') || '';
    out.push({ i: i, title: title, status: status, href: href });
  }
  return { count: cards.length, top: out };
})()
