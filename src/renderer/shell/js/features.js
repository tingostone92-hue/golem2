// Larger parts of the window plug in here.
import { installVoice } from './voice.js';
import { installComputer } from './computer.js';
export function installFeatures(add) { installVoice(); installComputer(add.view); }
