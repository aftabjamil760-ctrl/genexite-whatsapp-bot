import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSeed } from '../scripts/parse.js';
import { findAnswer, looksLikeAutoReply } from '../lib/matcher.js';

const rows = parseSeed(readFileSync(new URL('../data/genexite_bot_seed.csv', import.meta.url), 'utf8'));

const CASES = {
  QA001: ['salam', 'Hello!', 'Assalam o Alaikum', 'السلام علیکم', 'नमस्ते'],
  QA002: ['thank you', 'shukria'],
  QA003: ['allah hafiz'],
  QA004: ['who are you?', 'aap kaun hain'],
  QA005: ['where are you located', 'aap kahan hain', 'office address?'],
  QA006: ['how can I contact you', 'apna number dein', 'email?'],
  QA009: ['clinic website banate hain?', 'website for my clinic', 'do you make doctor websites'],
  QA010: ['can I see a demo', 'demo dikhayen', 'send me a sample'],
  QA012: ['do you make mobile apps', 'android app bana dein ge?'],
  QA013: ['can patients book on whatsapp?'],
  QA015: ['google maps profile'],
  QA016: ['do you do SEO'],
  QA017: ['my old website is slow'],
  QA019: ['domain and hosting'],
  QA022: ['urdu website'],
  QA023: ['can I edit the website myself'],
  QA025: ['do you make whatsapp chatbot'],
  QA026: ['how much does a website cost', 'website price?', 'salam, website ki price kya hai', 'kitne paise lagen ge', 'websit prise', 'कीमत कितनी है', 'قیمت کیا ہے', 'clinic website ki price'],
  QA027: ['monthly charges', 'what is the monthly fee'],
  QA028: ['any hidden charges?'],
  QA029: ['how do I pay', 'easypaisa se payment ho sakti hai?'],
  QA030: ['can you give discount'],
  QA031: ['yes', 'ji', 'send proposal', 'free proposal'],
  QA033: ['how long does it take', 'kitne din lagen ge'],
  QA034: ['what do you need from me'],
  QA037: ['support after launch'],
  QA038: ['can we have a meeting'],
  QA039: ['why should I choose you'],
  QA041: ['not interested', 'No thanks', 'nahi chahiye', 'please stop', 'we dont need a website', 'नहीं चाहिए'],
  QA042: ['I will think about it', 'baad mein bataunga'],
  QA043: ['I am not the owner', 'wrong number'],
  QA044: ['I want to talk to a person', 'real person please'],
};

for (const [id, texts] of Object.entries(CASES)) {
  for (const text of texts) {
    test(`${id}: ${text}`, () => assert.equal(findAnswer(text, rows).row.qaId, id));
  }
}

test('unrelated text goes to fallback', () => {
  for (const text of ['biryani recipe', 'asdfgh', '', '👍']) assert.equal(findAnswer(text, rows).row.qaId, 'QA045', text);
});

test('other businesses\' auto-replies are detected', () => {
  assert.ok(looksLikeAutoReply('Thank you for contacting DMU Skin Clinic! How can we help you?'));
  assert.ok(!looksLikeAutoReply('how much is a website'));
});
