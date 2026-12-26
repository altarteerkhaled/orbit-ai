import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const docs = join(import.meta.dirname, '../docs');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
});

try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(join(docs, 'pdf-source/index.html')).href);
  await page.emulateMediaType('print');
  const overflowing = await page.$$eval('.p > footer', (footers) =>
    footers
      .filter(
        (footer) =>
          footer.previousElementSibling.getBoundingClientRect().bottom >
          footer.getBoundingClientRect().top,
      )
      .map((footer) => footer.parentElement.id),
  );
  if (overflowing.length) {
    throw new Error(`Content does not fit on: ${overflowing.join(', ')}`);
  }
  await page.pdf({
    path: join(docs, 'Orbit-AI-Overview.pdf'),
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  });
} finally {
  await browser.close();
}
