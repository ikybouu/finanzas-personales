'use strict';
// Muestra los fallos en pantalla (útil en el celular, donde no hay consola)
const mostrarError = t => { const a = document.getElementById('aviso'); if (a) a.textContent = 'Error: ' + t; };
addEventListener('error', e => e.target?.src
  ? mostrarError('no cargó ' + e.target.src.split('/').pop().split('?')[0])
  : mostrarError(`${e.message} (${(e.filename || '').split('/').pop().split('?')[0]}:${e.lineno})`), true);
addEventListener('unhandledrejection', e => mostrarError(e.reason?.message || e.reason));
