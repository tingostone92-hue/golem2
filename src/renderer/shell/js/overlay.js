// The border and the marker. This window cannot be clicked.
let timer = 0; const m = document.getElementById('mark');
window.bar.on(d => {
  if (d.state) document.body.classList.toggle('paused', !['working', 'checking', 'waiting', 'planning'].includes(d.state));
  if (!d.mark) return; const { x, y, w, h, label, ms } = d.mark; Object.assign(m.style, { left: x - 5 + 'px', top: y - 5 + 'px', width: w + 10 + 'px', height: h + 10 + 'px' });
  m.classList.toggle('up', y + h > innerHeight - 60); m.classList.toggle('left', x > innerWidth - 320); m.firstChild.textContent = label; m.hidden = true; void m.offsetWidth; m.hidden = false; clearTimeout(timer); timer = setTimeout(() => { m.hidden = true; }, ms);
});
