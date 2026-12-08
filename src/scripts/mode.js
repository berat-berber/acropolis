// Day/night chrome, kept out of the harbor simulation port: owns the toggle
// button (glyph + aria) and announces mode flips to harbor.js via an event.
const btn = document.getElementById('harbor-mode');
let dark = btn.getAttribute('aria-pressed') !== 'false'; // markup opens at night

function render() {
  // Swap only the glyph text node: textContent would wipe the hover-box SVG
  // that Layout appends inside the button.
  const glyph = Array.from(btn.childNodes).find((n) => n.nodeType === Node.TEXT_NODE);
  if (glyph) glyph.nodeValue = dark ? '☀' : '☾';
  else btn.prepend(document.createTextNode(dark ? '☀' : '☾'));
  btn.setAttribute('aria-pressed', String(dark));
  btn.setAttribute('aria-label', dark ? 'Switch to day mode' : 'Switch to night mode');
}

btn.addEventListener('click', () => {
  dark = !dark;
  render();
  document.dispatchEvent(new CustomEvent('harbor:mode', { detail: { dark } }));
});
render();
