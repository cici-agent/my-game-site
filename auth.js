// ===== 认证模块 - 注册/登录/登出/状态管理 =====
// 使用普通 script 标签加载，所有函数挂载到全局

// 注册（基础版，不含头像）
async function signUp(username, password) {
  return signUpWithAvatar(username, password, '');
}

// 注册（含头像）
async function signUpWithAvatar(username, password, avatarUrl) {
  var sb = getSupabase();
  if (!sb) return { error: 'Supabase 未初始化，请刷新页面重试' };

  var email = username + '@xiaocainiao.app';
  var result = await sb.auth.signUp({ email: email, password: password });
  if (result.error) return { error: result.error.message };

  var userId = result.data.user ? result.data.user.id : null;
  if (userId) {
    var isAdmin = (username === 'admin');
    var profileData = {
      id: userId,
      username: username,
      role: isAdmin ? 'admin' : 'user',
      coins: 100
    };
    if (avatarUrl) {
      profileData.avatar_url = avatarUrl;
    }
    await sb.from('profiles').insert(profileData);
    // 记录注册奖励金币流水
    sb.from('coin_transactions').insert({
      user_id: userId,
      amount: 100,
      source: 'register',
      description: '新用户注册奖励'
    }).then(function(){});
  }
  return { data: result.data };
}

// 登录
async function signIn(username, password) {
  var sb = getSupabase();
  if (!sb) return { error: 'Supabase 未初始化，请刷新页面重试' };

  try {
    var result = await sb.auth.signInWithPassword({ email: username + '@xiaocainiao.app', password: password });
    if (!result.error) return { data: result.data };
    var error = result.error;
    if (error.code === 'invalid_credentials') return { error: '用户名或密码不正确' };
    if (error.code === 'user_banned') return { error: '此账号已停用' };
    if (error.status === 429) return { error: '登录尝试过于频繁，请稍后再试' };
    if (error.code === 'email_not_confirmed') return { error: '账号尚未完成邮箱验证' };
    return { error: '暂时无法连接登录服务，请稍后重试' };
  } catch (error) {
    return { error: '暂时无法连接登录服务，请检查网络后重试' };
  }
}

// 登出
async function signOut() {
  var sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
}

// 获取当前登录用户 — 先读本地 session，再 fallback 到 getUser()
async function getCurrentUser() {
  var sb = getSupabase();
  if (!sb) return null;
  // 优先读本地 session（快，不发网络请求）
  try {
    var sessionResult = await sb.auth.getSession();
    if (sessionResult.data && sessionResult.data.session && sessionResult.data.session.user) {
      return sessionResult.data.session.user;
    }
  } catch(e) {}
  // fallback：发网络请求验证
  try {
    var result = await sb.auth.getUser();
    return (result.data && result.data.user) ? result.data.user : null;
  } catch(e) {
    return null;
  }
}

// 获取当前 session
async function getSession() {
  var sb = getSupabase();
  if (!sb) return null;
  var result = await sb.auth.getSession();
  return (result.data && result.data.session) ? result.data.session : null;
}

// 获取用户资料（含 username、role、coins、avatar_url）
async function getUserProfile(userId) {
  var sb = getSupabase();
  if (!sb) return null;
  var result = await sb.from('profiles').select('*').eq('id', userId).single();
  return result.data || null;
}

// 获取当前登录用户的完整资料
async function getMyProfile() {
  var user = await getCurrentUser();
  if (!user) return null;
  return await getUserProfile(user.id);
}

// ===== 登录拦截工具函数 =====
async function requireLogin(redirectUrl) {
  var user = await getCurrentUser();
  if (!user) {
    var target = redirectUrl || (window.location.pathname.split('/').pop() + window.location.search);
    window.location.href = 'login.html?redirect=' + encodeURIComponent(target);
    return false;
  }
  return true;
}

// 更新导航栏（根据登录状态）- 所有页面通用
async function updateNavbar() {
  var navLinks = document.getElementById('navLinks');
  if (!navLinks) return;

  var user = await getCurrentUser();

  if (user) {
    var profile = await getUserProfile(user.id);
    var isAdmin = profile && profile.role === 'admin';
    var username = (profile && profile.username) ? profile.username : '我的';
    navLinks.innerHTML =
      '<a href="index.html">首页</a>' +
      '<a href="profile.html">👤 ' + username + '</a>';
  } else {
    navLinks.innerHTML =
      '<a href="index.html">首页</a>' +
      '<a href="login.html">登录 / 注册</a>';
  }
}

// 页面加载时更新导航栏
// body 立刻显示，不等网络，避免网络慢时页面一直白屏
document.addEventListener('DOMContentLoaded', function() {
  document.body.style.opacity = '1';
  updateNavbar();
});
