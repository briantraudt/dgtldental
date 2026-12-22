import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { officeDemoExamples } from '../src/components/landing/chat/office-demo-examples.ts';
const file = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const landing = file('public/dental-website-assistant.html');
const demo = file('src/components/landing/chat/DemoChat.tsx');
const guided = file('src/components/landing/GuidedChat.tsx');
const nav = ['src/components/landing/DesktopNav.tsx', 'src/components/landing/MobileMenu.tsx'].map(file);
test('static product page has native disclosure widgets, a canonical and direct trial CTAs', () => {
  assert.match(landing, /<h1>[^<]*dental website/i);
  assert.match(landing, /rel="canonical" href="https:\/\/www\.dgtldental\.com\/dental-website-assistant\.html"/);
  assert.equal((landing.match(/href="\/signup"/g) ?? []).length, 3);
  assert.match(landing, /\$99 per location\/month after trial/);
  assert.match(landing, /14-day free trial/);
  assert.match(landing, /Card required/);
});
test('all canned office examples are present, distinct and safe for a fictional demonstration', () => {
  assert.equal(new Set(officeDemoExamples.map(x => x.key)).size, 4);
  for (const item of officeDemoExamples) {
    assert.ok(landing.includes(item.question));
    assert.ok(landing.includes(item.answer));
    assert.ok(item.answer.length > 20);
  }
  assert.match(landing, /no requests are sent/i);
  assert.match(landing, /does not provide clinical advice/i);
  assert.doesNotMatch(landing, /<script|<form|<input|<textarea|<iframe|<img/i);
});
test('React demo has fixed choices, no free-text submission or outbound request', () => {
  assert.match(demo, /officeDemoExamples\.map/);
  assert.match(demo, /onClick=\{\(\) => setSelected\(example\)\}/);
  assert.match(demo, /onComplete\(\)/);
  assert.doesNotMatch(demo, /\bfetch\s*\(|trackEvent|localStorage|sessionStorage|<input|<textarea|<form|supabase|dangerouslySetInnerHTML/);
});
test('both navs link to crawlable product information and omit unverified practice usage', () => {
  for (const source of nav) {
    assert.match(source, /href="\/dental-website-assistant\.html"/);
    assert.doesNotMatch(source, /50,000 questions answered/);
    assert.match(source, /14-day free trial \(card required\)/);
  }
  assert.doesNotMatch(guided, /connect to your scheduling system|ask any dental question|answer any dental question/i);
});
test('search discovery contains only public marketing URLs and fallback link', () => {
  const sitemap = file('public/sitemap.xml');
  assert.match(sitemap, /https:\/\/www\.dgtldental\.com\/dental-website-assistant\.html/);
  assert.equal((sitemap.match(/<loc>/g) ?? []).length, 2);
  assert.match(file('public/robots.txt'), /Sitemap: https:\/\/www\.dgtldental\.com\/sitemap\.xml/);
  assert.match(file('index.html'), /<noscript><main>.*href="\/dental-website-assistant\.html"/);
});
