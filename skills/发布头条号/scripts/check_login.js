(function(){
  var txt = document.body ? document.body.innerText || '' : '';
  var hasCreateDays = /在头条创作的第\s*\d+\s*天/.test(txt);
  var url = location.href;
  var isLoginPage = /请登录|扫码登录|账号登录|登录后/.test(txt) && !hasCreateDays;
  // 左侧栏昵称（常见容器）
  var nickname = null;
  var cand = document.querySelectorAll('.sidebar-nickname, .user-name, .name, .nickname, [class*="nickname"], [class*="username"]');
  for (var i=0;i<cand.length;i++){ if(cand[i].innerText && cand[i].innerText.trim()){ nickname = cand[i].innerText.trim().slice(0,30); break; } }
  return {
    url: url,
    title: document.title,
    hasCreateDays: hasCreateDays,
    isLoginPage: isLoginPage,
    nickname: nickname,
    bodyLen: txt.length,
    snippet: txt.slice(0, 200)
  };
})()
