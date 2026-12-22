/* Sentry mode: lock before anything paints (runs first, from <body>) */
try { if (localStorage.getItem('golemSentry') === '1') document.documentElement.classList.add('sentry'); } catch (e) {}
