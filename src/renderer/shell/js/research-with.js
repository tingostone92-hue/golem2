// Starts research with Chronos: the browser opens with Chronos beside the page, and the first question is asked.
import { nav } from './state.js';
export const research = { topic: '', start: '' };
export function researchWith(topic) { research.topic = topic; research.start = `I want to research this topic: ${topic}. Where should we start, and what are good sources? Give me a short overview first.`; nav.go('browser'); }
