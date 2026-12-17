// A preview of the owner's tray layout (owner, 2026-12-17: "put the \"whole card\", \"all delivered\" & \"cash only no
// card\" at the bottom of the tray, and words should be simplified to \"+1 Favour Card\" and \"No Favour Card\"" and
// "only the main player is indicated \"sold\""). It rewrites copies of the game's own screens in place: nothing in the
// game changes. Used by rush-editor.html (inlined by rush-extract.ts) and for pictures of real games.
// Under each settled customer (and a settled standing order):
//   - every stall that sold gets the same yellow SOLD box (the stall that keeps the card first, as today);
//   - what was paid on top (stake back, juice, display) and the losing tags follow;
//   - the foot of the tray says what the card gave: "+1 Favour Card" with the face of the stall that gets it, or
//     "No Favour Card". A lost standing order's stake shows as "−$3 stake lost" under its SOLD box.
/* eslint-disable */
function mxTray(root) {
  if (!document.getElementById('mx-tray-css')) {
    const st = document.createElement('style');
    st.id = 'mx-tray-css';
    st.textContent = [
      '.sl-sold.mx-tray { display: flex; flex-direction: column; }',
      '.mx-tray > .mx-foot { margin-top: auto; height: auto; min-height: 30px; padding: 3px 2px; white-space: normal; text-align: center; line-height: 1.05; }',
      '.mx-tray > .mx-foot > span:first-child { display: inline-flex; align-items: center; gap: 3px; }',
      '.mx-tray > .mx-foot.part { text-transform: uppercase; }',
      '.mx-tray > .sl-zs + .sl-zs { margin-top: 0; }',
      // your own SOLD box keeps the outline your row has today
      '.mx-tray > .sl-zs.me { outline: 2px solid var(--x-ink); outline-offset: 1px; }',
      // a full tray: the other sellers on one line each (their face, SOLD, what they were paid), as the game\'s tight mode
      '.mx-compact > .sl-zs.mx-also { flex-direction: row; align-items: center; justify-content: space-between; gap: 2px; padding: 2px; }',
      '.mx-compact > .sl-zs.mx-also > .sl-lr:first-child > :not(:first-child) { display: none; }',
      '.mx-compact > .sl-zs.mx-also > .sl-paid { flex: 1 1 auto; justify-content: flex-end; gap: 3px; }',
    ].join('\n');
    document.head.appendChild(st);
  }
  root.querySelectorAll('.sl-sold').forEach((tray) => {
    if (tray.classList.contains('mx-tray')) return;
    const rw = tray.querySelector(':scope > .sl-rw');
    if (!rw) return;
    tray.classList.add('mx-tray');
    const keeper = tray.querySelector(':scope > .sl-zs');
    const face = keeper && keeper.querySelector('.sl-lr > :first-child');
    // the other sellers: the same SOLD box as the stall keeping the card
    tray.querySelectorAll(':scope > .sl-also').forEach((x) => {
      const box = document.createElement('div');
      box.className = 'sl-zs mx-also' + (x.classList.contains('me') ? ' me' : '');
      const who = document.createElement('span');
      who.className = 'sl-lr';
      Array.from(x.children).filter((c) => !c.classList.contains('sl-gain')).forEach((c) => who.appendChild(c.cloneNode(true)));
      const paid = document.createElement('span');
      paid.className = 'sl-lr sl-paid';
      const gain = x.querySelector('.sl-gain');
      paid.innerHTML = '<b class="sl-sold-w">Sold</b>';
      if (gain) paid.appendChild(gain.cloneNode(true));
      box.appendChild(who);
      box.appendChild(paid);
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', (x.getAttribute('aria-label') || '').replace(' also sold ', ' sold '));
      x.replaceWith(box);
    });
    // the foot: what the card gave
    const foot = document.createElement('div');
    const whole = rw.classList.contains('whole');
    foot.className = 'sl-rw mx-foot ' + (whole ? 'whole' : 'part');
    foot.setAttribute('aria-hidden', 'true');
    if (whole) {
      const top = document.createElement('span');
      if (face) top.appendChild(face.cloneNode(true));
      const n = rw.querySelector('b');
      const icon = rw.querySelector('svg');
      top.appendChild(Object.assign(document.createElement('b'), { textContent: n ? n.textContent : '+1' }));
      if (icon) top.appendChild(icon.cloneNode(true));
      foot.appendChild(top);
      foot.appendChild(Object.assign(document.createElement('span'), { className: 'sl-rw-w', textContent: 'Favour Card' }));
    } else {
      foot.appendChild(Object.assign(document.createElement('span'), { textContent: 'No Favour Card' }));
      // a standing order not delivered in full: its lost stake stays in view, under the SOLD box
      if (rw.classList.contains('do-lost')) {
        const m = (rw.textContent || '').match(/[−-]\$\d+/);
        if (m) {
          const ex = Object.assign(document.createElement('div'), { className: 'sl-extra', textContent: m[0] + ' stake lost' });
          ex.setAttribute('aria-hidden', 'true');
          (keeper || tray.firstElementChild).after(ex);
        }
      }
    }
    rw.remove();
    tray.appendChild(foot);
    if (tray.scrollHeight > tray.clientHeight + 1) tray.classList.add('mx-compact');
  });
}
if (typeof window !== 'undefined') window.mxTray = mxTray;
