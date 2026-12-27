(function(){
  var cards = document.querySelectorAll('.notify-card');
  var out = [];
  for (var i=0;i<cards.length;i++){
    var c = cards[i];
    var txt = (c.innerText||'').replace(/\s+/g,' ').trim();
    // 围观人数
    var watch = (txt.match(/(\d[\d,.]*)\s*人围观/) || txt.match(/围观[：: ]*(\d[\d,.]*)/) || [null,null])[1];
    // 推送时间（常见如 10-17 16:37 或 今天/昨天）
    var time = (txt.match(/(\d{1,2}-\d{1,2}\s*\d{1,2}:\d{1,2})/) || txt.match(/(今天|昨天|刚刚)\s*\d{0,2}:?\d{0,2}/) || [null,null])[1];
    // 话题原文：取卡片内 a 标签或标题性文本
    var topicA = c.querySelector('a');
    var topicText = topicA ? (topicA.innerText||'').trim() : '';
    out.push({
      index: i,
      text: txt.slice(0,300),
      topicText: topicText,
      watch: watch,
      time: time
    });
  }
  return { count: out.length, cards: out };
})()
