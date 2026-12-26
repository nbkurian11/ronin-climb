// Player settings, saved in localStorage (wrapped in try/catch: storage can be blocked).
const SHAKE_KEY = 'ronin-climb:shake';

export const settings = {
  shake: load(),
  toggleShake(): void {
    this.shake = !this.shake;
    try {
      localStorage.setItem(SHAKE_KEY, this.shake ? '1' : '0');
    } catch {
      /* setting just won't persist */
    }
  },
};

function load(): boolean {
  try {
    return localStorage.getItem(SHAKE_KEY) !== '0'; // default: on
  } catch {
    return true;
  }
}
