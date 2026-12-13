// A first-party multiplayer release. User-submitted games keep their own review and detail flow.
export function arenaCard() {
  const section = document.createElement('section');
  section.className = 'arena-feature';
  section.setAttribute('aria-label', '人机对战与双人联机');
  section.innerHTML = `
    <a class="arena-feature-link" href="/games/saltline-arena/">
      <img src="/games/saltline-arena/cover.jpg" width="192" height="110" alt="">
      <div class="arena-feature-info">
        <span class="arena-feature-mode">人机对战 · 双人联机</span>
        <h3>盐线港 · 双基地攻防</h3>
        <p>独自挑战电脑，或用房间码邀请朋友。先拆三座副核心，再攻主核心。</p>
        <small>原作 Felix Rieseberg · CC2 对战改编</small>
      </div>
    </a>`;
  return section;
}
