// A missing module must not leave the loading screen covering the site.
import('./main.js?v=20261129-login-fix').catch(error => {
  console.error('宇宙首页模块加载失败', error);
  location.replace('index2d.html');
});
