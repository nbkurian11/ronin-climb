/**
 * Phones and tablets get a "best on a computer" message before the game loads.
 * The check asks about the device's MAIN pointer, so laptops with touchscreens are not
 * caught. A tablet with a keyboard is, which is why there's a button to carry on.
 */
export function phoneNote(): Promise<void> {
  const note = document.getElementById('phone-note');
  const touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (!note || !touchOnly) return Promise.resolve();
  note.hidden = false;
  return new Promise((done) => {
    note.querySelector('button')!.addEventListener('click', () => {
      note.hidden = true;
      done();
    });
  });
}
