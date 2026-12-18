import './styles.css';
import { App } from './app/App';

function start(): void {
  try {
    new App().boot();
  } catch (err) {
    const fatal = document.getElementById('fatal');
    if (fatal) {
      fatal.classList.remove('hidden');
      fatal.innerHTML = '<h2>游戏启动失败</h2><p>请刷新重试，或换用支持 WebGL 的 TapTap 客户端 / 现代手机浏览器。</p><small>' + String((err as Error)?.message || err) + '</small>';
    }
    console.error(err);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
