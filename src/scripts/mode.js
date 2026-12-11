// Day/night chrome, kept out of the harbor simulation port: owns the toggle
// button (glyph + aria) and announces mode flips to harbor.js via an event.
const btn = document.getElementById('harbor-mode');
let dark = btn.getAttribute('aria-pressed') !== 'false'; // markup opens at night

function render() {
  // Toggle the two pixel icons by display; never touch innerHTML — Layout
  // appends the hover-box SVG inside the button and it must survive.
  btn.querySelector('.px-sun').style.display = dark ? '' : 'none';
  btn.querySelector('.px-moon').style.display = dark ? 'none' : '';
  btn.setAttribute('aria-pressed', String(dark));
  btn.setAttribute('aria-label', dark ? 'Switch to day mode' : 'Switch to night mode');
}

btn.addEventListener('click', () => {
  dark = !dark;
  render();
  document.dispatchEvent(new CustomEvent('harbor:mode', { detail: { dark } }));
});
render();
