import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const file = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const landing = file('public/dental-website-assistant.html');
const homepage = file('src/components/landing/ProductExperience.tsx');
const index = file('index.html');
test('crawlable secondary page has direct trial links and accurate price', () => {
  assert.match(landing, /<h1>[^<]*dental website/i);
  assert.match(landing, /rel="canonical" href="https:\/\/www\.dgtldental\.com\/dental-website-assistant\.html"/);
  assert.equal((landing.match(/href="\/signup"/g) ?? []).length, 3);
  assert.match(landing, /\$99 per location\/month after trial/);
  assert.match(landing, /14-day free trial/);
  assert.match(landing, /Card required/);
  assert.match(landing, /Cancel before the trial ends/);
});
test('public product demo is a native scripted nonclinical example without data capture', () => {
  assert.equal((landing.match(/<details>/g) ?? []).length, 4);
  assert.match(landing, /no requests are sent/i);
  assert.match(landing, /does not provide clinical advice/i);
  assert.doesNotMatch(landing, /<script|<form|<input|<textarea|<iframe/i);
});
test('approved home retains the scripted interactive demo and replaces clinical example', () => {
  const panel = homepage.slice(homepage.indexOf('export function ConversationDemo'), homepage.indexOf('function OfficePreview'));
  assert.match(homepage, /label: "New patients"/);
  assert.doesNotMatch(homepage, /What happens during a routine cleaning\?|removes plaque and tartar|label: "Dental question"/);
  assert.match(panel, /topics\.map/);
  assert.match(panel, /Scripted example\. No personal information collected/);
  assert.doesNotMatch(panel, /<input|<textarea|<form|\bfetch\s*\(|supabase|trackEvent/);
  assert.match(homepage, /href="\/dental-website-assistant\.html"/);
  assert.match(homepage, /14 days free/);
  assert.match(homepage, /\$99 per location, per month after trial/);
});
test('search discovery contains only marketing URLs and a fallback link', () => {
  const sitemap = file('public/sitemap.xml');
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]), [
    'https://www.dgtldental.com/',
    'https://www.dgtldental.com/dental-website-assistant.html',
  ]);
  assert.match(file('public/robots.txt'), /Sitemap: https:\/\/www\.dgtldental\.com\/sitemap\.xml/);
  assert.match(index, /<noscript><main>.*href="\/dental-website-assistant\.html"/);
  assert.match(index, /<noscript><main>.*href="\/signup"/);
  assert.match(index, /<div id="root"><\/div>/);
});
