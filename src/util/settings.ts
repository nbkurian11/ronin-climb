// Player settings, saved in localStorage (wrapped in try/catch: storage can be blocked).
// All are on unless the player has turned them off.
type Name = 'shake' | 'sound' | 'ghost';
const key = (name: Name) => `ronin-climb:${name}`;

export const settings = {
  shake: load('shake'),
  sound: load('sound'),
  ghost: load('ghost'),
  toggle(name: Name): void {
    this[name] = !this[name];
    try {
      localStorage.setItem(key(name), this[name] ? '1' : '0');
    } catch {
      /* setting just won't persist */
    }
  },
};

function load(name: Name): boolean {
  try {
    return localStorage.getItem(key(name)) !== '0';
  } catch {
    return true;
  }
}
