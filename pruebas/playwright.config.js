// Usa el Chrome del ordenador. En otro sitio: variable CHROME con la ruta del navegador.
const { defineConfig } = require('@playwright/test');
const navegador = process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : { channel: 'chrome' };
module.exports = defineConfig({
  testDir: '.', testMatch: '*.spec.js', timeout: 45000, workers: 1, reporter: 'list', outputDir: 'test-results',
  use: { ...navegador, locale: 'es-ES', timezoneId: 'Europe/Madrid', screenshot: 'only-on-failure' },
  projects: [
    { name: 'móvil', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'ordenador', use: { viewport: { width: 1440, height: 900 } } }
  ]
});
