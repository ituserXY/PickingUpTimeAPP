const { ipcRenderer } = require('electron');
window.addEventListener('DOMContentLoaded', () => {
  ipcRenderer.on('clock', (_, time) => { document.querySelector('output').textContent = time; });
  document.querySelector('button').onclick = () => ipcRenderer.send('focus:close-mini');
});
